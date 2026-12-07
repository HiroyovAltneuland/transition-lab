# Transition Lab demo

- [Full demo (MP4)](transition-lab-demo.mp4): 1280 × 800, 25 fps, silent.
- [Short preview (GIF)](transition-lab-preview.gif): 800 × 500, 15 fps, 7-second loop.
- [Poster](demo-poster.png) and [detail view](demo-detail.png).

Recorded with a dedicated headless Chromium browser using Playwright, against an isolated in-memory WordPress installation with The Box 1.5.1 and Transition Lab 0.7.0. The sequence shows initial reveals, image hover, scroll reveals, a Swup page transition, detail-image hover, and return navigation. Animation settings are the plugin defaults, including 110% hover zoom. No production website, personal browser profile, notifications, microphone, or desktop is recorded.

All six SVG artworks and sample copy are original demo material defined in `tests/capture-fixture.cjs`. This material is provided under the project's GPL-2.0-or-later license. The recording-only layout CSS hides the sidebar, social links, footer and diagnostics, and arranges the cards in two columns. That CSS does not change animation parameters and is not included in the installable plugin ZIP. The sample is a The Box page with custom HTML, rather than a CC Child Pages layout.

## Record again

From the repository root (Node.js 24):

```text
npm ci
npm run build
node tests/download-wordpress.cjs
npm install --prefix .test-cache/capture-tools --no-audit --no-fund playwright@1.65.2 ffmpeg-static@5.3.0
node .test-cache/capture-tools/node_modules/playwright/cli.js install chromium
node .test-cache/capture-tools/node_modules/ffmpeg-static/install.js
node tests/wordpress-lab.cjs --capture
```

Keep the lab running, and in another terminal run:

```text
node tests/record-demo.cjs --preview
node tests/record-demo.cjs
```

The lab binds only to `127.0.0.1:4175`. It requires the local `../themes/the-box`, `../themes/twentytwentyfive` and `../themes/twentyseventeen` folders used by the existing theme lab. The source archive and SQLite plugin are kept in `.test-cache/`; no live `wp-config.php` or database is read. Tooling and raw recordings also stay in `.test-cache/`. The script checks the hover scale, same-document Swup navigation and absence of page errors; human visual review should follow every recording. Adjust the opening trim after frame review if server timing changes.

These media files are for the GitHub README and are intentionally excluded from the installable plugin ZIP.
