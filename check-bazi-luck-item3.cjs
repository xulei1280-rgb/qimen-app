const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { load, profile, cycle, json, value, anchors } = require('./check-bazi-luck-y5-roots.cjs');

const source = fs.readFileSync(path.join(__dirname, 'bazi-engine.js'), 'utf8');
const contextMarker = 'actionLedger:rows,wealthRange:W,comprehensiveRange:B';
assert(source.includes(contextMarker), 'annual evidence audit seam');
const current = load(source.replace('root.BaziEngine=api;', 'root.testLedger=settleAnnualLedger;root.BaziEngine=api;')
  .replace(contextMarker, 'auditAnnual:contexts[wealthMerge.selectedIndex].result.annual,' + contextMarker));
const engine = current.BaziEngine;
const baseline = load(execFileSync('git', ['show', '5f031e9:bazi-engine.js'], {
  cwd: __dirname, encoding: 'utf8', maxBuffer: 4 * 1024 * 1024
})).BaziEngine;
const stats = { years: 0, changedB: 0, pendingBefore: 0, pendingAfter: 0, newPending: 0,
  resolvedPending: 0, newMissing: 0, support: 0, changedW: 0, flips: 0 };
const roles = new Set();
const supportTasks = /^(年度已证印生|年度已证比扶)$/;

function checkOwnership() {
  const seal = 'luck:甲:木', output = 'month:戊:土', day = 'day:丙:火', wealth = 'flowYear:庚:金';
  const item = (ruleId, direction, data) => ({
    ruleId, direction, annualMagnitude: 1, text: ruleId, ...data
  });
  const pressure = item('W-seal', 'negative', {
    action: { sourceKeys: [seal], targetKeys: [output], mediatorKeys: [], effect: 'seal' }
  });
  const duplicate = item('Y5-role-action', 'negative', { roleSplit: true, physicalCauses: ['gain:' + seal + '>制>' + output] });
  const support = item('Y3-carry-support', 'positive', {
    groundedSupport: true, taskId: '年度已证印生', physicalCauses: ['gain:' + seal + '>生>' + day],
    action: { sourceKeys: [seal], targetKeys: [day], mediatorKeys: [], temporalPillars: ['luck'],
      events: [[seal, day, '生']] }
  });
  const result = current.testLedger({ evidence: [duplicate, support] }, { entries: [pressure] }, [], { pillars: { day: '丙辰' } });
  assert.equal(result.ledger.find(row => row.ruleId === duplicate.ruleId).contribution, 0, 'same seal attack is counted once');
  assert.equal(result.ledger.find(row => row.ruleId === support.ruleId).contribution, 1, 'independent day-master benefit remains');
  assert.equal(result.sums.W, -1);
  const brokenSeal = item('Y3-seal-continuity', 'negative', {
    action: { sourceKeys: [wealth], targetKeys: [day], mediatorKeys: [seal], effect: 'seal-support',
      events: [[wealth, seal, 'stem-combine']] }
  });
  const sameLoss = item('Y3-carry-support', 'negative', {
    ...support, direction: 'negative', taskId: '年度已证印生受损',
    physicalCauses: ['loss:' + seal + '>生>' + day], action: { ...support.action, temporalPillars: ['flowYear'] }
  });
  const breakResult = current.testLedger({ evidence: [sameLoss] }, { entries: [] }, [brokenSeal], { pillars: { day: '丙辰' } });
  assert.equal(breakResult.sums.B, -1, 'one blocked transmission has one owner');
}

function checkCorrectionCases(inputs) {
  function year(input, target) {
    const p = profile(input), month = cycle.indexOf(p.pillars.month);
    const start = engine.luckStartInfo(p).startYear, direction = engine.luckDirection(p);
    const index = Math.floor((target - start) / 10);
    const luck = i => i < 0 ? null : cycle[(month + direction * (i + 1) + 60) % 60];
    const rows = [{ year: target, gz: engine.getFlowYearGZ(target) }];
    return engine.evaluateLuckOutlook(p, luck(index), luck(index - 1), rows).years[0];
  }
  function withheld(row, tasks) {
    return tasks.map(task => {
      const entry = row.actionLedger.find(item => item.taskId === task);
      assert(entry && entry.contribution === 0 && entry.exclusion === 'unverified-role-effect', task);
      return entry;
    });
  }
  const yu = [1998, 10, 9, 23, 30, '男'];
  const yu2041 = year(yu, 2041), yu2077 = year(yu, 2077);
  withheld(yu2041, ['水制喜用火', '土制喜用水']);
  const aliases = withheld(yu2077, ['喜用火可用根透', '木生喜用火']);
  assert(aliases[0].roleCandidateGroup && aliases[0].roleCandidateGroup === aliases[1].roleCandidateGroup);
  const linkedWater = yu2077.actionLedger.find(row => row.taskId === '金生喜用水');
  assert.deepEqual([...linkedWater.ownedEventKeys].map(JSON.parse).map(JSON.stringify),
    [JSON.stringify(['positive', 'luck:巳藏庚:金', 'month:壬:水', '生'])]);
  for (const row of [yu2041, yu2077]) {
    const support = row.actionLedger.filter(item => /^年度已证(印生|比扶)/.test(item.taskId));
    assert.equal(support.length, 4, 'opposing support evidence is retained');
    assert.equal(support.reduce((sum, item) => sum + (item.side === 'negative' ? -1 : 1) * item.contribution, 0), 0);
  }
  const rootLoss = year(inputs[25], 1970).auditAnnual.reservations.filter(e =>
    e.ruleId === 'Y5-role-root-check' && ['year:辰藏乙:木', 'year:辰藏癸:水'].includes(e.taskId));
  assert.equal(rootLoss.length, 2);
  assert(rootLoss.every(e => e.before.root.rootPower > e.after.root.rootPower &&
    e.before.root.attacks.includes('害') && !e.before.root.attacks.includes('冲') &&
    e.after.root.attacks.includes('冲') && e.direction === 'neutral'));
  for (const [i, target, families] of [[65, 1987, ['官伤冲战', '财印相战']], [110, 2034, ['枭夺食', '比劫分财']]]) {
    const row = year(inputs[i], target);
    assert(families.every(family => row.auditAnnual.reservations.some(e =>
      e.ruleId === 'Y3-dynamic-core-harm-check' && e.taskId === family && e.before.length > 0)), target);
    assert(!row.actionLedger.some(e => e.ruleId === 'Y3-dynamic-core-harm' && families.includes(e.taskId) && e.contribution), target);
    if (target === 2034) assert.equal(row.actionLedger.filter(e => supportTasks.test(e.taskId) && e.contribution > 0).length, 2);
  }
  function owner(row, source, operation) {
    const key = JSON.stringify(['positive', source, 'day:壬:水', operation]);
    const owners = row.actionLedger.filter(item => item.contribution > 0 && item.ownedEventKeys.includes(key));
    assert.equal(owners.length, 1, row.year + ' ' + source + ' ' + operation);
    return owners[0];
  }
  const zhang2029 = year(anchors.张黎[0], 2029);
  withheld(zhang2029, ['喜用金可用根透', '土生喜用金']);
  assert.equal(owner(zhang2029, 'flowYear:酉藏辛:金', '生').ruleId, 'Y3-replacement-medicine');
  assert.equal(owner(zhang2029, 'luck:壬:水', '扶').ruleId, 'Y3-replacement-medicine');
  assert.equal(owner(zhang2029, 'luck:申藏庚:金', '生').taskId, '年度已证印生');
  assert.equal(owner(zhang2029, 'luck:申藏壬:水', '扶').taskId, '年度已证比扶');
  for (const [target, stem, peer] of [[2032, 'luck:申藏庚:金', 'luck:申藏壬:水'], [2052, 'flowYear:申藏庚:金', 'flowYear:申藏壬:水']]) {
    const row = year(anchors.张黎[0], target), paid = new Set([owner(row, stem, '生'), owner(row, peer, '扶')]);
    assert.equal([...paid].reduce((sum, item) => sum + item.contribution, 0), 2, target);
  }
  for (const [target, values, expected] of [[2027, [-4, -2, 0], 0], [2083, [-3, -1, 1], null]]) {
    const row = year(anchors.小蔓[0], target);
    assert.deepEqual([...row.scenarios].map(s => s.B), values);
    assert.equal(row.effectiveRange.guaranteed, expected);
    assert(row.scenarios.every(s => s.W === 0 && Object.hasOwn(s.replacementStates, 'daymaster-capacity')));
  }
}

function compare(label, input, decades, points) {
  const chart = profile(input), start = engine.luckStartInfo(chart).startYear;
  const month = cycle.indexOf(chart.pillars.month), direction = engine.luckDirection(chart);
  const natal = engine.analyzePattern(chart), rolesInChart = natal.useful.primaryUse;
  const nextByYear = new Map();
  let previousLuck = null;
  let changed = 0;
  for (let i = 0; i < decades; i++) {
    const luck = cycle[(month + direction * (i + 1) + 60) % 60];
    const years = Array.from({ length: 10 }, (_, j) => {
      const year = start + i * 10 + j, prior = j ? luck : previousLuck;
      return { year, gz: engine.getFlowYearGZ(year), previous: prior && { year: year - 1, gz: engine.getFlowYearGZ(year - 1), luckGz: prior } };
    });
    const old = baseline.evaluateLuckOutlook(chart, luck, previousLuck, years);
    const now = engine.evaluateLuckOutlook(chart, luck, previousLuck, years);
    for (const field of ['natal', 'previous', 'wealth']) assert.equal(json(old[field]), json(now[field]), label + ' ' + field);
    for (const [j, row] of now.years.entries()) {
      nextByYear.set(row.year, row);
      const previous = old.years[j], key = label + '/' + row.year;
      for (const field of ['increment', 'previousYear', 'fakeFollow']) {
        assert.equal(json(row[field]), json(previous[field]), key + ' ' + field);
      }
      for (const scene of row.scenarios) {
        if (scene.appliedTotal != null) assert.equal(scene.appliedTotal, scene.B + 0.25 * scene.W, key);
      }
      if (points && Object.hasOwn(points, row.year)) assert.equal(value(row.effectiveRange), points[row.year], key);
      if (json(row.comprehensiveRange) !== json(previous.comprehensiveRange)) changed++;
      const support = row.actionLedger.filter(item => supportTasks.test(item.taskId) && item.contribution > 0);
      for (const item of support) {
        assert.equal(natal.strength, '偏弱', key);
        assert(item.action.temporalPillars.length && item.action.mediatorKeys.length, key + ' missing temporal source or root');
        assert(item.action.sourceKeys.every(actor => !/^day:[^:]:/.test(actor)), key + ' day stem as its own supporter');
        assert(item.action.events.every(event => /^day:[^:]:/.test(event[1]) && ['生', '扶'].includes(event[2])), key);
        assert(item.ownedEventKeys.length && item.contribution === 1 && item.wealthContribution === 0, key);
        roles.add(item.action.temporalPillars.join('+'));
      }
      if (support.length) assert(support.length <= 2, key + ' merged local day-master support');
      if (!points) {
        stats.years++;
        stats.changedB += Number(json(row.comprehensiveRange) !== json(previous.comprehensiveRange));
        stats.changedW += Number(json(row.wealthRange) !== json(previous.wealthRange));
        stats.pendingBefore += Number(previous.effectiveRange.pending);
        stats.pendingAfter += Number(row.effectiveRange.pending);
        stats.newPending += Number(row.effectiveRange.pending && !previous.effectiveRange.pending);
        stats.newMissing += Number(row.effectiveRange.reason === 'missing-evidence' && !previous.effectiveRange.pending);
        stats.resolvedPending += Number(!row.effectiveRange.pending && previous.effectiveRange.pending);
        stats.support += Number(support.length > 0);
        stats.flips += Number(!row.effectiveRange.pending && !previous.effectiveRange.pending &&
          row.effectiveRange.guaranteed * previous.effectiveRange.guaranteed < 0);
      } else if (row.effectiveRange.pending && !previous.effectiveRange.pending && row.effectiveRange.reason === 'missing-evidence') {
        console.log(key, 'new missing', previous.effectiveRange.guaranteed);
      }
    }
    previousLuck = luck;
  }
  if (points) console.log(label, natal.strength, rolesInChart.join(''), 'changed B', changed);
  return nextByYear;
}

checkOwnership();
let seed = 20261126;
const random = n => Math.floor((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) * n / 2 ** 32);
const inputs = Array.from({ length: 120 }, (_, i) =>
  [1940 + random(85), 1 + random(12), 1 + random(28), random(24), random(60), i % 2 ? '女' : '男']);
checkCorrectionCases(inputs);
console.log('PASS fixed Item 3 correction cases');
for (const [label, [input, points]] of Object.entries(anchors)) compare(label, input, 10, points);
compare('小宇', [1998, 10, 9, 23, 30, '男'], 10, {});
for (let i = 1; i <= 120; i++) {
  compare('#' + i, inputs[i - 1], 2);
}
assert.equal(stats.years, 2400);
assert(stats.changedB > 0 && stats.support > 0);
assert.equal(stats.changedW, 0, 'the split cannot rewrite the existing wealth axis');
assert.equal(stats.newMissing, 0, 'split-role evidence must not introduce a new missing-evidence year');
assert(roles.has('luck') && roles.has('flowYear'), 'annual and decade drivers are both exercised');
console.log('PASS Item 3 annual comparisons', JSON.stringify(stats), 'driver scopes', [...roles]);
