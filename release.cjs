// Run the same release checks locally and on GitHub Actions.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = __dirname;
const version = fs.readFileSync(path.join(root, 'transition-lab.php'), 'utf8').match(/Version:\s*(\d+\.\d+\.\d+)\s*$/m)?.[1];
if (!version) throw new Error('Missing or invalid plugin version');
const tag = process.env.GITHUB_REF_TYPE === 'tag' ? process.env.GITHUB_REF_NAME : null;
if (tag && tag !== `v${version}`) throw new Error(`Tag ${tag} does not match plugin version v${version}`);
if (process.argv.includes('--check-version')) { console.log(`Release version: ${version}`); process.exit(0); }
function run(command, args) {
  const result = spawnSync(command, args, { cwd: root, stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status || 1);
}
// Invoke npm through Node to avoid Windows .cmd shell quoting.
if (!process.env.npm_execpath) throw new Error('Run with npm run release');
run(process.execPath, [process.env.npm_execpath, 'run', 'build']);
run(process.execPath, [process.env.npm_execpath, 'test']);
run(process.platform === 'win32' ? 'powershell.exe' : 'pwsh', [
  '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(root, 'build-zip.ps1')
]);
