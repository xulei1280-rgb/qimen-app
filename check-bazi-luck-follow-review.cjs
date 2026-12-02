const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { load, cycle } = require('./check-bazi-luck-y5-roots.cjs');
const { followReview: review, computeAnnualLevel } = require('./bazi-visuals.js');

const read = name => fs.readFileSync(path.join(__dirname, name), 'utf8');
const atBaseline = (name, revision = '6a52b9e') => execFileSync('git', ['show', revision + ':' + name], {
  cwd: __dirname, encoding: 'utf8', maxBuffer: 4 * 1024 * 1024
});
const source = read('bazi-engine.js');
assert.equal(atBaseline('bazi-engine.js', '00b7ad4'), atBaseline('bazi-engine.js'),
  'V1 keeps the engine byte-for-byte apart from line endings');
const E = load(source).BaziEngine;
const currentYear = E.getFlowYearNumber({ year: 2026, month: 12, day: 2, hour: 12, minute: 0 });
assert.equal(currentYear, 2026);
assert.equal(E.getFlowYearNumber({ year: 2026, month: 2, day: 1, hour: 12, minute: 0 }), 2025);

const wolf = [1993, 11, 12, 2, 30, '男'];
const newborn = [2026, 2, 25, 22, 30, '男'];
const examples = new Map([
  [0, { input: wolf, count: 8, selection: [2008, 2010, 2014, 2020], holdout: 2022, missingW: 3 }],
  [9, { count: 8, selection: [1985, 1993, 1998, 2009], holdout: 2022, missingW: 3 }],
  [53, { count: 12, selection: [1974, 2000, 2003, 2021], holdout: 2022, missingW: 26 }],
  [73, { count: 3, selection: [], missingW: 0 }],
  [89, { count: 18, selection: [1980, 1998, 2009, 2021], holdout: 2024, missingW: 0 }]
]);
let seed = 20261126;
const draw = n => Math.floor((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) * n / 2 ** 32);
let specialInput;
for (let i = 1; i <= 116; i++) {
  const input = [1940 + draw(85), 1 + draw(12), 1 + draw(28), draw(24), draw(60), i % 2 ? '男' : '女'];
  if (examples.has(i)) examples.get(i).input = input;
  if (i === 116) specialInput = input;
}

function inputArgs([year, month, day, hour, minute, gender], person = '回归样本', useTrueSolar = false,
  location = { name: '北京', lng: 116.4074, lat: 39.9042 }) {
  return { input: { year, month, day, hour, minute }, gender, person, useTrueSolar, location };
}

function getYears(input) {
  const p = E.createBaziProfile(inputArgs(input));
  const start = E.luckStartInfo(p).startYear, month = cycle.indexOf(p.pillars.month), direction = E.luckDirection(p);
  return Array.from({ length: 10 }, (_, i) => {
    const gz = cycle[(month + direction * (i + 1) + 60) % 60], startYear = start + i * 10;
    const prior = i ? cycle[(month + direction * i + 60) % 60] : null;
    const years = Array.from({ length: 10 }, (_, j) => ({ year: startYear + j, gz: E.getFlowYearGZ(startYear + j) }));
    const outlook = E.evaluateLuckOutlook(p, gz, prior, years);
    return Array.from(outlook.years, y => ({
      y: y.year, decade: { startYear, gz }, available: y.annual.amplitude.available,
      annual: y.annual,
      fakeFollow: y.fakeFollow, wealthMerge: y.wealthMerge, followScenarios: y.scenarios, lines: { resPro: [] }
    }));
  }).flat();
}

const trend = (net, positive = 0, negative = 0) =>
  computeAnnualLevel({ direction: 'mixed', amplitude: { net, positive, negative, available: true } });

for (const [id, fixture] of examples) {
  const years = fixture.years = getYears(fixture.input);
  assert.equal(years.length, 100);
  const pool = fixture.pool = review.questionPool(years, currentYear, fixture.input[0]);
  const deck = fixture.deck = review.lockQuestions(pool);
  assert.equal(pool.length, fixture.count, '#' + id + ' pool');
  assert.deepEqual(deck.filter(q => q.role === 'selection').map(q => q.year), fixture.selection);
  assert.deepEqual(deck.filter(q => q.role === 'holdout').map(q => q.year), fixture.holdout ? [fixture.holdout] : []);
  assert(pool.every(q => q.age >= 12));
  assert.equal(review.signature(review.lockQuestions(pool.slice().reverse())), review.signature(deck));
  assert(Object.isFrozen(deck) && deck.every(Object.isFrozen));
  assert.equal(years.filter(y => y.wealthMerge.missingW.length === 1).length, fixture.missingW);
  for (const year of years) {
    assert.equal(review.projectYear(year, 'dual'), year);
    for (const branch of ['A', 'B']) {
      const view = review.projectYear(year, branch);
      const route = year.wealthMerge.byBranch[branch];
      assert.equal(view.route, route);
      assert.equal(view.otherRoute, year.wealthMerge.byBranch[branch === 'A' ? 'B' : 'A']);
      assert.equal(view.available, !route.effective.pending && Number.isFinite(route.effective.guaranteed));
      assert.equal(view.net, view.available ? route.effective.guaranteed : null);
      assert.equal(view.annualImpulse, view.available ? trend(view.net).level : null);
      assert.equal(view.originalPending, !year.available);
      assert(view.branchScenarios.length && view.branchScenarios.every(s => s.branch === branch && year.followScenarios.includes(s) && Array.isArray(s.ledger)));
    }
  }
}

const { pool, deck, years } = examples.get(0);
for (const year of [2016, 2017]) {
  const row = years.find(y => y.y === year);
  const original = computeAnnualLevel(row.annual);
  for (const branch of ['A', 'B']) {
    const view = review.projectYear(row, branch);
    assert.equal(view.net, 3);
    assert.equal(view.annualImpulse, original.level);
    assert(view.bandUp > 0);
  }
}
const routed = years.find(y => y.y === 2008);
assert.equal(review.projectYear(routed, 'A').annualImpulse.toFixed(2), '-1.92');
const tied = {
  ...routed,
  wealthMerge: { ...routed.wealthMerge, byBranch: { ...routed.wealthMerge.byBranch,
    A: { effective: { guaranteed: 3, direction: 'positive' } }
  } },
  followScenarios: [[2, 4, 4, 2], [2.5, 2, 5, 2.5]].map(([B, W, positive, negative]) => ({
    B, W, appliedTotal: 3, branch: 'A',
    ledger: [{ side: 'positive', contribution: positive }, { side: 'negative', contribution: negative }]
  }))
};
const tiedView = review.projectYear(tied, 'A'), tiedExpected = trend(3, 5.5, 2.5);
assert.deepEqual([tiedView.bandUp, tiedView.bandDown], [tiedExpected.bandUp, tiedExpected.bandDown]);
const skipped = { ...tied, followScenarios: [{
  B: 3, W: 8, appliedTotal: 3, branch: 'A',
  ledger: [{ side: 'positive', contribution: 5 }, { side: 'negative', contribution: 2 }]
}] };
const skippedView = review.projectYear(skipped, 'A'), skippedExpected = trend(3, 5, 2);
assert.deepEqual([skippedView.bandUp, skippedView.bandDown], [skippedExpected.bandUp, skippedExpected.bandDown]);
assert.deepEqual(pool.map(q => q.year), [2008, 2010, 2011, 2013, 2014, 2018, 2020, 2022]);
const younger = examples.get(73);
assert.deepEqual(younger.pool.map(q => q.year), [2017, 2020, 2021]);
assert.equal(new Set(younger.pool.map(q => q.decadeKey)).size, 1);
assert.deepEqual(younger.deck, []);
const ageBoundary = review.questionPool([years.find(y => y.y === 2008), years.find(y => y.y === 2010)], 2026, 1997);
assert.deepEqual(ageBoundary.map(q => [q.year, q.age]), [[2008, 12], [2010, 14]]);
assert.deepEqual(review.questionPool([years.find(y => y.y === 2008)], 2026, 1998), []);
const babyYears = getYears(newborn);
assert.equal(babyYears[0].decade.startYear, 2029);
assert(babyYears.every(year => review.eligible(year.fakeFollow) && year.fakeFollow.type === '假从杀'));
const babyPool = review.questionPool(babyYears, currentYear, newborn[0]);
assert.deepEqual(babyPool, []);
assert.deepEqual(review.lockQuestions(babyPool), []);
assert.deepEqual(deck.slice().sort((a, b) => a.year - b.year).map(q => q.upMapsTo), ['B', 'B', 'A', 'B', 'B']);
assert(pool.every(q => q.year < currentYear));
assert(!review.questionPool(years, 2022, 1993).some(q => q.year === 2022));
assert.deepEqual(review.lockQuestions(pool.slice(0, 2)), []);
assert.deepEqual(review.lockQuestions(pool.filter(q => q.decadeGz === '辛酉')), []);
for (const status of ['资格未决', '排除']) {
  assert.equal(review.eligible({ status, type: '假从势' }), false);
  assert.deepEqual(review.questionPool([{ ...years.find(y => y.y === 2008), fakeFollow: { status, type: '假从势' } }], 2026, 1993), []);
}
assert.equal(review.eligible({ status: '入围', type: null }), false);
const fallback = examples.get(53).years.find(y => y.y === 2021);
assert.deepEqual(Array.from(fallback.wealthMerge.missingW), ['A']);
assert(examples.get(53).deck.some(q => q.year === 2021));
assert.equal(review.projectYear(fallback, 'A').net, fallback.wealthMerge.byBranch.A.B.guaranteed);
for (const [year, branch, reason] of [[2025, 'A', /跨零/], [2051, 'B', /缺证/]]) {
  const view = review.projectYear(years.find(y => y.y === year), branch);
  assert.equal(view.available, false);
  assert.match(review.yearSummary(view).join(' '), reason);
  assert.match(review.yearSummary(view).join(' '), /原综合待判/);
}

const supportingB = { 2008: 'up', 2010: 'neutral', 2014: 'skip', 2020: 'up', 2022: 'up' };
const judge = (answers, reason, branch = null) => assert.deepEqual(review.judge(deck, answers), { branch, reason });
judge(supportingB, 'matched', 'B');
judge({ 2008: 'up', 2010: 'up', 2022: 'up' }, 'same-decade');
judge({ ...supportingB, 2020: 'neutral' }, 'insufficient');
judge({ ...supportingB, 2014: 'down' }, 'matched', 'B');
judge({ ...supportingB, 2014: 'up' }, 'conflict');
for (const answer of ['neutral', 'skip', 'down', undefined]) judge({ ...supportingB, 2022: answer }, 'holdout');
for (const answer of Object.keys(review.options)) {
  judge(Object.fromEntries(deck.map(q => [q.year, answer])), ['up', 'down'].includes(answer) ? 'conflict' : 'insufficient');
}
console.log('follow review: five exact pools, four unchanged decks, #73 and newborn empty decks, 32 asymmetric W years, source and answer matrix ok');

async function checkBrowser() {
  const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
  const http = require('node:http');
  const server = http.createServer((req, res) => {
    const file = path.resolve(__dirname, '.' + new URL(req.url, 'http://localhost').pathname);
    const type = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html' }[path.extname(file)];
    if (!type || !file.startsWith(__dirname + path.sep)) { res.writeHead(404).end(); return; }
    fs.readFile(file, (error, content) => {
      if (error) { res.writeHead(404).end(); return; }
      res.writeHead(200, { 'content-type': type }).end(content);
    });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  let browser;
  try {
    browser = await chromium.launch({ channel: process.env.PW_CHANNEL || undefined });
    const url = 'http://127.0.0.1:' + server.address().port + '/bazi.html';
    const storageKey = 'bazi_follow_review_v1';
    const errors = [];
    const renderChart = (page, input, name, solar, location) =>
      page.evaluate(args => {
        resetLuckSelection();
        renderBazi(BaziEngine.createBaziProfile(args));
        showBaziResult();
        switchBaziView('luck');
      }, inputArgs(input, name, solar, location));
    const openChart = async (page, input = wolf, name = '狼王', solar = false, location) => {
      await renderChart(page, input, name, solar, location);
      try {
        await page.locator('#baziFollowGate, #bzvLuckMainSvg').waitFor({ timeout: 12000 });
      } catch (error) {
        const reason = await page.evaluate(() => {
          const chart = document.getElementById('baziLuckVisual');
          try { BaziVisuals.renderLuckSection(chart, currentBazi); return chart?.innerText; }
          catch (failure) { return failure.stack; }
        });
        throw new Error('Chart ' + input.join('/') + ': ' + reason, { cause: error });
      }
    };
    const selectYear = (page, year) => page.evaluate(year => {
      const rows = getLuckData(currentBazi).rows;
      const index = rows.findIndex(row => row.startYear <= year && year < row.startYear + 10);
      selectLuckYear(index, year - rows[index].startYear);
    }, year);
    const go = async (page) => {
      await page.clock.setFixedTime(new Date(2026, 11, 2, 12));
      await page.goto(url);
    };
    const selected = page => page.locator('#baziFollowToolbar').evaluate(toolbar =>
      toolbar.querySelector('[aria-pressed="true"]')?.dataset.followBranch ?? null);
    const choose = (page, branch) => page.locator(`[data-follow-branch="${branch}"]`).click();
    const start = page => page.getByRole('button', { name: '回顾问答', exact: true });
    const dialog = page => page.getByRole('dialog');
    const gate = page => page.locator('#baziFollowGate');
    const gateStart = page => gate(page).locator('[data-follow-gate-start]');
    const assertGate = async page => {
      assert.equal(await gate(page).count(), 1);
      assert.equal(await selected(page), null);
      assert.equal(await page.locator('#baziFollowToolbar [data-follow-branch][aria-pressed="false"]:not(.is-active)').count(), 3);
      assert.equal(await page.locator('#bzvLuckMainSvg, #bzvLuckDeltaSvg, .bzv-luck-footer, #bzvWealthDetail, #bzvAmplitudeDetail, #bzvComparePanel, #bzvFollowSummary').count(), 0);
      assert.equal(await page.locator('.bzv-toolbar .bzv-luck-controls > #baziFollowToolbar + .bzv-switch-help > #bzvWickBtn').count(), 1);
      assert(await gate(page).evaluate(el => {
        const box = el.getBoundingClientRect(), body = el.parentElement.getBoundingClientRect();
        return Math.abs((box.left + box.right) / 2 - (body.left + body.right) / 2) < 2 &&
          el.scrollWidth <= el.clientWidth && document.documentElement.scrollWidth <= innerWidth &&
          [...el.querySelectorAll('button')].every(btn => btn.getBoundingClientRect().height >= 44);
      }));
    };
    const impulse = (page, year) => page.locator(`#bzvLuckDeltaSvg [data-year-bar="${year}"]`).getAttribute('data-annual-impulse');

    for (const width of [1440, 390]) {
      const mobile = width === 390;
      const page = await browser.newPage({ viewport: { width, height: 900 }, hasTouch: mobile, isMobile: mobile });
      page.on('pageerror', error => errors.push(error.message));
      await go(page);
      await openChart(page);
      await assertGate(page);
      assert(await page.evaluate(mobile => {
        const toolbar = document.querySelector('#baziLuckVisual .bzv-toolbar #baziFollowToolbar');
        const wick = document.getElementById('bzvWickBtn');
        if (!toolbar || !wick) return false;
        const precedes = Boolean(toolbar.compareDocumentPosition(wick) & Node.DOCUMENT_POSITION_FOLLOWING);
        if (mobile) return precedes && document.documentElement.scrollWidth <= window.innerWidth + 1;
        return precedes && toolbar.getBoundingClientRect().right <= wick.getBoundingClientRect().left + 1;
      }, mobile));
      for (const selector of ['#bzvWickBtn', '#bzvFadeInBtn']) {
        const toggle = page.locator(selector);
        const initial = await toggle.getAttribute('aria-pressed');
        await toggle.click();
        assert.notEqual(await toggle.getAttribute('aria-pressed'), initial);
        await assertGate(page);
        await toggle.click();
        assert.equal(await toggle.getAttribute('aria-pressed'), initial);
      }
      if (mobile) await gateStart(page).tap(); else await gateStart(page).click();
      assert.equal(await dialog(page).getByRole('radio').count(), 20);
      assert.doesNotMatch(await dialog(page).innerText(), /留出|选线|A 路|B 路|已看过对照/);
      assert(await page.locator('#resultArea').evaluate(el => el.inert && el.getAttribute('aria-hidden') === 'true' &&
        getComputedStyle(el).visibility === 'hidden'));
      assert(await dialog(page).evaluate(el => el.clientWidth <= innerWidth && el.scrollWidth <= el.clientWidth));
      assert.equal(await page.getByRole('button', { name: 'A 路·常格扶抑' }).count(), 0);
      const cdp = await page.context().newCDPSession(page);
      const { nodes } = await cdp.send('Accessibility.getFullAXTree');
      const names = nodes.filter(node => !node.ignored).map(node => node.name?.value || '');
      assert(names.includes('明显变顺') && !names.some(name => /大运流年起伏走势图|常格扶抑|假从顺势|流年视角/.test(name)));
      for (let i = 0; i < 10; i++) {
        await page.keyboard.press('Tab');
        assert(await page.evaluate(() => !document.activeElement.closest('#resultArea')));
      }
      await page.keyboard.press('Escape');
      await dialog(page).waitFor({ state: 'detached' });
      await assertGate(page);
      assert(await gateStart(page).evaluate(el => document.activeElement === el));
      await gateStart(page).click();
      for (const [year, answer] of Object.entries(supportingB)) {
        const radio = dialog(page).locator(`input[name="${year}"][value="${answer}"]`);
        if (mobile) await radio.tap(); else await radio.check();
      }
      assert.doesNotMatch(await dialog(page).innerText(), /留出题|B 路/);
      await dialog(page).getByRole('button', { name: '提交核对' }).click();
      assert.match(await dialog(page).innerText(), /核对支持 B 路[\s\S]*2022 年 · 留出题/);
      assert.equal(await dialog(page).locator('[data-follow-pick]').count(), 3);
      assert.equal(await dialog(page).locator('[data-follow-pick="B"].bzv-btn-primary').count(), 1);
      assert.equal(await page.locator('#bzvLuckMainSvg').count(), 0);
      assert.equal(await page.evaluate(key => localStorage.getItem(key), storageKey), null);
      if (mobile) {
        await dialog(page).getByRole('button', { name: '关闭' }).tap();
        await dialog(page).waitFor({ state: 'detached' });
        await assertGate(page);
        assert.match(await gate(page).innerText(), /核对支持 B 路/);
        assert.equal(await gate(page).locator('[data-follow-gate-pick="B"].bzv-btn-primary').count(), 1);
        assert.equal(await gate(page).getByRole('button', { name: '重新回顾问答' }).count(), 1);
        await gate(page).locator('[data-follow-gate-pick="B"]').tap();
      } else {
        await dialog(page).locator('[data-follow-pick="B"]').click();
      }
      await dialog(page).waitFor({ state: 'detached' });
      assert.equal(await selected(page), 'B');
      assert(await page.locator('[data-follow-branch="B"]').evaluate(el => document.activeElement === el));
      assert.match(await page.locator('[data-follow-status]').innerText(), /按问答推荐/);
      assert.equal(await page.evaluate(key => Object.values(JSON.parse(localStorage.getItem(key)))[0].source, storageKey), 'auto');
      await page.reload();
      await openChart(page);
      assert.equal(await selected(page), 'B');
      assert.equal(await gate(page).count(), 0);
      const branchImpulse = await Promise.all([2016, 2017].map(year => impulse(page, year)));
      await start(page).click();
      assert.match(await dialog(page).innerText(), /已看过对照/);
      await dialog(page).getByRole('button', { name: '取消' }).click();
      await dialog(page).waitFor({ state: 'detached' });

      await selectYear(page, 2051);
      assert.equal(await page.locator('#bzvLuckDeltaSvg [data-pending-year="2051"]').count(), 1);
      assert.equal(await page.locator('#bzvLuckMainSvg [data-year-segment="2051"]').getAttribute('stroke-dasharray'), '3 2.5');
      assert.match(await page.locator('#bzvFollowSummary').innerText(), /原综合待判.*缺 B 证据/);
      await page.locator('#bzvInlineCompareBtn').click();
      const compared2051 = page.locator('#bzvComparePanel .bzv-compare-col').filter({ hasText: /2051/ });
      assert.match(await compared2051.innerText(), /单路待判原因.*缺基础 B/);
      assert.doesNotMatch(await compared2051.innerText(), /整体待判原因/);
      await choose(page, 'A');
      assert.deepEqual(await Promise.all([2016, 2017].map(year => impulse(page, year))), branchImpulse);
      assert.match(await compared2051.innerText(), /原综合待判.*缺 B 证据/);
      assert.doesNotMatch(await compared2051.innerText(), /单路待判原因/);
      await page.locator('#bzvCompareCloseBtn').click();
      assert.equal(await page.locator('#bzvLuckMainSvg [data-orig-pending-year="2051"]').count(), 1);
      await selectYear(page, 2025);
      assert.equal(await page.locator('#bzvLuckMainSvg [data-pending-year="2025"]').count(), 1);
      assert.match(await page.locator('[data-follow-year="A:2025"]').innerText(), /原综合待判[\s\S]*当前视角[\s\S]*另一路/);
      assert.match(await page.locator('#bzvFollowSummary').innerText(), /跨零/);
      assert.match(await page.locator('#bzvAmplitudeDetail').textContent(), /原综合待判[\s\S]*情景/);
      if (!mobile) {
        await page.locator('#bzvLuckMainSvg').evaluate(svg => svg._bzvCtx.syncHoverUI(svg._bzvCtx.flatYears.findIndex(y => y.y === 2025)));
        assert.match(await page.locator('#bzvLuckTooltip').innerText(), /原综合待判/);
      }
      await choose(page, 'dual');
      assert.deepEqual(await Promise.all([2016, 2017].map(year => impulse(page, year))), branchImpulse);
      assert.equal(await page.locator('#bzvFollowSummary').count(), 0);
      await page.close();
    }

    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.on('pageerror', error => errors.push(error.message));
    await go(page);
    await openChart(page);
    await assertGate(page);
    await selectYear(page, 2008);
    const collapsed = page.locator('details[data-follow-year="dual:2008"]');
    assert.equal(await collapsed.getAttribute('open'), null);
    await collapsed.locator('summary').click();
    await start(page).click();
    assert.match(await dialog(page).innerText(), /已看过对照/);
    for (const [year, answer] of Object.entries(supportingB)) {
      await dialog(page).locator(`input[name="${year}"][value="${answer}"]`).check();
    }
    await dialog(page).getByRole('button', { name: '提交核对' }).click();
    assert.match(await dialog(page).innerText(), /仅供复核参考/);
    assert.equal(await dialog(page).locator('[data-follow-pick].bzv-btn-primary').count(), 0);
    await dialog(page).getByRole('button', { name: '关闭' }).click();
    await dialog(page).waitFor({ state: 'detached' });
    await assertGate(page);
    assert.equal(await gate(page).locator('[data-follow-gate-pick].bzv-btn-primary').count(), 0);
    await page.reload();
    await openChart(page);
    await start(page).click();
    assert.match(await dialog(page).innerText(), /已看过对照/);
    await page.keyboard.press('Escape');
    await dialog(page).waitFor({ state: 'detached' });
    await choose(page, 'A');
    assert.equal(await selected(page), 'A');
    assert.equal(await gate(page).count(), 0);
    await openChart(page, wolf, '改名狼王');
    assert.equal(await selected(page), 'A');
    assert.match(await page.locator('[data-follow-status]').innerText(), /手动切换/);
    for (const id of [9, 53, 73, 89, 2026]) {
      await openChart(page, id === 2026 ? newborn : examples.get(id).input, '样盘');
      await assertGate(page);
      if (id === 73 || id === 2026) {
        assert(await start(page).isDisabled());
        assert.equal(await gateStart(page).count(), 0);
        assert.match(await gate(page).innerText(), id === 73 ? /仅落在一步大运内/ : /当前年龄尚小/);
        assert.deepEqual(await gate(page).locator('[data-follow-gate-pick].bzv-btn-primary').evaluateAll(buttons =>
          buttons.map(btn => btn.dataset.followGatePick)), ['A', 'B']);
        await gate(page).locator('[data-follow-gate-pick="A"]').click();
        assert.equal(await selected(page), 'A');
        assert.equal(await page.locator('#bzvLuckMainSvg').count(), 1);
        continue;
      }
      await start(page).click();
      assert.equal(await dialog(page).getByRole('radio').count(), 20);
      if (id === 9) {
        await dialog(page).getByRole('button', { name: '提交核对' }).click();
        assert.equal(await dialog(page).locator('[data-follow-pick="dual"].bzv-btn-primary').count(), 1);
        assert.equal(await page.locator('#bzvLuckMainSvg').count(), 0);
        await dialog(page).locator('[data-follow-pick="dual"]').click();
        await dialog(page).waitFor({ state: 'detached' });
        assert.equal(await selected(page), 'dual');
        assert.match(await page.locator('[data-follow-status]').innerText(), /手动切换/);
        continue;
      }
      await page.keyboard.press('Escape');
      await dialog(page).waitFor({ state: 'detached' });
    }
    await openChart(page, [1994, 7, 29, 10, 0, '女'], '改名狼王');
    assert.equal(await page.locator('#baziFollowToolbar').count(), 0);

    const baseline = await browser.newPage();
    await baseline.route(url, route => route.fulfill({ contentType: 'text/html', body: atBaseline('bazi.html') }));
    await baseline.route('**/bazi-visuals.js?v=20261127.1', route => route.fulfill({
      contentType: 'text/javascript', body: atBaseline('bazi-visuals.js')
    }));
    await go(baseline);
    for (const chartPage of [baseline, page]) {
      await renderChart(chartPage, specialInput, '真特殊格对照', false);
      const chart = chartPage.locator('#baziLuckVisual');
      await chart.locator('#bzvLuckMainSvg, [data-bzv-luck-retry]').waitFor();
      assert.equal(await chartPage.locator('#baziFollowToolbar').count(), 0);
    }
    assert.equal(await page.locator('#baziLuckVisual').innerText(), await baseline.locator('#baziLuckVisual').innerText());
    await baseline.close();

    const undecided = await browser.newPage();
    await go(undecided);
    await undecided.evaluate(() => {
      const original = BaziEngine.evaluateLuckOutlook;
      BaziEngine.evaluateLuckOutlook = (...args) => {
        const outlook = original(...args);
        for (const year of outlook.years) {
          if (year.fakeFollow) year.fakeFollow = { status: '资格未决', type: null };
        }
        return outlook;
      };
    });
    await openChart(undecided);
    assert.equal(await undecided.locator('#baziFollowToolbar').count(), 0);
    assert.equal(await undecided.locator('[data-follow-year], [data-orig-pending-year]').count(), 0);
    await undecided.close();

    await openChart(page);
    assert.equal(await selected(page), 'A');
    const target = examples.get(9).input;
    await openChart(page, target, '已有视角');
    await choose(page, 'B');
    const targetKey = await page.evaluate(() => baziChartFingerprint(currentBazi, false));
    const storedTarget = () => page.evaluate(({ key, birthKey }) => JSON.parse(localStorage.getItem(key))[birthKey],
      { key: storageKey, birthKey: targetKey });
    const targetView = await storedTarget();
    const buildTarget = async (edit) => {
      await openChart(page);
      assert.equal(await selected(page), 'A');
      await page.evaluate(({ args, edit }) => {
        if (edit) editCurrentBaziInput();
        else showBaziHome('form');
        fillBaziFormFromData(BaziEngine.createBaziProfile(args));
        document.getElementById('autoSaveBuild').checked = false;
      }, { args: inputArgs(target, '已有视角'), edit });
      await page.locator('#btnBuild').click();
      await page.locator('[data-view="luck"]').click();
      await page.locator('#baziFollowGate, #bzvLuckMainSvg').waitFor();
      assert.equal(await page.evaluate(() => baziChartFingerprint(currentBazi, false)), targetKey);
      assert.deepEqual(await storedTarget(), targetView);
    };
    await buildTarget(false);
    assert.equal(await selected(page), 'B');
    assert.doesNotMatch(await page.locator('[data-follow-status]').innerText(), /视角已失效/);
    await buildTarget(true);
    await assertGate(page);
    assert.match(await gate(page).innerText(), /视角已失效/);
    await buildTarget(false);
    assert.equal(await selected(page), 'B');

    await openChart(page, [1985, 1, 1, 2, 15, '男'], '真太阳时跨年', true, { name: '喀什', lng: 75.9898, lat: 39.4704 });
    assert.deepEqual(await page.evaluate(() => [currentBazi.time.input.year, currentBazi.time.used.year]), [1985, 1984]);
    await choose(page, 'dual');
    await selectYear(page, 1999);
    assert.match(await page.locator('#bzvStepperLabel').innerText(), /1999.*16岁/);
    await start(page).click();
    assert.match(await dialog(page).locator('legend').first().innerText(), /1999 年 · 虚岁 16/);
    assert.doesNotMatch(await dialog(page).innerText(), /2002 年/);
    await page.keyboard.press('Escape');
    await dialog(page).waitFor({ state: 'detached' });

    await openChart(page, wolf, '狼王', true);
    await assertGate(page);
    await openChart(page);
    assert.equal(await page.evaluate(() => {
      editCurrentBaziInput();
      document.getElementById('birthMinute').value = '29';
      document.getElementById('autoSaveBuild').checked = false;
      if (!buildBazi()) return null;
      switchBaziView('luck');
      return currentBazi.time.input.minute;
    }), 29);
    await gate(page).waitFor();
    await assertGate(page);
    assert.match(await gate(page).innerText(), /视角已失效/);
    const goodRaw = await page.evaluate(key => localStorage.getItem(key), storageKey);
    assert(!goodRaw.includes('明显变顺') && !goodRaw.includes('选线题'));
    for (const changed of ['engineVersion', 'deckSignature', 'birthKey', 'malformed']) {
      await page.evaluate(({ key, goodRaw, changed }) => {
        const saved = JSON.parse(goodRaw);
        if (changed !== 'malformed') Object.values(saved)[0][changed] = 'invalid';
        localStorage.setItem(key, changed === 'malformed' ? '{bad json' : JSON.stringify(saved));
      }, { key: storageKey, goodRaw, changed });
      await go(page);
      await openChart(page);
      await assertGate(page);
      assert.match(await gate(page).innerText(), /视角已失效/);
    }
    await page.addInitScript(key => {
      for (const method of ['getItem', 'setItem']) {
        const original = Storage.prototype[method];
        Storage.prototype[method] = function(storageKey, ...args) {
          if (storageKey === key) throw new Error('blocked storage');
          return original.call(this, storageKey, ...args);
        };
      }
    }, storageKey);
    await go(page);
    await openChart(page);
    await assertGate(page);
    await choose(page, 'B');
    await openChart(page, wolf, '内存视角');
    assert.equal(await selected(page), 'B');
    assert.deepEqual(errors, []);
    console.log('follow review browser: 1440px mouse and 390px touch, first-use gate, explicit route selection, Tab/AX isolation and storage ok');
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
}

if (process.argv.includes('--browser')) checkBrowser().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
