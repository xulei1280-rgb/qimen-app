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
  const css = names[currentPage]+'.bundle.css';
  assert(html.includes('href="assets/dist/'+css+'?v=20261210.2"'));
  assert.equal(manifest[css].filter(file=>file==='module-nav.css').length,1);
  assert.equal(manifest[css].at(-1),currentPage==='daily.html'?'daily-premium.css':'module-nav.css');
  if (currentPage==='daily.html') {
    assert.match(html,/src="module-nav\.js\?v=[\d.]+" defer/);
    assert.doesNotMatch(html,/src="assets\/dist\/shared-ui/);
  } else {
    assert.deepEqual(manifest['shared-ui.bundle.js'],['module-nav.js','premium-base.js']);
    assert.match(html,/src="assets\/dist\/shared-ui\.bundle\.js\?v=20261210\.2"/);
    assert.doesNotMatch(html,/src="module-nav\.js/);
  }
  const geometry = fs.readFileSync(require.resolve('../module-nav.css'),'utf8');
  assert.match(geometry,/@media \(max-width:520px\)[\s\S]*grid-template-columns:\s*repeat\(5,minmax\(0,1fr\)\)/);
};

if (require.main === module) {
  for (const page of ['index.html', 'bazi.html', 'liuyao.html', 'ziwei.html', 'daily.html']) {
    const html = fs.readFileSync(require.resolve('../' + page), 'utf8');
    module.exports(html, page);
  }
  console.log('five module navigation contracts ok');
}
