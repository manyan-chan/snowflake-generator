# Snowflake Generator

A lightweight, zero-dependency web app that generates unique, mathematically symmetric snowflakes and lets you copy a permanent URL to return to or share the exact same crystal.

## Features

- **Deterministic seeds** — Uses `xmur3` hashing with a `mulberry32` PRNG so every seed reproduces the exact same snowflake on any browser and device.
- **Shareable URLs** — The current crystal is always reflected in the query string (`?s=K8V4P9R2`). Click **Copy URL** (or press `C`) to copy the permalink.
- **Seed lookup** — Paste or type any seed in the header to jump directly to that crystal.
- **Six Nakaya morphologies** — Stellar Dendrite, Fernlike Stellar, Sectored Plate, Hexagonal Prism, Double Plate Star, and Broad-Branched Star, each rendered with exact `D6` six-fold dihedral symmetry.
- **Refine & export** — Tune branching detail (`1`–`9`), switch optical backdrops (**Dark**, **Cobalt**, **Frost**), and export either a **1600×1600 PNG** or a lossless **SVG** generated from the same geometry spec.
- **Session history & shortcuts** — Browse previously generated snowflakes with **Prev / Next** or browser Back/Forward (`←` / `→`), generate a new flake with `Space`, and copy the URL with `C`.
- **Zero build step** — Pure HTML, Vanilla CSS, and Vanilla JavaScript. Works over HTTP(S), GitHub Pages, or opened directly from disk.

## URL Parameters

Only non-default values are included in generated links to keep URLs compact:

| Parameter | Description | Default |
| --- | --- | --- |
| `s` (or `seed`) | Alphanumeric crystal seed | Generated randomly |
| `t` (or `type`) | Morphology (`auto`, `dendrite`, `fern`, `sectored`, `prism`, `double`, `broad`) | `auto` |
| `d` | Branching detail (`1`–`9`) | `5` |
| `bg` | Backdrop theme (`dark`, `cobalt`, `frost`) | `dark` |

Example:

```text
https://manyan-chan.github.io/snowflake-generator/?s=K8V4P9R2&t=fern&d=7&bg=cobalt
```

## Project Structure

```text
index.html        Semantic markup and accessible controls
styles.css        Responsive design system and optical themes
js/prng.js        Seeded PRNG, seed formatting, and URL state helpers
js/crystal.js     Deterministic D6 snow-crystal geometry generator
js/renderer.js    High-DPI Canvas 2D renderer and matching SVG exporter
js/app.js         UI state, history sync, clipboard copy, and exports
.nojekyll         Disables Jekyll processing on GitHub Pages
```

## Local Preview

Open `index.html` directly in a browser, or run any static server:

```bash
python3 -m http.server 8000
```

Then visit `http://localhost:8000`.

## GitHub Pages

In the repository settings, navigate to **Pages**, select **Deploy from a branch**, and choose `main` / `/ (root)`.

## License

MIT
