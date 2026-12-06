/* Orbital mechanics + KSP calendar helpers. No DOM access: runs in the browser and in Node (see tests/). */
(function (root) {
  'use strict';
  const BODIES = (typeof module !== 'undefined' && module.exports) ? require('./bodies.js') : root.KSPBodies;
  const { BY_ID } = BODIES;

  const TAU = 2 * Math.PI, DEG = Math.PI / 180, G0 = 9.80665;
  const mod = (a, n) => ((a % n) + n) % n;
  const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = a => Math.sqrt(dot(a, a));
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

  // ---------- basic two-body ----------
  const vCirc = (mu, r) => Math.sqrt(mu / r);
  const vEsc = (mu, r) => Math.sqrt(2 * mu / r);
  const period = (mu, a) => TAU * Math.sqrt(a * a * a / mu);
  const visViva = (mu, r, a) => Math.sqrt(mu * (2 / r - 1 / a));
  const surfaceG = b => b.gm / (b.radius * b.radius);
  const syncAlt = b => Math.cbrt(b.gm * b.rot * b.rot / (TAU * TAU)) - b.radius;
  /** Laplace sphere of influence r = a (mu/mu_parent)^(2/5). */
  const laplaceSOI = b => b.parent ? b.sma * Math.pow(b.gm / BY_ID[b.parent].gm, 0.4) : Infinity;

  function solveKepler(M, e) {
    M = mod(M, TAU);
    let E = e < 0.8 ? M : Math.PI;
    for (let i = 0; i < 60; i++) {
      const dE = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
      E -= dE;
      if (Math.abs(dE) < 1e-13) break;
    }
    return E;
  }

  /** Position/velocity of a body orbiting its parent at universal time t (parent-centred inertial frame). */
  function stateAt(body, t) {
    const parent = BY_ID[body.parent];
    const mu = parent.gm, a = body.sma, e = body.ecc || 0;
    const n = Math.sqrt(mu / (a * a * a));
    const E = solveKepler((body.m0 || 0) + n * t, e);
    const cE = Math.cos(E), sE = Math.sin(E), sq = Math.sqrt(1 - e * e);
    const rr = a * (1 - e * cE), k = Math.sqrt(mu * a) / rr;
    const xp = a * (cE - e), yp = a * sq * sE, vxp = -k * sE, vyp = k * sq * cE;
    const O = (body.lan || 0) * DEG, w = (body.argPe || 0) * DEG, i = (body.inc || 0) * DEG;
    const cO = Math.cos(O), sO = Math.sin(O), cw = Math.cos(w), sw = Math.sin(w), ci = Math.cos(i), si = Math.sin(i);
    const px = cO * cw - sO * sw * ci, qx = -cO * sw - sO * cw * ci;
    const py = sO * cw + cO * sw * ci, qy = -sO * sw + cO * cw * ci;
    const pz = sw * si, qz = cw * si;
    return {
      r: [px * xp + qx * yp, py * xp + qy * yp, pz * xp + qz * yp],
      v: [px * vxp + qx * vyp, py * vxp + qy * vyp, pz * vxp + qz * vyp],
    };
  }

  /** Mean longitude (rad) in the circular-orbit model. Planets only (see bodies.js note). */
  const meanLongitude = (body, t) => {
    const mu = BY_ID[body.parent].gm;
    return ((body.lan || 0) + (body.argPe || 0)) * DEG + (body.m0 || 0) + Math.sqrt(mu / Math.pow(body.sma, 3)) * t;
  };

  // ---------- burns at a body (hyperbolic escape / capture from a circular orbit) ----------
  function hyperbolic(vinf, gm, rp) {
    const vc = Math.sqrt(gm / rp), vpe = Math.sqrt(vinf * vinf + 2 * gm / rp);
    const ecc = 1 + rp * vinf * vinf / gm;
    return { dv: vpe - vc, vc, vpe, ecc, nuInf: Math.acos(-1 / ecc) / DEG };
  }

  // ---------- Hohmann transfer plan ----------
  /**
   * @param parent   body being orbited
   * @param origin   child body to depart from, or null = a ship already in a circular orbit of `parent` at oalt (m)
   * @param dest     child body to arrive at
   */
  function planHohmann({ parent, origin, dest, oalt, dalt, aero }) {
    const mu = parent.gm;
    const r1 = origin ? origin.sma : parent.radius + oalt;
    const r2 = dest.sma;
    const aT = (r1 + r2) / 2;
    const vc1 = vCirc(mu, r1), vc2 = vCirc(mu, r2);
    const vt1 = visViva(mu, r1, aT), vt2 = visViva(mu, r2, aT);
    const vinf1 = Math.abs(vt1 - vc1), vinf2 = Math.abs(vc2 - vt2);
    const tH = Math.PI * Math.sqrt(aT * aT * aT / mu);
    const n1 = Math.sqrt(mu / (r1 * r1 * r1)), n2 = Math.sqrt(mu / (r2 * r2 * r2));
    const phase = Math.PI - n2 * tH; // dest minus origin at departure (rad), may be negative for inward
    const outward = r2 > r1;

    let dep, depLabel;
    if (origin) {
      dep = hyperbolic(vinf1, origin.gm, origin.radius + oalt);
      depLabel = 'Ejection burn from ' + origin.name + ' orbit';
    } else {
      dep = { dv: vinf1, vc: vc1, vpe: vt1, ecc: null, nuInf: null };
      depLabel = 'Transfer burn from ' + parent.name + ' orbit';
    }
    const arr = hyperbolic(vinf2, dest.gm, dest.radius + dalt);
    const arrDv = aero ? 0 : arr.dv;
    return {
      r1, r2, aT, tH, n1, n2, phase, outward, vinf1, vinf2, dep, arr, depLabel, mu, vc1, vc2, vt1, vt2,
      depDv: dep.dv, arrDv, arrDvPropulsive: arr.dv, total: dep.dv + arrDv,
      synodic: Math.abs(n2 - n1) > 0 ? TAU / Math.abs(n2 - n1) : Infinity, omega: n2 - n1,
    };
  }

  /** Seconds from a current phase angle (dest - origin, rad) until the Hohmann phase is reached. */
  function waitForWindow(plan, phaseNow) {
    const w = plan.omega;
    if (Math.abs(w) < 1e-15) return null;
    return w > 0 ? mod(plan.phase - phaseNow, TAU) / w : mod(phaseNow - plan.phase, TAU) / -w;
  }

  // ---------- Δv map: low orbit of any body -> low orbit of any other (best-case patched conics) ----------
  const ancestors = b => { const c = [b]; while (c[c.length - 1].parent) c.push(BY_ID[c[c.length - 1].parent]); return c; };
  const rLow = b => b.radius + b.lowOrbit * 1000;

  /**
   * Two burns only: one leaving A's low orbit, one capturing into B's low orbit. Everything in between is a Hohmann
   * transfer around the lowest common parent C, with the excess speed handed down/up through each moon level
   * (periapsis corrections assumed free). Circular, coplanar, perfectly timed: a lower bound, not a flight plan.
   */
  function routeDv(A, B, { aero = false } = {}) {
    const ca = ancestors(A), cb = ancestors(B);
    const C = ca.find(x => cb.includes(x));
    const xa = ca.slice(0, ca.indexOf(C)), yb = cb.slice(0, cb.indexOf(C)); // endpoint ... child-of-C (empty if endpoint is C)
    const Z1 = xa[xa.length - 1], Z2 = yb[yb.length - 1];
    const r1 = Z1 ? Z1.sma : rLow(C), r2 = Z2 ? Z2.sma : rLow(C);
    const aT = (r1 + r2) / 2, mu = C.gm;
    const vinfTop1 = Math.abs(visViva(mu, r1, aT) - vCirc(mu, r1)), vinfTop2 = Math.abs(vCirc(mu, r2) - visViva(mu, r2, aT));
    const steps = [];
    const burnAt = (chain, vinfTop) => {
      let vinf = vinfTop;
      steps.push({ body: chain[chain.length - 1], vinf });
      for (let i = chain.length - 1; i >= 1; i--) {
        const P = chain[i], X = chain[i - 1];
        vinf = Math.abs(Math.sqrt(vinf * vinf + 2 * P.gm / X.sma) - vCirc(P.gm, X.sma));
        steps.push({ body: X, vinf, via: P });
      }
      return { vinf, h: hyperbolic(vinf, chain[0].gm, rLow(chain[0])) };
    };
    const legs = [];
    if (Z1) { const d = burnAt(xa, vinfTop1); legs.push({ label: `Leave ${A.name} (${A.lowOrbit} km orbit)`, dv: d.h.dv, vinf: d.vinf }); }
    else legs.push({ label: `Transfer burn out of ${C.name} orbit (${C.lowOrbit} km)`, dv: vinfTop1 });
    if (Z2) {
      const d = burnAt(yb, vinfTop2), free = aero && B.atmo > 0;
      legs.push({ label: `Capture at ${B.name} (${B.lowOrbit} km orbit)`, dv: free ? 0 : d.h.dv, vinf: d.vinf, aero: free, propulsive: d.h.dv });
    } else {
      const free = aero && B.atmo > 0;
      legs.push({ label: `Circularise at ${C.name} (${C.lowOrbit} km orbit)`, dv: free ? 0 : vinfTop2, aero: free, propulsive: vinfTop2 });
    }
    return { legs, total: legs.reduce((s, l) => s + l.dv, 0), parent: C, transferTime: Math.PI * Math.sqrt(aT * aT * aT / mu), r1, r2, aT, vinfTop1, vinfTop2, steps };
  }

  /** Adds approximate surface legs (ascent / landing, community rules of thumb) and an optional return trip. */
  function fullRoute(A, B, { fromSurface = false, toSurface = false, round = false, aero = false } = {}) {
    const legs = [];
    const up = (b) => legs.push({ label: `Ascent: ${b.name} surface → ${b.lowOrbit} km orbit`, dv: b.ascent, approx: true });
    const down = (b) => legs.push({ label: `Landing: ${b.name} ${b.lowOrbit} km orbit → surface`, dv: b.landing, approx: true });
    if (fromSurface) up(A);
    legs.push(...routeDv(A, B, { aero }).legs);
    if (toSurface) down(B);
    if (round) {
      if (toSurface) up(B);
      legs.push(...routeDv(B, A, { aero }).legs.map(l => ({ ...l, label: l.label + ' (return)' })));
      if (fromSurface) down(A);
    }
    return { legs, total: legs.reduce((s, l) => s + l.dv, 0) };
  }

  // ---------- Lambert (universal variables, single revolution, prograde) ----------
  function lambert(r1v, r2v, dt, mu) {
    const r1 = norm(r1v), r2 = norm(r2v);
    let dth = Math.acos(clamp(dot(r1v, r2v) / (r1 * r2), -1, 1));
    if (cross(r1v, r2v)[2] < 0) dth = TAU - dth;
    const cD = Math.cos(dth);
    if (1 - cD < 1e-12) return null;
    const A = Math.sin(dth) * Math.sqrt(r1 * r2 / (1 - cD));
    if (Math.abs(A) < 1e-6) return null;
    const sqrtMu = Math.sqrt(mu), sgn = A > 0 ? 1 : -1;
    const Cf = z => z > 1e-9 ? (1 - Math.cos(Math.sqrt(z))) / z : z < -1e-9 ? (Math.cosh(Math.sqrt(-z)) - 1) / -z : 0.5;
    const Sf = z => { if (z > 1e-9) { const s = Math.sqrt(z); return (s - Math.sin(s)) / (s * s * s); } if (z < -1e-9) { const s = Math.sqrt(-z); return (Math.sinh(s) - s) / (s * s * s); } return 1 / 6; };
    const yf = z => r1 + r2 + A * (z * Sf(z) - 1) / Math.sqrt(Cf(z));
    // F(z) = sqrt(mu)*(T(z) - dt) is increasing in z for either sign of A. Where y <= 0 there is no valid solution:
    // that sits on the "low" side for A>0 and the "high" side for A<0.
    const G = z => {
      const y = yf(z);
      if (!(y > 0)) return -sgn;
      const C = Cf(z);
      return Math.pow(y / C, 1.5) * Sf(z) + A * Math.sqrt(y) - sqrtMu * dt;
    };
    let hi = 4 * Math.PI * Math.PI - 1e-6, lo = -1;
    if (!(G(hi) > 0)) return null;
    while (G(lo) >= 0) { lo *= 2; if (lo < -2e5) return null; }
    let z = 0;
    for (let i = 0; i < 70; i++) {
      z = 0.5 * (lo + hi);
      if (G(z) < 0) lo = z; else hi = z;
    }
    const y = yf(z);
    if (!(y > 0)) return null;
    const f = 1 - y / r1, g = A * Math.sqrt(y / mu), gd = 1 - y / r2;
    const v1 = [0, 0, 0], v2 = [0, 0, 0];
    for (let k = 0; k < 3; k++) { v1[k] = (r2v[k] - f * r1v[k]) / g; v2[k] = (gd * r2v[k] - r1v[k]) / g; }
    return { v1, v2, dth, A, z, y, f, g, gd, C: Cf(z), S: Sf(z), r1, r2 };
  }

  // ---------- porkchop ----------
  /**
   * Departure-day x time-of-flight grid for planets orbiting the same star (3D Kepler orbits + Lambert).
   * Arrays are indexed [i * ny + j]; NaN where no solution.
   */
  function porkchop({ origin, dest, t0, span, tofMin, tofMax, nx, oalt, dalt, aero }) {
    const parent = BY_ID[origin.parent], mu = parent.gm;
    const dt = span / (nx - 1);
    const k0 = Math.max(1, Math.round(tofMin / dt));
    const ny = Math.min(400, Math.max(2, Math.round((tofMax - k0 * dt) / dt) + 1));
    const S1 = [], S2 = [];
    for (let i = 0; i < nx; i++) S1.push(stateAt(origin, t0 + i * dt));
    for (let k = 0; k < nx + ny + k0; k++) S2.push(stateAt(dest, t0 + k * dt));
    const total = new Float32Array(nx * ny).fill(NaN), depDv = new Float32Array(nx * ny).fill(NaN),
      arrDv = new Float32Array(nx * ny).fill(NaN), vinfDep = new Float32Array(nx * ny).fill(NaN),
      vinfArr = new Float32Array(nx * ny).fill(NaN);
    const rpO = origin.radius + oalt, rpD = dest.radius + dalt;
    for (let i = 0; i < nx; i++) {
      for (let j = 0; j < ny; j++) {
        const tof = (k0 + j) * dt;
        const a = S1[i], b = S2[i + j + k0];
        const L = lambert(a.r, b.r, tof, mu);
        if (!L) continue;
        const vi1 = norm(sub(L.v1, a.v)), vi2 = norm(sub(L.v2, b.v));
        const d1 = hyperbolic(vi1, origin.gm, rpO).dv;
        const d2 = aero ? 0 : hyperbolic(vi2, dest.gm, rpD).dv;
        const idx = i * ny + j;
        total[idx] = d1 + d2; depDv[idx] = d1; arrDv[idx] = d2; vinfDep[idx] = vi1; vinfArr[idx] = vi2;
      }
    }
    return { nx, ny, dt, k0, t0, total, depDv, arrDv, vinfDep, vinfArr, tofAt: j => (k0 + j) * dt, depAt: i => t0 + i * dt };
  }

  // ---------- rockets & burns ----------
  function burn({ dv, mass, thrust, isp }) {
    const ve = isp * G0, mf = mass * Math.exp(-dv / ve);
    const mdot = thrust / ve; // kN / (m/s) = t/s
    const mHalf = mass * Math.exp(-dv / (2 * ve)); // mass once half the Δv has been delivered
    return { mf, fuel: mass - mf, mdot, ve, time: mdot > 0 ? (mass - mf) / mdot : Infinity, lead: mdot > 0 ? (mass - mHalf) / mdot : Infinity };
  }
  const stageDv = (isp, mWet, mDry) => isp * G0 * Math.log(mWet / mDry);

  // ---------- calendar ----------
  const CALS = {
    kerbin: { name: 'Kerbin (6 h day, 426 d year)', day: 21600, year: 426 * 21600 },
    earth: { name: 'Earth (24 h day, 365 d year)', day: 86400, year: 365 * 86400 },
  };
  const pad = n => String(Math.floor(n)).padStart(2, '0');
  function fmtDate(ut, cal) {
    const c = CALS[cal];
    const y = Math.floor(ut / c.year) + 1; let r = ut - (y - 1) * c.year;
    const d = Math.floor(r / c.day) + 1; r -= (d - 1) * c.day;
    const h = Math.floor(r / 3600); r -= h * 3600;
    return `Y${y} D${d} ${pad(h)}:${pad(Math.floor(r / 60))}:${pad(r % 60)}`;
  }
  function fmtDur(s, cal) {
    if (!isFinite(s)) return '—';
    const c = CALS[cal]; s = Math.max(0, Math.round(s));
    const y = Math.floor(s / c.year); s -= y * c.year;
    const d = Math.floor(s / c.day); s -= d * c.day;
    const h = Math.floor(s / 3600); s -= h * 3600;
    const m = Math.floor(s / 60), sec = s - m * 60;
    const parts = [];
    if (y) parts.push(y + 'y');
    if (y || d) parts.push(d + 'd');
    if (!y && (h || d)) parts.push(h + 'h');
    if (!y && !d) { parts.push(m + 'm'); if (!h) parts.push(sec + 's'); }
    return parts.join(' ');
  }
  const toUT = (y, d, h, m, s, cal) => { const c = CALS[cal]; return (y - 1) * c.year + (d - 1) * c.day + h * 3600 + m * 60 + s; };

  const api = {
    TAU, DEG, G0, mod, clamp, norm, vCirc, vEsc, period, visViva, surfaceG, syncAlt, laplaceSOI, ancestors, rLow, solveKepler, stateAt, meanLongitude,
    hyperbolic, planHohmann, waitForWindow, routeDv, fullRoute, lambert, porkchop, burn, stageDv, CALS, fmtDate, fmtDur, toUT,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.KSPCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
