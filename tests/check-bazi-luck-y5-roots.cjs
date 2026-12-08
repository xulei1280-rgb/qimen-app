const repoRoot = require('node:path').resolve(__dirname, '..');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const { preItem3AuditSource } = require('./check-bazi-luck-calibration1.cjs');

const baseline = '6d13490';
const read = file => fs.readFileSync(path.join(repoRoot, file), 'utf8');
const source = read('bazi-engine.js');
const oldSource = execFileSync('git', ['show', baseline + ':bazi-engine.js'], {
  cwd: repoRoot, encoding: 'utf8', maxBuffer: 4 * 1024 * 1024
});
function load(code) {
  const context = vm.createContext({ BirthTime: require('../birth-time.js') });
  for (const file of ['qimen.js', 'china-locations.js', 'bazi-shensha.js']) vm.runInContext(read(file), context);
  vm.runInContext(code, context);
  return context;
}
const prior = load(oldSource).BaziEngine;
const current = load(preItem3AuditSource(source).replace('root.BaziEngine=api;',
  'root.y5Probe=annualY5StemRoot;root.actorKey=annualActorKey;root.BaziEngine=api;'));
const engine = current.BaziEngine;
const json = value => JSON.stringify(value)?.replace(/luck-outlook-\d{8}\.\d+/g, 'luck-outlook');

function checkQualification() {
  const stem = { stem: '壬', pillar: 'hour', position: 3 };
  const root = { stem: '癸', pillar: 'day', position: 2, branch: '辰', hiddenIndex: 2, rootPower: 0.3 };
  const context = { strengthScore: { seasonal: { available: true, commander: '戊' } } };
  const verified = new Set();
  const probe = (roots, actor = stem) => current.y5Probe(context, actor, roots, verified);
  assert.equal(probe([root]).state, '虚透', 'residual qi alone');
  verified.add(current.actorKey(root));
  assert.equal(probe([root]).state, '实透', 'the exact weak root is already delivering an effective remedy');
  const unrelated = { ...root, pillar: 'hour', position: 3 };
  assert.equal(probe([unrelated]).state, '虚透', 'a same-element root cannot borrow the remedy of a different root');
  verified.clear();
  assert.equal(probe([root, unrelated]).state, '证据不足', 'multiple residual roots do not imply a new strength threshold');
  assert.equal(probe([{ ...root, pillar: 'year', position: 0, hiddenIndex: 0 }]).state, '虚透', 'remote natal root');
  assert.equal(probe([{ ...root, hiddenIndex: 0 }]).state, '实透', 'reachable root of the same qi, other polarity');
  assert.equal(probe([{ ...root, hiddenIndex: 0, boundByCombine: true, rootPower: 0.5 }]).state, '证据不足', 'bound root retains uncertainty');
  assert.equal(probe([{ ...root, hiddenIndex: 0, transformedAway: true }]).state, '虚透', 'transformed root');
  const monthRoot = { ...root, pillar: 'month', position: 1 };
  context.strengthScore.seasonal = { available: false };
  assert.equal(probe([monthRoot]).state, '证据不足', 'unknown part of the solar month');
  context.strengthScore.seasonal = { available: true, commander: '癸' };
  assert.equal(probe([monthRoot]).state, '实透', 'known seasonal command');
  for (const [position, pillar] of [[4, 'luck'], [5, 'flowYear']]) {
    const own = { ...root, pillar, position, temporal: true, hiddenIndex: 0, rootPower: 0.38 };
    const result = probe([own], { ...stem, pillar, position, temporal: true });
    assert.equal(result.state, '实透', 'available main qi is not compared against a global numeric cutoff');
    assert.match(result.roots[0], new RegExp('^' + pillar + ':'));
  }
}

const cycle = Array.from({ length: 60 }, (_, i) =>
  '甲乙丙丁戊己庚辛壬癸'[i % 10] + '子丑寅卯辰巳午未申酉戌亥'[i % 12]);
function profile([year, month, day, hour, minute, gender, solar = false]) {
  return engine.createBaziProfile({
    input: { year, month, day, hour, minute }, gender, useTrueSolar: solar, useDaylightSaving: false,
    location: solar ? { name: '师宗', lng: 103.9936, lat: 24.8222 } : { name: '北京', lng: 116.4074, lat: 39.9042 }
  });
}
const value = range => range.pending ? 'pending' : range.guaranteed;
const stats = { years: 0, changedB: 0, changedDirection: 0, pendingBefore: 0, pendingAfter: 0, pendingChanged: 0, flips: 0 };
const anchors = {
  老王: [[1994, 7, 29, 10, 0, '女'], { 2067: 4 }],
  小蔓: [[1998, 6, 23, 9, 30, '女', true], { 2029: 'pending' }],
  张黎: [[1994, 12, 22, 11, 30, '女'], {}],
  香肠: [[1993, 12, 13, 8, 5, '男', true], { 2024: -1 }]
};
function compare(label, input, decades, points) {
  const p = profile(input), month = cycle.indexOf(p.pillars.month);
  const start = engine.luckStartInfo(p).startYear, direction = engine.luckDirection(p);
  const changed = [];
  let priorLuck = null;
  for (let i = 0; i < decades; i++) {
    const luck = cycle[(month + direction * (i + 1) + 60) % 60];
    const years = Array.from({ length: 10 }, (_, j) => {
      const year = start + i * 10 + j, previousLuck = j ? luck : priorLuck;
      return { year, gz: engine.getFlowYearGZ(year), previous: previousLuck && { year: year - 1, gz: engine.getFlowYearGZ(year - 1), luckGz: previousLuck } };
    });
    const old = prior.evaluateLuckOutlook(p, luck, priorLuck, years);
    const next = engine.evaluateLuckOutlook(p, luck, priorLuck, years);
    for (const field of ['natal', 'previous', 'wealth']) assert.equal(json(old[field]), json(next[field]), label + ' ' + field);
    next.years.forEach((row, j) => {
      const before = old.years[j], key = label + '/' + row.year;
      for (const field of ['increment', 'previousYear', 'wealthRange', 'fakeFollow']) {
        assert.equal(json(before[field]), json(row[field]), key + ' ' + field);
      }
      if (points && Object.hasOwn(points, row.year)) assert.equal(value(row.effectiveRange), points[row.year], key);
      if (!points) {
        stats.years++;
        stats.pendingBefore += Number(before.effectiveRange.pending);
        stats.pendingAfter += Number(row.effectiveRange.pending);
        stats.pendingChanged += Number(before.effectiveRange.pending !== row.effectiveRange.pending);
        stats.changedDirection += Number(before.effectiveRange.direction !== row.effectiveRange.direction);
        const oldValue = value(before.effectiveRange), newValue = value(row.effectiveRange);
        stats.flips += Number(typeof oldValue === 'number' && typeof newValue === 'number' && oldValue * newValue < 0);
      }
      if (json(row.comprehensiveRange) !== json(before.comprehensiveRange)) {
        assert.notEqual(json(row.annual.review.layerEvidence.slice(3, 5)),
          json(before.annual.review.layerEvidence.slice(3, 5)), key + ' changed without Y5 layer evidence');
        changed.push([row.year, value(before.comprehensiveRange), value(row.comprehensiveRange)]);
        if (!points) {
          stats.changedB++;
          console.log(key, value(before.comprehensiveRange), '→', value(row.comprehensiveRange));
        }
      }
    });
    priorLuck = luck;
  }
  if (points) console.log(label, 'changed B:', JSON.stringify(changed));
}

if (require.main === module) {
  checkQualification();
  for (const [label, [input, points]] of Object.entries(anchors)) compare(label, input, 10, points);
  let seed = 20261126;
  const rand = n => Math.floor((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) * n / 2 ** 32);
  for (let i = 1; i <= 120; i++) {
    compare('#' + i, [1940 + rand(85), 1 + rand(12), 1 + rand(28), rand(24), rand(60), i % 2 ? '男' : '女'], 2);
  }
  assert.equal(stats.years, 2400);
  assert(stats.changedB > 0, 'the new qualification must affect the annual ledger in the reference cohort');
  assert.equal(stats.pendingChanged, 0, 'qualification diagnostics must not reclassify the cohort’s pending years');
  console.log('PASS annual Y5 qualification, exact reference anchors and comparison isolation', JSON.stringify(stats));
}
module.exports = { load, profile, cycle, json, value, anchors };
