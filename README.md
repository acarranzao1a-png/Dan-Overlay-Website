# DanOverlay — Official Website

Source code for the official **[DanOverlay](https://dan-overlay.pages.dev/)** website — the real-time Dan estimation overlay for **osu!mania** and **Etterna** (4K/7K). It presents **DanOverlay 4.5.1**: the rewritten **ISOR** engine, the overlay inside osu! (tosu), in OBS or in its own window, for Windows and Linux.

> **Looking for the application itself?**  
> Visit the main repository: **[acarranzao1a-png/Dan-Overlay](https://github.com/acarranzao1a-png/Dan-Overlay)**

---

## Links

- **Live Website:** https://dan-overlay.pages.dev/
- **Main Program Repository:** https://github.com/acarranzao1a-png/Dan-Overlay
- **Latest Releases:** https://github.com/acarranzao1a-png/Dan-Overlay/releases

---

## What's Inside

This is a zero-dependency static site (vanilla HTML, CSS, and JavaScript):

- `index.html` — The landing page: the presentation, played by scrolling, then the skins, a place to drop your own map, the benchmark, 7K, the downloads, setup and the dan scale (folded), the changelog and the credits.
- `try.html` — The test page: reads your own `.osu` files in the browser with the 4.5.1 engine. It needs a server, even a local one.
- `fonts/` — Dan Cut, the typeface of the site: letters, numbers and a few signs, drawn from the logo.
- `css/` — `styles.css` (both pages), `launch.css` (the presentation) and `try.css` (the test page).
- `js/dans.js` — The dans, their names and their colours, for both pages.
- `js/home/` — The landing page:
  - `script.js` — Everything but the presentation. The version, the download files and their sizes are at the top.
  - `launch.js` — The presentation: its stops, what moves at each one and what each one says.
  - `world.js` — The background: the road of notes and the landscape, drawn with WebGL.
  - `music.js` — The background music, with the songs of `music/`.
  - `skins.js` & `skins-live.js` — The gallery of skins.
  - `maps.js`, `maps-7k.js` & `notes-7k.js` — The example maps and their dans, with the timelines and the notes of the 7K ones.
  - `benchmark-charts.js` & `benchmark-data.js` — The interactive charts and their data.
- `js/demo/` — The test page: files, player, visualizer, beat and background.
- `engine/` — The engine of the test page (`isor-engine.js` and `isor-engine.zip`), generated from DanOverlay.
- `app/` — The four newest skins (Kaleido, Course, Pulse and Josh type shit v2), copied from the app and running their own scripts; `bridge.js` tells them what the app would, and `charts.js` has the timeline of each example map.
- `music/` — The three songs, and `pulse.js`, what each one does over time.
- `data/benchmarks.json` — The benchmark dataset.
- `images/` — Overlay skin previews, density graph screenshots, and Dan tier Greek letter insignia.
- `iconos/` — The logo and the icon of the app, in every size.

---

## Local Preview

No build step or package installation is required. You can open `index.html` directly in your browser or serve the directory locally:

```bash
python -m http.server 8000
```

Then visit `http://localhost:8000`.

---

## Credits & License

- **Author:** 8DOUL (Discord: `agent_ale`)
- **Dan tier insignia & Greek letter designs:** `icyilc`
- **License:** [MIT](LICENSE)
