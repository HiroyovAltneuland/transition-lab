const fs = require('node:fs');
const path = require('node:path');
const { loadNodeRuntime } = require('@php-wasm/node');
const { jspi } = require('@php-wasm/node-8-5');

// Match the feature detection used by the official loader. Passing an Asyncify
// binary to a JSPI-capable Node runtime fails during WebAssembly instantiation.
async function loadPhpRuntime() {
  const mode = await jspi() ? 'jspi' : 'asyncify';
  const runtimeDir = path.join(path.dirname(require.resolve('@php-wasm/node-8-5')), mode);
  const versionDir = fs.readdirSync(runtimeDir).find(name => /^8_5_/.test(name));
  if (!versionDir) throw new Error(`Missing PHP 8.5 ${mode} binary`);
  const wasmBinary = fs.readFileSync(path.join(runtimeDir, versionDir, 'php_8_5.wasm'));
  return loadNodeRuntime('8.5', { emscriptenOptions: { wasmBinary, processId: 1 } });
}
module.exports = { loadPhpRuntime };
