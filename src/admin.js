(() => {
  const form = document.querySelector('#transition-lab-settings');
  if (!form) return;
  const schema = window.transitionLabSelectorSchema;
  const preset = form.querySelector('[name="design[preset]"]');
  const fields = [...form.querySelectorAll('[data-tl-selector]')];
  const status = form.querySelector('#tl-selector-status');
  const check = () => {
    let valid = true;
    for (const field of fields) {
      const info = schema.selectors[field.dataset.tlSelector];
      const value = field.value.trim();
      let message = '';
      if (!value && !info.optional) message = 'セレクターまたは auto を指定してください。';
      else if (value === 'auto' && !info.allowAuto) message = 'この項目では auto は使用できません。';
      else if (value && value !== 'auto') {
        try { document.createDocumentFragment().querySelectorAll(value); }
        catch { message = 'CSSセレクターの構文が正しくありません。'; }
      }
      field.setCustomValidity(message);
      if (message) valid = false;
    }
    status.textContent = valid ? '構文は有効です。実際の一致件数は保存後、サイト上の管理者向け診断で確認できます。' : 'セレクターの構文を確認してください。';
    return valid;
  };
  preset.addEventListener('change', () => {
    const selected = schema.presets[preset.value];
    if (selected) for (const field of fields) field.value = selected.selectors[field.dataset.tlSelector];
    check();
  });
  for (const field of fields) field.addEventListener('input', () => { preset.value = 'custom'; check(); });
  form.addEventListener('submit', event => {
    if (!check()) { event.preventDefault(); form.reportValidity(); }
  });
  check();
})();
