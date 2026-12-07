# Changelog

## 0.7.4 — Public beta

- Use the Japanese term for "root element" consistently in selector settings and the README.
- Clarify that selectors search descendants of the chosen root element; the root can be selected by ID, class or tag.
- Animation behavior and saved settings remain unchanged.

## 0.7.3 — Public beta

- Restore Japanese text in the README that was replaced with question marks during a shell-based edit.
- Check project text for invalid UTF-8, replacement characters and runs of question marks before every build.
- Include the text checker in the installable ZIP so rebuilding from its source still works.
- Animation behavior and saved settings remain unchanged.

## 0.7.2 — Public beta

- Match the PHP.wasm test binary to the Node runtime's JSPI/Asyncify capability, fixing initialization on GitHub-hosted runners.
- Share this runtime selection between settings tests and the disposable WordPress lab.
- Animation behavior and saved settings remain unchanged from 0.7.0.

## 0.7.1 — Public beta

- Split release CI into version validation, build, test and ZIP verification steps with bounded timeouts.
- Use patched `ws` 8.23.0 for the development-only PHP.wasm runtime (GHSA-37g9-w4hg-h9qr). This dependency is not included in the WordPress plugin ZIP.
- Animation behavior and saved settings are unchanged from 0.7.0.

## 0.7.0 — Generalization preview

- Left-to-right gradient reveals for text and images.
- A gradient sweep and configurable zoom on image hover.
- Swup page transitions with a horizontal slide, matching the reveal direction.
- Ten editable gradient pairs; timing, opacity and zoom settings.
- Six configurable selectors and The Box / WordPress / generic HTML presets.
- Static CSS and JavaScript settings published on save.
- Administrator preview, selector diagnostics and reduced-motion support.
- Native navigation fallback for unsupported content and selectors.
- GPL-2.0-or-later licensing, third-party notices, automated ZIP releases and demo media.

Verified with The Box 1.5.1 + CC Child Pages, Twenty Twenty-Five 1.5 and Twenty Seventeen 2.4. Compatibility with every theme, page builder or plugin is not guaranteed. The installable ZIP is the Release asset named `transition-lab-0.7.0.zip`; GitHub's automatically generated source archive is intended for developers.
