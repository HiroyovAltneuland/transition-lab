const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { PHP } = require('@php-wasm/universal');
const { loadNodeRuntime } = require('@php-wasm/node');
const { JSDOM } = require('jsdom');
let php;
before(async () => {
  const runtimeDir = path.join(__dirname, '../node_modules/@php-wasm/node-8-5/asyncify');
  const versionDir = fs.readdirSync(runtimeDir).find(name => /^8_5_/.test(name));
  const wasmBinary = fs.readFileSync(path.join(runtimeDir, versionDir, 'php_8_5.wasm'));
  php = new PHP(await loadNodeRuntime('8.5', { emscriptenOptions: { wasmBinary, processId: 1 } }));
  php.mkdir('/app'); php.mkdir('/app/includes'); php.mkdir('/app/config'); php.mkdir('/uploads');
  const includes = fs.readdirSync(path.join(__dirname, '../includes')).map(name => 'includes/' + name);
  for (const name of ['transition-lab.php', 'config/schema.json', ...includes]) php.writeFile('/app/' + name, fs.readFileSync(path.join(__dirname, '..', name)));
  php.writeFile('/app/fixture.php', fs.readFileSync(path.join(__dirname, 'settings-fixture.php')));
});
after(() => php?.exit());
async function run(code) {
  const output = await php.runStream({ code: `<?php require '/app/fixture.php'; ${code}` });
  const text = await output.stdoutText, errors = await output.stderrText;
  assert.equal(errors, '', errors);
  return JSON.parse(text);
}
test('PHP validates numeric bounds, HTML injection, no palettes and valid zero durations', async () => {
  const result = await run(`
    $defaults = transition_lab_defaults(); $valid = transition_lab_validate($defaults);
    $bad = $defaults; $bad['zoomPercent'] = 999; $range = is_wp_error(transition_lab_validate($bad));
    $bad = $defaults; $bad['paletteRows'][0]['from'] = '#123456</script>'; $injection = is_wp_error(transition_lab_validate($bad));
    $bad = $defaults; foreach ($bad['paletteRows'] as &$row) { $row['enabled'] = false; } unset($row); $none = is_wp_error(transition_lab_validate($bad));
    $zero = $defaults; foreach (transition_lab_fields() as $key => $field) { if ($field[5] === '秒') $zero[$key] = 0; }
    echo json_encode(array('default' => !is_wp_error($valid), 'range' => $range, 'injection' => $injection, 'none' => $none, 'zero' => !is_wp_error(transition_lab_validate($zero))));
  `);
  assert.deepEqual(result, { default: true, range: true, injection: true, none: true, zero: true });
});
test('PHP publishes static CSS/JS with revision changes and retains previous files', async () => {
  const result = await run(`
    $settings = transition_lab_defaults(); $first = transition_lab_publish($settings);
    $settings['zoomPercent'] = 125; $settings['pageDuration'] = .5;
    $settings['paletteRows'][0]['from'] = '#112233'; $settings['paletteRows'][1]['enabled'] = false;
    $second = transition_lab_publish($settings); $again = transition_lab_publish($settings);
    $assets = transition_lab_compile($settings);
    echo json_encode(array('first'=>$first, 'second'=>$second, 'same'=>$again===$second,
      'oldExists'=>is_file('/uploads/transition-lab/config-'.$first.'.css'),
      'css'=>file_get_contents('/uploads/transition-lab/config-'.$second.'.css'),
      'js'=>file_get_contents('/uploads/transition-lab/config-'.$second.'.js')));
  `);
  assert.notEqual(result.first, result.second); assert(result.same && result.oldExists);
  assert.match(result.css, /--tl-hover-scale:1.25;/); assert.match(result.css, /--tl-page-duration:0.5s;/);
  const config = JSON.parse(result.js.slice('window.transitionLabConfig='.length, -1));
  assert.equal(config.palettes.length, 9); assert.equal(config.palettes[0][0], '#112233');
  assert.equal('zoomPercent' in config, false);
  assert.equal('zoomDuration' in config, false);
  assert.equal('pageDuration' in config, false);
  assert.equal('pageFade' in config, false);
});
test('PHP and built JS/CSS share exactly the same defaults from the schema', async () => {
  const compiled = await run(`echo json_encode(transition_lab_compile(transition_lab_defaults()));`);
  const phpDefaults = JSON.parse(compiled.js.slice('window.transitionLabConfig='.length, -1));
  const builtJs = fs.readFileSync(path.join(__dirname, '../assets/motion.js'), 'utf8');
  const jsDefaults = JSON.parse(builtJs.match(/window\.transitionLabDefaults=(.*);/)[1]);
  delete jsDefaults.autoCandidates;
  assert.deepEqual(jsDefaults, phpDefaults);
  const css = fs.readFileSync(path.join(__dirname, '../assets/motion.css'), 'utf8');
  assert(css.includes(compiled.css));
});
test('WordPress bootstrap no longer depends on a theme and shares the plugin header version', async () => {
  const result = await run(`
    $GLOBALS['test_options']['transition_lab_public'] = true;
    $GLOBALS['test_hooks']['template_redirect'][0]();
    $classes = $GLOBALS['test_hooks']['body_class'][0](array('home'));
    $GLOBALS['test_hooks']['wp_enqueue_scripts'][0]();
    echo json_encode(array('classes'=>$classes, 'assets'=>$GLOBALS['test_assets'], 'version'=>TRANSITION_LAB_VERSION));
  `);
  assert.deepEqual(result.classes, ['home', 'tl-enabled']);
  const code = fs.readFileSync(path.join(__dirname, '../transition-lab.php'), 'utf8');
  assert.equal(result.version, code.match(/Version:\s*([0-9.]+)/)[1]);
  assert(result.assets.scripts.every(args => args[3] === result.version));
  assert.equal(result.assets.styles[0][3], result.version);
});
test('PHP save handler publishes, stores revision and preserves public application setting', async () => {
  const result = await run(`
    $_POST['design'] = transition_lab_defaults(); $_POST['design']['zoomPercent'] = 120;
    $_POST['transition_lab_public'] = '1';
    register_shutdown_function(function(){ echo json_encode($GLOBALS['test_options']); });
    $GLOBALS['test_hooks']['admin_post_transition_lab_publish'][0]();
  `);
  assert.equal(result.transition_lab_design.settings.zoomPercent, 120);
  assert.match(result.transition_lab_design.revision, /^[a-f0-9]{20}$/);
  assert.equal(result.transition_lab_public, true);
});
test('saved 0.6.0 settings and published files still load without republishing', async () => {
  const result = await run(`
    $settings = transition_lab_defaults(); $settings['zoomPercent'] = 123;
    $settings['revealWipe'] = .3; $settings['paletteRows'][0]['from'] = '#123456';
    unset($settings['selectors'], $settings['preset']);
    $GLOBALS['test_options']['transition_lab_design'] = array('settings'=>$settings,'revision'=>'0123456789abcdef0123');
    file_put_contents('/uploads/transition-lab/config-0123456789abcdef0123.css', ':root{--tl-hover-scale:1.23;}');
    file_put_contents('/uploads/transition-lab/config-0123456789abcdef0123.js', 'window.transitionLabConfig={"zoomPercent":123,"revealWipe":0.3};');
    $GLOBALS['test_options']['transition_lab_public'] = true;
    transition_lab_enqueue_config();
    echo json_encode(array('settings'=>transition_lab_saved_settings(),'assets'=>$GLOBALS['test_assets'],'public'=>get_option('transition_lab_public')));
  `);
  assert.equal(result.settings.zoomPercent, 123);
  assert.equal(result.settings.revealWipe, .3);
  assert.equal(result.settings.paletteRows[0].from, '#123456');
  assert.equal(result.settings.preset, 'the-box');
  assert.equal(result.settings.selectors.pageContainer, '#main');
  assert.match(result.assets.scripts[0][1], /0123456789abcdef0123\.js$/);
  assert.equal(result.public, true);
});
test('failed publication leaves saved design and public switch untouched', async () => {
  const result = await run(`
    $GLOBALS['test_options']['transition_lab_design'] = array('revision'=>'previous');
    $GLOBALS['test_options']['transition_lab_public'] = true;
    $GLOBALS['test_upload_error'] = 'Not writable'; $_POST['design'] = transition_lab_defaults();
    register_shutdown_function(function(){ echo json_encode($GLOBALS['test_options']); });
    $GLOBALS['test_hooks']['admin_post_transition_lab_publish'][0]();
  `);
  assert.equal(result.transition_lab_design.revision, 'previous');
  assert.equal(result.transition_lab_public, true);
  assert.equal(result.transition_lab_notice_1.type, 'error');
});
test('save handler rejects unauthorized users and invalid nonce before publishing', async () => {
  const result = await run(`
    $out = array(); $_POST['design'] = transition_lab_defaults();
    $GLOBALS['test_admin'] = false;
    try { $GLOBALS['test_hooks']['admin_post_transition_lab_publish'][0](); } catch (Exception $e) { $out['denied'] = true; }
    $GLOBALS['test_admin'] = true; $GLOBALS['test_nonce'] = false;
    try { $GLOBALS['test_hooks']['admin_post_transition_lab_publish'][0](); } catch (Exception $e) { $out['nonce'] = true; }
    $out['untouched'] = empty($GLOBALS['test_options']); echo json_encode($out);
  `);
  assert.deepEqual(result, { denied: true, nonce: true, untouched: true });
});
test('a failure on the second generated file does not advance the saved revision', async () => {
  const result = await run(`
    $settings = transition_lab_defaults(); $settings['hoverRest'] = 7;
    $assets = transition_lab_compile($settings); $revision = substr(hash('sha256', $assets['css'].$assets['js']), 0, 20);
    wp_mkdir_p('/uploads/transition-lab/config-'.$revision.'.js');
    $GLOBALS['test_options']['transition_lab_design'] = array('revision'=>'previous');
    $GLOBALS['test_options']['transition_lab_public'] = true; $_POST['design'] = $settings;
    register_shutdown_function(function(){ echo json_encode($GLOBALS['test_options']); });
    $GLOBALS['test_hooks']['admin_post_transition_lab_publish'][0]();
  `);
  assert.equal(result.transition_lab_design.revision, 'previous');
  assert.equal(result.transition_lab_public, true);
  assert.equal(result.transition_lab_notice_1.type, 'error');
});
test('published config is enqueued as files, missing files use inline fallback', async () => {
  const result = await run(`
    $settings = transition_lab_defaults(); $revision = transition_lab_publish($settings);
    $GLOBALS['test_options']['transition_lab_design'] = array('settings'=>$settings,'revision'=>$revision);
    transition_lab_enqueue_config(); $static = $GLOBALS['test_assets'];
    unlink('/uploads/transition-lab/config-'.$revision.'.js'); $GLOBALS['test_assets'] = array();
    transition_lab_enqueue_config();
    echo json_encode(array('static'=>$static,'fallback'=>$GLOBALS['test_assets']));
  `);
  assert.match(result.static.scripts[0][1], /config-[a-f0-9]{20}\.js$/);
  assert.equal(result.static.inline_scripts, undefined);
  assert.match(result.fallback.inline_scripts[0][1], /window.transitionLabConfig=/);
});
test('PHP renders the settings form with ten palettes, bounded inputs and nonce', async () => {
  const html = await run(`ob_start(); transition_lab_render_settings(); echo json_encode(ob_get_clean());`);
  const doc = new JSDOM(html).window.document;
  assert.equal(doc.querySelectorAll('input[type=color]').length, 20);
  assert.equal(doc.querySelectorAll('input[type=number]').length, 13);
  assert(doc.querySelector('input[name=_wpnonce]'));
  assert.equal(doc.querySelector('input[name="design[zoomPercent]"]').value, '110');
  assert.equal(doc.querySelector('form').action, 'https://example.test/wp-admin/admin-post.php');
  assert.equal(doc.querySelectorAll('[data-tl-selector]').length, 6);
});
test('selector validation permits CSS syntax but rejects invalid types, control characters and auto misuse', async () => {
  const result = await run(`
    $defaults = transition_lab_defaults(); $out = array();
    foreach (array(array(), str_repeat('x',2049), "main\nbody") as $bad) {
      $input=$defaults; $input['selectors']['contentRoot']=$bad; $out[]=is_wp_error(transition_lab_validate($input));
    }
    $input=$defaults; $input['selectors']['navigation']='auto'; $out[]=is_wp_error(transition_lab_validate($input));
    $input=$defaults; $input['selectors']['reveal']='h2:not(.hidden), [data-kind="text"]'; $out[]=!is_wp_error(transition_lab_validate($input));
    echo json_encode($out);
  `);
  assert.deepEqual(result, [true, true, true, true, true]);
});
test('selector strings are serialized into JS only, never interpolated into CSS', async () => {
  const result = await run(`
    $input=transition_lab_defaults(); $input['selectors']['reveal']='</script><script>alert(1)</script>';
    $validated=transition_lab_validate($input); echo json_encode(transition_lab_compile($validated));
  `);
  assert(!result.js.includes('</script>')); assert(!result.css.includes('script'));
  assert.equal(JSON.parse(result.js.slice('window.transitionLabConfig='.length, -1)).selectors.reveal, '</script><script>alert(1)</script>');
});
test('modified preset selectors are saved as custom rather than an incorrect preset label', async () => {
  const result = await run(`$input=transition_lab_defaults(); $input['selectors']['contentRoot']='#custom'; echo json_encode(transition_lab_validate($input));`);
  assert.equal(result.preset, 'custom'); assert.equal(result.selectors.contentRoot, '#custom');
});
test('admin preset choice fills six fields without saving and malformed CSS prevents submit', async () => {
  const html = await run(`ob_start(); transition_lab_render_settings(); echo json_encode(ob_get_clean());`);
  const dom = new JSDOM(html, { runScripts: 'outside-only' }), w = dom.window;
  w.eval(fs.readFileSync(path.join(__dirname, '../assets/admin.js'), 'utf8'));
  const select = w.document.querySelector('#tl-preset'); select.value = 'generic'; select.dispatchEvent(new w.Event('change'));
  assert.equal(w.document.querySelector('[data-tl-selector="images"]').value, 'img');
  assert.equal(w.document.querySelector('[data-tl-selector="navigation"]').value, '');
  assert.equal(w.document.querySelector('[name="design[zoomPercent]"]').value, '110');
  const input = w.document.querySelector('[data-tl-selector="reveal"]'); input.value = '['; input.dispatchEvent(new w.Event('input'));
  assert.equal(select.value, 'custom'); assert.equal(input.validity.valid, false);
  const event = new w.Event('submit', { cancelable: true }); w.document.querySelector('form').dispatchEvent(event);
  assert(event.defaultPrevented); dom.window.close();
});
test('admin assets load only on this plugin settings page', async () => {
  const result = await run(`$hook=$GLOBALS['test_hooks']['admin_enqueue_scripts'][0]; $hook('index.php'); $empty=empty($GLOBALS['test_assets']); $hook('settings_page_transition-lab'); echo json_encode(array('empty'=>$empty,'assets'=>$GLOBALS['test_assets']));`);
  assert(result.empty); assert.match(result.assets.scripts[0][1], /assets\/admin\.js$/);
});
