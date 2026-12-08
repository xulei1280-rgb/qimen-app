const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const { load } = require('./check-bazi-luck-state-change.cjs');

const root = path.resolve(__dirname, '..');
const snapshotDir = process.env.BAZI_RELATION_BASELINE;
const baseline = file => snapshotDir ? fs.readFileSync(path.join(snapshotDir, file), 'utf8') :
  execFileSync('git', ['show', '0a77963:' + file], { cwd: root, encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 });
const current = file => fs.readFileSync(path.join(root, file), 'utf8');
const filename = 'bazi-visuals.js';
const fixture = (year, month, day, hour, minute = 0, gender = '男') => ({
  input: { year, month, day, hour, minute }, gender, useTrueSolar: false
});
const dense = [fixture(1961, 10, 17, 14), fixture(1960, 1, 1, 0), fixture(1988, 11, 3, 19)];
const expectedPillars = ['辛丑 戊戌 癸未 己未', '己亥 丙子 戊子 壬子', '戊辰 壬戌 壬戌 庚戌'];
const ordinary = fixture(1993, 7, 14, 8, 40);
const terms = /\d+\.\d+|\d+\s*[%％]|基础预算|有效总量|折损|扶身指数|原生权重|占全盘|折算(?:权重|\s+\d)|有效质量|保留率|有效攻击扣率|五行分值|合流权重|距\s*(?:[0-3]|≤)|引擎直出|位次模型|引擎主链直出|引擎合冲裁决|扶身\s*\d|权重\s*\d/;
const geometryAttributes = new Set(['viewBox', 'd', 'transform', 'x', 'y', 'cx', 'cy', 'r', 'x1', 'x2', 'y1', 'y2',
  'width', 'height', 'rx', 'ry', 'points', 'stroke-width', 'stroke-dasharray', 'marker-end', 'font-size', 'text-anchor']);
const clean = value => JSON.parse(JSON.stringify(value));

function mockNode(tag) {
  return {
    tag, attrs: {}, children: [], style: {}, textContent: '', innerHTML: '',
    classList: { add() {}, remove() {}, toggle() {} },
    setAttribute(name, value) { this.attrs[name] = String(value); },
    addEventListener() {},
    querySelector() { return null; },
    appendChild(node) { this.children.push(node); }
  };
}

function testContext(source, plain = false) {
  const c = load();
  delete c.document;
  const hook = plain
    ? 'relationShareTier, relationBalancePlain, relationDominantPlain, relationInteractionLabel, relationInteractionPlain, relationPositionLabel, relationHiddenLabel, relationRootPlain, relationNodeFeedback, relationSeasonPlain, relationEdgePlain, plainRelationContext, relationEdgeAttribution, renderPlainRelationInspector, buildPositionFlowEdgesForView, REL_PHENOMENA'
    : '';
  const instrumented = source.replace('    buildRelationModel,\n', '    tested: { renderStarWheelView, renderMatrixRelationView, renderRelationInspector, weightBasisText, ' +
    hook + ' },\n    buildRelationModel,\n');
  vm.runInContext(instrumented, c, { filename });
  c.document = { createElementNS: (_, tag) => mockNode(tag) };
  return c;
}

const contexts = [testContext(current(filename), true), testContext(baseline(filename))];
const [work, original] = contexts;
const preview = process.env.BAZI_RELATION_PREVIEW_BASELINE ?
  testContext(fs.readFileSync(process.env.BAZI_RELATION_PREVIEW_BASELINE, 'utf8'), true) : null;
const ui = work.BaziVisuals.tested;
const kv = (node, names) => Object.fromEntries(Object.entries(node.attrs).filter(([key]) => names.has(key)));
const tree = node => [node.tag, kv(node, geometryAttributes), node.children.map(tree)];
const svgText = node => [node.textContent, ...node.children.flatMap(child => svgText(child))].filter(Boolean);
const readable = node => [node.textContent, node.attrs['aria-label'], node.attrs.title, ...node.children.map(readable)].filter(Boolean).join(' ');

function setup(c, input) {
  const chart = c.BaziEngine.createBaziProfile(input), v = c.BaziVisuals;
  const model = v.buildRelationModel(chart);
  return { chart, v, model, shares: v.computeWeightedSectorShares(model), flow: v.buildDisplayFlowEdges(model),
    matrix: v.computeMatrixPositions(model), positions: v.buildPositionFlowEdges(model) };
}

function draw(c, model, layer, selection, width, technical = true) {
  c.innerWidth = width;
  const { v, shares, flow, matrix, positions } = model;
  Object.assign(v._state, {
    relLayer: layer, selectedNodeId: null, selectedSectorKey: null, selectedEdgeId: null, showRemote: true, motion: false,
    ...selection
  });
  const svg = mockNode('svg');
  svg.setAttribute('viewBox', '0 0 740 580');
  if (layer === 'flow') v.tested.renderStarWheelView(svg, model.model, shares, flow, () => {}, technical);
  else v.tested.renderMatrixRelationView(svg, model.model, matrix, positions, () => {}, technical);
  const parts = { bzvInspectorBody: mockNode('body'), bzvFocusPill: mockNode('span'), bzvInspBackBtn: mockNode('button') };
  const notes = new Map();
  if (!technical) v.tested.buildPositionFlowEdgesForView(model.model, notes);
  v.tested.renderRelationInspector({ querySelector: key => parts[key.slice(1)] },
    model.model, shares, flow, matrix, positions, () => {}, technical, notes, !technical ? v.tested.plainRelationContext(model.chart) : undefined);
  return { geometry: tree(svg), labels: svgText(svg), copy: readable(svg) + '\n' + parts.bzvFocusPill.textContent + '\n' + parts.bzvInspectorBody.innerHTML };
}

function nodeChecks() {
  for (const [pct, tier] of [[0, '极微'], [0.05, '极微'], [0.0500001, '偏少'], [11.9999, '偏少'], [12, '适中'],
    [24.9999, '适中'], [25, '较强'], [37.9999, '较强'], [38, '很强'], [NaN, '资料不足']]) {
    assert.equal(ui.relationShareTier(pct), tier);
  }
  const makeShares = balance => ({ available: true, byKey: {
    resource: { pct: 50 + balance / 2 }, companion: { pct: 0 }, output: { pct: 50 - balance / 2 }, wealth: { pct: 0 }, officer: { pct: 0 }
  } });
  for (const diff of [0, -4.99, 4.99]) assert.match(ui.relationBalancePlain(makeShares(diff)), /两类大致相当/);
  for (const [diff, copy] of [[-15, '消耗与压力类明显多于帮扶类'], [-14.99, '消耗与压力类略多于帮扶类'],
    [-5, '消耗与压力类略多于帮扶类'], [5, '帮扶类略多于消耗与压力类'],
    [14.99, '帮扶类略多于消耗与压力类'], [15, '帮扶类明显多于消耗与压力类']]) {
    assert(ui.relationBalancePlain(makeShares(diff)).endsWith(copy));
  }
  const tie = setup(work, ordinary);
  assert.match(ui.relationDominantPlain(tie.model.sectors, makeShares(0)), /并列较突出/);
  assert.equal(ui.relationDominantPlain(tie.model.sectors, { available: true, byKey: {} }), '');
  assert.equal(ui.relationDominantPlain(tie.model.sectors, { available: false, byKey: makeShares(0).byKey }), '');
  for (const [elapsedDays, text] of [[0.4, '节后未满 1 天'], [4.3, '节后约 4 天'], [8.7, '节后约 9 天']]) {
    assert.match(ui.relationSeasonPlain({ commander: '甲', effect: '司令生扶日主', elapsedDays }), new RegExp(text));
  }
  assert.match(ui.relationSeasonPlain(null), /暂不判断/);
  assert.equal(ui.relationHiddenLabel({ stem: '甲', tenGod: '正印', pct: 70 }, 0, 3), '甲正印 70%');
  assert.equal(ui.relationHiddenLabel({ stem: '甲', tenGod: '正印', pct: 70 }, 1, 2, false), '甲正印 余气');
  assert.equal(ui.relationPositionLabel({ action: '盖头', active: false }), '盖头✕');
  assert.deepEqual(Object.keys(ui.REL_PHENOMENA).sort(), Object.values(work.BaziEngine.constants.PHENOMENON_RULES).map(rule => rule.name).sort());
  assert.deepEqual(clean(ui.relationNodeFeedback({ change: { effect: 'transform', element: '水' }, penalty: 0.2 })),
    ['受合化影响，部分或全部作用转向水。', '这里也受到地支相冲或其他牵制，部分作用受损。']);
  assert.match(ui.relationNodeFeedback({ change: { effect: 'contest' }, penalty: 0 })[0], /争合/);
  assert.match(ui.relationNodeFeedback({ change: { effect: 'daymaster-combine' }, penalty: 0 })[0], /原有五行不会/);
  const statuses = [
    [{ type: '天干合', effect: 'daymaster-combine', active: true }, /日主合/, /并未据此改性/],
    [{ type: '天干合', effect: 'contest', active: true }, /争合/, /难以专一合化/],
    [{ type: '天干合', effect: 'clue', active: false }, /隔合✕/, /尚未形成实际牵绊/],
    [{ type: '六合', effect: 'transform', status: '合化倾向' }, /合化/, /倾向/],
    [{ type: '天干合', effect: 'transform', status: '合化有据', target: '水' }, /合化/, /转变的依据/],
    [{ type: '六合', effect: 'bind', status: '合中逢冲' }, /牵绊/, /没有化解相冲/],
    [{ type: '刑', active: false, effect: '', status: '受三合火局制约' }, /刑/, /不单独作用/],
    [{ type: '六合', active: false, effect: 'suppressed', status: '让位三会金局' }, /相合/, /不单独起作用/],
    [{ type: '破', active: false, effect: '', status: '破受合制' }, /破/, /同对相合/],
    [{ type: '天干合', effect: 'clue', active: false, status: '力量悬殊，合意未绊' }, /未绊/, /没有形成牵绊/],
    [{ type: '六合', effect: 'unknown', status: '未知 2.50% 内部词' }, /相合/, /要结合其他条件/]
  ];
  for (const [inter, label, copy] of statuses) {
    assert.match(ui.relationInteractionLabel([inter], 2, false), label);
    assert.match(ui.relationInteractionPlain(inter), copy);
  }
  assert.equal(ui.relationInteractionLabel([{ type: '天干合' }], 1), '紧贴·遥合✕');

  let checks = 0;
  for (const input of [...dense, ordinary, fixture(1993, 11, 12, 2, 30), fixture(2010, 9, 14, 3)]) {
    const newChart = setup(work, input), oldChart = setup(original, input);
    if(preview){
      const previewChart=setup(preview,input);
      for(const layer of ['flow','position','interactions']){
        assert.deepEqual(draw(work,newChart,layer,{},320,false),draw(preview,previewChart,layer,{},320,false),'default plain overview remains byte-for-byte identical');
      }
    }
    for (const key of ['model', 'shares', 'flow', 'matrix', 'positions']) assert.deepEqual(clean(newChart[key]), clean(oldChart[key]), key);
    if (dense.includes(input)) assert.equal(Object.values(newChart.model.meta.pillars).join(' '), expectedPillars[dense.indexOf(input)]);
    for (const [layer, selections] of Object.entries({
      flow: [{}, { selectedNodeId: 'dayMaster' }, ...newChart.model.nodes.map(n => ({ selectedNodeId: n.id })),
        ...newChart.model.sectors.map(sector => ({ selectedSectorKey: sector.key })),
        ...newChart.flow.map(edge => ({ selectedEdgeId: edge.id }))],
      position: [{}, { selectedNodeId: 'dayMaster' }, { selectedNodeId: 'monthStem' }, { selectedNodeId: 'monthBranch' },
        ...newChart.positions.map(edge => ({ selectedEdgeId: edge.id }))],
      interactions: [{}, { selectedNodeId: 'dayMaster' }, { selectedNodeId: 'monthStem' }, { selectedNodeId: 'monthBranch' },
        ...newChart.model.interactions.map(edge => ({ selectedEdgeId: edge.id }))]
    })) for (const selection of selections) for (const width of [1440, 320]) {
      const audit = draw(work, newChart, layer, selection, width);
      const old = draw(original, oldChart, layer, selection, width);
      const plain = draw(work, newChart, layer, selection, width, false);
      assert.deepEqual(audit.geometry, old.geometry, layer + ' audit geometry');
      assert.deepEqual(plain.geometry, old.geometry, layer + ' plain geometry');
      assert.deepEqual(audit.labels, old.labels, layer + ' professional SVG labels');
      // The professional inspector copy stays intact. Only the new SVG aria-labels add text.
      assert.equal(audit.copy.split('\n').slice(1).join('\n'), old.copy.split('\n').slice(1).join('\n'));
      assert.doesNotMatch(plain.copy, terms, layer + ' ' + JSON.stringify(selection));
      assert.doesNotMatch(audit.copy, /bzv-detail-fold/, 'professional detail remains expanded as before');
      if(Object.keys(selection).length){
        const items=plain.copy.match(/<details class="bzv-detail-fold">[\s\S]*?<\/details>/g);
        assert.equal(items?.length,1,layer+' '+JSON.stringify(selection)+' has one default-closed detail');
        const paragraphs=[...items[0].matchAll(/<p>([^<]+)<\/p>/g)].map(match=>match[1]);
        assert(paragraphs.length>=1);
        assert.deepEqual(paragraphs,[...new Set(paragraphs)],'fold lines are deduplicated');
      }else assert.doesNotMatch(plain.copy,/bzv-detail-fold/);
      checks++;
    }
  }

  const m = setup(work, dense[0]);
  const sample = elementPhenomena => ({ ...m, model: { ...m.model, meta: { ...m.model.meta, phenomena: elementPhenomena } } });
  const synthetic = sample([...Object.keys(ui.REL_PHENOMENA), '未知 2.5% 气象']);
  const drawCenter = next => draw(work, next, 'flow', { selectedNodeId: 'dayMaster' }, 320, false).copy;
  const phenomenaCopy = drawCenter(synthetic);
  Object.values(ui.REL_PHENOMENA).forEach(copy => assert(phenomenaCopy.includes(copy)));
  assert.match(phenomenaCopy, /其他力量配合提示可查看上方格局依据/);
  const empty = { ...m, shares: { ...m.shares, available: false } };
  const degraded = drawCenter(empty);
  assert.match(degraded, /按出生四柱的位置示意力量分布/);
  assert.doesNotMatch(degraded, /多于|两类大致相当/);
  const reversed = setup(work, fixture(2001, 8, 25, 13, 30, '女'));
  const presentation = ui.renderPlainRelationInspector(reversed.model, reversed.shares, [], reversed.matrix, [], new Map(),
    { relLayer: 'flow', selectedNodeId: 'dayMaster' });
  assert.match(presentation.html, /图中帮扶类略多于消耗与压力类/);
  assert.match(presentation.html, /日主 · 弱/);
  const detailRows = html => [...html.matchAll(/<div class="bzv-detail-card">[\s\S]*?<\/div>([\s\S]*?)<\/div>/g)]
    .map(match => [...match[1].matchAll(/<p>([^<]+)<\/p>/g)].map(row => row[1]));
  for (const selectedNodeId of ['dayMaster', ...m.model.nodes.map(node => node.id)]) {
    const view = ui.renderPlainRelationInspector(m.model, m.shares, m.flow, m.matrix, m.positions, new Map(),
      { relLayer: 'flow', selectedNodeId });
    const cards = detailRows(view.html);
    assert.equal(cards.length, 2, selectedNodeId);
    for (const rows of cards) {
      assert(rows.length, selectedNodeId + ' detail card has content');
      assert.deepEqual(rows, [...new Set(rows)], selectedNodeId + ' detail card has no repeated lines');
    }
    if (selectedNodeId === 'dayMaster') {
      assert.match(view.html,/日主 · [^<]+（雨露甘霖）/);
      assert.doesNotMatch(view.announcement,/雨露甘霖/,'day master retains the previous short announcement');
      assert.match(view.html,/自身底子与助力[\s\S]*?主要牵动与阻力/);
      assert.equal((view.html.match(/<li data-role=/g)||[]).length,2);
      assert(cards[1].length<=3);
      assert(cards[1].every(line=>!line.includes(' → ')));
      const detail=view.html.split('<details class="bzv-detail-fold">')[1];
      assert.equal(detail.split('月干「戊」正官 → 癸日主 · 制约').length-1,1);
      assert.equal(detail.split('时干「己」七杀 → 癸日主 · 制约').length-1,1);
    }else assert(cards.every(rows=>rows.length<=2),selectedNodeId+' compact cards contain at most two entries each');
  }
  function overview(model, shares, context = {}, relLayer = 'flow') {
    return ui.renderPlainRelationInspector(model, shares, [], m.matrix, [], new Map(), { relLayer }, context).html;
  }
  for (const layer of ['flow', 'position', 'interactions']) {
    const full = overview(m.model, m.shares, {}, layer);
    assert.equal([...full.matchAll(/<li data-role=/g)].length,5);
    assert.match(full, /<ul class="bzv-relation-shares" role="list">/);
    assert.match(full, /核心结论与看点/);
    assert.doesNotMatch(full, /压力轻了一些|卡顿不多|力量够用/);
  }
  const emptyRoles = { ...m.model, sectors:m.model.sectors.map(sector=>({...sector,
    role:sector.key==='output'?'secondaryUse':'neutral',roleLabel:sector.key==='output'?'佐用':'中'})) };
  const uncertain={...m.chart,patternAnalysis:{mainPattern:'从格：从儿格倾向',specialPatterns:['可能从儿']}};
  const uncertainCopy=overview(emptyRoles,m.shares,ui.plainRelationContext(uncertain));
  assert.match(uncertainCopy, /本盘未明确主用；本盘未列忌项/);
  assert.doesNotMatch(uncertainCopy, /已确认从格|按常格补足/);
  const degradedOverview=overview(m.model,{...m.shares,available:false});
  assert.equal((degradedOverview.match(/>位置示意</g)||[]).length,5);
  assert.doesNotMatch(degradedOverview, /较强|很强|最突出|最高/);
  for(const bad of [0, NaN]){
    const invalid={...m.shares,byKey:Object.fromEntries(m.model.sectors.map(sector=>[sector.key,{pct:bad}]))};
    assert.match(overview(m.model,invalid), /资料不足/);
    assert.doesNotMatch(overview(m.model,invalid), /偏少|较强|最高|最突出/);
  }
  const tied={...m.model,sectors:m.model.sectors.map((sector,index)=>({...sector,
    role:index<2?'primaryUse':'neutral',roleLabel:index<2?'主用':'中'}))};
  const equalShares={...m.shares,byKey:Object.fromEntries(tied.sectors.map(sector=>[sector.key,{pct:20}]))};
  const conditional=ui.plainRelationContext({...m.chart,useful:{primaryUse:[],conditionalUse:[{element:tied.sectors[0].wx,label:'喜中带忌'}]}});
  assert.match(overview(tied,equalShares,conditional), /喜中带忌.*并列最高（适中）/);
  const mixed=setup(work,ordinary);
  const edgeIn=mixed.flow.find(edge=>edge.nodeId&&edge.toId==='dayMaster'),edgeOut=mixed.flow.find(edge=>edge.nodeId&&edge.fromId==='dayMaster');
  assert(edgeIn && edgeOut);
  assert.deepEqual(clean(ui.relationEdgeAttribution(mixed.model,edgeIn).ids),[edgeIn.fromId]);
  assert.deepEqual(clean(ui.relationEdgeAttribution(mixed.model,edgeOut).ids),[edgeOut.toId]);
  const position={id:'test',fromId:'yearStem',toId:'monthStem',active:false};
  const attribution=kind=>clean(ui.relationEdgeAttribution(m.model,position,new Map([['test',{kind,nodeId:'dayBranch'}]])).ids);
  assert.deepEqual(attribution('intercepted'),['yearStem']);
  assert.deepEqual(attribution('redirected'),['dayBranch']);
  assert.deepEqual(attribution('bound'),['yearStem','monthStem']);
  assert.deepEqual(clean(ui.relationEdgeAttribution(m.model,{...position,bidirectional:true,active:true}).ids),['yearStem','monthStem']);
  assert.deepEqual(clean(ui.relationEdgeAttribution(m.model,{...position,isRemote:true}).ids),[]);
  const noMetal = setup(work, dense[1]);
  const metal = noMetal.model.sectors.find(sector => sector.wx === '金');
  assert.match(draw(work, noMetal, 'flow', { selectedSectorKey: metal.key }, 320, false).copy, /几乎没有，盘面与藏干均未出现/);

  const follow = setup(work, fixture(1998, 2, 25, 7, 19, '女'));
  assert.match(follow.chart.patternAnalysis.mainPattern, /从儿/);
  assert.doesNotMatch(drawCenter(follow), /应补足|应增加|要补足|要增加/);
  assert.match(overview(follow.model,follow.shares,ui.plainRelationContext(follow.chart)), /已确认从格：从儿格/);
  const transformInput = { dayStem: '壬', dayElement: '水', gender: '女',
    pillars: { year: '乙卯', month: '己卯', day: '壬寅', hour: '丁未' } };
  const analysis = work.BaziEngine.analyzePattern(transformInput);
  assert.match(analysis.mainPattern, /化气/);
  const transform = work.BaziVisuals.buildRelationModel({ ...transformInput, strength: analysis.strength,
    useful: analysis.useful, patternAnalysis: analysis });
  const transformShares = work.BaziVisuals.computeWeightedSectorShares(transform);
  assert.match(overview(transform,transformShares,ui.plainRelationContext({patternAnalysis:analysis,useful:analysis.useful})), /已确认化气格/);
  const woodInput={dayStem:'甲',dayElement:'木',gender:'男',pillars:{year:'甲寅',month:'乙卯',day:'甲辰',hour:'丙寅'}};
  const woodAnalysis=work.BaziEngine.analyzePattern(woodInput);
  const woodData={...woodInput,strength:woodAnalysis.strength,useful:woodAnalysis.useful,patternAnalysis:woodAnalysis};
  const wood=work.BaziVisuals.buildRelationModel(woodData);
  assert.match(overview(wood,work.BaziVisuals.computeWeightedSectorShares(wood),ui.plainRelationContext(woodData)), /已确认专旺格/);
  const transformInter = transform.interactions.find(item => item.effect === 'transform');
  assert(transformInter);
  assert.match(ui.relationInteractionPlain(transformInter), /转变的依据/);
  assert.doesNotMatch(ui.renderPlainRelationInspector(transform, transformShares, [], work.BaziVisuals.computeMatrixPositions(transform),
    [], new Map(), { relLayer: 'flow', selectedNodeId: 'dayMaster' }).html, /应补足|应增加|要补足|要增加/);
  const contestInput = { dayStem: '己', dayElement: '土', gender: '女',
    pillars: { year: '己未', month: '甲寅', day: '己丑', hour: '丙午' } };
  const contestAnalysis = work.BaziEngine.analyzePattern(contestInput);
  const v = work.BaziVisuals;
  const contest = v.buildRelationModel({ ...contestInput, strength: contestAnalysis.strength,
    useful: contestAnalysis.useful, patternAnalysis: contestAnalysis });
  const contestedNode = contest.nodes.find(node => node.id === 'monthStem');
  assert.equal(contestedNode.stemChange?.effect, 'contest');
  const contestFlow = v.buildDisplayFlowEdges(contest);
  const contestedEdge = contestFlow.find(edge => edge.nodeId === contestedNode.id);
  assert.equal(contestedEdge?.active, true, 'contest fixture retains the engine active flag');
  const contestView = ui.renderPlainRelationInspector(contest, v.computeWeightedSectorShares(contest), contestFlow,
    v.computeMatrixPositions(contest), [], new Map(), { relLayer: 'flow', selectedEdgeId: contestedEdge.id });
  assert.equal(contestView.focus, '受阻作用');
  assert.match(contestView.html, /争合牵制处：月干「甲」/);
  const contestedRow = detailRows(contestView.html)[0].find(row => row.includes('月干「甲」'));
  assert.match(contestedRow, /受争合牵制/);
  assert.doesNotMatch(contestedRow, /作用可以传递/);
  const lateRoot = m.model.nodes.find(n => n.id === 'monthBranch');
  const late = lateRoot.hidden[2];
  assert.match(ui.relationRootPlain(m.model, lateRoot, late), /余气/);
  const edge = { id: 'focus', fromId: 'yearStem', toId: 'dayMaster', action: '隔克', active: false, dist: 2 };
  assert.match(ui.relationEdgePlain(m.model, edge, new Map([['focus', { kind: 'redirected', nodeId: 'monthStem' }]])), /先传到.*直接克制受阻/);
  console.log('relation Node: ' + checks + ' state/width checks, prior and dual-mode geometry, professional copy, thresholds and evidence');
}

function setupServer() {
  const http = require('node:http');
  return http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const old = url.pathname.startsWith('/before/');
    const name = path.basename(decodeURIComponent(url.pathname));
    const fromSnapshot = old && ['bazi.html', 'bazi-visuals.js', 'bazi-visuals.css'].includes(name);
    const types = { '.html': 'text/html;charset=utf-8', '.js': 'text/javascript;charset=utf-8', '.css': 'text/css;charset=utf-8' };
    try {
      const data = fromSnapshot ? baseline(name) : fs.readFileSync(path.join(root, name));
      res.writeHead(200, { 'Content-Type': types[path.extname(name)] || 'application/octet-stream' });
      res.end(data);
    } catch { res.writeHead(404).end(); }
  });
}

async function browserChecks() {
  const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
  const server = setupServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  let browser;
  try {
    browser = await chromium.launch({ channel: process.env.PW_CHANNEL || 'msedge' });
    const base = 'http://127.0.0.1:' + server.address().port + '/';
    const loadChart = (page, input) => page.evaluate(async input => {
      renderBazi(BaziEngine.createBaziProfile(input));
      showBaziResult();
      switchBaziView('structure');
      await document.fonts.ready;
    }, input);
    const chart = page => page.locator('#baziRelationVisual');
    const svg = page => page.locator('#bzvRelationSvg');
    const select = (page, key) => svg(page).locator('[data-bzv-target="' + key + '"]');
    const clickNode = (page, key) => select(page, key).locator(':scope > circle[fill]:not([fill="none"])').first().click();
    const setMode = (page, mode) => page.evaluate(mode => setDisplayMode(mode, false), mode);
    const layer = (page, name) => chart(page).locator('[data-layer="' + name + '"]').click();
    const focus = (el, name) => el.evaluate((el, name) => el === document.activeElement && (!name || el.getAttribute('aria-pressed') === name), name);
    const state = page => page.evaluate(() => {
      const { relLayer, showRemote, motion, selectedNodeId, selectedSectorKey, selectedEdgeId, relZoomed } = BaziVisuals._state;
      return { relLayer, showRemote, motion, selectedNodeId, selectedSectorKey, selectedEdgeId, relZoomed,
        left: document.querySelector('#bzvRelScroll').scrollLeft };
    });
    const frame = page => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const geometry = page => svg(page).evaluate((node, names) => {
      const visit = x => [x.tagName, Object.fromEntries([...x.attributes].filter(a => names.includes(a.name)).map(a => [a.name,a.value])),
        [...x.children].map(visit)];
      return visit(node);
    }, [...geometryAttributes]);

    async function measure(page, label) {
      const measured = await chart(page).evaluate(root => {
        const svg = root.querySelector('#bzvRelationSvg'), view = svg.viewBox.baseVal;
        const overlap = (a,b) => Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x)>0.75 &&
          Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y)>0.75;
        const pills = [...svg.querySelectorAll('text')].filter(t => ['19', '21', '22'].includes(t.previousElementSibling?.getAttribute('height')))
          .map(t => ({ label: t.textContent, rect: t.previousElementSibling.getBBox(), text: t.getBBox(), length: t.getComputedTextLength() }));
        const nodes = [...svg.querySelectorAll('[data-bzv-target^="node-"]')].map(el => [el.getAttribute('data-bzv-target'), el.getBBox()]);
        const failures = [
          ...pills.filter(p => p.length > p.rect.width + 0.75 || p.rect.x < view.x - 0.75 || p.rect.y < view.y - 0.75 ||
            p.rect.x + p.rect.width > view.x + view.width + 0.75 || p.rect.y + p.rect.height > view.y + view.height + 0.75)
            .map(p => ['width/clip', p.label]),
          ...pills.flatMap((p,i) => pills.slice(i+1).filter(q => overlap(p.rect,q.rect)).map(q => ['pill collision',p.label,q.label])),
          ...pills.flatMap(p => nodes.filter(([, n]) => overlap(p.rect,n)).map(([n]) => ['pill/node',p.label,n]))
        ];
        const overflowing = [...root.querySelectorAll('.bzv-inspector-body,.bzv-detail-card,.bzv-detail-card-title,.bzv-toolbar,.bzv-relation-shares,.bzv-relation-shares li')]
          .filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.className);
        return { failures, overflowing, pageOverflow: document.documentElement.scrollWidth > innerWidth + 1,
          hiddenPills: pills.filter(p => p.rect.height === 22).length };
      });
      assert.equal(measured.pageOverflow, false, label);
      assert.deepEqual(measured.overflowing, [], label);
      assert.deepEqual(measured.failures, [], label);
      return measured.hiddenPills;
    }

    async function verifyFold(page, mode, label, open = false) {
      const inspector=chart(page).locator('#bzvInspectorBody');
      const fold=inspector.locator('details.bzv-detail-fold');
      if(mode==='professional'){assert.equal(await fold.count(),0);return}
      assert.equal(await fold.count(),1,label);
      assert.equal(await fold.getAttribute('open'),null,label);
      const compact=await inspector.evaluate(el=>{
        const cards=[...el.querySelectorAll('.bzv-detail-grid > .bzv-detail-card')];
        const tooWide=[el,...cards,el.querySelector('.bzv-detail-fold')].some(node=>node.scrollWidth>node.clientWidth+1);
        return {height:el.getBoundingClientRect().height,viewport:innerHeight,cards:cards.length,tooWide};
      });
      assert.equal(compact.cards,2,label);
      assert(!compact.tooWide && compact.height<=compact.viewport,label+' fits a screen vertically and has no horizontal overflow');
      if(!open)return;
      const summary=fold.locator('summary');
      await summary.focus();
      await page.keyboard.press('Space');
      assert(await fold.evaluate(el=>el.open && document.activeElement===el.querySelector('summary')));
      assert(await fold.locator('.bzv-detail-fold-content').isVisible());
      await measure(page,label+' opened detail');
      await assertAx(page,mode);
      await page.keyboard.press('Space');
      assert.equal(await fold.getAttribute('open'),null);
      assert(await summary.evaluate(el=>el===document.activeElement));
    }

    async function assertAx(page, mode) {
      const CDP = await page.context().newCDPSession(page);
      try {
        const AX = (await CDP.send('Accessibility.getFullAXTree')).nodes.filter(x => !x.ignored);
        const section = AX.find(node => node.name?.value === (mode === 'standard' ? '原局能量与流通图' : '原局日主能量与四柱位次流通图')
          && node.role?.value === 'group');
        assert(section, 'the SVG group is exposed with accessible descendants');
        const map = new Map(AX.map(n => [n.nodeId,n]));
        const children = node => (node.childIds || []).flatMap(id => {
          const child = map.get(id);
          return child ? [child, ...children(child)] : [];
        });
        const descendants = children(section);
        assert(descendants.some(n => n.role?.value === 'button' && n.name?.value?.includes('日主')));
        if (mode === 'standard') assert.doesNotMatch(descendants.flatMap(n =>
          [n.name,n.description,n.value].map(x => x?.value).filter(Boolean)).join(' '), terms);
      } finally { await CDP.detach(); }
      if (mode === 'standard') {
        assert.doesNotMatch(await chart(page).innerText(), terms);
        const attrs = await chart(page).evaluate(root => [...root.querySelectorAll('[title],[aria-label],[aria-description]')]
          .map(el => ['title','aria-label','aria-description'].map(name => el.getAttribute(name) || '').join(' ')).join(' '));
        assert.doesNotMatch(attrs, terms);
      }
    }

    const errors = [];
    for (const width of [1440,390,320]) {
      const mobile = width < 1440;
      const context = await browser.newContext({ viewport: { width, height: 930 }, hasTouch: mobile, isMobile: mobile, reducedMotion: 'reduce' });
      try {
        const before = await context.newPage();
        before.setDefaultTimeout(8000);
        await before.goto(base + 'before/bazi.html');
        await loadChart(before, dense[0]);
        await setMode(before, 'professional');
        await before.locator('#bzvRelationSvg').getByText('戌', {exact:true}).first().click();
        const beforeGeometry = await geometry(before);
        await before.close();

        for (const mode of ['standard','professional']) {
          const page = await context.newPage();
          page.setDefaultTimeout(8000);
          page.on('pageerror', error => errors.push(error.message));
          await page.goto(base + 'bazi.html');
          await loadChart(page, dense[0]);
          await setMode(page, mode);
          assert.equal(await svg(page).locator('animateMotion').count(), 0);
          const chips=chart(page).getByRole('list').filter({has:page.locator('li[data-role]')});
          if(mode==='standard'){
            assert.equal(await chips.getByRole('listitem').count(),5);
            assert.equal(await chips.locator('button,[tabindex],a').count(),0);
            await measure(page,width+' plain overview shares');
            await assertAx(page,mode);
          }else assert.equal(await chips.count(),0);
          const branch = select(page, 'node-monthBranch');
          await branch.focus();
          await page.keyboard.press('Enter');
          assert(await focus(branch, 'true'));
          assert.deepEqual(await geometry(page), beforeGeometry);
          assert.match(await chart(page).locator('#bzvRelAnnouncement').innerText(), /月令.*戌/);
          assert.equal(await measure(page, width+' '+mode+' expanded dense branch'), 3);
          await verifyFold(page,mode,width+' branch',true);
          await assertAx(page, mode);
          await branch.focus();
          await page.keyboard.press('Space');
          assert(await focus(branch, 'false'));
          assert.equal(await page.evaluate(() => BaziVisuals._state.selectedNodeId), null);
          const identifiers = await svg(page).locator('[tabindex="0"]').evaluateAll(els => els.map(el => el.dataset.bzvTarget));
          assert.equal(new Set(identifiers).size, identifiers.length);
          await select(page, identifiers[0]).focus();
          for (const id of identifiers.slice(1)) {
            await page.keyboard.press('Tab');
            assert(await focus(select(page,id)), 'Tab follows one entry per target: ' + id);
          }
          for (const key of ['node-dayMaster','node-yearStem','sector-officer']) {
            const target = select(page,key);
            if (key.startsWith('node-')) await clickNode(page,key);
            else await target.click();
            assert.equal(await target.getAttribute('aria-pressed'), 'true');
            await verifyFold(page,mode,width+' '+key,true);
            if(mode==='standard'&&process.env.BAZI_RELATION_ARTIFACTS)await chart(page).locator('.bzv-inspector').screenshot({
              path:path.join(process.env.BAZI_RELATION_ARTIFACTS,key+'-'+width+'.png')
            });
            await assertAx(page, mode);
          }
          const flowEdge = svg(page).locator('[data-bzv-target^="edge-"]').first();
          await flowEdge.focus();
          await page.keyboard.press('Space');
          assert(await focus(flowEdge, 'true'));
          await verifyFold(page,mode,width+' flow edge',true);
          await assertAx(page, mode);
          const back = chart(page).locator('#bzvInspBackBtn');
          await back.focus();
          await page.keyboard.press('Enter');
          assert(await focus(chart(page).locator('#bzvRelResetBtn')));
          assert.equal(await back.isVisible(), false);
          await layer(page, 'position');
          assert(await focus(chart(page).locator('[data-layer="position"]'), 'true'));
          const remote = chart(page).locator('#bzvRemoteBtn');
          await remote.click();
          assert.equal(await remote.getAttribute('aria-pressed'), 'true');
          assert(await focus(remote));
          const motion = chart(page).locator('#bzvMotionBtn');
          await motion.click();
          assert(await focus(motion, 'true'));
          await motion.click();
          assert(await focus(motion, 'false'));
          await svg(page).locator('[data-bzv-target^="edge-pos_gap"]').first().click();
          await verifyFold(page,mode,width+' position edge',true);
          await assertAx(page, mode);
          await clickNode(page, 'node-monthBranch');
          assert.equal(await measure(page, width+' '+mode+' matrix hidden'),3);
          await layer(page, 'interactions');
          const near = svg(page).locator('[data-bzv-target^="edge-sc"]').filter({ hasText: /日主合|遥合/ }).first();
          await near.focus();
          await page.keyboard.press('Enter');
          assert(await focus(near, 'true'));
          if (mode === 'standard') assert.match(await near.textContent(), /日主合/);
          await verifyFold(page,mode,width+' interaction edge',true);
          await assertAx(page, mode);
          await layer(page, 'flow');
          await chart(page).locator('#bzvRelResetBtn').click();
          await clickNode(page, 'node-monthBranch');
          if (mobile) {
            const zoom = chart(page).locator('#bzvRelZoomBtn');
            await zoom.click();
            assert(await focus(zoom, 'true'));
            await page.locator('#bzvRelScroll').evaluate(el => { el.scrollLeft = el.scrollWidth - el.clientWidth - 8; });
          }
          await frame(page);
          const preMode = await state(page);
          if (mobile) assert(preMode.left > 0);
          const other = mode === 'standard' ? 'professional' : 'standard';
          const switcher = page.locator('.pattern-hero button[data-display-mode="' + other + '"]');
          const visibleSwitcher = await switcher.count() ? switcher.first() :
            page.locator('[data-view-panel="structure"] button[data-display-mode="' + other + '"]').first();
          await visibleSwitcher.click();
          await frame(page);
          assert(await focus(visibleSwitcher), 'display control keeps focus');
          assert.deepEqual(await state(page), preMode);
          assert.equal(await chart(page).locator('#bzvRelAnnouncement').textContent(), '');
          await page.locator('.bazi-tabs [data-view="luck"]').click();
          await frame(page);
          assert.equal(await page.locator('#bzvRelScroll').evaluate(el => el.clientWidth), 0, 'relation scroller has been laid out hidden');
          await page.locator('.luck-detail-panel button[data-display-mode="' + mode + '"]').click();
          await frame(page);
          assert.equal(await page.locator('body').getAttribute('data-display-mode'), mode);
          await page.locator('.bazi-tabs [data-view="structure"]').click();
          await frame(page);
          assert.deepEqual(await state(page), preMode, 'cross-view mode switch across rendered frames retains relation state and scrolling');
          assert.equal(await svg(page).locator('animateMotion').count(), 0);
          for (let index=0; index<dense.length; index++) {
            await loadChart(page, dense[index]);
            await chart(page).locator('#bzvRelResetBtn').click();
            for (const view of ['flow','position','interactions']) {
              await layer(page,view);
              await chart(page).locator('#bzvRelResetBtn').click();
              for (const id of ['monthBranch','yearBranch','hourBranch']) {
                const stemButton = select(page,'node-'+id);
                await stemButton.focus();
                await page.keyboard.press('Space');
                assert(await focus(stemButton,'true'));
                assert(await measure(page, width+' '+mode+' '+index+' '+view+' '+id) > 0);
              }
            }
          }
          await layer(page, 'flow');
          await chart(page).locator('#bzvRelResetBtn').click();
          if (process.env.BAZI_RELATION_ARTIFACTS) await chart(page).screenshot({
            path:path.join(process.env.BAZI_RELATION_ARTIFACTS, mode+'-'+width+'.png')
          });
          await page.close();
          console.log('Edge relation ' + width + 'px ' + mode + ': three dense charts, direct controls, geometry, focus, AX and scroll passed');
        }
      } finally { await context.close(); }
    }
    assert.deepEqual(errors, []);
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
}

try {
  nodeChecks();
  if (process.argv.includes('--browser')) browserChecks().catch(error => { console.error(error); process.exitCode = 1; });
} catch (error) { console.error(error); process.exitCode = 1; }
