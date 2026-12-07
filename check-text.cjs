// Reject invalid UTF-8 and text already damaged by a lossy shell encoding step.
const fs = require('node:fs');
const path = require('node:path');
const decoder = new TextDecoder('utf-8', { fatal: true });
const directories = ['.github', 'assets', 'config', 'includes', 'media', 'src', 'tests'];
const root = __dirname;
const errors = [];
let checked = 0;
function check(file) {
  if (/\.(png|gif|mp4|webm)$/i.test(file)) return;
  let text;
  try { text = decoder.decode(fs.readFileSync(path.join(root, file))); }
  catch { errors.push(`${file}: invalid UTF-8`); return; }
  checked++;
  text.split('\n').forEach((line, index) => {
    if (/\?{3,}/.test(line) || line.includes(String.fromCodePoint(0xfffd))) {
      errors.push(`${file}:${index + 1}: possible encoding damage`);
    }
  });
}
function visit(directory) {
  if (!fs.existsSync(path.join(root, directory))) return;
  for (const entry of fs.readdirSync(path.join(root, directory), { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) visit(file);
    else check(file);
  }
}
for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
  if (entry.isFile() && entry.name !== 'preview-server.cjs') check(entry.name);
}
directories.forEach(visit);
if (errors.length) { console.error(errors.join('\n')); process.exitCode = 1; }
else console.log(`UTF-8 and encoding-damage checks passed (${checked} text files)`);
