const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '../.test-cache');
fs.mkdirSync(root, { recursive: true });
(async () => {
  for (const [name, url] of [
    ['wordpress.zip', 'https://wordpress.org/latest.zip'],
    ['sqlite.zip', 'https://downloads.wordpress.org/plugin/sqlite-database-integration.latest-stable.zip'],
    ['cc-child-pages.zip', 'https://downloads.wordpress.org/plugin/cc-child-pages.latest-stable.zip']
  ]) {
    const destination = path.join(root, name);
    if (fs.existsSync(destination)) continue;
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url}: ${response.status}`);
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) throw new Error(`Invalid ZIP: ${url}`);
    fs.writeFileSync(destination, bytes);
    console.log(`${name}: ${bytes.length} bytes`);
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
