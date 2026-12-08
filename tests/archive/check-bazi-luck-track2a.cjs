const repoRoot = require('node:path').resolve(__dirname, '../..');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { load, profile, cycle, anchors, json } = require('../check-bazi-luck-y5-roots.cjs');
const { withLiveLedger, checkLiveLedger } = require('./check-bazi-luck-item3.cjs');

function forEachTrack2Sample(visit) {
  let seed = 20261126;
  const draw = n => Math.floor((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) * n / 2 ** 32);
  for (let i = 0; i < 120; i++) {
    visit('#' + (i + 1), [1940 + draw(85), 1 + draw(12), 1 + draw(28), draw(24), draw(60), i % 2 ? '女' : '男'], 2, 'fixed');
  }
  for (const [label, [input]] of Object.entries(anchors)) visit(label, input, 10, 'real');
  for (const [label, input] of [
    ['小宇', [1998, 10, 9, 23, 30, '男']], ['李云茂', [1994, 8, 5, 17, 30, '女']],
    ['秦畅', [1994, 2, 18, 3, 30, '女']], ['色魔', [1993, 11, 24, 4, 30, '男']], ['狼王', [1993, 11, 12, 2, 30, '男']]
  ]) visit(label, input, 10, 'real');
}

const equal = (a, b, label) => assert.equal(json(a), json(b), label);

const physicalKey = s => json([s.branch || 'A', s.retainedRoots, s.rootStates]);
const sceneKey = s => json([physicalKey(s), s.replacementStates]);
const distinct = items => [...new Set(items)].sort();
const entry = e => [e.ruleId, e.taskId, e.side, e.contribution, e.exclusion, e.ownedEventKeys];
const ledger = (y, paid) => y.scenarios.map(s => [sceneKey(s), s.ledger.filter(e => !paid || e.contribution > 0).map(entry)]);

const wealthScenes = y => distinct(y.scenarios.map(s => json([physicalKey(s), s.W, s.evidenceMissing.W,
  s.ledger.filter(e => e.wealth).map(e => [e.ruleId, e.taskId, e.wealthContribution, e.eventKeys, e.wealthExclusion])])));

function checkWealthFormula(context, y, key) {
  const merge = (weight) => y.fakeFollow
    ? context.testFollowMerge(y.scenarios, weight)
    : context.testMerge(y.comprehensiveRange, y.wealthRange, y.scenarios, weight);
  equal(merge(0).combinedRange, y.comprehensiveRange, key + ' w=0');
  equal(merge(0.25).combinedRange, y.effectiveRange, key + ' w=0.25');
  assert.equal(y.wealthMerge.weight, 0.25, key + ' default weight');
  const weighted = !y.wealthMerge.wealthSkipped && y.comprehensiveRange.reason !== 'missing-evidence';
  for (const s of y.scenarios) {
    if (weighted && s.appliedTotal !== null) assert.equal(s.appliedTotal, s.B + 0.25 * s.W, key + ' paired B/W');
  }
}

if (require.main !== module) {
  module.exports = { forEachTrack2Sample, equal, sceneKey, entry, ledger, wealthScenes, checkWealthFormula };
  return;
}

const baseline = '00b7ad4', oldVersion = 'luck-outlook-20261128.17', version = 'luck-outlook-20261128.19';
const read = name => fs.readFileSync(path.join(repoRoot, name), 'utf8').replace(/\r\n/g, '\n');
const atBaseline = name => execFileSync('git', ['show', baseline + ':' + name], {
  cwd: repoRoot, encoding: 'utf8', maxBuffer: 4 * 1024 * 1024
}).replace(/\r\n/g, '\n');
const oldSource = atBaseline('bazi-engine.js'), source = read('bazi-engine.js');
const start = (code, name) => {
  const offset = code.indexOf('  function ' + name + '(');
  assert(offset >= 0, name + ' audit boundary');
  return offset;
};
assert.equal(source.slice(0, start(source, 'settleTemporalOutlook')), oldSource.slice(0, start(oldSource, 'settleTemporalOutlook'))
  .replace(oldVersion, version), 'shared upstream is frozen');
assert.equal(source.slice(start(source, 'outlookTaskKey')), oldSource.slice(start(oldSource, 'outlookTaskKey')),
  'the rest of the engine, including the annual ledger, is frozen');
assert.equal(read('bazi.html'), atBaseline('bazi.html').replace('luck-20261128.17', 'luck-20261128.19'),
  'page changes only the engine cache key');
for (const name of ['bazi-visuals.js', 'bazi-visuals.css', 'birth-time.js', 'qimen.js', 'deepseek-client.js']) {
  assert.equal(read(name), atBaseline(name), name + ' frozen');
}

const old = load(withLiveLedger(oldSource)), live = load(withLiveLedger(source)), E = live.BaziEngine;
const expectedScores = {
  '#87/1975': [-2, 1], '#87/1981': [-2, 3], '#87/1982': [-4, 1], '#87/1983': [-3, 3],
  '#87/1984': [-2, 4], '#22/1998': [3, 2], '#22/2003': [4, 3], '#4/1996': [-4, -6],
  '李云茂/2032': [-1, -2], '李云茂/2035': [-2, -5], '李云茂/2083': [-4, -6]
};
const stableScores = {
  '#31/1990': 0.5, '#31/1997': 1.5, '李云茂/2039': -2, '李云茂/2041': 0,
  '李云茂/2042': -3.5, '李云茂/2043': 1, '李云茂/2071': 0, '李云茂/2072': -2,
  '李云茂/2084': -2, '李云茂/2095': -3, '老王/2067': 4, '小蔓/2027': -3,
  '小蔓/2029': null, '香肠/2024': -1, '李云茂/2026': -4, '李云茂/2031': -1,
  '狼王/2016': 3, '狼王/2017': 3
};
const saved = new Map();
const coreKeeps = new Set([
  ...[2020, 2027, 2032, 2054, 2057, 2058, 2059, 2060, 2062, 2075, 2080, 2087, 2092].map(y => '小蔓/' + y),
  '#17/1966', '#17/1973', '#46/1963', '#46/1964', '#87/1976', '#87/1987', '#87/1988', '李云茂/2023', '李云茂/2034', '李云茂/2037'
]);
const carryPaid = y => y.scenarios.map(s => [sceneKey(s), s.ledger.filter(e =>
  e.ruleId === 'LK-05' && e.taskId.startsWith('carry-') && e.contribution > 0).map(entry)]);
const historical = (label, year) => (label === '小蔓' && year >= 2014 && year <= 2023) ||
  (label === '李云茂' && year >= 2015 && year <= 2018);
const count = () => ({ years: 0, ordinary: 0, scenarios: [0, 0], ranges: [], paid: [], full: [],
  newPending: [], resolved: [], flips: [], historical: 0, fake: 0, wolf: 0, special: 0 });
const stats = { fixed: count(), real: count() };

function compare(label, input, span, cohort) {
  const chart = profile(input), c = stats[cohort], natal = E.analyzePattern(chart);
  const first = E.luckStartInfo(chart).startYear, month = cycle.indexOf(chart.pillars.month), dir = E.luckDirection(chart);
  let prior = null;
  for (let i = 0; i < span; i++) {
    const luck = cycle[(month + dir * (i + 1) + 60) % 60], start = first + i * 10;
    const years = Array.from({ length: 10 }, (_, j) => {
      const year = start + j, luckGz = j ? luck : prior;
      return { year, gz: E.getFlowYearGZ(year), previous: luckGz && { year: year - 1, gz: E.getFlowYearGZ(year - 1), luckGz } };
    });
    const baselineRows = old.BaziEngine.evaluateLuckOutlook(chart, luck, prior, years);
    const liveRows = E.evaluateLuckOutlook(chart, luck, prior, years);
    for (const name of ['natal', 'previous', 'wealth']) equal(baselineRows[name], liveRows[name], label + '/' + luck + ' ' + name);
    liveRows.years.forEach((after, j) => {
      const before = baselineRows.years[j], key = label + '/' + after.year;
      const a = before.effectiveRange, b = after.effectiveRange;
      c.years++;
      c.ordinary += Number(before.scenarios.some(s => s.review.annualOwnership));
      c.scenarios[0] += before.scenarios.length;
      c.scenarios[1] += after.scenarios.length;
      for (const name of ['increment', 'previousYear', 'wealth', 'wealthRange', 'fakeFollow']) {
        equal(before[name], after[name], key + ' ' + name);
      }
      equal(wealthScenes(before), wealthScenes(after), key + ' physical W ledgers');
      equal(before.scenarios.map(sceneKey), after.scenarios.map(sceneKey), key + ' physical and replacement scenes');
      for (const [index, scene] of after.scenarios.entries()) {
        for (const field of ['beforeTasks', 'afterTasks']) {
          equal(before.scenarios[index].review[field], scene.review[field], key + ' ' + field);
        }
      }
      checkWealthFormula(old, before, key + ' baseline');
      checkWealthFormula(live, after, key + ' live');
      checkLiveLedger(after, key);
      const special = !!natal.specialPatternQualification || label === '#5' && [2039, 2049].includes(after.year);
      if (before.fakeFollow || label === '狼王' || special) {
        equal(before, after, key + ' frozen annual output');
        c.fake += Number(!!before.fakeFollow && label !== '狼王');
        c.wolf += Number(label === '狼王');
        c.special += Number(special);
      }
      const paidChanged = json(ledger(before, true)) !== json(ledger(after, true));
      const fullChanged = json(ledger(before, false)) !== json(ledger(after, false));
      if (json(a) !== json(b)) c.ranges.push(key);
      if (paidChanged) c.paid.push(key);
      if (fullChanged) c.full.push(key);
      if (!a.pending && b.pending) c.newPending.push(key);
      if (a.pending && !b.pending) c.resolved.push(key);
      if (a.guaranteed * b.guaranteed < 0) c.flips.push(key);
      if (!before.scenarios.some(s => s.review.annualOwnership)) {
        equal(before, after, key + ' outside annual ownership');
      }
      if (historical(label, after.year)) {
        equal([a, before.comprehensiveRange], [b, after.comprehensiveRange], key + ' signed historical curve');
        c.historical++;
      }
      if (Object.hasOwn(expectedScores, key) || Object.hasOwn(stableScores, key) || coreKeeps.has(key) || label === '#43') {
        saved.set(key, { before, after });
      }
    });
    prior = luck;
  }
}

function checkSyntheticBoundaries() {
  // Feed synthetic task snapshots through the actual comparison and annual missing-evidence gates.
  const seam = (code, anchor, replaced) => {
    assert.equal(code.split(anchor).length, 2, anchor);
    return code.replace(anchor, replaced);
  };
  let fixtures = source;
  for (const [name, injection] of [
    ['outlookGod', "if(context.fixtureGroups)return context.fixtureGroups[names.join('/')];"],
    ['outlookCore', 'if(context.fixtureCore)return context.fixtureCore;'],
    ['settleTemporalOutlook', 'if(before.fixtureCore)return legacy;']
  ]) {
    const line = fixtures.slice(start(fixtures, name)).split('\n')[0];
    fixtures = seam(fixtures, line, line + '\n    ' + injection);
  }
  fixtures = seam(fixtures, 'root.BaziEngine=api;', 'root.track2Compare=compareOutlookContexts;root.BaziEngine=api;');
  fixtures = seam(fixtures, 'var knownRecurrenceRisks=first.recurrence?.knownRisks||[];', `
    if(root.fixtureAnnual)annual=Object.assign({},annual,{direction:root.fixtureAnnual.direction});
    var knownRecurrenceRisks=root.fixtureAnnual?root.fixtureAnnual.risks:first.recurrence?.knownRisks||[];`);
  const engine = load(fixtures);
  const task = (id, state, options = {}) => ({
    id, label: id, state, ruleId: id === 'carry-kill' ? 'LK-05' : 'LK-02',
    examined: true, assessed: state !== null, signature: id + '/' + state,
    reason: '合成证据', conditions: [], counterEvidence: [], life: '发生变化。',
    possibleStates: state === null ? [0, 1] : [state], ...options
  });
  const context = (tag, state, uncertain, clean, extra = []) => {
    const group = (pillar, position, uncertain) => ({
      present: true, usable: true, clear: true, uncertain, command: false, roots: [],
      stems: [{ pillar, position }], signature: tag
    });
    return {
      strengthScore: { dimensions: { roots: { items: clean ? [{ pillar: 'day', branch: '亥' }] : [] } } },
      fixtureGroups: {
        '正印/偏印': group('month', 1, uncertain), '比肩/劫财': group('day', 2, false), '七杀': group('hour', 3, false)
      },
      fixtureCore: { route: 'synthetic', tasks: [task('carry-kill', state, { carryingBlock: state < 1 }), ...extra] }
    };
  };
  const compareTasks = (a, b, annual = true) => engine.track2Compare(a, b, {}, annual, false);
  const oldCarry = context('before', 1, false, true);
  const uncertainCarry = context('after', 0, true, true);
  const hasCarryCaveat = result => result.reservations.some(e => e.taskId === 'carry-kill' &&
    e.unresolvedCaveat && e.caveatText.includes('印路受限'));
  const uniqueUnresolved = compareTasks(oldCarry, uncertainCarry);
  assert.equal(uniqueUnresolved.direction, 'pending', 'the only task is uncertain, so no synthetic zero');
  assert(hasCarryCaveat(uniqueUnresolved));
  assert(!uniqueUnresolved.evidence.some(e => e.ruleId === 'LK-13' || e.ruleId === 'LK-05'));
  assert(compareTasks(oldCarry, uncertainCarry, false).evidence.some(e => e.ruleId === 'LK-05' && e.direction === 'negative'));

  const oldStable = context('before', 1, false, true, [task('独立承接', 1)]);
  const newStable = context('after', 0, true, true, [task('独立承接', 1)]);
  const stable = compareTasks(oldStable, newStable);
  assert.equal(stable.direction, 'neutral');
  assert(hasCarryCaveat(stable));
  const continuation = stable.evidence.find(e => e.ruleId === 'LK-13');
  assert(continuation && continuation.text.includes('独立承接') && !continuation.text.includes('carry-kill'));

  const actualLoss = context('after', -1, true, false);
  const broken = compareTasks(oldCarry, actualLoss), recovered = compareTasks(actualLoss, oldCarry);
  assert(broken.evidence.some(e => e.ruleId === 'LK-05' && e.direction === 'negative' && e.causeFamily === 'daymaster-carrying'));
  assert(recovered.evidence.some(e => e.ruleId === 'LK-05' && e.direction === 'positive'));
  assert(!hasCarryCaveat(broken) && !hasCarryCaveat(recovered));
  const unreachable = context('after', 0, true, true);
  unreachable.fixtureGroups['比肩/劫财'].clear = false;
  const notAdopted = context('after', 0, true, true);
  notAdopted.fixtureGroups['七杀'].usable = false;
  for (const side of [unreachable, notAdopted]) {
    const result = compareTasks(oldCarry, side);
    assert(!hasCarryCaveat(result));
    assert(result.evidence.some(e => e.ruleId === 'LK-05' && e.direction === 'negative'));
  }
  const independentLoss = compareTasks(oldStable, context('after', 0, true, true, [task('独立承接', -1)]));
  assert.equal(independentLoss.direction, 'negative');
  assert(hasCarryCaveat(independentLoss));
  assert(independentLoss.evidence.some(e => e.taskId === '独立承接' && e.direction === 'negative'));
  const independentGain = compareTasks(context('before', 1, false, true, [task('独立承接', -1)]), newStable);
  assert.equal(independentGain.direction, 'positive');
  assert(hasCarryCaveat(independentGain));
  assert(independentGain.evidence.some(e => e.taskId === '独立承接' && e.direction === 'positive'));

  const separateRisk = compareTasks(oldStable, context('after', 0, true, true, [task('独立承接', null)]));
  assert.equal(separateRisk.direction, 'pending');
  assert(hasCarryCaveat(separateRisk));
  assert(separateRisk.uncertainty.some(text => text.includes('独立承接')));
  assert(!separateRisk.uncertainty.some(text => text.includes('carry-kill')));
  const person = profile([1994, 8, 5, 17, 30, '女']), year = 2026;
  const impact = risks => {
    engine.fixtureAnnual = { direction: separateRisk.direction, risks };
    return engine.BaziEngine.evaluateLuckOutlook(person, '戊辰', '己巳', [
      { year, gz: engine.BaziEngine.getFlowYearGZ(year) }
    ]).years[0];
  };
  assert.equal(impact([]).effectiveRange.guaranteed, -4, 'independent paid evidence remains decisive');
  const recurrence = { ruleId: 'T-year-tkdc', taskId: 'strong recurrence', direction: 'negative', text: '合成强复发风险' };
  const withRecurrence = impact([recurrence]);
  assert.equal(withRecurrence.effectiveRange.reason, 'missing-evidence', 'strong recurrence still requires evidence');
  assert(withRecurrence.actionLedger.some(e => e.contribution > 0), 'strong recurrence does not erase independent paid evidence');
}

checkSyntheticBoundaries();
console.log('PASS Track 2A synthetic empty proof, strong recurrence and independent effects');

let natalCount = 0;
E.forEachLegalFourPillar((pillars, meta) => {
  if (meta.yearIndex < 2 || meta.dayIndex < 30 || meta.hourIndex !== meta.dayIndex % 4) return;
  equal(old.BaziEngine.analyzePattern({ pillars }), E.analyzePattern({ pillars }), meta.key + ' natal');
  natalCount++;
}, { yearCycleCount: 4, monthBranchCount: 12, dayCycleCount: 60, hourBranchCount: 4, validateUnique: false });
assert.equal(natalCount, 720);

forEachTrack2Sample(compare);

for (const [key, scores] of Object.entries(expectedScores)) {
  const { before, after } = saved.get(key);
  assert.deepEqual([before.effectiveRange.guaranteed, after.effectiveRange.guaranteed], scores, key);
}
for (const [key, score] of Object.entries(stableScores)) {
  const { before, after } = saved.get(key);
  equal(before.effectiveRange, after.effectiveRange, key + ' stable range');
  assert.equal(after.effectiveRange.guaranteed, score, key);
}
for (const key of coreKeeps) {
  const { before, after } = saved.get(key);
  assert(carryPaid(before).some(([, paid]) => paid.length), key + ' signed carry anchor is paid');
  equal(carryPaid(before), carryPaid(after), key + ' strictly monotone carry');
}
const active43 = [...saved].filter(([key, { before }]) => key.startsWith('#43/') &&
  carryPaid(before).some(([, paid]) => paid.length));
assert(active43.length, '#43 carry anchors are present');
for (const [key, { before, after }] of active43) equal(carryPaid(before), carryPaid(after), key + ' preserved #43 carry');

const hasPaid = (s, rule, task, side, amount) => s.ledger.some(e =>
  e.ruleId === rule && e.taskId === task && e.side === side && e.contribution === amount);
for (const key of Object.keys(expectedScores).filter(key => key.startsWith('#87/'))) {
  const { before, after } = saved.get(key);
  for (const prior of before.scenarios) {
    const next = after.scenarios.find(s => sceneKey(s) === sceneKey(prior));
    assert(next, key + ' matched scenario');
    for (const e of prior.ledger.filter(e => e.side === 'negative' && e.contribution)) {
      assert(hasPaid(next, e.ruleId, e.taskId, e.side, e.contribution), key + ' preserved ' + e.taskId);
    }
  }
}
for (const key of ['#22/1998', '#22/2003']) {
  const { before, after } = saved.get(key);
  assert(hasPaid(before.scenarios[0], 'LK-05', 'carry-wealth', 'positive', 2), key);
  assert(hasPaid(after.scenarios[0], 'Y3-carry-support', '年度已证印生', 'positive', 1), key);
  assert(!carryPaid(after).some(([, paid]) => paid.length), key + ' false carry removed');
}
for (const [key, tasks] of Object.entries({
  '#4/1996': [['Y5-role-root', '喜用金可用根透'], ['Y5-role-action', '土生喜用金']],
  '#31/1990': [['Y5-role-root', '喜用木可用根透'], ['Y5-role-action', '水生喜用木']],
  '#31/1997': [['Y5-role-root', '喜用木可用根透'], ['Y5-role-action', '水生喜用木']],
  '李云茂/2032': [['Y5-role-action', '水生忌木']],
  '李云茂/2035': [['T-natal-clash', 'hour:branch:金'], ['Y5-role-action', '水生忌木']],
  '李云茂/2083': [['Y3-carry-support', '年度已证印生受损'], ['Y5-role-action', '水生忌木']]
})) {
  const { after } = saved.get(key);
  for (const [rule, task] of tasks) {
    assert(after.scenarios.some(s => hasPaid(s, rule, task, 'negative', 1)), key + ' ' + task);
  }
}
for (const key of ['李云茂/2039', '李云茂/2041', '李云茂/2042', '李云茂/2043', '李云茂/2071', '李云茂/2072',
  '李云茂/2084', '李云茂/2095', '#31/1990', '#31/1997']) {
  const { before, after } = saved.get(key);
  for (const prior of before.scenarios.filter(s => s.ledger.some(e =>
    e.ruleId === 'LK-05' && e.taskId.startsWith('carry-') && e.side === 'negative' && e.contribution))) {
    const next = after.scenarios.find(s => sceneKey(s) === sceneKey(prior));
    assert(next, key + ' matched scenario');
    assert(prior.ledger.some(e => e.ruleId === 'LK-05' && e.contribution > 0 &&
      !hasPaid(next, e.ruleId, e.taskId, e.side, e.contribution)), key + ' false carry removed in its own scenario');
    assert(next.ledger.some(e => e.side === 'negative' && e.contribution > 0), key + ' remaining paid causes');
  }
}
const year2041 = saved.get('李云茂/2041');
for (const row of [year2041.before, year2041.after]) equal(row.scenarios.map(s => s.B), [0, 0, 2], '2041 scenario scores');
for (const s of year2041.after.scenarios.slice(1)) {
  assert(hasPaid(s, 'Y3-carry-support', '年度已证印生受损', 'negative', 1));
  assert(hasPaid(s, 'Y5-role-action', '金制忌木', 'negative', 1));
  assert(!hasPaid(s, 'LK-05', 'carry-kill', 'negative', 2));
}
assert(hasPaid(saved.get('小蔓/2027').after.scenarios[0], 'LK-05', 'carry-kill', 'negative', 2));

assert.deepEqual([stats.fixed.years, stats.real.years], [2400, 900]);
assert.deepEqual([stats.fixed.ordinary, stats.real.ordinary], [2285, 798]);
assert.deepEqual([stats.fixed.scenarios, stats.real.scenarios], [[2906, 2906], [1241, 1241]]);
assert.deepEqual([stats.fixed.fake, stats.real.wolf, stats.fixed.special, stats.real.historical], [80, 100, 22, 14]);
for (const [name, c] of Object.entries(stats)) {
  const signed2a = Object.keys(expectedScores).filter(key => key.startsWith('#') === (name === 'fixed'));
  assert(signed2a.every(key => c.ranges.includes(key)), name + ' signed 2A score changes survive');
  assert.deepEqual(c.newPending, [], name + ' newly pending');
  assert.deepEqual(c.flips, name === 'fixed' ? ['#87/1975', '#87/1981', '#87/1982', '#87/1983', '#87/1984'] : [], name + ' flips');
}
// The Track 2B check locks the remaining cumulative year and scenario masks.

console.log('PASS Track 2A 3,300-year frozen fields, ledger invariants and signed anchors', JSON.stringify(stats));
