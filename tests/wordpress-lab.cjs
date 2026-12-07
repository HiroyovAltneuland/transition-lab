// Disposable, in-memory WordPress. Never reads the user's wp-config.php or DB.
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const assert = require('node:assert/strict');
const { loadNodeRuntime } = require('@php-wasm/node');
const { bootWordPressAndRequestHandler } = require('@wp-playground/wordpress');
const { JSDOM } = require('jsdom');
const root = path.join(__dirname, '..'), cache = path.join(root, '.test-cache');
const captureMode = process.argv.includes('--capture');
const port = captureMode ? 4175 : 4174, siteUrl = `http://127.0.0.1:${port}`;
const themes = ['the-box', 'twentytwentyfive', 'twentyseventeen'];
const { fixture } = require('./runtime.cjs');
let php, handler, labCookie;
const requestPage = url => handler.request({ url, headers: { cookie: labCookie } });
const asFile = name => new File([fs.readFileSync(path.join(cache, name))], name);
async function run(code) {
  const response = await php.runStream({ code: '<?php ' + code });
  const text = await response.stdoutText, errors = await response.stderrText;
  if (errors) throw new Error(errors);
  return text;
}
function copyDirectory(source, destination) {
  php.mkdirTree(destination);
  for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
    if (entry.isDirectory()) copyDirectory(path.join(source, entry.name), `${destination}/${entry.name}`);
    else php.writeFile(`${destination}/${entry.name}`, fs.readFileSync(path.join(source, entry.name)));
  }
}
async function selectTheme(theme) {
  if (!themes.includes(theme)) throw new Error('Unknown lab theme');
  return JSON.parse(await run(`
    require '/wordpress/wp-load.php'; switch_theme('${theme}');
    set_theme_mod('nav_menu_locations',array('primary'=>get_option('lab_menu_id'),'top'=>get_option('lab_menu_id')));
    $settings = transition_lab_defaults();
    if ('${theme}' !== 'the-box') {
      $settings['selectors'] = transition_lab_schema()['presets']['wordpress']['selectors'];
      $settings['preset'] = 'wordpress';
    }
    $settings = transition_lab_validate($settings); $revision = transition_lab_publish($settings);
    if (is_wp_error($revision)) throw new Exception($revision->get_error_message());
    update_option('transition_lab_design', array('settings'=>$settings,'revision'=>$revision));
    update_option('transition_lab_public', true);
    echo json_encode(array('theme'=>get_stylesheet(),'themeVersion'=>wp_get_theme()->get('Version'),'wordpress'=>get_bloginfo('version'),'php'=>PHP_VERSION));
  `));
}
async function boot() {
  const runtimeDir = path.join(root, 'node_modules/@php-wasm/node-8-5/asyncify');
  const versionDir = fs.readdirSync(runtimeDir).find(name => /^8_5_/.test(name));
  const wasmBinary = fs.readFileSync(path.join(runtimeDir, versionDir, 'php_8_5.wasm'));
  handler = await bootWordPressAndRequestHandler({
    siteUrl, documentRoot: '/wordpress', phpVersion: '8.5', maxPhpInstances: 1, cookieStore: false,
    createPhpRuntime: () => loadNodeRuntime('8.5', { emscriptenOptions: { wasmBinary, processId: 1 } }),
    wordPressZip: asFile('wordpress.zip'), sqliteIntegrationPluginZip: asFile('sqlite.zip'),
    constants: { WP_DEBUG: false, AUTOMATIC_UPDATER_DISABLED: true, DISABLE_WP_CRON: true }
  });
  php = await handler.getPrimaryPhp();
  for (const directory of ['assets', 'includes', 'config']) copyDirectory(path.join(root, directory), `/wordpress/wp-content/plugins/transition-lab/${directory}`);
  php.writeFile('/wordpress/wp-content/plugins/transition-lab/transition-lab.php', fs.readFileSync(path.join(root, 'transition-lab.php')));
  for (const theme of themes) copyDirectory(path.join(root, '../themes', theme), `/wordpress/wp-content/themes/${theme}`);
  php.writeFile('/tmp/cc.zip', fs.readFileSync(path.join(cache, 'cc-child-pages.zip')));
  await run(`$zip = new ZipArchive(); $zip->open('/tmp/cc.zip'); $zip->extractTo('/wordpress/wp-content/plugins'); $zip->close();`);
  php.mkdirTree('/wordpress/wp-content/mu-plugins');
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200"><rect width="320" height="200" fill="#86b9d6"/><circle cx="160" cy="90" r="55" fill="#fff1ca"/><text x="90" y="180" font-size="24">Motion Study</text></svg>';
  php.mkdirTree('/wordpress/wp-content/uploads'); php.writeFile('/wordpress/wp-content/uploads/lab.svg', svg);
  await run(`
    require '/wordpress/wp-load.php'; require_once ABSPATH.'wp-admin/includes/plugin.php';
    $GLOBALS['wp_rewrite']->set_permalink_structure('');
    activate_plugin('transition-lab/transition-lab.php');
    $plugins = get_plugins(); foreach ($plugins as $file=>$info) if (strpos($file,'cc-child-pages/')===0) activate_plugin($file);
    $front = wp_insert_post(array('post_type'=>'page','post_status'=>'publish','post_title'=>'Motion Works','post_name'=>'works','comment_status'=>'closed','post_content'=>'<h2>Software</h2><p>A real WordPress theme test.</p>'));
    $detail = wp_insert_post(array('post_type'=>'page','post_status'=>'publish','post_title'=>'Project Aurora','post_name'=>'project','post_parent'=>$front,'comment_status'=>'closed','post_content'=>'<h2>Project details</h2><p>Gradient reveals and image hover.</p><p><img src="${siteUrl}/wp-content/uploads/lab.svg" alt="Motion sample" width="320" height="200"></p><p><a href="${siteUrl}/">Back to works</a></p>'));
    $attachment = wp_insert_attachment(array('post_title'=>'Lab image','post_mime_type'=>'image/svg+xml','post_status'=>'inherit'),'/wordpress/wp-content/uploads/lab.svg',$detail);
    update_post_meta($attachment,'_wp_attachment_metadata',array('width'=>320,'height'=>200,'file'=>'lab.svg'));
    set_post_thumbnail($detail,$attachment);
    wp_update_post(array('ID'=>$front,'post_content'=>'<h2>Software</h2><p>A real WordPress theme test.</p>[child_pages parent="'.$front.'" cols="3" thumbs="medium" link_titles="true" link_thumbs="true"]<p><a href="'.get_permalink($detail).'">Open project</a></p>'));
    update_option('show_on_front','page'); update_option('page_on_front',$front); update_option('permalink_structure','');
    update_option('blogname','Transition Lab Theme Check');
    $menu = wp_create_nav_menu('Lab menu');
    wp_update_nav_menu_item($menu,0,array('menu-item-title'=>'Works','menu-item-url'=>'${siteUrl}/','menu-item-status'=>'publish'));
    wp_update_nav_menu_item($menu,0,array('menu-item-title'=>'Project','menu-item-object-id'=>$detail,'menu-item-object'=>'page','menu-item-type'=>'post_type','menu-item-status'=>'publish'));
    update_option('lab_detail_url',home_url('/?page_id='.$detail)); update_option('lab_menu_id',$menu);
  `);
  labCookie = await run(`require '/wordpress/wp-load.php'; $expires=time()+3600; $token=WP_Session_Tokens::get_instance(1)->create($expires); echo AUTH_COOKIE.'='.wp_generate_auth_cookie(1,$expires,'auth',$token).'; '.LOGGED_IN_COOKIE.'='.wp_generate_auth_cookie(1,$expires,'logged_in',$token);`);
}
async function checkThemes() {
  fs.mkdirSync(path.join(cache, 'reports'), { recursive: true });
  const reports = [];
  for (const theme of themes) {
    const versions = await selectTheme(theme);
    const detailUrl = await run(`require '/wordpress/wp-load.php'; echo get_option('lab_detail_url');`);
    const html = {};
    for (const [name, url] of [['front', siteUrl + '/'], ['detail', detailUrl]]) {
      const response = await requestPage(url);
      assert.equal(response.httpStatusCode, 200, `${theme}/${name}: ${response.errors}`);
      assert(!/Fatal error|Parse error/.test(response.text), `${theme}/${name}: PHP error`);
      const doc = new JSDOM(response.text).window.document;
      html[name] = response.text;
      assert(doc.querySelector('script[src*="motion.js"]'), `${theme}/${name}: plugin not loaded`);
      assert(doc.querySelector('script[src*="config-"]'), `${theme}/${name}: static config not published`);
      assert.equal(doc.querySelector('.entry-title, .wp-block-post-title')?.textContent, name === 'front' ? 'Motion Works' : 'Project Aurora', `${theme}/${name}: wrong content`);
      if (theme === 'the-box' && name === 'front') assert(doc.querySelector('.ccchildpage'), 'CC Child Pages did not render');
      fs.writeFileSync(path.join(cache, 'reports', `${theme}-${name}.html`), response.text);
      reports.push({ ...versions, page: name, url, headings: doc.querySelectorAll('h1,h2,h3').length, images: doc.querySelectorAll('img').length });
    }
    const settings = await requestPage(siteUrl + '/wp-admin/options-general.php?page=transition-lab');
    assert.equal(settings.httpStatusCode, 200);
    assert.equal(new JSDOM(settings.text).window.document.querySelectorAll('[data-tl-selector]').length, 6);
    const frontDoc = new JSDOM(html.front).window.document;
    const configResponse = await requestPage(frontDoc.querySelector('script[src*="config-"]').src);
    const config = JSON.parse(configResponse.text.slice('window.transitionLabConfig='.length, -1));
    const f = fixture(true, true, config, { html: html.front, responseHtml: html.detail });
    await new Promise(resolve => f.w.setTimeout(resolve, 30));
    let timer;
    const completed = new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(new Error(`${theme}: Swup navigation did not finish`)), 6000);
      f.instance.hooks.on('visit:end', resolve, { once: true });
    });
    f.instance.navigate('/next/');
    try { await completed; } finally { clearTimeout(timer); }
    assert.equal(f.w.document.querySelector('.entry-title, .wp-block-post-title').textContent, 'Project Aurora');
    assert(f.w.transitionLabDiagnostics.fields.reveal.count > 0);
    assert(f.w.document.querySelector('[data-tl-image]'), `${theme}: image target missing after Swup navigation`);
    const img = f.w.document.querySelector('[data-tl-image] img');
    img.dispatchEvent(new f.w.MouseEvent('pointerover', { bubbles: true }));
    assert(img.closest('[data-tl-image]').classList.contains('tl-hover-zoom'));
    const report = reports.find(row => row.theme === theme && row.page === 'detail');
    report.swup = 'passed'; report.hover = 'passed';
    report.container = f.w.transitionLabDiagnostics.fields.pageContainer.selector;
    report.revealTargets = f.w.transitionLabDiagnostics.fields.reveal.count;
    f.instance.destroy(); f.dom.window.close();
  }
  fs.writeFileSync(path.join(cache, 'reports/wordpress-results.json'), JSON.stringify(reports, null, 2));
  console.log(JSON.stringify(reports, null, 2));
}
async function serve() {
  let queue = Promise.resolve();
  http.createServer((request, response) => {
    queue = queue.then(async () => {
      const url = new URL(request.url, siteUrl);
      if (url.pathname === '/__lab/theme') {
        await selectTheme(url.searchParams.get('name'));
        response.writeHead(302, { Location: '/' }).end(); return;
      }
      const chunks = []; for await (const chunk of request) chunks.push(chunk);
      const result = await handler.request({ url: url.href, method: request.method, headers: { ...request.headers, cookie: labCookie }, body: chunks.length ? Buffer.concat(chunks) : undefined });
      const headers = { ...result.headers }; delete headers['content-length'];
      response.writeHead(result.httpStatusCode, headers).end(result.bytes);
    }).catch(error => { console.error(error); if (!response.headersSent) response.writeHead(500); response.end(String(error)); });
  }).listen(port, '127.0.0.1', () => console.log(`Lab: ${siteUrl}/__lab/theme?name=the-box`));
}
(async () => {
  await boot();
  if (!captureMode) await checkThemes();
  if (captureMode) {
    await require('./capture-fixture.cjs')({ php, run, siteUrl });
    await selectTheme('the-box');
  }
  if (captureMode || process.argv.includes('--serve')) await serve();
  else php.exit();
})().catch(error => { console.error(error); php?.exit(); process.exitCode = 1; });
