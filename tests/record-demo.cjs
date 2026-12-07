// Run after `node tests/wordpress-lab.cjs --capture`.
// Recording tools are isolated from the plugin's runtime and release dependencies.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const tools = path.join(__dirname, '../.test-cache/capture-tools/node_modules');
const { chromium } = require(path.join(tools, 'playwright'));
const ffmpeg = require(path.join(tools, 'ffmpeg-static'));
const output = path.join(__dirname, '../media');
const raw = path.join(__dirname, '../.test-cache/recordings');
const base = 'http://127.0.0.1:4175';
const preview = process.argv.includes('--preview');
fs.mkdirSync(output, { recursive: true }); fs.mkdirSync(raw, { recursive: true });
function convert(args) {
  const result = spawnSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status) throw new Error('Video conversion failed');
}
(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1,
      reducedMotion: 'no-preference', ...(preview ? {} : { recordVideo: { dir: raw, size: { width: 1280, height: 800 } } }) });
    // Only the disposable local site is used. No profiles or production accounts.
    await context.route('**/*', route => new URL(route.request().url()).origin === base ? route.continue() : route.abort());
    const page = await context.newPage();
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    await page.goto(base, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => document.querySelectorAll('[data-tl-image]').length === 6);
    await page.waitForTimeout(1000);
    await page.screenshot({ path: path.join(output, 'demo-poster.png') });
    if (preview) { await context.close(); console.log('Preview ready'); return; }
    const sequence = [];
    const mark = label => sequence.push({ label, time: Date.now() });
    // A reload records the actual initial wipe after assets are warmed.
    mark('reveal');
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(2200);
    const first = page.locator('.demo-card [data-tl-media]').first();
    mark('hover'); await first.hover();
    await page.waitForTimeout(2200);
    const zoom = await first.evaluate(el => getComputedStyle(el.closest('[data-tl-image]') || el).scale);
    assert.equal(zoom, '1.1');
    await page.mouse.move(1230, 740, { steps: 20 }); await page.waitForTimeout(700);
    mark('scroll');
    for (let i = 0; i < 45; i++) { await page.mouse.wheel(0, 18); await page.waitForTimeout(35); }
    await page.waitForTimeout(1200);
    const fourth = page.locator('.demo-card [data-tl-media]').nth(3);
    await fourth.hover(); await page.waitForTimeout(1700);
    await page.mouse.move(1230, 740, { steps: 20 }); await page.waitForTimeout(600);
    // Preserve the same document across Swup navigation; a full reload loses this marker.
    await page.evaluate(() => { window.__captureDocument = 'same-document'; });
    mark('navigate'); await fourth.click();
    await page.waitForURL('**/?page_id=5');
    await page.locator('.entry-title').filter({ hasText: 'Aurora' }).waitFor();
    await page.waitForTimeout(1600);
    assert.equal(await page.evaluate(() => window.__captureDocument), 'same-document');
    const hero = page.locator('.entry-content img').first();
    await hero.hover(); await page.waitForTimeout(2100);
    await page.mouse.move(1230, 740, { steps: 20 });
    for (let i = 0; i < 36; i++) { await page.mouse.wheel(0, 18); await page.waitForTimeout(35); }
    await page.waitForTimeout(1400);
    await page.screenshot({ path: path.join(output, 'demo-detail.png') });
    mark('return'); await page.getByRole('link', { name: 'Back to works →', exact: true }).click();
    await page.waitForURL(base + '/');
    await page.waitForTimeout(2000);
    assert.equal(await page.evaluate(() => window.__captureDocument), 'same-document');
    assert.deepEqual(errors, []);
    const video = page.video();
    await context.close();
    const videoPath = await video.path();
    // Trim the initial preparation; retain the reload, hover, scroll and both transitions.
    // Detecting duration below makes the trim independent of browser startup latency.
    const probe = spawnSync(ffmpeg, ['-hide_banner', '-i', videoPath], { encoding: 'utf8' });
    const match = probe.stderr.match(/Duration: (\d+):(\d+):(\d+\.\d+)/);
    assert(match, 'Missing video duration');
    const duration = Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
    const recordedSequence = (Date.now() - sequence[0].time) / 1000;
    const start = Math.max(0, duration - recordedSequence + 0.45);
    const mp4 = path.join(output, 'transition-lab-demo.mp4');
    convert(['-ss', start.toFixed(3), '-i', videoPath, '-an', '-c:v', 'libx264', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', mp4]);
    const gif = path.join(output, 'transition-lab-preview.gif');
    convert(['-ss', '0', '-t', '7', '-i', mp4, '-filter_complex', 'fps=15,scale=800:-1:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=3', '-loop', '0', gif]);
    for (const [name, second] of [['reveal', 0.4], ['hover', 3.6], ['transition', Math.max(0, (sequence.find(x => x.label === 'navigate').time - sequence[0].time) / 1000)]]) {
      convert(['-ss', String(second), '-i', mp4, '-frames:v', '1', path.join(raw, `${name}.png`)]);
    }
    fs.writeFileSync(path.join(output, 'capture-report.json'), JSON.stringify({ viewport: '1280x800', theme: 'The Box 1.5.1', plugin: '0.7.0', audio: false, reducedMotion: false, animationSettings: 'Plugin defaults, unchanged', artwork: 'Original SVG illustrations generated by capture-fixture.cjs', demoStyling: 'Recording-only layout CSS; not included in plugin ZIP', zoom, swupSameDocument: true, pageErrors: errors, rawDuration: duration, trimmedStart: start, sequence: sequence.map(x => ({ label: x.label, seconds: (x.time - sequence[0].time) / 1000 })) }, null, 2));
    console.log(JSON.stringify({ mp4, gif, duration, start, checks: 'zoom 1.1, Swup without reload, no page errors' }, null, 2));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
