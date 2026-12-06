(function () {
  'use strict';
  const K = window.KSPCore, { BODIES, BY_ID } = window.KSPBodies, EQ = window.KSPEquations;
  const { TAU, DEG, G0 } = K;

  // ------------------------------------------------------------------ helpers
  const $ = id => document.getElementById(id);
  const num = id => parseFloat($(id).value);
  const fmt = (x, d = 0) => (typeof x === 'number' && isFinite(x)) ? x.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }) : '—';
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const opt = (v, t, sel, dis) => `<option value="${v}"${sel ? ' selected' : ''}${dis ? ' disabled' : ''}>${esc(t)}</option>`;
  const kids = id => BODIES.filter(b => b.parent === id);
  const dayStr = (ut, cal) => K.fmtDate(ut, cal).split(' ').slice(0, 2).join(' ');
  const secStr = s => !isFinite(s) ? '—' : s < 120 ? s.toFixed(1) + ' s' : `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`;
  const katexOK = () => typeof window.katex !== 'undefined';
  const tex = (s, display = false) => katexOK() ? window.katex.renderToString(s, { displayMode: display, throwOnError: false }) : `<code>${esc(s)}</code>`;
  const cssVar = (n, fb = '#888') => getComputedStyle(document.documentElement).getPropertyValue(n).trim() || fb;
  /** number -> TeX, e.g. 1.2346 \times 10^{9} */
  const sci = (x, sig = 5) => {
    if (typeof x !== 'number') return null;
    if (!isFinite(x)) return x > 0 ? '\\infty' : '\\text{—}';
    if (x === 0) return '0';
    const ax = Math.abs(x);
    if (ax >= 1e-3 && ax < 1e6) return String(+x.toPrecision(sig)).replace('-', '-');
    const [m, e] = x.toExponential(sig - 1).split('e');
    return `${m}\\times10^{${parseInt(e, 10)}}`;
  };

  // ------------------------------------------------------------------ state (persisted per browser; optional)
  const KEY = 'kspHub.v2';
  const S = { cal: 'kerbin', ut: 0, theme: null, adv: false, hide: false, custom: { radius: 600, g: 9.81, rot: 21549.425, atmo: 70 }, stages: null };
  try {
    const v1 = JSON.parse(localStorage.getItem('kspHub.v1') || 'null');
    if (v1) { S.cal = v1.cal || S.cal; S.ut = v1.ut || 0; }
    Object.assign(S, JSON.parse(localStorage.getItem(KEY) || '{}'));
  } catch (e) { /* storage unavailable: run with defaults */ }
  if (!K.CALS[S.cal]) S.cal = 'kerbin';
  if (!S.theme) S.theme = (window.matchMedia && matchMedia('(prefers-color-scheme: light)').matches) ? 'light' : 'dark';
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* ignore */ } };
  const cal = () => K.CALS[S.cal];

  // ------------------------------------------------------------------ custom body (modded systems)
  function customBody() {
    const c = S.custom, R = Math.max(1, +c.radius || 1) * 1000, g = Math.max(1e-6, +c.g || 1e-6);
    return { id: 'custom', name: 'Custom body', radius: R, gm: g * R * R, rot: +c.rot > 0 ? +c.rot : 0, atmo: Math.max(0, +c.atmo || 0) * 1000, soi: Infinity, color: '#9aa4b2' };
  }
  const bodyById = id => id === 'custom' ? customBody() : BY_ID[id];
  const bodyOptions = def => BODIES.map(b => opt(b.id, b.name, b.id === def)).join('') + opt('custom', 'Custom body (modded)', def === 'custom');

  // ------------------------------------------------------------------ shared render helpers
  const readout = (label, value, unit, sub = '', key = false) =>
    `<div class="readout${key ? ' is-key' : ''}"><div class="readout-label">${label}</div><div class="readout-value answer">${value}${unit ? `<span class="readout-unit">${unit}</span>` : ''}</div><div class="readout-sub">${sub}</div></div>`;
  const kv = rows => rows.map(r => r === '-' ? '' : `<dt${r[2] ? ' class="kv-sep"' : ''}>${r[0]}</dt><dd class="answer${r[2] ? ' kv-sep' : ''}">${r[1]}</dd>`).join('');

  // ------------------------------------------------------------------ advanced mode
  const advBuilt = {};
  function buildAdv(view) {
    if (advBuilt[view]) return;
    const d = EQ.VIEWS[view], el = $('adv-' + view); if (!d || !el) return;
    const extra = view === 'bodies' ? `<div class="field"><label class="field-label" for="adv-bod-body">Worked example</label><select class="select" id="adv-bod-body">${BODIES.filter(b => b.parent).map(b => opt(b.id, b.name, b.id === 'kerbin')).join('')}</select></div>` : '';
    el.innerHTML = `<div class="adv-head"><h2 class="adv-title">Equations used</h2><p class="adv-sub">${esc(d.sub)}</p></div>
      <div class="adv-grid">
        <ol class="eqs">${d.eqs.map(([name, t, note], i) => `<li class="eq"><div class="eq-head"><span class="eq-num">(${i + 1})</span><span class="eq-name">${esc(name)}</span></div><div class="eq-body">${tex(t, true)}</div>${note ? `<p class="eq-note">${esc(note)}</p>` : ''}</li>`).join('')}</ol>
        <div class="adv-side">
          <h3 class="adv-h3">Values from your inputs</h3>${extra}
          <div class="table-wrap"><table class="table values" id="adv-${view}-values"></table></div>
          <h3 class="adv-h3">Glossary</h3>
          <dl class="glossary">${d.sym.map(k => { const [s, def, u] = EQ.GLOSSARY[k]; return `<div class="gloss"><dt>${tex(s)}</dt><dd><span class="gloss-def">${esc(def)}</span><span class="gloss-unit">${u ? tex(u) : 'dimensionless'}</span></dd></div>`; }).join('')}</dl>
        </div>
      </div>`;
    if (view === 'bodies') $('adv-bod-body').addEventListener('change', renderBodies);
    advBuilt[view] = true;
  }
  /** rows: [symbolTeX, value (number | string), unitTeX] */
  function setValues(view, rows) {
    if (!S.adv) return;
    buildAdv(view);
    const t = $('adv-' + view + '-values'); if (!t) return;
    t.innerHTML = '<thead><tr><th scope="col">Symbol</th><th scope="col" class="num">Value</th><th scope="col">Unit</th></tr></thead><tbody>' +
      rows.map(([s, v, u]) => {
        if (s === '-') return `<tr class="row-group"><td colspan="3">${esc(v)}</td></tr>`;
        const val = typeof v === 'number' ? tex(sci(v)) : esc(v);
        return `<tr><td>${tex(s)}</td><td class="num answer">${val}</td><td class="muted">${u ? tex(u) : ''}</td></tr>`;
      }).join('') + '</tbody>';
  }
  const U = { m: '\\mathrm{m}', ms: '\\mathrm{m\\,s^{-1}}', s: '\\mathrm{s}', mu: '\\mathrm{m^3\\,s^{-2}}', rad: '\\mathrm{rad}', radps: '\\mathrm{rad\\,s^{-1}}', deg: '^\\circ', kg: '\\mathrm{kg}', kgps: '\\mathrm{kg\\,s^{-1}}', ms2: '\\mathrm{m\\,s^{-2}}', m2s: '\\mathrm{m^2\\,s^{-1}}', N: '\\mathrm{N}' };

  // ------------------------------------------------------------------ theme / mode
  function applyTheme() {
    document.documentElement.dataset.theme = S.theme;
    const light = S.theme === 'light';
    $('theme').setAttribute('aria-label', light ? 'Switch to dark theme' : 'Switch to light theme');
    $('theme').innerHTML = light
      ? '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path d="M12 3a9 9 0 1 0 9 9 7 7 0 0 1-9-9z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>'
      : '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="4.2" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>';
    const mt = document.querySelector('meta[name=theme-color]'); if (mt) mt.content = cssVar('--bg', light ? '#f5f7fa' : '#0b0f17');
    redrawCanvases();
  }
  function applyMode() {
    document.body.classList.toggle('is-advanced', S.adv);
    document.body.classList.toggle('hide-answers', S.adv && S.hide);
    $('mode-std').setAttribute('aria-pressed', String(!S.adv));
    $('mode-adv').setAttribute('aria-pressed', String(S.adv));
    $('hide-answers').hidden = !S.adv;
    $('hide-answers').setAttribute('aria-pressed', String(S.adv && S.hide));
    if (S.adv) refreshView(current);
  }
  $('theme').onclick = () => { S.theme = S.theme === 'light' ? 'dark' : 'light'; save(); applyTheme(); };
  $('mode-std').onclick = () => { S.adv = false; save(); applyMode(); };
  $('mode-adv').onclick = () => { S.adv = true; save(); applyMode(); };
  $('hide-answers').onclick = () => { S.hide = !S.hide; save(); applyMode(); };
  // reveal a hidden answer by click or Enter/Space
  document.addEventListener('click', e => { const a = e.target.closest('.answer'); if (a && document.body.classList.contains('hide-answers')) a.classList.add('revealed'); });
  document.addEventListener('keydown', e => {
    const a = e.target.closest && e.target.closest('.answer');
    if (a && (e.key === 'Enter' || e.key === ' ') && document.body.classList.contains('hide-answers')) { e.preventDefault(); a.classList.add('revealed'); }
  });
  // hidden answers become focusable buttons (name says how to reveal); sideways-scrolling regions get focus + a label
  const tidyA11y = () => {
    const on = document.body.classList.contains('hide-answers');
    document.querySelectorAll('.answer').forEach(a => {
      const hidden = on && !a.classList.contains('revealed');
      if (hidden && a.getAttribute('role') !== 'button') { a.tabIndex = 0; a.setAttribute('role', 'button'); a.setAttribute('aria-label', 'Hidden value. Press Enter to reveal.'); a.title = 'Hidden: click or press Enter to reveal'; }
      else if (!hidden && a.getAttribute('role') === 'button') { ['tabindex', 'role', 'aria-label', 'title'].forEach(k => a.removeAttribute(k)); }
    });
    document.querySelectorAll('.table-wrap:not([tabindex])').forEach(w => {
      const head = w.closest('.panel, .adv-side, .adv')?.querySelector('.panel-title, .adv-h3, .adv-title');
      w.tabIndex = 0; w.setAttribute('role', 'region'); w.setAttribute('aria-label', (head ? head.textContent.trim() : 'Table') + ' (scrollable)');
    });
  };
  new MutationObserver(tidyA11y).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
  tidyA11y();

  // ------------------------------------------------------------------ clock
  function renderClock() {
    const c = cal(); let r = Math.max(0, S.ut);
    const y = Math.floor(r / c.year); r -= y * c.year;
    const d = Math.floor(r / c.day); r -= d * c.day;
    const h = Math.floor(r / 3600); r -= h * 3600;
    $('ut-y').value = y + 1; $('ut-d').value = d + 1; $('ut-h').value = h; $('ut-m').value = Math.floor(r / 60); $('ut-s').value = Math.floor(r % 60);
    $('ut-h').max = c.day / 3600 - 1; $('ut-d').max = c.year / c.day;
  }
  function readClock() {
    const v = id => Math.max(0, parseInt($(id).value, 10) || 0);
    S.ut = K.toUT(Math.max(1, v('ut-y')), Math.max(1, v('ut-d')), v('ut-h'), v('ut-m'), v('ut-s'), S.cal);
    save(); renderClock(); refreshAll();
  }
  $('cal').innerHTML = Object.keys(K.CALS).map(k => opt(k, k === 'kerbin' ? 'Kerbin time' : 'Earth time', k === S.cal)).join('');
  $('cal').onchange = () => { S.cal = $('cal').value; save(); renderClock(); pkAutoRanges(); refreshAll(); if (PK.res) pkCompute(); };
  ['ut-y', 'ut-d', 'ut-h', 'ut-m', 'ut-s'].forEach(id => $(id).addEventListener('change', readClock));

  // ------------------------------------------------------------------ views / rail (WAI-ARIA tabs, roving tabindex)
  const VIEWS = ['planner', 'porkchop', 'dvmap', 'orbit', 'rocket', 'bodies'];
  let current = VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'planner';
  function showView(name, focusTab) {
    if (!VIEWS.includes(name)) return;
    current = name;
    VIEWS.forEach(v => {
      $('view-' + v).hidden = v !== name;
      const t = $('tab-' + v); t.setAttribute('aria-selected', String(v === name)); t.tabIndex = v === name ? 0 : -1;
    });
    if (focusTab) $('tab-' + name).focus();
    if (location.hash.slice(1) !== name) { try { history.replaceState(null, '', '#' + name); } catch (e) { location.hash = name; } }
    refreshView(name);
  }
  const rail = document.querySelector('.rail');
  rail.addEventListener('click', e => { const b = e.target.closest('.rail-btn'); if (b) showView(b.dataset.view); });
  rail.addEventListener('keydown', e => {
    const i = VIEWS.indexOf(current), keys = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };
    let n = null;
    if (e.key in keys) n = (i + keys[e.key] + VIEWS.length) % VIEWS.length;
    else if (e.key === 'Home') n = 0; else if (e.key === 'End') n = VIEWS.length - 1;
    if (n !== null) { e.preventDefault(); showView(VIEWS[n], true); }
  });
  window.addEventListener('hashchange', () => { const h = location.hash.slice(1); if (VIEWS.includes(h) && h !== current) showView(h); });
  function refreshView(v) {
    if (v === 'planner') runPlanner();
    else if (v === 'porkchop') { if (!PK.res) pkCompute(); else { pkDraw(); pkDetail(PK.sel); } }
    else if (v === 'dvmap') dvRender();
    else if (v === 'orbit') { calcOrbit(); calcBurn(); calcManeuver(); orbitValues(); }
    else if (v === 'rocket') calcRocket();
    else if (v === 'bodies') renderBodies();
  }
  function refreshAll() { refreshView(current); }
  function redrawCanvases() { if (lastPlanDraw) drawTransfer(...lastPlanDraw); if (PK.res) pkDraw(); if (current === 'dvmap') dvMap(); }

  // ================================================================== 01 TRANSFER PLANNER
  const SYSTEMS = ['kerbol', 'kerbin', 'eve', 'duna', 'jool'];
  $('p-sys').innerHTML = SYSTEMS.map(id => opt(id, `${BY_ID[id].name} system: ${kids(id).map(b => b.name).join(', ')}`, id === 'kerbol')).join('');
  function fillEndpoints(defOrig, defDest) {
    const sys = $('p-sys').value, ch = kids(sys);
    const origs = (sys === 'kerbol' ? [] : [{ id: 'orbit', name: `Ship in orbit of ${BY_ID[sys].name}` }]).concat(ch);
    $('p-orig').innerHTML = origs.map(b => opt(b.id, b.name, b.id === defOrig)).join('');
    $('p-dest').innerHTML = ch.map(b => opt(b.id, b.name, b.id === defDest)).join('');
    fixDest();
    const ut = sys === 'kerbol';
    $('p-mode').querySelector('option[value=ut]').disabled = !ut;
    if (!ut) $('p-mode').value = 'manual';
    plannerDefaults();
  }
  function fixDest() {
    if ($('p-orig').value === $('p-dest').value) {
      const alt = [...$('p-dest').options].find(o => o.value !== $('p-orig').value);
      if (alt) $('p-dest').value = alt.value;
    }
  }
  function plannerDefaults() {
    const sys = $('p-sys').value, o = $('p-orig').value, d = BY_ID[$('p-dest').value];
    $('p-oalt').value = o === 'orbit' ? BY_ID[sys].lowOrbit : BY_ID[o].lowOrbit;
    $('p-oalt-lbl').textContent = o === 'orbit' ? 'Your orbit altitude' : 'Parking orbit altitude';
    $('p-dalt').value = d.lowOrbit;
    $('p-aero').disabled = !(d.atmo > 0); if (!(d.atmo > 0)) $('p-aero').checked = false;
  }
  $('p-sys').onchange = () => { const s = $('p-sys').value; s === 'kerbol' ? fillEndpoints('kerbin', 'duna') : fillEndpoints('orbit', kids(s)[0].id); runPlanner(); };
  $('p-orig').onchange = () => { fixDest(); plannerDefaults(); runPlanner(); };
  $('p-dest').onchange = () => { fixDest(); plannerDefaults(); runPlanner(); };
  ['p-oalt', 'p-dalt', 'p-aero', 'p-mode', 'p-phase'].forEach(id => $(id).addEventListener('input', runPlanner));

  const wrapSigned = a => { a = K.mod(a, TAU); return a > Math.PI ? a - TAU : a; };
  const aheadBehind = a => { const s = wrapSigned(a) / DEG; return `${fmt(Math.abs(s), 1)}° ${s >= 0 ? 'ahead' : 'behind'}`; };
  let lastPlan = null, lastPlanDraw = null;

  function runPlanner() {
    const sys = $('p-sys').value, parent = BY_ID[sys];
    const origin = $('p-orig').value === 'orbit' ? null : BY_ID[$('p-orig').value], dest = BY_ID[$('p-dest').value];
    const oalt = Math.max(0, num('p-oalt') || 0) * 1000, dalt = Math.max(0, num('p-dalt') || 0) * 1000, aero = $('p-aero').checked;
    const utMode = $('p-mode').value === 'ut' && sys === 'kerbol';
    $('p-phase-wrap').hidden = utMode;
    const c = cal();
    const plan = K.planHohmann({ parent, origin, dest, oalt, dalt, aero });
    const phaseNow = utMode ? K.mod(K.meanLongitude(dest, S.ut) - K.meanLongitude(origin, S.ut), TAU) : (num('p-phase') || 0) * DEG;
    const wait = K.waitForWindow(plan, phaseNow);
    lastPlan = { plan, wait, utMode, origin, dest, aero };

    $('p-hint').textContent = utMode
      ? 'Phase angle comes from the circular-orbit model at the UT in the top bar. Eccentric planets (Moho, Dres, Eeloo, even Duna) can move the real window by days. The porkchop plot finds the true optimum.'
      : (origin ? `Enter ${dest.name}’s phase angle relative to ${origin.name}: positive if it is ahead in the orbit around ${parent.name}.`
        : `Enter how far ${dest.name} is ahead of your ship in its orbit around ${parent.name} (negative if behind).`);

    const oName = origin ? origin.name : 'your ship';
    let r = '';
    r += readout('Required phase', aheadBehind(plan.phase), '', `${dest.name} relative to ${oName} at departure`);
    r += readout('Phase now', aheadBehind(phaseNow), '', utMode ? 'from game time' : 'as entered');
    r += readout('Next window', wait == null ? '—' : K.fmtDur(wait, S.cal), '', utMode && wait != null ? 'depart ' + K.fmtDate(S.ut + wait, S.cal) : `${fmt(wait / c.day, 1)} days from now`, true);
    r += readout('Flight time', K.fmtDur(plan.tH, S.cal), '', utMode && wait != null ? 'arrive ' + K.fmtDate(S.ut + wait + plan.tH, S.cal) : `${fmt(plan.tH / c.day, 1)} days`);
    r += readout(origin ? 'Ejection burn' : 'Transfer burn', fmt(plan.depDv), 'm/s', origin ? `v∞ ${fmt(plan.vinf1)} m/s from a ${fmt(oalt / 1000)} km orbit` : `from a ${fmt(oalt / 1000)} km orbit`, true);
    r += readout(aero ? 'Capture (aero)' : 'Capture burn', aero ? '≈ 0' : fmt(plan.arrDv), 'm/s', `v∞ ${fmt(plan.vinf2)} m/s into ${fmt(dalt / 1000)} km` + (aero ? `; ${fmt(plan.arrDvPropulsive)} m/s if propulsive` : ''));
    r += readout('Total Δv', fmt(plan.total), 'm/s', 'parking orbit to capture orbit', true);
    if (origin) r += readout('Ejection angle', fmt(plan.dep.nuInf, 1) + '°', '', `burn point from ${origin.name}’s ${plan.outward ? 'prograde' : 'retrograde'} vector, trailing side`);
    r += readout('Synodic period', K.fmtDur(plan.synodic, S.cal), '', 'time between windows');
    $('p-readouts').innerHTML = r;
    $('p-live').textContent = `Next window in ${wait == null ? 'unknown' : K.fmtDur(wait, S.cal)}. Total delta-v ${fmt(plan.total)} metres per second.`;

    let w = '<thead><tr><th scope="col">#</th><th scope="col" class="num">' + (utMode ? 'Depart' : 'Depart in') + '</th><th scope="col" class="num">Wait</th><th scope="col" class="num">Arrive</th></tr></thead><tbody>';
    if (wait != null && isFinite(plan.synodic)) for (let k = 0; k < 6; k++) {
      const t = wait + k * plan.synodic;
      w += `<tr><td>${k + 1}</td><td class="num">${utMode ? K.fmtDate(S.ut + t, S.cal) : K.fmtDur(t, S.cal)}</td><td class="num">${K.fmtDur(t, S.cal)}</td><td class="num">${utMode ? K.fmtDate(S.ut + t + plan.tH, S.cal) : '+ ' + K.fmtDur(plan.tH, S.cal)}</td></tr>`;
    }
    $('p-windows').innerHTML = w + '</tbody>';
    $('p-win-meta').textContent = utMode ? 'from current UT' : 'relative to now';
    $('p-actions').hidden = !utMode;

    lastPlanDraw = [plan, phaseNow, origin ? origin.name : 'Ship', dest.name, parent];
    drawTransfer(...lastPlanDraw);

    const rows = [['\\mu', plan.mu, U.mu], ['r_1', plan.r1, U.m], ['r_2', plan.r2, U.m], ['a_t', plan.aT, U.m],
      ['v_c(r_1)', plan.vc1, U.ms], ['v_{t,1}', plan.vt1, U.ms], ['v_c(r_2)', plan.vc2, U.ms], ['v_{t,2}', plan.vt2, U.ms],
      ['v_{\\infty,1}', plan.vinf1, U.ms], ['v_{\\infty,2}', plan.vinf2, U.ms], ['t_H', plan.tH, U.s], ['n_1', plan.n1, U.radps], ['n_2', plan.n2, U.radps],
      ['\\phi', plan.phase / DEG, U.deg], ['\\phi_0', phaseNow / DEG, U.deg], ['\\dot\\phi', plan.omega, U.radps], ['T_{syn}', plan.synodic, U.s], ['\\Delta t_w', wait == null ? NaN : wait, U.s]];
    if (origin) rows.push(['-', 'Ejection at ' + origin.name], ['\\mu_b', origin.gm, U.mu], ['r_p', origin.radius + oalt, U.m], ['v_p', plan.dep.vpe, U.ms], ['e_h', plan.dep.ecc, ''], ['\\nu_\\infty', plan.dep.nuInf, U.deg], ['\\Delta v_{ej}', plan.depDv, U.ms]);
    else rows.push(['-', 'Direct transfer burn'], ['\\Delta v_1', plan.depDv, U.ms]);
    rows.push(['-', 'Capture at ' + dest.name], ['\\mu_d', dest.gm, U.mu], ['r_c', dest.radius + dalt, U.m], ['e_h', plan.arr.ecc, ''], ['\\Delta v_{cap}', plan.arrDv, U.ms], ['\\Delta v_{tot}', plan.total, U.ms]);
    setValues('planner', rows);
  }

  function drawTransfer(plan, phaseNow, oName, dName, parent) {
    const cv = $('p-canvas'), dpr = window.devicePixelRatio || 1, W = 480;
    cv.width = W * dpr; cv.height = W * dpr;
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = cssVar('--plot-bg', '#070b16'); g.fillRect(0, 0, W, W);
    const cx = W / 2, cy = W / 2, sc = (W * 0.40) / Math.max(plan.r1, plan.r2);
    const P = (r, th) => [cx + r * sc * Math.cos(th), cy - r * sc * Math.sin(th)];
    const grid = cssVar('--plot-grid', '#1b2535'), textC = cssVar('--plot-text', '#c8d1e0');
    g.strokeStyle = grid; g.lineWidth = 1;
    for (let k = 1; k <= 4; k++) { g.beginPath(); g.arc(cx, cy, W * 0.115 * k, 0, TAU); g.stroke(); }
    g.beginPath(); g.moveTo(cx - W * 0.47, cy); g.lineTo(cx + W * 0.47, cy); g.moveTo(cx, cy - W * 0.47); g.lineTo(cx, cy + W * 0.47); g.stroke();
    g.fillStyle = parent.color; g.beginPath(); g.arc(cx, cy, 7, 0, TAU); g.fill();
    g.strokeStyle = cssVar('--orbit-line', '#3b4a63'); g.lineWidth = 1.4;
    [plan.r1, plan.r2].forEach(r => { g.beginPath(); g.arc(cx, cy, r * sc, 0, TAU); g.stroke(); });
    const e = Math.abs(plan.r2 - plan.r1) / (plan.r1 + plan.r2), p = plan.aT * (1 - e * e);
    g.strokeStyle = cssVar('--accent', '#ffb454'); g.setLineDash([7, 5]); g.lineWidth = 2; g.beginPath();
    for (let i = 0; i <= 140; i++) {
      const nu = Math.PI * i / 140, r = plan.outward ? p / (1 + e * Math.cos(nu)) : p / (1 - e * Math.cos(nu));
      const [x, y] = P(r, nu); i ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.stroke(); g.setLineDash([]);
    g.font = '600 13px ' + (cssVar('--font-sans', 'system-ui') || 'system-ui'); g.textBaseline = 'middle';
    const dot = (pt, col, rad, fill, label, dy) => {
      g.beginPath(); g.arc(pt[0], pt[1], rad, 0, TAU);
      if (fill) { g.fillStyle = col; g.fill(); } else { g.strokeStyle = col; g.lineWidth = 2; g.stroke(); }
      if (label) { const right = pt[0] > cx; g.textAlign = right ? 'right' : 'left'; const lx = pt[0] + (right ? -11 : 11), ly = pt[1] + dy;
        // halo in the plot background so labels stay legible where they cross an orbit line
        g.lineJoin = 'round'; g.lineWidth = 4; g.strokeStyle = cssVar('--plot-bg', '#080b10'); g.strokeText(label, lx, ly); g.fillStyle = textC; g.fillText(label, lx, ly); }
    };
    const okC = cssVar('--ok', '#7ee0a0');
    dot(P(plan.r1, 0), cssVar('--accent-2', '#6cc4f2'), 6.5, true, oName, -15);
    dot(P(plan.r2, plan.phase), okC, 6.5, true, dName + ' at departure', -15);
    dot(P(plan.r2, Math.PI), okC, 6.5, false, dName + ' at arrival', 16);
    dot(P(plan.r2, phaseNow), cssVar('--text-dim', '#8b9bbd'), 5.5, false, dName + ' now', 15);
    $('p-canvas').setAttribute('aria-label', `Transfer geometry around ${parent.name}: ${dName} must be ${aheadBehind(plan.phase)} of ${oName} at departure; it is currently ${aheadBehind(phaseNow)}.`);
  }

  // ================================================================== 02 PORKCHOP
  const PLANETS = BODIES.filter(b => b.parent === 'kerbol').sort((a, b) => a.sma - b.sma);
  $('k-orig').innerHTML = PLANETS.map(b => opt(b.id, b.name, b.id === 'kerbin')).join('');
  $('k-dest').innerHTML = PLANETS.map(b => opt(b.id, b.name, b.id === 'duna')).join('');
  const PK = { res: null, sel: null, best: null, geo: null };
  const STOPS = [[253, 231, 37], [122, 209, 81], [34, 168, 132], [42, 120, 142], [65, 68, 135], [68, 1, 84]];
  function ramp(t) {
    t = Math.min(1, Math.max(0, t)) * (STOPS.length - 1); const i = Math.min(STOPS.length - 2, Math.floor(t)), f = t - i;
    return STOPS[i].map((v, k) => Math.round(v + (STOPS[i + 1][k] - v) * f));
  }
  function pkPair() {
    if ($('k-orig').value === $('k-dest').value) $('k-dest').value = [...$('k-dest').options].find(o => o.value !== $('k-orig').value).value;
    const o = BY_ID[$('k-orig').value], d = BY_ID[$('k-dest').value];
    $('k-aero').disabled = !(d.atmo > 0); if (!(d.atmo > 0)) $('k-aero').checked = false;
    return [o, d];
  }
  function pkAltDefaults() { const [o, d] = pkPair(); $('k-oalt').value = o.lowOrbit; $('k-dalt').value = d.lowOrbit; }
  function pkAutoRanges() {
    const [o, d] = pkPair(), c = cal();
    const plan = K.planHohmann({ parent: BY_ID.kerbol, origin: o, dest: d, oalt: 0, dalt: 0 });
    $('k-span').value = Math.round(Math.min(1.1 * plan.synodic, 8 * c.year) / c.day);
    $('k-tmin').value = Math.max(2, Math.round(0.45 * plan.tH / c.day));
    $('k-tmax').value = Math.round(1.8 * plan.tH / c.day);
  }
  ['k-orig', 'k-dest'].forEach(id => $(id).addEventListener('change', () => { pkAltDefaults(); pkAutoRanges(); $('k-start').value = 0; pkCompute(); }));
  $('k-auto').onclick = () => { pkAutoRanges(); pkCompute(); };
  $('k-go').onclick = () => pkCompute();
  ['k-metric', 'k-res', 'k-aero'].forEach(id => $(id).addEventListener('change', () => pkCompute()));
  $('k-ceil').addEventListener('input', () => { $('k-ceilv').textContent = (+$('k-ceil').value).toFixed(2); pkDraw(); });

  function pkCompute() {
    const [origin, dest] = pkPair(), c = cal();
    const args = {
      origin, dest, t0: S.ut + Math.max(0, num('k-start') || 0) * c.day, span: Math.max(10, num('k-span') || 10) * c.day,
      tofMin: Math.max(1, num('k-tmin') || 1) * c.day, tofMax: Math.max(2, num('k-tmax') || 2) * c.day, nx: parseInt($('k-res').value, 10),
      oalt: Math.max(0, num('k-oalt') || 0) * 1000, dalt: Math.max(0, num('k-dalt') || 0) * 1000, aero: $('k-aero').checked,
    };
    if (args.tofMax <= args.tofMin) { $('k-detail').innerHTML = '<p class="note note-warn">The longest flight time must be greater than the shortest.</p>'; return; }
    const t0 = performance.now();
    const r = K.porkchop(args); r.args = args; r.origin = origin; r.dest = dest;
    PK.res = r; PK.sel = null; PK.best = null;
    const arr = r[$('k-metric').value] || r.total;
    let best = Infinity, bi = -1;
    for (let q = 0; q < arr.length; q++) if (arr[q] < best) { best = arr[q]; bi = q; }
    if (bi >= 0) { PK.best = [Math.floor(bi / r.ny), bi % r.ny]; PK.sel = PK.best.slice(); }
    $('k-meta').textContent = `${r.nx}×${r.ny} Lambert solutions · ${Math.round(performance.now() - t0)} ms`;
    pkDraw(); pkDetail(PK.sel);
  }

  const M = { L: 78, R: 16, T: 16, B: 58 };
  function niceStep(range, target) {
    const raw = range / target, p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p;
    return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * p;
  }
  function pkDraw() {
    const r = PK.res; if (!r || $('view-porkchop').hidden) return;
    // fixed 900x580 logical frame, bitmap at device resolution so lines and text stay sharp
    const cv = $('k-canvas'), dpr = window.devicePixelRatio || 1, Wc = 900, Hc = 580;
    if (cv.width !== Wc * dpr) { cv.width = Wc * dpr; cv.height = Hc * dpr; }
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const W = Wc - M.L - M.R, H = Hc - M.T - M.B, c = cal();
    g.fillStyle = cssVar('--plot-bg', '#070b16'); g.fillRect(0, 0, Wc, Hc);
    const arr = r[$('k-metric').value] || r.total;
    let mn = Infinity; for (let q = 0; q < arr.length; q++) if (arr[q] < mn) mn = arr[q];
    const ceil = mn * parseFloat($('k-ceil').value);
    $('k-lmin').textContent = fmt(mn) + ' m/s'; $('k-lmax').textContent = fmt(ceil) + '+ m/s';
    const off = document.createElement('canvas'); off.width = r.nx; off.height = r.ny;
    const og = off.getContext('2d'), img = og.createImageData(r.nx, r.ny);
    const bg = cssVar('--plot-bg', '#070b16'), bgRGB = /^#([0-9a-f]{6})$/i.test(bg) ? [1, 3, 5].map(k => parseInt(bg.substr(k, 2), 16)) : [10, 14, 26];
    for (let i = 0; i < r.nx; i++) for (let j = 0; j < r.ny; j++) {
      const v = arr[i * r.ny + j], o = 4 * ((r.ny - 1 - j) * r.nx + i);
      const col = v <= ceil ? ramp((v - mn) / (ceil - mn)) : bgRGB;
      img.data[o] = col[0]; img.data[o + 1] = col[1]; img.data[o + 2] = col[2]; img.data[o + 3] = 255;
    }
    og.putImageData(img, 0, 0);
    g.imageSmoothingEnabled = false; g.drawImage(off, M.L, M.T, W, H);
    const axis = cssVar('--plot-axis', '#3b4a63'), txt = cssVar('--plot-text', '#c8d1e0');
    g.strokeStyle = axis; g.fillStyle = txt; g.lineWidth = 1; g.font = '13px ' + (cssVar('--font-mono', 'monospace') || 'monospace');
    g.strokeRect(M.L + .5, M.T + .5, W, H);
    const spanD = (r.nx - 1) * r.dt / c.day, xs = niceStep(spanD, 6);
    g.textAlign = 'center'; g.textBaseline = 'top';
    for (let d = 0; d <= spanD + 1e-6; d += xs) {
      const x = M.L + ((d * c.day / r.dt) + 0.5) / r.nx * W;
      g.beginPath(); g.moveTo(x, M.T + H); g.lineTo(x, M.T + H + 6); g.stroke();
      g.textAlign = x > M.L + W - 40 ? 'right' : x < M.L + 40 ? 'left' : 'center';
      g.fillText(dayStr(r.t0 + d * c.day, S.cal), x, M.T + H + 10);
    }
    g.font = '600 12px ' + (cssVar('--font-sans', 'system-ui') || 'system-ui'); g.textAlign = 'center';
    g.fillText('DEPARTURE DATE', M.L + W / 2, M.T + H + 34);
    g.font = '13px ' + (cssVar('--font-mono', 'monospace') || 'monospace');
    const t0d = r.tofAt(0) / c.day, t1d = r.tofAt(r.ny - 1) / c.day, ys = niceStep(t1d - t0d, 6);
    g.textAlign = 'right'; g.textBaseline = 'middle';
    for (let d = Math.ceil(t0d / ys) * ys; d <= t1d + 1e-6; d += ys) {
      const y = M.T + H - ((d * c.day / r.dt - r.k0) + 0.5) / r.ny * H;
      g.beginPath(); g.moveTo(M.L - 6, y); g.lineTo(M.L, y); g.stroke(); g.fillText(fmt(d), M.L - 10, y);
    }
    g.save(); g.translate(18, M.T + H / 2); g.rotate(-Math.PI / 2); g.textAlign = 'center';
    g.font = '600 12px ' + (cssVar('--font-sans', 'system-ui') || 'system-ui'); g.fillText('FLIGHT TIME (DAYS)', 0, 0); g.restore();
    const mark = (cell, col, rad) => {
      if (!cell) return;
      const x = M.L + (cell[0] + 0.5) / r.nx * W, y = M.T + H - (cell[1] + 0.5) / r.ny * H;
      g.strokeStyle = col; g.lineWidth = 2.5; g.beginPath(); g.arc(x, y, rad, 0, TAU); g.stroke();
      g.lineWidth = 1.5; g.beginPath(); g.moveTo(x - rad - 7, y); g.lineTo(x + rad + 7, y); g.moveTo(x, y - rad - 7); g.lineTo(x, y + rad + 7); g.stroke();
    };
    mark(PK.best, txt, 11); mark(PK.sel, cssVar('--danger', '#ff6b6b'), 6);
    PK.geo = { W, H };
    cv.setAttribute('aria-label', `Porkchop plot ${r.origin.name} to ${r.dest.name}. Best ${fmt(mn)} metres per second. Focus the plot and use arrow keys to move the selection.`);
  }
  const cellAt = ev => {
    const r = PK.res; if (!r || !PK.geo) return null;
    const cv = $('k-canvas'), b = cv.getBoundingClientRect(), s = 900 / b.width;
    const x = (ev.clientX - b.left) * s - M.L, y = (ev.clientY - b.top) * s - M.T, { W, H } = PK.geo;
    if (x < 0 || y < 0 || x >= W || y >= H) return null;
    return [Math.floor(x / W * r.nx), r.ny - 1 - Math.floor(y / H * r.ny)];
  };
  const kc = $('k-canvas'); kc.tabIndex = 0;
  kc.addEventListener('mousemove', ev => {
    const cell = cellAt(ev), tip = $('k-tip');
    if (!cell) { tip.hidden = true; return; }
    const r = PK.res, v = r.total[cell[0] * r.ny + cell[1]], wrap = kc.parentElement.getBoundingClientRect();
    tip.hidden = false;
    tip.style.left = Math.min(ev.clientX - wrap.left + 14, wrap.width - 210) + 'px'; tip.style.top = (ev.clientY - wrap.top + 14) + 'px';
    tip.innerHTML = isNaN(v) ? 'no solution' : `${dayStr(r.depAt(cell[0]), S.cal)} · ${fmt(r.tofAt(cell[1]) / cal().day)} d<br><b>${fmt(v)} m/s</b>`;
  });
  kc.addEventListener('mouseleave', () => { $('k-tip').hidden = true; });
  kc.addEventListener('click', ev => { const cell = cellAt(ev); if (cell) { PK.sel = cell; pkDraw(); pkDetail(cell); } });
  kc.addEventListener('keydown', e => {
    const r = PK.res; if (!r) return;
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    if (!d && e.key !== 'Home') return;
    e.preventDefault();
    const s = e.key === 'Home' ? PK.best.slice() : (PK.sel || PK.best || [0, 0]).slice();
    if (d) { const step = e.shiftKey ? 10 : 1; s[0] = Math.max(0, Math.min(r.nx - 1, s[0] + d[0] * step)); s[1] = Math.max(0, Math.min(r.ny - 1, s[1] + d[1] * step)); }
    PK.sel = s; pkDraw(); pkDetail(s);
  });

  function pkDetail(cell) {
    const r = PK.res, box = $('k-detail'); if (!r || !cell) return;
    const idx = cell[0] * r.ny + cell[1], dep = r.depAt(cell[0]), tof = r.tofAt(cell[1]), c = cal();
    if (isNaN(r.total[idx])) { box.innerHTML = '<p class="note">No Lambert solution for this cell.</p>'; return; }
    const a = r.args, hyp = K.hyperbolic(r.vinfDep[idx], r.origin.gm, r.origin.radius + a.oalt);
    const hoh = K.planHohmann({ parent: BY_ID.kerbol, origin: r.origin, dest: r.dest, oalt: a.oalt, dalt: a.dalt, aero: a.aero });
    const isBest = PK.best && cell[0] === PK.best[0] && cell[1] === PK.best[1];
    box.innerHTML = `<p class="panel-meta">${r.origin.name} → ${r.dest.name}${isBest ? ' · <span class="badge">best in view</span>' : ''}</p><dl class="kv">${kv([
      ['Depart', K.fmtDate(dep, S.cal)], ['Arrive', K.fmtDate(dep + tof, S.cal)], ['Flight time', `${K.fmtDur(tof, S.cal)} (${fmt(tof / c.day)} d)`],
      ['Departure v∞', fmt(r.vinfDep[idx]) + ' m/s', 1], ['Ejection burn', fmt(r.depDv[idx]) + ' m/s'], ['Ejection angle', fmt(hyp.nuInf, 1) + '°'],
      ['Arrival v∞', fmt(r.vinfArr[idx]) + ' m/s', 1], [a.aero ? 'Capture (aero)' : 'Capture burn', fmt(r.arrDv[idx]) + ' m/s'],
      ['Total Δv', '<b>' + fmt(r.total[idx]) + ' m/s</b>', 1], ['Circular Hohmann estimate', fmt(hoh.total) + ' m/s'],
    ])}</dl><p class="note">Burn on ${r.origin.name}’s trailing side, ${fmt(hyp.nuInf, 0)}° back from the direction you want to leave in (≈ prograde outbound, retrograde inbound).</p>
      <div class="actions"><button class="btn btn-ghost btn-sm" id="k-set-ut">Set clock to 1 day before departure</button></div>`;
    $('k-set-ut').onclick = () => { S.ut = Math.max(0, dep - c.day); save(); renderClock(); };
    $('k-live').textContent = `Selected: depart ${K.fmtDate(dep, S.cal)}, ${fmt(tof / c.day)} days, ${fmt(r.total[idx])} metres per second.`;

    if (S.adv) {
      const sa = K.stateAt(r.origin, dep), sb = K.stateAt(r.dest, dep + tof), L = K.lambert(sa.r, sb.r, tof, BY_ID.kerbol.gm);
      const n1 = Math.sqrt(BY_ID.kerbol.gm / Math.pow(r.origin.sma, 3)), M1 = K.mod(r.origin.m0 + n1 * dep, TAU);
      const rows = [['-', `${r.origin.name} at departure`], ['t_1', dep, U.s], ['M', M1, U.rad], ['E', K.solveKepler(M1, r.origin.ecc), U.rad], ['e', r.origin.ecc, ''], ['r_1', L ? L.r1 : NaN, U.m]];
      if (L) rows.push(['-', 'Lambert solution'], ['\\Delta t', tof, U.s], ['r_2', L.r2, U.m], ['\\Delta\\theta', L.dth / DEG, U.deg], ['A', L.A, U.m], ['z', L.z, ''], ['C(z)', L.C, ''], ['S(z)', L.S, ''], ['y', L.y, U.m],
        ['f', L.f, ''], ['g', L.g, U.s], ['\\dot g', L.gd, ''], ['\\lvert\\mathbf v_1\\rvert', K.norm(L.v1), U.ms], ['\\lvert\\mathbf v_2\\rvert', K.norm(L.v2), U.ms]);
      rows.push(['-', 'Burns'], ['v_{\\infty,1}', r.vinfDep[idx], U.ms], ['e_h', hyp.ecc, ''], ['\\nu_\\infty', hyp.nuInf, U.deg], ['\\Delta v_{ej}', r.depDv[idx], U.ms], ['v_{\\infty,2}', r.vinfArr[idx], U.ms], ['\\Delta v_{cap}', r.arrDv[idx], U.ms], ['\\Delta v_{tot}', r.total[idx], U.ms],
        ['-', 'Grid'], ['\\delta', r.dt, U.s], ['k_0', r.k0, '']);
      setValues('porkchop', rows);
    }
  }

  // ================================================================== 03 DV MAP
  const DV_NODES = BODIES.filter(b => b.lowOrbit > 0);
  $('dv-from').innerHTML = DV_NODES.map(b => opt(b.id, b.name, b.id === 'kerbin')).join('');
  $('dv-to').innerHTML = DV_NODES.map(b => opt(b.id, b.name, b.id === 'mun')).join('');
  const NW = 132, NH = 78, GX = 14, GY = 22;
  function dvMap() {
    const from = BY_ID[$('dv-from').value], aero = $('dv-aero').checked, to = $('dv-to').value;
    const vals = {};
    DV_NODES.forEach(b => { if (b !== from) vals[b.id] = K.routeDv(from, b, { aero }).total; });
    const list = Object.values(vals), mn = Math.min(...list), mx = Math.max(...list);
    // ramp stops short of its near-black end so the dearest boxes stay legible
    const heat = v => { const c = ramp(mx > mn ? 0.7 * Math.log(v / mn) / Math.log(mx / mn) : 0); return `rgb(${c[0]},${c[1]},${c[2]})`; };
    const maxMoons = Math.max(...PLANETS.map(p => kids(p.id).length));
    const W = 14 + PLANETS.length * (NW + GX), H = 44 + (NH + GY) * (maxMoons + 1);
    let links = '', nodes = '';
    const node = (b, x, y) => {
      const isFrom = b === from, v = vals[b.id], col = isFrom ? cssVar('--accent', '#ffb454') : heat(v);
      const sub = isFrom ? 'start orbit' : (b.ascent ? `surface ↑ ≈ ${fmt(b.ascent)}` : 'no surface');
      const label = isFrom ? `${b.name}: start orbit` : `${b.name}: ${fmt(v)} metres per second from ${from.name} orbit`;
      return `<g class="dvnode${isFrom ? ' is-start' : ''}${b.id === to ? ' is-selected' : ''}" data-id="${b.id}" transform="translate(${x},${y})" tabindex="0" role="button" aria-label="${esc(label)}" aria-pressed="${b.id === to}">
        <rect class="dvnode-box" width="${NW}" height="${NH}" rx="6" stroke="${col}"${isFrom ? ' stroke-dasharray="6 4"' : ''}/>
        <circle class="dvnode-dot" cx="${NW - 15}" cy="17" r="5.5" fill="${b.color}"/><text class="dvnode-name" x="12" y="22">${b.name}</text>
        <text class="dvnode-value" x="12" y="51">${isFrom ? 'START' : fmt(v)}</text><text class="dvnode-sub" x="12" y="68">${sub}</text></g>`;
    };
    PLANETS.forEach((p, i) => {
      const x = 14 + i * (NW + GX), y = 34, ms = kids(p.id).sort((a, b) => a.sma - b.sma);
      if (i) links += `<line class="dvlink" x1="${x - GX}" y1="${y + NH / 2}" x2="${x}" y2="${y + NH / 2}"/>`;
      if (ms.length) links += `<line class="dvlink" x1="${x + NW / 2}" y1="${y + NH}" x2="${x + NW / 2}" y2="${y + (NH + GY) * ms.length}"/>`;
      nodes += node(p, x, y);
      ms.forEach((m, j) => { nodes += node(m, x, y + (NH + GY) * (j + 1)); });
    });
    const svg = $('dv-svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.style.minWidth = W * 0.92 + 'px';
    svg.innerHTML = `<text class="dvmap-caption" x="14" y="20">PLANETS OF KERBOL, INNERMOST → OUTERMOST · MOONS BELOW</text>${links}${nodes}`;
  }
  const pickNode = g => { $('dv-to').value = g.dataset.id; dvRender(); const n = document.querySelector(`.dvnode[data-id="${g.dataset.id}"]`); if (n) n.focus(); };
  $('dv-svg').addEventListener('click', ev => { const g = ev.target.closest('.dvnode'); if (g) pickNode(g); });
  $('dv-svg').addEventListener('keydown', ev => { const g = ev.target.closest('.dvnode'); if (g && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); pickNode(g); } });

  function dvRoute() {
    const A = BY_ID[$('dv-from').value], B = BY_ID[$('dv-to').value], aero = $('dv-aero').checked, out = $('dv-out');
    $('dv-up').disabled = A.ascent == null; if (A.ascent == null) $('dv-up').checked = false;
    $('dv-down').disabled = B.landing == null; if (B.landing == null) $('dv-down').checked = false;
    if (A === B) { out.innerHTML = '<p class="note">Pick a destination other than the start.</p>'; return; }
    const opts = { fromSurface: $('dv-up').checked, toSurface: $('dv-down').checked, round: $('dv-round').checked, aero };
    const r = K.fullRoute(A, B, opts), margin = Math.max(0, num('dv-margin') || 0) / 100, one = K.routeDv(A, B, { aero });
    const note = l => [l.vinf ? `v∞ ${fmt(l.vinf)} m/s` : '', l.aero ? `aerocapture; ${fmt(l.propulsive)} m/s if propulsive` : '', l.approx ? '<span class="badge badge-approx">rule of thumb</span>' : ''].filter(Boolean).join(' · ');
    let t = '<div class="table-wrap"><table class="table"><thead><tr><th scope="col">Leg</th><th scope="col" class="num">Δv (m/s)</th><th scope="col">Notes</th></tr></thead><tbody>';
    r.legs.forEach(l => { t += `<tr><td>${esc(l.label)}</td><td class="num answer">${l.approx ? '≈ ' : ''}${fmt(l.dv)}</td><td class="muted">${note(l)}</td></tr>`; });
    t += `<tr class="row-total"><td>Total</td><td class="num answer">${fmt(r.total)}</td><td></td></tr>`;
    t += `<tr class="row-total"><td>With ${fmt(margin * 100)} % margin</td><td class="num answer">${fmt(r.total * (1 + margin))}</td><td class="muted">design for this</td></tr></tbody></table></div>`;
    t += `<p class="note">One-way Hohmann flight ≈ ${K.fmtDur(one.transferTime, S.cal)} around ${one.parent.name}. Windows still apply: use the transfer planner and porkchop plot to time it.</p>`;
    t += '<div class="actions"><button class="btn btn-primary" id="dv-to-rocket">Use as the Rocket Δv target</button></div>';
    out.innerHTML = t;
    $('dv-meta').textContent = `${A.name} → ${B.name}`;
    $('dv-live').textContent = `${A.name} to ${B.name}: ${fmt(r.total)} metres per second, ${fmt(r.total * (1 + margin))} with margin.`;
    $('dv-to-rocket').onclick = () => { $('r-target').value = Math.round(r.total * (1 + margin)); $('r-goal').value = ''; showView('rocket'); };

    const rows = [['-', 'Transfer around the common parent'], ['\\mathcal C', one.parent.name, ''], ['\\mu_{\\mathcal C}', one.parent.gm, U.mu], ['r_1', one.r1, U.m], ['r_2', one.r2, U.m], ['a_t', one.aT, U.m],
      ['v_{\\infty,1}^{(\\mathcal C)}', one.vinfTop1, U.ms], ['v_{\\infty,2}^{(\\mathcal C)}', one.vinfTop2, U.ms]];
    if (one.steps.length) { rows.push(['-', 'Excess speed down each chain']); one.steps.forEach(st => rows.push([`v_\\infty\\ \\text{at ${st.body.name}}`, st.vinf, U.ms])); }
    rows.push(['-', 'Burns']); one.legs.forEach((l, i) => rows.push([`\\Delta v_{${i + 1}}`, l.dv, U.ms]));
    rows.push(['\\Delta v_{route}', r.total, U.ms], ['\\kappa', margin, ''], ['\\Delta v_{design}', r.total * (1 + margin), U.ms]);
    setValues('dvmap', rows);
  }
  function dvRender() { dvMap(); dvRoute(); }
  ['dv-from', 'dv-aero'].forEach(id => $(id).addEventListener('change', dvRender));
  ['dv-to', 'dv-up', 'dv-down', 'dv-round', 'dv-margin'].forEach(id => $(id).addEventListener('input', dvRender));

  // ================================================================== 04 ORBIT & BURN
  ['o-body', 'm-body'].forEach(id => { $(id).innerHTML = bodyOptions('kerbin'); });
  let OV = {};
  function calcOrbit() {
    const b = bodyById($('o-body').value); let pe = num('o-pe') * 1000, ap = num('o-ap') * 1000;
    if (!isFinite(pe) || !isFinite(ap)) return; if (pe > ap) [pe, ap] = [ap, pe];
    const rp = b.radius + pe, ra = b.radius + ap, a = (rp + ra) / 2, e = (ra - rp) / (ra + rp);
    const vp = K.visViva(b.gm, rp, a), va = K.visViva(b.gm, ra, a), T = K.period(b.gm, a), warn = [];
    if (pe < 0) warn.push('periapsis below the surface'); else if (pe < b.atmo) warn.push('periapsis inside the atmosphere');
    if (isFinite(b.soi) && ra > b.soi) warn.push('apoapsis outside the sphere of influence');
    const sync = b.rot ? K.syncAlt(b) : NaN, syncOK = isFinite(sync) && sync > 0 && sync < b.soi;
    const ca = K.vCirc(b.gm, ra) - va, cp = vp - K.vCirc(b.gm, rp), de = K.vEsc(b.gm, rp) - vp;
    $('o-out').innerHTML = kv([['Semi-major axis', fmt(a / 1000, 1) + ' km'], ['Eccentricity', e.toFixed(4)], ['Period', `${K.fmtDur(T, S.cal)} · ${fmt(T)} s`],
      ['Speed at periapsis', fmt(vp, 1) + ' m/s', 1], ['Speed at apoapsis', fmt(va, 1) + ' m/s'],
      ['Circularise at apoapsis', fmt(ca, 1) + ' m/s', 1], ['Circularise at periapsis', fmt(cp, 1) + ' m/s retro'], ['Escape from periapsis', fmt(de, 1) + ' m/s'],
      ['Surface gravity', fmt(K.surfaceG(b), 2) + ' m/s²', 1], ['Synchronous altitude', syncOK ? fmt(sync / 1000, 1) + ' km' : '— (outside SOI)']]) +
      (warn.length ? `<dt class="kv-sep">Warning</dt><dd class="kv-sep warn">${warn.join('; ')}</dd>` : '');
    OV.orbit = [['-', 'Orbit around ' + b.name], ['\\mu', b.gm, U.mu], ['R', b.radius, U.m], ['r_p', rp, U.m], ['r_a', ra, U.m], ['a', a, U.m], ['e', e, ''], ['T', T, U.s], ['v_p', vp, U.ms], ['v_a', va, U.ms],
      ['h', rp * vp, U.m2s], ['\\Delta v_a', ca, U.ms], ['\\Delta v_p', cp, U.ms], ['v_{esc}(r_p)', K.vEsc(b.gm, rp), U.ms], ['\\Delta v_{esc}', de, U.ms], ['g', K.surfaceG(b), U.ms2], ['h_{sync}', syncOK ? sync : NaN, U.m]];
  }
  function calcBurn() {
    const dv = num('b-dv'), m = num('b-m'), f = num('b-f'), isp = num('b-isp');
    if (![dv, m, f, isp].every(isFinite) || m <= 0 || f <= 0 || isp <= 0) { $('b-out').innerHTML = kv([['Check inputs', 'mass, thrust and Isp must be positive']]); return; }
    const r = K.burn({ dv, mass: m, thrust: f, isp });
    $('b-out').innerHTML = kv([['Burn time', secStr(r.time)], ['Start burn before node', secStr(r.lead)], ['Propellant used', fmt(r.fuel * 1000) + ' kg', 1], ['Mass after burn', fmt(r.mf, 3) + ' t'], ['Exhaust velocity', fmt(r.ve, 0) + ' m/s']]);
    OV.burn = [['-', 'Burn'], ['v_e', r.ve, U.ms], ['\\dot m', r.mdot * 1000, U.kgps], ['m_0', m * 1000, U.kg], ['m_f', r.mf * 1000, U.kg], ['t_b', r.time, U.s], ['t_{1/2}', r.lead, U.s], ['t_b/2', r.time / 2, U.s]];
  }
  function calcManeuver() {
    const b = bodyById($('m-body').value), r1 = b.radius + num('m-a1') * 1000, r2 = b.radius + num('m-a2') * 1000, di = Math.abs(num('m-di')) * DEG;
    if (![r1, r2, di].every(isFinite) || r1 <= 0 || r2 <= 0) return;
    const aT = (r1 + r2) / 2, d1 = Math.abs(K.visViva(b.gm, r1, aT) - K.vCirc(b.gm, r1)), d2 = Math.abs(K.vCirc(b.gm, r2) - K.visViva(b.gm, r2, aT));
    const p1 = 2 * K.vCirc(b.gm, r1) * Math.sin(di / 2), p2 = 2 * K.vCirc(b.gm, r2) * Math.sin(di / 2), tt = Math.PI * Math.sqrt(aT ** 3 / b.gm);
    $('m-out').innerHTML = kv([['Burn 1', fmt(d1, 1) + ' m/s'], ['Burn 2', fmt(d2, 1) + ' m/s'], ['Hohmann total', fmt(d1 + d2, 1) + ' m/s'], ['Transfer time', K.fmtDur(tt, S.cal)],
      ['Plane change in orbit 1', fmt(p1, 1) + ' m/s', 1], ['Plane change in orbit 2', fmt(p2, 1) + ' m/s']]);
    OV.man = [['-', 'Maneuvers around ' + b.name], ['r_1', r1, U.m], ['r_2', r2, U.m], ['\\Delta v_1', d1, U.ms], ['\\Delta v_2', d2, U.ms], ['t_H', tt, U.s], ['\\Delta i', di / DEG, U.deg], ['\\Delta v_{\\Delta i}(r_1)', p1, U.ms], ['\\Delta v_{\\Delta i}(r_2)', p2, U.ms]];
  }
  const orbitValues = () => setValues('orbit', [...(OV.orbit || []), ...(OV.burn || []), ...(OV.man || [])]);
  ['o-body', 'o-pe', 'o-ap'].forEach(id => $(id).addEventListener('input', () => { calcOrbit(); orbitValues(); }));
  ['b-dv', 'b-m', 'b-f', 'b-isp'].forEach(id => $(id).addEventListener('input', () => { calcBurn(); orbitValues(); }));
  ['m-body', 'm-a1', 'm-a2', 'm-di'].forEach(id => $(id).addEventListener('input', () => { calcManeuver(); orbitValues(); }));
  // custom body
  const CF = { 'c-radius': 'radius', 'c-g': 'g', 'c-rot': 'rot', 'c-atmo': 'atmo' };
  Object.entries(CF).forEach(([id, k]) => {
    $(id).value = S.custom[k];
    $(id).addEventListener('input', () => {
      const v = parseFloat($(id).value); if (isFinite(v)) S.custom[k] = v; save();
      customHint(); refreshView(current);
    });
  });
  function customHint() { const b = customBody(); $('c-hint').textContent = `μ = gR² = ${b.gm.toExponential(4)} m³/s². Values persist in this browser.`; }

  // ================================================================== 05 ROCKET
  $('r-body').innerHTML = bodyOptions('kerbin');
  $('r-goal').innerHTML = opt('', 'Custom value') + BODIES.filter(b => b.ascent).map(b => opt(b.ascent, `Surface → low orbit of ${b.name} (≈ ${fmt(b.ascent)})`)).join('');
  if (!Array.isArray(S.stages) || !S.stages.length) S.stages = [{ wet: 22, dry: 8.5, thrust: 570, isp: 280 }, { wet: 9, dry: 3.2, thrust: 250, isp: 345 }];
  $('r-goal').onchange = () => { if ($('r-goal').value) $('r-target').value = $('r-goal').value; calcRocket(); };
  $('r-target').addEventListener('input', () => { $('r-goal').value = ''; calcRocket(); });
  ['r-payload', 'r-body'].forEach(id => $(id).addEventListener('input', calcRocket));
  $('r-add').onclick = () => { S.stages.push({ wet: 3, dry: 1.2, thrust: 60, isp: 345 }); save(); renderStages(); const last = document.querySelector('.stage:last-child input'); if (last) last.focus(); };
  const SF = [['wet', 'Wet mass', 't', 0.01], ['dry', 'Dry mass', 't', 0.01], ['thrust', 'Thrust', 'kN', 0.1], ['isp', 'Isp', 's', 1]];
  function renderStages() {
    const n = S.stages.length;
    $('r-stages').innerHTML = S.stages.map((s, i) => `<div class="stage" data-i="${i}" role="group" aria-labelledby="r-st-${i}">
      <div class="stage-head"><span class="stage-title" id="r-st-${i}">Stage ${i + 1}</span><span class="stage-tag">${i === 0 ? 'fires first' : i === n - 1 ? 'top stage' : 'middle'}</span>${n > 1 ? `<button class="btn btn-sm btn-ghost" data-del="${i}" aria-label="Remove stage ${i + 1}">Remove</button>` : ''}</div>
      <div class="stage-body"><div class="fields">${SF.map(([k, l, u, st]) => `<div class="field"><label class="field-label" for="r-${k}-${i}">${l} <span class="unit">${u}</span></label><input class="input" id="r-${k}-${i}" data-k="${k}" type="number" min="0" step="${st}" value="${s[k]}"></div>`).join('')}</div>
      <dl class="kv stage-out" id="r-out-${i}"></dl></div></div>`).join('');
    calcRocket();
  }
  $('r-stages').addEventListener('input', ev => {
    const st = ev.target.closest('.stage'), k = ev.target.dataset.k; if (!st || !k) return;
    S.stages[+st.dataset.i][k] = parseFloat(ev.target.value); save(); calcRocket();
  });
  $('r-stages').addEventListener('click', ev => { const d = ev.target.dataset.del; if (d !== undefined) { S.stages.splice(+d, 1); save(); renderStages(); } });

  function calcRocket() {
    const body = bodyById($('r-body').value), g = K.surfaceG(body), payload = Math.max(0, num('r-payload') || 0);
    let total = 0, ok = true, prod = 1;
    const vals = [['m_{pl}', payload * 1000, U.kg], ['g', g, U.ms2]];
    S.stages.forEach((s, i) => {
      const above = payload + S.stages.slice(i + 1).reduce((a, x) => a + (x.wet || 0), 0);
      const m0 = above + s.wet, m1 = above + s.dry, el = $('r-out-' + i); if (!el) return;
      if (!(s.wet > s.dry && s.dry > 0 && s.isp > 0 && s.thrust > 0)) { ok = false; el.innerHTML = kv([['Check inputs', '<span class="bad">wet &gt; dry &gt; 0; thrust, Isp &gt; 0</span>']]); return; }
      const dv = K.stageDv(s.isp, m0, m1), tb = (m0 - m1) * s.isp * G0 / s.thrust, twr = s.thrust / (m0 * g);
      total += dv; prod *= m0 / m1;
      el.innerHTML = kv([['Δv', `<b>${fmt(dv)}</b> m/s`], ['TWR at ignition', `<span class="${twr < 1 ? 'bad' : ''}">${twr.toFixed(2)}${twr < 1 ? ' (cannot lift off here)' : ''}</span>`], ['Burn time', secStr(tb)], ['Mass', `${fmt(m0, 2)} → ${fmt(m1, 2)} t`]]);
      const k = i + 1;
      vals.push(['-', 'Stage ' + k], [`m_{0,${k}}`, m0 * 1000, U.kg], [`m_{f,${k}}`, m1 * 1000, U.kg], [`\\ln(m_{0,${k}}/m_{f,${k}})`, Math.log(m0 / m1), ''], [`\\Delta v_{${k}}`, dv, U.ms], [`\\mathrm{TWR}_{${k}}`, twr, ''], [`t_{b,${k}}`, tb, U.s]);
    });
    const launch = payload + S.stages.reduce((a, s) => a + (s.wet || 0), 0);
    const target = num('r-target') || 0, margin = total - target;
    $('r-total').innerHTML = readout('Total Δv', ok ? fmt(total) : '—', 'm/s', 'sum of all stages', true) +
      (target > 0 && ok ? readout('Margin vs target', `<span class="${margin >= 0 ? 'ok' : 'bad'}">${margin >= 0 ? '+' : '−'}${fmt(Math.abs(margin))}</span>`, 'm/s', margin >= 0 ? 'enough Δv on paper' : 'short of the target') : '') +
      readout('Launch mass', fmt(launch, 2), 't', `TWR reference: ${body.name}, g = ${g.toFixed(2)} m/s²`) +
      readout('Payload fraction', ok ? fmt(100 * payload / launch, 2) : '—', '%', 'payload ÷ launch mass');
    vals.push(['-', 'Vehicle'], ['\\sum_k \\Delta v_k', total, U.ms], ['\\prod_k m_{0,k}/m_{f,k}', prod, ''], ['m_{pl}/m_{0,1}', payload / launch, '']);
    setValues('rocket', vals);
  }

  // ================================================================== 06 BODIES
  function renderBodies() {
    let t = '<thead><tr><th scope="col">Body</th><th scope="col" class="num">Radius (km)</th><th scope="col" class="num">g (m/s²)</th><th scope="col" class="num">GM (m³/s²)</th><th scope="col" class="num">SOI (km)</th><th scope="col" class="num">Atmo (km)</th><th scope="col" class="num">SMA (km)</th><th scope="col" class="num">Period</th><th scope="col" class="num">e</th><th scope="col" class="num">i (°)</th><th scope="col" class="num">Low orbit (km)</th><th scope="col" class="num">Orbit speed (m/s)</th><th scope="col" class="num">Escape from it (m/s)</th><th scope="col" class="num">Sync alt (km)</th><th scope="col" class="num">Ascent ≈ (m/s)</th></tr></thead><tbody>';
    const row = b => {
      const lo = b.lowOrbit ? b.radius + b.lowOrbit * 1000 : null, sync = b.rot ? K.syncAlt(b) : NaN;
      return `<tr><th scope="row"><span aria-hidden="true" style="display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:8px;background:${b.color}"></span>${b.name}</th><td class="num">${fmt(b.radius / 1000, 1)}</td><td class="num">${K.surfaceG(b).toFixed(2)}</td><td class="num">${b.gm.toExponential(3)}</td><td class="num">${isFinite(b.soi) ? fmt(b.soi / 1000, 1) : '∞'}</td><td class="num">${b.atmo ? fmt(b.atmo / 1000) : '—'}</td>
        <td class="num">${b.sma ? fmt(b.sma / 1000) : '—'}</td><td class="num">${b.sma ? K.fmtDur(K.period(BY_ID[b.parent].gm, b.sma), S.cal) : '—'}</td><td class="num">${b.ecc != null ? b.ecc : '—'}</td><td class="num">${b.inc != null ? b.inc : '—'}</td>
        <td class="num">${b.lowOrbit || '—'}</td><td class="num">${lo ? fmt(K.vCirc(b.gm, lo)) : '—'}</td><td class="num">${lo ? fmt(K.vEsc(b.gm, lo) - K.vCirc(b.gm, lo)) : '—'}</td>
        <td class="num">${isFinite(sync) && sync < b.soi && sync > 0 ? fmt(sync / 1000) : '—'}</td><td class="num">${b.ascent ? fmt(b.ascent) : '—'}</td></tr>`;
    };
    t += `<tr class="row-group"><td colspan="15">Star</td></tr>` + row(BY_ID.kerbol);
    PLANETS.forEach(p => { t += `<tr class="row-group"><td colspan="15">${p.name} system</td></tr>` + row(p); kids(p.id).sort((a, b) => a.sma - b.sma).forEach(m => { t += row(m); }); });
    $('b-table').innerHTML = t + '</tbody>';
    if (S.adv) {
      buildAdv('bodies');
      const b = BY_ID[$('adv-bod-body').value], P = BY_ID[b.parent], lo = b.radius + b.lowOrbit * 1000;
      setValues('bodies', [['\\mu', b.gm, U.mu], ['\\mu_P', P.gm, U.mu], ['R', b.radius, U.m], ['g', K.surfaceG(b), U.ms2], ['v_{esc}', K.vEsc(b.gm, b.radius), U.ms],
        ['h', b.lowOrbit * 1000, U.m], ['v_c', K.vCirc(b.gm, lo), U.ms], ['\\Delta v_{esc}', (Math.SQRT2 - 1) * K.vCirc(b.gm, lo), U.ms],
        ['a', b.sma, U.m], ['e', b.ecc || 0, ''], ['r_{SOI}', K.laplaceSOI(b), U.m], ['r_{SOI}\\ \\text{(stock)}', b.soi, U.m], ['r_H', b.sma * (1 - (b.ecc || 0)) * Math.cbrt(b.gm / (3 * P.gm)), U.m],
        ['T', K.period(P.gm, b.sma), U.s], ['T_{rot}', b.rot, U.s], ['h_{sync}', K.syncAlt(b), U.m], ['v_{rot}', TAU * b.radius / b.rot, U.ms]]);
    }
  }

  // ================================================================== app install (PWA) — optional everywhere
  let deferredInstall = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredInstall = e; $('install').hidden = false; });
  $('install').onclick = async () => { if (!deferredInstall) return; deferredInstall.prompt(); try { await deferredInstall.userChoice; } catch (e) { /* ignore */ } deferredInstall = null; $('install').hidden = true; };
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && window.top === window.self) {
    window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => { /* not available here (e.g. sandboxed frame) */ }); });
  }

  // ================================================================== boot
  fillEndpoints('kerbin', 'duna');
  pkAltDefaults(); pkAutoRanges();
  customHint(); renderClock(); renderStages();
  applyTheme(); applyMode();
  showView(current);
})();
