const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { JSDOM, VirtualConsole } = require('jsdom');
const code = readFileSync(join(__dirname, '../assets/motion.js'), 'utf8');
function fixture(realSwup = false, publicMode = false, config = {}, fixtureOptions = {}) {
  const dom = new JSDOM(fixtureOptions.html || `<html><head><title>Works</title></head><body class="tl-enabled"><nav id="site-navigation"><ul><li class="current-menu-item"><a href="/">Home</a></li></ul></nav><div id="main"><div id="content"><div class="entry-content">${Array.from({ length: 12 }, (_, i) => `<h3>Work ${i}</h3>`).join('')}<p><a href="/image.jpg"><img src="/image.jpg"></a></p><a id="next" href="/next/">Next</a><a id="external" href="https://example.com/">External</a></div></div></div></body></html>`, { url: 'https://altneuland.net/?transition_lab=wipe', runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole: new VirtualConsole() });
  const w = dom.window, calls = [], observers = [], media = { matches: false, addEventListener(type, cb) { this.change = cb; } };
  w.transitionLabMode = 'wipe';
  w.transitionLabPreview = !publicMode;
  w.transitionLabConfig = config;
  w.transitionLabAdmin = !!fixtureOptions.admin;
  w.matchMedia = query => query.includes('reduced-motion') ? media : { matches: true, addEventListener() {}, removeEventListener() {} };
  w.scrollTo = () => {};
  Object.defineProperty(w.HTMLElement.prototype, 'innerText', { get() { return this.textContent; }, set(value) { this.textContent = value; } });
  w.Element.prototype.scrollIntoView = () => {};
  w.Element.prototype.getBoundingClientRect = () => ({ left: 10, top: 20, width: 200, height: 100, right: 210, bottom: 120 });
  w.Element.prototype.animate = function(frames, options) {
    let resolve;
    const animation = { effect: { target: this }, finished: new Promise(r => { resolve = r; }), cancel() { this.cancelled = true; resolve(); }, finish: () => resolve() };
    calls.push({ element: this, frames, options, animation });
    return animation;
  };
  w.IntersectionObserver = class {
    constructor(callback) { this.callback = callback; this.targets = []; observers.push(this); }
    observe(element) { this.targets.push(element); }
    unobserve() {}
    disconnect() { this.disconnected = true; }
  };
  const hooks = {};
  let instance, options;
  if (realSwup) {
    w.CSS = { escape: value => value };
    w.fetch = async url => {
      const body = fixtureOptions.responseHtml || `<html lang="ja"><head><title>Next page</title></head><body class="tl-enabled page-next"><nav id="site-navigation"><ul><li><a href="/">Home</a></li></ul></nav><div id="main"><div id="content"><div class="entry-content"><h2 id="new-heading">New project</h2><a href="/third/">Third</a></div></div></div></body></html>`;
      const response = new Response(body, { headers: { 'Content-Type': 'text/html' } });
      Object.defineProperty(response, 'url', { value: new URL(url, w.location.href).href });
      return response;
    };
    w.eval(readFileSync(join(__dirname, '../assets/swup.bundle.js'), 'utf8'));
    const create = w.TransitionLabCreateSwup;
    w.TransitionLabCreateSwup = opts => (instance = create(opts));
  } else w.TransitionLabCreateSwup = opts => { options = opts; return { hooks: { on: (key, fn) => { hooks[key] = fn; }, before: (key, fn) => { hooks[key] = fn; } } }; };
  w.eval(code);
  return { dom, w, calls, observers, media, hooks, options, get instance() { return instance; } };
}

module.exports = { fixture, code };
