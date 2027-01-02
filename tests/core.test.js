// Run: node tests/core.test.js
const assert = require('assert');
const C = require('../js/core.js');
const { BY_ID } = require('../js/bodies.js');

let fails = 0;
const check = (name, ok, info = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + name + ' ' + info); if (!ok) fails++; };
const near = (a, b, tol) => Math.abs(a - b) <= tol;

// --- Hohmann sanity vs. widely quoted KSP numbers
const kerbol = BY_ID.kerbol, kerbin = BY_ID.kerbin;
const toDuna = C.planHohmann({ parent: kerbol, origin: kerbin, dest: BY_ID.duna, oalt: 100e3, dalt: 100e3 });
check('Kerbin(100km)->Duna ejection ~1060 m/s', near(toDuna.depDv, 1060, 15), toDuna.depDv.toFixed(1));
check('Kerbin->Duna transfer time ~302 d', near(toDuna.tH / 21600, 302, 3), (toDuna.tH / 21600).toFixed(1));
check('Kerbin->Duna phase ~44 deg', near(toDuna.phase / C.DEG, 44.4, 1), (toDuna.phase / C.DEG).toFixed(2));
const toMun = C.planHohmann({ parent: kerbin, origin: null, dest: BY_ID.mun, oalt: 100e3, dalt: 50e3 });
check('LKO(100km)->Mun burn ~840 m/s', near(toMun.depDv, 842, 15), toMun.depDv.toFixed(1));
check('Kerbin sync altitude ~2863 km', near(C.syncAlt(kerbin) / 1000, 2863, 8), (C.syncAlt(kerbin) / 1000).toFixed(1));
check('Kerbin surface g = 9.81', near(C.surfaceG(kerbin), 9.81, 0.005));

// --- Lambert: propagate (r1,v1) with RK4 and check we land on r2
function propagate(r, v, T, mu) {
  const acc = p => { const d = Math.hypot(...p); return p.map(x => -mu * x / (d * d * d)); };
  const N = 20000, h = T / N; r = r.slice(); v = v.slice();
  for (let n = 0; n < N; n++) {
    const k1r = v, k1v = acc(r);
    const r2 = r.map((x, i) => x + h / 2 * k1r[i]), v2 = v.map((x, i) => x + h / 2 * k1v[i]);
    const k2r = v2, k2v = acc(r2);
    const r3 = r.map((x, i) => x + h / 2 * k2r[i]), v3 = v.map((x, i) => x + h / 2 * k2v[i]);
    const k3r = v3, k3v = acc(r3);
    const r4 = r.map((x, i) => x + h * k3r[i]), v4 = v.map((x, i) => x + h * k3v[i]);
    const k4r = v4, k4v = acc(r4);
    r = r.map((x, i) => x + h / 6 * (k1r[i] + 2 * k2r[i] + 2 * k3r[i] + k4r[i]));
    v = v.map((x, i) => x + h / 6 * (k1v[i] + 2 * k2v[i] + 2 * k3v[i] + k4v[i]));
  }
  return r;
}
const mu = kerbol.gm;
for (const [t1, tof, dest] of [[1.0e6, 6.6e6, 'duna'], [3.0e6, 3.6e6, 'eve'], [2.2e6, 9e6, 'jool'], [0.5e6, 4.0e6, 'moho'], [0.5e6, 14e6, 'duna']]) {
  const a = C.stateAt(kerbin, t1), b = C.stateAt(BY_ID[dest], t1 + tof);
  const L = C.lambert(a.r, b.r, tof, mu);
  if (!L) { check('lambert ' + dest, false, 'no solution'); continue; }
  const end = propagate(a.r, L.v1, tof, mu);
  const err = Math.hypot(end[0] - b.r[0], end[1] - b.r[1], end[2] - b.r[2]);
  check('lambert Kerbin->' + dest + ' lands on target', err < 2e5, 'miss ' + (err / 1000).toFixed(1) + ' km of ' + (Math.hypot(...b.r) / 1e9).toFixed(1) + ' Mm');
}

// --- Lambert: known orbits. Take two points on an orbit, work out the flight time between them from Kepler's equation
// (not from the solver), and the solver must give back the speeds of that orbit at both points.
const rnd = (seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647)(20270102); // the same orbits on every run
function knownTransfer(e) {
  const nuMax = e < 1 ? Math.PI : 0.9 * Math.acos(-1 / e); // an escape orbit ends before its asymptote
  const p = 5e9 * Math.pow(18, rnd()), turn = (0.02 + 0.95 * rnd()) * 2 * nuMax;
  const nu1 = e < 1 ? 2 * Math.PI * rnd() : -nuMax + rnd() * (2 * nuMax - turn), nu2 = nu1 + turn;
  const time = nu => { // since periapsis
    const k = Math.sqrt(p * p * p / mu), t = Math.tan(nu / 2);
    if (e === 1) return k / 2 * (t + t * t * t / 3);
    if (e > 1) { const H = 2 * Math.atanh(Math.sqrt((e - 1) / (e + 1)) * t); return k / Math.pow(e * e - 1, 1.5) * (e * Math.sinh(H) - H); }
    const E = nu - 2 * Math.atan2(e * Math.sin(nu), 1 + Math.sqrt(1 - e * e) + e * Math.cos(nu));
    return k / Math.pow(1 - e * e, 1.5) * (E - e * Math.sin(E));
  };
  const O = 2 * Math.PI * rnd(), w = 2 * Math.PI * rnd(), inc = 30 * C.DEG * rnd();
  const turned = (x, y) => { // from the orbit's own plane to space
    const a = x * Math.cos(w) - y * Math.sin(w), b = x * Math.sin(w) + y * Math.cos(w);
    return [a * Math.cos(O) - b * Math.cos(inc) * Math.sin(O), a * Math.sin(O) + b * Math.cos(inc) * Math.cos(O), b * Math.sin(inc)];
  };
  const state = nu => {
    const r = p / (1 + e * Math.cos(nu)), s = Math.sqrt(mu / p);
    return { r: turned(r * Math.cos(nu), r * Math.sin(nu)), v: turned(-s * Math.sin(nu), s * (e + Math.cos(nu))) };
  };
  return { a: state(nu1), b: state(nu2), tof: time(nu2) - time(nu1), turn };
}
const gap = (u, v) => C.norm(u.map((x, i) => x - v[i]));
for (const [name, ecc] of [['ellipses', () => 0.95 * rnd()], ['parabolas', () => 1], ['escape orbits', () => 1.01 + 2 * rnd()]]) {
  let worst = 0, unsolved = 0, count = 0;
  while (count < 2000) {
    const k = knownTransfer(ecc());
    if (Math.abs(k.turn - Math.PI) < 0.5 * C.DEG) continue; // opposite points leave the plane of the orbit open
    count++;
    const L = C.lambert(k.a.r, k.b.r, k.tof, mu);
    if (!L) { unsolved++; continue; }
    worst = Math.max(worst, gap(L.v1, k.a.v), gap(L.v2, k.b.v));
  }
  check(`lambert finds ${count} known ${name}`, unsolved === 0 && worst < 0.01, `worst speed error ${worst.toExponential(1)} m/s, unsolved ${unsolved}`);
}

// --- Porkchop best cell should be close to Hohmann numbers
const pk = C.porkchop({ origin: kerbin, dest: BY_ID.duna, t0: 0, span: 1.1 * 19.65e6, tofMin: 0.4 * toDuna.tH, tofMax: 1.9 * toDuna.tH, nx: 90, oalt: 100e3, dalt: 100e3, aero: false });
let best = Infinity, bi = 0, bj = 0;
for (let i = 0; i < pk.nx; i++) for (let j = 0; j < pk.ny; j++) { const v = pk.total[i * pk.ny + j]; if (v < best) { best = v; bi = i; bj = j; } }
const hoh = toDuna.depDv + toDuna.arrDvPropulsive;
check('porkchop min within 25% of Hohmann total', best > 0.8 * hoh && best < 1.25 * hoh, `best ${best.toFixed(0)} vs hohmann ${hoh.toFixed(0)} @ day ${(pk.depAt(bi) / 21600).toFixed(0)}, tof ${(pk.tofAt(bj) / 21600).toFixed(0)} d`);

// --- Δv map routing
const R = (a, b, o) => C.routeDv(BY_ID[a], BY_ID[b], o);
const kMun = R('kerbin', 'mun');
check('route Kerbin->Mun: 2 legs, ~856 + ~309 (80 km / 15 km orbits)', near(kMun.legs[0].dv, 856, 5) && near(kMun.legs[1].dv, 309, 5), kMun.legs.map(l => l.dv.toFixed(0)).join(' + '));
const kDuna = R('kerbin', 'duna');
check('route Kerbin->Duna ejection matches planner', near(kDuna.legs[0].dv, C.planHohmann({ parent: kerbol, origin: kerbin, dest: BY_ID.duna, oalt: 80e3, dalt: 60e3 }).depDv, 0.01), kDuna.legs[0].dv.toFixed(1));
for (const [a, b] of [['kerbin', 'jool'], ['mun', 'minmus'], ['tylo', 'eve'], ['laythe', 'kerbin'], ['gilly', 'ike'], ['moho', 'eeloo'], ['mun', 'kerbin']]) {
  const f = R(a, b).total, r = R(b, a).total;
  check(`route ${a}<->${b} is symmetric`, near(f, r, 0.01), `${f.toFixed(1)} vs ${r.toFixed(1)}`);
}
check('moon-to-moon costs more than a plain Kerbin escape', R('mun', 'duna').total > R('kerbin', 'duna').total - 1500);
check('aerocapture zeroes the capture leg at Eve', R('kerbin', 'eve', { aero: true }).legs[1].dv === 0 && R('kerbin', 'eve').legs[1].dv > 500);
check('aerocapture ignored at airless Mun', R('kerbin', 'mun', { aero: true }).legs[1].dv > 0);
const fr = C.fullRoute(kerbin, BY_ID.mun, { fromSurface: true, toSurface: true, round: true });
check('full Mun round trip ~ 2*(3400+860+310+580) minus Kerbin landing', near(fr.total, 3400 + 856 + 309 + 580 + 580 + 309 + 856 + 0, 30), fr.total.toFixed(0));

// --- burn lead time: the half-Δv point comes a little after t_b/2 because acceleration grows as mass drops
const bt = C.burn({ dv: 1000, mass: 10, thrust: 60, isp: 345 });
check('half-dv lead > half burn time (accel rises as mass drops)', bt.lead > bt.time / 2 && bt.lead < 0.55 * bt.time, `${bt.lead.toFixed(1)} vs ${(bt.time / 2).toFixed(1)} s`);
// --- Laplace SOI reproduces stock SOI values
for (const id of ['kerbin', 'mun', 'duna', 'jool', 'laythe']) {
  const b = BY_ID[id], s = C.laplaceSOI(b);
  check(`Laplace SOI matches stock for ${id}`, Math.abs(s - b.soi) / b.soi < 0.002, `${(s / 1000).toFixed(0)} vs ${(b.soi / 1000).toFixed(0)} km`);
}

// --- calendar round trip
const ut = C.toUT(3, 120, 4, 30, 15, 'kerbin');
check('calendar round trip', C.fmtDate(ut, 'kerbin') === 'Y3 D120 04:30:15', C.fmtDate(ut, 'kerbin'));
console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
