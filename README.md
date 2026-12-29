# KSP Mission Hub

Flight-dynamics toolkit for Kerbal Space Program. It plans transfer windows, draws porkchop plots, computes a Δv map for every body, and sizes your burns and stages. It runs in the browser, installs as an offline web app, and comes as a desktop app for Windows, macOS and Linux.

**[Open it in your browser](https://justtriedfor.github.io/ksp-mission-hub/)** · **[Download the desktop app](https://github.com/JustTriedfor/ksp-mission-hub/releases/latest)**

![Transfer window planner: Kerbin to Duna](docs/transfer.png)

## What's in it

| Tool | What it answers |
|---|---|
| **Transfer** | When to leave, and how much Δv it takes. Hohmann transfer, phase and ejection angles, next windows in game time. |
| **Porkchop** | The real optimum, from a Lambert solver on the planets' actual eccentric, inclined orbits. Hover or use the arrow keys to read any cell. |
| **Δv map** | Δv from your current low orbit to every other body, computed, not copied from a chart. A route planner adds launch, landing, round trips and a design margin. |
| **Orbit & burn** | Periods, apsis speeds, circularisation, synchronous altitude, plane changes, and burn time with the half-Δv lead. |
| **Rocket Δv** | Per-stage Δv, TWR and burn time from masses, thrust and Isp. |
| **Bodies** | Every stock body's physical and orbital data. |

![Porkchop plot of Kerbin to Duna, solved with a Lambert solver](docs/porkchop.png)

### Built for modded games
The app has no engine list or parts database. You type in the mass, thrust and Isp from your engineer readout, so the rocket tool works the same with any parts pack. Every body menu also has **Custom body (modded)**: give it a radius, surface gravity, rotation period and atmosphere height, and the orbit tools use it. Planet packs and rescaled systems work this way.

### Advanced mode
Switch to **Advanced** in the top bar to show, under every tool:
- each equation the tool uses, typeset in full (sums, products, integrals, Stumpff series, the universal-variable Lambert formulation, the rocket equation from momentum conservation), with a short note on its assumptions,
- the intermediate values from your current inputs, so you can check your own working step by step,
- a glossary of every symbol, with its SI unit.

Turn on **Hide answers** (the eye icon) to hide the results until you click them, so you can do the calculation yourself first.

### Accessibility
- Full keyboard use: arrow keys between tools, on the porkchop plot and on the Δv map.
- Screen-reader labels and live announcements of results.
- Dark and light themes. Every text pair meets WCAG AA contrast.
- Works with reduced motion, forced-colours (High Contrast) and 200% zoom, and down to 360 px wide.

## Install

**Web:** open the [web app](https://justtriedfor.github.io/ksp-mission-hub/). In Chrome or Edge, use *Install app* in the address bar (or the **Install** button in the footer) and it works offline after that.

**Desktop:** download the file for your system from [Releases](https://github.com/JustTriedfor/ksp-mission-hub/releases/latest):

| System | File |
|---|---|
| Windows | `…-win-x64.exe` (installer) or `…-windows-portable.exe` (no install) |
| macOS | `…-mac-arm64.dmg` (Apple silicon) or `…-mac-x64.dmg` (Intel) |
| Linux | `…-linux-x86_64.AppImage` (`chmod +x`, then run it) |

The builds are not code-signed. Windows SmartScreen may warn: choose *More info → Run anyway*. On macOS, right-click the app and choose *Open* the first time, or run `xattr -dr com.apple.quarantine "/Applications/KSP Mission Hub.app"`.

**From source:** it is plain HTML, CSS and JavaScript with no build step. Open `index.html` directly, or serve the folder with any static server.

```
npm install
npm start          # desktop app in Electron
npm test           # physics and equation tests
npm run dist       # build installers into dist/
```

## Accuracy and assumptions
- Transfer and Δv map: circular, coplanar orbits and impulsive burns (patched conics). Add 5–10 % for real flying.
- Porkchop: real Keplerian orbits and a Lambert solver; still patched conics and impulsive burns.
- Body data are the KSP 1.x stock values. The planets' mean anomaly at epoch is built in but has **not yet been checked against the game**. If a window looks off in your save, switch the phase source to *An angle I enter* and read the phase angle from your map.
- Surface Δv figures are rules of thumb for a reasonable ascent; your rocket and piloting will differ.

## Project layout
```
index.html            the app (one page, six tools)
css/app.css           design system (see design/DESIGN.md)
js/core.js            all physics; no DOM, runs in Node
js/bodies.js          stock body data
js/equations.js       advanced-mode equations and glossary (TeX)
js/app.js             UI
sw.js, manifest.webmanifest   offline web app
electron/main.js      desktop wrapper
tests/                node tests/core.test.js, node tests/equations.test.js
```

## Releasing
Push a tag such as `v1.0.1`. GitHub Actions runs the tests, builds the Windows, macOS and Linux apps, and attaches them to a release. Every push to `main` also redeploys the web app to GitHub Pages. Bump `VERSION` in `sw.js` with each release.

## Licence
MIT, see [LICENSE](LICENSE). Third-party components are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Unofficial fan-made tool. Not affiliated with Take-Two Interactive, Private Division or Squad. Kerbal Space Program is their trademark.
