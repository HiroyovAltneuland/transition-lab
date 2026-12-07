// User selectors never enter generated CSS. Resolve them before attaching effects.
export function createTargetResolver(selectors, autoCandidates, warn) {
  const invalid = new Set();
  const all = (root, selector, key) => {
    if (selector === '') return [];
    if (typeof selector !== 'string') {
      invalid.add(key); warn(key, 'セレクターは文字列で指定してください。'); return [];
    }
    try { return [...root.querySelectorAll(selector)]; }
    catch {
      invalid.add(key); warn(key, 'セレクターの構文が不正です。別の対象への置き換えは行いません。'); return [];
    }
  };
  const exact = (doc, selector, key) => {
    const elements = all(doc, selector, key);
    const element = elements.length === 1 ? elements[0] : null;
    const safe = element && !element.matches('html, body');
    return { element: safe ? element : null, selector, count: elements.length, status: safe ? '有効' : invalid.has(key) ? '構文エラー' : '一意な領域がありません' };
  };
  const single = (doc, key) => {
    const selector = selectors[key];
    if (selector === '') return { element: null, selector: '', count: 0, status: '指定なし・無効' };
    if (selector === 'auto' && autoCandidates[key]) {
      for (const candidate of autoCandidates[key]) {
        const result = exact(doc, candidate, key);
        if (result.element) return { ...result, status: '自動検出' };
      }
      warn(key, '自動判定で一意な領域が見つかりませんでした。');
      return { element: null, selector: 'auto', count: 0, status: '自動判定できず・無効' };
    }
    const result = exact(doc, selector, key);
    if (!result.element) warn(key, '指定した領域が0件・複数件、またはhtml/bodyのため、この機能を停止します。');
    return result;
  };
  return { all, exact, single, invalid };
}

export function syncNavigation(current, next, currentUrl, nextUrl) {
  const classes = ['current-menu-item', 'current-menu-parent', 'current-menu-ancestor', 'current_page_item', 'current_page_parent', 'current_page_ancestor'];
  const normalized = (link, base) => {
    const url = new URL(link.getAttribute('href'), base);
    url.searchParams.delete('transition_lab');
    return url.href;
  };
  const links = new Map([...next.querySelectorAll('a[href]')].map(link => [normalized(link, nextUrl), link]));
  for (const link of current.querySelectorAll('a[href]')) {
    const target = links.get(normalized(link, currentUrl));
    const item = link.closest('li');
    if (item && current.contains(item)) {
      const nextItem = target?.closest('li');
      for (const name of classes) item.classList.toggle(name, !!nextItem?.classList.contains(name));
    }
    if (target?.hasAttribute('aria-current')) link.setAttribute('aria-current', target.getAttribute('aria-current'));
    else link.removeAttribute('aria-current');
  }
}
