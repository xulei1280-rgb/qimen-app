const repoRoot = require('node:path').resolve(__dirname, '../..');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { load, profile, cycle, json, value, anchors } = require('../check-bazi-luck-y5-roots.cjs');

// Replay the signed Item 3 scope. The live Track 1 check compares against this same release.
const source = execFileSync('git', ['show', 'bdfe392:bazi-engine.js'], {
  cwd: repoRoot, encoding: 'utf8', maxBuffer: 4 * 1024 * 1024
});
const contextMarker = 'actionLedger:rows,wealthRange:W,comprehensiveRange:B';
const scenarioMarker = 'B:sum.B,W:sum.W,totalBase:sum.B';
const supportMarker = 'var losses=annualSupportLosses();';
const combineMarker = 'weakSupport?generatingSupportAllowed:null';
assert(source.includes(contextMarker), 'annual evidence audit seam');
assert(source.includes(scenarioMarker), 'annual scenario ledger audit seam');
assert(source.includes(supportMarker) && source.includes(combineMarker), 'annual closeout audit seams');
const withLedger = code => code.replace(scenarioMarker, 'ledger:x.result.ledger,' + scenarioMarker);
const withLiveLedger = code => withLedger(code).replace('root.BaziEngine=api;',
  'root.testLedger=settleAnnualLedger;root.testProject=buildTemporalPatternContext;' +
  'root.testRootReduced=generatingRootReduced;root.testContact=luckActions;' +
  'root.testMerge=settleScenarioWealthMerge;root.testFollowMerge=annualFollowMerge;root.BaziEngine=api;')
  .replace(contextMarker, 'auditAnnual:contexts[wealthMerge.selectedIndex].result.annual,' + contextMarker)
  .replace(supportMarker, supportMarker + 'dynamicReview.auditSupport={raw:[...annualSupportGains().keys()],' +
    'payable:[...gains.keys()],losses:[...losses.keys()]};')
  .replace('ledger:x.result.ledger,' + scenarioMarker, 'ledger:x.result.ledger,review:x.result.annual.review,' + scenarioMarker);
const current = load(withLiveLedger(source));
const engine = current.BaziEngine;
const baseline = load(withLedger(process.argv[2] ? fs.readFileSync(process.argv[2], 'utf8') :
  execFileSync('git', ['show', 'a9f7c7e:bazi-engine.js'], {
    cwd: repoRoot, encoding: 'utf8', maxBuffer: 4 * 1024 * 1024
  }))).BaziEngine;
const withoutCombine = load(withLedger(source.replace(combineMarker, 'null'))).BaziEngine;
const stats = { years: 0, changedB: 0, pendingBefore: 0, pendingAfter: 0, newPending: 0,
  resolvedPending: 0, newMissing: 0, support: 0, changedW: 0, flips: 0, fakeYears: 0 };
const roles = new Set();
const supportTasks = /^(年度已证印生|年度已证比扶)$/;
const report = { sampleChanges: [], realChanges: {}, combineChanges: [], realCombineChanges: [] };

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

function checkContacts(input) {
  const chart = profile(input), analysis = engine.analyzePattern(chart), natal = chart.pillars;
  const project = pillars => current.testProject(natal.day[0], pillars, analysis, { outlookFlowYear: Boolean(pillars.flowYear) });
  const original = project(natal), yearOnly = project({ ...natal, flowYear: '丙午' });
  const luckOnly = project({ ...natal, luck: '戊辰' }), both = project({ ...luckOnly.pillars, flowYear: '丙午' });
  for (const [context, pillar, index] of [[yearOnly, 'flowYear', 4], [both, 'flowYear', 5], [luckOnly, 'luck', 4]]) {
    const profiles = Object.values(context.profiles);
    const stem = profiles.flatMap(p => p.stemEntries).find(e => e.pillar === pillar);
    const branches = profiles.flatMap(p => p.branchEntries).filter(e => e.pillar === pillar);
    assert.equal(stem.position, index);
    assert(branches.length && branches.every(e => e.position === index));
    if (pillar === 'flowYear') {
      assert.equal(stem.effect, 'contest', '丙 meets both 辛 stems even when the luck pillar is absent');
      assert.equal(stem.retention, 0.35);
      assert.equal(context.interactions.stemCombines.filter(c => c.rightKey === pillar && c.right === index && c.effect === 'contest').length, 2);
    }
  }
  const contact = { target: 'hour', source: 'luck' };
  assert.equal(current.testRootReduced(original, both, contact, '金'), true);
  assert.equal(current.testRootReduced(original, both, { ...contact, source: 'flowYear' }, '金'), false,
    'a simultaneous change cannot borrow another contact’s loss');
  const unbound = { ...both, profiles: Object.fromEntries(Object.entries(both.profiles).map(([god,p]) => [god,{
    ...p, branchEntries:p.branchEntries.map(root => root.pillar === 'hour' ?
      { ...root, boundByCombine:false, rootPower:0.92 } : root)
  }])) };
  assert.equal(current.testRootReduced(original, unbound, contact, '金'), false);
  const isHourPositive = row => row.ruleId === 'T-natal-combine' && row.taskId === 'hour:branch:金' && row.direction === 'positive';
  assert(current.testContact(analysis, original, unbound, (ctx, hit, wx) =>
    !current.testRootReduced(original, ctx, hit, wx)).some(isHourPositive), 'an undamaged generating contact remains payable');
  assert(current.testContact({ ...analysis, useful:{ avoid:['金'] } }, both, original, () => false).some(isHourPositive),
    'removing an old adverse contact is not the generating shortcut');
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
    if (target === 2034) assert.equal(row.actionLedger.filter(e => supportTasks.test(e.taskId) && e.contribution > 0).length, 0);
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
  const zhangCarry = owner(zhang2029, 'luck:壬:水', '扶');
  assert.equal(zhangCarry.ruleId, 'Y3-replacement-medicine');
  assert.equal(owner(zhang2029, 'luck:申藏庚:金', '生').taskId, '年度已证印生');
  assert.equal(owner(zhang2029, 'luck:申藏壬:水', '扶'), zhangCarry);
  for (const scene of zhang2029.scenarios) {
    const sources = scene.review.layerEvidence[1].flatMap(e => e.supportGainRoots || [])
      .filter(([root, [, receiver, action]]) => root === 'luck:申藏壬:水' && receiver === 'day:壬:水' && action === '扶')
      .map(([, [source]]) => source);
    assert.deepEqual([...sources].sort(), ['luck:壬:水', 'luck:申藏壬:水']);
  }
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
  const earthLoss = year(inputs[15], 2006);
  assert.deepEqual([...earthLoss.scenarios].map(s => s.appliedTotal), [0.5, 1.5, 3.5]);
  assert.equal(earthLoss.effectiveRange.guaranteed, 0.5);
  const contribution = (scene, rule, task, axis = 'contribution') => {
    const entry = scene.ledger.find(row => row.ruleId === rule && row.taskId === task);
    assert(entry, rule + ' ' + task);
    return entry[axis];
  };
  for (const scene of earthLoss.scenarios) {
    const weakened = scene.replacementStates['daymaster-capacity'] === -1;
    assert.equal(contribution(scene, 'Y3-replacement-medicine', '承载不足·减弱条件'), weakened ? 2 : 0);
    assert.equal(contribution(scene, 'Y3-carry-support', '年度已证比扶受损'), weakened ? 0 : 1);
    assert.equal(contribution(scene, 'Y5-role-action', '土制忌水'), 1);
    assert.equal(contribution(scene, 'W-peer', '比劫分财', 'wealthContribution'), 2);
    assert.equal(scene.W, 2);
  }
  const waterLoss = year(inputs[96], 1963);
  assert.deepEqual([...waterLoss.scenarios].map(s => s.B), [0, 1, 3]);
  assert.equal(waterLoss.effectiveRange.pending, false);
  assert.equal(waterLoss.effectiveRange.guaranteed, 0);
  assert.equal(waterLoss.wealthRange.reason, 'missing-evidence');
  assert.equal(waterLoss.wealthMerge.wealthSkipped, true);
  for (const scene of waterLoss.scenarios) {
    const weakened = scene.replacementStates['daymaster-capacity'] === -1;
    assert.equal(contribution(scene, 'Y3-replacement-medicine', '承载不足·减弱条件'), weakened ? 2 : 0);
    assert.equal(contribution(scene, 'Y3-carry-support', '年度已证印生受损'), weakened ? 0 : 1);
    assert.equal(contribution(scene, 'T-natal-clash', 'day:branch:水'), 0);
    assert.equal(contribution(scene, 'Y5-role-root', '喜用水可用根透'), 0);
  }
  const protectedSeal = year(inputs[43], 1980), limitedPeer = year(inputs[43], 1981);
  for (const row of [protectedSeal, limitedPeer]) {
    assert(row.auditAnnual.review.dynamicUse.capacity.saturated);
    assert(row.actionLedger.some(e => e.taskId === '年度已证印生' && e.contribution === 1));
    assert(!row.actionLedger.some(e => e.taskId === '年度已证比扶' && e.contribution > 0));
  }
  const overfilled = year(inputs[44], 1983);
  const stopped = overfilled.auditAnnual.review.dynamicUse.auditSupport;
  assert(stopped.raw.length > 0 && stopped.payable.length === 0);
  assert(stopped.raw.every(edge => !stopped.losses.includes(edge)), 'a payable stop does not invent physical loss');
  const outlet = year(inputs[41], 2006);
  assert.equal(outlet.effectiveRange.guaranteed, -5);
  assert(outlet.actionLedger.some(e => e.taskId === '火多土焦' && e.contribution === 2));
  assert(outlet.actionLedger.some(e => e.taskId === '实际食伤出口' && e.contribution === 2));
  const carry = year(inputs[21], 1998);
  assert(carry.actionLedger.some(e => e.ruleId === 'LK-05' && e.taskId === 'carry-wealth' && e.contribution === 2 &&
    e.ownedEventKeys.includes('["positive","month:丁:火","day:己:土","生"]')));
  assert(carry.actionLedger.some(e => e.taskId === '年度已证印生' && e.contribution === 0));
  assert(carry.actionLedger.some(e => e.taskId === '年度已证比扶' && e.contribution === 1));
  const li = year(liInput, 2026);
  for (const scene of li.scenarios) {
    const imprint = scene.ledger.find(e => e.taskId === '年度已证印生受损');
    assert(imprint?.contribution === 1 &&
      imprint.physicalCauses.includes('loss:hour:酉藏辛:金>生>day:癸:水') &&
      imprint.physicalCauses.includes('loss:year:戌藏辛:金>生>day:癸:水'));
    assert(scene.ledger.some(e => e.ruleId === 'Y3-seal-continuity' && e.contribution === 2));
    assert(!scene.ledger.some(e => e.ruleId === 'T-natal-combine' && e.taskId === 'hour:branch:金' &&
      e.side === 'positive' && e.contribution > 0));
  }
  const zhang = year(anchors.张黎[0], 2024);
  assert(zhang.effectiveRange.pending);
  assert(zhang.scenarios.some(s => s.ledger.some(e => e.ruleId === 'Y3-replacement-medicine' &&
    e.contribution === 2 && e.side === 'positive' && e.physicalCauses.includes('gain:luck:癸:水'))));
  const seal = year(inputs[15], 2014).scenarios[0];
  const sameRoot = seal.ledger.find(e => e.ruleId === 'Y3-replacement-medicine' && e.side === 'positive');
  assert.equal(sameRoot.contribution, 2);
  for (const source of ['flowYear:午藏丁:火', 'year:丙:火']) {
    assert(sameRoot.ownedEventKeys.includes(JSON.stringify(['positive', source, 'day:戊:土', '生'])));
  }
  assert.equal(contribution(seal, 'Y3-carry-support', '年度已证印生'), 0);
  assert.equal(contribution(seal, 'Y5-role-action', '土制忌水'), 1, 'a different recipient remains independent');
  for (const [target, total, contacts] of [
    [2012, 1.25, [['flowYear:辰', 'branch-六合']]],
    [2024, -3.5, [['flowYear:辰', 'branch-六合'], ['luck:戌', 'branch-害']]]
  ]) {
    const [scene] = year(inputs[22], target).scenarios;
    const loss = scene.ledger.find(e => e.taskId === '年度已证印生受损');
    assert.equal(scene.appliedTotal, total);
    assert.equal(loss.contribution, 1);
    assert.equal(contribution(scene, 'T-natal-combine', 'year:branch:金'), 0);
    assert.equal(contribution(scene, 'Y5-role-action', '土生喜用金'), 0);
    for (const [driver, operation] of contacts) {
      assert(loss.ownedEventKeys.includes(JSON.stringify(['negative', driver, 'year:酉藏辛:金', operation])));
    }
  }
  const waterBind = year(inputs[96], 1961).scenarios;
  assert.deepEqual([...waterBind].map(s => s.appliedTotal), [-3, -2, 0]);
  for (const scene of waterBind) {
    const contact = '["negative","flowYear:丑","day:子藏癸:水","branch-六合"]';
    const owner = scene.ledger.find(e => e.contribution && e.ownedEventKeys.includes(contact));
    assert.equal(owner.ruleId, scene.replacementStates['daymaster-capacity'] === -1 ?
      'Y3-replacement-medicine' : 'Y3-carry-support');
    assert.equal(contribution(scene, 'T-natal-combine', 'day:branch:水'), 0);
  }
  const xiaoman = year(anchors.小蔓[0], 2029);
  assert(xiaoman.effectiveRange.pending);
  assert.deepEqual([...xiaoman.scenarios].map(s => s.appliedTotal), [-1, 1, 3]);
  assert.equal(contribution(xiaoman.scenarios[2], 'Y3-replacement-medicine', '官杀承载不足·增强条件'), 2);
  assert.equal(contribution(xiaoman.scenarios[2], 'Y3-path-touch', '七杀生正印/偏印'), 2);
}

function checkLiveLedger(row, label) {
  const zero = row.scenarios.some(s => s.branch) ? current.testFollowMerge(row.scenarios, 0) :
    current.testMerge(row.comprehensiveRange, row.wealthRange, row.scenarios, 0);
  assert.equal(json(zero.combinedRange), json(row.comprehensiveRange), label + ' B and w=0');
  for (const [i, scene] of row.scenarios.entries()) {
    const key = label + ' scene ' + i;
    const paid = scene.ledger.filter(item => item.contribution > 0);
    const support = scene.review.dynamicUse?.auditSupport;
    const earned = event => {
      const [, from, to, action] = JSON.parse(event);
      return support.payable.includes([from, action, to].join('>'));
    };
    if (support) {
      for (const entry of paid.filter(e => supportTasks.test(e.taskId))) {
        assert(entry.ownedEventKeys.every(earned), key + ' unpaid ordinary support gained a receipt');
      }
      for (const entry of paid.filter(e => e.ruleId === 'LK-05' && e.side === 'positive' && /^carry-/.test(e.taskId))) {
        assert(entry.physicalCauses.filter(c => c.startsWith('gain:')).every(c => support.payable.includes(c.slice(5))),
          key + ' LK-05 bypassed the ordinary support gate');
      }
    }
    const rows = scene.review?.layerEvidence?.[1] || [];
    const booked = new Map(paid.flatMap(e => e.ownedEventKeys.map(event => [event, e])));
    const groups = new Map();
    for (const [root, action] of rows.flatMap(e => e.supportGainRoots || [])) {
      const owner = booked.get(JSON.stringify(['positive', ...action]));
      if (!owner) continue;
      const cluster = JSON.stringify([root, ...action.slice(1)]);
      if (!groups.has(cluster)) groups.set(cluster, new Set());
      groups.get(cluster).add(owner);
    }
    for (const sameRoot of groups.values()) {
      const owners = [...sameRoot];
      if (owners.some(e => e.contribution >= 2 && /^(Y3-replacement-medicine|LK-05)$/.test(e.ruleId))) {
        assert(!owners.some(e => supportTasks.test(e.taskId)), key + ' the same support root paid at both tiers');
      }
    }
    const groundLoss = new Set(paid.filter(e => e.ruleId === 'Y3-carry-support' && e.side === 'negative').flatMap(e => e.ownedEventKeys));
    const coveredRoots = new Set(rows.flatMap(e => e.supportLossRoots || [])
      .filter(proof => proof.supportOnly && groundLoss.has(JSON.stringify(['negative', ...proof.event])))
      .map(proof => 'loss:' + proof.root));
    for (const entry of paid.filter(e => e.side === 'negative' && /^(T-natal-clash|Y5-role-root)$/.test(e.ruleId))) {
      const causes = entry.physicalCauses;
      assert(!causes.length || causes.some(c => !coveredRoots.has(c)), key + ' repeated loss ' + entry.taskId);
    }
    const boundRoots = new Set(scene.ledger.filter(e => e.ruleId === 'T-natal-combine' && e.side === 'negative')
      .flatMap(e => e.physicalCauses.filter(c => coveredRoots.has(c))));
    for (const entry of paid.filter(e => e.side === 'negative' && /^(T-natal-combine|Y5-role-root|Y5-role-action)$/.test(e.ruleId))) {
      assert(entry.ownedEventKeys.every(event => {
        const [, , target, action] = JSON.parse(event);
        return !action.startsWith('branch-') || !boundRoots.has('loss:' + target);
      }), key + ' a physical alias rebilled the bound support root');
    }
    const unsigned = event => JSON.stringify(JSON.parse(event).slice(1));
    const positive = new Set(paid.filter(e => e.ruleId === 'Y3-replacement-medicine' && e.side === 'positive')
      .flatMap(e => e.ownedEventKeys.map(unsigned)));
    assert([...groundLoss].every(event => !positive.has(unsigned(event))),
      key + ' the same support edge paid both ways');
    for (const entry of scene.ledger.filter(e =>
      e.ruleId === 'LK-05' && /^(carry-wealth|carry-output)$/.test(e.taskId) &&
      e.side === 'positive' && e.magnitude === 2 && e.exclusion === 'duplicate-cause' &&
      e.mergedInto.some(owner => supportTasks.test(owner.taskId)))) {
      assert(entry.mergedInto.some(owner => paid.some(row => row.causeKey === owner.causeKey && row.contribution >= 2)),
        key + ' a verified middle-tier carry was paid only at the light tier');
    }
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
    const combineOff = natal.strength === '偏弱' ? withoutCombine.evaluateLuckOutlook(chart, luck, previousLuck, years) : null;
    for (const field of ['natal', 'previous', 'wealth']) assert.equal(json(old[field]), json(now[field]), label + ' ' + field);
    for (const [j, row] of now.years.entries()) {
      nextByYear.set(row.year, row);
      const previous = old.years[j], key = label + '/' + row.year;
      for (const field of ['increment', 'previousYear', 'fakeFollow']) {
        assert.equal(json(row[field]), json(previous[field]), key + ' ' + field);
      }
      const scopeSnapshot = a => [a.comprehensiveRange, a.wealthRange, a.effectiveRange,
        a.scenarios.map(s => [s.B, s.W, s.appliedTotal, s.evidenceMissing, s.replacementStates, s.ledger])];
      if (row.fakeFollow || natal.strength !== '偏弱') {
        assert.equal(json(scopeSnapshot(row)), json(scopeSnapshot(previous)), key + ' outside the closeout scope');
      }
      if (row.fakeFollow && !points) stats.fakeYears++;
      checkLiveLedger(row, key);
      for (const scene of row.scenarios) {
        if (scene.appliedTotal != null) assert.equal(scene.appliedTotal, scene.B + 0.25 * scene.W, key);
      }
      if (points && Object.hasOwn(points, row.year)) assert.equal(value(row.effectiveRange), points[row.year], key);
      const amounts = a => a.scenarios.map(s => s.appliedTotal);
      const bake = a => a.scenarios.map(s => s.B);
      const bChanged = json(row.comprehensiveRange) !== json(previous.comprehensiveRange) || json(bake(row)) !== json(bake(previous));
      const audit = (before, after) => [key, amounts(before), amounts(after), value(before.effectiveRange), value(after.effectiveRange)];
      if (bChanged || json(row.effectiveRange) !== json(previous.effectiveRange)) {
        changed++;
        if (points) (report.realChanges[label] ||= []).push(audit(previous, row));
        else report.sampleChanges.push(audit(previous, row));
      }
      if (combineOff) {
        const without = combineOff.years[j];
        if (json(without.scenarios.map(s => s.ledger)) !== json(row.scenarios.map(s => s.ledger))) {
          (points ? report.realCombineChanges : report.combineChanges).push(audit(without, row));
        }
      }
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
        stats.changedB += Number(bChanged);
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
      assert.equal(json(previous.wealthRange), json(row.wealthRange), key + ' wealth range');
    }
    previousLuck = luck;
  }
  if (points) console.log(label, natal.strength, rolesInChart.join(''), 'changed B', changed);
  return nextByYear;
}

const liInput = [1994, 8, 5, 17, 30, '女'];
if (require.main === module) {
  checkOwnership();
  checkContacts(liInput);
  let seed = 20261126;
  const random = n => Math.floor((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) * n / 2 ** 32);
  const inputs = Array.from({ length: 120 }, (_, i) =>
    [1940 + random(85), 1 + random(12), 1 + random(28), random(24), random(60), i % 2 ? '女' : '男']);
  checkCorrectionCases(inputs);
  console.log('PASS fixed Item 3 correction cases');
  for (const [label, [input, points]] of Object.entries(anchors)) compare(label, input, 10, points);
  compare('小宇', [1998, 10, 9, 23, 30, '男'], 10, {});
  compare('李云茂', liInput, 10, {});
  compare('秦畅', [1994, 2, 18, 3, 30, '女'], 10, {});
  compare('色魔', [1993, 11, 24, 4, 30, '男'], 10, {});
  compare('狼王', [1993, 11, 12, 2, 30, '男'], 10, {});
  for (let i = 1; i <= 120; i++) {
    compare('#' + i, inputs[i - 1], 2);
  }
  assert.equal(stats.years, 2400);
  assert.equal(stats.fakeYears, 80);
  assert(stats.changedB > 0 && stats.support > 0);
  assert.equal(stats.changedW, 0, 'the split cannot rewrite the existing wealth axis');
  assert.equal(stats.newMissing, 0, 'split-role evidence must not introduce a new missing-evidence year');
  assert(roles.has('luck') && roles.has('flowYear'), 'annual and decade drivers are both exercised');
  console.log('PASS Item 3 annual comparisons', JSON.stringify(stats), 'driver scopes', [...roles]);
  console.log('PASS ledger invariants and nine real charts');
  console.log('Generating contact change list', JSON.stringify({ fixed:report.combineChanges, real:report.realCombineChanges }));
  if (process.argv[3]) fs.writeFileSync(process.argv[3], JSON.stringify({ stats, ...report }, null, 2), 'utf8');
}

module.exports = { withLiveLedger, checkLiveLedger };
