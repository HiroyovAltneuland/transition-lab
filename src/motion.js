import { createTargetResolver, syncNavigation } from './targets.js';

(() => {
  'use strict';
  if (window.transitionLabStarted) return;
  window.transitionLabStarted = true;
  const mode = window.transitionLabMode || new URL(location.href).searchParams.get('transition_lab') || 'wipe';
  if (!['fade', 'lift', 'wipe'].includes(mode)) return;
  document.body.classList.add('tl-enabled');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const ease = getComputedStyle(document.documentElement).getPropertyValue('--tl-ease').trim();
  const preview = window.transitionLabPreview !== false;
  const defaults = window.transitionLabDefaults;
  const config = { ...defaults, ...(window.transitionLabConfig || {}) };
  const selectors = { ...defaults.selectors, ...(config.selectors || {}) };
  const diagnostic = { fields: {}, warnings: [], transition: '未初期化' };
  const describe = ({ element, ...result }) => result;
  const warned = new Set();
  const resolver = createTargetResolver(selectors, defaults.autoCandidates, (key, message) => {
    const text = `${key}: ${message}`;
    if (!warned.has(text)) {
      warned.add(text); diagnostic.warnings.push(text);
      console.warn(`[Transition Lab] ${text}`);
    }
  });
  const renderDiagnostic = () => {
    window.transitionLabDiagnostics = diagnostic;
    if (!window.transitionLabAdmin) return;
    let panel = document.querySelector('#tl-diagnostics');
    if (!panel) {
      panel = document.createElement('details'); panel.id = 'tl-diagnostics'; panel.className = 'tl-diagnostics';
      document.body.append(panel);
    }
    const open = panel.open;
    panel.replaceChildren(); panel.open = open;
    const summary = document.createElement('summary'); summary.textContent = 'Transition Lab 診断'; panel.append(summary);
    const list = document.createElement('dl'); panel.append(list);
    const labels = { contentRoot: 'コンテンツ', pageContainer: 'ページ切替', navigation: 'ナビ', reveal: '出現対象', images: '画像', imageWrappers: '既存ラッパー' };
    for (const [key, result] of Object.entries(diagnostic.fields)) {
      const term = document.createElement('dt'), value = document.createElement('dd');
      term.textContent = labels[key] || key;
      value.textContent = `${result.count}件 / ${result.status} / ${result.selector || '空欄'}`;
      list.append(term, value);
    }
    const status = document.createElement('p'); status.textContent = `ページ遷移: ${diagnostic.transition}`; panel.append(status);
    for (const warning of diagnostic.warnings) {
      const text = document.createElement('p'); text.textContent = warning; panel.append(text);
    }
  };
  const palettes = Array.isArray(config.palettes) && config.palettes.length ? config.palettes : defaults.palettes;
  const ms = key => Math.max(0, Number(config[key]) || 0) * 1000;
  const assigned = new WeakMap(), seen = new WeakSet();
  const animations = new Set(), overlays = new Set(), hovered = new Map();
  let cursor = 0, observer;
  const paletteFor = element => {
    if (!assigned.has(element)) {
      assigned.set(element, palettes[cursor % palettes.length]);
      element.dataset.tlPalette = String(cursor++ % palettes.length);
    }
    return assigned.get(element);
  };
  const animate = (element, frames, options) => {
    const animation = element.animate(frames, options);
    animations.add(animation);
    animation.finished.then(() => animations.delete(animation), () => animations.delete(animation));
    return animation;
  };
  const removeOverlay = overlay => { overlay.remove(); overlays.delete(overlay); };
  const clearOverlays = () => {
    overlays.forEach(removeOverlay);
    hovered.forEach((overlay, element) => element.classList.remove('tl-hover-zoom'));
    hovered.clear();
  };
  const overlayFor = (element, hover = false) => {
    const rect = element.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const overlay = document.createElement('span');
    overlay.className = hover ? 'tl-color-layer tl-color-hover' : 'tl-color-layer';
    overlay.setAttribute('aria-hidden', 'true');
    const [from, to] = paletteFor(element);
    Object.assign(overlay.style, {
      left: `${rect.left + scrollX}px`, top: `${rect.top + scrollY}px`,
      width: `${rect.width}px`, height: `${rect.height}px`,
      backgroundImage: `linear-gradient(90deg, ${from}, ${to})`,
      borderRadius: getComputedStyle(element).borderRadius
    });
    document.body.append(overlay);
    overlays.add(overlay);
    return overlay;
  };
  const reveal = (element, index) => {
    if (reduced.matches || !element.animate || seen.has(element)) return;
    seen.add(element);
    const delay = Math.min(index, 5) * ms('stagger');
    if (mode !== 'wipe') {
      animate(element, [{ opacity: 0, transform: `translateY(${mode === 'lift' ? 24 : 0}px)` }, { opacity: 1, transform: 'none' }],
        { duration: 420, delay, fill: 'backwards', easing: ease });
      return;
    }
    const total = Math.max(1, ms('revealWipe') + ms('revealFade'));
    const wipeEnd = ms('revealWipe') / total;
    const overlay = overlayFor(element);
    animate(element, [
      { opacity: 0, clipPath: 'inset(0 100% 0 0)', offset: 0 },
      { opacity: 0, clipPath: 'inset(0)', offset: wipeEnd },
      { opacity: 1, clipPath: 'inset(0)', offset: 1 }
    ], { duration: total, delay, fill: 'backwards', easing: 'linear' });
    if (overlay) animate(overlay, [
      { transform: 'scaleX(0)', opacity: config.revealOpacity / 100, offset: 0 },
      { transform: 'scaleX(1)', opacity: config.revealOpacity / 100, offset: wipeEnd },
      { transform: 'scaleX(1)', opacity: 0, offset: 1 }
    ], { duration: total, delay, fill: 'backwards', easing: 'linear' }).finished
      .then(() => removeOverlay(overlay), () => removeOverlay(overlay));
  };
  const stop = () => {
    observer?.disconnect();
    animations.forEach(animation => animation.cancel());
    clearOverlays();
  };
  const nativeLink = (url, link) =>
    url.origin !== location.origin || !/^https?:$/.test(url.protocol) ||
    !!link?.closest('[data-no-swup], [download], [rel="lightbox"], [data-lightbox]') ||
    !!(link?.target && link.target !== '_self') ||
    /\/wp-admin(?:\/|$)|\/wp-login\.php$|\/feed\/?$|\.(?!php$|html?$)[a-z0-9]{2,6}$/i.test(url.pathname) ||
    url.searchParams.has('_wpnonce') || url.searchParams.has('action');
  const prepareLinks = () => {
    if (!window.transitionLabMode || !preview) return;
    document.querySelectorAll('a[href]').forEach(link => {
      const next = new URL(link.href, location.href);
      if (nativeLink(next, link)) return;
      if (next.pathname === location.pathname && next.search === location.search && next.hash) return;
      if (!next.searchParams.has('transition_lab')) next.searchParams.set('transition_lab', mode);
      link.href = next.href;
    });
  };
  const init = () => {
    observer?.disconnect();
    prepareLinks();
    const rootResult = resolver.single(document, 'contentRoot');
    diagnostic.fields.contentRoot = describe(rootResult);
    diagnostic.fields.navigation = describe(resolver.single(document, 'navigation'));
    const root = rootResult.element;
    if (!root) {
      for (const key of ['reveal', 'images', 'imageWrappers']) diagnostic.fields[key] = { selector: selectors[key], count: 0, status: 'コンテンツ未検出・停止' };
      renderDiagnostic(); return;
    }
    let images = resolver.all(root, selectors.images, 'images').filter(element => element.tagName === 'IMG');
    const wrappers = resolver.all(root, selectors.imageWrappers, 'imageWrappers');
    if (resolver.invalid.has('imageWrappers')) images = [];
    const wrapperSet = new Set(wrappers), media = new Set();
    for (const img of images) {
      let wrapper = img.parentElement;
      while (wrapper && wrapper !== root && !wrapperSet.has(wrapper) && !wrapper.classList.contains('tl-image-wrap')) wrapper = wrapper.parentElement;
      if (!wrapper || wrapper === root) {
        wrapper = document.createElement('span'); wrapper.className = 'tl-image-wrap';
        img.before(wrapper); wrapper.append(img);
      }
      wrapper.setAttribute('data-tl-image', ''); media.add(wrapper);
      wrapper.classList.toggle('tl-block-image', config.preset === 'the-box' && wrapper.tagName === 'A');
    }
    diagnostic.fields.images = { selector: selectors.images, count: images.length, status: resolver.invalid.has('images') || resolver.invalid.has('imageWrappers') ? '構文エラー・停止' : '有効' };
    diagnostic.fields.imageWrappers = { selector: selectors.imageWrappers, count: wrappers.length, status: resolver.invalid.has('imageWrappers') ? '構文エラー・停止' : selectors.imageWrappers ? '検出済み' : '画像を自動ラップ' };
    const text = resolver.all(root, selectors.reveal, 'reveal').filter(el => !el.matches('p') || !el.querySelector('img, iframe, video, audio, script'));
    const candidates = selectors.reveal && !resolver.invalid.has('reveal') ? [...new Set([...text, ...media])] : [];
    const elements = candidates.filter(el => !candidates.some(parent => parent !== el && parent.contains(el)));
    diagnostic.fields.reveal = { selector: selectors.reveal, count: elements.length, status: resolver.invalid.has('reveal') ? '構文エラー・停止' : selectors.reveal ? '有効' : '空欄・停止' };
    renderDiagnostic();
    elements.forEach(paletteFor);
    if (!('IntersectionObserver' in window) || reduced.matches) return;
    observer = new IntersectionObserver(entries => {
      entries.filter(entry => entry.isIntersecting).forEach((entry, index) => {
        reveal(entry.target, index);
        observer.unobserve(entry.target);
      });
    }, { threshold: 0, rootMargin: '0px 0px -12px 0px' });
    elements.filter(element => !seen.has(element)).forEach(element => observer.observe(element));
  };
  const startHover = element => {
    if (reduced.matches || !element.animate || !matchMedia('(hover: hover) and (pointer: fine)').matches || hovered.has(element)) return;
    const overlay = overlayFor(element, true);
    if (!overlay) return;
    hovered.set(element, overlay);
    element.classList.add('tl-hover-zoom');
    // Both layers use the same independent CSS scale, keeping color aligned.
    overlay.getBoundingClientRect();
    overlay.classList.add('tl-hover-zoom');
    animate(overlay, [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0)' }], { duration: ms('hoverSweep'), easing: 'linear' });
    const hoverTotal = Math.max(1, ms('hoverSweep') + ms('hoverSettle'));
    animate(overlay, [
      { opacity: config.hoverPeak / 100, offset: 0 },
      { opacity: config.hoverPeak / 100, offset: ms('hoverSweep') / hoverTotal },
      { opacity: config.hoverRest / 100, offset: 1 }
    ], { duration: hoverTotal, easing: 'linear' });
  };
  const endHover = element => {
    element.classList.remove('tl-hover-zoom');
    const overlay = hovered.get(element);
    if (!overlay) return;
    hovered.delete(element);
    overlay.classList.remove('tl-hover-zoom');
    const opacity = getComputedStyle(overlay).opacity;
    // Leave from the currently displayed strength, even during the initial pass.
    animations.forEach(animation => {
      if (animation.effect?.target === overlay) animation.cancel();
    });
    animate(overlay, [{ opacity }, { opacity: 0 }], { duration: ms('hoverOut') }).finished
      .then(() => removeOverlay(overlay), () => removeOverlay(overlay));
  };
  document.addEventListener('pointerover', event => {
    const element = event.target.closest?.('[data-tl-image]');
    if (element && !element.contains(event.relatedTarget)) startHover(element);
  });
  document.addEventListener('pointerout', event => {
    const element = event.target.closest?.('[data-tl-image]');
    if (element && !element.contains(event.relatedTarget)) endHover(element);
  });
  window.addEventListener('resize', clearOverlays);
  reduced.addEventListener('change', () => { stop(); init(); });
  const enableSwup = () => {
    const container = resolver.single(document, 'pageContainer');
    diagnostic.fields.pageContainer = describe(container);
    if (!window.TransitionLabCreateSwup || !container.element) {
      diagnostic.transition = '通常のページ移動（出現・ホバーは独立して動作）'; renderDiagnostic(); return;
    }
    const lockedSelector = container.selector;
    const swup = window.TransitionLabCreateSwup({
      containers: [lockedSelector], cache: false, timeout: 10000,
      ignoreVisit: (href, { el } = {}) => {
        const next = new URL(href, location.href);
        return nativeLink(next, el) || (preview && next.searchParams.get('transition_lab') !== mode) ||
          (!preview && next.searchParams.has('transition_lab'));
      }
    });
    swup.hooks.on('content:replace', visit => {
      // Keep third-party initialization working on pages with forms/embeds or new scripts.
      const next = visit.to.document;
      const nextContainer = next ? resolver.exact(next, lockedSelector, 'pageContainer') : null;
      const currentContainer = resolver.exact(document, lockedSelector, 'pageContainer');
      const known = new Set([...document.scripts].filter(s => s.src).map(s => s.src));
      // Native search forms need no JS initialization and Swup does not submit them.
      const dynamicForm = nextContainer?.element && [...nextContainer.element.querySelectorAll('form')].some(form => !form.matches('[role="search"], .search-form, .wp-block-search'));
      const unsafe = !next?.body.classList.contains('tl-enabled') || !nextContainer?.element || !currentContainer.element ||
        [...(next?.querySelectorAll('script[src]') || [])].some(script => !known.has(script.src)) ||
        dynamicForm || nextContainer?.element?.querySelector('script:not([type="application/ld+json"]), iframe');
      if (unsafe) {
        diagnostic.transition = 'リンク先の領域不一致・対話機能のため通常遷移'; renderDiagnostic();
        visit.ignore();
        location.assign(visit.to.url);
        throw new Error('Transition Lab: native navigation for interactive content.');
      }
      stop();
      const currentNav = resolver.single(document, 'navigation'), nextNav = resolver.single(next, 'navigation');
      if (currentNav.element && nextNav.element) {
        syncNavigation(currentNav.element, nextNav.element, new URL(visit.from?.url || location.href, location.href).href, new URL(visit.to.url, location.href).href);
        // The Box-specific menu close behavior stays within its own preset.
        if (config.preset === 'the-box') currentNav.element.classList.remove('toggled');
      }
    }, { before: true, priority: -1000 });
    swup.hooks.on('page:view', () => {
      prepareLinks();
      document.dispatchEvent(new CustomEvent('transition-lab:page-view'));
    });
    // Measure color overlays after the slide transform has finished.
    swup.hooks.on('visit:end', () => init());
    swup.hooks.on('visit:start', () => stop());
    swup.hooks.on('visit:abort', () => init());
    document.documentElement.classList.add('tl-swup');
    diagnostic.transition = '有効（左→右）'; renderDiagnostic();
  };
  init();
  enableSwup();
  window.addEventListener('pageshow', event => { if (event.persisted) { stop(); init(); } });
})();
