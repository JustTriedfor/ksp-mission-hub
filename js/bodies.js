/* Stock KSP (1.x) celestial body data. SI units (m, s, m^3/s^2); angles in degrees except m0 (radians).
 *
 * NOTE ON CONFIDENCE
 *  - radius / gm / soi / sma / atmosphere / rotation are the well-known stock values.
 *  - `m0` (mean anomaly at epoch, UT 0) + lan/argPe are from memory of the stock configs and are used ONLY
 *    for heliocentric planets ("current phase angle from game time"). Moon epochs are deliberately not
 *    used anywhere; moon-system transfers take a manually entered phase angle instead.
 *  - `ascent` = rule-of-thumb surface-to-low-orbit budget from the community delta-v map (approximate).
 *  - `landing` = rule-of-thumb low-orbit-to-surface budget: ~ascent for airless bodies; ~0 for Kerbin/Eve/Laythe with
 *    heat shield + parachutes, ~360 for Duna (thin air, needs some powered braking). Approximate.
 *  - `lowOrbit` = suggested safe parking altitude in km (just above atmosphere / highest terrain).
 */
(function (root) {
  'use strict';
  const BODIES = [
    { id: 'kerbol', name: 'Kerbol', parent: null, type: 'star', radius: 261600000, gm: 1.1723328e18, soi: Infinity, atmo: 0, rot: 432000, color: '#ffd166', lowOrbit: 0, ascent: null, landing: null },

    { id: 'moho', name: 'Moho', parent: 'kerbol', type: 'planet', radius: 250000, gm: 1.6860938e11, soi: 9646663, atmo: 0, rot: 1210000, sma: 5263138304, ecc: 0.2, inc: 7, lan: 70, argPe: 15, m0: 3.14, color: '#b08968', lowOrbit: 20, ascent: 870, landing: 870 },
    { id: 'eve', name: 'Eve', parent: 'kerbol', type: 'planet', radius: 700000, gm: 8.1717302e12, soi: 85109365, atmo: 90000, rot: 80500, sma: 9832684544, ecc: 0.01, inc: 2.1, lan: 15, argPe: 0, m0: 3.14, color: '#9d6bd6', lowOrbit: 100, ascent: 8000, landing: 0 },
    { id: 'gilly', name: 'Gilly', parent: 'eve', type: 'moon', radius: 13000, gm: 8289449.8, soi: 126123, atmo: 0, rot: 28255, sma: 31500000, ecc: 0.55, inc: 12, color: '#a89984', lowOrbit: 15, ascent: 30, landing: 30 },
    { id: 'kerbin', name: 'Kerbin', parent: 'kerbol', type: 'planet', radius: 600000, gm: 3.5316e12, soi: 84159286, atmo: 70000, rot: 21549.425, sma: 13599840256, ecc: 0, inc: 0, lan: 0, argPe: 0, m0: 3.14, color: '#4dabf7', lowOrbit: 80, ascent: 3400, landing: 0 },
    { id: 'mun', name: 'Mun', parent: 'kerbin', type: 'moon', radius: 200000, gm: 6.5138398e10, soi: 2429559.1, atmo: 0, rot: 138984.38, sma: 12000000, ecc: 0, inc: 0, color: '#adb5bd', lowOrbit: 15, ascent: 580, landing: 580 },
    { id: 'minmus', name: 'Minmus', parent: 'kerbin', type: 'moon', radius: 60000, gm: 1.7658e9, soi: 2247428.4, atmo: 0, rot: 40400, sma: 47000000, ecc: 0, inc: 6, color: '#8ce99a', lowOrbit: 15, ascent: 180, landing: 180 },
    { id: 'duna', name: 'Duna', parent: 'kerbol', type: 'planet', radius: 320000, gm: 3.0136321e11, soi: 47921949, atmo: 50000, rot: 65517.859, sma: 20726155264, ecc: 0.051, inc: 0.06, lan: 135.5, argPe: 0, m0: 3.14, color: '#e8590c', lowOrbit: 60, ascent: 1450, landing: 360 },
    { id: 'ike', name: 'Ike', parent: 'duna', type: 'moon', radius: 130000, gm: 1.8568369e10, soi: 1049598.9, atmo: 0, rot: 65517.862, sma: 3200000, ecc: 0.03, inc: 0.2, color: '#868e96', lowOrbit: 20, ascent: 390, landing: 390 },
    { id: 'dres', name: 'Dres', parent: 'kerbol', type: 'planet', radius: 138000, gm: 2.1484489e10, soi: 32832840, atmo: 0, rot: 34800, sma: 40839348203, ecc: 0.145, inc: 5, lan: 280, argPe: 90, m0: 3.14, color: '#a1887f', lowOrbit: 15, ascent: 430, landing: 430 },
    { id: 'jool', name: 'Jool', parent: 'kerbol', type: 'planet', radius: 6000000, gm: 2.82528e14, soi: 2455985200, atmo: 200000, rot: 36000, sma: 68773560320, ecc: 0.05, inc: 1.304, lan: 52, argPe: 0, m0: 0.1, color: '#69db7c', lowOrbit: 210, ascent: null, landing: null },
    { id: 'laythe', name: 'Laythe', parent: 'jool', type: 'moon', radius: 500000, gm: 1.962e12, soi: 3723645.8, atmo: 50000, rot: 52980.879, sma: 27184000, ecc: 0, inc: 0, color: '#339af0', lowOrbit: 60, ascent: 2900, landing: 0 },
    { id: 'vall', name: 'Vall', parent: 'jool', type: 'moon', radius: 300000, gm: 2.074815e11, soi: 2406401.4, atmo: 0, rot: 105962.09, sma: 43152000, ecc: 0, inc: 0, color: '#a5d8ff', lowOrbit: 15, ascent: 860, landing: 860 },
    { id: 'tylo', name: 'Tylo', parent: 'jool', type: 'moon', radius: 600000, gm: 2.82528e12, soi: 10856518, atmo: 0, rot: 211926.36, sma: 68500000, ecc: 0, inc: 0.025, color: '#dee2e6', lowOrbit: 15, ascent: 2270, landing: 2270 },
    { id: 'bop', name: 'Bop', parent: 'jool', type: 'moon', radius: 65000, gm: 2.4868349e9, soi: 995148.9, atmo: 0, rot: 544507.43, sma: 128500000, ecc: 0.235, inc: 15, color: '#a9926f', lowOrbit: 30, ascent: 220, landing: 220 },
    { id: 'pol', name: 'Pol', parent: 'jool', type: 'moon', radius: 44000, gm: 7.2170208e8, soi: 1042138.9, atmo: 0, rot: 901902.62, sma: 179890000, ecc: 0.171, inc: 4.25, color: '#e9d8a6', lowOrbit: 15, ascent: 130, landing: 130 },
    { id: 'eeloo', name: 'Eeloo', parent: 'kerbol', type: 'planet', radius: 210000, gm: 7.4410815e10, soi: 119082940, atmo: 0, rot: 19460, sma: 90118820000, ecc: 0.26, inc: 6.15, lan: 50, argPe: 260, m0: 3.14, color: '#ced4da', lowOrbit: 15, ascent: 620, landing: 620 },
  ];
  const BY_ID = {};
  BODIES.forEach(b => { BY_ID[b.id] = b; });
  const api = { BODIES, BY_ID };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.KSPBodies = api;
})(typeof window !== 'undefined' ? window : globalThis);
