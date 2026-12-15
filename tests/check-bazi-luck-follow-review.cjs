const repoRoot = require('node:path').resolve(__dirname, '..');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { load, cycle } = require('./check-bazi-luck-y5-roots.cjs');
const { followReview: review, computeAnnualLevel } = require('../bazi-visuals.js');

const read = name => fs.readFileSync(path.join(repoRoot, name), 'utf8');
const atBaseline = (name, revision = '6a52b9e') => execFileSync('git', ['show', revision + ':' + name], {
  cwd: repoRoot, encoding: 'utf8', maxBuffer: 4 * 1024 * 1024
});
const source = read('bazi-engine.js');
const engineBytes = fs.readFileSync(path.join(repoRoot, 'bazi-engine.js'));
assert.equal(engineBytes.compare(Buffer.from(atBaseline('bazi-engine.js', '0c9121d'))), 0, '.19 working copy matches the baseline byte-for-byte');
assert.equal(createHash('sha256').update(engineBytes).digest('hex'),
  '6fc99bc1e530dcba3a0d751d3257c7802f1dbfab8ded0862bc796fa4870753d2');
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
  const snapshot = JSON.stringify(view);
  assert.deepEqual(review.yearSummary(view), review.yearSummary(view, { technical: true }));
  const plain = review.yearSummary(view, { technical: false }).join(' ');
  assert.match(plain, /当前视角.*另一看法.*暂难定论/);
  assert.doesNotMatch(plain, /原综合待判|跨零|缺证|[ABW]\b|\d+\.\d+/);
  assert.equal(JSON.stringify(view), snapshot);
  assert.equal(review.routeText(branch, view.route), review.routeText(branch, view.route, { technical: true }));
  assert.match(review.routeText(branch, view.route, { technical: false }), /看法.*暂难定论.*财路/);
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
    const file = path.resolve(repoRoot, '.' + new URL(req.url, 'http://localhost').pathname);
    const type = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html' }[path.extname(file)];
    if (!type || !file.startsWith(repoRoot + path.sep)) { res.writeHead(404).end(); return; }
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
      page.evaluate(async args => {
        if (window.AssetLoader) await Promise.all([AssetLoader.load('baziEngine'), AssetLoader.load('baziVisuals')]);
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
    const go = async (page, mode = 'professional') => {
      await page.clock.setFixedTime(new Date(2026, 11, 2, 12));
      await page.goto(url);
      await page.evaluate(mode => setDisplayMode(mode), mode);
    };
    const setMode = (page, mode) => page.locator('.luck-detail-panel button[data-display-mode="' + mode + '"]').click();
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
      assert.equal(await page.locator('#bzvLuckMainSvg, #bzvLuckDeltaSvg, .bzv-luck-footer, #bzvWealthDetail, #bzvAmplitudeDetail, #bzvComparePanel, #bzvFollowSummary, .bzv-luck-scopes, .bzv-luck-reassure').count(), 0);
      assert.equal(await page.getByRole('group', { name: '走势图视野' }).count(), 0);
      assert.equal(await page.locator('.bzv-toolbar .bzv-luck-controls > #baziFollowToolbar + .bzv-switch-help > #bzvWickBtn').count(), 1);
      assert(await gate(page).evaluate(el => {
        const box = el.getBoundingClientRect(), body = el.parentElement.getBoundingClientRect();
        return Math.abs((box.left + box.right) / 2 - (body.left + body.right) / 2) < 2 &&
          el.scrollWidth <= el.clientWidth && document.documentElement.scrollWidth <= innerWidth &&
          [...el.querySelectorAll('button')].every(btn => btn.getBoundingClientRect().height >= 44);
      }));
    };
    const impulse = (page, year) => page.locator(`#bzvLuckDeltaSvg [data-year-bar="${year}"]`).getAttribute('data-annual-impulse');
    const routeLeak = /大运流年(?:起伏|运势)走势图|常格扶抑|假从顺势|常观看法|顺势看法|双线原判|双看法原判|A 路|B 路|选线题|留出题|校验年|流年视角|看图提示|走势图视野|近30年|10年大运|百年总览|早10年|晚10年|回到选中年/;
    const technicalLeak = /\d+\.\d+|25%|基础 B|财运 W|强触发|最小确定幅度|配对 B|缺 W|跨零|缺证|待判/;
    const focusInDialog = page => page.evaluate(() => document.querySelector('#baziFollowDialog')?.contains(document.activeElement));
    async function assertBlind(page, technical, exposed) {
      const popup = dialog(page);
      const name = technical ? '假从格回顾问答' : '回顾过往，选看盘思路';
      assert.equal(await page.getByRole('dialog', { name, exact: true }).count(), 1);
      assert.equal(await popup.getByRole('radio').count(), 20);
      assert.equal(await popup.getByRole('radio', { name: '明显变顺' }).count(), 5);
      assert.equal((await popup.innerText()).includes('已看过对照'), exposed);
      assert.doesNotMatch(await popup.innerText(), routeLeak);
      const semanticAttributes = await popup.evaluate(el => [...[el, ...el.querySelectorAll('*')]].flatMap(element =>
        [...element.attributes].filter(attribute => attribute.name === 'title' || attribute.name.startsWith('aria-'))
          .map(attribute => attribute.value)).join(' '));
      assert.doesNotMatch(semanticAttributes, routeLeak);
      assert.equal(await popup.locator('[data-follow-pick]').count(), 0, 'no hidden result buttons on the question form');
      assert.equal(await page.locator('.bzv-luck-reassure').count(),0,'the reassurance is absent in the initial and reopened blind review');
      assert(await page.locator('#resultArea').evaluate(el => el.inert && el.getAttribute('aria-hidden') === 'true' &&
        getComputedStyle(el).visibility === 'hidden'));
      assert(await popup.evaluate(el => el.clientWidth <= innerWidth && el.scrollWidth <= el.clientWidth));
      const cdp = await page.context().newCDPSession(page);
      try {
        const { nodes } = await cdp.send('Accessibility.getFullAXTree');
        const exposedNodes = nodes.filter(node => !node.ignored);
        const copy = exposedNodes.flatMap(node => [node.name, node.description, node.value].map(field => String(field?.value ?? '')));
        assert(exposedNodes.some(node => node.role?.value === 'dialog' && node.name?.value === name));
        assert(copy.includes('明显变顺'));
        assert.doesNotMatch(copy.join('\n'), routeLeak);
      } finally {
        await cdp.detach();
      }
    }

    const geometry = page => page.locator('#baziLuckVisual').evaluate(chart => {
      const selector = ['svg#bzvLuckMainSvg', 'svg#bzvLuckDeltaSvg', '[data-year-segment]', '[data-amplitude-band]',
        '[data-year-bar]', '[data-pending-year]', '[data-orig-pending-year]'].join(',');
      return [...chart.querySelectorAll(selector)].map(node => Object.fromEntries([...node.attributes]
        .map(attribute => [attribute.name, attribute.value]).filter(([name]) => name.startsWith('data-') ||
          ['viewBox', 'd', 'cx', 'cy', 'r', 'x', 'y', 'width', 'height', 'x1', 'x2', 'y1', 'y2', 'stroke-dasharray'].includes(name))));
    });
    const stateSnapshot = page => page.evaluate(key => {
      const { selectedYear, luckScope, luckWindow, luckZoomDecade, compare, showWicks, firstDecadeFadeIn } = BaziVisuals._state;
      const { flowMonth } = getSelectedLuckContext(currentBazi);
      return { selectedYear, luckScope, luckWindow, luckZoomDecade, compare, showWicks, firstDecadeFadeIn, month: flowMonth?.gz,
        branch: document.querySelector('[data-follow-branch][aria-pressed="true"]')?.dataset.followBranch,
        exposure: Object.entries(sessionStorage).filter(([name]) => name.startsWith('bazi_follow')),
        storage: localStorage.getItem(key) };
    }, storageKey);
    async function assertViewport(page, mobile) {
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      const tooltip = page.locator('#bzvLuckTooltip');
      if (await tooltip.isVisible() && await tooltip.getAttribute('class').then(x => x.includes('bzv-tooltip-plain'))) {
        const b = await tooltip.boundingBox();
        assert(b && b.x >= 0 && b.x + b.width <= (page.viewportSize()?.width || 0));
        assert(await tooltip.evaluate(el => el.children.length <= 5 && el.scrollHeight <= el.clientHeight + 1));
      }
      if (!mobile) return;
      const labelBounds = await page.locator('#bzvLuckScroll').evaluate(scroll => {
        const label = scroll.querySelector('.bzv-delta-sticky-label');
        const original = scroll.scrollLeft;
        const view = scroll.getBoundingClientRect();
        const at = offset => {
          scroll.scrollLeft = offset;
          const box = label.getBoundingClientRect();
          return [box.left - view.left, view.right - box.right];
        };
        const result = { distance: scroll.scrollWidth - scroll.clientWidth,
          left: at(0), right: at(scroll.scrollWidth - scroll.clientWidth) };
        scroll.scrollLeft = original;
        return result;
      });
      assert(labelBounds.distance > 0 && [...labelBounds.left, ...labelBounds.right].every(margin => margin >= -1),
        'sticky subtitle stays readable at both ends of the horizontal chart: ' + JSON.stringify(labelBounds));
    }
    const monthColumn = page => page.locator('.basic-dashboard .pillar-table tr').first().locator('th').nth(1).textContent();
    const expectCopy = async (locator, technical, professional, plain) =>
      assert.match(await locator.innerText(), technical ? professional : plain);
    async function checkBirthForm(page, mode, width) {
      await page.locator('#entryPanel').evaluate(el => { el.open = true; });
      const solar = page.locator('#useTrueSolar'), beijing = page.locator('#useBeijingTime');
      const search = page.locator('#locationSearch'), build = page.locator('#btnBuild');
      const year = page.locator('#birthYear'), month = page.locator('#birthMonth'), day = page.locator('#birthDay');
      const hour = page.locator('#birthHour'), minute = page.locator('#birthMinute'), unknown = page.locator('#birthTimeUnknown');
      assert(await beijing.isChecked());
      assert(!await page.locator('#birthLocationField').isVisible());
      assert(!await page.locator('#solarPreview').isVisible());
      await solar.check();
      assert(await solar.isChecked());
      assert(await page.locator('#birthLocationField').isVisible());
      assert(!await page.locator('#solarPreview').isVisible());
      assert.match(await page.locator('#birthLocationDisplay').innerText(), /请选择出生地/);
      await build.click();
      assert(await search.evaluate(el => el === document.activeElement));
      assert.match(await page.locator('#birthLocationError').innerText(), /确认出生地/);
      assert.equal(await page.evaluate(() => currentBazi), null);
      const solarHelp = page.getByRole('button', { name:'真太阳时说明', exact:true });
      await solarHelp.click();
      const help = page.locator('#explain-help-true-solar');
      assert(await help.isVisible());
      assert(await help.evaluate(el => {
        const box=el.getBoundingClientRect(); return box.left>=-1 && box.right<=innerWidth+1;
      }));
      await page.keyboard.press('Escape');
      assert(await solarHelp.evaluate(el => el === document.activeElement));
      await search.fill('南京');
      await page.locator('#locationList .location-option').first().click();
      assert.equal(await page.locator('#birthLocationError').innerText(), '');
      await year.fill('1993'); await month.selectOption('7'); await day.selectOption('14');
      await hour.selectOption('8'); await minute.selectOption('40');
      await unknown.check();
      assert.equal(await hour.inputValue(), '12');
      assert.equal(await minute.inputValue(), '0');
      assert(await hour.isDisabled());
      assert(await beijing.isChecked() && await solar.isDisabled());
      assert(!await page.locator('#birthLocationField').isVisible());
      assert.match(await page.locator('#birthUnknownNotice').innerText(), /年、月、日柱也可能不同/);
      await unknown.uncheck();
      assert.equal(await hour.inputValue(), '8');
      assert.equal(await minute.inputValue(), '40');
      assert(await solar.isChecked());
      await page.locator('#autoSaveBuild').uncheck();
      await unknown.check();
      await build.click();
      assert.equal(await page.evaluate(() => currentBazi.time.timeUnknown), true);
      assert.match(await page.locator('.result-heading + .birth-unknown-note').innerText(), /北京时间 12:00/);
      const conclusion=page.locator('.report-section[data-verdict]');
      assert.equal(await conclusion.getAttribute('data-verdict'),'成而有瑕');
      assert.equal(await conclusion.locator('.is-conclusion-note').count(),1);
      if(mode==='standard'){
        const heading=conclusion.locator('.pattern-result:visible');
        assert.match(await heading.innerText(),/伤官配印格成格但有瑕/);
        assert.doesNotMatch(await heading.innerText(),/现有根基不够/);
        assert.match(await conclusion.getByText(/现有根基不够/).filter({visible:true}).innerText(),/现有根基不够/);
      }
      assert(await page.locator('th.is-reference').innerText().then(s=>s.includes('12:00 参考')));
      assert(await page.evaluate(() => document.documentElement.scrollWidth<=innerWidth+1));
      if (process.env.BAZI_BROWSER_ARTIFACTS) {
        await conclusion.screenshot({ path: path.join(process.env.BAZI_BROWSER_ARTIFACTS, 'conclusion-' + mode + '-' + width + '.png') });
      }
      await page.locator('#btnNewBazi').click();
      assert(await beijing.isChecked() && !await unknown.isChecked());
      await solar.check();
      assert(await solar.isChecked());
      assert.match(await page.locator('#birthLocationDisplay').innerText(),/请选择出生地/);
      assert.match(await page.locator('#birthRecentLocation').innerText(),/南京/);
      await page.locator('#birthRecentLocation').click();
      assert.match(await page.locator('#birthLocationDisplay').innerText(),/南京/);
      await year.fill('1993');await month.selectOption('7');await day.selectOption('14');
      await unknown.check();
      const lunar=page.locator('[name="calendarType"][value="lunar"]');
      await page.locator('.birth-calendar-switch label').filter({has:lunar}).click();
      assert(await lunar.isChecked() && await hour.isDisabled());
      assert.equal(await hour.inputValue(),'12');
      assert.equal(await page.evaluate(() => getUsedTime().input.day),14);
      if(process.env.BAZI_BROWSER_ARTIFACTS)await page.locator('#entryPanel').screenshot({
        path:path.join(process.env.BAZI_BROWSER_ARTIFACTS,'birth-'+mode+'-'+width+'.png')
      });
    }

    async function checkSavedReopen(page,mode) {
      const name='重开当年专项';
      await openChart(page,[1994,7,29,10,0,'女'],name);
      await page.locator('#btnSaveChart').click();
      const recordKey=await page.evaluate(()=>activeBaziRecordId);
      assert(recordKey);
      const row=page.locator('#historyList .history-main').filter({hasText:name});
      async function leaveFutureSelection(){
        await page.locator('#bzvScopeOverview').click();
        await selectYear(page,2051);
        await page.locator('.luck-selector details > summary').click();
        await page.locator('[data-luck-part="month"][data-luck-index="3"]').click();
        await page.locator('#bzvLuckMainSvg').waitFor();
        const snapshot=await stateSnapshot(page);
        assert.equal(snapshot.selectedYear,2051);
        assert.equal(snapshot.luckScope,'overview');
        assert(snapshot.month);
        const stored=await page.evaluate(id=>getBaziRecords().find(record=>record.id===id).luckSelection,recordKey);
        assert.equal(stored.month,3);
        await page.locator('[data-view="structure"]').click();
        await page.locator('[data-view="luck"]').click();
        assert.deepEqual(await stateSnapshot(page),snapshot);
        await setMode(page,mode==='standard'?'professional':'standard');
        assert.deepEqual(await stateSnapshot(page),snapshot);
        await setMode(page,mode);
      }
      async function reopenToday(){
        await page.locator('[data-home-view="history"]').click();
        await row.click();
        await page.locator('[data-view="luck"]').click();
        await page.locator('#bzvScopeNear[aria-pressed="true"]').waitFor();
        const result=await page.evaluate(()=>{
          const { flowYear,flowMonth,luck }=getSelectedLuckContext(currentBazi);
          const { selectedYear,luckScope,luckWindow,compare }=BaziVisuals._state;
          const all=BaziVisuals.buildLuckModel(currentBazi).allYears;
          const start=Math.max(0,Math.min(all.length-30,all.findIndex(yr=>yr.y===luck.currentYear)-14));
          return { year:flowYear.year, now:luck.currentYear, selectedYear,luckScope,
            range:[luckWindow.startIdx,luckWindow.endIdx],expected:[start,start+29],compare,month:flowMonth };
        });
        assert.equal(result.year,result.now);
        assert.equal(result.selectedYear,result.now);
        assert.equal(result.luckScope,'near');
        assert.deepEqual(result.range,result.expected);
        assert.equal(result.compare,null);
        assert.equal(result.month,null);
        assert.match(await page.locator('#bzvStepperLabel').innerText(),new RegExp(String(result.now)));
      }
      await leaveFutureSelection();
      await reopenToday();
      await leaveFutureSelection();
      await page.reload();
      await reopenToday();
      await page.reload();
    }

    for (const width of [1440, 390, 320]) for (const mode of ['standard', 'professional']) {
      const mobile = width < 1440, technical = mode === 'professional';
      const page = await browser.newPage({ viewport: { width, height: 900 }, hasTouch: mobile, isMobile: mobile });
      page.on('pageerror', error => errors.push(error.message));
      await go(page, mode);
      page.on('dialog', modal => modal.accept());
      await checkBirthForm(page, mode, width);
      await checkSavedReopen(page,mode);
      await openChart(page);
      await assertGate(page);
      await selectYear(page, 2008);
      const firstSummary = page.locator('details[data-follow-year="dual:2008"]');
      const firstState = await stateSnapshot(page);
      await firstSummary.locator('summary').focus();
      await page.evaluate(mode => setDisplayMode(mode), technical ? 'standard' : 'professional');
      await page.evaluate(mode => setDisplayMode(mode), mode);
      assert(await firstSummary.locator('summary').evaluate(el => !el.parentElement.open && el === document.activeElement));
      assert.deepEqual(await stateSnapshot(page), firstState);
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
      await assertBlind(page, technical, false);
      for (const key of ['Tab', 'Shift+Tab']) {
        for (let i = 0; i < 6; i++) {
          await page.keyboard.press(key);
          assert(await focusInDialog(page), key + ' stays in the modal');
        }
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
      assert.doesNotMatch(await dialog(page).innerText(), routeLeak);
      await dialog(page).getByRole('button', { name: '提交核对' }).click();
      await expectCopy(dialog(page), technical, /核对支持 B 路[\s\S]*2022 年 · 留出题/,
        /回顾结果更贴合「顺势看法」[\s\S]*2022 年 · 校验年/);
      assert(await dialog(page).locator('h2').evaluate(el => document.activeElement === el &&
        el.getBoundingClientRect().top >= el.closest('dialog').getBoundingClientRect().top));
      assert.equal(await dialog(page).locator('[data-follow-pick]').count(), 3);
      assert.equal(await dialog(page).locator('[data-follow-pick="B"].bzv-btn-primary').count(), 1);
      assert.equal(await page.locator('#bzvLuckMainSvg').count(), 0);
      assert.equal(await page.evaluate(key => localStorage.getItem(key), storageKey), null);
      if (mobile) {
        await dialog(page).getByRole('button', { name: '关闭' }).tap();
        await dialog(page).waitFor({ state: 'detached' });
        await assertGate(page);
        await expectCopy(gate(page), technical, /核对支持 B 路/, /回顾结果更贴合「顺势看法」/);
        assert.equal(await gate(page).locator('[data-follow-gate-pick="B"].bzv-btn-primary').count(), 1);
        assert.equal(await gate(page).getByRole('button', { name: '重新回顾问答' }).count(), 1);
        await gate(page).locator('[data-follow-gate-pick="B"]').tap();
      } else {
        await dialog(page).locator('[data-follow-pick="B"]').click();
      }
      await dialog(page).waitFor({ state: 'detached' });
      assert.equal(await selected(page), 'B');
      assert.equal(await page.locator('#bzvScopeNear').getAttribute('aria-pressed'), 'true');
      assert.equal(await page.locator('#bzvLuckMainSvg').evaluate(svg => svg._bzvCtx.n),30);
      assert(await page.locator('[data-follow-branch="B"]').evaluate(el => document.activeElement === el));
      assert.match(await page.locator('[data-follow-status]').innerText(), /按问答推荐/);
      assert.equal(await page.evaluate(key => Object.values(JSON.parse(localStorage.getItem(key)))[0].source, storageKey), 'auto');
      await page.reload();
      await openChart(page);
      assert.equal(await selected(page), 'B');
      assert.equal(await gate(page).count(), 0);
      const branchImpulse = await Promise.all([2016, 2017].map(year => impulse(page, year)));
      await start(page).click();
      await assertBlind(page, technical, true);
      await dialog(page).getByRole('button', { name: '取消' }).click();
      await dialog(page).waitFor({ state: 'detached' });
      assert(await page.locator('.bzv-luck-reassure').isVisible(),'reassurance returns after leaving a reopened blind review');

      const overview=page.locator('#bzvScopeOverview');
      await overview.click();
      assert.equal(await overview.getAttribute('aria-pressed'),'true');
      assert.equal(await page.locator('#bzvLuckMainSvg').evaluate(svg=>svg._bzvCtx.n),100);
      const subtitle=page.locator('.bzv-luck-panel > .bzv-block-title .bzv-block-title-main > span');
      assert.equal(await subtitle.innerText(),technical?'主线为已知年度推动累计，副柱为当年净力度。':'黑线看整体顺遂与体感起伏，色柱看当年顺逆。');
      const reassurance=page.locator('.bzv-luck-reassure');
      assert.equal(await reassurance.innerText(),technical?
        '主线反映各阶段结构顺逆与承压起伏（综合年度推动含既有财路加权），走低多代表结构承压偏重，不等同于单一财富高低；具体财路与双边来源见下方明细。':
        '曲线高低主要反映各阶段的顺遂度与精力耗费，走低多代表这几年更费心、宜稳步应对，并不直接等同于财富多少（具体财路见下方明细）。');
      assert(await reassurance.evaluate(el=>{
        const title=el.closest('.bzv-luck-panel').querySelector('.bzv-block-title').getBoundingClientRect();
        const toolbar=el.closest('.bzv-luck-panel').querySelector('.bzv-toolbar').getBoundingClientRect();
        const label=el.getBoundingClientRect();
        const bg=getComputedStyle(el).backgroundColor;
        return label.top>=title.top && label.bottom<=toolbar.top+1 && (bg==='rgba(0, 0, 0, 0)'||bg==='transparent')
          && el.tabIndex===-1 && el.scrollWidth<=el.clientWidth+1 && el.scrollHeight<=el.clientHeight+1;
      }));
      if(process.env.BAZI_BROWSER_ARTIFACTS)await reassurance.screenshot({
        path:path.join(process.env.BAZI_BROWSER_ARTIFACTS,'reassurance-'+mode+'-'+width+'.png')
      });
      const band=page.locator('#bzvLuckMainSvg [data-amplitude-band]');
      assert.equal(await band.getAttribute('fill'),'#3b6ea5');
      assert.equal(await band.getAttribute('fill-opacity'),'0.24');
      const outlines=page.locator('#bzvLuckMainSvg [data-band-boundary]');
      assert.equal(await outlines.count(),2);
      assert(await outlines.evaluateAll(paths=>paths.every(path=>getComputedStyle(path).pointerEvents==='none')));
      await selectYear(page, 2051);
      const layers=await page.locator('#bzvLuckMainSvg').evaluate(svg=>{
        const band=svg.querySelector('[data-amplitude-band]');
        const children=[...svg.children];
        const backgrounds=new Set([...svg.firstElementChild.querySelectorAll('rect')].map(node=>node.getAttribute('fill')));
        const ring=svg.querySelector('[data-orig-pending-year]');
        return {
          hasGreen:[...backgrounds].some(fill=>fill?.startsWith('rgba(37,111,84')),
          hasRed:[...backgrounds].some(fill=>fill?.startsWith('rgba(181,67,55')),
          hasGold:[...backgrounds].some(fill=>fill?.startsWith('rgba(156,114,47')),
          beneathLines:children.indexOf(band)<children.findIndex(el=>el.hasAttribute('data-year-segment')),
          ring:ring?.getAttribute('stroke')
        };
      });
      assert.deepEqual(layers,{hasGreen:true,hasRed:true,hasGold:true,beneathLines:true,ring:'#9c722f'});
      if(process.env.BAZI_BROWSER_ARTIFACTS)await page.locator('#baziLuckVisual').screenshot({
        path:path.join(process.env.BAZI_BROWSER_ARTIFACTS,'overview-'+mode+'-'+width+'.png')
      });
      assert.equal(await page.locator('#bzvLuckDeltaSvg [data-pending-year="2051"]').count(), 1);
      assert.equal(await page.locator('#bzvLuckMainSvg [data-year-segment="2051"]').getAttribute('stroke-dasharray'), '3 2.5');
      await expectCopy(page.locator('#bzvFollowSummary'), technical, /原综合待判.*缺 B 证据/, /暂难定论.*关键依据不足/);
      await page.locator('#bzvInlineCompareBtn').click();
      const compared2051 = page.locator('#bzvComparePanel .bzv-compare-col').filter({ hasText: /2051/ });
      await expectCopy(compared2051, technical, /单路待判原因.*缺基础 B/, /暂难定论原因.*关键依据不足/);
      assert.doesNotMatch(await compared2051.innerText(), /整体待判原因/);
      await choose(page, 'A');
      assert.deepEqual(await Promise.all([2016, 2017].map(year => impulse(page, year))), branchImpulse);
      await expectCopy(compared2051, technical, /原综合待判.*缺 B 证据/, /原双看法合起来暂难定论.*关键依据不足/);
      assert.doesNotMatch(await compared2051.innerText(), /单路待判原因/);
      await page.locator('#bzvCompareCloseBtn').click();
      assert.equal(await page.locator('#bzvLuckMainSvg [data-orig-pending-year="2051"]').count(), 1);
      await selectYear(page, 2025);
      await page.locator('#bzvScopeNear').click();
      assert.equal(await page.locator('#bzvLuckMainSvg [data-pending-year="2025"]').count(), 1);
      await expectCopy(page.locator('[data-follow-year="A:2025"]'), technical,
        /原综合待判[\s\S]*当前视角[\s\S]*另一路/, /当前视角（常观看法）[\s\S]*另一看法（顺势看法）[\s\S]*原双看法合起来暂难定论/);
      await expectCopy(page.locator('#bzvFollowSummary'), technical, /跨零/, /不同走法的方向不一致/);
      assert.match(await page.locator('#bzvAmplitudeDetail').textContent(), technical ? /原综合待判[\s\S]*情景/ : /为什么暂难定论/);
      const annualCard = page.locator('.luck-outlook-summary > .analysis-box').first();
      await expectCopy(annualCard, technical, /整体待判原因/, /暂难定论原因/);
      const markerTitle = page.locator('#bzvLuckMainSvg [data-pending-year="2025"] title');
      assert.match(await markerTitle.textContent(), technical ? /待判.*跨零/ : /暂难定论.*不同走法/);
      if (!technical) {
        for (const element of [annualCard, page.locator('#bzvFollowSummary'), page.locator('#bzvAmplitudeDetail'), markerTitle]) {
          assert.doesNotMatch(await element.innerText().catch(() => element.textContent()), technicalLeak);
        }
      }
      if (!mobile) {
        await page.locator('#bzvLuckMainSvg').evaluate(svg => svg._bzvCtx.syncHoverUI(svg._bzvCtx.flatYears.findIndex(y => y.y === 2025)));
        await expectCopy(page.locator('#bzvLuckTooltip'), technical, /原综合待判/, /暂难定论[\s\S]*另一看法/);
      }
      await assertViewport(page, mobile);
      const amplitude = page.locator('#bzvAmplitudeDetail');
      await amplitude.locator('summary').first().click();
      assert(await amplitude.evaluate(el => el.open && el.scrollWidth <= el.clientWidth + 1));
      assert(await page.locator('#bzvFollowSummary').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
      assert(await page.locator('#bzvWealthDetail').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
      await page.locator('.luck-selector details > summary').click();
      await page.locator('[data-luck-part="month"][data-luck-index="3"]').click();
      assert.match(await monthColumn(page), /^流月/);
      const main = page.locator('#bzvLuckMainSvg');
      // Exercise the chart's selected-year entry point without relying on the scroll offset at a particular width.
      await main.evaluate(svg => svg._bzvCtx.selectYear(svg._bzvCtx.flatYears.find(row => row.y === 2025)));
      await page.locator('.luck-selector details > summary').click();
      await page.locator('[data-luck-part="month"][data-luck-index="3"]').click();
      assert.match(await monthColumn(page), /^流月/);
      const beforeRoam=await stateSnapshot(page);
      for (let step=0;step<3;step++) await page.locator('#bzvWindowLater').click();
      const afterRoam=await stateSnapshot(page);
      assert.equal(afterRoam.selectedYear,beforeRoam.selectedYear);
      assert.equal(afterRoam.month,beforeRoam.month);
      assert.match(await page.locator('#bzvLuckScopeNotice').innerText(),/2025 年不在当前视野/);
      await page.locator('#bzvWindowSelected').click();
      assert(await page.locator('#bzvScopeNear').evaluate(el=>el===document.activeElement));
      assert.deepEqual(await stateSnapshot(page),beforeRoam);
      await page.locator('[data-view="structure"]').click();
      await page.locator('[data-view="luck"]').click();
      assert.deepEqual(await stateSnapshot(page),beforeRoam);
      await page.locator('#bzvWickBtn').click();
      assert.equal(await outlines.count(),0);
      assert.equal(await band.count(),0);
      assert.match(await page.locator('#bzvLuckLegend').innerText(),technical?/包络已关闭。/:/波动带已关闭。/);
      await page.locator('#bzvFadeInBtn').click();
      await page.locator('#bzvInlineCompareBtn').click();
      const a = page.locator('#bzvCmpSelectA'), b = page.locator('#bzvCmpSelectB');
      await a.selectOption('2025');
      assert(await a.evaluate(el => document.activeElement === el));
      await b.selectOption('2025');
      assert(await b.evaluate(el => document.activeElement === el));
      assert(await main.locator('[data-handle]').evaluateAll(([first, second]) => {
        const a = first.getBoundingClientRect(), b = second.getBoundingClientRect();
        return a.bottom <= b.top || b.bottom <= a.top;
      }), 'on a same-year comparison, both handles are separate');
      await b.selectOption('2026');
      const before = await stateSnapshot(page);
      assert.equal(before.selectedYear, 2025);
      assert(before.luckWindow && before.month);
      assert.deepEqual(before.compare, { a: 2025, b: 2026 });
      const beforeGeometry = await geometry(page);
      await setMode(page, technical ? 'standard' : 'professional');
      assert.deepEqual(await stateSnapshot(page), before);
      assert.deepEqual(await geometry(page), beforeGeometry);
      assert.match(await monthColumn(page), /^流月/);
      await setMode(page, mode);
      assert.deepEqual(await stateSnapshot(page), before);
      await assertViewport(page, mobile);
      await page.locator('#bzvCompareCloseBtn').click();
      assert(await page.locator('#bzvInlineCompareBtn').evaluate(el => el === document.activeElement));

      await page.locator('#bzvScopeOverview').click();
      await main.locator('[data-decade-header]').nth(2).click();
      const zoomed = await stateSnapshot(page);
      assert.equal(typeof zoomed.luckZoomDecade, 'number');
      await setMode(page, technical ? 'standard' : 'professional');
      assert.deepEqual(await stateSnapshot(page), zoomed);
      await setMode(page, mode);
      assert.deepEqual(await stateSnapshot(page), zoomed);
      await assertViewport(page, mobile);
      await page.locator('#bzvScopeOverview').click();
      await choose(page, 'dual');
      await page.locator('#bzvFadeInBtn').click();
      assert.deepEqual(await Promise.all([2016, 2017].map(year => impulse(page, year))), branchImpulse);
      assert.equal(await page.locator('#bzvFollowSummary').count(), 0);
      const summary = page.locator('details[data-follow-year] summary');
      await summary.click();
      const openState = await stateSnapshot(page);
      await summary.focus();
      await page.evaluate(mode => setDisplayMode(mode), technical ? 'standard' : 'professional');
      assert(await summary.evaluate(el => el.parentElement.open && document.activeElement === el));
      assert.deepEqual(await stateSnapshot(page), openState);
      await page.evaluate(mode => setDisplayMode(mode), mode);
      assert(await summary.evaluate(el => el.parentElement.open && document.activeElement === el));
      if (process.env.BAZI_BROWSER_ARTIFACTS) {
        await page.locator('#baziLuckVisual').screenshot({ path: path.join(process.env.BAZI_BROWSER_ARTIFACTS, mode + '-' + width + '.png') });
      }
      console.log('Edge', width + 'px', mode + ': blind AX, focus, viewport, mode and state verified');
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
    // #116 used to fall into retry because a mixed evidence layer had no display name.
    // Apply the display-only fallback on the comparison page while keeping the old SVG renderer intact.
    const beforeHtml=atBaseline('bazi.html','0c9121d').replace(
      "layerNames[main.level][1]+'先于'+layerNames[other.level][1]",
      "(layerNames[main.level]?.[1]||'当前层已采用证据')+'先于'+(layerNames[other.level]?.[1]||'另一层已采用证据')");
    await baseline.route(url, route => route.fulfill({ contentType: 'text/html', body: beforeHtml }));
    for (const [file, contentType] of [['bazi-visuals.js', 'text/javascript'], ['bazi-visuals.css', 'text/css']]) {
      await baseline.route('**/' + file + '?v=20261203.2', route =>
        route.fulfill({ contentType, body: atBaseline(file, '0c9121d') }));
    }
    await go(baseline);
    for (const chartPage of [baseline, page]) {
      await renderChart(chartPage, specialInput, '真特殊格对照', false);
      const chart = chartPage.locator('#baziLuckVisual');
      await chart.locator('#bzvLuckMainSvg').waitFor();
      assert.equal(await chart.locator('[data-bzv-luck-retry]').count(),0);
      assert.equal(await chartPage.locator('#baziFollowToolbar').count(), 0);
    }
    await page.locator('#bzvScopeOverview').click();
    assert.deepEqual(await geometry(page), await geometry(baseline), '#116 keeps the .19 overview drawing and exact data attributes');
    const specialState = async current => {
      const { storage, exposure, luckScope, ...chart } = await stateSnapshot(current);
      return chart;
    };
    assert.deepEqual(await specialState(page), await specialState(baseline), '#116 keeps the .19 chart state');
    await baseline.close();

    const undecided = await browser.newPage();
    await go(undecided);
    await undecided.evaluate(async () => {
      if (window.AssetLoader) await AssetLoader.load('baziEngine');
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
    console.log('follow review browser: 1440px mouse and 390px/320px touch, both modes, first-use gate, explicit route selection, Tab/AX isolation, geometry and storage ok');
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
}

if (process.argv.includes('--browser')) checkBrowser().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
