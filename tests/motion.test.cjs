const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { fixture, code } = require('./runtime.cjs');
test('10 palettes cycle in DOM order; 100ms left-to-right color pass, 280ms fade', () => {
  const f = fixture();
  const headings = [...f.w.document.querySelectorAll('h3')];
  assert.deepEqual(headings.map(el => el.dataset.tlPalette), ['0','1','2','3','4','5','6','7','8','9','0','1']);
  f.observers[0].callback([{ target: headings[0], isIntersecting: true }]);
  const content = f.calls.find(c => c.element === headings[0]);
  assert.equal(content.frames[0].clipPath, 'inset(0 100% 0 0)');
  assert.equal(content.options.duration * content.frames[1].offset, 100);
  assert.equal(content.options.duration - 100, 280);
  const overlay = f.w.document.querySelector('.tl-color-layer');
  assert.match(overlay.style.backgroundImage, /rgb\(0, 62, 31\)/);
  assert.equal(f.calls.find(c => c.element === overlay).frames[0].opacity, .6);
  assert.equal(overlay.getAttribute('aria-hidden'), 'true');
  assert.equal(f.w.document.querySelector('#next').search, '?transition_lab=wipe');
  assert.equal(f.w.document.querySelector('#external').href, 'https://example.com/');
  f.dom.window.close();
});
test('image hover uses 100ms; reduced motion cancels and removes all color layers', async () => {
  const f = fixture(), image = f.w.document.querySelector('img');
  image.dispatchEvent(new f.w.MouseEvent('pointerover', { bubbles: true }));
  assert.equal(f.calls.find(c => c.frames[0].clipPath === 'inset(0 100% 0 0)').options.duration, 100);
  assert(image.closest('[data-tl-image]').classList.contains('tl-hover-zoom'));
  assert.equal(f.calls.at(-1).frames.at(-1).opacity, .12);
  assert.equal(f.w.document.querySelectorAll('.tl-color-hover').length, 1);
  f.media.matches = true; f.media.change();
  await Promise.resolve();
  assert.equal(f.w.document.querySelectorAll('.tl-color-layer').length, 0);
  assert(!image.closest('[data-tl-image]').classList.contains('tl-hover-zoom'));
  assert(f.calls.every(c => c.animation.cancelled));
  image.dispatchEvent(new f.w.MouseEvent('pointerover', { bubbles: true }));
  assert.equal(f.w.document.querySelectorAll('.tl-color-hover').length, 0);
  f.dom.window.close();
});
test('Swup reinitialization is idempotent and unsafe links bypass PJAX', () => {
  const f = fixture();
  f.hooks['visit:end'](); f.hooks['visit:end']();
  assert.equal(f.w.document.querySelectorAll('.tl-image-wrap').length, 1);
  assert.equal(f.options.ignoreVisit('/wp-admin/?transition_lab=wipe'), true);
  assert.equal(f.options.ignoreVisit('/image.jpg?transition_lab=wipe'), true);
  assert.equal(f.options.ignoreVisit('/next/?transition_lab=wipe'), false);
  const before = f.observers.length;
  f.w.eval(code);
  assert.equal(f.observers.length, before);
  f.dom.window.close();
});
test('bundled Swup + Slide actually replaces content, title, body classes and reinitializes', async () => {
  const f = fixture(true);
  await new Promise(resolve => f.w.setTimeout(resolve, 30));
  const completed = new Promise(resolve => f.instance.hooks.on('visit:end', resolve, { once: true }));
  f.instance.navigate('/next/?transition_lab=wipe');
  await completed;
  assert.equal(f.w.document.title, 'Next page');
  assert(f.w.document.body.classList.contains('page-next'));
  assert(f.w.document.querySelector('#new-heading'));
  assert(f.w.document.querySelector('#main').classList.contains('swup-transition-main'));
  assert.equal(f.w.document.querySelector('#site-navigation li').className, '');
  assert(f.observers.length >= 2);
  f.instance.destroy();
  f.dom.window.close();
});
test('public mode keeps clean URLs and accepts normal internal navigation', () => {
  const f = fixture(false, true);
  assert.equal(f.w.document.querySelector('#next').search, '');
  assert.equal(f.options.ignoreVisit('/next/'), false);
  assert.equal(f.options.ignoreVisit('/next/?transition_lab=fade'), true);
  f.dom.window.close();
});
test('preview URL rewriting and Swup use the same native-link exclusions', () => {
  const f = fixture();
  const cases = [
    ['https://example.com/', ''], ['mailto:hello@example.com', ''],
    ['/wp-admin/', ''], ['/wp-login.php', ''], ['/feed/', ''], ['/image.jpg', ''],
    ['/next/?action=delete', ''], ['/next/?_wpnonce=test', ''],
    ['/next/', 'download'], ['/next/', 'data-no-swup'],
    ['/next/', 'rel="lightbox"'], ['/next/', 'data-lightbox="images"'], ['/next/', 'target="_blank"']
  ];
  for (const [href, attributes] of cases) {
    const container = f.w.document.createElement('div');
    container.innerHTML = `<a href="${href}" ${attributes}>Example</a>`;
    const link = container.firstChild;
    f.w.document.body.append(link);
    const before = link.href;
    f.hooks['page:view']();
    assert.equal(link.href, before, `${href} should not be rewritten`);
    assert.equal(f.options.ignoreVisit(link.href, { el: link }), true);
  }
  f.dom.window.close();
});
test('page slide enters from left and exits right without vertical movement', () => {
  const f = fixture();
  const style = f.w.document.createElement('style');
  style.textContent = readFileSync(join(__dirname, '../assets/motion.css'), 'utf8').replace(/@view-transition\s*\{[^}]*\}/g, '');
  f.w.document.head.append(style);
  const root = f.w.document.documentElement, main = f.w.document.querySelector('#main');
  main.classList.add('swup-transition-main');
  root.classList.add('is-changing', 'is-animating');
  assert.equal(f.w.getComputedStyle(main).transform, 'translate3d(-24px, 0px, 0px)');
  root.classList.add('is-leaving');
  assert.equal(f.w.getComputedStyle(main).transform, 'translate3d(24px, 0px, 0px)');
  f.dom.window.close();
});
test('published palette, reveal and hover parameters drive real animation frames', () => {
  const f = fixture(false, false, {
    palettes: [['#112233', '#445566'], ['#778899', '#aabbcc']],
    revealWipe: .2, revealFade: .4, revealOpacity: 35,
    hoverSweep: .25, hoverSettle: .3, hoverPeak: 40, hoverRest: 8
  });
  const headings = [...f.w.document.querySelectorAll('h3')];
  assert.deepEqual(headings.slice(0, 4).map(el => el.dataset.tlPalette), ['0', '1', '0', '1']);
  f.observers[0].callback([{ target: headings[0], isIntersecting: true }]);
  const content = f.calls.find(c => c.element === headings[0]);
  assert(Math.abs(content.options.duration - 600) < .001);
  assert(Math.abs(content.options.duration * content.frames[1].offset - 200) < .001);
  const layer = f.w.document.querySelector('.tl-color-layer');
  assert.match(layer.style.backgroundImage, /rgb\(17, 34, 51\)/);
  assert.equal(f.calls.find(c => c.element === layer).frames[0].opacity, .35);
  f.w.document.querySelector('img').dispatchEvent(new f.w.MouseEvent('pointerover', { bubbles: true }));
  const sweep = f.calls.find(c => c.element.classList.contains('tl-color-hover') && c.frames[0].clipPath);
  assert.equal(sweep.options.duration, 250);
  assert.equal(f.calls.at(-1).frames.at(-1).opacity, .08);
  f.dom.window.close();
});
test('zero-second reveal and hover remain finite and complete immediately', () => {
  const f = fixture(false, false, { revealWipe: 0, revealFade: 0, hoverSweep: 0, hoverSettle: 0 });
  f.observers[0].callback([{ target: f.w.document.querySelector('h3'), isIntersecting: true }]);
  f.w.document.querySelector('img').dispatchEvent(new f.w.MouseEvent('pointerover', { bubbles: true }));
  for (const call of f.calls) {
    assert(call.options.duration <= 1);
    for (const frame of call.frames) if ('offset' in frame) assert(Number.isFinite(frame.offset));
  }
  f.dom.window.close();
});
