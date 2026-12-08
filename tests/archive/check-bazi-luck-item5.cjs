const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { load, profile, cycle, anchors, json, value } = require('../check-bazi-luck-y5-roots.cjs');
const { withLiveLedger, checkLiveLedger } = require('./check-bazi-luck-item3.cjs');

const baseline = '3174897';
const version = 'luck-outlook-20261128.17';
const root = path.resolve(__dirname, '../..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const atBaseline = (name, revision = baseline) => execFileSync('git', ['show', revision + ':' + name], {
  cwd: root, encoding: 'utf8', maxBuffer: 4 * 1024 * 1024
});
const equal = (a, b, label) => assert(json(a) === json(b), label);
const source = atBaseline('bazi-engine.js', '00b7ad4');
assert(source.includes("LUCK_OUTLOOK_VERSION='" + version + "'"));
for (const file of ['bazi.html', 'bazi-visuals.js', 'bazi-visuals.css']) {
  assert(atBaseline(file, '6a52b9e').replace(/\r\n/g, '\n') === atBaseline(file).replace(/\r\n/g, '\n')
    .replace('bazi-engine.js?v=luck-20261128.16', 'bazi-engine.js?v=luck-20261128.17'), file + ' frozen apart from page cache key');
}
const previous = load(withLiveLedger(atBaseline('bazi-engine.js')));
const current = load(withLiveLedger(source));
const E = current.BaziEngine;

const halfChain = ['#29/1957', '#29/1962', '#29/1967', '#29/1972', '#33/1959', '#33/1964', '#82/1955', '#114/1959', '#114/1964'];
const halfKnown = ['#33/1958', '#52/1961', '#63/1980', '#98/2012'];
const pressure = ['#4/2009', '#4/2014', '#42/2009', '#54/2028', '#63/1976', '#103/2035'];
const stableSeal = ['#32/1959', '#32/1960', '#32/1963'];
const realResolved = [2004, 2005, 2055, 2059, 2062, 2098].map(year => '李云茂/' + year);
const keepPending = ['老王/2023', '老王/2052', '小蔓/2029', '小蔓/2083', '张黎/2024', '色魔/2044',
  '#1/1992', '#14/2023', '#38/2007', '#56/1950', '#78/1968', '#101/1972', '#42/2004', '#42/2005'];
const deferred = ['老王/2004', '老王/2074', '小蔓/2058', '小蔓/2059', '小蔓/2092',
  '老王/2073', '小蔓/2073', '#3/1973', '#31/1995', '#59/1986', '#77/2005', '#77/2006', '#99/2039'];
const pinned = new Map([...halfChain, ...halfKnown, ...pressure, ...stableSeal, ...realResolved, ...keepPending, ...deferred,
  '#52/1972', '#42/2001', '小蔓/2027', '老王/2067', '香肠/2024', '李云茂/2026', '狼王/2016', '狼王/2017']
  .map(key => [key, null]));
const bucket = () => ({ years: 0, scenarios: [0, 0], pending: [0, 0], resolved: [], newPending: [], knownRanges: [],
  flips: [], missing: 0, frozenFollow: 0, frozenWolf: 0, frozenSpecial: 0, oldCurves: 0, narrowedSignChoices: [] });
const stats = { fixed: bucket(), real: bucket(), natal: 0 };
const years = [];
const checkZero = (context, row, key) => {
  const zero = row.fakeFollow ? context.testFollowMerge(row.scenarios, 0) :
    context.testMerge(row.comprehensiveRange, row.wealthRange, row.scenarios, 0);
  equal(zero.combinedRange, row.comprehensiveRange, key + ' w=0');
  assert.equal(row.wealthMerge.weight, 0.25, key + ' default weight');
  for (const s of row.scenarios) {
    if (s.appliedTotal !== null) assert.equal(s.appliedTotal, s.B + 0.25 * s.W, key + ' paired W');
  }
};
const physical = s => JSON.stringify([s.branch || 'A', s.retainedRoots, s.rootStates]);
const wealthScenarios = r => [...new Set(r.scenarios.map(s => JSON.stringify([
  physical(s), s.W, s.evidenceMissing.W,
  s.ledger.filter(e => e.wealth).map(e => [e.ruleId, e.taskId, e.wealthContribution, e.eventKeys, e.wealthExclusion])
])))].sort();
const snapshot = r => ({
  B: r.comprehensiveRange, W: r.wealthRange, effective: r.effectiveRange,
  scenarios: r.scenarios.map(s => ({ physical: s.retainedRoots, branch: s.branch, modes: s.replacementStates,
    B: s.B, W: s.W, total: s.appliedTotal, missing: s.evidenceMissing }))
});
const isHistoricalCurve = (label, year) =>
  label === '小蔓' && year >= 2014 && year <= 2023 || label === '李云茂' && year >= 2015 && year <= 2018;

function compare(label, birth, span, cohort) {
  const person = profile(birth);
  const natal = E.analyzePattern(person);
  const first = E.luckStartInfo(person).startYear, m = cycle.indexOf(person.pillars.month), dir = E.luckDirection(person);
  const statsForCohort = stats[cohort];
  let prior = null;
  for (let i = 0; i < span; i++) {
    const luck = cycle[(m + dir * (i + 1) + 60) % 60];
    const inputs = Array.from({ length: 10 }, (_, j) => {
      const year = first + i * 10 + j, previousLuck = j ? luck : prior;
      return { year, gz: E.getFlowYearGZ(year),
        previous: previousLuck && { year: year - 1, gz: E.getFlowYearGZ(year - 1), luckGz: previousLuck } };
    });
    const old = previous.BaziEngine.evaluateLuckOutlook(person, luck, prior, inputs);
    const live = E.evaluateLuckOutlook(person, luck, prior, inputs);
    for (const field of ['natal', 'previous', 'wealth']) equal(old[field], live[field], label + '/' + i + ' ' + field);
    live.years.forEach((after, index) => {
      const before = old.years[index], key = label + '/' + after.year;
      const c = statsForCohort;
      c.years++;
      c.scenarios[0] += before.scenarios.length;
      c.scenarios[1] += after.scenarios.length;
      for (const field of ['increment', 'previousYear', 'wealthRange', 'wealth', 'fakeFollow']) {
        equal(before[field], after[field], key + ' ' + field);
      }
      equal(wealthScenarios(before), wealthScenarios(after), key + ' physical W scenes');
      equal([...new Set(before.scenarios.map(physical))].sort(), [...new Set(after.scenarios.map(physical))].sort(),
        key + ' retained root scenarios');
      checkZero(previous, before, key + ' before');
      checkZero(current, after, key + ' after');
      checkLiveLedger(after, key);
      const frozenSpecial = natal.specialPatternQualification || label === '#5' && [2039, 2049].includes(after.year);
      if (before.fakeFollow || frozenSpecial || label === '狼王') {
        equal(before, after, key + ' frozen annual output');
        c.frozenFollow += Number(!!before.fakeFollow);
        c.frozenWolf += Number(label === '狼王');
        c.frozenSpecial += Number(!!frozenSpecial);
      }
      const a = before.effectiveRange, b = after.effectiveRange;
      c.pending[0] += Number(a.pending);
      c.pending[1] += Number(b.pending);
      if (a.pending && !b.pending) c.resolved.push(key);
      if (!a.pending && b.pending) c.newPending.push(key);
      if (!a.pending && !b.pending && json(a) !== json(b)) c.knownRanges.push(key);
      if (a.guaranteed * b.guaranteed < 0) c.flips.push(key);
      if (a.reason === 'missing-evidence' && !before.fakeFollow) {
        c.missing++;
        if (!stableSeal.includes(key)) equal(a, b, key + ' true missing B');
      }
      const oldView = snapshot(before), liveView = snapshot(after);
      if (isHistoricalCurve(label, after.year)) {
        equal(oldView, liveView, key + ' signed historical curve');
        c.oldCurves++;
      }
      if (before.scenarios.length > after.scenarios.length && after.scenarios.some(s => Object.keys(s.replacementStates).length)) {
        c.narrowedSignChoices.push(key);
      }
      if (pinned.has(key)) pinned.set(key, { before, after });
      years.push({ key, luck, before: oldView, after: liveView });
    });
    prior = luck;
  }
}

const grid = { yearCycleCount: 4, monthBranchCount: 12, dayCycleCount: 60, hourBranchCount: 4, validateUnique: false };
E.forEachLegalFourPillar((pillars, meta) => {
  if (meta.yearIndex < 2 || meta.dayIndex < 30 || meta.hourIndex !== meta.dayIndex % 4) return;
  equal(previous.BaziEngine.analyzePattern({ pillars }), E.analyzePattern({ pillars }), meta.key + ' frozen natal');
  stats.natal++;
}, grid);
assert.equal(stats.natal, 720);
let seed = 20261126;
const draw = n => Math.floor((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) * n / 2 ** 32);
for (let i = 0; i < 120; i++) {
  compare('#' + (i + 1), [1940 + draw(85), 1 + draw(12), 1 + draw(28), draw(24), draw(60), i % 2 ? '女' : '男'], 2, 'fixed');
}
for (const [label, [birth]] of Object.entries(anchors)) compare(label, birth, 10, 'real');
for (const [label, birth] of [
  ['小宇', [1998, 10, 9, 23, 30, '男']], ['李云茂', [1994, 8, 5, 17, 30, '女']],
  ['秦畅', [1994, 2, 18, 3, 30, '女']], ['色魔', [1993, 11, 24, 4, 30, '男']],
  ['狼王', [1993, 11, 12, 2, 30, '男']]
]) compare(label, birth, 10, 'real');
assert.deepEqual([stats.fixed.years, stats.real.years], [2400, 900]);
assert.deepEqual(stats.fixed.pending, [165, 146]);
assert.deepEqual(stats.real.pending, [69, 63]);
assert.deepEqual(stats.fixed.resolved.slice().sort(), [...halfChain, ...pressure, '#52/1972', ...stableSeal].sort());
assert.deepEqual(stats.real.resolved.slice().sort(), realResolved.slice().sort());
assert.deepEqual([stats.fixed.knownRanges.length, stats.real.knownRanges.length], [16, 13]);
assert.deepEqual([stats.fixed.missing, stats.real.missing], [47, 2]);
assert.deepEqual([stats.fixed.frozenFollow, stats.real.frozenWolf, stats.fixed.frozenSpecial, stats.real.oldCurves], [80, 100, 22, 14]);
for (const c of [stats.fixed, stats.real]) {
  assert.deepEqual(c.newPending, []);
  assert.deepEqual(c.flips, []);
}
assert([...pinned.values()].every(Boolean), 'all signed anchors sampled');
const row = key => pinned.get(key).after;
const ledger = (key, rule, task, side) => row(key).actionLedger.find(e =>
  e.contribution && e.ruleId === rule && e.taskId === task && e.side === side);
for (const key of [...halfChain, ...halfKnown]) {
  assert(row(key).annual.review.replacementMedicine.some(n => n.direction === 'negative'), key + ' missing terminal path');
  assert(!row(key).scenarios.some(s => s.ledger.some(e => e.ruleId === 'Y3-replacement-medicine' && e.side === 'positive' && e.contribution)),
    key + ' incomplete chain cannot pay positive');
}
for (const key of ['#29/1967', '#82/1955']) {
  assert(row(key).annual.review.afterTasks.some(t => t.id === 'food-kill' && t.state === 0 && t.reason), key + ' food diagnosis retained');
}
for (const key of [...keepPending, ...deferred]) {
  const { before, after } = pinned.get(key);
  equal(snapshot(before), snapshot(after), key + ' signed pending/deferred case');
}
for (const [key, score] of Object.entries({ '老王/2067': 4, '香肠/2024': -1, '李云茂/2026': -4,
  '狼王/2016': 3, '狼王/2017': 3, '小蔓/2027': -3, '#52/1972': -1, '#98/2012': 1.5 })) {
  assert.equal(value(row(key).effectiveRange), score, key);
}
for (const key of stableSeal) {
  assert.equal(value(row(key).effectiveRange), 0, key);
  assert(row(key).annual.unresolvedNotes.some(note => note.includes('官杀生印')));
  assert(row(key).annual.unresolvedNotes.some(note => note.includes('官印承接')));
  for (const tasks of [row(key).annual.review.beforeTasks, row(key).annual.review.afterTasks]) {
    assert(tasks.some(t => t.id === 'seal-body' && t.state === 1), key + ' established seal-body terminal');
  }
}
equal(row('#52/1972').scenarios.map(s => [s.retainedRoots, s.B, s.replacementStates]),
  [[[], -1, {}], [['hour:酉藏辛:金'], -1, {}]], '#52/1972 both physical branches');
const singleLoss = ledger('#52/1972', 'Y3-replacement-medicine', '官杀承载不足', 'negative');
assert(singleLoss.contribution === 2 && singleLoss.physicalCauses.includes('loss:hour:丁:火'));
assert(row('#52/1972').annual.review.layerEvidence[1].some(e => e.ruleId === 'Y3-replacement-medicine' &&
  e.after.some(f => f.left?.pillar === 'month' && f.left.stem === '乙' && f.right?.god === '日主' && f.right.stem === '丙')));
equal(row('#42/2001').scenarios.map(s => [s.replacementStates['daymaster-capacity'], s.B]), [[-1, -2], [0, 0]], '#42/2001 no empty enhancement');
equal(row('#42/2001').effectiveRange, pinned.get('#42/2001').before.effectiveRange, '#42/2001 bounded magnitude');
for (const [rule, task, side, amount] of [
  ['Y3-path-touch', '七杀生正印/偏印', 'positive', 1], ['Y3-earth-metal', '土厚埋金·金', 'negative', 2],
  ['Y3-earth-metal', '土厚埋金·土', 'positive', 2], ['LK-05', 'carry-kill', 'negative', 2],
  ['Y3-replacement-medicine', '官杀承载不足', 'negative', 2]
]) assert.equal(ledger('小蔓/2027', rule, task, side)?.contribution, amount, task);
const carryLoss = ledger('小蔓/2027', 'Y3-replacement-medicine', '官杀承载不足', 'negative');
assert(carryLoss.ownedEventKeys.includes('["negative","day:丑藏辛:金","day:辛:金","扶"]'));
assert.equal(ledger('色魔/2044', 'T-year-tkdc', 'T-year-tkdc', 'negative')?.contribution, 2);
assert.equal(row('色魔/2044').effectiveRange.reason, 'missing-evidence');

const folder = path.join(root, 'build', 'luck-item5-20261128');
fs.mkdirSync(folder, { recursive: true });
const anchorsReport = Object.fromEntries([...pinned].map(([key, { before, after }]) => [key, {
  before: snapshot(before), after: snapshot(after),
  replacement: after.annual.review.replacementMedicine,
  notes: after.annual.unresolvedNotes,
  paid: after.actionLedger.filter(e => e.contribution).map(e => [e.ruleId, e.taskId, e.side, e.contribution, e.ownedEventKeys])
}]));
const summary = { baseline, version, seed: 20261126, ...stats, anchors: anchorsReport };
fs.writeFileSync(path.join(folder, 'summary.json'), JSON.stringify(summary, null, 2));
fs.writeFileSync(path.join(folder, 'annual-diff.json'), JSON.stringify({ baseline, version, years }));
console.log('PASS Item 5 scope, 3,300 annual comparisons and signed anchors', JSON.stringify(stats));
