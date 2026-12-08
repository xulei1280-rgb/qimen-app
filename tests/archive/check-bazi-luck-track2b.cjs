const repoRoot = require('node:path').resolve(__dirname, '../..');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');

const [option, snapshot] = process.argv.splice(2);
assert(option === undefined || option === '--baseline' && snapshot, 'usage: node check-bazi-luck-track2b.cjs [--baseline .18-engine.js]');
const { load, profile, cycle } = require('../check-bazi-luck-y5-roots.cjs');
const { withLiveLedger, checkLiveLedger } = require('./check-bazi-luck-item3.cjs');
const {
  forEachTrack2Sample, equal, sceneKey, entry, ledger, wealthScenes, checkWealthFormula
} = require('./check-bazi-luck-track2a.cjs');

const lf = text => text.replace(/\r\n/g, '\n');
const read = file => lf(fs.readFileSync(path.join(repoRoot, file), 'utf8'));
const baseline = file => lf(execFileSync('git', ['show', '00b7ad4:' + file], {
  cwd: repoRoot, encoding: 'utf8', maxBuffer: 4 * 1024 * 1024
}));
const source = read('bazi-engine.js');
const blockStart = '          // An uncertain group alone does not establish loss of an unchanged path.';
const blockEnd = '          var subject=from+action+';
function section(code, start, end) {
  assert.equal(code.split(start).length, 2, start);
  const a = code.indexOf(start), b = code.indexOf(end, a);
  assert(b > a, end);
  return code.slice(a, b);
}
const reconstructed = source.replace(section(source, blockStart, blockEnd), '')
  .replace('luck-outlook-20261128.19', 'luck-outlook-20261128.18');
const signed18 = '602d503a1e33e197ee4837ebbd3dd656519a1282ff6f7e30fb0f2c4168cef266';
const priorSource = snapshot ? lf(fs.readFileSync(snapshot, 'utf8')) : reconstructed;
assert.equal(createHash('sha256').update(priorSource).digest('hex'), signed18, 'signed .18 source');
assert.equal(reconstructed, priorSource, '2B only changes the annual action guard and version');
assert.equal(read('bazi.html'), baseline('bazi.html').replace('luck-20261128.17', 'luck-20261128.19'));
for (const file of ['bazi-visuals.js', 'bazi-visuals.css', 'bazi-premium.js', 'bazi-premium.css',
  'birth-time.js', 'qimen.js', 'deepseek-client.js']) {
  assert.equal(read(file), baseline(file), file + ' frozen');
}

const followReview = require('../../bazi-visuals.js').followReview;
const stamp = { birthKey: 'track2b-fixture', engineVersion: 'luck-outlook-20261128.18', deckSignature: '[]' };
const saved = { ...stamp, branch: 'A', source: 'manual' };
assert(followReview.validPreference(saved, stamp));
assert(!followReview.validPreference(saved, { ...stamp, engineVersion: 'luck-outlook-20261128.19' }));

function checkSynthetic() {
  const experiment = section(source, '          function active(ctx){', '\n        });\n      });\n    }\n    // 刃禄');
  const newFacts = source.split('\n').find(line => line.startsWith('    function newFacts(a,b)'));
  assert(newFacts);
  const difference = section(source, '    function difference(level,id,subject,a,b,sign){', '    function flow(ctx,chains){');
  const continuity = section(source, '    if(!direction&&!decisive&&!unsupported){', '    var review=Object.assign({},legacy.review,');
  const branch = vm.compileFunction([
    'const checked=[], rows=independent.slice();',
    'let direction=null, selected=[]; const decisive=false, unsupported=false;',
    'const add=(level,rule,side,subject,a,b)=>rows.push({rule,side,subject,a,b});',
    'const bookRoleChanges=(level,subject,a,b)=>add(level,"split","negative",subject,a,b);',
    'const element=(ctx,wx)=>wx===from?ctx.source:ctx.target;',
    'const allowed=(ctx,actor)=>ctx.kind!=="after"||(!blockGroup&&(!actor||!actor.blocked));',
    newFacts,
    'const flow=(ctx)=>ctx.edges, stepFacts=(steps)=>steps;',
    'const physicalKey=(ctx,actor)=>actor.stopped?"stopped":actor.id;',
    'const ordinarySupportStopped=(key)=>key==="stopped", provenY5Role=(ctx,f)=>!!f.proven;',
    'const actors=(ctx,wx)=>ctx.edges.map(e=>e.right), roleFunctions=()=>[],controlAffectedRole=()=>false;',
    'const useful={decision:{elements:[{element:wx,riskEntries:[{status:risk?"effective":"reference"}]}]}};',
    'const level=4, chains=[], special=false, analysis={};',
    difference, experiment,
    continuity,
    'return {checked,rows,selected};'
  ].join('\n'), [
    'before','after','from','wx','sign','action','annualOwnership','splitRole','dynamicUse',
    'separateRoles','risk','blockGroup','independent'
  ]);
  const edge = (from, to, action = '生', options = {}) => ({
    key: from + '>' + action + '>' + to, text: from + action + to, left: { id: from },
    right: { id: to, god: '比肩', ...options }
  });
  const same = edge('hour:甲', 'day:未藏乙');
  const extra = edge('hour:甲', 'month:卯藏乙');
  const group = (...powers) => ({ present: true, uncertain: true, usable: true,
    roots: powers.map(rootPower => ({ rootPower })), internal: [] });
  const normal = { ...group(), uncertain: false };
  const result = ({
    edges = [same], original = [same], leading = group(0.7), target = normal, annual = true,
    split = false, sign = 1, action = '生', risk = true, blockGroup = false,
    independent = [], transformed = []
  } = {}) => branch(
    { kind: 'before', source: normal, target: normal, edges: original },
    { kind: 'after', source: leading, target, edges, profiles: { 比肩: { branchEntries: transformed } } },
    '水', '木', sign, action, annual, split, true, false, risk, blockGroup, independent
  );
  const rows = options => result(options)?.rows || [];
  assert.deepEqual(rows(), [], 'all exact old edges survive');
  assert(rows({ edges: [edge('year:甲', 'day:未藏乙')] }).length, 'same recipient, different actor');
  assert(rows({ edges: [edge('hour:甲', 'hour:未藏乙')] }).length, 'same actor, different recipient');
  assert(rows({ edges: [edge('hour:甲', 'day:未藏乙', '制')] }).length, 'different action');
  assert.equal(rows({ original: [same, extra] })[0].a.length, 2, 'partial true loss retains the whole original entry');
  assert(rows({ leading: group(0.48) }).length);
  assert(!rows({ leading: group(0.11, 0.39) }).length);
  assert(!rows({ leading: group(0.74) }).length);
  assert(rows({ leading: { ...group(0.74), usable: false } }).length);
  assert(rows({ leading: { ...group(0.74), present: false } }).length);
  assert(rows({ target: { ...normal, present: false } }).length);
  assert(rows({ target: group(0.48) }).length, 'both uncertain sides must qualify');
  assert(rows({ blockGroup: true }).length);
  const limited = '未见可用通关或其他未损根，作用是否足够待核';
  for (const type of ['盖头','截脚']) {
    assert(rows({ leading: { ...group(0.74), internal: ['已解', type + '，' + limited] } }).length);
    for (const solved of ['有透清通根之火承接，继续核对主链', '另有未损根，保留内部制约而不定整运凶']) {
      assert(!rows({ leading: { ...group(0.74), internal: [type + '，' + solved] } }).length);
    }
  }
  assert(rows({ edges: [edge('hour:甲', 'day:未藏乙', '生', { blocked: true })] }).length, 'per-recipient allowed');
  assert(rows({ edges: [edge('hour:甲', 'day:未藏乙', '生', { stopped: true })] }).length, 'dynamic retain');
  assert(rows({ annual: false }).length, 'annual ownership only');
  const split = rows({ split: true, original: [{ ...same, proven: true }] })[0];
  assert.equal(split.rule, 'split');
  assert.equal(split.a.length, 1, 'split path retains the original action');
  const ctl = edge('hour:庚','day:未藏乙','制');
  const controlsAvoid = { original: [ctl], edges: [], sign: -1, action: '制' };
  assert.equal(rows(controlsAvoid)[0].side, 'negative');
  assert(!rows({ ...controlsAvoid, risk: false }).length, 'control requires effective adverse risk');
  assert(!rows({ ...controlsAvoid, transformed: [{ ...ctl.right, transformedAway: true }] }).length, 'transformed actor follows old exclusion');
  assert.equal(rows({ sign: -1, edges: [] })[0].side, 'positive');
  const independent = [{ rule: 'Y5-role-root', side: 'negative', contribution: 1 }];
  assert.deepEqual(rows({ sign: -1, independent }), independent, 'suppress fake relief, retain independent paid evidence');
  const empty = result();
  assert.deepEqual(empty.checked.map(x => [x.before, x.after]), [[[], []]]);
  assert.deepEqual(empty.selected, [], 'empty arrays cannot become Y7 continuity');
}
checkSynthetic();
console.log('PASS Track 2B synthetic endpoints, gates, four-quadrant isolation and Y7');

const fixedPaid = {
  '#31/1995': [null, 0.5], '#31/1999': [-1.5, -0.5], '#31/2000': [-1.5, -0.5],
  '#31/2001': [0.5, 1.5], '#31/2003': [4.5, 5.5], '#31/2004': [null, 0.5],
  '#31/2005': [null, 0.5], '#31/2006': [0, 1], '#31/2007': [null, null],
  '#60/1966': [0, 1], '#67/1956': [0, 1], '#71/1954': [-1, 0],
  '#71/1966': [1, 2], '#84/2015': [null, 0]
};
const rejected = 'no-verified-temporal-action', duplicate = 'duplicate-cause';
const zeroRows = {
  '#22/1993': ['水生喜用木', 'negative', rejected, [0]],
  '#72/2023': ['火生喜用土', 'negative', rejected, [1]],
  '#72/2035': ['火生喜用土', 'negative', rejected, [1, 3]],
  '#104/1992': ['水生忌木', 'positive', duplicate, [0]],
  '#104/1995': ['水生忌木', 'positive', duplicate, [0]],
  '#104/2000': ['水生忌木', 'positive', duplicate, [0, 1, 2]],
  '#104/2001': ['水生忌木', 'positive', duplicate, [0, 1, 2]],
  '#104/2006': ['水生忌木', 'positive', duplicate, [0]],
  '#104/2007': ['水生忌木', 'positive', duplicate, [0, 1, 2]],
  '#104/2008': ['水生忌木', 'positive', duplicate, [0]],
  '秦畅/2083': ['火生喜用土', 'negative', rejected, [1]]
};
const old = load(withLiveLedger(baseline('bazi-engine.js')));
const prior = load(withLiveLedger(priorSource));
const live = load(withLiveLedger(source));
const E = live.BaziEngine;
const pairs = [[0, 1], [1, 2], [0, 2]];
const methods = ['ranges', 'paid', 'full', 'newPending', 'resolved', 'flips'];
const stats = pairs.map(() => Object.fromEntries(['fixed', 'real'].map(cohort => [
  cohort, Object.fromEntries(methods.map(method => [method, []]))
])));
const counts = { years: 0, frozen: 0, fake: 0, wolf: 0, special: 0 };
const severe = { fixed: [0, 0], real: [0, 0] };

function verifyChanges(key, before, after) {
  if (Object.hasOwn(fixedPaid, key)) {
    assert.deepEqual([before.effectiveRange.guaranteed, after.effectiveRange.guaranteed], fixedPaid[key], key);
    for (const [index, a] of before.scenarios.entries()) {
      const b = after.scenarios[index];
      const task = key.startsWith('#31/') ? '水生喜用木' : key.startsWith('#67/') ? '金生喜用水' : '木生喜用火';
      const claimed = row => row.ruleId === 'Y5-role-action' && row.taskId === task && row.side === 'negative' && row.contribution === 1;
      assert(a.ledger.some(claimed) && !b.ledger.some(claimed), key + ' exact scenario loss withdrawn');
      equal(a.ledger.filter(r => r.contribution && !claimed(r)).map(entry), b.ledger.filter(r => r.contribution).map(entry),
        key + ' independent paid rows survive');
      assert.equal(b.B, a.B + 1, key + ' raw B score');
    }
    if (key === '#31/2007') {
      assert(before.effectiveRange.pending && after.effectiveRange.pending);
      equal(after.scenarios.map(s => s.B), [-1, 1, 3], key + ' no forced closure');
    }
  }
  if (Object.hasOwn(zeroRows, key)) {
    const [task, side, exclusion, scenarios] = zeroRows[key];
    for (const [index, a] of before.scenarios.entries()) {
      const b = after.scenarios[index];
      const removed = r => r.ruleId === 'Y5-role-action' && r.taskId === task &&
        r.side === side && r.contribution === 0 && r.exclusion === exclusion;
      assert.equal(b.ledger.filter(removed).length, 0, key + ' removed zero contribution');
      assert.equal(a.ledger.filter(removed).length, Number(scenarios.includes(index)), key + ' exact zero row scenario');
      equal(a.ledger.filter(r => !removed(r)).map(entry), b.ledger.map(entry), key + ' zero-only delta');
    }
    equal(before.scenarios.map(s => s.B), after.scenarios.map(s => s.B), key + ' unchanged raw B');
  }
}

function compare(label, input, span, cohort) {
  const chart = profile(input);
  const natal = E.analyzePattern(chart);
  const first = E.luckStartInfo(chart).startYear, month = cycle.indexOf(chart.pillars.month), dir = E.luckDirection(chart);
  let previous = null;
  for (let i = 0; i < span; i++) {
    const luck = cycle[(month + dir * (i + 1) + 60) % 60];
    const years = Array.from({ length: 10 }, (_, j) => {
      const year = first + i * 10 + j, luckGz = j ? luck : previous;
      return { year, gz: E.getFlowYearGZ(year), previous: luckGz && { year: year - 1, gz: E.getFlowYearGZ(year - 1), luckGz } };
    });
    const periods = [old, prior, live].map(c => c.BaziEngine.evaluateLuckOutlook(chart, luck, previous, years));
    for (const field of ['natal', 'previous', 'wealth']) {
      for (const p of periods.slice(1)) equal(periods[0][field], p[field], label + ' ' + luck + ' ' + field);
    }
    for (let j = 0; j < years.length; j++) {
      const rows = periods.map(p => p.years[j]), [a, b, c] = rows, key = label + '/' + c.year;
      counts.years++;
      for (const field of ['increment', 'previousYear', 'wealth', 'wealthRange', 'fakeFollow']) {
        for (const row of [b, c]) equal(a[field], row[field], key + ' ' + field);
      }
      for (const row of [b, c]) {
        equal(wealthScenes(a), wealthScenes(row), key + ' scenario W');
        equal(a.scenarios.map(sceneKey), row.scenarios.map(sceneKey), key + ' scenario identity');
        for (const field of ['beforeTasks', 'afterTasks']) {
          equal(a.scenarios.map(s => s.review[field]), row.scenarios.map(s => s.review[field]), key + ' ' + field);
        }
      }
      [old, prior, live].forEach((engine, index) => checkWealthFormula(engine, rows[index], key));
      checkLiveLedger(c, key);
      if (!b.scenarios.some(s => s.review.annualOwnership)) {
        for (const row of [a, b]) equal(row, c, key + ' frozen annual output');
        counts.frozen++;
        counts.fake += Number(!!b.fakeFollow && label !== '狼王');
        counts.wolf += Number(label === '狼王');
        counts.special += Number(!!natal.specialPatternQualification || label === '#5' && [2039, 2049].includes(c.year));
      }
      severe[cohort][0] += Number(b.effectiveRange.guaranteed <= -5);
      severe[cohort][1] += Number(c.effectiveRange.guaranteed <= -5);
      const paid = rows.map(row => JSON.stringify(ledger(row, true)));
      const full = rows.map(row => JSON.stringify(ledger(row, false)));
      for (const [index, [l, r]] of pairs.entries()) {
        const acc = stats[index][cohort], x = rows[l].effectiveRange, y = rows[r].effectiveRange;
        if (JSON.stringify(x) !== JSON.stringify(y)) acc.ranges.push(key);
        if (paid[l] !== paid[r]) acc.paid.push(key);
        if (full[l] !== full[r]) acc.full.push(key);
        if (!x.pending && y.pending) acc.newPending.push(key);
        if (x.pending && !y.pending) acc.resolved.push(key);
        if (x.guaranteed * y.guaranteed < 0) acc.flips.push(key);
      }
      verifyChanges(key, b, c);
    }
    previous = luck;
  }
}

let natalCount = 0;
E.forEachLegalFourPillar((pillars, meta) => {
  if (meta.yearIndex < 2 || meta.dayIndex < 30 || meta.hourIndex !== meta.dayIndex % 4) return;
  const natal = E.analyzePattern({ pillars });
  for (const vmContext of [old, prior]) equal(vmContext.BaziEngine.analyzePattern({ pillars }), natal, meta.key + ' natal');
  natalCount++;
}, { yearCycleCount: 4, monthBranchCount: 12, dayCycleCount: 60, hourBranchCount: 4, validateUnique: false });
assert.equal(natalCount, 720);
forEachTrack2Sample(compare);
assert.deepEqual(counts, { years: 3300, frozen: 217, fake: 80, wolf: 100, special: 22 });
assert.deepEqual(severe, { fixed: [59, 59], real: [72, 72] });
const [track2a, track2b, cumulative] = stats;
const sorted = items => [...new Set(items)].sort();
const resolved = ['#31/1995', '#31/2004', '#31/2005', '#84/2015'];
for (const [cohort, fixed] of [['fixed', true], ['real', false]]) {
  const paid = fixed ? Object.keys(fixedPaid) : [];
  const full = paid.concat(Object.keys(zeroRows).filter(k => k.startsWith('#') === fixed));
  assert.deepEqual(sorted(track2b[cohort].ranges), sorted(paid), cohort + ' changed ranges');
  assert.deepEqual(sorted(track2b[cohort].paid), sorted(paid), cohort + ' paid ledger');
  assert.deepEqual(sorted(track2b[cohort].full), sorted(full), cohort + ' full ledger');
  assert.deepEqual(track2b[cohort].newPending, []);
  assert.deepEqual(track2b[cohort].flips, []);
  assert.deepEqual(sorted(track2b[cohort].resolved), fixed ? resolved : []);
  assert.deepEqual([track2a[cohort].ranges.length, track2a[cohort].paid.length, track2a[cohort].full.length],
    fixed ? [8, 10, 62] : [3, 11, 12]);
  for (const method of methods) {
    assert.deepEqual(sorted(cumulative[cohort][method]),
      sorted(track2a[cohort][method].concat(track2b[cohort][method])), cohort + ' cumulative ' + method);
  }
}
const summary = result => Object.fromEntries(Object.entries(result).map(([key, cohort]) => [
  key, Object.fromEntries(Object.entries(cohort).map(([field, list]) => [field, list.length]))
]));
console.log('PASS Track 2B exact changes and all frozen fields', JSON.stringify({
  baseline: snapshot ? 'signed .18 file' : 'self-contained .18 reconstruction',
  counts, severe, changes: summary(track2b), cumulative: summary(cumulative),
  paid: sorted(Object.keys(fixedPaid)), zeroOnly: sorted(Object.keys(zeroRows))
}));
