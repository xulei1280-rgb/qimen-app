'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {manifest} = require('../scripts/build-dist.cjs');

module.exports = function checkModuleNav(html, currentPage) {
  const links = [['index.html','奇门'],['bazi.html','八字'],['liuyao.html','六爻'],['ziwei.html','紫微'],['daily.html','日运']];
  const nav = html.match(/<div class="appbar">[\s\S]*?class="app-brand"[\s\S]*?<nav class="[^"]*\bmodule-nav\b[^"]*"[^>]*>([\s\S]*?)<\/nav>/);
  assert(nav, `${currentPage} must render the navigation and brand together`);
  const anchors = [...nav[1].matchAll(/<a\b([^>]*)>([^<]+)<\/a>/g)];
  assert.deepEqual(anchors.map(([,attrs,label])=>[/\bhref="([^"]+)"/.exec(attrs)?.[1],label.trim()]),links);
  assert.deepEqual(anchors.filter(([,attrs])=>attrs.includes('aria-current="page"')).map(([,attrs])=>/\bhref="([^"]+)"/.exec(attrs)[1]),[currentPage]);
  const names = {'index.html':'qimen','bazi.html':'bazi','liuyao.html':'liuyao-post','ziwei.html':'ziwei','daily.html':'daily'};
  const versions = {
    'qimen.bundle.css':'20261215.2','bazi.bundle.css':'20261215.2','liuyao-post.bundle.css':'20261215.2',
    'ziwei.bundle.css':'20261215.2','daily.bundle.css':'20261215.2',
    'shared-boot.bundle.js':'20261215.2','liuyao-boot.bundle.js':'20261215.2','shared-ui.bundle.js':'20261215.1',
  };
  const css = names[currentPage]+'.bundle.css';
  const cssUrl='assets/dist/'+css+'?v='+versions[css];
  assert(html.includes('rel="preload" as="style" href="'+cssUrl+'"'));
  assert(html.includes('rel="stylesheet" href="'+cssUrl+'"'));
  const boot=currentPage==='liuyao.html'?'liuyao-boot.bundle.js':'shared-boot.bundle.js';
  assert(html.includes('src="assets/dist/'+boot+'?v='+versions[boot]+'"'));
  assert.equal(manifest[css].filter(file=>file==='module-nav.css').length,1);
  assert.equal(manifest[css].at(-1),currentPage==='daily.html'?'daily-premium.css':'module-nav.css');
  if (currentPage==='daily.html') {
    assert.match(html,/src="module-nav\.js\?v=[\d.]+" defer/);
    assert.doesNotMatch(html,/src="assets\/dist\/shared-ui/);
  } else {
    assert.deepEqual(manifest['shared-ui.bundle.js'],['module-nav.js','premium-base.js']);
    assert(html.includes('src="assets/dist/shared-ui.bundle.js?v='+versions['shared-ui.bundle.js']+'"'));
    assert.doesNotMatch(html,/src="module-nav\.js/);
  }
  assert.doesNotMatch(html, /class="nav-guide-btn"/, `${currentPage} must keep the top nav bar pure without extra guide pill`);
  assert.match(html, /class="guide-replay-link"[^>]*data-guide-open[^>]*>/, `${currentPage} must expose footer guide replay trigger`);
  assert.doesNotMatch(html, /<input\b[^>]*type="(?:date|time|datetime-local)"/, `${currentPage} must use unified Chinese date/time controls instead of native date/time inputs`);
  const geometry = fs.readFileSync(require.resolve('../module-nav.css'),'utf8');
  assert.match(geometry,/@media \(max-width:520px\)[\s\S]*grid-template-columns:\s*repeat\(5,minmax\(0,1fr\)\)/);
  const navJs = fs.readFileSync(require.resolve('../module-nav.js'),'utf8');
  assert.match(navJs, /siteGuideTour/);
  assert.match(navJs, /不要既起奇门又起六爻/);
};

if (require.main === module) {
  for (const page of ['index.html', 'bazi.html', 'liuyao.html', 'ziwei.html', 'daily.html']) {
    const html = fs.readFileSync(require.resolve('../' + page), 'utf8');
    module.exports(html, page);
  }
  console.log('five module navigation contracts ok');
}
