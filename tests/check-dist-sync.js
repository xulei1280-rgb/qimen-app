'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {execFileSync} = require('node:child_process');
const {root,dist,manifest,buildManifest} = require('../scripts/build-dist.cjs');
const sha256 = data => crypto.createHash('sha256').update(data).digest('hex');
const builds = buildManifest();
const engines = ['bazi-engine.js','qimen.js','ziwei-engine.js','liuyao-engine.js','daily-engine.js'];
assert.equal(Object.keys(builds).length,8);
assert.deepEqual(fs.readdirSync(dist).sort(),Object.keys(builds).sort());
for (const [file,generated] of Object.entries(builds)) {
  assert.deepEqual(fs.readFileSync(path.join(dist,file)),Buffer.from(generated),file+' is out of sync');
  for (const match of generated.matchAll(/url\(["']?(\.\.\/\.\.\/fonts\/[^"')]+)/g)) assert(fs.existsSync(path.resolve(dist,match[1])),match[1]);
  assert(!/url\(["']?fonts\//.test(generated), file+' has an unrevised font path');
}
for (const file of engines) {
  const bytes=fs.readFileSync(path.join(root,file));
  // The existing daily-engine checkout uses CRLF, while its Git blob uses LF.
  const gitBytes=file==='daily-engine.js'?Buffer.from(bytes.toString('utf8').replace(/\r\n/g,'\n')):bytes;
  assert.equal(sha256(gitBytes),sha256(execFileSync('git',['show','HEAD:'+file],{cwd:root,maxBuffer:2**22})),file);
  for (const [bundle,sources] of Object.entries(manifest)) {
    assert(!sources.includes(file),file+' in '+bundle);
    assert(!builds[bundle].includes(bytes.toString('utf8').replace(/\r\n/g,'\n').trimEnd()),file+' copied into '+bundle);
  }
}
const pages={index:'qimen',bazi:'bazi',liuyao:'liuyao-post',ziwei:'ziwei',daily:'daily'};
const versions={
  'qimen.bundle.css':'20261210.2','bazi.bundle.css':'20261210.2','liuyao-post.bundle.css':'20261210.2',
  'ziwei.bundle.css':'20261211.1','daily.bundle.css':'20261211.1',
  'shared-boot.bundle.js':'20261210.2','liuyao-boot.bundle.js':'20261210.2','shared-ui.bundle.js':'20261210.2',
};
assert.deepEqual(Object.keys(versions).sort(),Object.keys(manifest).sort());
const href=name=>'assets/dist/'+name+'?v='+versions[name];
for (const [page,style] of Object.entries(pages)) {
  const html=fs.readFileSync(path.join(root,page+'.html'),'utf8');
  const links=[...html.matchAll(/<link rel="(preload|stylesheet)"[^>]*href="([^"]+)"/g)];
  const scripts=[...html.matchAll(/<script src="([^"]+)"([^>]*)>/g)];
  const css=style+'.bundle.css',boot=page==='liuyao'?'liuyao-boot.bundle.js':'shared-boot.bundle.js';
  assert.deepEqual(links.filter(item=>item[1]==='preload').map(item=>item[2]),[href(css)],page);
  assert.deepEqual(links.filter(item=>item[1]==='stylesheet').map(item=>item[2]),
    page==='liuyao'?['premium-base.css?v=20261209.1',href(css)]:[href(css)],page);
  assert.equal(scripts.filter(item=>item[1]===href(boot)).length,1,page);
  const ui=scripts.filter(item=>item[1]===href('shared-ui.bundle.js'));
  assert.equal(ui.length,page==='daily'?0:1,page);
  if (ui.length) assert.equal(/\bdefer\b/.test(ui[0][2]),page!=='ziwei',page);
  const sources=[...manifest[css],...manifest[boot],...(ui.length?manifest['shared-ui.bundle.js']:[])];
  for (const item of [...links,...scripts]) {
    const name=item[0].startsWith('<link')?item[2]:item[1];
    assert(!(sources.includes(name.split('?')[0])&&!(page==='liuyao'&&name.startsWith('premium-base.css?'))),page+' duplicates '+name);
  }
  const offset=value=>scripts.findIndex(item=>item[1].startsWith(value));
  if (page==='index') assert(offset('qimen.js')>=0&&offset('qimen.js')<offset('solar-pillars.js'));
  if (page==='liuyao') assert(offset('qimen.js')>=0&&offset('qimen.js')<offset(href(boot))&&offset(href(boot))<offset('liuyao-engine.js'));
  if (page==='ziwei') assert(offset(href(boot))<offset('vendor/iztro/')&&offset('vendor/iztro/')<offset('ziwei-engine.js')&&offset(href('shared-ui.bundle.js'))<offset('ziwei-premium.js'));
  if (page==='daily') assert(offset(href(boot))<offset('bazi-engine.js')&&offset('bazi-engine.js')<offset('daily-engine.js'));
}

console.log('PASS eight deterministic bundles, five page contracts, fonts and frozen core SHA-256');
