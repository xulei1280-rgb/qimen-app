const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { load, cycle, profile, json, value, anchors } = require('../check-bazi-luck-y5-roots.cjs');
const { withLiveLedger, checkLiveLedger } = require('./check-bazi-luck-item3.cjs');

const baseline = 'bdfe392';
const signedTrack1 = '3174897';
const root = path.resolve(__dirname, '../..');
const at = (commit, file) => execFileSync('git', ['show', commit + ':' + file], {
  cwd: root, encoding: 'utf8', maxBuffer: 4 * 1024 * 1024
});
// Keep the Track 1 release comparison intact. Item 5 compares the live engine with this release.
const previousSource = at(baseline, 'bazi-engine.js');
const currentSource = at(signedTrack1, 'bazi-engine.js');
const previous = load(withLiveLedger(previousSource));
const current = load(withLiveLedger(currentSource));
const equal = (a, b, label) => assert.equal(json(a), json(b), label);
const version = 'luck-outlook-20261128.16';
assert(currentSource.includes("LUCK_OUTLOOK_VERSION='" + version + "'"));
for (const file of ['bazi.html', 'bazi-visuals.js', 'bazi-visuals.css']) {
  assert(at(signedTrack1, file).replace(/\r\n/g, '\n') === at(baseline, file).replace(/\r\n/g, '\n')
    .replace('bazi-engine.js?v=luck-20261128.15', 'bazi-engine.js?v=luck-20261128.16'), file + ' only engine cache may change');
}

const points = {
  '#1': [1998], '#4': [1996, 1999], '#7': [1977], '#15': [1980, 1981], '#16': [2006], '#19': [1984],
  '#23': [2024], '#52': [1956], 老王: [2009, 2021, 2056, 2067], 小蔓: [2016, 2029, 2056],
  香肠: [2024, 2038], 小宇: [2052, 2055], 李云茂: [2026, 2029, 2031, 2041], 狼王: [2016, 2017]
};
const pinned = {};
const blank = () => ({ years: 0, scenes: 0, ledgerYears: 0, baseYears: 0, effectiveYears: 0, newPending: 0,
  resolved: 0, missingChanges: 0, crossedZero: 0, flips: 0, positivePaidChanges: 0, negativePaidChanges: 0,
  frozenFollow: 0, frozenSpecial: 0, frozenWolf: 0 });
const stats = { fixed: blank(), real: blank(), natal: 0 };
const detail = [];
const decades = [];
function tally(values) {
  return { sum: values.reduce((n, x) => n + (x === 'pending' ? 0 : x), 0),
    positive: values.filter(x => x > 0).length, flat: values.filter(x => x === 0).length,
    negative: values.filter(x => x < 0).length, pending: values.filter(x => x === 'pending').length,
    atLeast5: values.filter(x => x >= 5).length, atLeast7: values.filter(x => x >= 7).length,
    atMostMinus5: values.filter(x => x <= -5).length, atMostMinus7: values.filter(x => x <= -7).length };
}
function paidRows(s) {
  return s.ledger.filter(e => e.contribution).map(e => ({
    rule: e.ruleId, task: e.taskId, side: e.side, amount: e.contribution, keys: e.ownedEventKeys, proof: e.physicalCauses
  }));
}
function owners(rows) {
  return new Map(rows.flatMap(e => e.keys.map(k => [k, [e.rule, e.task, e.side, e.amount]])));
}
function signedDuplicates(rows) {
  const keys = rows.flatMap(row => row.keys);
  return new Set(keys.filter((key, index) => keys.indexOf(key) !== index));
}
function scenarioNumbers(s) {
  return { B: s.B, W: s.W, total: s.appliedTotal, missing: s.evidenceMissing, positive: s.positive, negative: s.negative };
}
function scenarioDiff(a, b, key) {
  equal([a.retainedRoots, a.rootStates, a.replacementStates, a.branch],
    [b.retainedRoots, b.rootStates, b.replacementStates, b.branch], key + ' scenario identity');
  equal([a.W, a.evidenceMissing.W], [b.W, b.evidenceMissing.W], key + ' W');
  const old = paidRows(a), now = paidRows(b);
  const priorDuplicates = signedDuplicates(old);
  assert([...signedDuplicates(now)].every(event => priorDuplicates.has(event)), key + ' new duplicate paid event');
  const A = owners(old), B = owners(now);
  const removed = [...A].filter(([event]) => !B.has(event));
  const added = [...B].filter(([event]) => !A.has(event));
  const transferred = [...A].filter(([event, owner]) => B.has(event) && json(owner) !== json(B.get(event)))
    .map(([event, owner]) => [event, owner, B.get(event)]);
  const paidSignature = (rows, side) => rows.filter(row => row.side === side)
    .map(row => JSON.stringify([row.rule, row.task, row.amount])).sort();
  return {
    changed: json(a.ledger) !== json(b.ledger),
    positivePaid: json(paidSignature(old, 'positive')) !== json(paidSignature(now, 'positive')),
    negativePaid: json(paidSignature(old, 'negative')) !== json(paidSignature(now, 'negative')),
    before: scenarioNumbers(a), after: scenarioNumbers(b), removed, added, transferred
  };
}
function checkZero(row, auditContext, label) {
  const scenarios = row.scenarios;
  const zero = row.fakeFollow ? auditContext.testFollowMerge(scenarios, 0) :
    auditContext.testMerge(row.comprehensiveRange, row.wealthRange, scenarios, 0);
  equal(zero.combinedRange, row.comprehensiveRange, label + ' w=0 restores B');
  for (const s of scenarios) {
    if (s.appliedTotal !== null) assert.equal(s.appliedTotal, s.B + 0.25 * s.W, label + ' paired B+0.25W');
  }
}
const cross = range => range.min < 0 && range.max > 0;
const inventories = { fixed: [[], []], real: [[], []] };
function compare(label, input, span, cohort) {
  const p = profile(input), E = current.BaziEngine;
  const natal = E.analyzePattern(p);
  const start = E.luckStartInfo(p).startYear, dir = E.luckDirection(p), m = cycle.indexOf(p.pillars.month);
  let prior = null;
  const count = stats[cohort];
  for (let i = 0; i < span; i++) {
    const luck = cycle[(m + dir * (i + 1) + 60) % 60];
    const input = Array.from({ length: 10 }, (_, j) => {
      const year = start + i * 10 + j, previousLuck = j ? luck : prior;
      return { year, gz: E.getFlowYearGZ(year), previous: previousLuck && { year: year - 1, gz: E.getFlowYearGZ(year - 1), luckGz: previousLuck } };
    });
    const old = previous.BaziEngine.evaluateLuckOutlook(p, luck, prior, input);
    const now = E.evaluateLuckOutlook(p, luck, prior, input);
    for (const field of ['natal', 'previous', 'wealth']) equal(old[field], now[field], label + ' decade ' + i + ' ' + field);
    const pair = [old.years.map(r => value(r.effectiveRange)), now.years.map(r => value(r.effectiveRange))];
    pair.forEach((values, index) => inventories[cohort][index].push(...values));
    const turns = pair.map(tally);
    if (cohort === 'real' || json(turns[0]) !== json(turns[1])) {
      decades.push({ label, luck, start: input[0].year, before: turns[0], after: turns[1] });
    }
    now.years.forEach((r, j) => {
      const b = old.years[j], key = label + '/' + r.year;
      count.years++;
      for (const field of ['wealthRange', 'increment', 'previousYear', 'fakeFollow']) equal(b[field], r[field], key + ' ' + field);
      if (b.fakeFollow || label === '狼王' || natal.specialPatternQualification || label === '#5' && [2039, 2049].includes(r.year)) {
        equal(b, r, key + ' frozen annual output');
        if (label === '狼王') count.frozenWolf++;
        if (b.fakeFollow) count.frozenFollow++;
        else count.frozenSpecial++;
      }
      checkZero(b, previous, key + ' before');
      checkZero(r, current, key);
      checkLiveLedger(r, key);
      assert.equal(b.scenarios.length, r.scenarios.length, key + ' scenario count');
      const scenes = r.scenarios.map((scene, index) => scenarioDiff(b.scenarios[index], scene, key + ' scenario ' + index));
      count.scenes += scenes.length;
      const ledger = scenes.some(s => s.changed);
      const base = json(b.comprehensiveRange) !== json(r.comprehensiveRange);
      const effective = json(b.effectiveRange) !== json(r.effectiveRange);
      const missing = scenes.some(s => s.before.missing.B !== s.after.missing.B);
      const oldValue = pair[0][j], newValue = pair[1][j];
      count.ledgerYears += Number(ledger);
      count.baseYears += Number(base);
      count.effectiveYears += Number(effective);
      count.newPending += Number(!b.effectiveRange.pending && r.effectiveRange.pending);
      count.resolved += Number(b.effectiveRange.pending && !r.effectiveRange.pending);
      count.missingChanges += Number(missing);
      count.crossedZero += Number(cross(b.effectiveRange) !== cross(r.effectiveRange));
      count.flips += Number(oldValue * newValue < 0);
      count.positivePaidChanges += Number(scenes.some(s => s.positivePaid));
      count.negativePaidChanges += Number(scenes.some(s => s.negativePaid));
      const highlight = points[label]?.includes(r.year);
      if (highlight) pinned[key] = { before: b, after: r, luck };
      detail.push({ label, year: r.year, luck, before: b.effectiveRange, after: r.effectiveRange,
        beforeBase: b.comprehensiveRange, afterBase: r.comprehensiveRange, scenes });
    });
    prior = luck;
  }
}

const grid = { yearCycleCount: 4, monthBranchCount: 12, dayCycleCount: 60, hourBranchCount: 4, validateUnique: false };
current.BaziEngine.forEachLegalFourPillar((pillars, meta) => {
  if (meta.yearIndex < 2 || meta.dayIndex < 30 || meta.hourIndex !== meta.dayIndex % 4) return;
  const before = previous.BaziEngine.analyzePattern({ pillars });
  const after = current.BaziEngine.analyzePattern({ pillars });
  equal(before, after, meta.key + ' natal');
  stats.natal++;
}, grid);
assert.equal(stats.natal, 720);

let seed = 20261126;
const draw = n => Math.floor((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) * n / 2 ** 32);
for (let i = 0; i < 120; i++) {
  compare('#' + (i + 1), [1940 + draw(85), 1 + draw(12), 1 + draw(28), draw(24), draw(60), i % 2 ? '女' : '男'], 2, 'fixed');
}
for (const [label, [input]] of Object.entries(anchors)) compare(label, input, 10, 'real');
compare('小宇', [1998, 10, 9, 23, 30, '男'], 10, 'real');
compare('李云茂', [1994, 8, 5, 17, 30, '女'], 10, 'real');
compare('秦畅', [1994, 2, 18, 3, 30, '女'], 10, 'real');
compare('色魔', [1993, 11, 24, 4, 30, '男'], 10, 'real');
compare('狼王', [1993, 11, 12, 2, 30, '男'], 10, 'real');
assert.equal(stats.fixed.years, 2400);
assert.equal(stats.real.years, 900);
assert.equal(stats.fixed.frozenFollow, 80);
assert.equal(stats.real.frozenFollow, 100);
assert.equal(stats.real.frozenWolf, 100);

const range = label => value(pinned[label].after.effectiveRange);
for (const [label, expected] of Object.entries({ '老王/2067': 4, '小蔓/2029': 'pending', '香肠/2024': -1,
  '#23/2024': -3.5, '#7/1977': -2, '#15/1980': -1, '#15/1981': -3.5, '老王/2056': -4, '香肠/2038': 4 })) {
  assert.equal(range(label), expected, label);
}
const rows = (label, scene = 0) => pinned[label].after.scenarios[scene].ledger;
const owned = (label, event, scene = 0) => rows(label, scene).filter(row => row.contribution &&
  row.ownedEventKeys.includes(JSON.stringify(event)));
assert.deepEqual([...pinned['#16/2006'].after.scenarios].map(s => s.appliedTotal), [0.5, 1.5, 3.5]);
assert.equal(owned('#23/2024', ['negative', 'luck:戌', 'year:酉藏辛:金', 'branch-害'])[0].taskId, '年度已证印生受损');
assert.equal(owned('#52/1956', ['negative', 'month:亥藏甲:木', 'year:己:土', '制']).length, 1);
assert.equal(owned('#52/1956', ['negative', 'month:亥藏甲:木', 'year:丑藏己:土', '制']).length, 0);
assert(!rows('#19/1984').some(e => e.contribution && e.taskId === '木制忌土' && e.side === 'positive'));
assert.equal(owned('李云茂/2029', ['negative', 'month:辛:金', 'year:甲:木', '制']).length, 0);
assert.equal(owned('李云茂/2029', ['negative', 'year:戌藏辛:金', 'year:甲:木', '制']).length, 0);
assert.equal(owned('#1/1998', ['positive', 'month:丁:火', 'luck:未藏己:土', '生']).length, 1);
assert.equal(owned('#1/1998', ['positive', 'luck:未藏己:土', 'luck:未藏己:土', 'actor-availability']).length, 1);
assert.equal(owned('香肠/2038', ['positive', 'luck:未', 'month:子藏癸:水', 'branch-害'])[0].ruleId, 'T-natal-clash');
for (const [label, stem] of [['#4/1999', 'month:辛:金'], ['李云茂/2031', 'month:辛:金'], ['小宇/2052', 'hour:丙:火']]) {
  assert.equal(owned(label, ['negative', stem, stem, 'actor-availability']).length, 0, label + ' isolated stem loss');
}
equal(pinned['李云茂/2026'].before.scenarios.map(scenarioNumbers),
  pinned['李云茂/2026'].after.scenarios.map(scenarioNumbers), '李云茂/2026 anchor');
assert.equal(owned('李云茂/2031', ['negative', 'day:亥藏壬:水', 'day:癸:水', '扶']).length, 1);
assert.equal(owned('李云茂/2031', ['negative', 'month:辛:金', 'day:癸:水', '生']).length, 1);
assert(!rows('李云茂/2031').some(e => e.contribution && e.taskId === '土生喜用金'));
assert.equal(owned('小宇/2052', ['negative', 'day:寅藏甲:木', 'hour:丙:火', '生']).length, 0);
for (const label of ['小蔓/2016', '小蔓/2056']) {
  assert(rows(label).some(e => e.contribution && e.ruleId === 'Y3-earth-metal'), label + ' independent earth-metal role');
  assert(rows(label).some(e => e.contribution && e.ruleId === 'Y3-required-path'), label + ' independent necessary route');
}
assert(stats.fixed.positivePaidChanges + stats.real.positivePaidChanges > 0);
assert(stats.fixed.negativePaidChanges + stats.real.negativePaidChanges > 0);

const folder = path.join(root, 'build', 'luck-track1-20261128');
fs.mkdirSync(folder, { recursive: true });
const summary = { baseline, version, seed: 20261126, ...stats,
  totals: Object.fromEntries(Object.entries(inventories).map(([k, pair]) => [k, pair.map(tally)])),
  points: Object.fromEntries(Object.entries(pinned).map(([k, d]) => [k, {
    before: value(d.before.effectiveRange), after: value(d.after.effectiveRange),
    scenes: [d.before.scenarios.map(scenarioNumbers), d.after.scenarios.map(scenarioNumbers)]
  }])) };
fs.writeFileSync(path.join(folder, 'annual-diff.json'), JSON.stringify({ summary, decades, years: detail }, null, 2));
fs.writeFileSync(path.join(folder, 'summary.json'), JSON.stringify({ ...summary, decades }, null, 2));
console.log('PASS Track 1 ledger and frozen boundaries', JSON.stringify(stats));
