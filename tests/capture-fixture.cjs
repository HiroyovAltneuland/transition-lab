// Original demo artwork and content, only in the disposable recording WordPress.
// This file and its styling are not part of the distributed plugin.
module.exports = async ({ php, run, siteUrl }) => {
  const works = [
    ['Aurora', 'New perspectives.', '#173b46', '#f3c979'],
    ['Forma', 'Play with form.', '#ece2d1', '#df664e'],
    ['Current', 'Make some waves.', '#263b68', '#94d3bd'],
    ['Orbit', 'A different angle.', '#d5d2e7', '#624d91'],
    ['Field', 'Room to explore.', '#1e493c', '#bad391'],
    ['Tempo', 'Find your rhythm.', '#f5d1c4', '#843d56']
  ];
  for (const [i, [name, text, bg, fg]] of works.entries()) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="600" viewBox="0 0 960 600"><rect width="960" height="600" fill="${bg}"/><g fill="none" stroke="${fg}" stroke-width="68" transform="translate(690 285) rotate(${i * 24})"><ellipse rx="156" ry="205"/><ellipse rx="205" ry="85" transform="rotate(45)"/></g><text x="55" y="90" fill="${fg}" font-family="Arial,sans-serif" font-size="22" letter-spacing="6">MOTION STUDY / 0${i + 1}</text><text x="55" y="465" fill="${fg}" font-family="Arial,sans-serif" font-weight="700" font-size="86">${name.toUpperCase()}</text><text x="60" y="535" fill="${fg}" font-family="Arial,sans-serif" font-size="30">${text}</text></svg>`;
    php.writeFile(`/wordpress/wp-content/uploads/demo-${i}.svg`, svg);
  }
  const artwork = i => `<img src="${siteUrl}/wp-content/uploads/demo-${i}.svg" width="960" height="600" alt="${works[i][0]} abstract artwork">`;
  const detail = '<h2>New perspectives.</h2><p>A study in shape, color and movement. Built for the web.</p>' +
    `<p>${artwork(0)}</p><h2>Small details. A fluid experience.</h2><p>Move across the image to explore the gradient sweep and gentle zoom.</p>` +
    `<p>${artwork(2)}</p><p><a href="${siteUrl}/">Back to works →</a></p>`;
  const cards = works.map(([name, text], i) => `<article class="demo-card"><a href="${siteUrl}/?page_id=5" data-tl-media>${artwork(i)}</a><h3 data-tl-reveal><a href="${siteUrl}/?page_id=5">${name}</a></h3><p data-tl-reveal>${text}</p></article>`).join('');
  const front = `<h2>Motion, made simple.</h2><p>Gradient reveals. Color sweeps. Seamless page transitions.</p><div class="demo-grid">${cards}</div><h2>Keep exploring.</h2><p>Every new view starts with a little movement.</p><p><a href="${siteUrl}/?page_id=5">Explore Aurora →</a></p>`;
  // Remove only test-environment furniture; leave Transition Lab's animation CSS intact.
  const css = `#secondary,#social-navigation,#colophon,#tl-diagnostics{display:none!important}body{background:#f1f1ec!important}#page{max-width:1100px!important}#primary,#content{width:100%!important;float:none!important;margin:0!important}#main{padding-top:24px}.site-header{padding:28px 0!important}.site-title{font-size:26px!important}.main-navigation{background:#25483e!important}.entry-content{font-size:17px;line-height:1.65}.entry-content>h2{font-size:36px;margin:10px 0 16px}.entry-content>p{margin:0 0 28px}.demo-grid{display:grid;grid-template-columns:1fr 1fr;gap:38px 30px;margin:36px 0 56px}.demo-card{min-width:0}.demo-card>a{display:block}.demo-card img{display:block;width:100%;height:auto;margin:0!important}.demo-card h3{font-size:24px;margin:14px 0 2px}.demo-card p{margin:0;color:#666}.demo-card a{color:#25483e}.entry-content>p>img{width:100%;height:auto}.entry-footer{display:none}#masthead{margin-bottom:0}`;
  php.writeFile('/wordpress/wp-content/mu-plugins/capture-style.php', `<?php
add_filter('show_admin_bar','__return_false');
add_action('wp_head',function(){ echo '<style>${css}</style>'; });
`);
  const encode = text => Buffer.from(text).toString('base64');
  await run(`require '/wordpress/wp-load.php';
    wp_update_post(array('ID'=>get_option('page_on_front'),'post_title'=>'Selected Works','post_content'=>base64_decode('${encode(front)}')));
    wp_update_post(array('ID'=>5,'post_title'=>'Aurora','post_content'=>base64_decode('${encode(detail)}')));
    update_option('blogname','Transition Lab'); update_option('blogdescription','A little movement goes a long way.');
  `);
};
