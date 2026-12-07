const { test } = require('node:test');
const assert = require('node:assert/strict');
const { fixture } = require('./runtime.cjs');
const schema = require('../config/schema.json');
const profile = key => ({ preset: key, selectors: schema.presets[key].selectors });
const page = content => `<html><head><title>Example</title></head><body class="tl-enabled">${content}</body></html>`;

test('block markup automatically resolves main and optional navigation stays disabled', () => {
  const f = fixture(false, false, profile('wordpress'), { html: page('<main><h1 class="wp-block-post-title">Example</h1><div class="wp-block-post-content"><p>Text</p><figure class="wp-block-image"><img src="/sample.png"></figure></div></main>') });
  assert.equal(f.options.containers[0], 'main');
  assert.equal(f.w.transitionLabDiagnostics.fields.contentRoot.selector, 'main');
  assert.equal(f.w.transitionLabDiagnostics.fields.navigation.status, '指定なし・無効');
  assert.equal(f.w.document.querySelectorAll('[data-tl-image]').length, 1);
  assert.equal(f.w.document.querySelectorAll('.tl-image-wrap').length, 0);
  f.dom.window.close();
});
test('generic preset works on #primary when no main or #content exists', () => {
  const f = fixture(false, false, profile('generic'), { html: page('<div id="primary"><h1>Title</h1><p>Text</p><img src="/image.png"></div>') });
  assert.equal(f.options.containers[0], '#primary');
  assert.equal(f.w.transitionLabDiagnostics.fields.reveal.count, 3);
  f.dom.window.close();
});
test('automatic priority is explicit rather than DOM order', () => {
  const f = fixture(false, false, profile('wordpress'), { html: page('<main></main><div id="content"><h2 class="entry-title">Title</h2></div>') });
  assert.equal(f.w.transitionLabDiagnostics.fields.contentRoot.selector, '#content');
  f.dom.window.close();
});
test('missing explicit root does not fall back to main', () => {
  const f = fixture(false, false, { selectors: { contentRoot: '#missing' } }, { html: page('<main><h1>Visible content</h1></main>') });
  assert.equal(f.observers.length, 0);
  assert.equal(f.w.transitionLabDiagnostics.fields.contentRoot.count, 0);
  assert(f.w.transitionLabDiagnostics.warnings.length);
  f.dom.window.close();
});
test('missing or duplicate page containers disable Swup but preserve reveals and hover', () => {
  for (const pageContainer of ['#missing', '.duplicate', 'body']) {
    const f = fixture(false, false, { selectors: { pageContainer } }, { html: page('<div class="duplicate"></div><div class="duplicate"></div><div id="content"><div class="entry-content"><h2>Title</h2><img src="/img.png"></div></div>') });
    assert.equal(f.options, undefined);
    assert.equal(f.observers.length, 1);
    const img = f.w.document.querySelector('img');
    img.dispatchEvent(new f.w.MouseEvent('pointerover', { bubbles: true }));
    assert(img.closest('[data-tl-image]').classList.contains('tl-hover-zoom'));
    f.dom.window.close();
  }
});
test('invalid reveal selector only disables reveals and never hides content', () => {
  const f = fixture(false, false, { selectors: { reveal: '[' } });
  assert.equal(f.w.transitionLabDiagnostics.fields.reveal.count, 0);
  assert.equal(f.w.document.querySelector('h3').style.opacity, '');
  assert(f.w.document.querySelector('[data-tl-image]'));
  assert(f.options);
  f.dom.window.close();
});
test('invalid image or wrapper selector only disables image effects', () => {
  for (const selectors of [{ images: '[' }, { imageWrappers: '[' }]) {
    const f = fixture(false, false, { selectors });
    assert.equal(f.w.document.querySelectorAll('[data-tl-image]').length, 0);
    assert(f.w.transitionLabDiagnostics.fields.reveal.count > 0);
    f.dom.window.close();
  }
});
test('custom navigation matches hrefs despite reordered links, preserving theme classes and listeners', () => {
  const html = page('<nav class="navigation toggled"><button>Menu</button><ul><li class="theme-item current-menu-item"><a href="/">Home</a></li><li class="theme-item"><a href="/next/">Next</a></li></ul></nav><main><h1>Example</h1></main>');
  const f = fixture(false, false, { ...profile('generic'), preset: 'custom', selectors: { ...profile('generic').selectors, navigation: '.navigation' } }, { html });
  let clicked = 0; f.w.document.querySelector('button').addEventListener('click', () => clicked++);
  const next = new f.w.DOMParser().parseFromString(page('<nav class="navigation"><ul><li class="current-menu-item"><a href="/next/" aria-current="page">Next</a></li><li><a href="/">Home</a></li></ul></nav><main><h1>Next</h1></main>'), 'text/html');
  f.hooks['content:replace']({ to: { document: next, url: '/next/' } });
  const nextLink = f.w.document.querySelector('a[href*="/next/"]');
  assert(nextLink.closest('li').classList.contains('current-menu-item'));
  assert(nextLink.closest('li').classList.contains('theme-item'));
  assert.equal(nextLink.getAttribute('aria-current'), 'page');
  assert(f.w.document.querySelector('nav').classList.contains('toggled'));
  f.w.document.querySelector('button').click(); assert.equal(clicked, 1);
  f.dom.window.close();
});
test('navigation left blank is not synchronized', () => {
  const f = fixture(false, false, { selectors: { navigation: '' } });
  const next = new f.w.DOMParser().parseFromString(page('<nav id="site-navigation"><li><a href="/">Home</a></li></nav><div id="main"></div>'), 'text/html');
  f.hooks['content:replace']({ to: { document: next, url: '/next/' } });
  assert(f.w.document.querySelector('li').classList.contains('current-menu-item'));
  f.dom.window.close();
});
test('destination cannot switch to a different auto candidate after Swup has started', () => {
  const f = fixture(false, false, { selectors: { pageContainer: 'auto' } });
  assert.equal(f.options.containers[0], '#main');
  const next = new f.w.DOMParser().parseFromString(page('<main><h1>Next</h1></main>'), 'text/html');
  let ignored = false;
  assert.throws(() => f.hooks['content:replace']({ to: { document: next, url: '/next/' }, ignore() { ignored = true; } }), /native navigation/);
  assert(ignored);
  f.dom.window.close();
});
test('diagnostic UI appears only for administrators', () => {
  const visitor = fixture(); assert.equal(visitor.w.document.querySelector('#tl-diagnostics'), null); visitor.dom.window.close();
  const admin = fixture(false, false, {}, { admin: true });
  assert.match(admin.w.document.querySelector('#tl-diagnostics').textContent, /出現対象/);
  assert.match(admin.w.document.querySelector('#tl-diagnostics').textContent, /ページ遷移: 有効/);
  admin.dom.window.close();
});
test('real Swup uses a custom container across navigation', async () => {
  const f = fixture(true, false, { ...profile('generic'), selectors: { ...profile('generic').selectors, contentRoot: '.article-body', pageContainer: '.page-view' } }, {
    html: page('<section class="page-view"><div class="article-body"><h1>Before</h1></div></section>'),
    responseHtml: page('<section class="page-view"><div class="article-body"><h1>After</h1><img src="/image.png"></div></section>')
  });
  await new Promise(resolve => f.w.setTimeout(resolve, 30));
  const completed = new Promise(resolve => f.instance.hooks.on('visit:end', resolve, { once: true }));
  f.instance.navigate('/next/?transition_lab=wipe'); await completed;
  assert.equal(f.w.document.querySelector('h1').textContent, 'After');
  assert(f.w.document.querySelector('.page-view.swup-transition-main'));
  assert(f.w.document.querySelector('[data-tl-image]'));
  f.instance.destroy(); f.dom.window.close();
});
