'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');

module.exports = function checkModuleNav(html, currentPage) {
  const links = [['index.html','奇门'],['bazi.html','八字'],['liuyao.html','六爻'],['ziwei.html','紫微'],['daily.html','日运']];
  const nav = html.match(/<div class="appbar">[\s\S]*?class="app-brand"[\s\S]*?<nav class="[^"]*\bmodule-nav\b[^"]*"[^>]*>([\s\S]*?)<\/nav>/);
  assert(nav, `${currentPage} must render the navigation and brand together`);
  const anchors = [...nav[1].matchAll(/<a\b([^>]*)>([^<]+)<\/a>/g)];
  assert.deepEqual(anchors.map(([,attrs,label])=>[/\bhref="([^"]+)"/.exec(attrs)?.[1],label.trim()]),links);
  assert.deepEqual(anchors.filter(([,attrs])=>attrs.includes('aria-current="page"')).map(([,attrs])=>/\bhref="([^"]+)"/.exec(attrs)[1]),[currentPage]);
  assert.match(html,/href="module-nav\.css\?v=[\d.]+"/);
  assert.match(html,/src="module-nav\.js\?v=[\d.]+" defer/);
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
