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

- `index.html` — The landing page: the presentation, played by scrolling, then skins, 7K, benchmark, downloads and, folded, setup, the dan scale and the changelog.
- `launch.js` & `launch.css` — The presentation: its stops, what moves at each one and what each one says.
- `world.js` — The background: the road of notes and the landscape, drawn with WebGL.
- `styles.css` & `script.js` — Everything else on the page. The version, the download files and their sizes are at the top of `script.js`.
- `app/` — The four newest skins (Kaleido, Course, Pulse and Josh type shit v2), copied from the app and running their own scripts; `bridge.js` tells them what the app would, and `charts.js` has the timeline of each example map.
- `maps.js` — The example maps and their dans, read by the 4.0 engine.
- `maps-7k.js` — The 7K example maps, read by the 4.5.1 engine, with their timelines.
- `try.html` — The test page: reads your own `.osu` files in the browser with the 4.5.1 engine (`isor-engine.js` and `isor-engine.zip`). It needs a server, even a local one.
- `try-beat.js` — The beat of the test page: the pulses of the overlay's skins (`app/beat/`), on the map's timing and the song's own drums.
- `music.js`, `music/` — Background music: three songs that fade into each other, its on/off button, and `pulse.js`, what each song does over time, which moves the hills and the stars.
- `benchmark-charts.js` — Interactive benchmark chart rendering.
- `benchmark-data.js` & `benchmarks.json` — Benchmark datasets used by the charts and tables.
- `images/` — Overlay skin previews, density graph screenshots, and Dan tier Greek letter insignia.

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
