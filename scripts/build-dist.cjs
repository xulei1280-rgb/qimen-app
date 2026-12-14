'use strict';

const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const dist = path.join(root, 'assets/dist');

const manifest = {
  'qimen.bundle.css': ['premium-base.css', 'qimen-premium.css', 'module-nav.css'],
  'bazi.bundle.css': ['premium-base.css', 'bazi-premium.css', 'birth-date-input.css', 'bazi-visuals.css', 'record-alpha-index.css', 'module-nav.css'],
  'liuyao-post.bundle.css': ['liuyao-premium.css', 'record-alpha-index.css', 'module-nav.css'],
  'ziwei.bundle.css': ['premium-base.css', 'record-alpha-index.css', 'ziwei-premium.css', 'birth-date-input.css', 'module-nav.css'],
  'daily.bundle.css': ['premium-base.css', 'module-nav.css', 'birth-date-input.css', 'daily-premium.css'],
  'shared-boot.bundle.js': ['asset-loader.js', 'birth-date-input.js', 'chinese-datetime.js', 'birth-time.js', 'shared-birth-profiles.js', 'deepseek-client.js'],
  'shared-ui.bundle.js': ['module-nav.js', 'premium-base.js'],
  'liuyao-boot.bundle.js': ['asset-loader.js', 'chinese-datetime.js', 'solar-pillars.js', 'deepseek-client.js', 'liuyao-usegod.js', 'liuyao-verdict.js'],
};

function buildManifest() {
  return Object.fromEntries(Object.entries(manifest).map(([output, files]) => {
    const style = output.endsWith('.css');
    const parts = files.map(file => {
      const source = fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n?/g, '\n').trimEnd();
      return style ? source.replace(/(url\(\s*["']?)fonts\//g, '$1../../fonts/') : source;
    });
    return [output, parts.join(style ? '\n' : '\n;\n') + '\n'];
  }));
}

if (require.main === module) {
  fs.mkdirSync(dist, { recursive: true });
  for (const [file, content] of Object.entries(buildManifest())) fs.writeFileSync(path.join(dist, file), content);
}

module.exports = { root, dist, manifest, buildManifest };
