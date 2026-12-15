/* 八字分析页 · 只读双可视化模块（bazi-visuals.js）
 * 1) #baziRelationVisual：日主能量与流通图（星盘 + 2×4 四柱位次流通 + 2×4 合冲刑破）
 * 2) #baziLuckVisual：大运流年运势走势图（年度裁决与当年净力度 + 财运周期均值 + 跨年对比 + 与选运双向联动）
 * 严格只读 currentBazi 与 BaziEngine，不改动排盘、格局喜用、AI 或本地记录逻辑。 */
(function (root, factory) {
  'use strict';
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.BaziVisuals = api;
  if (root.document && typeof root.addEventListener === 'function') {
    if (root.document.readyState === 'loading') {
      root.document.addEventListener('DOMContentLoaded', api.mount);
    } else {
      api.mount();
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  const GEN_CYCLE = ['木', '火', '土', '金', '水'];
  const WX_GEN = { 木: '火', 火: '土', 土: '金', 金: '水', 水: '木' };
  const WX_CTRL = { 木: '土', 土: '水', 水: '火', 火: '金', 金: '木' };
  const STEMS = '甲乙丙丁戊己庚辛壬癸';
  const BRANCHES = '子丑寅卯辰巳午未申酉戌亥';
  const GZ60 = Array.from({ length: 60 }, (_, i) => STEMS[i % 10] + BRANCHES[i % 12]);
  const PILLAR_KEYS = ['year', 'month', 'day', 'hour'];
  const PILLAR_NAMES = ['年柱', '月柱', '日柱', '时柱'];
  const STRENGTH_WEIGHTS = {
    yearStem: 6,
    monthStem: 10,
    hourStem: 9,
    yearBranch: 8,
    monthBranch: 40,
    dayBranch: 15,
    hourBranch: 12
  };
  const SECTOR_ANGLES = [-162, -90, -18, 54, 126];
  const CX = 370;
  const CY = 290;

  const DIR_PRO_MAP = { p: '偏吉', n: '偏凶', m: '吉凶并见', u: '平稳', pending: '待判' };
  const DIR_STD_MAP = { p: '顺利', n: '多留心', m: '有好有坏', u: '平稳', pending: '暂难定论' };
  const DIST_LABELS = ['同柱上下（距 0）', '紧贴邻柱（距 1）', '隔柱作用（距 2）', '年时遥隔（距 3）'];
  const STEM_IMAGERY = {
    甲: '参天大木',
    乙: '花草藤木',
    丙: '旭日骄阳',
    丁: '烛火明灯',
    戊: '高山厚土',
    己: '田园湿土',
    庚: '刀剑矿金',
    辛: '珠玉首饰',
    壬: '江河大海',
    癸: '雨露甘霖'
  };
  const STEM_INK_COLORS = {
    甲: { c1: '#256f54', c2: '#5ea183' },
    乙: { c1: '#3c8a66', c2: '#7ab596' },
    丙: { c1: '#c85a2b', c2: '#e29d48' },
    丁: { c1: '#b54337', c2: '#de834c' },
    戊: { c1: '#8f6428', c2: '#c59d56' },
    己: { c1: '#9e7540', c2: '#c9a66b' },
    庚: { c1: '#4d5d6e', c2: '#8998a8' },
    辛: { c1: '#8b734b', c2: '#cbb17b' },
    壬: { c1: '#265378', c2: '#5d91b5' },
    癸: { c1: '#357482', c2: '#73b0bd' }
  };

  const PALETTE = {
    ink: '#263d34',
    textDark: '#211a12',
    muted: '#647269',
    gold: '#9c722f',
    line: '#cbbba0',
    paper: '#faf5ea',
    pos: '#256f54',
    posSoft: 'rgba(37, 111, 84, 0.16)',
    neg: '#b54337',
    negSoft: 'rgba(181, 67, 55, 0.16)',
    sec: '#2a7b82',
    secSoft: 'rgba(42, 123, 130, 0.14)',
    neuSoft: 'rgba(134, 118, 98, 0.12)',
    mix: '#b7791f',
    drain: '#c25929',
    bronze: '#8c5d2f',
    ctrl: '#3f5785'
  };

  const ELEMENT_AURAS = {
    木: { main: '#2f855a', light: '#a7f3d0', stroke: '#226b48' },
    火: { main: '#f59e0b', light: '#fef3c7', stroke: '#d97706' },
    土: { main: '#b5843a', light: '#f6e7c4', stroke: '#8a5d25' },
    金: { main: '#c59b38', light: '#fef6d8', stroke: '#8f6c22' },
    水: { main: '#2c6896', light: '#cfe8fa', stroke: '#215075' }
  };

  const uiState = {
    chartKey: '',
    relLayer: 'flow',
    showRemote: false,
    motion: !(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches),
    selectedNodeId: null,
    selectedSectorKey: null,
    selectedEdgeId: null,
    relZoomed: false,
    luckScope: 'near',
    luckZoomDecade: null,
    luckWindow: null,
    luckFollowSelection: false,
    luckScopeNotice: '',
    showWicks: true,
    firstDecadeFadeIn: true,
    selectedDecadeIndex: 0,
    selectedYear: null,
    hoverYear: null,
    compare: null
  };

  let mounted = false;
  let lastSnapshot = null;
  let lastLuckContext = null;
  const luckModelCache = { key: '', model: null };
  const luckSwitchHelpCleanup = new WeakMap();
  let luckJobToken = 0;

  function isCompactViewport() {
    return typeof root.innerWidth === 'number' && root.innerWidth > 0 && root.innerWidth <= 640;
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function round2(v) {
    return Math.round(v * 100) / 100;
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function svgEl(tag, attrs, children) {
    const ns = 'http://www.w3.org/2000/svg';
    const el = root.document.createElementNS(ns, tag);
    if (attrs) {
      Object.keys(attrs).forEach(k => {
        if (attrs[k] !== undefined && attrs[k] !== null) el.setAttribute(k, String(attrs[k]));
      });
    }
    if (typeof children === 'string') {
      el.textContent = children;
    } else if (Array.isArray(children)) {
      children.forEach(c => { if (c) el.appendChild(c); });
    }
    return el;
  }

  function polar(cx, cy, r, deg) {
    const rad = deg * Math.PI / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad), rad };
  }

  function annularSectorPath(cx, cy, rIn, rOut, a0Deg, a1Deg) {
    const p1 = polar(cx, cy, rOut, a0Deg);
    const p2 = polar(cx, cy, rOut, a1Deg);
    const p3 = polar(cx, cy, rIn, a1Deg);
    const p4 = polar(cx, cy, rIn, a0Deg);
    const large = Math.abs(a1Deg - a0Deg) > 180 ? 1 : 0;
    return [
      `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`,
      `A ${rOut} ${rOut} 0 ${large} 1 ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`,
      `L ${p3.x.toFixed(1)} ${p3.y.toFixed(1)}`,
      `A ${rIn} ${rIn} 0 ${large} 0 ${p4.x.toFixed(1)} ${p4.y.toFixed(1)}`,
      'Z'
    ].join(' ');
  }

  function hiddenRatioPercents(count) {
    if (count <= 1) return [100];
    if (count === 2) return [70, 30];
    return [70, 20, 10];
  }

  function nodeRadius(weight) {
    if (weight >= 35) return 24;
    if (weight >= 14) return 19;
    if (weight >= 11) return 18;
    if (weight >= 9.5) return 17;
    if (weight >= 8.5) return 16.5;
    if (weight >= 7.5) return 16;
    return 15;
  }

  function isTechnicalMode() {
    const doc = root.document;
    return !!(doc && doc.body && doc.body.getAttribute('data-display-mode') === 'professional');
  }

  function chartFingerprint(data) {
    if (!data || !data.pillars) return '';
    return JSON.stringify([
      data.pillars,
      data.gender || '',
      data.dayStem || '',
      data.time && data.time.used,
      ...(data.time?.timeUnknown === true ? [true] : []),
      data.useful && data.useful.decision && data.useful.decision.version
    ]);
  }

  function getEngineRef() {
    const eng = root.BaziEngine;
    const c = (eng && eng.constants) || {};
    return {
      eng,
      STEM_WX: c.STEM_WX || root.STEM_WX || {},
      BRANCH_WX: c.BRANCH_WX || root.BRANCH_WX || {},
      HIDDEN: c.HIDDEN || root.HIDDEN || {},
      tenGod: (eng && eng.tenGod) || root.tenGod || (() => '')
    };
  }

  // ---------- Relation Model Extraction from Live BaziProfile ----------
  function getUsefulSummary(data) {
    if (typeof root.usefulDecisionView === 'function') {
      return root.usefulDecisionView(data);
    }
    const u = data.useful || {};
    return {
      primary: u.primaryUse || u.use || [],
      secondary: u.secondaryUse || [],
      avoid: u.avoid || [],
      routes: (u.decision && u.decision.routes) || []
    };
  }

  function buildSectorMap(dayElement, scores, usefulView) {
    const idx = GEN_CYCLE.indexOf(dayElement);
    const defs = [
      { key: 'resource', name: '印星', rel: '生我', wx: GEN_CYCLE[(idx + 4) % 5], gods: ['正印', '偏印'] },
      { key: 'companion', name: '比劫', rel: '同我', wx: GEN_CYCLE[idx], gods: ['比肩', '劫财'] },
      { key: 'output', name: '食伤', rel: '我生', wx: GEN_CYCLE[(idx + 1) % 5], gods: ['食神', '伤官'] },
      { key: 'wealth', name: '财星', rel: '我克', wx: GEN_CYCLE[(idx + 2) % 5], gods: ['正财', '偏财'] },
      { key: 'officer', name: '官杀', rel: '克我', wx: GEN_CYCLE[(idx + 3) % 5], gods: ['正官', '七杀'] }
    ];
    const pri = usefulView.primary || [];
    const sec = usefulView.secondary || [];
    const avd = usefulView.avoid || [];
    return defs.map(d => {
      let role = 'neutral';
      let roleLabel = '中';
      if (pri.indexOf(d.wx) >= 0) { role = 'primaryUse'; roleLabel = '主用'; }
      else if (sec.indexOf(d.wx) >= 0) { role = 'secondaryUse'; roleLabel = '佐用'; }
      else if (avd.indexOf(d.wx) >= 0) { role = 'avoid'; roleLabel = '忌'; }
      return Object.assign({}, d, {
        score: round2((scores && scores[d.wx]) || 0),
        role,
        roleLabel
      });
    });
  }

  function buildNodes(data, sectors, engRef) {
    const pa = data.patternAnalysis || {};
    const parts = (pa.strengthScore && pa.strengthScore.parts) || [];
    const partMap = {};
    parts.forEach(pt => { partMap[pt.label] = pt; });

    const sectorByWx = {};
    sectors.forEach(s => { sectorByWx[s.wx] = s.key; });

    const defs = [
      { id: 'yearStem', pillar: 'year', pillarLabel: '年干', kind: '干', char: data.pillars.year[0], partKey: '年干' },
      { id: 'monthStem', pillar: 'month', pillarLabel: '月干', kind: '干', char: data.pillars.month[0], partKey: '月干' },
      { id: 'hourStem', pillar: 'hour', pillarLabel: '时干', kind: '干', char: data.pillars.hour[0], partKey: '时干' },
      { id: 'yearBranch', pillar: 'year', pillarLabel: '年支', kind: '支', char: data.pillars.year[1], partKey: '年支' },
      { id: 'monthBranch', pillar: 'month', pillarLabel: '月令', kind: '支', char: data.pillars.month[1], partKey: '月令', isMonthCommand: true },
      { id: 'dayBranch', pillar: 'day', pillarLabel: '日支', kind: '支', char: data.pillars.day[1], partKey: '日支' },
      { id: 'hourBranch', pillar: 'hour', pillarLabel: '时支', kind: '支', char: data.pillars.hour[1], partKey: '时支' }
    ];

    return defs.map(d => {
      const pt = partMap[d.partKey] || {};
      const weight = STRENGTH_WEIGHTS[d.id] || 0;
      if (d.kind === '干') {
        const wx = engRef.STEM_WX[d.char];
        return {
          id: d.id,
          pillar: d.pillar,
          pillarLabel: d.pillarLabel,
          kind: d.kind,
          char: d.char,
          element: wx,
          sectorKey: sectorByWx[wx],
          tenGod: engRef.tenGod(data.dayStem, d.char),
          weight,
          supportScore: round2(pt.score || 0),
          ratio: pt.ratio || 0,
          attacked: !!pt.attacked,
          attacks: pt.attacks || [],
          groupChange: pt.groupChange || null,
          stemChange: pt.stemChange || null,
          hidden: []
        };
      }
      const hiddenStems = engRef.HIDDEN[d.char] || [];
      const pcts = hiddenRatioPercents(hiddenStems.length);
      const hidden = hiddenStems.map((h, i) => ({
        stem: h,
        element: engRef.STEM_WX[h],
        tenGod: engRef.tenGod(data.dayStem, h),
        pct: pcts[i]
      }));
      const mainStem = hiddenStems[0];
      const wx = mainStem ? engRef.STEM_WX[mainStem] : engRef.BRANCH_WX[d.char];
      return {
        id: d.id,
        pillar: d.pillar,
        pillarLabel: d.pillarLabel,
        kind: d.kind,
        char: d.char,
        element: engRef.BRANCH_WX[d.char],
        sectorKey: sectorByWx[wx],
        tenGod: mainStem ? engRef.tenGod(data.dayStem, mainStem) : '',
        isMonthCommand: !!d.isMonthCommand,
        weight,
        supportScore: round2(pt.score || 0),
        ratio: pt.ratio || 0,
        attacked: !!pt.attacked,
        attacks: pt.attacks || [],
        groupChange: pt.groupChange || null,
        stemChange: pt.stemChange || null,
        hidden
      };
    });
  }

  function resolveNodeId(pillar, kind, nodes) {
    const found = nodes.find(n => n.pillar === pillar && n.kind === kind);
    if (found) return found.id;
    if (pillar === 'day' && kind === '干') return 'dayMaster';
    return null;
  }

  function resolveOutputAction(sectors, strength) {
    const outSec = (sectors || []).find(s => s.key === 'output');
    const role = (outSec && outSec.role) || 'neutral';
    if (role === 'primaryUse' || role === 'secondaryUse') return '泄秀';
    if (role === 'avoid') return '泄气';
    const st = String(strength || '');
    if (/旺|强/.test(st)) return '泄秀';
    if (/弱/.test(st)) return '泄气';
    return '生泄';
  }

  function buildFlowEdges(data, nodes, usefulView, outputAction) {
    const pa = data.patternAnalysis || {};
    const rawSteps = [];
    ((pa.interactionFlow && pa.interactionFlow.steps) || []).forEach(s => {
      rawSteps.push(Object.assign({}, s, { route: '主格作用链', sourceType: 'engine-chain' }));
    });
    ((usefulView && usefulView.routes) || []).forEach(r => {
      (r.steps || []).forEach(s => {
        rawSteps.push(Object.assign({}, s, {
          route: r.name,
          sourceType: r.priority === 'main-remedy' ? 'remedy-chain' : 'route-chain'
        }));
      });
    });

    const seen = new Set();
    const edges = [];
    rawSteps.forEach(s => {
      if (!s.left || !s.right) return;
      const fromId = resolveNodeId(s.left.pillar, s.left.kind, nodes);
      const toId = resolveNodeId(s.right.pillar, s.right.kind, nodes);
      if (!fromId || !toId || fromId === toId) return;
      const key = `${fromId}->${toId}:${s.action}:${!!s.active}`;
      if (seen.has(key)) return;
      seen.add(key);
      edges.push({
        id: `e_${edges.length + 1}`,
        fromId,
        toId,
        fromLabel: s.left.text,
        toLabel: s.right.text,
        action: s.action || '作用于',
        active: s.active !== false,
        status: s.status || '',
        text: s.text || '',
        route: s.route,
        sourceType: s.sourceType
      });
    });

    nodes.forEach(n => {
      if (n.kind === '干') {
        const rel = GEN_CYCLE.indexOf(n.element) - GEN_CYCLE.indexOf(data.dayElement);
        const mod = (rel + 5) % 5;
        let action = '助旺', fromId = n.id, toId = 'dayMaster';
        if (mod === 4) { action = '生助'; fromId = n.id; toId = 'dayMaster'; }
        else if (mod === 1) { action = outputAction || '生泄'; fromId = 'dayMaster'; toId = n.id; }
        else if (mod === 2) { action = '耗力'; fromId = 'dayMaster'; toId = n.id; }
        else if (mod === 3) { action = '克制'; fromId = n.id; toId = 'dayMaster'; }
        edges.push({
          id: `dm_${n.id}`,
          fromId,
          toId,
          fromLabel: fromId === 'dayMaster' ? `${data.dayStem}日主` : n.char + n.tenGod,
          toLabel: toId === 'dayMaster' ? `${data.dayStem}日主` : n.char + n.tenGod,
          action,
          active: !n.stemChange || n.stemChange.effect !== 'bind',
          status: '原局干透直联',
          text: `${fromId === 'dayMaster' ? `${data.dayStem}日主` : `${n.pillarLabel}${n.char}${n.tenGod}`} ${action} ${toId === 'dayMaster' ? `${data.dayStem}日主` : `${n.pillarLabel}${n.char}${n.tenGod}`}`,
          route: '原局干支与日主关系',
          sourceType: 'daymaster-link'
        });
      }
    });
    return edges;
  }

  function buildInteractions(data, nodes) {
    const inter = (data.patternAnalysis && data.patternAnalysis.interactions) || {};
    const list = [];
    (inter.branchPairs || []).forEach((bp, i) => {
      const leftId = resolveNodeId(bp.leftKey, '支', nodes);
      const rightId = resolveNodeId(bp.rightKey, '支', nodes);
      if (!leftId || !rightId) return;
      list.push({
        id: `bp_${i}`,
        kind: 'branch',
        leftId,
        rightId,
        type: bp.type,
        target: bp.target || '',
        effect: bp.effect || '',
        active: bp.active !== false,
        status: bp.status || '',
        text: bp.text || ''
      });
    });
    (inter.stemCombines || []).forEach((sc, i) => {
      const leftId = resolveNodeId(sc.leftKey, '干', nodes);
      const rightId = resolveNodeId(sc.rightKey, '干', nodes);
      if (!leftId || !rightId) return;
      list.push({
        id: `sc_${i}`,
        kind: 'stem',
        leftId,
        rightId,
        type: '天干合',
        target: sc.target || '',
        effect: sc.effect || '',
        active: sc.active !== false,
        status: sc.status || '',
        text: sc.text || ''
      });
    });
    return list;
  }

  function buildRelationModel(data) {
    const engRef = getEngineRef();
    const pa = data.patternAnalysis || {};
    const usefulView = getUsefulSummary(data);
    const sectors = buildSectorMap(data.dayElement, data.scores || {}, usefulView);
    const nodes = buildNodes(data, sectors, engRef);
    const strengthStr = data.strength || pa.strength || '';
    const outputAction = resolveOutputAction(sectors, strengthStr);
    const flowEdges = buildFlowEdges(data, nodes, usefulView, outputAction);
    const interactions = buildInteractions(data, nodes);
    const ss = pa.strengthScore || {};
    return {
      meta: {
        pillars: data.pillars,
        dayStem: data.dayStem,
        dayElement: data.dayElement,
        imagery: STEM_IMAGERY[data.dayStem] || '',
        strength: strengthStr,
        supportScore: round2(ss.support || 0),
        seasonal: ss.seasonal && ss.seasonal.available ? {
          commander: ss.seasonal.commander,
          elapsedDays: ss.seasonal.elapsedDays,
          effect: ss.seasonal.effect
        } : null,
        phenomena: (pa.elementPhenomena || []).map(x => x.canonicalName || x.name)
      },
      sectors,
      effectiveWeights: engRef.eng && typeof engRef.eng.computeNatalEffectiveWeights === 'function'
        ? engRef.eng.computeNatalEffectiveWeights(data) : { available: false, missingFields: ['computeNatalEffectiveWeights'] },
      nodes,
      flowEdges,
      interactions
    };
  }

  function computeWeightedSectorShares(model) {
    const effective = model.effectiveWeights;
    if (effective && effective.available) {
      const byKey = {};
      model.sectors.forEach(sec => { byKey[sec.key] = { raw: effective.byElement[sec.wx], pct: effective.shares[sec.wx] }; });
      return { byKey, maxPct: Math.max(1, ...Object.values(byKey).map(x => x.pct)), totalWeight: effective.total,
        baseBudget: effective.baseBudget, loss: effective.loss, available: true, label: effective.label };
    }
    const rawByWx = { 木: 0, 火: 0, 土: 0, 金: 0, 水: 0 };
    let totalWeight = 0;
    model.nodes.forEach(node => {
      const w = Number.isFinite(node.weight) ? node.weight : (STRENGTH_WEIGHTS[node.id] || 0);
      if (w <= 0) return;
      totalWeight += w;
      if (node.kind === '支' && Array.isArray(node.hidden) && node.hidden.length) {
        node.hidden.forEach(h => {
          if (rawByWx[h.element] !== undefined) {
            rawByWx[h.element] += w * ((Number(h.pct) || 0) / 100);
          }
        });
      } else if (rawByWx[node.element] !== undefined) {
        rawByWx[node.element] += w;
      }
    });
    const byKey = {};
    let maxPct = 1;
    model.sectors.forEach(sec => {
      const raw = rawByWx[sec.wx] || 0;
      const pct = totalWeight > 0 ? (raw / totalWeight) * 100 : 0;
      byKey[sec.key] = { raw, pct };
      if (pct > maxPct) maxPct = pct;
    });
    return { byKey, maxPct, totalWeight, baseBudget: 100, loss: null, available: false,
      label: '原始位置权重（未折算有效占比）', missingFields: effective ? effective.missingFields : ['effectiveWeights'] };
  }

  function weightBasisText(shares) {
    return shares.available
      ? `${shares.label} · 基础预算 ${shares.baseBudget} · 有效总量 T ${shares.totalWeight.toFixed(2)} · 折损 ${shares.loss.toFixed(2)}`
      : `${shares.label} · 有效占比不可用：${(shares.missingFields || []).join('、') || '有效总量不足'}`;
  }

  function computeSectorVisualGeometry(pct, maxPct) {
    const rIn = 55;
    const pPct = Number(pct) || 0;
    if (pPct <= 0.05) {
      return {
        tier: 'empty',
        rIn,
        rOut: 64,
        halfSpan: 20,
        labelR: 82,
        fillOpacity: 0.45,
        strokeDash: '3 2.5',
        strokeWidth: 1.15
      };
    }
    const absNorm = clamp(pPct / 55, 0, 1);
    const relNorm = maxPct > 0 ? clamp(pPct / maxPct, 0, 1) : 0;
    const blend = 0.65 * absNorm + 0.35 * relNorm;
    const p = Math.pow(blend, 0.78);
    const rOut = round2(70 + p * 68);
    const halfSpan = round2(22 + p * 12.5);
    const labelR = rOut >= 96
      ? round2(Math.min(102, rIn + (rOut - rIn) * 0.50))
      : round2(Math.max(84, rOut + 14));
    const fillOpacity = round2(0.66 + p * 0.34);
    const strokeWidth = p >= 0.7 ? 1.65 : 1.25;
    const tier = p >= 0.65 ? 'strong' : (p >= 0.3 ? 'mid' : 'weak');
    return { tier, rIn, rOut, halfSpan, labelR, fillOpacity, strokeDash: null, strokeWidth };
  }

  function computeNodePositions(model, compact) {
    const bySector = {};
    model.sectors.forEach((s, idx) => { bySector[s.key] = { idx, angle: SECTOR_ANGLES[idx], nodes: [] }; });
    model.nodes.forEach(n => {
      if (bySector[n.sectorKey]) bySector[n.sectorKey].nodes.push(n);
    });
    const pos = { dayMaster: { x: CX, y: CY, r: 46, angle: -90 } };
    Object.values(bySector).forEach(group => {
      const list = group.nodes;
      const n = list.length;
      let offsets = [0];
      let radii = compact ? [186] : [216];
      if (compact) {
        if (n === 2) { offsets = [-19, 19]; radii = [188, 188]; }
        else if (n === 3) { offsets = [-28, 0, 28]; radii = [186, 200, 186]; }
        else if (n === 4) { offsets = [-34, -11.5, 11.5, 34]; radii = [184, 204, 204, 184]; }
      } else {
        if (n === 2) { offsets = [-17, 17]; radii = [216, 216]; }
        else if (n === 3) { offsets = [-25, 0, 25]; radii = [214, 224, 214]; }
        else if (n === 4) { offsets = [-31, -10.5, 10.5, 31]; radii = [210, 234, 234, 210]; }
      }
      if (n >= 5) {
        const innerCount = Math.floor(n / 2);
        offsets = list.map((_, i) => {
          const count = i < innerCount ? innerCount : n - innerCount;
          const slot = i < innerCount ? i : i - innerCount;
          return -28 + slot * 56 / (count - 1);
        });
        radii = list.map((_, i) => (compact ? 224 : 245) + (i < innerCount ? 0 : 140));
      }
      list.forEach((node, i) => {
        const deg = group.angle + (offsets[i] || 0);
        const dist = radii[i] || (compact ? 186 : 216);
        const pt = polar(CX, CY, dist, deg);
        pos[node.id] = { x: pt.x, y: pt.y, r: nodeRadius(node.weight), angle: deg, rad: pt.rad, node, dense: n >= 5 };
      });
    });
    // Only dense charts need extra room; keep labels clear of the inner action capsules too.
    const entries = model.nodes.map(node => pos[node.id]).filter(Boolean);
    const hasDense = entries.some(np => np.dense);
    let crowded;
    do {
      crowded = entries.filter(np => {
        if (!hasDense) return false;
        const box = starNodeBounds(np, compact);
        const innerDistance = Math.hypot(Math.max(box.minX - CX, 0, CX - box.maxX), Math.max(box.minY - CY, 0, CY - box.maxY));
        return innerDistance < (compact ? 142 : 156) + 34 || entries.some(other =>
          other !== np && starBoundsOverlap(box, starNodeBounds(other, compact)));
      });
      crowded.forEach(np => {
        const pt = polar(CX, CY, Math.hypot(np.x - CX, np.y - CY) * 1.06, np.angle);
        np.x = pt.x;
        np.y = pt.y;
      });
    } while (crowded.length);
    return pos;
  }

  function starBoundsOverlap(a, b) {
    return a.minX < b.maxX + 6 && a.maxX + 6 > b.minX && a.minY < b.maxY + 6 && a.maxY + 6 > b.minY;
  }

  function starNodeBounds(np, compact) {
    const label = resolveStarNodeLabelPlacement(np, np.node, compact);
    return {
      minX: Math.min(np.x - np.r - 10, label.minX), maxX: Math.max(np.x + np.r + 10, label.maxX),
      minY: Math.min(np.y - np.r - 12, label.minY), maxY: Math.max(np.y + np.r + 12, label.maxY)
    };
  }

  function starHiddenPills(np, node, nodePos, compact) {
    const count = node.hidden.length;
    const spread = count === 1 ? [0] : (count === 2 ? [-26, 26] : [-38, 0, 38]);
    const denseChart = Object.values(nodePos).some(other => other.dense);
    let distance = np.r + (denseChart ? 80 : 44);
    let pills;
    do {
      const center = polar(np.x, np.y, distance, np.angle);
      pills = node.hidden.map((hs, hi) => {
        const sp = polar(np.x, np.y, distance, np.angle + spread[hi]);
        const x = denseChart ? center.x : clamp(sp.x, 58, 682);
        const y = denseChart ? center.y + (hi - (count - 1) / 2) * 30 : clamp(sp.y, 22, 556);
        const text = `${hs.stem}${hs.tenGod} ${hs.pct}%`;
        const width = text.length * 8.2 + 16;
        return { x, y, text, width, minX: x - width / 2 - 6, maxX: x + width / 2 + 6, minY: y - 14, maxY: y + 14 };
      });
      distance += 16;
    } while (denseChart && pills.some(pill => Object.values(nodePos).some(other =>
      other.node && starBoundsOverlap(pill, starNodeBounds(other, compact)))));
    return pills;
  }

  function roleStyle(role) {
    if (role === 'primaryUse') return { fill: PALETTE.posSoft, stroke: PALETTE.pos, text: PALETTE.pos };
    if (role === 'secondaryUse') return { fill: PALETTE.secSoft, stroke: PALETTE.sec, text: PALETTE.sec };
    if (role === 'avoid') return { fill: PALETTE.negSoft, stroke: PALETTE.neg, text: PALETTE.neg };
    return { fill: PALETTE.neuSoft, stroke: PALETTE.line, text: PALETTE.muted };
  }

  function buildDisplayFlowEdges(model) {
    const dmLinks = {};
    const chains = [];
    model.flowEdges.forEach(e => {
      if (e.sourceType === 'daymaster-link') {
        const nodeId = e.fromId === 'dayMaster' ? e.toId : e.fromId;
        dmLinks[nodeId] = e;
      } else {
        chains.push(Object.assign({}, e));
      }
    });

    const outputAction = resolveOutputAction(model.sectors, model.meta.strength);
    const relMap = {
      resource: { toDM: true, dry: '生助', wet: '生助' },
      companion: { toDM: true, dry: '助旺', wet: '助旺' },
      output: { toDM: false, dry: outputAction, wet: outputAction },
      wealth: { toDM: false, dry: '耗力', wet: '耗力' },
      officer: { toDM: true, dry: '克制', wet: '克压' }
    };

    const edges = [];
    model.nodes.forEach(node => {
      const spec = relMap[node.sectorKey];
      if (!spec) return;
      const existing = dmLinks[node.id];
      if (existing) {
        edges.push(Object.assign({}, existing, {
          nodeId: node.id,
          sectorKey: node.sectorKey,
          weight: node.weight,
          toDM: existing.toId === 'dayMaster',
          isDrain: existing.fromId === 'dayMaster' || node.sectorKey === 'officer'
        }));
        return;
      }
      const action = node.kind === '干' ? spec.dry : spec.wet;
      const fromId = spec.toDM ? node.id : 'dayMaster';
      const toId = spec.toDM ? 'dayMaster' : node.id;
      const isBound = !!(node.groupChange && node.groupChange.status === '合绊');
      edges.push({
        id: `dm_${node.id}`,
        nodeId: node.id,
        sectorKey: node.sectorKey,
        fromId,
        toId,
        fromLabel: spec.toDM ? `${node.pillarLabel}${node.char}` : `${model.meta.dayStem}日主`,
        toLabel: spec.toDM ? `${model.meta.dayStem}日主` : `${node.pillarLabel}${node.char}`,
        action,
        toDM: spec.toDM,
        active: !isBound,
        weight: node.weight,
        isDrain: !spec.toDM || node.sectorKey === 'officer',
        status: isBound ? '合绊牵制，流通受阻' : `原局干支流通（权重 ${node.weight}）`,
        text: isBound
          ? `${node.pillarLabel}${node.char} 受「${node.groupChange.name}」牵制`
          : `${spec.toDM ? node.pillarLabel + node.char : model.meta.dayStem + '日主'} ${action} ${spec.toDM ? model.meta.dayStem + '日主' : node.pillarLabel + node.char}`,
        route: '原局干支与日主关系',
        sourceType: 'daymaster-ambient'
      });
    });

    chains.forEach(c => edges.push(c));
    return edges;
  }

  function semanticStyle(action, active) {
    if (!active) {
      return { color: PALETTE.neg, marker: 'url(#bzvArrowNeg)', shape: 'orb', durFactor: 1.05 };
    }
    if (/^(生助|生|生扶|紧贴生|坐生|隔弱生|通关顺生|隔生)$/.test(action)) {
      return { color: PALETTE.pos, marker: 'url(#bzvArrowPos)', shape: 'orb', durFactor: 1.0 };
    }
    if (/^(助旺|比助|同气|扶助|遥助|隔助)$/.test(action)) {
      return { color: PALETTE.gold, marker: 'url(#bzvArrowGold)', shape: 'twin', durFactor: 0.95 };
    }
    if (action === '泄秀') {
      return { color: PALETTE.sec, marker: 'url(#bzvArrowSec)', shape: 'drop', durFactor: 0.9 };
    }
    if (action === '泄气') {
      return { color: PALETTE.drain, marker: 'url(#bzvArrowDrain)', shape: 'drop', durFactor: 0.94 };
    }
    if (/^(生泄|坐泄|隔泄)$/.test(action)) {
      return { color: PALETTE.bronze, marker: 'url(#bzvArrowBronze)', shape: 'drop', durFactor: 0.96 };
    }
    if (action === '耗力') {
      return { color: PALETTE.bronze, marker: 'url(#bzvArrowBronze)', shape: 'pill', durFactor: 1.05 };
    }
    if (/^(克压|克制|紧贴克|盖头|截脚|隔克|遥克)$/.test(action)) {
      return { color: PALETTE.neg, marker: 'url(#bzvArrowNeg)', shape: 'dart', durFactor: 0.78 };
    }
    if (action === '制' || action === '盖头·制') {
      return { color: PALETTE.ctrl, marker: 'url(#bzvArrowCtrl)', shape: 'dart', durFactor: 0.84 };
    }
    if (/^(六合|合化|自刑)$/.test(action)) {
      const isHarm = action === '自刑';
      return {
        color: isHarm ? PALETTE.neg : PALETTE.sec,
        marker: isHarm ? 'url(#bzvArrowNeg)' : 'url(#bzvArrowSec)',
        shape: 'twin',
        durFactor: 1.0
      };
    }
    return { color: PALETTE.gold, marker: 'url(#bzvArrowGold)', shape: 'orb', durFactor: 1.0 };
  }

  function appendMotionShape(parent, pathD, st, sizeScale, durSec, beginSec, fadeTail) {
    const s = sizeScale || 1;
    const makeNode = (delayOffset) => {
      let el;
      if (st.shape === 'dart') {
        el = svgEl('polygon', {
          points: `${(-5.6 * s).toFixed(1)},${(-3.5 * s).toFixed(1)} ${(5.6 * s).toFixed(1)},0 ${(-5.6 * s).toFixed(1)},${(3.5 * s).toFixed(1)} ${(-2.4 * s).toFixed(1)},0`,
          fill: st.color,
          filter: 'url(#bzvSoftGlow)',
          opacity: 0.95
        });
      } else if (st.shape === 'drop') {
        el = svgEl('path', {
          d: `M ${(-4.5 * s).toFixed(1)},${(-2.3 * s).toFixed(1)} Q ${(1.0 * s).toFixed(1)},${(-2.7 * s).toFixed(1)} ${(5.5 * s).toFixed(1)},0 Q ${(1.0 * s).toFixed(1)},${(2.7 * s).toFixed(1)} ${(-4.5 * s).toFixed(1)},${(2.3 * s).toFixed(1)} Q ${(-2.4 * s).toFixed(1)},0 ${(-4.5 * s).toFixed(1)},${(-2.3 * s).toFixed(1)} Z`,
          fill: st.color,
          filter: 'url(#bzvSoftGlow)',
          opacity: 0.92
        });
      } else if (st.shape === 'pill') {
        el = svgEl('rect', {
          x: (-4.2 * s).toFixed(1),
          y: (-2.2 * s).toFixed(1),
          width: (8.4 * s).toFixed(1),
          height: (4.4 * s).toFixed(1),
          rx: (2.2 * s).toFixed(1),
          fill: st.color,
          filter: 'url(#bzvSoftGlow)',
          opacity: 0.92
        });
      } else {
        el = svgEl('circle', {
          cx: 0, cy: 0, r: (3.2 * s).toFixed(1),
          fill: st.color,
          filter: 'url(#bzvSoftGlow)',
          opacity: 0.94
        });
      }
      const durNum = Math.max(0.1, Number(durSec) || 2);
      const rawOff = (Number(beginSec) || 0) + (delayOffset || 0);
      const negOff = -(((rawOff % durNum) + durNum) % durNum);
      const motAttrs = {
        dur: `${durNum.toFixed(2)}s`,
        begin: `${negOff.toFixed(2)}s`,
        repeatCount: 'indefinite',
        path: pathD
      };
      if (st.shape === 'dart' || st.shape === 'drop' || st.shape === 'pill') {
        motAttrs.rotate = 'auto';
      }
      el.appendChild(svgEl('animateMotion', motAttrs));
      if (fadeTail) {
        el.appendChild(svgEl('animate', {
          attributeName: 'opacity',
          values: '0;0.95;0.95;0',
          keyTimes: '0;0.18;0.84;1',
          dur: `${durNum.toFixed(2)}s`,
          begin: `${negOff.toFixed(2)}s`,
          repeatCount: 'indefinite'
        }));
      }
      parent.appendChild(el);
    };
    makeNode(0);
    if (st.shape === 'twin' && !fadeTail) {
      makeNode(0.16);
    }
  }

  // ---------- 2x4 Matrix Position Geometry & Builder ----------
  function computeMatrixPositions(model) {
    const colX = [115, 285, 455, 625];
    const stemY = 206;
    const branchY = 382;
    const stems = [];
    const branches = [];
    const byId = {};

    PILLAR_KEYS.forEach((pk, col) => {
      if (pk === 'day') {
        const dm = {
          id: 'dayMaster',
          col,
          row: 0,
          x: colX[col],
          y: stemY,
          r: 24,
          char: model.meta.dayStem,
          element: model.meta.dayElement,
          tenGod: '日主',
          pillarLabel: '日主',
          weight: 100,
          isDayMaster: true,
          node: null
        };
        stems.push(dm);
        byId[dm.id] = dm;
      } else {
        const n = model.nodes.find(x => x.pillar === pk && x.kind === '干');
        const cell = {
          id: n.id,
          col,
          row: 0,
          x: colX[col],
          y: stemY,
          r: n.weight >= 10 ? 22 : 20,
          char: n.char,
          element: n.element,
          tenGod: n.tenGod,
          pillarLabel: n.pillarLabel,
          weight: n.weight,
          isDayMaster: false,
          node: n
        };
        stems.push(cell);
        byId[cell.id] = cell;
      }

      const bn = model.nodes.find(x => x.pillar === pk && x.kind === '支');
      const bCell = {
        id: bn.id,
        col,
        row: 1,
        x: colX[col],
        y: branchY,
        r: bn.isMonthCommand ? 26 : (bn.weight >= 15 ? 23 : 21),
        char: bn.char,
        element: bn.element,
        tenGod: bn.tenGod,
        pillarLabel: bn.pillarLabel,
        weight: bn.weight,
        isDayMaster: false,
        node: bn
      };
      branches.push(bCell);
      byId[bCell.id] = bCell;
    });

    return { grid: { stems, branches }, byId, colX, stemY, branchY };
  }

  function cellIsBound(cell, model) {
    if (!cell) return false;
    if (cell.node && cell.node.groupChange && cell.node.groupChange.status === '合绊') return true;
    return (model.interactions || []).some(it =>
      it.active !== false && (it.effect === 'bind' || it.effect === 'contest') &&
      (it.leftId === cell.id || it.rightId === cell.id)
    );
  }

  function buildPositionFlowEdges(model) {
    return buildPositionFlowEdgesForView(model);
  }

  function buildPositionFlowEdgesForView(model, notes) {
    const matrix = computeMatrixPositions(model);
    const { stems, branches } = matrix.grid;
    const outputAction = resolveOutputAction(model.sectors, model.meta.strength);
    const edges = [];

    const findChain = (idA, idB) => (model.flowEdges || []).find(e =>
      e.sourceType !== 'daymaster-link' &&
      ((e.fromId === idA && e.toId === idB) || (e.fromId === idB && e.toId === idA))
    );
    const findInters = (idA, idB) => (model.interactions || []).filter(i =>
      (i.leftId === idA && i.rightId === idB) || (i.leftId === idB && i.rightId === idA)
    );

    // Tier 0: Same pillar vertical (dist = 0)
    for (let c = 0; c < 4; c++) {
      const sc = stems[c], bc = branches[c];
      const chain = findChain(sc.id, bc.id);
      const bound = cellIsBound(bc, model) || cellIsBound(sc, model);
      let from = sc, to = bc, action = '同气', bidirectional = false;

      if (WX_CTRL[sc.element] === bc.element) {
        from = sc; to = bc;
        action = (chain && chain.action === '制') ? '盖头·制' : '盖头';
      } else if (WX_CTRL[bc.element] === sc.element) {
        from = bc; to = sc;
        action = '截脚';
      } else if (WX_GEN[bc.element] === sc.element) {
        from = bc; to = sc;
        action = '坐生';
      } else if (WX_GEN[sc.element] === bc.element) {
        from = sc; to = bc;
        action = '坐泄';
      } else {
        bidirectional = true;
      }

      const active = !bound && (!chain || chain.active !== false);
      const origin = chain ? 'engine' : 'position-model';
      let status = active
        ? `同柱干支直联（${PILLAR_NAMES[c]}同柱相通）`
        : `合绊受阻（${bc.node && bc.node.groupChange ? bc.node.groupChange.name : '支受牵制'}）`;
      let text = `${from.pillarLabel}${from.char} → ${to.pillarLabel}${to.char}（${action}）`;
      if (bidirectional) text = `${sc.pillarLabel}${sc.char} 与 ${bc.pillarLabel}${bc.char} 同气相应`;
      if (chain) {
        text = action === '盖头·制' ? `${chain.text}（同柱盖头）` : `${text}；关联「${chain.text}」`;
        status = bound ? `合绊受阻：${chain.status}` : `${chain.status}（同柱盖头直达）`;
      }

      edges.push({
        id: `pos_col_${c}`,
        fromId: from.id,
        toId: to.id,
        rowType: 'vertical',
        colA: c,
        colB: c,
        dist: 0,
        isRemote: false,
        weak: false,
        bidirectional,
        action,
        active,
        origin,
        route: `${PILLAR_NAMES[c]} · 同柱上下（距 0）`,
        text,
        status
      });
    }

    // Tiers 1, 2, 3: Same-row cross-column pairs
    [
      { list: stems, row: 0, rowTag: '天干' },
      { list: branches, row: 1, rowTag: '地支' }
    ].forEach(({ list, row, rowTag }) => {
      for (let i = 0; i < 4; i++) {
        for (let j = i + 1; j < 4; j++) {
          const A = list[i], B = list[j];
          const dist = j - i;
          const pairInters = findInters(A.id, B.id);
          const chain = findChain(A.id, B.id);
          const boundAny = cellIsBound(A, model) || cellIsBound(B, model);

          if (dist === 1) {
            const bindInter = pairInters.find(x => x.effect === 'bind');
            if (bindInter) {
              edges.push({
                id: `pos_adj_${row}_${i}`,
                fromId: A.id,
                toId: B.id,
                rowType: row === 0 ? 'stem' : 'branch',
                colA: i,
                colB: j,
                dist: 1,
                isRemote: false,
                weak: false,
                bidirectional: true,
                action: '合绊',
                active: false,
                origin: 'engine',
                route: `${rowTag}紧贴邻柱（距 1）`,
                text: pairInters.map(x => x.text).join('；'),
                status: `${bindInter.text}，邻柱互牵受阻`
              });
              continue;
            }

            const isDM = A.isDayMaster || B.isDayMaster;
            let from = A, to = B, action = '比助', bidirectional = false;
            if (WX_GEN[A.element] === B.element) {
              from = A; to = B;
              action = isDM ? (to.isDayMaster ? '生助' : outputAction) : '紧贴生';
            } else if (WX_GEN[B.element] === A.element) {
              from = B; to = A;
              action = isDM ? (to.isDayMaster ? '生助' : outputAction) : '紧贴生';
            } else if (WX_CTRL[A.element] === B.element) {
              from = A; to = B;
              action = isDM ? (to.isDayMaster ? '克制' : '耗力') : '紧贴克';
            } else if (WX_CTRL[B.element] === A.element) {
              from = B; to = A;
              action = isDM ? (to.isDayMaster ? '克制' : '耗力') : '紧贴克';
            } else {
              action = isDM ? '助旺' : '比助';
              bidirectional = true;
            }

            const active = !boundAny && (!chain || chain.active !== false);
            const origin = chain ? 'engine' : 'position-model';
            const interHint = pairInters.length ? `（兼${pairInters.map(x => x.text.split('：')[0]).join('、')}）` : '';
            let text = bidirectional
              ? `${A.pillarLabel}${A.char} 与 ${B.pillarLabel}${B.char} 紧贴${action}${interHint}`
              : `${from.pillarLabel}${from.char} ${action} ${to.pillarLabel}${to.char}${interHint}`;
            let status = active
              ? `紧贴无阻，${rowTag}直接传导${interHint}`
              : `合绊牵制，邻柱传导受阻${interHint}`;
            if (chain) {
              text = `${text}；关联「${chain.text}」`;
              status = `${chain.status}${interHint}`;
            }

            edges.push({
              id: `pos_adj_${row}_${i}`,
              fromId: from.id,
              toId: to.id,
              rowType: row === 0 ? 'stem' : 'branch',
              colA: i,
              colB: j,
              dist: 1,
              isRemote: false,
              weak: false,
              bidirectional,
              action,
              active,
              origin,
              route: `${rowTag}紧贴邻柱（距 1）`,
              text,
              status
            });
            continue;
          }

          if (dist === 2) {
            const M = list[i + 1];
            const gapId = `pos_gap_${row}_${i}`;
            const interMain = pairInters[0];
            if (interMain) {
              notes?.set(gapId, { kind: 'pair', nodeId: M.id });
              const isTransform = interMain.effect === 'transform';
              const isClue = interMain.active === false || interMain.effect === 'clue';
              const actLbl = interMain.type === '天干合' ? '隔合' : (isTransform ? '六合' : (interMain.type === '刑' ? '自刑' : interMain.type));
              edges.push({
                id: gapId,
                fromId: A.id,
                toId: B.id,
                rowType: row === 0 ? 'stem' : 'branch',
                colA: i,
                colB: j,
                dist: 2,
                isRemote: false,
                weak: true,
                bidirectional: true,
                action: actLbl,
                active: !isClue,
                origin: 'engine',
                route: `${rowTag}隔柱作用（距 2 · 中隔${M.pillarLabel}${M.char}）`,
                text: interMain.text,
                status: isClue
                  ? `中隔${M.pillarLabel}${M.char}，${interMain.status}不成实合`
                  : `${interMain.text}（隔${M.pillarLabel}${M.char}，${rowTag}隔位感应）`
              });
              continue;
            }

            let from = A, to = B, relKind = 'same';
            if (WX_GEN[A.element] === B.element) { from = A; to = B; relKind = 'gen'; }
            else if (WX_GEN[B.element] === A.element) { from = B; to = A; relKind = 'gen'; }
            else if (WX_CTRL[A.element] === B.element) { from = A; to = B; relKind = 'ctrl'; }
            else if (WX_CTRL[B.element] === A.element) { from = B; to = A; relKind = 'ctrl'; }

            let action = relKind === 'gen' ? '隔生' : (relKind === 'ctrl' ? '隔克' : '比助');
            let active = true;
            let weak = true;
            let status = `隔${M.pillarLabel}${M.char}传导，力度较紧贴减弱`;

            let reason = 'weaker';
            if (boundAny) {
              reason = 'bound';
              active = false;
              status = `受合绊牵制并隔${M.pillarLabel}${M.char}，难以越位传力`;
            } else if (relKind === 'ctrl' && WX_GEN[from.element] === M.element && WX_GEN[M.element] === to.element) {
              action = '隔克';
              active = false;
              reason = 'redirected';
              status = `中柱${M.pillarLabel}${M.char}${M.element}通关（${from.element}生${M.element}生${to.element}，贪生忘克）`;
            } else if (WX_CTRL[M.element] === from.element) {
              active = false;
              reason = 'intercepted';
              status = `发力端遭中柱${M.pillarLabel}${M.char}克制拦截，隔位受阻`;
            } else if (relKind === 'gen' && WX_GEN[from.element] === M.element && WX_GEN[M.element] === to.element) {
              reason = 'passed';
              action = '通关顺生';
              weak = false;
              status = `经中柱${M.pillarLabel}${M.char}顺势通关传导`;
            } else if (relKind === 'gen' && M.element === to.element && WX_GEN[from.element] === M.element) {
              reason = 'relayed';
              action = to.isDayMaster ? '隔生' : '隔泄';
              status = `${from.pillarLabel}${from.char}借中柱${M.pillarLabel}${M.char}同气连传`;
            } else if (WX_CTRL[from.element] === M.element) {
              reason = 'divided';
              action = relKind === 'gen' ? '隔弱生' : action;
              status = `近克中柱${M.pillarLabel}${M.char}分力，隔位弱生`;
            }

            notes?.set(gapId, { kind: reason, nodeId: M.id });
            edges.push({
              id: gapId,
              fromId: from.id,
              toId: to.id,
              rowType: row === 0 ? 'stem' : 'branch',
              colA: i,
              colB: j,
              dist: 2,
              isRemote: false,
              weak,
              bidirectional: relKind === 'same',
              action,
              active,
              origin: chain ? 'engine' : 'position-model',
              route: `${rowTag}隔柱作用（距 2 · 中隔${M.pillarLabel}${M.char}）`,
              text: `${from.pillarLabel}${from.char} ↔ ${to.pillarLabel}${to.char}（${action}${active ? '' : '受阻'}）`,
              status
            });
            continue;
          }

          if (dist === 3) {
            const interRem = pairInters[0];
            if (interRem) {
              edges.push({
                id: `pos_rem_${row}`,
                fromId: A.id,
                toId: B.id,
                rowType: row === 0 ? 'stem' : 'branch',
                colA: i,
                colB: j,
                dist: 3,
                isRemote: true,
                weak: true,
                bidirectional: true,
                action: interRem.type === '天干合' ? '遥合' : interRem.type,
                active: false,
                origin: 'engine',
                route: `${rowTag}年时遥隔（距 3）`,
                text: interRem.text,
                status: `${interRem.status}（年时遥隔 3 柱，非三会/岁运引动不成实）`
              });
            } else {
              let from = A, to = B, relKind = 'same';
              if (WX_GEN[A.element] === B.element) { from = A; to = B; relKind = 'gen'; }
              else if (WX_GEN[B.element] === A.element) { from = B; to = A; relKind = 'gen'; }
              else if (WX_CTRL[A.element] === B.element) { from = A; to = B; relKind = 'ctrl'; }
              else if (WX_CTRL[B.element] === A.element) { from = B; to = A; relKind = 'ctrl'; }
              const action = relKind === 'same' ? '遥助' : (relKind === 'gen' ? '遥生' : '遥克');
              edges.push({
                id: `pos_rem_${row}`,
                fromId: from.id,
                toId: to.id,
                rowType: row === 0 ? 'stem' : 'branch',
                colA: i,
                colB: j,
                dist: 3,
                isRemote: true,
                weak: true,
                bidirectional: relKind === 'same',
                action,
                active: false,
                origin: 'position-model',
                route: `${rowTag}年时遥隔（距 3）`,
                text: `${from.pillarLabel}${from.char} ↔ ${to.pillarLabel}${to.char}（遥隔无力）`,
                status: '年时相距 3 柱，遥隔难及，通常仅作潜在线索'
              });
            }
          }
        }
      }
    });

    return edges;
  }

  function matrixEdgeGeometry(pA, pB, dist, rowType, matrix) {
    const colA = Math.min(pA.col, pB.col);
    const leftPt = pA.col <= pB.col ? pA : pB;
    const rightPt = pA.col <= pB.col ? pB : pA;

    if (dist === 0) {
      const stemCell = pA.row === 0 ? pA : pB;
      const brCell = pA.row === 1 ? pA : pB;
      const yTop = matrix.stemY + stemCell.r + 28;
      const yBot = matrix.branchY - brCell.r - 5;
      const fromY = pA.row === 0 ? yTop : yBot;
      const toY = pB.row === 0 ? yTop : yBot;
      const x = pA.x;
      return {
        d: `M ${x.toFixed(1)} ${fromY.toFixed(1)} L ${x.toFixed(1)} ${toY.toFixed(1)}`,
        d1: `M ${x.toFixed(1)} ${fromY.toFixed(1)} L ${x.toFixed(1)} ${((fromY + toY) / 2).toFixed(1)}`,
        d2: `M ${x.toFixed(1)} ${((fromY + toY) / 2).toFixed(1)} L ${x.toFixed(1)} ${toY.toFixed(1)}`,
        pillPt: { x, y: (fromY + toY) / 2 }
      };
    }

    if (pA.row !== pB.row) {
      const dx = pB.x - pA.x, dy = pB.y - pA.y;
      const len = Math.hypot(dx, dy) || 1;
      const x1 = pA.x + (dx / len) * (pA.r + 5), y1 = pA.y + (dy / len) * (pA.r + 5);
      const x2 = pB.x - (dx / len) * (pB.r + 5), y2 = pB.y - (dy / len) * (pB.r + 5);
      const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
      return {
        d: `M ${x1.toFixed(1)} ${y1.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)}`,
        d1: `M ${x1.toFixed(1)} ${y1.toFixed(1)} L ${mx.toFixed(1)} ${my.toFixed(1)}`,
        d2: `M ${mx.toFixed(1)} ${my.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)}`,
        pillPt: { x: mx, y: my }
      };
    }

    if (dist === 1) {
      const dir = pB.x > pA.x ? 1 : -1;
      const x1 = pA.x + dir * (pA.r + 5);
      const x2 = pB.x - dir * (pB.r + 5);
      const y = pA.y;
      const mx = (x1 + x2) / 2;
      return {
        d: `M ${x1.toFixed(1)} ${y.toFixed(1)} L ${x2.toFixed(1)} ${y.toFixed(1)}`,
        d1: `M ${x1.toFixed(1)} ${y.toFixed(1)} L ${mx.toFixed(1)} ${y.toFixed(1)}`,
        d2: `M ${mx.toFixed(1)} ${y.toFixed(1)} L ${x2.toFixed(1)} ${y.toFixed(1)}`,
        pillPt: { x: mx, y }
      };
    }

    const isStem = pA.row === 0 || rowType === 'stem';
    const yAnchor = isStem ? (pA.y - pA.r - 4) : 434;
    const yAnchorB = isStem ? (pB.y - pB.r - 4) : 434;
    const x1 = pA.x;
    const x2 = pB.x;
    let ctrlY;
    if (isStem) ctrlY = dist === 3 ? 16 : (colA === 0 ? 108 : 64);
    else ctrlY = dist === 3 ? 602 : (colA === 0 ? 514 : 558);

    const cpx = (x1 + x2) / 2;
    const cpy = ctrlY;
    const midX = cpx;
    const midY = 0.25 * yAnchor + 0.5 * cpy + 0.25 * yAnchorB;
    const q1x = (x1 + cpx) / 2, q1y = (yAnchor + cpy) / 2;
    const q2x = (cpx + x2) / 2, q2y = (cpy + yAnchorB) / 2;

    return {
      d: `M ${x1.toFixed(1)} ${yAnchor.toFixed(1)} Q ${cpx.toFixed(1)} ${cpy.toFixed(1)} ${x2.toFixed(1)} ${yAnchorB.toFixed(1)}`,
      d1: `M ${x1.toFixed(1)} ${yAnchor.toFixed(1)} Q ${q1x.toFixed(1)} ${q1y.toFixed(1)} ${midX.toFixed(1)} ${midY.toFixed(1)}`,
      d2: `M ${midX.toFixed(1)} ${midY.toFixed(1)} Q ${q2x.toFixed(1)} ${q2y.toFixed(1)} ${x2.toFixed(1)} ${yAnchorB.toFixed(1)}`,
      pillPt: { x: midX, y: midY },
      rawColSpan: [leftPt.col, rightPt.col]
    };
  }

  // ---------- Relation Graph Renderers (Wheel + 2x4 Matrix) ----------
  function appendSvgDefs(svg, dayElement) {
    const defs = svgEl('defs');
    const mkArrow = (id, color) => {
      const m = svgEl('marker', {
        id, viewBox: '0 0 10 10', refX: '8', refY: '5',
        markerWidth: '5.5', markerHeight: '5.5', orient: 'auto-start-reverse'
      });
      m.appendChild(svgEl('path', { d: 'M 1 1.5 L 8.5 5 L 1 8.5 z', fill: color }));
      return m;
    };
    defs.appendChild(mkArrow('bzvArrowPos', PALETTE.pos));
    defs.appendChild(mkArrow('bzvArrowGold', PALETTE.gold));
    defs.appendChild(mkArrow('bzvArrowNeg', PALETTE.neg));
    defs.appendChild(mkArrow('bzvArrowSec', PALETTE.sec));
    defs.appendChild(mkArrow('bzvArrowDrain', PALETTE.drain));
    defs.appendChild(mkArrow('bzvArrowBronze', PALETTE.bronze));
    defs.appendChild(mkArrow('bzvArrowCtrl', PALETTE.ctrl));
    defs.appendChild(mkArrow('bzvArrowMuted', PALETTE.muted));

    const softGlow = svgEl('filter', { id: 'bzvSoftGlow', x: '-60%', y: '-60%', width: '220%', height: '220%' });
    softGlow.appendChild(svgEl('feGaussianBlur', { stdDeviation: '2.0', result: 'blur' }));
    const merge = svgEl('feMerge');
    merge.appendChild(svgEl('feMergeNode', { in: 'blur' }));
    merge.appendChild(svgEl('feMergeNode', { in: 'SourceGraphic' }));
    softGlow.appendChild(merge);
    defs.appendChild(softGlow);

    const motifBlur = svgEl('filter', { id: 'bzvMotifBlur', x: '-60%', y: '-60%', width: '220%', height: '220%' });
    motifBlur.appendChild(svgEl('feGaussianBlur', { stdDeviation: '5.5' }));
    defs.appendChild(motifBlur);

    const auraColor = (ELEMENT_AURAS[dayElement] || ELEMENT_AURAS.火).main;
    const auraGrad = svgEl('radialGradient', { id: 'bzvDmAuraGrad' });
    auraGrad.appendChild(svgEl('stop', { offset: '0%', 'stop-color': auraColor, 'stop-opacity': '0.42' }));
    auraGrad.appendChild(svgEl('stop', { offset: '65%', 'stop-color': auraColor, 'stop-opacity': '0.12' }));
    auraGrad.appendChild(svgEl('stop', { offset: '100%', 'stop-color': auraColor, 'stop-opacity': '0' }));
    defs.appendChild(auraGrad);

    const dmClip = svgEl('clipPath', { id: 'bzvDmCoreClip' });
    dmClip.appendChild(svgEl('circle', { cx: 60, cy: 60, r: 44.8 }));
    defs.appendChild(dmClip);
    svg.appendChild(defs);
  }

  function renderDayMasterInkMotif(parent, cx, cy, radius, model) {
    const stem = (model && model.meta && model.meta.dayStem) || '火';
    const colors = STEM_INK_COLORS[stem] || STEM_INK_COLORS.丁;
    const c1 = colors.c1, c2 = colors.c2;
    const sc = (radius || 46) / 46;
    const tx = (cx - 60 * sc).toFixed(2);
    const ty = (cy - 60 * sc).toFixed(2);
    const outer = svgEl('g', { transform: `translate(${tx}, ${ty}) scale(${sc.toFixed(4)})` });
    const clipped = svgEl('g', { 'clip-path': 'url(#bzvDmCoreClip)' });
    const anim = !!uiState.motion;
    const clsFloat = anim ? 'bzv-anim-ink-float' : undefined;
    const clsSpin = anim ? 'bzv-anim-ink-spin' : undefined;
    const clsFlame = anim ? 'bzv-anim-ink-flame' : undefined;
    const clsRipple = anim ? 'bzv-anim-ink-ripple' : undefined;
    const clsGlint = anim ? 'bzv-anim-ink-glint' : undefined;
    const gWith = (attrs) => {
      const clean = {};
      Object.keys(attrs).forEach(k => { if (attrs[k] !== undefined) clean[k] = attrs[k]; });
      return svgEl('g', clean);
    };

    if (stem === '甲') {
      const g = gWith({ class: clsFloat, opacity: 0.24 });
      g.appendChild(svgEl('path', { d: 'M57 104 L57 42 L63 42 L63 104 Z', fill: c1, opacity: 0.55 }));
      g.appendChild(svgEl('path', { d: 'M60 20 Q42 32 32 39 Q46 37 60 32 Q74 37 88 39 Q78 32 60 20 Z', fill: c1 }));
      g.appendChild(svgEl('path', { d: 'M60 34 Q38 48 25 56 Q44 54 60 48 Q76 54 95 56 Q82 48 60 34 Z', fill: c2 }));
      g.appendChild(svgEl('path', { d: 'M60 50 Q35 66 22 76 Q43 74 60 66 Q77 74 98 76 Q85 66 60 50 Z', fill: c1, opacity: 0.72 }));
      clipped.appendChild(g);
    } else if (stem === '乙') {
      const g = gWith({ class: clsFloat, opacity: 0.28 });
      g.appendChild(svgEl('path', { d: 'M36 96 Q44 68 38 44 Q52 56 44 96 Z', fill: c1 }));
      g.appendChild(svgEl('path', { d: 'M40 95 Q64 76 86 64 Q68 85 45 98 Z', fill: c2 }));
      g.appendChild(svgEl('path', { d: 'M42 94 Q32 76 22 66 Q30 82 39 97 Z', fill: c2, opacity: 0.85 }));
      g.appendChild(svgEl('path', { d: 'M39 86 Q50 56 64 34', fill: 'none', stroke: c1, 'stroke-width': 1.4, 'stroke-linecap': 'round' }));
      g.appendChild(svgEl('circle', { cx: 65, cy: 33, r: 3.4, fill: '#d99a38', opacity: 0.85 }));
      g.appendChild(svgEl('circle', { cx: 57, cy: 43, r: 2.3, fill: '#d99a38', opacity: 0.7 }));
      clipped.appendChild(g);
    } else if (stem === '丙') {
      const glow = gWith({ class: clsFloat });
      glow.appendChild(svgEl('circle', { cx: 60, cy: 48, r: 30, fill: c2, opacity: 0.18 }));
      clipped.appendChild(glow);
      clipped.appendChild(svgEl('circle', { cx: 60, cy: 46, r: 19, fill: c1, opacity: 0.26 }));
      const raysG = gWith({ class: clsSpin, opacity: 0.22 });
      for (let a = 0; a < 360; a += 30) {
        const p1 = polar(60, 46, 22, a);
        const p2 = polar(60, 46, 27, a);
        raysG.appendChild(svgEl('line', {
          x1: p1.x.toFixed(1), y1: p1.y.toFixed(1),
          x2: p2.x.toFixed(1), y2: p2.y.toFixed(1),
          stroke: c1, 'stroke-width': 1.4, 'stroke-linecap': 'round'
        }));
      }
      clipped.appendChild(raysG);
      clipped.appendChild(svgEl('path', { d: 'M18 82 Q38 74 58 80 Q78 86 102 78 L104 92 L16 92 Z', fill: c2, opacity: 0.20 }));
      clipped.appendChild(svgEl('path', { d: 'M22 92 Q46 84 68 90 Q86 95 98 88 L98 106 L22 106 Z', fill: c1, opacity: 0.14 }));
    } else if (stem === '丁') {
      clipped.appendChild(svgEl('circle', { cx: 60, cy: 56, r: 32, fill: c2, opacity: 0.18 }));
      const fg = gWith({ class: clsFlame });
      fg.appendChild(svgEl('path', { d: 'M60 22 C73 39 74 58 60 72 C46 58 47 39 60 22 Z', fill: c1, opacity: 0.26 }));
      fg.appendChild(svgEl('path', { d: 'M60 35 C67 45 67 57 60 66 C53 57 53 45 60 35 Z', fill: c2, opacity: 0.34 }));
      clipped.appendChild(fg);
      clipped.appendChild(svgEl('path', { d: 'M44 74 C40 60 42 40 50 28 L70 28 C78 40 80 60 76 74 Z', fill: 'none', stroke: PALETTE.gold, 'stroke-width': 1.1, opacity: 0.32 }));
      clipped.appendChild(svgEl('path', { d: 'M38 78 Q60 85 82 78 L75 86 Q60 90 45 86 Z', fill: PALETTE.gold, opacity: 0.24 }));
      clipped.appendChild(svgEl('rect', { x: 57, y: 72, width: 6, height: 8, rx: 1.5, fill: c1, opacity: 0.24 }));
    } else if (stem === '戊') {
      const g = gWith({ class: clsFloat });
      g.appendChild(svgEl('path', { d: 'M14 102 L42 54 L62 78 L80 46 L108 102 Z', fill: c2, opacity: 0.22 }));
      g.appendChild(svgEl('path', { d: 'M18 104 L46 68 L60 40 L76 68 L104 104 Z', fill: c1, opacity: 0.24 }));
      g.appendChild(svgEl('path', { d: 'M46 68 L60 40 L65 56 L58 62 L52 72 Z', fill: PALETTE.paper, opacity: 0.28 }));
      g.appendChild(svgEl('path', { d: 'M24 88 Q60 82 96 89', fill: 'none', stroke: c1, 'stroke-width': 1.2, opacity: 0.28 }));
      clipped.appendChild(g);
    } else if (stem === '己') {
      const g = gWith({ class: clsFloat });
      g.appendChild(svgEl('path', { d: 'M26 58 Q60 54 94 58 L106 104 L14 104 Z', fill: c2, opacity: 0.16 }));
      g.appendChild(svgEl('polygon', { points: '34,63 58,63 49,81 18,81', fill: c1, opacity: 0.18 }));
      g.appendChild(svgEl('polygon', { points: '66,63 90,63 102,81 62,81', fill: '#5b8c7a', opacity: 0.16 }));
      g.appendChild(svgEl('polygon', { points: '18,84 48,84 41,102 14,102', fill: c2, opacity: 0.24 }));
      g.appendChild(svgEl('polygon', { points: '62,84 102,84 106,102 58,102', fill: c1, opacity: 0.22 }));
      g.appendChild(svgEl('path', { d: 'M61 58 Q56 76 52 86 Q48 96 47 104', fill: 'none', stroke: '#5d94a6', 'stroke-width': 3.2, 'stroke-linecap': 'round', opacity: 0.28 }));
      g.appendChild(svgEl('path', { d: 'M20 71 L100 71 M15 83 L105 83', fill: 'none', stroke: c1, 'stroke-width': 1, opacity: 0.28 }));
      g.appendChild(svgEl('path', { d: 'M35 55 Q42 48 48 55 Q54 49 60 55', fill: 'none', stroke: c1, 'stroke-width': 1.2, opacity: 0.26 }));
      clipped.appendChild(g);
    } else if (stem === '庚') {
      clipped.appendChild(svgEl('path', {
        d: 'M26 30 Q60 18 93 34', fill: 'none', stroke: c2, 'stroke-width': 1.3, 'stroke-dasharray': '14 4', opacity: 0.28
      }));
      const sw = svgEl('g', { opacity: 0.30 });
      sw.appendChild(svgEl('polygon', { points: '90,22 79,27 39,77 45,83 86,33', fill: c1 }));
      sw.appendChild(svgEl('polygon', { points: '90,22 86,33 45,83 42,80', fill: c2 }));
      sw.appendChild(svgEl('line', { x1: 89, y1: 23, x2: 42, y2: 80, stroke: PALETTE.paper, 'stroke-width': 1.2 }));
      sw.appendChild(svgEl('path', { d: 'M34 71 Q41 75 45 79 Q49 83 53 87 L48 91 Q42 84 32 76 Z', fill: PALETTE.gold }));
      sw.appendChild(svgEl('line', { x1: 39, y1: 83, x2: 31, y2: 93, stroke: c1, 'stroke-width': 3.2, 'stroke-linecap': 'round' }));
      sw.appendChild(svgEl('circle', { cx: 30, cy: 94, r: 3, fill: PALETTE.gold }));
      clipped.appendChild(sw);
      const glintAttrs = { d: 'M89 19 L90.2 22.8 L94 24 L90.2 25.2 L89 29 L87.8 25.2 L84 24 L87.8 22.8 Z', fill: PALETTE.gold, opacity: 0.55 };
      if (clsGlint) glintAttrs.class = clsGlint;
      clipped.appendChild(svgEl('path', glintAttrs));
    } else if (stem === '辛') {
      const g = gWith({ class: clsFloat, opacity: 0.28 });
      g.appendChild(svgEl('polygon', { points: '60,24 84,40 88,66 60,92 32,66 36,40', fill: c2 }));
      g.appendChild(svgEl('polygon', { points: '60,33 75,44 77,63 60,81 43,63 45,44', fill: PALETTE.paper, opacity: 0.38 }));
      g.appendChild(svgEl('line', { x1: 60, y1: 24, x2: 60, y2: 92, stroke: c1, 'stroke-width': 0.9 }));
      g.appendChild(svgEl('line', { x1: 32, y1: 66, x2: 88, y2: 66, stroke: c1, 'stroke-width': 0.9 }));
      g.appendChild(svgEl('circle', { cx: 84, cy: 34, r: 4.5, fill: c1, opacity: 0.65 }));
      g.appendChild(svgEl('path', { d: 'M33 34 L34.5 38.5 L39 40 L34.5 41.5 L33 46 L31.5 41.5 L27 40 L31.5 38.5 Z', fill: PALETTE.gold, opacity: 0.9 }));
      clipped.appendChild(g);
    } else if (stem === '壬') {
      const g = gWith({ class: clsFloat, opacity: 0.26 });
      g.appendChild(svgEl('path', { d: 'M14 78 Q30 62 48 74 T82 70 T106 76 L106 106 L14 106 Z', fill: c1 }));
      g.appendChild(svgEl('path', { d: 'M14 86 Q34 73 56 85 T94 82 L106 86 L106 106 L14 106 Z', fill: c2 }));
      g.appendChild(svgEl('path', { d: 'M24 72 Q33 61 44 69 Q41 72 35 71', fill: 'none', stroke: c1, 'stroke-width': 1.6, 'stroke-linecap': 'round' }));
      g.appendChild(svgEl('path', { d: 'M64 68 Q75 56 87 66 Q83 70 76 69', fill: 'none', stroke: c1, 'stroke-width': 1.6, 'stroke-linecap': 'round' }));
      clipped.appendChild(g);
    } else if (stem === '癸') {
      const drops = svgEl('g', { opacity: 0.28, stroke: c1, 'stroke-width': 1.2, 'stroke-linecap': 'round' });
      [[36,26,29,41],[48,22,41,37],[74,25,67,40],[86,33,79,48],[31,48,24,63],[89,53,82,68]].forEach(([x1,y1,x2,y2]) => {
        drops.appendChild(svgEl('line', { x1, y1, x2, y2 }));
      });
      clipped.appendChild(drops);
      const rg = gWith({ class: clsRipple, opacity: 0.32 });
      rg.appendChild(svgEl('ellipse', { cx: 60, cy: 87, rx: 26, ry: 7.5, fill: 'none', stroke: c1, 'stroke-width': 1.3 }));
      rg.appendChild(svgEl('ellipse', { cx: 60, cy: 87, rx: 15, ry: 4.2, fill: c2, 'fill-opacity': 0.35, stroke: c1, 'stroke-width': 1.1 }));
      rg.appendChild(svgEl('circle', { cx: 60, cy: 85, r: 2.2, fill: c1 }));
      clipped.appendChild(rg);
    }

    outer.appendChild(clipped);
    parent.appendChild(outer);
  }

  function mapMarkerId(baseMarker) {
    return String(baseMarker || '')
      .replace('#arrow', '#bzvArrow')
      .replace('#bzvArrow', '#bzvArrow');
  }

  function resolveSemanticStyle(action, active) {
    const raw = semanticStyle(action, active);
    const idMap = {
      'url(#bzvArrowPos)': 'url(#bzvArrowPos)',
      'url(#bzvArrowGold)': 'url(#bzvArrowGold)',
      'url(#bzvArrowNeg)': 'url(#bzvArrowNeg)',
      'url(#bzvArrowSec)': 'url(#bzvArrowSec)',
      'url(#bzvArrowDrain)': 'url(#bzvArrowDrain)',
      'url(#bzvArrowBronze)': 'url(#bzvArrowBronze)',
      'url(#bzvArrowCtrl)': 'url(#bzvArrowCtrl)'
    };
    return Object.assign({}, raw, { marker: idMap[raw.marker] || mapMarkerId(raw.marker) });
  }

  function resolveStarNodeLabelPlacement(np, node, compact) {
    const cosA = Math.cos(np.rad);
    const sinA = Math.sin(np.rad);
    const labelText = `${node.pillarLabel}·${node.tenGod}`;
    if (compact) {
      const placeAbove = sinA < -0.55;
      const lx = np.x;
      const ly = placeAbove
        ? (np.y - np.r - (node.isMonthCommand ? 13 : 8))
        : (np.y + np.r + 14);
      const estW = labelText.length * 12.8 + 8;
      return {
        x: lx,
        y: ly,
        anchor: 'middle',
        fontSize: 12.5,
        useHalo: true,
        minX: lx - estW * 0.52,
        maxX: lx + estW * 0.52,
        minY: ly - 14,
        maxY: ly + 6,
        text: labelText
      };
    }
    const lx = np.x + cosA * (np.r + 14);
    const ly = np.y + sinA * (np.r + 14) + (sinA > 0.5 ? 8 : (sinA < -0.5 ? -3 : 4));
    const estW = (node.pillarLabel.length + 1 + node.tenGod.length) * 11.5 + 6;
    const anchor = cosA > 0.35 ? 'start' : (cosA < -0.35 ? 'end' : 'middle');
    let minX, maxX;
    if (cosA > 0.35) {
      minX = lx - 4;
      maxX = lx + estW;
    } else if (cosA < -0.35) {
      minX = lx - estW;
      maxX = lx + 4;
    } else {
      minX = lx - estW * 0.52;
      maxX = lx + estW * 0.52;
    }
    return {
      x: lx,
      y: ly,
      anchor,
      fontSize: 11.5,
      useHalo: false,
      minX,
      maxX,
      minY: ly - 16,
      maxY: ly + 14,
      text: labelText
    };
  }

  function computeStarWheelViewBox(model, nodePos, displayEdges, compact) {
    const isCompact = compact !== undefined ? !!compact : isCompactViewport();
    const baseSpan = isCompact ? 148 : 152;
    const pillR = isCompact ? 142 : 156;
    let minX = CX - baseSpan;
    let maxX = CX + baseSpan;
    let minY = CY - baseSpan;
    let maxY = CY + baseSpan;

    (model.nodes || []).forEach(node => {
      const np = nodePos[node.id];
      if (!np) return;
      minX = Math.min(minX, np.x - np.r - 10);
      maxX = Math.max(maxX, np.x + np.r + 10);
      minY = Math.min(minY, np.y - np.r - 12);
      maxY = Math.max(maxY, np.y + np.r + 12);

      if (node.isMonthCommand) {
        maxX = Math.max(maxX, np.x + np.r * 0.76 + 10);
        minY = Math.min(minY, np.y - np.r * 0.76 - 10);
      }

      const lbl = resolveStarNodeLabelPlacement(np, node, isCompact);
      minX = Math.min(minX, lbl.minX);
      maxX = Math.max(maxX, lbl.maxX);
      minY = Math.min(minY, lbl.minY);
      maxY = Math.max(maxY, lbl.maxY);

      if (uiState.selectedNodeId === node.id && node.kind === '支' && node.hidden && node.hidden.length) {
        starHiddenPills(np, node, nodePos, isCompact).forEach(pill => {
          minX = Math.min(minX, pill.minX);
          maxX = Math.max(maxX, pill.maxX);
          minY = Math.min(minY, pill.minY);
          maxY = Math.max(maxY, pill.maxY);
        });
      }
    });

    (displayEdges || []).forEach(e => {
      if (!e.nodeId || !nodePos[e.nodeId]) return;
      const pillPt = polar(CX, CY, pillR, nodePos[e.nodeId].angle);
      minX = Math.min(minX, pillPt.x - 34);
      maxX = Math.max(maxX, pillPt.x + 34);
      minY = Math.min(minY, pillPt.y - 14);
      maxY = Math.max(maxY, pillPt.y + 14);
    });
    if (Object.values(nodePos).some(np => np.dense)) {
      minX = Math.min(minX, CX - pillR - 34);
      maxX = Math.max(maxX, CX + pillR + 34);
      minY = Math.min(minY, CY - pillR - 14);
      maxY = Math.max(maxY, CY + pillR + 14);
    }

    const pad = isCompact ? 10 : 14;
    let x0 = minX - pad;
    let y0 = minY - pad;
    let x1 = maxX + pad;
    let y1 = maxY + pad;

    const minHalfW = 210;
    const halfW = Math.max(minHalfW, CX - x0, x1 - CX);
    x0 = Math.floor(CX - halfW);
    let w = (CX - x0) * 2;
    let h = y1 - y0;
    const minH = isCompact ? 360 : 380;
    if (h < minH) {
      const midY = (y0 + y1) / 2;
      h = minH;
      y0 = midY - h / 2;
    }
    h = Math.ceil(y0 + h) - Math.floor(y0);
    y0 = Math.floor(y0);
    return { x: x0, y: y0, w, h, str: `${x0} ${y0} ${w} ${h}` };
  }

  const REL_FLOW_WORDS = {
    生助: '生扶', 助旺: '帮身', 泄秀: '发挥', 泄气: '耗气',
    生泄: '外泄', 耗力: '耗力', 克制: '制约', 克压: '压制'
  };
  const REL_POSITION_WORDS = {
    ...REL_FLOW_WORDS, 同气: '同气', 盖头: '上克', '盖头·制': '上制下', 截脚: '下克',
    坐生: '下生', 坐泄: '上生', 合绊: '牵绊', 紧贴生: '相邻生', 紧贴克: '相邻克',
    比助: '同助', 通关顺生: '借中顺生', 隔合: '隔合', 隔生: '隔生', 隔克: '隔克',
    隔泄: '隔泄', 隔弱生: '隔弱生', 遥合: '远合', 遥助: '远助', 遥生: '远生', 遥克: '远克',
    六合: '相合', 自刑: '自刑', 冲: '冲', 刑: '刑', 害: '害', 破: '破'
  };
  const REL_DISTANCE_WORDS = ['同柱', '相邻', '隔柱', '远距'];
  const REL_SECTOR_JOBS = {
    resource: '为自己提供帮助和支撑', companion: '同类力量帮身，也可能互相竞争',
    output: '把自身力量用在表达、发挥和产出',
    wealth: '把力量用在争取和管理资源', officer: '约束自身，也可能带来规则与压力'
  };
  const REL_PHENOMENA = {
    土厚埋金: '土势太重，金的作用不易发挥', 木多火塞: '木势太重，弱火难以接住这份帮助',
    火多土焦: '火势太重，土偏燥而难以稳定承接', 金多水浊: '金势太重，弱水较难流动',
    水多木漂: '水势太重，根浅的木较难扎稳', 水多金沉: '弱金把力量大量转给水，自身较难维持',
    木盛水缩: '弱水持续供给过盛的木，自身力量受到消耗',
    火多木焚: '弱木持续供给过旺的火，自身力量受到消耗',
    土多火晦: '弱火持续供给过重的土，自身力量受到消耗',
    金多土变: '弱土持续供给过重的金，稳定承接较难'
  };
  const REL_CHAIN_WORDS = { 生: '相生', 克: '相克', 制: '制约', 泄: '外泄', 通关: '借中传递', 相助: '相助' };
  const REL_UNKNOWN = '这里有一项相互作用，能否充分发挥还要结合其他条件。';
  const REL_FALLBACK = '按出生四柱的位置示意力量分布，日主强弱请参照上方判断。';

  function relationShareTier(pct) {
    if (!Number.isFinite(pct) || pct < 0) return '资料不足';
    if (pct <= 0.05) return '极微';
    if (pct < 12) return '偏少';
    if (pct < 25) return '适中';
    return pct < 38 ? '较强' : '很强';
  }

  function relationBalancePlain(shares) {
    if (!shares.available) return REL_FALLBACK;
    const keys = ['resource', 'companion', 'output', 'wealth', 'officer'];
    const values = keys.map(key => shares.byKey[key]?.pct);
    if (!values.every(Number.isFinite) || values.every(value => value === 0)) return '当前资料不足，无法比较两类力量。';
    const [resource, companion, output, wealth, officer] = values;
    const diff = resource + companion - (output + wealth + officer);
    if (Math.abs(diff) < 5) return '图中帮扶与消耗压力两类大致相当';
    const degree = Math.abs(diff) >= 15 ? '明显多于' : '略多于';
    return diff > 0 ? '图中帮扶类' + degree + '消耗与压力类' : '图中消耗与压力类' + degree + '帮扶类';
  }

  function relationDominantPlain(sectors, shares) {
    const pcts = sectors.map(sector => shares.byKey[sector.key]?.pct);
    if (!shares.available || !pcts.every(Number.isFinite)) return '';
    const max = Math.max(...pcts);
    if (max <= 0) return '';
    const names = sectors.filter((_, i) => Math.abs(pcts[i] - max) <= 1e-8).map(sector => sector.wx);
    return (names.length > 1 ? '并列较突出：' : '最突出：') + names.join('、');
  }

  function relationPositionLabel(edge, technical = true) {
    const action = technical ? edge.action : (REL_POSITION_WORDS[edge.action] || '相互作用');
    return action + (edge.active ? '' : '✕');
  }

  function relationInteractionTag(inter, dist, technical = true) {
    if (technical) {
      if (inter.type === '天干合') return '遥合✕';
      if (inter.type === '六合') return inter.effect === 'transform' ? '合化' : (inter.effect === 'bind' ? '合绊' : '六合');
      return inter.type;
    }
    if (inter.effect === 'daymaster-combine') return '日主合';
    if (inter.effect === 'transform') return '合化';
    if (inter.effect === 'contest') return '争合';
    if (inter.effect === 'bind') return '牵绊';
    if (inter.status === '力量悬殊，合意未绊') return '未绊';
    if (inter.effect === 'clue') return dist >= 3 ? '远合✕' : '隔合✕';
    if (inter.type === '六合' || inter.type === '天干合') return '相合';
    return ['冲', '刑', '害', '破'].includes(inter.type) ? inter.type : '作用';
  }

  function relationInteractionLabel(items, dist, technical = true) {
    const prefix = technical ? ['同柱', '紧贴', '隔柱', '遥隔'][dist] : REL_DISTANCE_WORDS[dist];
    return prefix + '·' + items.map(item => relationInteractionTag(item, dist, technical)).join('·');
  }

  function relationHiddenLabel(hidden, index, count, technical = true) {
    const tier = index === 0 ? '主气' : index === 1 && count === 3 ? '中气' : '余气';
    return `${hidden.stem}${hidden.tenGod} ${technical ? hidden.pct + '%' : tier}`;
  }

  function relationNodeName(model, id, technical = true) {
    if (technical) return describeRefNode(model, id);
    if (id === 'dayMaster') return model.meta.dayStem + '日主';
    const node = model.nodes.find(n => n.id === id);
    return node ? node.pillarLabel + '「' + node.char + '」' + node.tenGod : '所选干支';
  }

  function bindRelationTarget(el, key, label, selected, activate) {
    el.addEventListener('click', activate);
    if (!key) return;
    el.setAttribute('data-bzv-target', key);
    el.setAttribute('role', 'button');
    el.setAttribute('tabindex', '0');
    el.setAttribute('aria-label', label);
    el.setAttribute('aria-pressed', String(!!selected));
    el.addEventListener('keydown', event => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      if (!event.repeat) activate();
    });
  }

  function selectRelationItem(field, id, update) {
    const next = field === 'selectedEdgeId' || uiState[field] !== id ? id : null;
    uiState.selectedNodeId = uiState.selectedSectorKey = uiState.selectedEdgeId = null;
    uiState[field] = next;
    update(next ? field : 'overview');
  }

  function renderStarWheelView(svg, model, weightedShares, displayEdges, onUpdate, technical = true) {
    const P = PALETTE;
    const compact = isCompactViewport();
    const nodePos = computeNodePositions(model, compact);
    if (typeof svg.setAttribute === 'function') {
      svg.setAttribute('viewBox', compact || Object.values(nodePos).some(np => np.dense)
        ? computeStarWheelViewBox(model, nodePos, displayEdges, compact).str : '0 0 740 580');
    }

    const genRingPath = `M ${CX} ${CY - 142} A 142 142 0 1 1 ${(CX - 0.1).toFixed(1)} ${CY - 142} Z`;
    svg.appendChild(svgEl('path', {
      d: genRingPath, fill: 'none', stroke: P.line,
      'stroke-width': 1, 'stroke-dasharray': '3 4', opacity: 0.65
    }));
    svg.appendChild(svgEl('circle', {
      cx: CX, cy: CY, r: 96, fill: 'none', stroke: P.line,
      'stroke-width': 0.8, 'stroke-dasharray': '2 4', opacity: 0.42
    }));

    const sectorShapeGroup = svgEl('g');
    const sectorLabelGroup = svgEl('g');
    model.sectors.forEach((sec, idx) => {
      const cAngle = SECTOR_ANGLES[idx];
      const share = weightedShares.byKey[sec.key] || { pct: 0, raw: 0 };
      const geom = computeSectorVisualGeometry(share.pct, weightedShares.maxPct);
      const a0 = cAngle - geom.halfSpan;
      const a1 = cAngle + geom.halfSpan;
      const rIn = geom.rIn;
      const rOut = geom.rOut;
      const st = roleStyle(sec.role);
      const isSel = uiState.selectedSectorKey === sec.key;
      const dimmed = uiState.selectedSectorKey && !isSel;

      const pathD = annularSectorPath(CX, CY, rIn, rOut, a0, a1);
      const g = svgEl('g', { style: 'cursor:pointer', opacity: dimmed ? 0.35 : 1 });
      const wedgeAttrs = {
        d: pathD,
        fill: st.fill,
        'fill-opacity': isSel ? 0.95 : geom.fillOpacity,
        stroke: isSel ? P.textDark : st.stroke,
        'stroke-width': isSel ? 2.4 : geom.strokeWidth
      };
      if (geom.strokeDash && !isSel) {
        wedgeAttrs['stroke-dasharray'] = geom.strokeDash;
      }
      const wedge = svgEl('path', wedgeAttrs);
      if (sec.role === 'avoid' && uiState.motion && !dimmed) {
        wedge.classList.add('bzv-anim-disease');
      }
      g.appendChild(wedge);
      const pick = () => selectRelationItem('selectedSectorKey', sec.key, onUpdate);
      const shareLabel = (technical ? share.pct.toFixed(1) + '%' : relationShareTier(share.pct));
      g.addEventListener('click', pick);
      sectorShapeGroup.appendChild(g);

      const labelR = geom.labelR;
      const lp = polar(CX, CY, labelR, cAngle);
      const lg = svgEl('g', { style: 'cursor:pointer', opacity: dimmed ? 0.35 : 1 });
      const haloStyle = `paint-order:stroke; stroke:${P.paper}; stroke-width:3.5px; stroke-linejoin:round;`;
      lg.appendChild(svgEl('text', {
        x: lp.x.toFixed(1), y: (lp.y - (compact ? 4 : 3.5)).toFixed(1),
        'text-anchor': 'middle', 'font-size': compact ? 13 : 11.5, 'font-weight': 600, fill: P.textDark,
        style: haloStyle
      }, `${sec.name}·${sec.wx}`));
      const roleTag = sec.role === 'avoid' ? ' 忌' : (sec.roleLabel === '中' ? '' : ` ${sec.roleLabel}`);
      lg.appendChild(svgEl('text', {
        x: lp.x.toFixed(1), y: (lp.y + (compact ? 11.5 : 10.5)).toFixed(1),
        'text-anchor': 'middle', 'font-size': compact ? 11.5 : 10.5, 'font-weight': 600,
        fill: st.text, class: 'bzv-tabular', style: haloStyle
      }, shareLabel + roleTag));
      bindRelationTarget(lg, 'sector-' + sec.key, sec.name + '·' + sec.wx + ' ' + shareLabel +
        (sec.roleLabel === '中' ? '' : ' ' + sec.roleLabel), isSel, pick);
      sectorLabelGroup.appendChild(lg);

      const arrowAngle = cAngle + 36;
      const ap = polar(CX, CY, 142, arrowAngle);
      sectorShapeGroup.appendChild(svgEl('path', {
        d: 'M -3.5 -2.5 L 3.5 0 L -3.5 2.5 z',
        fill: P.gold,
        opacity: 0.6,
        transform: `translate(${ap.x.toFixed(1)}, ${ap.y.toFixed(1)}) rotate(${arrowAngle + 90})`
      }));
    });
    svg.appendChild(sectorShapeGroup);

    const edgeLineGroup = svgEl('g');
    const edgePillGroup = svgEl('g');
    const dmEdges = displayEdges.filter(e => e.sourceType === 'daymaster-link' || e.sourceType === 'daymaster-ambient');
    const groupsMap = {};
    dmEdges.forEach(edge => {
      const gKey = `${edge.sectorKey}|${edge.action}|${edge.active ? '1' : '0'}`;
      if (!groupsMap[gKey]) {
        groupsMap[gKey] = {
          key: gKey,
          sectorKey: edge.sectorKey,
          action: edge.action,
          active: edge.active,
          toDM: edge.toDM,
          edges: []
        };
      }
      groupsMap[gKey].edges.push(edge);
    });

    const hasFocusFilter = (uiState.selectedNodeId && uiState.selectedNodeId !== 'dayMaster') ||
      uiState.selectedEdgeId || uiState.selectedSectorKey;

    Object.values(groupsMap).forEach((grp, gIdx) => {
      grp.edges.sort((a, b) => nodePos[a.nodeId].angle - nodePos[b.nodeId].angle);
      let meanAngle = grp.edges.reduce((acc, e) => acc + nodePos[e.nodeId].angle, 0) / grp.edges.length;
      if (grp.edges.some(e => nodePos[e.nodeId].dense)) {
        const siblings = Object.values(groupsMap).filter(g => g.sectorKey === grp.sectorKey);
        if (siblings.length > 1) {
          const sectorIndex = model.sectors.findIndex(s => s.key === grp.sectorKey);
          const halfSpan = Math.max(16, (siblings.length - 1) * 11);
          meanAngle = SECTOR_ANGLES[sectorIndex] - halfSpan + 2 * halfSpan * siblings.indexOf(grp) / (siblings.length - 1);
        }
      }
      const totalWeight = grp.edges.reduce((acc, e) => acc + (e.weight || 8), 0);
      const st = resolveSemanticStyle(grp.action, grp.active);
      const primaryEdge = grp.edges.slice().sort((a, b) => (b.weight || 0) - (a.weight || 0))[0];

      const edgeFocused = (e) => {
        if (!hasFocusFilter) return true;
        if (uiState.selectedNodeId && uiState.selectedNodeId !== 'dayMaster') return e.nodeId === uiState.selectedNodeId;
        if (uiState.selectedEdgeId) return e.id === uiState.selectedEdgeId;
        if (uiState.selectedSectorKey) return e.sectorKey === uiState.selectedSectorKey;
        return true;
      };
      const grpFocused = grp.edges.some(edgeFocused);
      const trunkSel = grp.edges.some(e => uiState.selectedEdgeId === e.id);
      const trunkOpacity = trunkSel ? 1 : (grpFocused ? (grp.active ? 0.88 : 0.92) : 0.14);
      const trunkWidth = Math.min(4.0, Math.max(1.7, 1.45 + totalWeight / 26));

      const pillR = compact ? 142 : 156;
      const juncR = compact ? 160 : 178;
      const ctrlR = compact ? 170 : 190;
      const cInner = polar(CX, CY, 52, meanAngle);
      const pillPt = polar(CX, CY, pillR, meanAngle);
      const juncPt = polar(CX, CY, juncR, meanAngle);

      if (grp.edges.length === 1) {
        const e = grp.edges[0];
        const np = nodePos[e.nodeId];
        const outerR = Math.hypot(np.x - CX, np.y - CY) - np.r - 4;
        const cOuter = polar(CX, CY, outerR, meanAngle);
        const fromPt = grp.toDM ? cOuter : cInner;
        const toPt = grp.toDM ? cInner : cOuter;
        const dFull = `M ${fromPt.x.toFixed(1)} ${fromPt.y.toFixed(1)} L ${toPt.x.toFixed(1)} ${toPt.y.toFixed(1)}`;
        const eg = svgEl('g', { style: 'cursor:pointer', opacity: trunkOpacity });

        if (!grp.active) {
          const d1 = `M ${fromPt.x.toFixed(1)} ${fromPt.y.toFixed(1)} L ${pillPt.x.toFixed(1)} ${pillPt.y.toFixed(1)}`;
          const d2 = `M ${pillPt.x.toFixed(1)} ${pillPt.y.toFixed(1)} L ${toPt.x.toFixed(1)} ${toPt.y.toFixed(1)}`;
          eg.appendChild(svgEl('path', {
            d: d1, fill: 'none', stroke: st.color, 'stroke-width': trunkWidth, 'stroke-dasharray': '5 3'
          }));
          eg.appendChild(svgEl('path', {
            d: d2, fill: 'none', stroke: st.color, 'stroke-width': Math.max(1.3, trunkWidth - 0.5),
            'stroke-dasharray': '3 5', opacity: 0.42, 'marker-end': st.marker
          }));
          if (uiState.motion && grpFocused) {
            appendMotionShape(eg, d1, st, 0.95, (1.8 * st.durFactor).toFixed(2), (gIdx * 0.31).toFixed(2), true);
            eg.appendChild(svgEl('circle', {
              cx: pillPt.x.toFixed(1), cy: pillPt.y.toFixed(1), r: 12,
              fill: 'none', stroke: st.color, 'stroke-width': 1.2, class: 'bzv-anim-block'
            }));
          }
        } else {
          eg.appendChild(svgEl('path', {
            d: dFull, fill: 'none', stroke: st.color, 'stroke-width': trunkSel ? 3.2 : trunkWidth,
            'marker-end': st.marker
          }));
          if (uiState.motion && grpFocused) {
            const cnt = (e.weight >= 35 || trunkSel) ? 3 : (e.weight >= 14 ? 2 : 1);
            const sc = e.weight >= 35 ? 1.12 : 0.95;
            const dur = (trunkSel ? 1.75 : 2.35) * st.durFactor;
            for (let k = 0; k < cnt; k++) {
              appendMotionShape(eg, dFull, st, sc, dur.toFixed(2), (k * (dur / cnt) + gIdx * 0.27).toFixed(2), false);
            }
          }
        }
        eg.addEventListener('click', () => selectRelationItem('selectedEdgeId', e.id, onUpdate));
        edgeLineGroup.appendChild(eg);
      } else {
        const trunkFrom = grp.toDM ? juncPt : cInner;
        const trunkTo = grp.toDM ? cInner : juncPt;
        const tg = svgEl('g', { style: 'cursor:pointer', opacity: trunkOpacity });

        if (!grp.active) {
          const dt1 = `M ${trunkFrom.x.toFixed(1)} ${trunkFrom.y.toFixed(1)} L ${pillPt.x.toFixed(1)} ${pillPt.y.toFixed(1)}`;
          const dt2 = `M ${pillPt.x.toFixed(1)} ${pillPt.y.toFixed(1)} L ${trunkTo.x.toFixed(1)} ${trunkTo.y.toFixed(1)}`;
          tg.appendChild(svgEl('path', {
            d: dt1, fill: 'none', stroke: st.color, 'stroke-width': trunkWidth, 'stroke-dasharray': '5 3'
          }));
          tg.appendChild(svgEl('path', {
            d: dt2, fill: 'none', stroke: st.color, 'stroke-width': Math.max(1.3, trunkWidth - 0.5),
            'stroke-dasharray': '3 5', opacity: 0.42, 'marker-end': grp.toDM ? st.marker : undefined
          }));
          if (uiState.motion && grpFocused) {
            tg.appendChild(svgEl('circle', {
              cx: pillPt.x.toFixed(1), cy: pillPt.y.toFixed(1), r: 12,
              fill: 'none', stroke: st.color, 'stroke-width': 1.2, class: 'bzv-anim-block'
            }));
          }
        } else {
          tg.appendChild(svgEl('path', {
            d: `M ${trunkFrom.x.toFixed(1)} ${trunkFrom.y.toFixed(1)} L ${trunkTo.x.toFixed(1)} ${trunkTo.y.toFixed(1)}`,
            fill: 'none', stroke: st.color, 'stroke-width': trunkSel ? Math.max(3.2, trunkWidth) : trunkWidth,
            'marker-end': grp.toDM ? st.marker : undefined
          }));
          tg.appendChild(svgEl('circle', {
            cx: juncPt.x.toFixed(1), cy: juncPt.y.toFixed(1), r: 3.1, fill: st.color
          }));
        }
        tg.addEventListener('click', () => selectRelationItem('selectedEdgeId', primaryEdge.id, onUpdate));
        edgeLineGroup.appendChild(tg);

        grp.edges.forEach((e, bIdx) => {
          const np = nodePos[e.nodeId];
          const isEdgeFocused = edgeFocused(e);
          const isEdgeSel = uiState.selectedEdgeId === e.id;
          const branchOp = isEdgeSel ? 1 : (isEdgeFocused ? 0.88 : 0.14);
          const bw = Math.min(3.0, Math.max(1.5, 1.3 + (e.weight || 8) / 22));

          const ux = np.x - juncPt.x;
          const uy = np.y - juncPt.y;
          const dist = Math.hypot(ux, uy) || 1;
          const nEdgeX = np.x - (ux / dist) * (np.r + 4);
          const nEdgeY = np.y - (uy / dist) * (np.r + 4);
          const ctrlPt = polar(CX, CY, ctrlR, meanAngle);

          const bg = svgEl('g', { style: 'cursor:pointer', opacity: branchOp });
          const dBranch = grp.toDM
            ? `M ${nEdgeX.toFixed(1)} ${nEdgeY.toFixed(1)} Q ${ctrlPt.x.toFixed(1)} ${ctrlPt.y.toFixed(1)} ${juncPt.x.toFixed(1)} ${juncPt.y.toFixed(1)}`
            : `M ${juncPt.x.toFixed(1)} ${juncPt.y.toFixed(1)} Q ${ctrlPt.x.toFixed(1)} ${ctrlPt.y.toFixed(1)} ${nEdgeX.toFixed(1)} ${nEdgeY.toFixed(1)}`;
          bg.appendChild(svgEl('path', {
            d: dBranch, fill: 'none', stroke: st.color,
            'stroke-width': isEdgeSel ? 3.0 : bw,
            'stroke-dasharray': grp.active ? 'none' : '5 3',
            'marker-end': grp.toDM ? undefined : st.marker
          }));

          if (uiState.motion && isEdgeFocused) {
            const dur = (e.weight >= 35 ? 2.15 : 2.55) * st.durFactor;
            if (!grp.active) {
              const dBlock = grp.toDM
                ? `M ${nEdgeX.toFixed(1)} ${nEdgeY.toFixed(1)} Q ${ctrlPt.x.toFixed(1)} ${ctrlPt.y.toFixed(1)} ${juncPt.x.toFixed(1)} ${juncPt.y.toFixed(1)} L ${pillPt.x.toFixed(1)} ${pillPt.y.toFixed(1)}`
                : `M ${cInner.x.toFixed(1)} ${cInner.y.toFixed(1)} L ${pillPt.x.toFixed(1)} ${pillPt.y.toFixed(1)}`;
              appendMotionShape(bg, dBlock, st, 0.92, dur.toFixed(2), (bIdx * 0.4).toFixed(2), true);
            } else {
              const dMotion = grp.toDM
                ? `M ${nEdgeX.toFixed(1)} ${nEdgeY.toFixed(1)} Q ${ctrlPt.x.toFixed(1)} ${ctrlPt.y.toFixed(1)} ${juncPt.x.toFixed(1)} ${juncPt.y.toFixed(1)} L ${cInner.x.toFixed(1)} ${cInner.y.toFixed(1)}`
                : `M ${cInner.x.toFixed(1)} ${cInner.y.toFixed(1)} L ${juncPt.x.toFixed(1)} ${juncPt.y.toFixed(1)} Q ${ctrlPt.x.toFixed(1)} ${ctrlPt.y.toFixed(1)} ${nEdgeX.toFixed(1)} ${nEdgeY.toFixed(1)}`;
              const cnt = (e.weight >= 35 || isEdgeSel) ? 2 : 1;
              const sc = e.weight >= 35 ? 1.12 : 0.94;
              for (let k = 0; k < cnt; k++) {
                appendMotionShape(bg, dMotion, st, sc, dur.toFixed(2), (k * (dur / cnt) + bIdx * 0.45 + gIdx * 0.21).toFixed(2), false);
              }
            }
          }

          bindRelationTarget(bg, e.id === primaryEdge.id ? null : 'edge-' + e.id,
            relationNodeName(model, e.fromId, technical) + ' → ' + relationNodeName(model, e.toId, technical) + ' ' +
            relationPositionLabel(e, technical), isEdgeSel, () => selectRelationItem('selectedEdgeId', e.id, onUpdate));
          edgeLineGroup.appendChild(bg);
        });
      }

      const pillLbl = grp.active ? grp.action : `${grp.action}✕`;
      const pillFont = compact ? 12 : 11;
      const pillH = compact ? 21 : 19;
      const pw = pillLbl.length * pillFont + 14;
      const pg = svgEl('g', { style: 'cursor:pointer', opacity: grpFocused ? 1 : 0.2 });
      pg.appendChild(svgEl('rect', {
        x: (pillPt.x - pw / 2).toFixed(1), y: (pillPt.y - pillH / 2).toFixed(1),
        width: pw, height: pillH, rx: pillH / 2,
        fill: P.paper, stroke: st.color, 'stroke-width': trunkSel ? 1.8 : 1.25
      }));
      pg.appendChild(svgEl('text', {
        x: pillPt.x.toFixed(1), y: (pillPt.y + (compact ? 4.2 : 3.8)).toFixed(1),
        'text-anchor': 'middle', 'font-size': pillFont, 'font-weight': 700, fill: st.color
      }, relationPositionLabel(primaryEdge, technical)));
      const flowName = (grp.edges.length > 1 ? '同向连线，' + grp.edges.length + ' 条，' : '') +
        relationNodeName(model, primaryEdge.fromId, technical) + ' → ' + relationNodeName(model, primaryEdge.toId, technical);
      bindRelationTarget(pg, 'edge-' + primaryEdge.id, flowName + ' ' + relationPositionLabel(primaryEdge, technical),
        trunkSel, () => selectRelationItem('selectedEdgeId', primaryEdge.id, onUpdate));
      edgePillGroup.appendChild(pg);
    });

    svg.appendChild(edgeLineGroup);
    svg.appendChild(sectorLabelGroup);
    svg.appendChild(edgePillGroup);

    // Center Day Master Core
    const dmGroup = svgEl('g', { style: 'cursor:pointer' });
    const coreR = 46;
    const hasIntake = displayEdges.some(e => e.active && e.toId === 'dayMaster');
    if (hasIntake && uiState.motion) {
      dmGroup.appendChild(svgEl('circle', {
        cx: CX, cy: CY, r: coreR + 10,
        fill: 'none', stroke: P.pos, 'stroke-width': 1.5, class: 'bzv-anim-intake'
      }));
    }
    dmGroup.appendChild(svgEl('circle', {
      cx: CX, cy: CY, r: coreR + 5,
      fill: 'none', stroke: P.line, 'stroke-width': 4, opacity: 0.45
    }));
    const supPct = Math.max(0.05, Math.min(1, (model.meta.supportScore || 0) / 100));
    const circ = 2 * Math.PI * (coreR + 5);
    dmGroup.appendChild(svgEl('circle', {
      cx: CX, cy: CY, r: coreR + 5,
      fill: 'none', stroke: P.gold, 'stroke-width': 4,
      'stroke-dasharray': `${(circ * supPct).toFixed(1)} ${circ.toFixed(1)}`,
      'stroke-linecap': 'round',
      transform: `rotate(-90 ${CX} ${CY})`
    }));
    dmGroup.appendChild(svgEl('circle', {
      cx: CX, cy: CY, r: coreR,
      fill: P.paper, stroke: uiState.selectedNodeId === 'dayMaster' ? P.textDark : P.gold,
      'stroke-width': uiState.selectedNodeId === 'dayMaster' ? 2.4 : 2
    }));

    renderDayMasterInkMotif(dmGroup, CX, CY, coreR, model);

    const dmHalo = `paint-order:stroke; stroke:${P.paper}; stroke-width:2.6px; stroke-linejoin:round;`;
    dmGroup.appendChild(svgEl('text', {
      x: CX, y: CY - 17, 'text-anchor': 'middle', 'font-size': compact ? 11.5 : 10.5, fill: P.muted, style: dmHalo
    }, '日主'));
    dmGroup.appendChild(svgEl('text', {
      x: CX, y: CY + 8, 'text-anchor': 'middle', 'font-size': compact ? 31 : 28, 'font-weight': 700,
      fill: P.textDark, class: 'bzv-serif', style: dmHalo
    }, model.meta.dayStem));
    dmGroup.appendChild(svgEl('text', {
      x: CX, y: CY + 25, 'text-anchor': 'middle', 'font-size': compact ? 11.5 : 10.5, 'font-weight': 600,
      fill: P.gold, class: 'bzv-tabular', style: dmHalo
    }, `${model.meta.dayElement} · ${technical ? '扶身 ' + model.meta.supportScore : model.meta.strength}`));
    bindRelationTarget(dmGroup, 'node-dayMaster', relationNodeName(model, 'dayMaster', technical) + ' ' + model.meta.strength,
      uiState.selectedNodeId === 'dayMaster', () => selectRelationItem('selectedNodeId', 'dayMaster', onUpdate));
    svg.appendChild(dmGroup);

    // Outer Natal Nodes
    const nodesGroup = svgEl('g');
    model.nodes.forEach(node => {
      const np = nodePos[node.id];
      if (!np) return;
      const sec = model.sectors.find(x => x.key === node.sectorKey);
      const st = roleStyle(sec ? sec.role : 'neutral');
      const isSel = uiState.selectedNodeId === node.id;
      const ng = svgEl('g', { style: 'cursor:pointer' });

      if (node.isMonthCommand || isSel) {
        ng.appendChild(svgEl('circle', {
          cx: np.x.toFixed(1), cy: np.y.toFixed(1), r: np.r + 4.5,
          fill: 'none', stroke: isSel ? P.textDark : P.gold,
          'stroke-width': isSel ? 2.2 : 1.2,
          'stroke-dasharray': node.attacked && !isSel ? '4 3' : 'none'
        }));
      } else if (node.attacked) {
        ng.appendChild(svgEl('circle', {
          cx: np.x.toFixed(1), cy: np.y.toFixed(1), r: np.r + 3.5,
          fill: 'none', stroke: P.neg, 'stroke-width': 1.2, 'stroke-dasharray': '3 3'
        }));
      }

      ng.appendChild(svgEl('circle', {
        cx: np.x.toFixed(1), cy: np.y.toFixed(1), r: np.r,
        fill: P.paper, stroke: st.stroke, 'stroke-width': node.kind === '支' ? 2.2 : 1.5
      }));

      if (node.kind === '支') {
        ng.appendChild(svgEl('circle', {
          cx: np.x.toFixed(1), cy: np.y.toFixed(1), r: np.r - 3.5,
          fill: st.fill, stroke: 'none'
        }));
      }

      ng.appendChild(svgEl('text', {
        x: np.x.toFixed(1), y: (np.y + 6).toFixed(1),
        'text-anchor': 'middle', 'font-size': np.r >= 22 ? (compact ? 21 : 20) : (compact ? 17.5 : 16), 'font-weight': 700,
        fill: P.textDark, class: 'bzv-serif'
      }, node.char));

      if (node.kind === '支' && node.hidden.length) {
        const dotSpan = (node.hidden.length - 1) * 5.5;
        node.hidden.forEach((_, di) => {
          ng.appendChild(svgEl('circle', {
            cx: (np.x - dotSpan / 2 + di * 5.5).toFixed(1),
            cy: (np.y + np.r - 5).toFixed(1),
            r: 1.7, fill: st.text
          }));
        });
      }

      const lbl = resolveStarNodeLabelPlacement(np, node, compact);
      const isExpandedBranch = isSel && node.kind === '支' && node.hidden.length > 0;
      if (!isExpandedBranch) {
        const lblAttrs = {
          x: lbl.x.toFixed(1), y: lbl.y.toFixed(1),
          'text-anchor': lbl.anchor, 'font-size': lbl.fontSize, 'font-weight': 600, fill: P.textDark
        };
        if (lbl.useHalo) {
          lblAttrs.style = `paint-order:stroke; stroke:${P.paper}; stroke-width:3px; stroke-linejoin:round;`;
        }
        ng.appendChild(svgEl('text', lblAttrs, lbl.text));
      }

      if (node.isMonthCommand) {
        ng.appendChild(svgEl('circle', {
          cx: (np.x + np.r * 0.76).toFixed(1), cy: (np.y - np.r * 0.76).toFixed(1),
          r: 8.5, fill: P.gold
        }));
        ng.appendChild(svgEl('text', {
          x: (np.x + np.r * 0.76).toFixed(1), y: (np.y - np.r * 0.76 + 3.5).toFixed(1),
          'text-anchor': 'middle', 'font-size': 10, 'font-weight': 700, fill: '#fff'
        }, '令'));
      }

      const nodeName = relationNodeName(model, node.id, technical) + (node.kind === '支' ? '，查看藏干' : '');
      bindRelationTarget(ng, 'node-' + node.id, nodeName, isSel,
        () => selectRelationItem('selectedNodeId', node.id, onUpdate));
      nodesGroup.appendChild(ng);

      if (isExpandedBranch) {
        const satGroup = svgEl('g', { class: uiState.motion ? 'bzv-anim-sat' : '' });
        starHiddenPills(np, node, nodePos, compact).forEach((pill, index) => {
          const sx = pill.x;
          const sy = pill.y;

          satGroup.appendChild(svgEl('line', {
            x1: np.x.toFixed(1), y1: np.y.toFixed(1),
            x2: sx.toFixed(1), y2: sy.toFixed(1),
            stroke: P.gold, 'stroke-width': 1.2, 'stroke-dasharray': '3 2'
          }));

          const pillTxt = technical ? pill.text : relationHiddenLabel(node.hidden[index], index, node.hidden.length, false);
          const pw = pill.width;
          satGroup.appendChild(svgEl('rect', {
            x: (sx - pw / 2).toFixed(1), y: (sy - 11).toFixed(1),
            width: pw, height: 22, rx: 11,
            fill: P.paper, stroke: P.gold, 'stroke-width': 1.3
          }));
          satGroup.appendChild(svgEl('text', {
            x: sx.toFixed(1), y: (sy + 4).toFixed(1),
            'text-anchor': 'middle', 'font-size': 11, 'font-weight': 600, fill: P.textDark, class: 'bzv-tabular'
          }, pillTxt));
        });
        nodesGroup.appendChild(satGroup);
      }
    });
    svg.appendChild(nodesGroup);
  }

  function renderMatrixRelationView(svg, model, matrix, posEdges, onUpdate, technical = true) {
    const P = PALETTE;
    const colGridGroup = svgEl('g');
    const edgeLineGroup = svgEl('g');
    const edgePillGroup = svgEl('g');
    const nodesGroup = svgEl('g');

    const allCells = matrix.grid.stems.concat(matrix.grid.branches);
    const expandedBranchCell = (uiState.selectedNodeId && uiState.selectedNodeId !== 'dayMaster')
      ? matrix.grid.branches.find(b => b.id === uiState.selectedNodeId && b.node && b.node.hidden && b.node.hidden.length)
      : null;

    PILLAR_KEYS.forEach((pk, c) => {
      const xLeft = matrix.colX[c] - 64;
      const isDay = pk === 'day';
      const isMonth = pk === 'month';
      colGridGroup.appendChild(svgEl('rect', {
        x: xLeft.toFixed(1), y: 20, width: 128, height: 426, rx: 16,
        fill: isDay ? 'rgba(156, 114, 47, 0.06)' : (isMonth ? 'rgba(156, 114, 47, 0.032)' : 'rgba(134, 118, 98, 0.025)'),
        stroke: isDay ? P.gold : P.line,
        'stroke-width': isDay ? 1.4 : 0.9,
        opacity: isDay ? 0.85 : 0.6
      }));
      const colTitle = isDay ? '日柱 · 日主' : (isMonth ? '月柱 · 月令' : PILLAR_NAMES[c]);
      colGridGroup.appendChild(svgEl('text', {
        x: matrix.colX[c].toFixed(1), y: 39, 'text-anchor': 'middle',
        'font-size': 12, 'font-weight': 700, fill: isDay ? P.gold : P.muted
      }, colTitle));
    });
    colGridGroup.appendChild(svgEl('text', {
      x: 26, y: matrix.stemY + 4, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 600, fill: P.muted, opacity: 0.78
    }, '天干'));
    colGridGroup.appendChild(svgEl('text', {
      x: 26, y: matrix.branchY + 4, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 600, fill: P.muted, opacity: 0.78
    }, '地支'));
    svg.appendChild(colGridGroup);

    const hasFocusFilter = !!(uiState.selectedNodeId || uiState.selectedEdgeId);

    if (uiState.relLayer === 'interactions') {
      const pairGroups = {};
      (model.interactions || []).forEach(inter => {
        const key = [inter.leftId, inter.rightId].sort().join('|');
        if (!pairGroups[key]) pairGroups[key] = { leftId: inter.leftId, rightId: inter.rightId, items: [] };
        pairGroups[key].items.push(inter);
      });

      Object.values(pairGroups).forEach(grp => {
        const pA = matrix.byId[grp.leftId];
        const pB = matrix.byId[grp.rightId];
        if (!pA || !pB) return;

        const dist = Math.abs(pA.col - pB.col);
        const isRemote = dist >= 3;
        const isNodeFocus = uiState.selectedNodeId && (grp.leftId === uiState.selectedNodeId || grp.rightId === uiState.selectedNodeId);
        const isSel = grp.items.some(it => it.id === uiState.selectedEdgeId);
        if (isRemote && !uiState.showRemote && !isNodeFocus && !isSel) return;

        const involved = !hasFocusFilter || isSel || isNodeFocus;
        const dimLower = expandedBranchCell && pA.row === 1 && dist >= 2 && !involved;
        const opacity = isSel ? 1 : (involved ? (dimLower ? 0.25 : 0.92) : 0.14);

        const hasHarm = grp.items.some(it => it.type === '破' || it.type === '刑' || it.type === '冲' || it.type === '害' || it.effect === 'bind' || it.effect === 'clue');
        const allInactive = grp.items.every(it => it.active === false);
        const strokeColor = hasHarm ? P.neg : P.sec;
        const geom = matrixEdgeGeometry(pA, pB, dist, pA.row === 0 ? 'stem' : 'branch', matrix);

        const eg = svgEl('g', { style: 'cursor:pointer', opacity });
        const path = svgEl('path', {
          d: geom.d, fill: 'none', stroke: strokeColor,
          'stroke-width': isSel ? 3.0 : (dist <= 1 ? 2.4 : 1.8),
          'stroke-dasharray': (hasHarm || allInactive) ? '5 4' : 'none'
        });
        if (uiState.motion && involved && hasHarm) path.classList.add('bzv-anim-flow');
        eg.appendChild(path);

        const auditLabel = relationInteractionLabel(grp.items, dist);
        const label = relationInteractionLabel(grp.items, dist, technical);
        const pw = Math.max(46, auditLabel.length * 9.5 + 14);

        const pg = svgEl('g', { style: 'cursor:pointer', opacity: involved ? (dimLower ? 0.3 : 1) : 0.2 });
        pg.appendChild(svgEl('rect', {
          x: (geom.pillPt.x - pw / 2).toFixed(1), y: (geom.pillPt.y - 9.5).toFixed(1),
          width: pw, height: 19, rx: 9.5,
          fill: P.paper, stroke: strokeColor, 'stroke-width': isSel ? 1.8 : 1.2
        }));
        pg.appendChild(svgEl('text', {
          x: geom.pillPt.x.toFixed(1), y: (geom.pillPt.y + 3.6).toFixed(1),
          'text-anchor': 'middle', 'font-size': 10.5, 'font-weight': 700, fill: strokeColor
        }, label));

        const id = grp.items[0].id;
        const onPick = () => selectRelationItem('selectedEdgeId', id, onUpdate);
        const name = relationNodeName(model, grp.leftId, technical) + ' 与 ' + relationNodeName(model, grp.rightId, technical) + '，' + label;
        eg.addEventListener('click', onPick);
        bindRelationTarget(pg, 'edge-' + id, name, isSel, onPick);
        edgeLineGroup.appendChild(eg);
        edgePillGroup.appendChild(pg);
      });
    } else {
      posEdges.forEach((edge, idx) => {
        const pA = matrix.byId[edge.fromId];
        const pB = matrix.byId[edge.toId];
        if (!pA || !pB) return;

        const isNodeFocus = uiState.selectedNodeId && (edge.fromId === uiState.selectedNodeId || edge.toId === uiState.selectedNodeId);
        const isSel = uiState.selectedEdgeId === edge.id;
        if (edge.isRemote && !uiState.showRemote && !isNodeFocus && !isSel) return;

        const involved = !hasFocusFilter || isSel || isNodeFocus;
        const dimLower = expandedBranchCell && pA.row === 1 && edge.dist >= 2 && !involved;
        const st = resolveSemanticStyle(edge.action, edge.active);
        const geom = matrixEdgeGeometry(pA, pB, edge.dist, edge.rowType, matrix);

        const baseWidth = isSel ? 3.1 : (edge.dist <= 1 ? 2.35 : (edge.weak ? 1.5 : 1.8));
        const opacity = isSel ? 1 : (involved ? (dimLower ? 0.25 : (edge.dist >= 2 && edge.weak ? 0.8 : 0.92)) : 0.13);

        const eg = svgEl('g', { style: 'cursor:pointer', opacity });
        const pg = svgEl('g', { style: 'cursor:pointer', opacity: involved ? (dimLower ? 0.3 : 1) : 0.18 });

        if (!edge.active) {
          eg.appendChild(svgEl('path', {
            d: geom.d1, fill: 'none', stroke: st.color,
            'stroke-width': baseWidth, 'stroke-dasharray': '5 3'
          }));
          eg.appendChild(svgEl('path', {
            d: geom.d2, fill: 'none', stroke: st.color,
            'stroke-width': Math.max(1.2, baseWidth - 0.5),
            'stroke-dasharray': '3 5', opacity: 0.42,
            'marker-end': edge.bidirectional ? undefined : st.marker
          }));
          if (uiState.motion && involved && !dimLower) {
            appendMotionShape(eg, geom.d1, st, edge.dist <= 1 ? 0.96 : 0.85, (1.9 * st.durFactor).toFixed(2), (idx * 0.27).toFixed(2), true);
            eg.appendChild(svgEl('circle', {
              cx: geom.pillPt.x.toFixed(1), cy: geom.pillPt.y.toFixed(1), r: 11.5,
              fill: 'none', stroke: st.color, 'stroke-width': 1.2, class: 'bzv-anim-block'
            }));
          }
        } else {
          eg.appendChild(svgEl('path', {
            d: geom.d, fill: 'none', stroke: st.color,
            'stroke-width': baseWidth,
            'stroke-dasharray': edge.dist >= 2 && edge.weak ? '6 3' : 'none',
            opacity: edge.dist >= 2 ? 0.84 : 0.92,
            'marker-end': edge.bidirectional ? undefined : st.marker
          }));
          if (uiState.motion && involved && !dimLower) {
            const cnt = (edge.dist <= 1 || isSel) ? 2 : 1;
            const dur = (edge.dist <= 1 ? 2.0 : 2.5) * st.durFactor;
            const sc = edge.dist <= 1 ? 0.98 : 0.85;
            for (let k = 0; k < cnt; k++) {
              appendMotionShape(eg, geom.d, st, sc, dur.toFixed(2), (k * (dur / cnt) + idx * 0.19).toFixed(2), false);
            }
          }
        }

        const label = relationPositionLabel(edge, technical);
        const pw = Math.max(44, relationPositionLabel(edge).length * 9.5 + 14);
        pg.appendChild(svgEl('rect', {
          x: (geom.pillPt.x - pw / 2).toFixed(1), y: (geom.pillPt.y - 9.5).toFixed(1),
          width: pw, height: 19, rx: 9.5,
          fill: P.paper, stroke: st.color, 'stroke-width': isSel ? 1.8 : 1.2
        }));
        pg.appendChild(svgEl('text', {
          x: geom.pillPt.x.toFixed(1), y: (geom.pillPt.y + 3.6).toFixed(1),
          'text-anchor': 'middle', 'font-size': 10.5, 'font-weight': 700, fill: st.color
        }, label));

        const onPick = () => selectRelationItem('selectedEdgeId', edge.id, onUpdate);
        const name = relationNodeName(model, edge.fromId, technical) + (edge.bidirectional ? ' 与 ' : ' → ') +
          relationNodeName(model, edge.toId, technical) + '，' + label;
        eg.addEventListener('click', onPick);
        bindRelationTarget(pg, 'edge-' + edge.id, name, isSel, onPick);
        edgeLineGroup.appendChild(eg);
        edgePillGroup.appendChild(pg);
      });
    }

    svg.appendChild(edgeLineGroup);
    svg.appendChild(edgePillGroup);

    allCells.forEach(cell => {
      const sec = cell.node ? model.sectors.find(x => x.key === cell.node.sectorKey) : null;
      const st = cell.isDayMaster ? { fill: P.paper, stroke: P.gold, text: P.gold } : roleStyle(sec ? sec.role : 'neutral');
      const isSel = uiState.selectedNodeId === cell.id;
      const ng = svgEl('g', { style: 'cursor:pointer' });

      if (cell.isDayMaster) {
        if (uiState.motion) {
          ng.appendChild(svgEl('circle', {
            cx: cell.x, cy: cell.y, r: cell.r + 7,
            fill: 'none', stroke: P.gold, 'stroke-width': 1.4, class: 'bzv-anim-intake'
          }));
        }
        ng.appendChild(svgEl('circle', {
          cx: cell.x, cy: cell.y, r: cell.r,
          fill: P.paper, stroke: isSel ? P.textDark : P.gold, 'stroke-width': isSel ? 2.6 : 2.2
        }));
        renderDayMasterInkMotif(ng, cell.x, cell.y, cell.r, model);
      } else {
        if (cell.node.isMonthCommand || isSel) {
          ng.appendChild(svgEl('circle', {
            cx: cell.x, cy: cell.y, r: cell.r + 4.5,
            fill: 'none', stroke: isSel ? P.textDark : P.gold,
            'stroke-width': isSel ? 2.2 : 1.2,
            'stroke-dasharray': cell.node.attacked && !isSel ? '4 3' : 'none'
          }));
        } else if (cell.node.attacked) {
          ng.appendChild(svgEl('circle', {
            cx: cell.x, cy: cell.y, r: cell.r + 3.5,
            fill: 'none', stroke: P.neg, 'stroke-width': 1.2, 'stroke-dasharray': '3 3'
          }));
        }
        ng.appendChild(svgEl('circle', {
          cx: cell.x, cy: cell.y, r: cell.r,
          fill: P.paper, stroke: st.stroke, 'stroke-width': cell.row === 1 ? 2.2 : 1.6
        }));
        if (cell.row === 1) {
          ng.appendChild(svgEl('circle', {
            cx: cell.x, cy: cell.y, r: cell.r - 3.5,
            fill: st.fill, stroke: 'none'
          }));
        }
      }

      const dmMatrixHalo = cell.isDayMaster
        ? `paint-order:stroke; stroke:${P.paper}; stroke-width:2.4px; stroke-linejoin:round;`
        : '';
      ng.appendChild(svgEl('text', {
        x: cell.x, y: cell.y + 6.5, 'text-anchor': 'middle',
        'font-size': cell.r >= 24 ? 21 : 18, 'font-weight': 700,
        fill: P.textDark, class: 'bzv-serif', style: dmMatrixHalo
      }, cell.char));

      if (cell.node && cell.node.kind === '支' && cell.node.hidden.length) {
        const dotSpan = (cell.node.hidden.length - 1) * 5.2;
        cell.node.hidden.forEach((_, di) => {
          ng.appendChild(svgEl('circle', {
            cx: (cell.x - dotSpan / 2 + di * 5.2).toFixed(1),
            cy: (cell.y + cell.r - 5).toFixed(1),
            r: 1.6, fill: st.text
          }));
        });
      }

      if (cell.node && cell.node.isMonthCommand) {
        ng.appendChild(svgEl('circle', {
          cx: (cell.x + cell.r * 0.76).toFixed(1), cy: (cell.y - cell.r * 0.76).toFixed(1),
          r: 8.5, fill: P.gold
        }));
        ng.appendChild(svgEl('text', {
          x: (cell.x + cell.r * 0.76).toFixed(1), y: (cell.y - cell.r * 0.76 + 3.5).toFixed(1),
          'text-anchor': 'middle', 'font-size': 10, 'font-weight': 700, fill: '#fff'
        }, '令'));
      }

      const subLbl = cell.isDayMaster
        ? `${cell.element}·日主${technical ? ' (' + model.meta.supportScore + ')' : ''}`
        : `${cell.tenGod}·${cell.element}${technical ? ' (' + cell.weight + ')' : ''}`;
      ng.appendChild(svgEl('text', {
        x: cell.x, y: cell.y + cell.r + 15, 'text-anchor': 'middle',
        'font-size': 11, 'font-weight': 600, fill: cell.isDayMaster ? P.gold : P.textDark,
        class: 'bzv-tabular'
      }, subLbl));

      const name = relationNodeName(model, cell.id, technical) + (cell.row === 1 ? '，查看藏干' : '');
      bindRelationTarget(ng, 'node-' + cell.id, name, isSel,
        () => selectRelationItem('selectedNodeId', cell.id, onUpdate));
      nodesGroup.appendChild(ng);
    });

    if (expandedBranchCell) {
      const hidden = expandedBranchCell.node.hidden;
      const satGroup = svgEl('g', { class: uiState.motion ? 'bzv-anim-sat' : '' });
      const sy = 554;
      const spacing = hidden.length >= 3 ? 98 : 96;
      const rawCenter = clamp(expandedBranchCell.x, 150, 590);
      satGroup.appendChild(svgEl('line', {
        x1: expandedBranchCell.x, y1: expandedBranchCell.y + expandedBranchCell.r + 20,
        x2: rawCenter, y2: sy - 14,
        stroke: P.gold, 'stroke-width': 1.2, 'stroke-dasharray': '3 2'
      }));
      hidden.forEach((hs, hi) => {
        const sx = rawCenter + (hi - (hidden.length - 1) / 2) * spacing;
        const pillTxt = `${hs.stem}${hs.tenGod} ${hs.pct}%`;
        const pw = pillTxt.length * 8.2 + 16;
        satGroup.appendChild(svgEl('rect', {
          x: (sx - pw / 2).toFixed(1), y: sy - 11,
          width: pw, height: 22, rx: 11,
          fill: P.paper, stroke: P.gold, 'stroke-width': 1.3
        }));
        satGroup.appendChild(svgEl('text', {
          x: sx.toFixed(1), y: sy + 4,
          'text-anchor': 'middle', 'font-size': 11, 'font-weight': 600, fill: P.textDark, class: 'bzv-tabular'
        }, technical ? pillTxt : relationHiddenLabel(hs, hi, hidden.length, false)));
      });
      nodesGroup.appendChild(satGroup);
    }

    svg.appendChild(nodesGroup);
  }

  const relationScrollPositions = new WeakMap();

  function renderRelationSection(container, data, opts) {
    if (!container || !data) return;
    const recenter = opts?.recenter !== false;
    const technical = isTechnicalMode();
    const doc = container.ownerDocument || root.document;
    const active = doc?.activeElement;
    const focused = active && container.contains?.(active) ? active : null;
    const focusId = focused?.id;
    const focusLayer = focused?.getAttribute('data-layer');
    const focusTarget = focused?.getAttribute('data-bzv-target');
    const chartKey = chartFingerprint(data);
    let scrollState = relationScrollPositions.get(container);
    if (scrollState?.chartKey !== chartKey) {
      scrollState = { chartKey, positions: new Map() };
      relationScrollPositions.set(container, scrollState);
    }
    const previous = container.querySelector('#bzvRelScroll');
    // Returning from a hidden view can reset the old scroller before this render.
    if (!opts?.restoreScroll && previous?.clientWidth > 0 && previous.dataset.chartKey === chartKey) {
      scrollState.positions.set(previous.dataset.scrollSlot, previous.scrollLeft);
    }
    const slot = uiState.relLayer + ':' + (uiState.relLayer === 'flow' && uiState.relZoomed);
    const previousOffset = scrollState.positions.get(slot);
    const model = buildRelationModel(data);
    const weightedShares = computeWeightedSectorShares(model);
    const displayEdges = buildDisplayFlowEdges(model);
    const matrix = computeMatrixPositions(model);
    const positionNotes = technical ? null : new Map();
    const posEdges = buildPositionFlowEdgesForView(model, positionNotes);
    const P = PALETTE;

    container.classList.toggle('bzv-motion-off', !uiState.motion);
    const markup = `
      <div class="bzv-panel">
        <div class="bzv-block-title">
          <div class="bzv-block-title-main">
            <strong>原局能量与流通图</strong>
            <span>${esc(technical ? weightBasisText(weightedShares) : weightedShares.available
              ? '看五种力量谁多谁少，以及彼此如何配合或牵制' : '按出生四柱位置展示力量分布与相互关系')}</span>
          </div>
        </div>
        <div class="bzv-toolbar">
          <div class="bzv-btn-group" id="bzvRelLayers" role="group" aria-label="${technical ? '原局关系视图' : '图解视角'}"></div>
          <div class="bzv-btn-group" role="group" aria-label="图表操作">
            <button type="button" class="bzv-btn" id="bzvRemoteBtn"></button>
            <button type="button" class="bzv-btn" id="bzvMotionBtn"></button>
            <button type="button" class="bzv-btn" id="bzvRelResetBtn">${technical ? '重置焦点' : '恢复全景'}</button>
          </div>
        </div>
        <div class="bzv-relation-grid">
          <div class="bzv-stage-wrap">
            <div class="bzv-stage-canvas">
              <button type="button" class="bzv-stage-zoom-btn" id="bzvRelZoomBtn"></button>
              <div class="bzv-stage-scroll" id="bzvRelScroll">
                <svg id="bzvRelationSvg" viewBox="0 0 740 580" class="bzv-svg" role="group" aria-label="${technical ? '原局日主能量与四柱位次流通图' : '原局能量与流通图'}"></svg>
              </div>
              <div class="bzv-mobile-hint" id="bzvRelMobileHint"></div>
            </div>
            <div class="bzv-legend" id="bzvRelLegend"></div>
          </div>
          <aside class="bzv-inspector">
            <div class="bzv-inspector-head">
              <span class="bzv-inspector-title">${technical ? '交互焦点详解' : '图解说明'}</span>
              <div class="bzv-inspector-head-right">
                <button type="button" class="bzv-back-btn" id="bzvInspBackBtn" hidden>返回全景</button>
                <span class="bzv-pill" id="bzvFocusPill"></span>
              </div>
            </div>
            <div class="bzv-inspector-body" id="bzvInspectorBody"></div>
          </aside>
        </div>
      </div>
    `;

    const oldPanel = container.querySelector(':scope > .bzv-panel');
    if (oldPanel) oldPanel.outerHTML = markup.trim();
    else container.innerHTML = markup;
    let announcement = container.querySelector('#bzvRelAnnouncement');
    if (!announcement && doc?.createElement) {
      announcement = doc.createElement('p');
      announcement.id = 'bzvRelAnnouncement';
      announcement.className = 'bzv-sr-only';
      announcement.setAttribute('role', 'status');
      container.appendChild(announcement);
    }
    const rerender = (focus = null, announce = false) => renderRelationSection(container, data, { recenter: true, focus, announce });
    const rerenderKeepScroll = selected => renderRelationSection(container, data, { recenter: false, announce: !!selected });

    const layerDefs = technical
      ? [['flow', '日主生克泄耗'], ['position', '四柱位次流通'], ['interactions', '干支合冲刑破']]
      : [['flow', '能量星盘'], ['position', '四柱流向'], ['interactions', '合冲关系']];
    const layerWrap = container.querySelector('#bzvRelLayers');
    layerWrap.innerHTML = layerDefs.map(([k, lbl]) => `
      <button type="button" data-layer="${k}" aria-pressed="${uiState.relLayer === k}" class="bzv-btn ${uiState.relLayer === k ? 'is-active' : ''}">${lbl}</button>
    `).join('');
    layerWrap.querySelectorAll('button').forEach(btn => {
      btn.onclick = () => {
        uiState.relLayer = btn.getAttribute('data-layer');
        uiState.selectedEdgeId = null;
        uiState.selectedSectorKey = null;
        rerender();
      };
    });

    const remoteBtn = container.querySelector('#bzvRemoteBtn');
    remoteBtn.hidden = uiState.relLayer === 'flow';
    remoteBtn.textContent = (technical ? '遥隔' : '远柱连线') + (uiState.showRemote ? '：开' : '：关');
    remoteBtn.setAttribute('aria-pressed', String(!!uiState.showRemote));
    if (!technical) remoteBtn.title = '年柱与时柱相隔较远，平时作用较弱；开启后显示远距线索';
    remoteBtn.classList.toggle('is-active', !!uiState.showRemote);
    remoteBtn.onclick = () => {
      uiState.showRemote = !uiState.showRemote;
      rerenderKeepScroll();
    };

    const compactViewport = isCompactViewport();
    const relZoomBtn = container.querySelector('#bzvRelZoomBtn');
    if (relZoomBtn) {
      relZoomBtn.hidden = !(uiState.relLayer === 'flow' && compactViewport);
      relZoomBtn.classList.toggle('is-active', !!uiState.relZoomed);
      const zoomLabel = uiState.relZoomed ? '缩小还原星盘' : '放大查看星盘';
      if (typeof relZoomBtn.setAttribute === 'function') {
        relZoomBtn.setAttribute('aria-label', zoomLabel);
        relZoomBtn.setAttribute('title', zoomLabel);
        relZoomBtn.setAttribute('aria-pressed', uiState.relZoomed ? 'true' : 'false');
      }
      relZoomBtn.innerHTML = uiState.relZoomed
        ? `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="8" y1="11" x2="14" y2="11"/></svg>`
        : `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="11" y1="8" x2="11" y2="14"/><line x1="8" y1="11" x2="14" y2="11"/></svg>`;
      relZoomBtn.onclick = () => {
        uiState.relZoomed = !uiState.relZoomed;
        rerender();
      };
    }

    const motionBtn = container.querySelector('#bzvMotionBtn');
    motionBtn.textContent = uiState.motion ? '动效：开' : '动效：关';
    motionBtn.setAttribute('aria-pressed', String(!!uiState.motion));
    motionBtn.onclick = () => {
      uiState.motion = !uiState.motion;
      rerenderKeepScroll();
    };

    container.querySelector('#bzvRelResetBtn').onclick = () => {
      uiState.selectedNodeId = null;
      uiState.selectedSectorKey = null;
      uiState.selectedEdgeId = null;
      rerender('bzvRelResetBtn', true);
    };

    const svg = container.querySelector('#bzvRelationSvg');
    const isWideRel = uiState.relLayer !== 'flow';
    const isZoomedRel = uiState.relLayer === 'flow' && !!uiState.relZoomed;
    const isFlowMobile = uiState.relLayer === 'flow' && !isZoomedRel;
    if (svg.classList) {
      svg.classList.toggle('is-wide-mobile', isWideRel);
      svg.classList.toggle('is-zoomed-mobile', isZoomedRel);
      svg.classList.toggle('is-flow-mobile', isFlowMobile);
    }
    const relHintEl = container.querySelector('#bzvRelMobileHint');
    if (relHintEl) {
      const hintTxt = isWideRel
        ? '← 左右滑动查看四柱全貌 →'
        : (isZoomedRel ? '← 左右滑动细看星盘 · 点右上角缩小 →' : '← 左右滑动查看星盘 · 右上角可放大 →');
      relHintEl.textContent = hintTxt;
      if (relHintEl.classList) relHintEl.classList.toggle('is-active', !!hintTxt);
    }

    appendSvgDefs(svg, model.meta.dayElement);
    if (uiState.relLayer === 'flow') {
      renderStarWheelView(svg, model, weightedShares, displayEdges, rerenderKeepScroll, technical);
    } else {
      if (typeof svg.setAttribute === 'function') {
        svg.setAttribute('viewBox', '0 0 740 580');
      }
      renderMatrixRelationView(svg, model, matrix, posEdges, rerenderKeepScroll, technical);
    }

    const relScrollEl = container.querySelector('#bzvRelScroll');
    if (compactViewport && relScrollEl) {
      relScrollEl.dataset.chartKey = chartKey;
      relScrollEl.dataset.scrollSlot = slot;
      const syncRelScroll = () => {
        if (!relScrollEl.isConnected || !relScrollEl.clientWidth) return;
        const maxScroll = Math.max(0, relScrollEl.scrollWidth - relScrollEl.clientWidth);
        relScrollEl.scrollLeft = recenter || previousOffset === undefined
          ? Math.round(maxScroll / 2) : clamp(previousOffset, 0, maxScroll);
        scrollState.positions.set(slot, relScrollEl.scrollLeft);
      };
      relScrollEl.addEventListener('scroll', () => {
        if (relScrollEl.clientWidth) scrollState.positions.set(slot, relScrollEl.scrollLeft);
      }, { passive: true });
      syncRelScroll();
      root.requestAnimationFrame?.(syncRelScroll);
    }

    // Layer-specific Legend
    const legendEl = container.querySelector('#bzvRelLegend');
    if (!technical) {
      legendEl.innerHTML = renderPlainRelationLegend(uiState.relLayer, P);
    } else if (uiState.relLayer === 'position') {
      legendEl.innerHTML = `
        <div class="bzv-legend-items">
          <span class="bzv-legend-item"><svg width="16" height="10" viewBox="0 0 16 10"><line x1="1" y1="5" x2="15" y2="5" stroke="${P.textDark}" stroke-width="2.2"/></svg>同柱/紧贴（距 0–1）</span>
          <span class="bzv-legend-item"><svg width="16" height="10" viewBox="0 0 16 10"><line x1="1" y1="5" x2="15" y2="5" stroke="${P.gold}" stroke-width="1.6" stroke-dasharray="4 2"/></svg>隔柱（距 2·通关/减力）</span>
          <span class="bzv-legend-item"><svg width="16" height="10" viewBox="0 0 16 10"><line x1="1" y1="5" x2="15" y2="5" stroke="${P.neg}" stroke-width="1.6" stroke-dasharray="3 2"/></svg>受阻✕ / 遥隔（距 3）</span>
          <span class="bzv-legend-item"><svg width="12" height="10" viewBox="0 0 12 10"><circle cx="6" cy="5" r="3.2" fill="${P.pos}"/></svg>生助</span>
          <span class="bzv-legend-item"><svg width="13" height="10" viewBox="0 0 13 10"><polygon points="1,1.8 11.5,5 1,8.2 4,5" fill="${P.neg}"/></svg>克压/盖头</span>
          <span class="bzv-legend-item"><svg width="13" height="10" viewBox="0 0 13 10"><polygon points="1,1.8 11.5,5 1,8.2 4,5" fill="${P.ctrl}"/></svg>制</span>
        </div>
        <span>点干支可展藏干 · 点连线看推演来源</span>
      `;
    } else if (uiState.relLayer === 'interactions') {
      legendEl.innerHTML = `
        <div class="bzv-legend-items">
          <span class="bzv-legend-item"><svg width="16" height="10" viewBox="0 0 16 10"><line x1="1" y1="5" x2="15" y2="5" stroke="${P.sec}" stroke-width="2.2"/></svg>六合 / 合化倾向</span>
          <span class="bzv-legend-item"><svg width="16" height="10" viewBox="0 0 16 10"><line x1="1" y1="5" x2="15" y2="5" stroke="${P.neg}" stroke-width="2" stroke-dasharray="4 2"/></svg>破 / 刑 / 冲 / 合绊 / 遥合</span>
        </div>
        <span>水平道=紧贴 · 上下弧道=隔柱/遥隔</span>
      `;
    } else {
      legendEl.innerHTML = `
        <div class="bzv-legend-items">
          <span class="bzv-legend-item"><svg width="12" height="10" viewBox="0 0 12 10"><circle cx="6" cy="5" r="3.2" fill="${P.pos}"/></svg>生助（向内）</span>
          <span class="bzv-legend-item"><svg width="16" height="10" viewBox="0 0 16 10"><circle cx="4.5" cy="5" r="2.5" fill="${P.gold}"/><circle cx="11" cy="5" r="2.5" fill="${P.gold}"/></svg>助旺（向内）</span>
          <span class="bzv-legend-item"><svg width="14" height="10" viewBox="0 0 14 10"><path d="M2,2.8 Q7,2.4 12,5 Q7,7.6 2,7.2 Q4,5 2,2.8 Z" fill="${P.sec}"/></svg>泄秀（喜泄向外）</span>
          <span class="bzv-legend-item"><svg width="14" height="10" viewBox="0 0 14 10"><path d="M2,2.8 Q7,2.4 12,5 Q7,7.6 2,7.2 Q4,5 2,2.8 Z" fill="${P.drain}"/></svg>泄气/生泄（耗泄向外）</span>
          <span class="bzv-legend-item"><svg width="14" height="10" viewBox="0 0 14 10"><rect x="2" y="2.8" width="10" height="4.4" rx="2.2" fill="${P.bronze}"/></svg>耗力（向外）</span>
          <span class="bzv-legend-item"><svg width="13" height="10" viewBox="0 0 13 10"><polygon points="1,1.8 11.5,5 1,8.2 4,5" fill="${P.neg}"/></svg>克压/克制（向内）</span>
          <span class="bzv-legend-item"><svg width="16" height="10" viewBox="0 0 16 10"><line x1="1" y1="5" x2="15" y2="5" stroke="${P.neg}" stroke-width="1.6" stroke-dasharray="3 2"/></svg>受阻✕（合绊）</span>
        </div>
        <span>${esc(weightBasisText(weightedShares))} · 扇瓣极弱保底可见</span>
      `;
    }

    const summary = renderRelationInspector(container, model, weightedShares, displayEdges, matrix, posEdges,
      rerender, technical, positionNotes, technical ? undefined : plainRelationContext(data));
    const nextFocus = opts?.focus ? container.querySelector('#' + opts.focus)
      : focusId ? container.querySelector('#' + focusId)
      : focusLayer ? container.querySelector(`[data-layer="${focusLayer}"]`)
      : focusTarget ? container.querySelector(`[data-bzv-target="${focusTarget}"]`) : null;
    if (nextFocus && !nextFocus.hidden) nextFocus.focus?.({ preventScroll: true });
    if (opts?.announce && announcement) {
      announcement.textContent = summary;
    } else if (announcement && announcement.textContent) {
      announcement.textContent = '';
    }
  }

  function findRootsForElement(model, wx) {
    const out = [];
    model.nodes.forEach(node => {
      if (node.kind !== '支' || !Array.isArray(node.hidden)) return;
      node.hidden.forEach(h => {
        if (h.element === wx) {
          out.push({
            node,
            stem: h.stem,
            tenGod: h.tenGod,
            pct: h.pct,
            weighted: round2((node.weight || 0) * ((Number(h.pct) || 0) / 100))
          });
        }
      });
    });
    out.sort((a, b) => b.weighted - a.weighted);
    return out;
  }

  function findStemRevealInfo(model, hiddenStem, wx) {
    const stems = model.nodes.filter(n => n.kind === '干');
    const exact = stems.filter(n => n.char === hiddenStem);
    if (exact.length) {
      return `透于${exact.map(n => `${n.pillarLabel}${n.char}`).join('、')}`;
    }
    if (hiddenStem === model.meta.dayStem) {
      return `与日主${model.meta.dayStem}同干显象`;
    }
    const sameWx = stems.filter(n => n.element === wx);
    if (sameWx.length) {
      return `同气透于${sameWx.map(n => `${n.pillarLabel}${n.char}`).join('、')}`;
    }
    if (wx === model.meta.dayElement) {
      return `同五行映于日主${model.meta.dayStem}`;
    }
    return '藏而未透';
  }

  function computeSupportVsDrainSummary(model, weightedShares) {
    const byKey = weightedShares.byKey || {};
    const supportPct = round2(((byKey.resource && byKey.resource.pct) || 0) + ((byKey.companion && byKey.companion.pct) || 0));
    const drainPct = round2(((byKey.output && byKey.output.pct) || 0) + ((byKey.wealth && byKey.wealth.pct) || 0) + ((byKey.officer && byKey.officer.pct) || 0));
    const rows = model.sectors.map(sec => {
      const pct = round2((byKey[sec.key] && byKey[sec.key].pct) || 0);
      const nodes = model.nodes.filter(n => n.sectorKey === sec.key);
      return Object.assign({}, sec, { pct, nodes });
    });
    const dominant = rows.slice().sort((a, b) => b.pct - a.pct)[0] || rows[0];
    return { supportPct, drainPct, rows, dominant };
  }

  function roleBadgeHtml(role, roleLabel) {
    const cls = role === 'primaryUse' ? 'is-pos'
      : (role === 'secondaryUse' ? 'is-sec'
        : (role === 'avoid' ? 'is-neg' : 'is-neu'));
    return `<span class="bzv-role-badge ${cls}">${esc(roleLabel || '中')}</span>`;
  }

  function edgeActionSemantics(action) {
    const map = {
      '生助': '向内生扶日主',
      '助旺': '向内同气帮身',
      '泄秀': '喜用/身旺良性泄秀（向外）',
      '泄气': '身弱/忌神盗泄耗气（向外）',
      '生泄': '中性食伤向外生泄',
      '耗力': '向外耗力克财',
      '克制': '天干向内克制',
      '克压': '地支向内克压'
    };
    return map[action] || (action || '气脉作用');
  }

  function pillarPositionHint(node) {
    const map = {
      monthBranch: '月令提纲 · 权重 40 居全盘之首',
      dayBranch: '日主坐支 · 与日主同柱紧贴',
      monthStem: '月干 · 紧贴日主左侧',
      hourStem: '时干 · 紧贴日主右侧',
      yearStem: '年干 · 远柱透干',
      yearBranch: '年支 · 根基远支',
      hourBranch: '时支 · 晚柱归宿'
    };
    return map[node.id] || `${node.pillarLabel} · 原局干支`;
  }

  function usefulChipsHtml(model) {
    const chips = [];
    model.sectors.filter(s => s.role === 'primaryUse').forEach(s => {
      chips.push(`<span class="bzv-chip is-pos">主用：${esc(s.wx)}（${esc(s.name)}）</span>`);
    });
    model.sectors.filter(s => s.role === 'secondaryUse').forEach(s => {
      chips.push(`<span class="bzv-chip is-sec">佐用：${esc(s.wx)}（${esc(s.name)}）</span>`);
    });
    model.sectors.filter(s => s.role === 'avoid').forEach(s => {
      chips.push(`<span class="bzv-chip is-neg">忌神：${esc(s.wx)}（${esc(s.name)}）</span>`);
    });
    return chips.join('');
  }

  function describeRefNode(model, id) {
    if (id === 'dayMaster') {
      return `${model.meta.dayStem}${model.meta.dayElement}日主（扶身 ${model.meta.supportScore}）`;
    }
    const n = model.nodes.find(x => x.id === id);
    return n ? `${n.pillarLabel}「${n.char}」${n.tenGod}（${n.element} · 权重 ${n.weight}）` : id;
  }

  function renderPlainRelationLegend(layer, palette) {
    const swatch = (color, dashed, shape = 'line') => {
      const mark = shape === 'circle' ? `<circle cx="8" cy="5" r="3" fill="${color}"/>`
        : shape === 'rect' ? `<rect x="2" y="3" width="12" height="4" rx="2" fill="${color}"/>`
        : `<line x1="1" y1="5" x2="15" y2="5" stroke="${color}" stroke-width="2"${dashed ? ' stroke-dasharray="4 2"' : ''}/>`;
      return `<svg aria-hidden="true" width="16" height="10" viewBox="0 0 16 10">${mark}</svg>`;
    };
    const legends = {
      flow: [
        ['生扶／帮身（向内）', palette.pos, false, 'circle'], ['发挥／外泄（向外）', palette.sec],
        ['耗气／耗力（向外）', palette.drain, false, 'rect'], ['制约／压制（向内）', palette.neg],
        ['受阻✕', palette.neg, true]
      ],
      position: [['同柱／相邻', palette.textDark], ['隔柱', palette.gold, true], ['受阻✕／远距', palette.neg, true]],
      interactions: [['相合／合化／日主合', palette.sec], ['冲／刑／害／破／牵绊／远合✕', palette.neg, true]]
    };
    const hints = {
      flow: '点干支、扇区或连线查看说明，极微的五行也保留小扇面。',
      position: '点地支可展开藏干，点连线查看关系说明。',
      interactions: '横线表示相邻作用，上下弧线表示隔柱或远距关系。'
    };
    return `<div class="bzv-legend-items">${legends[layer].map(([label, color, dash, shape]) =>
      `<span class="bzv-legend-item">${swatch(color, dash, shape)}${label}</span>`).join('')}</div><span>${hints[layer]}</span>`;
  }

  function relationSamePair(interactions, a, b) {
    return interactions.filter(i => i.leftId === a && i.rightId === b || i.leftId === b && i.rightId === a);
  }

  function relationInteractionPlain(inter) {
    const status = inter.status || '';
    if (status === '合中逢冲' || status === '相冲' && /冲合并见/.test(inter.text || '')) {
      return '冲与合同时存在，这里的相合没有化解相冲。';
    }
    if (status.startsWith('让位')) return '已有三合或三会起主要作用，这组相合暂不单独起作用。';
    if (status === '破受合制') return '这组相破受同对相合的制约，暂不单独起作用。';
    if (status.startsWith('受') && status.endsWith('制约') && /三合|三会/.test(status)) {
      return '这项关系受已经起作用的三合或三会牵制，暂不单独作用。';
    }
    if (status === '力量悬殊，合意未绊') return '两边力量相差较大，有相合的迹象，还没有形成牵绊。';
    if (inter.effect === 'clue') return '这两处位置相隔较远，只作相合线索，尚未形成实际牵绊。';
    if (inter.effect === 'contest') return '同一处面临多方相合，彼此争合，难以专一合化。';
    if (inter.effect === 'daymaster-combine') return '日主参与相合，原来的五行并未据此改性。';
    if (inter.effect === 'transform') {
      const target = GEN_CYCLE.includes(inter.target) ? '往' + inter.target + '的方向' : '往另一种五行的方向';
      return status === '合化倾向' ? '有' + target + '转变的倾向，仍要结合条件。'
        : status === '合化有据' ? '已有支持' + target + '转变的依据。' : REL_UNKNOWN;
    }
    if (inter.effect === 'bind') return status === '紧贴牵制'
      ? '相邻的两处有所牵制，作用减弱。' : '相合后形成牵绊，两边原有作用受到限制。';
    if (inter.active === false) return REL_UNKNOWN;
    return {
      相冲: '两处力量相冲，原有作用受到牵动。',
      相刑: '两处有相刑关系，需留意彼此牵制。',
      相害: '两处有相害关系，彼此配合容易受到干扰。',
      相破: '两处有相破关系，原有配合可能被打断。'
    }[status] || REL_UNKNOWN;
  }

  function relationSeasonPlain(seasonal) {
    if (!seasonal?.commander || !Number.isFinite(seasonal.elapsedDays) || seasonal.elapsedDays < 0) {
      return '出生日期缺少可核对的节气依据，月内当令的藏干暂不判断。';
    }
    const days = seasonal.elapsedDays < 1 ? '节后未满 1 天' : '节后约 ' + Math.round(seasonal.elapsedDays) + ' 天';
    const supports = seasonal.effect === '司令生扶日主'
      ? '对自己有生扶作用' : '不直接帮扶自身';
    return `出生月份在这段时间以「${seasonal.commander}」当令（${days}，${supports}）；日主强弱还须结合地支根气和天干帮扶。`;
  }

  function relationNodeFeedback(part) {
    if (!part) return [];
    const effect = part.change?.effect, target = part.change?.target || part.change?.element;
    const change = effect === 'bind' ? '这里受相合牵绊，原来的作用减弱。'
      : effect === 'contest' ? '这里有多方争合，原来的作用受到牵制。'
      : effect === 'daymaster-combine' ? '这里参与日主相合，原有五行不会因此直接改变。'
      : effect === 'transform' ? (GEN_CYCLE.includes(target)
        ? '受合化影响，部分或全部作用转向' + target + '。' : '受合化影响，原有五行的作用有所转变。')
      : part.usableRetention < 1 ? '这里原有的作用有所减弱。' : '';
    return [change, part.penalty > 0 ? '这里也受到地支相冲或其他牵制，部分作用受损。' : ''].filter(Boolean);
  }

  function relationRevealPlain(model, stem, element) {
    const stems = model.nodes.filter(node => node.kind === '干');
    const exact = stems.filter(node => node.char === stem);
    if (exact.length) return '天干已透出：' + exact.map(node => node.pillarLabel + node.char).join('、');
    if (stem === model.meta.dayStem) return '与日主同干呼应';
    if (element === model.meta.dayElement || stems.some(node => node.element === element)) return '同五行已在天干出现';
    return '藏在地支未透出';
  }

  function relationRootPlain(model, node, hidden) {
    const index = node.hidden.findIndex(item => item.stem === hidden.stem);
    const label = relationHiddenLabel(hidden, index, node.hidden.length, false);
    return node.pillarLabel + '「' + node.char + '」藏 ' + label + ' · ' + relationRevealPlain(model, hidden.stem, node.hidden[index]?.element);
  }

  function relationFlowContested(model, edge) {
    return !!edge.nodeId && model.nodes.some(node => node.id === edge.nodeId && node.stemChange?.effect === 'contest');
  }

  function relationEdgePlain(model, edge, notes) {
    const from = relationNodeName(model, edge.fromId, false), to = relationNodeName(model, edge.toId, false);
    const relation = REL_POSITION_WORDS[edge.action] || REL_CHAIN_WORDS[edge.action];
    const name = from + (edge.bidirectional ? ' 与 ' : ' → ') + to + (relation ? ' · ' + relation : '');
    if (edge.isRemote) return name + '，两处相隔较远，这条线只作线索。';
    if (relationFlowContested(model, edge)) return name + '，受争合牵制。';
    const note = notes?.get(edge.id);
    if (note) {
      const middle = relationNodeName(model, note.nodeId, false);
      const reason = {
        pair: '两处隔着' + middle + '，详情见同对关系。',
        bound: '两端受牵制，又隔着' + middle + '，作用难以直接传递。',
        redirected: '力量先传到' + middle + '并继续相生，原来的直接克制受阻。',
        intercepted: '发力的一侧被' + middle + '克制，作用受阻。',
        passed: '经' + middle + '顺着相生关系继续传递。',
        relayed: '借' + middle + '的同类力量继续传递。',
        divided: '一部分力量先用在约束' + middle + '，传到另一端的作用减弱。',
        weaker: '隔着' + middle + '，比相邻两处的作用弱一些。'
      }[note.kind];
      if (reason) return name + '，' + reason;
    }
    if (edge.active === false) return name + '，作用受到牵制。';
    if (!relation) {
      return from + '与' + to + '。' + REL_UNKNOWN;
    }
    return name + '，作用可以传递。';
  }

  function plainRelationContext(data) {
    const analysis = data.patternAnalysis;
    const qualification = analysis?.specialPatternQualification;
    const useful = getUsefulSummary(data);
    return {
      qualified: qualification?.name && qualification.name === analysis.mainPattern ? qualification : null,
      conditional: useful.conditional || [],
      conditionalLabels: useful.conditionalLabels || {}
    };
  }

  function relationEdgeAttribution(model, edge, notes, contest = relationFlowContested(model, edge)) {
    const note = notes?.get(edge.id);
    if (edge.isRemote) return { ids: [], lead: '仅作远距线索，不能确定作用落在哪一端。' };
    if (contest) return { ids: edge.nodeId ? [edge.nodeId] : [edge.fromId, edge.toId], lead: '争合牵制处' };
    if (note?.kind === 'intercepted') return { ids: [edge.fromId], lead: '发力的一端受阻' };
    if (note?.kind === 'redirected') return { ids: [note.nodeId], lead: '作用先转到中间一端' };
    if (note?.kind === 'divided') return { ids: [note.nodeId], lead: '部分作用先落在中间一端' };
    if (note?.kind === 'bound') return { ids: [edge.fromId, edge.toId], lead: '两端均受牵制' };
    if (note?.kind === 'pair') return { ids: [], lead: '需结合两端合冲，详见同对关系。' };
    if (edge.bidirectional) return { ids: [edge.fromId, edge.toId], lead: edge.active ? '相互作用的两端' : '受阻关系的两端' };
    if (edge.nodeId) return { ids: [edge.nodeId], lead: edge.active ? '这条作用涉及' : '受牵制的作用涉及' };
    if (edge.active === false) return { ids: [], lead: '这条作用未能直接传递，资料不足以单定受影响一端。' };
    return { ids: [edge.toId], lead: '作用落到' };
  }

  function renderPlainRelationInspector(model, shares, flow, matrix, positions, notes, state, context = {}) {
    const { meta, sectors, nodes, interactions } = model;
    const { selectedNodeId, selectedSectorKey, selectedEdgeId, relLayer } = state;
    const nodeName = id => relationNodeName(model, id, false);
    const text = value => `<p>${esc(value)}</p>`;
    const list = lines => lines.map(text).join('');
    const card = (title, lines, detail = '', extra = '') => `<div class="bzv-detail-card">
      <div class="bzv-detail-card-title"><span>${esc(title)}</span>${detail ? '<span>' + esc(detail) + '</span>' : ''}</div>
      ${list(selectedNodeId ? [...new Set(lines)] : lines)}${extra}</div>`;
    const layout = (focus, title, intro, left, right, badge = '', fold = '', announcementTitle = title) => ({
      focus, announcement: focus + '，' + announcementTitle,
      html: `<div class="bzv-inspector-main"><strong>${esc(title)}</strong>${badge}</div>${list(intro)}
        <div class="bzv-detail-grid">${left}${right}</div>${fold}`
    });
    function foldDetails(label, groups) {
      const seen = new Set();
      const body = groups.map(([heading, lines]) => {
        const distinct = lines.filter(line => {
          if (!line || seen.has(line)) return false;
          seen.add(line);
          return true;
        });
        return distinct.length ? `<section><h4>${esc(heading)}</h4>${list(distinct)}</section>` : '';
      }).join('');
      return body ? `<details class="bzv-detail-fold"><summary>${esc(label)}</summary><div class="bzv-detail-fold-content">${body}</div></details>` : '';
    }
    const signature = meta.dayStem + meta.dayElement + '日主 · ' + (meta.strength || '强弱待核对');
    const overview = { flow: '星盘全景', position: '四柱流向', interactions: '合冲总览' };
    const role = sector => sector && sector.role !== 'neutral' ? roleBadgeHtml(sector.role, sector.roleLabel) : '';
    const roleText = { primaryUse: '重点助力', secondaryUse: '辅助助力', avoid: '易带来负担，需留意', neutral: '中性力量' };
    const rawPct = sector => shares.byKey[sector.key]?.pct;
    const visibleNodes = sector => nodes.filter(node => node.sectorKey === sector.key);
    const presence = sector => visibleNodes(sector).map(node => nodeName(node.id) + (node.isMonthCommand ? '（月令主气）' : ''));
    const roots = element => findRootsForElement(model, element).map(root => relationRootPlain(model, root.node, root));
    const detailTier = sector => {
      if (rawPct(sector) !== 0 || !shares.available) return relationShareTier(rawPct(sector));
      return visibleNodes(sector).length || roots(sector.wx).length
        ? '计入图中的力量几乎没有，仍可查看盘面落位' : '几乎没有，盘面与藏干均未出现';
    };
    const usableShares = shares.available && sectors.every(sector => Number.isFinite(rawPct(sector)) && rawPct(sector) >= 0) &&
      sectors.some(sector => rawPct(sector) > 0);
    const conditionalLabel = sector => context.conditional?.includes(sector.wx)
      ? '（' + (context.conditionalLabels?.[sector.wx] || '有条件') + '）' : '';
    const shareChips = items => `<ul class="bzv-relation-shares" role="list">${items.map(sector => {
      const band = usableShares ? relationShareTier(rawPct(sector)) : shares.available ? '资料不足' : '位置示意';
      return `<li data-role="${esc(sector.role)}"><span>${esc(sector.name)}·${esc(sector.wx)}</span><span>${esc(band)}</span>${sector.role === 'neutral' ? '' :
        roleBadgeHtml(sector.role, sector.roleLabel + conditionalLabel(sector))}</li>`;
    }).join('')}</ul>`;
    function roleResult(kind, lead, empty) {
      const group = sectors.filter(sector => sector.role === kind);
      if (!group.length) return empty;
      const label = sector => sector.wx + conditionalLabel(sector);
      if (!usableShares) return lead + group.map(label).join('、');
      const peak = Math.max(...group.map(rawPct));
      const highest = group.filter(sector => Math.abs(rawPct(sector) - peak) <= 1e-8);
      return lead + group.map(label).join('、') + '，图中' +
        (group.length === 1 ? '占比' + relationShareTier(peak) :
          highest.map(label).join('、') + (highest.length > 1 ? '并列最高' : '占比最高') + '（' + relationShareTier(peak) + '）');
    }
    function sectorForNode(id) {
      const node = nodes.find(item => item.id === id);
      return node && sectors.find(sector => sector.key === node.sectorKey);
    }
    function attributionLine(edge, contest) {
      const { ids, lead } = relationEdgeAttribution(model, edge, notes, contest);
      const known = ids.map(id => [id, sectorForNode(id)]).filter(([, sector]) => sector);
      if (!known.length) return ids.length ? '这条关系没有可单独标注取用角色的一端。' : lead;
      return lead + '：' + known.map(([id, sector]) => nodeName(id) + '（' +
        (sector.role === 'neutral' ? '未列为主用、佐用或忌' : sector.roleLabel + conditionalLabel(sector)) + '）').join('、') + '。';
    }
    const near = id => positions.filter(edge => edge.dist <= 1 && (edge.fromId === id || edge.toId === id));
    const edgeLines = edges => edges.map(edge => relationEdgePlain(model, edge, notes));
    const connected = id => interactions.filter(i => i.leftId === id || i.rightId === id);
    const interLines = items => items.map(i => nodeName(i.leftId) + '与' + nodeName(i.rightId) + '：' + relationInteractionPlain(i));
    const compactNames = items => {
      const names = [...new Set(items.filter(Boolean))];
      return names.slice(0, 3).join('、') + (names.length > 3 ? '等 ' + names.length + ' 处' : '');
    };
    const rootOverview = (element, empty = '四柱地支未见同五行藏干。') => {
      const places = [...new Map(findRootsForElement(model, element).map(({ node }) => [node.id, node])).values()];
      return places.length ? '地支见 ' + places.length + ' 处同五行藏干：' + places.map(node => node.pillarLabel + node.char).join('、') + '。' : empty;
    };
    const roleSummary = sector => !sector || sector.role === 'neutral' ? '未列为主用、佐用或忌' : sector.roleLabel + conditionalLabel(sector);
    const compactRole = id => nodeName(id) + (id === 'dayMaster' ? '' : '（' + roleSummary(sectorForNode(id)) + '）');
    const stopped = edge => edge.active === false || relationFlowContested(model, edge) ||
      ['bound', 'redirected', 'intercepted'].includes(notes?.get(edge.id)?.kind);
    function edgeOverview(edges, name, splitSupport = false) {
      const groups = { support: [], drain: [], active: [], blocked: [], remote: [] };
      for (const edge of edges) {
        if (splitSupport && (edge.isRemote || typeof edge.active !== 'boolean')) continue;
        const key = edge.isRemote ? 'remote' : stopped(edge) ? 'blocked' : edge.active === true
          ? splitSupport ? ['resource', 'companion'].includes(edge.sectorKey) ? 'support' : 'drain' : 'active' : 'remote';
        groups[key].push(name(edge));
      }
      const labels = { support: '顺畅帮扶', drain: '顺畅消耗/压力', active: '可传递', blocked: '受到牵制', remote: '仅作线索' };
      return Object.entries(groups).flatMap(([key, values]) => {
        const names = compactNames(values);
        return names ? [labels[key] + '：' + names + '。'] : [];
      });
    }
    const shortNodeName = id => {
      const node = nodes.find(item => item.id === id);
      return node ? node.pillarLabel + '「' + node.char + '」' : id === 'dayMaster' ? '日主' : nodeName(id);
    };
    const peerName = (edge, id) => shortNodeName(edge.fromId === id ? edge.toId : edge.fromId);
    const pairOverview = items => items.length ? '相关合冲 ' + items.length + ' 条（' +
      [...new Set(items.map(i => i.type))].join('、') + '）。' : '未见直接相关的合冲。';
    const foldLabel = '展开查看逐项明细';

    if (selectedNodeId === 'dayMaster') {
      const placements = sectors.map(sector => sector.name + '·' + sector.wx + '（' +
        (usableShares ? detailTier(sector) : shares.available ? '资料不足' : '位置示意') + '）' +
        (sector.role === 'neutral' ? '' : ' · ' + roleSummary(sector)) + '：' + (presence(sector).join('、') || '盘面未直接出现'));
      const phenomena = meta.phenomena.map(name => REL_PHENOMENA[name] || '其他力量配合提示可查看上方格局依据。');
      const roles = ['primaryUse', 'secondaryUse', 'avoid'].flatMap(kind => {
        const group = sectors.filter(sector => sector.role === kind);
        return group.length ? [group[0].roleLabel + '：' + group.map(sector => sector.wx + conditionalLabel(sector)).join('、')] : [];
      });
      const balance = usableShares || !shares.available ? relationBalancePlain(shares) : '当前资料不足，无法比较两类力量。';
      const intro = [balance.replace(/。$/, ''), roles.length ? roles.join('，') : '取用请参照上方格局喜用'].join('；') + '。';
      const seasonal = meta.seasonal?.commander && Number.isFinite(meta.seasonal.elapsedDays) && meta.seasonal.elapsedDays >= 0
        ? '月内以「' + meta.seasonal.commander + '」当令。' : '月内当令的藏干暂不判断。';
      const direct = flow.filter(edge => edge.nodeId);
      const summary = edgeOverview(direct, edge => shortNodeName(edge.nodeId), true);
      const help = sectors.filter(sector => ['resource', 'companion'].includes(sector.key));
      return layout('日主核心', signature + (meta.imagery ? '（' + meta.imagery + '）' : ''), [intro],
        card('自身底子与助力', [rootOverview(meta.dayElement), seasonal], '', shareChips(help)),
        card('主要牵动与阻力', summary.length ? summary : ['暂未找到可概括的日主直联。']),
        '', foldDetails('展开查看五类落位与逐条连线', [
          ['五类落位', placements],
          ['根气与月内当令', [...roots(meta.dayElement), relationSeasonPlain(meta.seasonal), ...phenomena]],
          ['日主直联与紧邻位置', edgeLines(direct.concat(near('dayMaster')))]
        ]), signature);
    }
    const node = nodes.find(n => n.id === selectedNodeId);
    if (node) {
      const sector = sectors.find(x => x.key === node.sectorKey);
      const part = model.effectiveWeights.available ? model.effectiveWeights.parts.find(p => p.id === node.id) : null;
      const placement = node.id === 'monthBranch' ? '出生月份是原局的重要位置'
        : node.id === 'dayBranch' ? '日主下方，同柱近身'
        : ['monthStem', 'hourStem'].includes(node.id) ? '紧邻日主' : '位于日主外围';
      const direct = flow.find(edge => edge.nodeId === node.id);
      const local = near(node.id);
      const linked = flow.filter(edge => edge !== direct && (edge.fromId === node.id || edge.toId === node.id)).concat(local);
      const pairs = connected(node.id);
      const feedback = relationNodeFeedback(part);
      const directCopy = direct && (direct.isRemote ? '对日主只作远距线索' : stopped(direct) ? '对日主的直接作用受牵制'
        : direct.active === true ? '对日主的直接作用可传递' : '');
      const changes = part?.change?.effect === 'transform' ? '原有作用有转变' : part?.change?.effect === 'daymaster-combine'
        ? '参与日主相合' : part?.change?.effect === 'bind' || part?.change?.effect === 'contest' ? '受相合牵制' : '';
      const weakened = part?.penalty > 0 ? '部分作用受损' : !changes && part?.usableRetention < 1 ? '原有作用有所减弱' : '';
      const intro = [placement, roleSummary(sector), directCopy, changes, weakened].filter(Boolean).join('；') + '。';
      const branch = node.kind === '支';
      const sameColumn = local.filter(edge => edge.dist === 0);
      const base = branch ? [node.hidden.length ? '藏干：' + node.hidden.map((item, index) => relationHiddenLabel(item, index, node.hidden.length, false)).join('、') + '。'
        : '当前没有藏干记录。'] :
        [rootOverview(node.element), ...(sameColumn.length ? ['同柱关系：' + [...new Set(sameColumn.map(edge => relationPositionLabel(edge, false)))].join('、') + '。'] : [])];
      const grouped = edgeOverview(linked, edge => peerName(edge, node.id));
      const condensed = grouped.length ? [grouped.join(' '), pairOverview(pairs)] : [pairOverview(pairs)];
      const hidden = node.hidden.map(item => relationRootPlain(model, node, item));
      if (node.isMonthCommand) hidden.push(relationSeasonPlain(meta.seasonal));
      return layout(branch ? '地支（已展开藏干）' : '天干', nodeName(node.id) + '（' + node.element + '）', [intro],
        card(branch ? '内藏要点' : '根基要点', base), card('作用与合冲要点', condensed), role(sector),
        foldDetails(foldLabel, [
          [branch ? '藏干与透出情况' : '地支藏有同五行与同柱关系', branch ? hidden : roots(node.element).concat(edgeLines(sameColumn))],
          ['节点的具体作用', [...feedback, ...(direct ? edgeLines([direct]) : [])]],
          ['相关连线及合冲', [...edgeLines(linked), ...interLines(pairs)]]
        ]));
    }
    const sector = sectors.find(x => x.key === selectedSectorKey);
    if (sector) {
      const ids = new Set(visibleNodes(sector).map(n => n.id));
      const relevant = flow.filter(e => e.sectorKey === sector.key || ids.has(e.fromId) || ids.has(e.toId));
      const pairs = interactions.filter(i => ids.has(i.leftId) || ids.has(i.rightId));
      const visible = presence(sector);
      const hidden = roots(sector.wx);
      const band = usableShares ? detailTier(sector) : shares.available ? '图中资料不足' : '图中仅作位置示意';
      const title = sector.name + '（' + sector.wx + '）';
      const grouped = edgeOverview(relevant, edge => shortNodeName(edge.nodeId || (ids.has(edge.fromId) ? edge.fromId : edge.toId)));
      return layout('五行力量 · ' + (sector.role === 'neutral' ? '中性' : sector.roleLabel), title,
        [REL_SECTOR_JOBS[sector.key] + '；' + roleSummary(sector) + '；' + (usableShares ? '图中占比：' : '') + band + '。'],
        card('盘面落位', [visible.length ? '明面见：' + compactNames(visible) + '。' : '盘面未直接出现这一类力量。',
          rootOverview(sector.wx, '地支未见这一五行的藏干。')]),
        card('作用与牵制要点', grouped.length ? [grouped.join(' '), pairOverview(pairs)] : [pairOverview(pairs)]), role(sector),
        foldDetails(foldLabel, [
          ['盘面落位与地支暗藏', [...visible, ...hidden]],
          ['逐条连线与合冲', [sector.gods.join('、') + ' · ' + roleText[sector.role], ...edgeLines(relevant), ...interLines(pairs)]]
        ]));
    }

    const posEdge = positions.find(e => e.id === selectedEdgeId);
    if (posEdge) {
      const pair = relationSamePair(interactions, posEdge.fromId, posEdge.toId);
      const contest = pair.some(item => item.effect === 'contest');
      const focus = posEdge.isRemote ? '远距线索' : stopped(posEdge) || contest ? '受阻连线' : '顺畅连线';
      return layout(focus, REL_DISTANCE_WORDS[posEdge.dist] + ' · ' + relationPositionLabel(posEdge, false),
        [attributionLine(posEdge, contest)],
        card('两端如何作用', [relationEdgePlain(model, posEdge, notes)]),
        card('位置与合冲要点', [pairOverview(pair)]), '',
        foldDetails(foldLabel, [
          ['连线两端', [compactRole(posEdge.fromId), compactRole(posEdge.toId)]],
          ['同对合冲', interLines(pair)]
        ]));
    }
    const edge = flow.find(e => e.id === selectedEdgeId);
    if (edge) {
      const branches = edge.nodeId
        ? [edge, ...flow.filter(item => item !== edge && item.nodeId && item.sectorKey === edge.sectorKey && item.action === edge.action && item.active === edge.active)]
        : [edge];
      const ids = new Set(branches.flatMap(item => [item.fromId, item.toId]));
      const related = interactions.filter(i => ids.has(i.leftId) || ids.has(i.rightId));
      const linked = flow.filter(item => item !== edge && !item.nodeId && (ids.has(item.fromId) || ids.has(item.toId)));
      return layout(edge.active && !stopped(edge) ? '顺畅作用' : '受阻作用',
        nodeName(edge.fromId) + ' → ' + nodeName(edge.toId), [attributionLine(edge)],
        card('作用方向与组成', [relationEdgePlain(model, edge, notes),
          ...(branches.length > 1 ? ['这条连线合并了 ' + branches.length + ' 条同向作用。'] : [])]),
        card('相关连线与合冲', [pairOverview(related)]), '',
        foldDetails(foldLabel, [
          ['连线两端与合流分支', [compactRole(edge.fromId), compactRole(edge.toId), ...edgeLines(branches.slice(1))]],
          ['相关作用及合冲', [...edgeLines(linked), ...interLines(related)]]
        ]));
    }
    const inter = interactions.find(i => i.id === selectedEdgeId);
    if (inter) {
      const pA = matrix.byId[inter.leftId], pB = matrix.byId[inter.rightId];
      const distance = REL_DISTANCE_WORDS[Math.abs(pA.col - pB.col)];
      const pair = relationSamePair(interactions, inter.leftId, inter.rightId);
      return layout('合冲关系 · ' + distance, nodeName(inter.leftId) + ' 与 ' + nodeName(inter.rightId),
        ['涉及：' + compactRole(inter.leftId) + '、' + compactRole(inter.rightId) + '。'],
        card('主要关系', [inter.type + '：' + relationInteractionPlain(inter)]),
        card('位置与合冲要点', [distance + '关系。' + pairOverview(pair)]), '',
        foldDetails(foldLabel, [
          ['两端位置', [distance, nodeName(inter.leftId), nodeName(inter.rightId)]],
          ['同一对干支的全部关系', pair.map(i => i.type + '：' + relationInteractionPlain(i))]
        ]));
    }

    const qualifications = context.qualified;
    const result = (qualifications ? '本盘已确认' + qualifications.name + '，取用沿已确认的主势。' : '') +
      roleResult('primaryUse', '本盘主用为', '本盘未明确主用') + '；' +
      roleResult('avoid', '本盘忌项为', '本盘未列忌项') + '。' +
      (usableShares ? '' : shares.available ? '图中资料不足，暂不判断占比档位。' : '图中仅示意四柱落位，不判断有效占比。');
    const constrained = [
      ...flow.filter(edge => relationFlowContested(model, edge) || (edge.nodeId && edge.active === false)),
      ...positions.filter(edge => ['bound', 'intercepted'].includes(notes?.get(edge.id)?.kind))
    ];
    const affected = new Set(constrained.flatMap(edge => relationEdgeAttribution(model, edge, notes).ids)
      .map(id => sectorForNode(id)?.role).filter(Boolean));
    const relevant = [];
    if (affected.has('primaryUse')) relevant.push('主用');
    if (affected.has('secondaryUse')) relevant.push('佐用');
    if (affected.has('avoid')) relevant.push('忌项');
    const impact = relevant.length ? '图中' + relevant.join('、') + '的部分作用受到牵制，具体落点可点选连线查看。'
      : '连线说明力量怎样传递或受牵制，整体判断请参照上方格局喜用。';
    const hint = relLayer === 'flow' ? '想看具体哪一柱，可点图里的字、扇区或连线。'
      : relLayer === 'position' ? '点选地支可展开藏干，点选连线可查看力量如何传递。' : '点选连线可查看同一对干支涉及的全部关系。';
    return layout(overview[relLayer], signature, [meta.imagery && '意象：' + meta.imagery,
      '出生月份是看原局分布时的重要位置。'].filter(Boolean),
      `<div class="bzv-detail-card">
        <div class="bzv-detail-card-title"><span>整体力量分布</span>${usableShares ? `<span>${esc(relationDominantPlain(sectors, shares))}</span>` : ''}</div>
        ${text(usableShares || !shares.available ? relationBalancePlain(shares) : '当前资料不足，无法比较两类力量。')}${shareChips(sectors)}
      </div>`,
      card('核心结论与看点', [result, impact, hint],
        interactions.length ? '有 ' + interactions.length + ' 条原局合冲' : '原局无明显合冲'));
  }

  function renderRelationInspector(container, model, weightedShares, displayEdges, matrix, posEdges, rerender,
    technical = true, positionNotes, plainContext) {
    const focusPill = container.querySelector('#bzvFocusPill');
    const body = container.querySelector('#bzvInspectorBody');
    const backBtn = container.querySelector('#bzvInspBackBtn');
    const hasFocus = !!(uiState.selectedNodeId || uiState.selectedSectorKey || uiState.selectedEdgeId);
    if (backBtn) {
      backBtn.hidden = !hasFocus;
      backBtn.onclick = () => {
        uiState.selectedNodeId = null;
        uiState.selectedSectorKey = null;
        uiState.selectedEdgeId = null;
        rerender('bzvRelResetBtn', true);
      };
    }
    if (!technical) {
      const view = renderPlainRelationInspector(model, weightedShares, displayEdges, matrix, posEdges, positionNotes, uiState, plainContext);
      focusPill.textContent = view.focus;
      body.innerHTML = view.html;
      return view.announcement;
    }

    const summary = computeSupportVsDrainSummary(model, weightedShares);
    const totalW = weightedShares.totalWeight || 100;

    if (uiState.selectedNodeId === 'dayMaster') {
      focusPill.textContent = '日主核心';
      const dmRoots = findRootsForElement(model, model.meta.dayElement);
      const dmEdges = displayEdges
        .filter(e => e.nodeId && (e.fromId === 'dayMaster' || e.toId === 'dayMaster'))
        .slice()
        .sort((a, b) => (b.weight || 0) - (a.weight || 0));
      const dmAdjPos = posEdges.filter(e => !e.isRemote && e.dist <= 1 && (e.fromId === 'dayMaster' || e.toId === 'dayMaster'));
      const usefulHtml = usefulChipsHtml(model);
      const phenomHtml = (model.meta.phenomena || []).map(p => `<span class="bzv-chip">${esc(p)}</span>`).join('');

      const sectorRowHtml = row => {
        const nodeSummary = row.nodes.length
          ? row.nodes.map(n => `${n.pillarLabel}${n.char}(${n.tenGod})`).join('、')
          : '明字未落入';
        return `<div class="bzv-detail-row"><span><strong>${esc(row.name)}（${esc(row.wx)}）</strong> <span class="bzv-sub-note">${esc(nodeSummary)}</span></span><span>${roleBadgeHtml(row.role, row.roleLabel)} <strong class="bzv-tabular">${row.pct.toFixed(1)}%</strong></span></div>`;
      };

      body.innerHTML = `
        <div class="bzv-inspector-main">
          <span class="bzv-inspector-headline">
            <strong>${esc(model.meta.dayStem)}${esc(model.meta.dayElement)}日主 · ${esc(model.meta.strength)}</strong>
            ${model.meta.imagery ? `<span class="bzv-imagery-tag">意象：${esc(model.meta.imagery)}</span>` : ''}
          </span>
          <span class="bzv-inspector-meta">扶身指数 ${model.meta.supportScore} / 100 · 生扶 ${summary.supportPct.toFixed(1)}% · 泄耗克 ${summary.drainPct.toFixed(1)}%</span>
        </div>
        <p>${model.meta.seasonal
          ? `月令司令「${esc(model.meta.seasonal.commander)}」（节后 ${model.meta.seasonal.elapsedDays} 日 · ${esc(model.meta.seasonal.effect)}），扶身指标须结合有效根透判读。`
          : '扶身指标仅按固定比例作参考，强弱还须结合司令与有效根透核对。'}</p>
        ${(usefulHtml || phenomHtml) ? `<div class="bzv-chip-row">${usefulHtml}${phenomHtml}</div>` : ''}
        <p class="bzv-sub-note">日主地支通根（${esc(model.meta.dayElement)}）：${dmRoots.length
          ? dmRoots.map(r => `${esc(r.node.pillarLabel)}${esc(r.node.char)}藏${esc(r.stem)}(${r.pct}%·折算${r.weighted})`).join('、')
          : '四柱地支无同五行本气/余气通根'}</p>
        <div class="bzv-detail-grid">
          <div class="bzv-detail-card">
            <div class="bzv-detail-card-title"><span>${esc(weightedShares.label)}</span><span>有效总量 ${weightedShares.available ? totalW : '不可用'}</span></div>
            <div class="bzv-sub-note">${esc(weightBasisText(weightedShares))}</div>
            <div class="bzv-sub-note">生扶方 ${summary.supportPct.toFixed(1)}%</div>
            ${summary.rows.slice(0, 2).map(sectorRowHtml).join('')}
            <div class="bzv-sub-note" style="margin-top:4px">泄耗克方 ${summary.drainPct.toFixed(1)}%</div>
            ${summary.rows.slice(2).map(sectorRowHtml).join('')}
          </div>
          <div class="bzv-detail-card">
            <div class="bzv-detail-card-title"><span>直联日主气脉与紧贴关系</span><span>${dmEdges.length} 路干支</span></div>
            ${dmEdges.map(e => `<div>• ${esc(e.text)}（${esc(edgeActionSemantics(e.action))} · 权重 ${e.weight || '-'} · ${e.active ? '畅通' : '<span class="bzv-note-warn">受阻✕</span>'}）</div>`).join('')}
            ${dmAdjPos.length ? `<div class="bzv-list"><div class="bzv-list-title">紧贴日主位次（距 ≤ 1）</div>${dmAdjPos.map(e => `<div>• ${esc(e.text)} <span class="bzv-tag-origin">[${e.origin === 'engine' ? '引擎直出' : '位次模型'}]</span></div>`).join('')}</div>` : ''}
          </div>
        </div>
      `;
    } else if (uiState.selectedNodeId) {
      const node = model.nodes.find(n => n.id === uiState.selectedNodeId);
      if (!node) return;
      const sec = model.sectors.find(s => s.key === node.sectorKey);
      const weightPct = node.weight;
      const effectivePart = model.effectiveWeights && model.effectiveWeights.available
        ? model.effectiveWeights.parts.find(part => part.id === node.id) : null;
      const dmEdge = displayEdges.find(e => e.nodeId === node.id || (e.sourceType && e.sourceType.indexOf('daymaster') === 0 && (e.fromId === node.id || e.toId === node.id)));
      focusPill.textContent = node.kind === '支' ? '地支·藏干已展' : '天干透出';

      const relatedEdges = displayEdges.filter(e => e.fromId === node.id || e.toId === node.id);
      const adjPosEdges = posEdges.filter(e => (!e.isRemote || uiState.showRemote) && e.dist <= 1 && (e.fromId === node.id || e.toId === node.id));
      const samePillarPos = posEdges.filter(e => e.dist === 0 && (e.fromId === node.id || e.toId === node.id));
      const relatedInter = model.interactions.filter(i => i.leftId === node.id || i.rightId === node.id);

      let rootBlockHtml = '';
      if (node.kind === '支') {
        const hiddenChips = node.hidden.length
          ? `<div class="bzv-chip-row">${node.hidden.map(h => `<span class="bzv-chip">${esc(h.stem)} ${esc(h.tenGod)}（${esc(h.element)}）${h.pct}%</span>`).join('')}</div>`
          : '<div class="bzv-sub-note">无藏干记录</div>';
        const hiddenDetail = node.hidden.map(h => {
          const wPart = round2((node.weight || 0) * ((Number(h.pct) || 0) / 100));
          return `<div>• <strong>${esc(h.stem)}</strong> ${esc(h.tenGod)}（${esc(h.element)}） · ${h.pct}% · 折算权重 ${wPart} · ${esc(findStemRevealInfo(model, h.stem, h.element))}</div>`;
        }).join('');
        const commanderNote = (node.isMonthCommand && model.meta.seasonal)
          ? `<div class="bzv-sub-note">月令司令：「${esc(model.meta.seasonal.commander)}」（节后 ${model.meta.seasonal.elapsedDays} 日 · ${esc(model.meta.seasonal.effect)}）</div>`
          : '';
        rootBlockHtml = `
          <div class="bzv-detail-card-title"><span>地支藏干与透干情况</span><span>${node.hidden.length} 藏干</span></div>
          ${hiddenChips}${hiddenDetail}${commanderNote}
        `;
      } else {
        const roots = findRootsForElement(model, node.element);
        const rootChips = roots.length
          ? `<div class="bzv-chip-row">${roots.map(r => `<span class="bzv-chip">${esc(r.node.pillarLabel)}${esc(r.node.char)} 藏${esc(r.stem)}(${r.pct}%)</span>`).join('')}</div>`
          : '';
        const rootList = roots.length
          ? roots.map(r => `<div>• <strong>${esc(r.node.pillarLabel)}「${esc(r.node.char)}」</strong> 藏 ${esc(r.stem)}${esc(r.tenGod)}（${r.pct}% · 折算权重 ${r.weighted}）</div>`).join('')
          : '<div class="bzv-sub-note">四支无根，属虚浮透干，须借岁运通根或他柱生助。</div>';
        const sitHtml = samePillarPos.length
          ? `<div class="bzv-list"><div class="bzv-list-title">同柱坐支作用</div>${samePillarPos.map(e => `<div>• ${esc(e.text)}（${esc(e.status)}） <span class="bzv-tag-origin">[${e.origin === 'engine' ? '引擎直出' : '位次模型'}]</span></div>`).join('')}</div>`
          : '';
        rootBlockHtml = `
          <div class="bzv-detail-card-title"><span>天干通根与坐支剖析</span><span>${roots.length ? `${roots.length} 处通根` : '无根'}</span></div>
          ${rootChips}${rootList}${sitHtml}
        `;
      }

      const feedbackHtml = [
        node.stemChange ? `<p class="bzv-note-gold">天干合化/合绊：${esc(node.stemChange.status || `${node.stemChange.effect || ''} ${node.stemChange.target || ''}`.trim())}</p>` : '',
        node.groupChange ? `<p class="bzv-note-gold">合会反馈：${esc(node.groupChange.name || '')}${node.groupChange.status ? `（${esc(node.groupChange.status)}）` : ''}</p>` : '',
        node.attacks.length ? `<p class="bzv-note-warn">支间受损提示：${esc(node.attacks.join('、'))}</p>` : ''
      ].join('');

      body.innerHTML = `
        <div class="bzv-inspector-main">
          <strong>${esc(node.pillarLabel)}「${esc(node.char)}」· ${esc(node.tenGod)}（${esc(node.element)}）</strong>
          <div class="bzv-inspector-head-right">
            ${sec ? roleBadgeHtml(sec.role, sec.roleLabel) : ''}
            <span class="bzv-inspector-meta">原生权重 ${node.weight}（占全盘 ${weightPct.toFixed(1)}%） · 扶身贡献 ${node.supportScore}</span>
          </div>
        </div>
        ${effectivePart ? `<p class="bzv-sub-note">有效质量 ${effectivePart.total.toFixed(2)} · ${Object.entries(effectivePart.byElement).filter(([, value]) => value > 0).map(([wx, value]) => `${esc(wx)} ${value.toFixed(2)}`).join(' / ')} · 保留率 ${effectivePart.usableRetention} · 有效攻击扣率 ${effectivePart.penalty}</p>` : ''}
        <p>${esc(pillarPositionHint(node))}${dmEdge ? ` · 对日主：${esc(dmEdge.action)}（${esc(edgeActionSemantics(dmEdge.action))}，${dmEdge.active ? '畅通' : '受阻✕'}）` : ''}</p>
        ${feedbackHtml}
        <div class="bzv-detail-grid">
          <div class="bzv-detail-card">${rootBlockHtml}</div>
          <div class="bzv-detail-card">
            <div class="bzv-detail-card-title"><span>气脉流向、紧贴位次与合冲刑破</span><span>${sec ? esc(sec.name) : ''}</span></div>
            ${relatedEdges.length ? relatedEdges.map(e => `<div>• ${esc(e.text)}（${esc(e.route)} · ${e.active ? '畅通' : '<span class="bzv-note-warn">受阻✕</span>'}）</div>`).join('') : '<div class="bzv-sub-note">暂无额外气脉</div>'}
            ${adjPosEdges.length ? `<div class="bzv-list"><div class="bzv-list-title">同柱 / 紧贴位次（距 ≤ 1）</div>${adjPosEdges.map(e => `<div>• ${esc(e.text)} <span class="bzv-tag-origin">[${e.origin === 'engine' ? '引擎直出' : '位次模型'}]</span></div>`).join('')}</div>` : ''}
            ${relatedInter.length ? `<div class="bzv-list"><div class="bzv-list-title">合冲刑破条款</div>${relatedInter.map(i => `<div>• ${esc(i.text)}${i.status ? `（${esc(i.status)}）` : ''}</div>`).join('')}</div>` : ''}
          </div>
        </div>
      `;
    } else if (uiState.selectedSectorKey) {
      const sec = model.sectors.find(x => x.key === uiState.selectedSectorKey);
      const share = weightedShares.byKey[sec.key] || { pct: 0 };
      const secNodes = model.nodes.filter(n => n.sectorKey === sec.key);
      const secRoots = findRootsForElement(model, sec.wx);
      const nodeIds = new Set(secNodes.map(n => n.id));
      const secEdges = displayEdges.filter(e => e.sectorKey === sec.key || nodeIds.has(e.fromId) || nodeIds.has(e.toId));
      const secInter = model.interactions.filter(i => nodeIds.has(i.leftId) || nodeIds.has(i.rightId));
      focusPill.textContent = `五行扇区 · ${sec.roleLabel}`;

      body.innerHTML = `
        <div class="bzv-inspector-main">
          <strong>${esc(sec.name)}（${esc(sec.wx)} · ${esc(sec.rel)}）</strong>
          <div class="bzv-inspector-head-right">
            ${roleBadgeHtml(sec.role, sec.roleLabel)}
            <span class="bzv-inspector-meta">${esc(weightedShares.label)} ${share.pct.toFixed(1)}% · 五行分值 ${sec.score}</span>
          </div>
        </div>
        <div class="bzv-detail-grid">
          <div class="bzv-detail-card">
            <div class="bzv-detail-card-title"><span>能量来源：明字落位 + 地支暗藏</span><span>共 ${secNodes.length} 明字 · ${secRoots.length} 藏干</span></div>
            <div class="bzv-sub-note">天干地支本气明字：</div>
            ${secNodes.length
              ? secNodes.map(n => `<div>• <strong>${esc(n.pillarLabel)}「${esc(n.char)}」</strong> · ${esc(n.tenGod)}（权重 ${n.weight}）</div>`).join('')
              : '<div class="bzv-sub-note">• 本气明字未落入，主要靠地支藏干或岁运补入。</div>'}
            <div class="bzv-list"><div class="bzv-list-title">地支藏干贡献（含权重折算）</div>${secRoots.length
              ? secRoots.map(r => `<div>• ${esc(r.node.pillarLabel)}「${esc(r.node.char)}」藏 <strong>${esc(r.stem)}</strong>（${esc(r.tenGod)} ${r.pct}% · 折算 ${r.weighted} · ${esc(findStemRevealInfo(model, r.stem, sec.wx))}）</div>`).join('')
              : '<div class="bzv-sub-note">• 四柱地支亦无该五行藏干。</div>'}</div>
          </div>
          <div class="bzv-detail-card">
            <div class="bzv-detail-card-title"><span>十神职能与关联气脉</span><span>${esc(sec.rel)}</span></div>
            <div>包含十神：<strong>${esc(sec.gods.join(' / '))}</strong> · 本盘定位：<strong>${esc(sec.roleLabel)}</strong></div>
            ${secEdges.length ? `<div class="bzv-list"><div class="bzv-list-title">经过该扇区的气脉</div>${secEdges.map(e => `<div>• ${esc(e.text)}（${e.active ? '畅通' : '<span class="bzv-note-warn">受阻✕</span>'}）</div>`).join('')}</div>` : ''}
            ${secInter.length ? `<div class="bzv-list"><div class="bzv-list-title">涉及合冲刑破</div>${secInter.map(i => `<div>• ${esc(i.text)}</div>`).join('')}</div>` : ''}
          </div>
        </div>
      `;
    } else if (uiState.selectedEdgeId) {
      const posEdge = posEdges.find(e => e.id === uiState.selectedEdgeId);
      const edge = displayEdges.find(e => e.id === uiState.selectedEdgeId);
      const inter = model.interactions.find(i => i.id === uiState.selectedEdgeId);
      if (posEdge) {
        const isEngine = posEdge.origin === 'engine';
        const pairInter = model.interactions.filter(i =>
          (i.leftId === posEdge.fromId && i.rightId === posEdge.toId) ||
          (i.leftId === posEdge.toId && i.rightId === posEdge.fromId)
        );
        focusPill.textContent = posEdge.isRemote ? '遥隔线索' : (posEdge.active ? '畅通位次脉' : '受阻 / 通关拦截');
        body.innerHTML = `
          <div class="bzv-inspector-main">
            <strong>${esc(posEdge.route)}</strong>
            <span class="bzv-pill ${isEngine ? 'bzv-pill-engine' : 'bzv-pill-model'}">${isEngine ? '引擎主链直出' : '位次模型推演（待补入主引擎）'}</span>
          </div>
          <div class="bzv-detail-grid">
            <div class="bzv-detail-card">
              <div class="bzv-detail-card-title"><span>作用条款与距离层级</span><span>${esc(DIST_LABELS[posEdge.dist] || '')}</span></div>
              <div><strong>${esc(posEdge.text)}</strong></div>
              <div>${esc(posEdge.status)}</div>
            </div>
            <div class="bzv-detail-card">
              <div class="bzv-detail-card-title"><span>两端干支权重与叠见关系</span><span>${posEdge.active ? '畅通' : '受阻✕'}</span></div>
              <div>• 施力方：${esc(describeRefNode(model, posEdge.fromId))}</div>
              <div>• 受力方：${esc(describeRefNode(model, posEdge.toId))}</div>
              ${pairInter.length ? `<div class="bzv-list"><div class="bzv-list-title">同对合冲</div>${pairInter.map(i => `<div>• ${esc(i.text)}</div>`).join('')}</div>` : ''}
            </div>
          </div>
        `;
      } else if (edge) {
        const siblings = (edge.nodeId && edge.sectorKey)
          ? displayEdges.filter(x => x.nodeId && x.sectorKey === edge.sectorKey && x.action === edge.action && x.active === edge.active)
          : [edge];
        const sec = edge.sectorKey ? model.sectors.find(s => s.key === edge.sectorKey) : null;
        const bundleWeight = round2(siblings.reduce((acc, x) => acc + (x.weight || 0), 0));
        const endIds = new Set(siblings.flatMap(x => [x.fromId, x.toId]).filter(id => id && id !== 'dayMaster'));
        const relatedInter = model.interactions.filter(i => endIds.has(i.leftId) || endIds.has(i.rightId));
        const relatedChains = displayEdges.filter(x => !x.nodeId && (endIds.has(x.fromId) || endIds.has(x.toId)));
        focusPill.textContent = edge.active ? '畅通气脉' : '受阻路径';

        body.innerHTML = `
          <div class="bzv-inspector-main">
            <strong>${esc(edge.route)}${siblings.length > 1 ? ` · ${esc(edge.action)}合流（${siblings.length} 柱）` : ''}</strong>
            <div class="bzv-inspector-head-right">
              ${sec ? roleBadgeHtml(sec.role, sec.roleLabel) : ''}
              <span class="bzv-pill bzv-pill-engine">${edge.nodeId ? `合流权重 ${bundleWeight}` : '原局气脉'}</span>
            </div>
          </div>
          <div class="bzv-detail-grid">
            <div class="bzv-detail-card">
              <div class="bzv-detail-card-title"><span>气脉流向与同向分枝明细</span><span>${esc(edgeActionSemantics(edge.action))}</span></div>
              <div><strong>${esc(edge.text)}</strong></div>
              <div class="bzv-sub-note">${esc(edge.status)}</div>
              <div class="bzv-list">${siblings.map(x => {
                const n = x.nodeId ? model.nodes.find(nd => nd.id === x.nodeId) : null;
                return `<div>• ${n ? `${esc(n.pillarLabel)}「${esc(n.char)}」${esc(n.tenGod)}（权重 ${n.weight}）` : `${esc(x.fromLabel)} → ${esc(x.toLabel)}`} · ${x.active ? '畅通' : '<span class="bzv-note-warn">受阻✕</span>'}</div>`;
              }).join('')}</div>
            </div>
            <div class="bzv-detail-card">
              <div class="bzv-detail-card-title"><span>两端与关联主链／合冲</span><span>${sec ? `${esc(sec.name)}·${esc(sec.wx)}` : '作用端详情'}</span></div>
              ${edge.nodeId ? `<div>• 核心受/施力：${esc(model.meta.dayStem)}${esc(model.meta.dayElement)}日主（扶身 ${model.meta.supportScore}）</div>` : `<div>• 施力方：${esc(describeRefNode(model, edge.fromId))}</div><div>• 受力方：${esc(describeRefNode(model, edge.toId))}</div>`}
              ${relatedChains.map(c => `<div>• [${esc(c.route)}] ${esc(c.text)}</div>`).join('')}
              ${relatedInter.length ? `<div class="bzv-list"><div class="bzv-list-title">关联合冲刑破</div>${relatedInter.map(i => `<div>• ${esc(i.text)}</div>`).join('')}</div>` : (!relatedChains.length ? '<div class="bzv-sub-note">关联节点无额外合冲阻隔，气脉直接传导。</div>' : '')}
            </div>
          </div>
        `;
      } else if (inter) {
        const samePair = model.interactions.filter(i =>
          (i.leftId === inter.leftId && i.rightId === inter.rightId) ||
          (i.leftId === inter.rightId && i.rightId === inter.leftId)
        );
        const pA = matrix.byId[inter.leftId], pB = matrix.byId[inter.rightId];
        const dist = (pA && pB) ? Math.abs(pA.col - pB.col) : null;
        focusPill.textContent = dist !== null ? `干支作用 · ${DIST_LABELS[dist]}` : `干支作用 · ${inter.type}`;
        body.innerHTML = `
          <div class="bzv-inspector-main">
            <strong>${esc(samePair.map(i => i.text).join('；'))}</strong>
            <span class="bzv-pill bzv-pill-engine">引擎合冲裁决</span>
          </div>
          <div class="bzv-detail-grid">
            <div class="bzv-detail-card">
              <div class="bzv-detail-card-title"><span>裁决条款</span><span>${dist !== null ? esc(DIST_LABELS[dist]) : esc(inter.type)}</span></div>
              ${samePair.map(i => `<div>• ${esc(i.type)}：${esc(i.status || '原局作用')}</div>`).join('')}
            </div>
            <div class="bzv-detail-card">
              <div class="bzv-detail-card-title"><span>作用两端干支</span><span>权重对照</span></div>
              <div>• ${esc(describeRefNode(model, inter.leftId))}</div>
              <div>• ${esc(describeRefNode(model, inter.rightId))}</div>
            </div>
          </div>
        `;
      }
    } else {
      focusPill.textContent = uiState.relLayer === 'flow' ? '星盘全景' : (uiState.relLayer === 'position' ? '四柱位次' : '合冲明细');
      const blocked = displayEdges.filter(e => !e.active);
      const chains = displayEdges.filter(e => e.sourceType === 'engine-chain' || e.sourceType === 'remedy-chain');
      const topDirect = displayEdges
        .filter(e => e.nodeId)
        .slice()
        .sort((a, b) => (b.weight || 0) - (a.weight || 0))
        .slice(0, 2);
      const layerDesc = uiState.relLayer === 'position'
        ? '按真实「年—月—日—时」排布同柱上下、紧贴邻柱与隔柱十神互作用；点连线或干支看完整拆解。'
        : (uiState.relLayer === 'interactions'
          ? '按四柱位次展示合冲刑破远近：水平主道为紧贴，上下弧道为隔柱与遥合；点连线或干支看完整条款。'
          : `${weightBasisText(weightedShares)}；点日主、扇瓣、连线或任意干支看完整剖析。`);

      const highlights = [];
      if (blocked.length) {
        blocked.slice(0, 2).forEach(e => highlights.push(`<div>• 受阻线索：${esc(e.text)} <span class="bzv-note-warn">（${esc(e.status)}）</span></div>`));
      }
      if (chains.length) {
        chains.slice(0, 2).forEach(e => highlights.push(`<div>• ${esc(e.route)}：${esc(e.text)}</div>`));
      }
      if (!highlights.length) {
        topDirect.forEach(e => highlights.push(`<div>• 强势直联：${esc(e.text)}（权重 ${e.weight}）</div>`));
      }

      body.innerHTML = `
        <div class="bzv-inspector-main">
          <span class="bzv-inspector-headline">
            <strong>${esc(model.meta.dayStem)}${esc(model.meta.dayElement)}日主 · ${esc(model.meta.strength)}</strong>
            ${model.meta.imagery ? `<span class="bzv-imagery-tag">意象：${esc(model.meta.imagery)}</span>` : ''}
          </span>
          <span class="bzv-inspector-meta">扶身指数 ${model.meta.supportScore} / 100 · 月令权重 40 居首</span>
        </div>
        <div class="bzv-chip-row">${usefulChipsHtml(model)}</div>
        <div class="bzv-detail-grid">
          <div class="bzv-detail-card">
            <div class="bzv-detail-card-title"><span>原局能量态势</span><span>${esc(summary.dominant.name)}最旺 ${summary.dominant.pct.toFixed(1)}%</span></div>
            <div>生扶方（印星 + 比劫）：<strong>${summary.supportPct.toFixed(1)}%</strong> · 泄耗克方（食伤 + 财 + 官杀）：<strong>${summary.drainPct.toFixed(1)}%</strong></div>
            <div class="bzv-sub-note">${summary.rows.map(r => `${esc(r.name)} ${r.pct.toFixed(1)}%`).join(' · ')}</div>
          </div>
          <div class="bzv-detail-card">
            <div class="bzv-detail-card-title"><span>关键脉络与交互指引</span><span>${model.interactions.length} 组原局合冲</span></div>
            ${highlights.join('')}
            <div class="bzv-sub-note">${esc(layerDesc)}</div>
          </div>
        </div>
      `;
    }
    const selectedName = body.querySelector('.bzv-inspector-main strong')?.textContent;
    return hasFocus && selectedName ? focusPill.textContent + '，' + selectedName.split('；')[0] : focusPill.textContent;
  }

  // ---------- Luck Curve Data Extraction (Lazy & Memoized) ----------
  const TREND_PARAMETERS = Object.freeze({ compression: 0.12, kappa: 0.55, bandScale: 0.45, oppDamp: 0.35 });

  const compressTrend = value => value / (1 + TREND_PARAMETERS.compression * value);
  const netTrendImpulse = net => TREND_PARAMETERS.kappa * Math.sign(net) * compressTrend(Math.abs(net));

  function computeAnnualLevel(annual) {
    const amp = annual && annual.amplitude;
    const missingFields = amp ? (amp.missingFields || []).slice() : ['amplitude'];
    const P = amp && amp.positive, N = amp && amp.negative;
    const valid = amp && amp.available && Number.isFinite(P) && Number.isFinite(N) && P >= 0 && N >= 0;
    const direction = annual && annual.direction;
    let available = !!valid && ['positive', 'negative', 'mixed', 'neutral'].includes(direction);
    const hasPending = amp && (amp.hasPending || (amp.breakdown || []).some(x => x.status === 'potential')) || (annual && (annual.uncertainty || []).length > 0);
    if (available && direction === 'neutral' && (hasPending || P !== 0 || N !== 0)) {
      available = false; missingFields.push('neutral.unresolved');
    }
    const fp = valid ? compressTrend(P) : 0;
    const fn = valid ? compressTrend(N) : 0;
    const hasNet = amp && Number.isFinite(amp.net);
    const level = available
      ? (hasNet
        ? netTrendImpulse(amp.net)
        : TREND_PARAMETERS.kappa * (fp - fn) / (1 + TREND_PARAMETERS.oppDamp * Math.min(fp, fn)))
      : null;
    return { available, missingFields, level,
      bandUp: valid ? TREND_PARAMETERS.bandScale * fp : 0, bandDown: valid ? TREND_PARAMETERS.bandScale * fn : 0 };
  }

  function formatSigned(value) {
    return value === null ? '待判' : `${value >= 0 ? '+' : ''}${value.toFixed(2)}`;
  }

  function describeTrendLevel(yr) {
    return yr.available ? `${yr.cumulativeHasPriorPending ? '已知推动小计，累计含待判' : '已知年度推动累计'} ${formatSigned(yr.displayLevel)}` : '当年待判';
  }

  function describeAnnualImpulse(yr) {
    if (!yr.available) return '当年待判';
    if (yr.displayImpulse > 0) return `当年助力 +${yr.displayImpulse.toFixed(2)}`;
    if (yr.displayImpulse < 0) return `当年阻力 ${yr.displayImpulse.toFixed(2)}`;
    return '当年净力度 0.00';
  }

  function humanizePendingReason(raw) {
    const fallback = '关键依据还不够，整体走向暂难定论';
    const input = Array.isArray(raw) ? raw : [raw];
    const reasons = input.flatMap(reason => String(reason ?? '')
      .replace(/[｜|][^；;\n]*双情景[^；;\n]*/g, '')
      .split(/[；;\n]+/)).map(reason => {
      if (/两种看法|常观看法|顺势看法/.test(reason) && !/[AB] 路/.test(reason)) return '';
      if (/涨跌反转|计入财运权重后.*跨零/.test(reason)) return '加上财路变化后，不同走法可能偏顺也可能偏紧';
      if (/缺基础\s*B|缺\s*B\s*证据|基础.*缺证/.test(reason)) return '关键依据不足，暂难判断整体升降';
      if (/缺\s*W|财路待判|财运待判|有效根透待核|配对\s*B\s*与\s*W/.test(reason)) return '今年财路的关键条件还不明确';
      if (/双路分歧|A\s*路.*B\s*路.*分歧/.test(reason)) return '两种看法给出的可能走向不一致';
      if (/跨零|方向不同|分歧/.test(reason)) return '正反因素拉扯，不同走法的方向不一致';
      if (/仅.*(?:旺衰|数值|阈值)|强弱微调/.test(reason)) return '只有强弱微调，还不足以判断方向';
      if (/余根|路径转移|合化改性|改性|作用路径/.test(reason)) return '有些条件仍在变化，走向暂难定论';
      return '';
    });
    return [...new Set(reasons.filter(Boolean))].join('；') || fallback;
  }

  function pendingPlain(reasons) {
    return (root.humanizePendingReason || humanizePendingReason)(reasons);
  }

  function describeAnnualImpulsePlain(yr) {
    if (!yr.available) return '暂难定论';
    const value = yr.displayImpulse;
    if (value === 0) return yr.bandUp > 0 && yr.bandDown > 0 ? '好坏相抵' : '大致平稳';
    const magnitude = Math.abs(value);
    const index = magnitude < 0.35 ? 0 : magnitude < 0.85 ? 1 : magnitude < 1.20 ? 2 : 3;
    return (value > 0 ? ['小幅偏顺', '较为顺畅', '明显偏顺', '顺势较强']
      : ['略有阻力', '稍有压力', '明显承压', '压力较重'])[index];
  }

  function annualBadgePlain(yr) {
    if (!yr.available) return '暂难定论';
    if (yr.bandUp > 0 && yr.bandDown > 0) return '有好有坏';
    return yr.displayImpulse > 0 ? '顺利' : yr.displayImpulse < 0 ? '多留心' : '平稳';
  }

  function comparePlain(diff, missing) {
    if (missing) return '区间含 ' + missing + ' 个暂难定论的年份';
    const magnitude = Math.abs(diff);
    if (magnitude < 0.05) return '两年整体持平';
    const degree = magnitude < 0.45 ? '略有' : magnitude < 1.20 ? '明显' : '大幅';
    return '终点比起点' + degree + (diff > 0 ? '走高' : '回落');
  }

  function describeTrendLevelPlain(yr) {
    if (!yr.available) return '当年暂难定论';
    if (yr.cumulativeHasPriorPending) return '先前有年份暂难定论，整体高低仅作参考';
    return '整体走势' + (yr.displayLevel > 0.35 ? '高于起点' : yr.displayLevel < -0.35 ? '低于起点' : '接近起点');
  }

  function wealthLabelPlain(direction) {
    return { positive: '财路较顺', negative: '财路偏紧', mixed: '财路有进有出',
      neutral: '财路平稳', pending: '财路待定' }[direction] || '财路待定';
  }

  function rangeWealthLabelPlain(range) {
    if (!range || range.reason === 'missing-evidence') return wealthLabelPlain('pending');
    if (range.min < 0 && range.max > 0) return wealthLabelPlain('mixed');
    return wealthLabelPlain(range.pending ? 'pending' : range.direction);
  }

  function firstDecadeFadeWeight(yr, enabled) {
    return enabled && yr.decadeIndex === 0 ? (yr.yearIndexInDecade + 1) / 10 : 1;
  }

  function plainEvidenceText(text, fallback) {
    const value = String(text || '').trim();
    return !value || /[+-]?\d+\.\d+|\d+\s*[%％]|[A-Z]\s*(?:路|轴)|\b[ABW]\b|[A-Z]+-\d|[A-Z]+-[a-z]+|强触发|跨零|缺证|待核|待判|排除码|已锁定区间|最小确定幅度|按.*裁定/i.test(value)
      ? fallback : value;
  }

  function plainYearPoints(yr, side) {
    const positive = side === 'positive';
    const easy = yr.branch ? [] : yr.lines[positive ? 'posStd' : 'negStd'];
    const fallback = positive ? '当年有一项已看到的有利变化' : '当年有一项已看到的不利变化';
    const paidRows = (yr.branch ? yr.selectedScenario?.ledger : yr.amplitude?.breakdown) || [];
    const points = easy.filter(Boolean).map(line => plainEvidenceText(line, '')).filter(Boolean);
    if (!points.length) {
      for (const row of paidRows) {
        if (row.side !== side || !(row.contribution > 0) || row.exclusion) continue;
        const hint = row.sourcePath === 'tone' || /^T-/.test(row.ruleId || '')
          ? (positive ? '当年干支底色偏有利' : '当年干支底色偏有阻力')
          : /^W-/.test(row.ruleId || '') ? (positive ? '财路多了一项有利变化' : '财路多了一项阻力')
          : typeof root.luckTaskLine === 'function' && row.action ? root.luckTaskLine(row, positive) : fallback;
        points.push(plainEvidenceText(row.plainText, plainEvidenceText(hint, fallback)));
      }
    }
    return [...new Set(points)];
  }

  function extractOutlookLines(ann) {
    if (!ann) return { posStd: [], negStd: [], resStd: [], posPro: [], negPro: [], resPro: [] };
    if (typeof root.outlookDisplayView === 'function') {
      const view = root.outlookDisplayView(ann);
      const items = (view && view.items) || [];
      const posStd = [], negStd = [], posPro = [], negPro = [];
      items.forEach(it => {
        if (!it) return;
        if (it.direction === 'positive') {
          if (it.standard) posStd.push(it.standard);
          if (it.professional) posPro.push(it.professional);
        } else if (it.direction === 'negative') {
          if (it.standard) negStd.push(it.standard);
          if (it.professional) negPro.push(it.professional);
        }
      });
      if (view && view.mixed) {
        if (view.mixed.benefit && view.mixed.benefit.standard && posStd.indexOf(view.mixed.benefit.standard) < 0) posStd.unshift(view.mixed.benefit.standard);
        if (view.mixed.cost && view.mixed.cost.standard && negStd.indexOf(view.mixed.cost.standard) < 0) negStd.unshift(view.mixed.cost.standard);
        if (view.mixed.benefit && view.mixed.benefit.professional && posPro.indexOf(view.mixed.benefit.professional) < 0) posPro.unshift(view.mixed.benefit.professional);
        if (view.mixed.cost && view.mixed.cost.professional && negPro.indexOf(view.mixed.cost.professional) < 0) negPro.unshift(view.mixed.cost.professional);
      }
      return {
        posStd: Array.from(new Set(posStd)).slice(0, 3),
        negStd: Array.from(new Set(negStd)).slice(0, 3),
        resStd: (ann.uncertainty || []).slice(),
        posPro: Array.from(new Set(posPro)).slice(0, 3),
        negPro: Array.from(new Set(negPro)).slice(0, 3),
        resPro: (ann.uncertainty || []).slice()
      };
    }

    const pick = (arr, usePlain) => (arr || []).slice(0, 2).map(e => (usePlain ? (e.plainText || e.text) : (e.text || e.plainText)) || '');
    const ev = ann.evidence || [];
    const res = ann.reservations || [];
    return {
      posStd: pick(ev.filter(e => e.direction === 'positive'), true),
      negStd: pick(ev.filter(e => e.direction === 'negative'), true),
      resStd: pick(res.filter(r => r.direction === 'positive' || r.direction === 'negative'), true),
      posPro: pick(ev.filter(e => e.direction === 'positive'), false),
      negPro: pick(ev.filter(e => e.direction === 'negative'), false),
      resPro: pick(res.filter(r => r.direction === 'positive' || r.direction === 'negative'), false)
    };
  }

  function dirCode(dir) {
    if (dir === 'positive') return 'p';
    if (dir === 'negative') return 'n';
    if (dir === 'mixed') return 'm';
    if (dir === 'neutral') return 'u';
    return 'pending';
  }

  function getLuckCacheKey(data, luck, usefulView, options) {
    return JSON.stringify([
      chartFingerprint(data),
      (usefulView && usefulView.version) || '',
      luck.currentYear,
      luck.rows.map(r => [r.gz, r.from, r.to, typeof root.luckStartYear === 'function' ? root.luckStartYear(data, r) : null]),
      options && Number.isFinite(options.wealthExtraWeight) ? options.wealthExtraWeight : null
    ]);
  }

  const FOLLOW_LABEL = { A: 'A 路·常格扶抑', B: 'B 路·假从顺势' };
  const FOLLOW_PLAIN_LABEL = Object.freeze({ dual: '双看法原判', A: '常观看法', B: '顺势看法' });
  const FOLLOW_OPTIONS = Object.freeze({ up: '明显变顺', neutral: '差不多', down: '明显更吃力', skip: '记不清' });
  const followEligible = follow => follow?.status === '入围' && !!follow.type;
  const followAgeTier = age => age >= 16 ? 1 : 0;
  const followPhaseCount = questions => new Set(questions.map(q => q.decadeKey)).size;
  const followBothDirections = questions => new Set(questions.map(q => q.upMapsTo)).size === 2;

  function strictRangeSign(range) {
    if (!range || range.pending || ![range.min, range.max, range.guaranteed].every(Number.isFinite)) return 0;
    return range.min > 0 ? 1 : range.max < 0 ? -1 : 0;
  }

  function followQuestionPool(years, currentYear, birthYear) {
    return years.flatMap(yr => {
      const age = yr.y - birthYear + 1;
      if (age < 12 || !followEligible(yr.fakeFollow) || yr.y >= currentYear) return [];
      const { A, B } = yr.wealthMerge?.byBranch || {};
      const sign = strictRangeSign(A?.effective);
      if (!sign || sign !== -strictRangeSign(B?.effective) ||
          sign !== strictRangeSign(A.B) || -sign !== strictRangeSign(B.B)) return [];
      const a = A.effective.guaranteed, b = B.effective.guaranteed;
      return [{
        year: yr.y,
        age,
        decadeKey: `${yr.decade.startYear}:${yr.decade.gz}`,
        decadeGz: yr.decade.gz,
        strong: Math.min(Math.abs(a), Math.abs(b)) >= 2,
        spread: Math.abs(a - b),
        upMapsTo: sign > 0 ? 'A' : 'B',
        downMapsTo: sign > 0 ? 'B' : 'A'
      }];
    });
  }

  function lockFollowQuestions(pool) {
    if (pool.length < 3 || followPhaseCount(pool) < 2) return Object.freeze([]);
    const byAge = (a, b) => followAgeTier(b.age) - followAgeTier(a.age);
    const ranked = pool.slice().sort((a, b) => byAge(a, b) || b.strong - a.strong || b.spread - a.spread || b.year - a.year);
    const group = [];
    for (const tier of [1, 0]) {
      const buckets = new Map();
      for (const q of ranked.filter(q => followAgeTier(q.age) === tier)) {
        if (!buckets.has(q.decadeKey)) buckets.set(q.decadeKey, []);
        buckets.get(q.decadeKey).push(q);
      }
      const queues = [...buckets.values()];
      for (let i = 0; group.length < 5 && queues.some(queue => i < queue.length); i++) {
        for (const queue of queues) if (group.length < 5 && queue[i]) group.push(queue[i]);
      }
    }
    if (followPhaseCount(group) === 1) {
      group[group.length - 1] = ranked.find(q => q.decadeKey !== group[0].decadeKey);
    }
    if (followBothDirections(ranked) && !followBothDirections(group)) {
      const missingDirection = ranked.find(q => q.upMapsTo !== group[0].upMapsTo);
      for (let i = group.length - 1; i >= 0; i--) {
        const next = group.slice();
        next[i] = missingDirection;
        if (followPhaseCount(next) < 2) continue;
        group[i] = missingDirection;
        break;
      }
    }
    const selectable = hold => group.filter(q => q !== hold);
    const possible = group.filter(hold => followPhaseCount(selectable(hold)) >= 2);
    const preferred = possible.filter(hold => followBothDirections(selectable(hold)));
    const holdout = (preferred.length ? preferred : possible).sort((a, b) => byAge(a, b) || b.year - a.year || b.spread - a.spread)[0];
    return Object.freeze(group.sort((a, b) => a.year - b.year).map(q => Object.freeze({
      ...q, role: q === holdout ? 'holdout' : 'selection'
    })));
  }

  function judgeFollowAnswers(deck, answers) {
    const route = q => answers[q.year] === 'up' ? q.upMapsTo : answers[q.year] === 'down' ? q.downMapsTo : null;
    const votes = deck.filter(q => q.role === 'selection' && route(q));
    const paths = new Set(votes.map(route));
    if (paths.size > 1) return { branch: null, reason: 'conflict' };
    if (votes.length < 2) return { branch: null, reason: 'insufficient' };
    if (followPhaseCount(votes) < 2) return { branch: null, reason: 'same-decade' };
    const holdout = deck.find(q => q.role === 'holdout');
    const branch = route(votes[0]);
    return holdout && route(holdout) === branch ? { branch, reason: 'matched' } : { branch: null, reason: 'holdout' };
  }

  function followDeckSignature(deck) {
    return JSON.stringify(deck.map(q => [q.year, q.role, q.upMapsTo, q.downMapsTo, q.decadeKey]));
  }

  function followPreference(saved, stamp) {
    return !!saved && saved.birthKey === stamp.birthKey && saved.engineVersion === stamp.engineVersion &&
      saved.deckSignature === stamp.deckSignature &&
      (saved.source === 'manual' && ['dual', 'A', 'B'].includes(saved.branch) ||
       saved.source === 'auto' && stamp.deckSignature !== '[]' && ['A', 'B'].includes(saved.branch));
  }

  function projectFollowYear(yr, branch) {
    const routes = yr.wealthMerge?.byBranch;
    if (!routes?.[branch]) return yr;
    const route = routes[branch], effective = route.effective;
    const available = !effective.pending && Number.isFinite(effective.guaranteed);
    const net = available ? effective.guaranteed : null;
    const branchScenarios = (yr.followScenarios || []).filter(scenario => scenario.branch === branch);
    let positive = 0, negative = 0, selectedScenario = null;
    if (available) {
      const selected = selectedScenario = branchScenarios.reduce((best, scenario) => {
        if (scenario.appliedTotal !== net) return best;
        return !best || Math.abs(scenario.W) < Math.abs(best.W) ? scenario : best;
      }, null);
      if (selected) {
        for (const row of selected.ledger) {
          if (!(row.contribution > 0)) continue;
          if (row.side === 'positive') positive += row.contribution;
          if (row.side === 'negative') negative += row.contribution;
        }
        // appliedTotal already encodes B fallback, so only count W the engine included.
        const delta = selected.appliedTotal === selected.B ? 0 : yr.wealthMerge.weight * selected.W;
        positive += Math.max(0, delta);
        negative += Math.max(0, -delta);
      }
    }
    const reason = effective.reason === 'missing-evidence' ? '该路缺基础 B 证据' : '该路内部可行情景跨零';
    const originalPending = !yr.available;
    const originalReasons = yr.wealthMerge.reasons?.length ? yr.wealthMerge.reasons : yr.lines.resPro;
    return {
      ...yr, branch, route, otherRoute: routes[branch === 'A' ? 'B' : 'A'],
      branchScenarios, selectedScenario, originalPending, originalReasons, available, net,
      d: dirCode(effective.direction),
      proLbl: DIR_PRO_MAP[dirCode(effective.direction)],
      stdLbl: DIR_STD_MAP[dirCode(effective.direction)],
      annualImpulse: available ? netTrendImpulse(net) : null,
      bandUp: TREND_PARAMETERS.bandScale * compressTrend(positive),
      bandDown: TREND_PARAMETERS.bandScale * compressTrend(negative),
      lines: { posPro: [], posStd: [], negPro: [], negStd: [], resPro: [reason], resStd: [reason] }
    };
  }

  function followRangeText(range) {
    if (range.reason === 'missing-evidence') return '待判（缺证）';
    const values = range.min === range.max ? formatSigned(range.min) : `${formatSigned(range.min)}～${formatSigned(range.max)}`;
    if (range.pending) return `待判（${values}）`;
    return range.min === range.max ? values : `${values}（确定值 ${formatSigned(range.guaranteed)}）`;
  }

  function followRouteImpulsePlain(branch, route, opts) {
    const effective = route.effective;
    const available = !effective.pending && Number.isFinite(effective.guaranteed);
    const year = opts.year;
    const displayImpulse = available ? netTrendImpulse(effective.guaranteed) *
      (year ? firstDecadeFadeWeight(year, opts.fadeIn) : 1) : 0;
    const projected = available && effective.guaranteed === 0 && year
      ? (year.branch === branch ? year : projectFollowYear(year, branch)) : null;
    return describeAnnualImpulsePlain({ available, displayImpulse, bandUp: projected?.bandUp, bandDown: projected?.bandDown });
  }

  function followPendingPlain(yr) {
    if (!yr.originalPending) return '';
    const current = yr.route.effective, other = yr.otherRoute.effective;
    const opposing = !current.pending && !other.pending &&
      ((current.guaranteed > 0 && other.guaranteed < 0) || (current.guaranteed < 0 && other.guaranteed > 0));
    const reasons = opposing ? '两种看法对这一年判断相反' : pendingPlain(yr.originalReasons);
    return '原双看法合起来暂难定论：' + reasons;
  }

  function followRouteText(branch, route, opts) {
    if (opts?.technical === false) {
      return FOLLOW_PLAIN_LABEL[branch] + '：' + followRouteImpulsePlain(branch, route, opts) + '｜' + rangeWealthLabelPlain(route.W);
    }
    return `${FOLLOW_LABEL[branch]}　合算 ${followRangeText(route.effective)} · 基础 B ${followRangeText(route.B)} · 财运 W ${followRangeText(route.W)}`;
  }

  function followOriginalPendingText(yr) {
    return '原综合待判' + (yr.originalReasons.length ? '：' + yr.originalReasons.join('；') : '');
  }

  function followYearSummary(yr, opts) {
    const branch = yr.branch;
    if (opts?.technical === false) {
      const options = { ...opts, year: yr };
      const missing = [branch, branch === 'A' ? 'B' : 'A'].filter(key => yr.wealthMerge.missingW?.includes(key));
      return [
        '当前视角（' + followRouteText(branch, yr.route, options).replace('：', '）：'),
        '另一看法（' + followRouteText(branch === 'A' ? 'B' : 'A', yr.otherRoute, options).replace('：', '）：'),
        followPendingPlain(yr),
        missing.length && yr.wealthMerge.weight !== 0 ? missing.map(key => FOLLOW_PLAIN_LABEL[key]).join('与') +
          '的财路条件还不明确，相关走向暂按整体判断。' : ''
      ].filter(Boolean);
    }
    return [
      ...(yr.originalPending ? [followOriginalPendingText(yr)] : []),
      `当前视角　${followRouteText(branch, yr.route)}`,
      `另一路　${followRouteText(branch === 'A' ? 'B' : 'A', yr.otherRoute)}`,
      ...(yr.wealthMerge.wealthPending && yr.wealthMerge.weight !== 0 ? ['本年缺财运证据，合算沿用引擎的基础 B 回退。'] : [])
    ];
  }

  function computeOneDecadeStep(data, eng, row, dIdx, prevGz, options) {
    const startYear = typeof root.luckStartYear === 'function' ? root.luckStartYear(data, row) : (data.time.used.year + row.from - 1);
    const fy = Array.from({ length: 10 }, (_, i) => {
      const y = startYear + i;
      const prevY = y - 1;
      const prevLuck = i === 0 ? prevGz : row.gz;
      return {
        year: y,
        gz: eng.getFlowYearGZ(y),
        previous: prevLuck ? { year: prevY, gz: eng.getFlowYearGZ(prevY), luckGz: prevLuck } : null
      };
    });
    const out = options ? eng.evaluateLuckOutlook(data, row.gz, prevGz, fy, options) : eng.evaluateLuckOutlook(data, row.gz, prevGz, fy);
    if (typeof root.tagOutlookPeriods === 'function') {
      root.tagOutlookPeriods(out, row.gz, fy);
    }
    const natalTone = out.natal && out.natal.tone ? out.natal.tone.score : 0;
    const natalProLabel = out.natal.label || '持平';
    const natalStdLabel = typeof root.outlookPlainResult === 'function'
      ? root.outlookPlainResult(typeof root.outlookDisplayView === 'function' ? root.outlookDisplayView(out.natal) : out.natal)
      : natalProLabel;

    const dcMeta = {
      index: dIdx,
      gz: row.gz,
      startYear,
      endYear: startYear + 9,
      startAge: row.from,
      endAge: row.to,
      ruleVersion: out.ruleVersion,
      natalDir: out.natal.direction,
      natalProLbl: natalProLabel,
      natalStdLbl: natalStdLabel,
      toneScore: natalTone
    };

    const years = out.years.map((yObj, yIdx) => {
      const ann = yObj.annual;
      const tone = ann.tone ? ann.tone.score : 0;
      const metrics = computeAnnualLevel(ann);
      const wealth = yObj.wealth;
      const wealthMetrics = computeAnnualLevel(wealth);
      const lines = extractOutlookLines(ann);
      const annStdLabel = typeof root.outlookPlainResult === 'function'
        ? root.outlookPlainResult(typeof root.outlookDisplayView === 'function' ? root.outlookDisplayView(ann) : ann)
        : (DIR_STD_MAP[dirCode(ann.direction)] || '待定');

      return {
        y: yObj.year,
        a: yObj.year - data.time.used.year + 1,
        gz: yObj.gz,
        decadeIndex: dIdx,
        yearIndexInDecade: yIdx,
        decade: dcMeta,
        d: dirCode(ann.direction),
        rawDir: ann.direction,
        proLbl: ann.label || DIR_PRO_MAP[dirCode(ann.direction)] || '待判',
        stdLbl: annStdLabel,
        tl: ann.tone ? ann.tone.label : '平稳',
        t: tone,
        pv: yObj.previousYear ? dirCode(yObj.previousYear.direction) : '0',
        v: metrics.level,
        amplitude: ann.amplitude,
        available: metrics.available,
        missingFields: metrics.missingFields,
        level: metrics.level,
        annualImpulse: metrics.level,
        rawDelta: metrics.level,
        netStep: metrics.level,
        bandUp: metrics.bandUp,
        bandDown: metrics.bandDown,
        wealthImpulse: wealthMetrics.level,
        wealthDir: wealth?.direction,
        wealthLabel: wealth?.label,
        wealthReasons: wealth?.reasons || [],
        wealthNote: wealth?.note || '',
        wealthUncertainty: wealth?.uncertainty || [],
        wealthAvailable: wealthMetrics.available,
        wealthMerge: yObj.wealthMerge || ann.wealthMerge || null,
        ...(followEligible(yObj.fakeFollow) ? { fakeFollow: yObj.fakeFollow, followScenarios: yObj.scenarios } : {}),
        baseRange: yObj.comprehensiveRange || null,
        wealthRange: yObj.wealthRange || null,
        lines
      };
    });

    dcMeta.years = years;
    return dcMeta;
  }

  function finalizeLuckModel(currentYear, decades) {
    const allYears = decades.flatMap(d => d.years).sort((a, b) => a.y - b.y);
    let cumulative = 0, wealthHeight = 0, priorPending = false;
    for (const yr of allYears) {
      yr.prevPlotLevel = cumulative;
      yr.cumulativeHasPriorPending = priorPending;
      if (yr.available) cumulative += yr.annualImpulse;
      else priorPending = true;
      yr.plotLevel = cumulative;
      yr.level = yr.available ? cumulative : null;
      yr.prevWealthPlotLevel = wealthHeight;
      if (yr.wealthAvailable) wealthHeight = yr.wealthImpulse;
      yr.wealthPlotLevel = wealthHeight;
      yr.wealthLevel = yr.wealthImpulse;
    }
    return Object.freeze({ currentYear, decades, allYears });
  }

  function compareLuckInterval(allYears, yrA, yrB) {
    const [earlyYr, lateYr] = yrA.y <= yrB.y ? [yrA, yrB] : [yrB, yrA];
    const steps = allYears.filter(yr => yr.y > earlyYr.y && yr.y <= lateYr.y);
    const missingSteps = lateYr.y - earlyYr.y - steps.filter(yr => yr.available).length;
    const missing = missingSteps + (earlyYr.available ? 0 : 1);
    const diff = missing ? null : yrB.displayLevel - yrA.displayLevel;
    const known = [earlyYr, ...steps].filter(yr => yr.available);
    const peak = known.reduce((best, yr) => yr.displayLevel > best.displayLevel ? yr : best, known[0]);
    const trough = known.reduce((best, yr) => yr.displayLevel < best.displayLevel ? yr : best, known[0]);
    const summary = missing
      ? `含 ${missing} 个待判年份，完整累计升降未知`
      : `已知累计变化 ${formatSigned(diff)}`;
    return { diff, missing, summary, peak, trough };
  }

  function buildLuckModel(data, options) {
    const engRef = getEngineRef();
    const eng = engRef.eng;
    if (!data || !eng || !eng.evaluateLuckOutlook || typeof root.getLuckData !== 'function') return null;
    const luck = root.getLuckData(data);
    const usefulView = getUsefulSummary(data);
    const cacheKey = getLuckCacheKey(data, luck, usefulView, options);
    if (luckModelCache.key === cacheKey && luckModelCache.model) {
      return luckModelCache.model;
    }

    const decades = luck.rows.map((row, dIdx) => {
      const prevGz = dIdx > 0 ? luck.rows[dIdx - 1].gz : null;
      return computeOneDecadeStep(data, eng, row, dIdx, prevGz, options);
    });
    const model = finalizeLuckModel(luck.currentYear, decades);
    luckModelCache.key = cacheKey;
    luckModelCache.model = model;
    return model;
  }

  const LUCK_SUBTITLE = {
    standard: '黑线看整体顺遂与体感起伏，色柱看当年顺逆。',
    professional: '主线为已知年度推动累计，副柱为当年净力度。'
  };
  const LUCK_REASSURANCE = {
    standard: '曲线高低主要反映各阶段的顺遂度与精力耗费，走低多代表这几年更费心、宜稳步应对，并不直接等同于财富多少（具体财路见下方明细）。',
    professional: '主线反映各阶段结构顺逆与承压起伏（综合年度推动含既有财路加权），走低多代表结构承压偏重，不等同于单一财富高低；具体财路与双边来源见下方明细。'
  };
  const LUCK_DELTA_LABEL = {
    standard: '当年顺逆（绿偏顺 · 红承压 · 点平稳 · × 暂难定论）',
    professional: '当年净力度（绿助力 · 红阻力 · 点净零 · × 待判）'
  };

  async function renderLuckSectionAsync(container, data, options) {
    luckSwitchHelpCleanup.get(container)?.();
    if (!container || !data) return Promise.resolve(null);
    const token = ++luckJobToken;
    const isCurrent = () => token === luckJobToken && container.isConnected !== false && isLuckViewActive();
    try {
      const engRef = getEngineRef();
      const eng = engRef.eng;
      if (!eng || !eng.evaluateLuckOutlook || typeof root.getLuckData !== 'function') {
        throw new Error('走势数据暂不可用');
      }
      const luck = root.getLuckData(data);
      if (!luck || !luck.rows || !luck.rows.length) {
        throw new Error('走势数据暂不可用');
      }
      const usefulView = getUsefulSummary(data);
      const cacheKey = getLuckCacheKey(data, luck, usefulView, options);

      if (luckModelCache.key === cacheKey && luckModelCache.model) {
        if (isCurrent()) {
          renderLuckSection(container, data, options);
        }
        return Promise.resolve(luckModelCache.model);
      }

      const total = luck.rows.length;
      container.innerHTML = `
        <div class="bzv-panel">
          <div class="bzv-block-title">
            <div class="bzv-block-title-main">
              <strong>大运流年运势走势</strong>
              <span>${LUCK_SUBTITLE[isTechnicalMode() ? 'professional' : 'standard']}</span>
            </div>
          </div>
          <div class="bzv-loading" role="status" aria-live="polite">
            <div class="bzv-loading-title">正在推算大运流年走势（0 / ${total} 步大运）…</div>
            <div class="bzv-progress-track"><div class="bzv-progress-fill" style="width:0%"></div></div>
            <div class="bzv-loading-meta">分步推演十年干支与年度状态，完成后自动展开互动图谱</div>
          </div>
        </div>
      `;

      const titleEl = typeof container.querySelector === 'function' ? container.querySelector('.bzv-loading-title') : null;
      const fillEl = typeof container.querySelector === 'function' ? container.querySelector('.bzv-progress-fill') : null;
      const scheduleTick = typeof root.setTimeout === 'function' ? root.setTimeout.bind(root) : setTimeout;

      return await new Promise((resolve, reject) => {
        let dIdx = 0;
        const decadesRaw = [];

        function tick() {
          if (!isCurrent()) {
            resolve(null);
            return;
          }
          try {
            const row = luck.rows[dIdx];
            const prevGz = dIdx > 0 ? luck.rows[dIdx - 1].gz : null;
            decadesRaw.push(computeOneDecadeStep(data, eng, row, dIdx, prevGz, options));
            dIdx++;

            const pct = Math.round((dIdx / total) * 100);
            if (titleEl) titleEl.textContent = `正在推算大运流年走势（${dIdx} / ${total} 步大运）…`;
            if (fillEl && fillEl.style) fillEl.style.width = `${pct}%`;

            if (dIdx < total) {
              scheduleTick(tick, 0);
              return;
            }

            const model = finalizeLuckModel(luck.currentYear, decadesRaw);
            if (!isCurrent()) { resolve(null); return; }
            luckModelCache.key = cacheKey;
            luckModelCache.model = model;

            if (isCurrent()) {
              renderLuckSection(container, data, options);
            }
            resolve(model);
          } catch (err) {
            reject(err);
          }
        }

        scheduleTick(tick, 0);
      });
    } catch (err) {
      if (isCurrent()) {
        luckModelCache.key = '';
        luckModelCache.model = null;
        container.innerHTML = `<div class="bzv-panel"><div class="bzv-loading" role="alert">
          <div class="bzv-loading-title">大运流年走势推算失败</div>
          <div class="bzv-loading-meta">暂时无法生成走势，请重试。</div>
          <button type="button" class="bzv-btn" data-bzv-luck-retry>重新推算</button>
        </div></div>`;
        const retry = container.querySelector('[data-bzv-luck-retry]');
        if (retry) retry.onclick = () => {
          if (isCurrent()) renderLuckSectionAsync(container, data);
        };
      }
      return null;
    }
  }

  function monotonePath(pts) {
    const n = pts.length;
    if (n === 0) return '';
    if (n === 1) return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    if (n === 2) return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)} L ${pts[1].x.toFixed(1)} ${pts[1].y.toFixed(1)}`;

    const d = new Array(n - 1);
    const m = new Array(n);
    for (let i = 0; i < n - 1; i++) {
      d[i] = (pts[i + 1].y - pts[i].y) / (pts[i + 1].x - pts[i].x || 1);
    }
    m[0] = d[0];
    m[n - 1] = d[n - 2];
    for (let i = 1; i < n - 1; i++) {
      if (d[i - 1] * d[i] <= 0) m[i] = 0;
      else m[i] = (d[i - 1] + d[i]) / 2;
    }
    for (let i = 0; i < n - 1; i++) {
      if (d[i] === 0) {
        m[i] = 0;
        m[i + 1] = 0;
      } else {
        const a = m[i] / d[i];
        const b = m[i + 1] / d[i];
        const h2 = a * a + b * b;
        if (h2 > 9) {
          const tau = 3 / Math.sqrt(h2);
          m[i] = tau * a * d[i];
          m[i + 1] = tau * b * d[i];
        }
      }
    }
    let path = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 0; i < n - 1; i++) {
      const dx = (pts[i + 1].x - pts[i].x) / 3;
      const c1x = pts[i].x + dx;
      const c1y = pts[i].y + m[i] * dx;
      const c2x = pts[i + 1].x - dx;
      const c2y = pts[i + 1].y - m[i + 1] * dx;
      path += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${pts[i + 1].x.toFixed(1)} ${pts[i + 1].y.toFixed(1)}`;
    }
    return path;
  }

  function notifySelectYear(yrObj) {
    if (!yrObj) return;
    uiState.selectedDecadeIndex = yrObj.decadeIndex;
    uiState.selectedYear = yrObj.y;
    if (typeof root.selectLuckYear === 'function') {
      root.selectLuckYear(yrObj.decadeIndex, yrObj.yearIndexInDecade);
    } else if (typeof root.selectLuckPart === 'function') {
      root.selectLuckPart('luck', yrObj.decadeIndex);
      root.selectLuckPart('year', yrObj.yearIndexInDecade);
    }
  }

  function bindLuckPointerEvents(mainSvg, allowCompare = true) {
    if (!mainSvg || mainSvg._bzvBound) return;
    mainSvg._bzvBound = true;
    let drag = null;

    function coordsFromEvent(e, ctx) {
      const rect = mainSvg.getBoundingClientRect();
      const width = rect.width || ctx.W;
      const height = rect.height || ctx.H;
      const svgX = ((e.clientX - rect.left) / width) * ctx.W;
      const svgY = ((e.clientY - rect.top) / height) * ctx.H;
      const clamped = clamp(svgX, ctx.M.left, ctx.M.left + ctx.plotW);
      const raw = ctx.n > 1 ? Math.round((clamped - ctx.M.left) / ctx.stepX) : 0;
      const idx = clamp(raw, 0, ctx.n - 1);
      return { svgX, svgY, idx, yr: ctx.flatYears[idx].y, yrObj: ctx.flatYears[idx] };
    }

    mainSvg.addEventListener('pointerdown', e => {
      const ctx = mainSvg._bzvCtx;
      if (!ctx) return;
      const handleEl = e.target && e.target.closest && e.target.closest('[data-handle]');
      if (handleEl && uiState.compare) {
        const which = handleEl.getAttribute('data-handle');
        const fixedYear = which === 'a' ? uiState.compare.b : uiState.compare.a;
        drag = { mode: 'handle', fixedYear, which, moved: true, anchorObj: ctx.flatYears[0], pointerId: e.pointerId };
        try { mainSvg.setPointerCapture(e.pointerId); } catch (_) {}
        e.preventDefault();
        return;
      }
      const pos = coordsFromEvent(e, ctx);
      if (pos.svgY >= ctx.M.top - 4 && pos.svgX >= ctx.M.left - 12 && pos.svgX <= ctx.M.left + ctx.plotW + 12) {
        if (!allowCompare || e.pointerType === 'touch') {
          drag = { mode: 'touch-tap', startX: e.clientX, startY: e.clientY, anchorObj: pos.yrObj, moved: false };
          return;
        }
        drag = { mode: 'sweep', anchorYear: pos.yr, anchorObj: pos.yrObj, startX: e.clientX, moved: false, pointerId: e.pointerId };
        try { mainSvg.setPointerCapture(e.pointerId); } catch (_) {}
      }
    });

    mainSvg.addEventListener('pointermove', e => {
      const ctx = mainSvg._bzvCtx;
      if (!ctx) return;
      if (drag && drag.mode === 'touch-tap') {
        if (!drag.moved && Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > 8) {
          drag.moved = true;
        }
        return;
      }
      const pos = coordsFromEvent(e, ctx);
      if (drag) {
        if (drag.mode === 'handle') {
          const nextA = drag.which === 'a' ? pos.yr : drag.fixedYear;
          const nextB = drag.which === 'b' ? pos.yr : drag.fixedYear;
          if (!uiState.compare || uiState.compare.a !== nextA || uiState.compare.b !== nextB) {
            uiState.compare = { a: nextA, b: nextB };
            ctx.syncCompareUI();
          }
        } else {
          if (!drag.moved && (Math.abs(e.clientX - drag.startX) > 6 || pos.yr !== drag.anchorYear)) {
            drag.moved = true;
          }
          if (drag.moved) {
            const nextA = drag.anchorYear;
            const nextB = pos.yr;
            if (!uiState.compare || uiState.compare.a !== nextA || uiState.compare.b !== nextB) {
              uiState.compare = { a: nextA, b: nextB };
              ctx.syncHoverUI(null);
              ctx.syncCompareUI();
            }
          }
        }
        return;
      }
      if (e.pointerType === 'touch') return;
      if (pos.svgY >= ctx.M.top - 4 && pos.svgX >= ctx.M.left - 12 && pos.svgX <= ctx.M.left + ctx.plotW + 12) {
        uiState.hoverYear = pos.yr;
        ctx.syncHoverUI(pos.idx, mainSvg);
      } else if (uiState.hoverYear !== null) {
        uiState.hoverYear = null;
        ctx.syncHoverUI(null);
      }
    });

    function endDrag() {
      if (!drag) return;
      const ctx = mainSvg._bzvCtx;
      if (drag.pointerId !== undefined) {
        try { mainSvg.releasePointerCapture(drag.pointerId); } catch (_) {}
      }
      const wasMoved = drag.moved;
      const anchorObj = drag.anchorObj;
      const dragMode = drag.mode;
      drag = null;
      if (!ctx) return;
      if (!wasMoved) {
        ctx.selectYear(anchorObj);
      } else if (dragMode === 'sweep' && uiState.compare && uiState.compare.a === uiState.compare.b) {
        ctx.selectYear(anchorObj);
      } else if (dragMode !== 'touch-tap') {
        ctx.rerender();
      }
    }

    mainSvg.addEventListener('pointerup', endDrag);
    mainSvg.addEventListener('pointercancel', () => {
      if (drag && drag.pointerId !== undefined) {
        try { mainSvg.releasePointerCapture(drag.pointerId); } catch (_) {}
      }
      drag = null;
    });
    mainSvg.addEventListener('pointerleave', () => {
      if (drag) return;
      const ctx = mainSvg._bzvCtx;
      if (ctx && uiState.hoverYear !== null) {
        uiState.hoverYear = null;
        ctx.syncHoverUI(null);
      }
    });
  }

  function bindLuckSwitchHelp(container, switches) {
    const doc = root.document;
    const panel = container.querySelector('.bzv-luck-panel');
    const groups = switches.map(([switchBtn, id]) => ({
      switchBtn,
      wrapper: switchBtn.parentElement,
      button: container.querySelector(`#bzv${id}HelpBtn`),
      popover: container.querySelector(`#bzv${id}Popover`)
    }));
    const canListenOutside = typeof doc?.addEventListener === 'function' && typeof doc.removeEventListener === 'function';
    let active = null;
    let timer = null;
    let pinned = false;

    function close() {
      if (!active) return;
      if (timer !== null && typeof root.clearTimeout === 'function') root.clearTimeout(timer);
      timer = null;
      active.popover.hidden = true;
      active.button.setAttribute('aria-expanded', 'false');
      active = null;
      pinned = false;
      if (canListenOutside) {
        doc.removeEventListener('click', onOutsideClick);
        doc.removeEventListener('keydown', onEscape);
      }
    }
    function onOutsideClick(event) {
      if (!groups.some(({ wrapper }) => wrapper?.contains?.(event.target))) close();
    }
    function onEscape(event) {
      if (event.key === 'Escape') close();
    }
    function show(group) {
      const { popover, wrapper, button } = group;
      const panelBox = panel?.getBoundingClientRect?.();
      const wrapperBox = wrapper?.getBoundingClientRect?.();
      popover.hidden = false;
      button.setAttribute('aria-expanded', 'true');
      if (panelBox && wrapperBox) {
        const left = Math.max(panelBox.left, 0) + 8;
        const right = Math.min(panelBox.right, root.innerWidth || panelBox.right) - 8;
        popover.style.maxWidth = `${Math.max(0, right - left)}px`;
        const width = popover.offsetWidth;
        const edge = clamp(wrapperBox.right, left + width, right);
        popover.style.right = `${wrapperBox.right - edge}px`;
      }
    }
    function activate(group, pin) {
      close();
      active = group;
      pinned = pin;
      if (canListenOutside) {
        doc.addEventListener('click', onOutsideClick);
        doc.addEventListener('keydown', onEscape);
      }
    }

    for (const group of groups) {
      const { switchBtn, wrapper, button, popover } = group;
      popover.hidden = true;
      button.setAttribute('aria-expanded', 'false');
      button.onclick = () => {
        if (active === group && !popover.hidden) return close();
        activate(group, true);
        show(group);
      };
      switchBtn.addEventListener?.('pointerenter', event => {
        if (event?.pointerType === 'touch' || pinned || active === group) return;
        if (typeof root.setTimeout !== 'function' || typeof root.clearTimeout !== 'function') return;
        activate(group, false);
        timer = root.setTimeout(() => {
          timer = null;
          if (switchBtn.isConnected === false) close();
          else show(group);
        }, 500);
      });
      wrapper?.addEventListener?.('pointerleave', () => {
        if (active === group && !pinned) close();
      });
    }
    luckSwitchHelpCleanup.set(container, close);
    return close;
  }

  function getLuckEnvelopeWidths(years) {
    const widths = years.map(yr => yr.available ? { up: yr.displayBandUp, down: yr.displayBandDown } : null);
    let previous = -1;
    for (let next = 0; next <= years.length; next++) {
      if (next < years.length && !widths[next]) continue;
      const before = widths[previous];
      const after = widths[next];
      for (let i = previous + 1; i < next; i++) {
        if (before && after) {
          const t = (i - previous) / (next - previous);
          widths[i] = { up: before.up + (after.up - before.up) * t, down: before.down + (after.down - before.down) * t };
        } else {
          const edge = before || after;
          widths[i] = { up: (edge?.up ?? 0) * 0.55, down: (edge?.down ?? 0) * 0.55 };
        }
      }
      previous = next;
    }
    return widths;
  }

  function renderLuckSection(container, data, options) {
    if (!container || !data) return;
    luckSwitchHelpCleanup.get(container)?.();
    const model = buildLuckModel(data, options);
    if (!model || !model.decades.length) return;
    const technical = isTechnicalMode();
    const mode = technical ? 'professional' : 'standard';
    const wickLabel = technical ? '包络' : '波动带';
    const fadeLabel = technical ? '起步体感淡入' : '早年淡入';
    const followCopy = { technical, fadeIn: uiState.firstDecadeFadeIn };
    const [deltaLead, deltaPending] = LUCK_DELTA_LABEL[mode].split(' · × ');
    const compactViewport = isCompactViewport();
    const P = PALETTE;
    const branch = typeof root.syncBaziFollowReview === 'function'
      ? root.syncBaziFollowReview(container, data, model, 'resolve') : 'dual';
    const gated = branch === null;
    const blindReviewOpen = root.document?.getElementById?.('baziFollowDialog')?.open === true;
    const previousDetail = container.querySelector('#bzvAmplitudeDetail');
    const openDetailYear = previousDetail?.open ? previousDetail.getAttribute('data-detail-year') : null;

    container.innerHTML = `
      <div class="bzv-panel bzv-luck-panel">
        <div class="bzv-block-title">
          <div class="bzv-block-title-main">
            <strong>大运流年运势走势</strong>
            ${gated ? '' : `<span>${LUCK_SUBTITLE[mode]}</span>`}
            ${gated || blindReviewOpen ? '' : `<p class="bzv-luck-reassure">${LUCK_REASSURANCE[mode]}</p>`}
          </div>
        </div>
        <div class="bzv-toolbar bzv-luck-toolbar">
          <div class="bzv-luck-toolbar-row">
            ${gated ? '' : `<div class="bzv-luck-scopes">
              <div class="bzv-scope-actions">
                <div class="bzv-btn-group bzv-seg-group" role="group" aria-label="走势图视野">
                  <button type="button" class="bzv-btn" id="bzvScopeNear">近30年</button>
                  <button type="button" class="bzv-btn" id="bzvScopeDecade">10年大运</button>
                  <button type="button" class="bzv-btn" id="bzvScopeOverview">百年总览</button>
                </div>
                <div class="bzv-btn-group bzv-step-group" role="group" aria-label="近30年翻窗" ${uiState.luckScope !== 'near' ? 'hidden' : ''}>
                  <button type="button" class="bzv-btn" id="bzvWindowEarlier">‹ 早10年</button>
                  <button type="button" class="bzv-btn" id="bzvWindowLater">晚10年 ›</button>
                </div>
              </div>
            </div>`}
            <div class="bzv-btn-group bzv-luck-controls">
              <div class="bzv-switch-help">
                <button type="button" class="bzv-btn" id="bzvWickBtn"></button>
                <button type="button" id="bzvWickHelpBtn" class="bzv-help-dot" aria-label="${technical ? '包络开关说明' : '波动带说明'}" aria-controls="bzvWickPopover" aria-expanded="false">?</button>
                <div id="bzvWickPopover" class="bzv-help-popover" role="tooltip" hidden>${technical ? '黑线上下这层靛青蓝波动带，用来表示这一年背后正反两股力量的拉扯幅度。有些年份净变化接近零、黑线看起来走平，但背后动静其实很大，阴影带就会变宽；关闭后只保留干净的主线。' : '黑线上下的靛青蓝波动带表示这一年正反力量的拉扯。有些年份黑线走平，波动带却很宽，背后的起伏仍然较多。关掉后只看主线。'}</div>
              </div>
              <div class="bzv-switch-help">
                <button type="button" class="bzv-btn" id="bzvFadeInBtn"></button>
                <button type="button" id="bzvFadeInHelpBtn" class="bzv-help-dot" aria-label="${fadeLabel}说明" aria-controls="bzvFadeInPopover" aria-expanded="false">?</button>
                <div id="bzvFadeInPopover" class="bzv-help-popover" role="tooltip" hidden>${technical ? '「天时客观强弱」和「人在不同年纪的个人体感」是两层事。孩子几岁时走差运，自己确实不会亏钱破产，个人体感较弱；但家庭变故、父母承压、搬家、生病依然可能发生——能量不是不存在，而是小时候多半由家庭环境替你扛着。因此底层客观账本保持原样（不会把“小时候真的家里出大事”的命盘抹平），只在看图展示层把第一步大运按年份从 10% 逐年淡入到 100%，线条也由浅淡虚线渐变到正常实线；随时关闭「起步体感淡入」开关，即可一键还原 100% 原始客观走势。' : '小时候的变化多半先反映在家庭环境，个人直接感受可能较轻。开启后，第一步大运由浅渐深，只影响看图观感。关闭后恢复未淡入的走势。'}</div>
              </div>
            </div>
          </div>
          ${gated ? '' : `<div class="bzv-luck-scope-meta">
            <div class="bzv-luck-scope-description">
              <strong class="bzv-serif" id="bzvLuckScopeLabel"></strong>
              <span id="bzvLuckScopeHint"></span>
            </div>
            <div class="bzv-luck-scope-note">
              <span id="bzvLuckScopeNotice" role="status"></span>
              <button type="button" class="bzv-btn" id="bzvWindowSelected" hidden>回到选中年</button>
            </div>
          </div>`}
        </div>
        ${!gated && branch !== 'dual' ? '<div class="bzv-follow-summary" id="bzvFollowSummary"></div>' : ''}
        <div class="bzv-luck-body">
          ${gated ? '<div id="baziFollowGate" class="bzv-follow-gate"></div>' : `
          <div class="bzv-luck-stage">
            <div class="bzv-luck-scroll" id="bzvLuckScroll">
              <div class="bzv-luck-track" id="bzvLuckTrack">
                <svg id="bzvLuckMainSvg" viewBox="0 0 920 342" class="bzv-svg bzv-luck-main-svg" role="img" aria-label="大运流年运势走势图"></svg>
                <div class="bzv-luck-delta-wrap">
                  <div class="bzv-delta-sticky-label">${deltaLead} <span>· × ${deltaPending}</span></div>
                  <svg id="bzvLuckDeltaSvg" viewBox="0 0 920 ${compactViewport ? 62 : 76}" class="bzv-svg" role="img" aria-label="${technical ? '年度柱，与' + (branch === 'dual' ? '综合' : '单路') + '主线共用年份坐标' : '当年顺逆，与主线共用年份坐标'}"></svg>
                </div>
              </div>
            </div>
            <div id="bzvLuckTooltip" class="bzv-tooltip bzv-hidden"></div>
            <div class="bzv-mobile-hint is-active" id="bzvLuckMobileHint">← 左右滑动看走势 · 点年份看详情 →</div>
          </div>
          <div class="bzv-luck-footer">
            <span id="bzvLuckLegend"></span>
            <div class="bzv-stepper">
              <button type="button" class="bzv-btn" id="bzvPrevYearBtn">← 前一年</button>
              <span class="bzv-stepper-label" id="bzvStepperLabel" role="status" aria-atomic="true"></span>
              <button type="button" class="bzv-btn" id="bzvNextYearBtn">后一年 →</button>
            </div>
            <button type="button" class="bzv-btn bzv-btn-primary" id="bzvInlineCompareBtn" aria-controls="bzvComparePanel"></button>
          </div>
          <div class="bzv-detail-card" id="bzvWealthDetail"></div>
          <details class="bzv-detail-card" id="bzvAmplitudeDetail"></details>
          <div id="bzvComparePanel" class="bzv-compare-panel bzv-hidden"></div>
          `}
        </div>
      </div>
    `;
    if (typeof root.syncBaziFollowReview === 'function') {
      root.syncBaziFollowReview(container, data, model, 'mount', uiState.firstDecadeFadeIn);
    }

    const rerender = () => renderLuckSection(container, data, options);
    const wickBtn = container.querySelector('#bzvWickBtn');
    const fadeBtn = container.querySelector('#bzvFadeInBtn');
    const closeSwitchHelp = bindLuckSwitchHelp(container, [[wickBtn, 'Wick'], [fadeBtn, 'FadeIn']]);
    wickBtn.textContent = `${wickLabel}：${uiState.showWicks ? '开' : '关'}`;
    wickBtn.setAttribute('aria-pressed', String(uiState.showWicks));
    wickBtn.onclick = () => {
      closeSwitchHelp();
      uiState.showWicks = !uiState.showWicks;
      rerender();
      container.querySelector('#bzvWickBtn').focus?.({ preventScroll: true });
    };

    fadeBtn.textContent = `${fadeLabel}：${uiState.firstDecadeFadeIn ? '开' : '关'}`;
    fadeBtn.setAttribute('aria-pressed', String(uiState.firstDecadeFadeIn));
    fadeBtn.onclick = () => {
      closeSwitchHelp();
      uiState.firstDecadeFadeIn = !uiState.firstDecadeFadeIn;
      rerender();
      container.querySelector('#bzvFadeInBtn').focus?.({ preventScroll: true });
    };
    if (gated) return;

    let displayCumulative = 0, priorPending = false;
    const allFlat = model.allYears.map(original => {
      const yr = branch === 'dual' ? original : projectFollowYear(original, branch);
      const fadeWeight = firstDecadeFadeWeight(yr, uiState.firstDecadeFadeIn);
      const displayImpulse = yr.available ? yr.annualImpulse * fadeWeight : 0;
      const displayPrevPlotLevel = displayCumulative;
      displayCumulative += displayImpulse;
      const point = {
        ...yr, displayImpulse, displayFadeWeight: fadeWeight, displayPrevPlotLevel, displayPlotLevel: displayCumulative,
        cumulativeHasPriorPending: priorPending,
        displayLevel: yr.available ? displayCumulative : null,
        displayBandUp: yr.bandUp * fadeWeight, displayBandDown: yr.bandDown * fadeWeight
      };
      priorPending ||= !yr.available;
      return point;
    });
    if (uiState.selectedYear == null || !allFlat.some(y => y.y === uiState.selectedYear)) {
      const defDc = model.decades[uiState.selectedDecadeIndex] || model.decades[0];
      uiState.selectedYear = defDc && defDc.years[0] ? defDc.years[0].y : allFlat[0].y;
    }

    const selected = allFlat.find(yr => yr.y === uiState.selectedYear);
    const selectedIdx = allFlat.indexOf(selected);
    const windowSize = Math.min(30, allFlat.length);
    const finalStart = allFlat.length - windowSize;
    function setWindow(startIdx) {
      const start = clamp(startIdx, 0, finalStart);
      uiState.luckWindow = { startIdx: start, endIdx: start + windowSize - 1 };
    }
    const isDecade = uiState.luckScope === 'decade';
    const isOverview = uiState.luckScope === 'overview';
    if (isDecade && (uiState.luckFollowSelection || !model.decades[uiState.luckZoomDecade])) {
      uiState.luckZoomDecade = selected.decadeIndex;
    }
    if (!isDecade && !isOverview) {
      const window = uiState.luckWindow;
      if (!window || (uiState.luckFollowSelection && (selectedIdx < window.startIdx || selectedIdx > window.endIdx))) {
        setWindow(selectedIdx - 14);
      } else {
        setWindow(window.startIdx);
      }
    }
    uiState.luckFollowSelection = false;
    const flatYears = isDecade ? allFlat.filter(yr => yr.decadeIndex === uiState.luckZoomDecade)
      : isOverview ? allFlat : allFlat.slice(uiState.luckWindow.startIdx, uiState.luckWindow.endIdx + 1);
    const decadeSlices = model.decades.map(dc => ({
      dc, years: flatYears.filter(yr => yr.decadeIndex === dc.index)
    })).filter(slice => slice.years.length);
    if (uiState.compare && [uiState.compare.a, uiState.compare.b].some(y => !flatYears.some(yr => yr.y === y))) {
      uiState.compare = null;
      uiState.luckScopeNotice = '对比年份移出当前视野，已退出对比。';
    }
    const offscreen = !flatYears.includes(selected);
    const trackEl = container.querySelector('#bzvLuckTrack');
    trackEl?.classList.toggle('is-decade-zoom', isDecade);

    function refocus(id, fallbackId) {
      const button = container.querySelector('#' + id);
      (button?.hidden || button?.disabled ? container.querySelector('#' + fallbackId) : button)?.focus?.({ preventScroll: true });
    }
    function clearScopeFeedback() {
      uiState.hoverYear = null;
      uiState.luckScopeNotice = '';
    }
    const scopeIds = { near: 'bzvScopeNear', decade: 'bzvScopeDecade', overview: 'bzvScopeOverview' };
    for (const [scope, id] of Object.entries(scopeIds)) {
      const button = container.querySelector('#' + id);
      const active = uiState.luckScope === scope;
      button.setAttribute('aria-pressed', String(active));
      button.classList.toggle('is-active', active);
      button.onclick = () => {
        if (active) return;
        clearScopeFeedback();
        uiState.luckScope = scope;
        uiState.luckZoomDecade = scope === 'decade' ? selected.decadeIndex : null;
        if (scope === 'near') setWindow(selectedIdx - 14);
        else uiState.luckWindow = null;
        rerender();
        refocus(id);
      };
    }
    if (!isDecade && !isOverview) {
      const { startIdx } = uiState.luckWindow;
      for (const [id, offset, fallbackId] of [
        ['bzvWindowEarlier', -10, 'bzvWindowLater'], ['bzvWindowLater', 10, 'bzvWindowEarlier']
      ]) {
        const button = container.querySelector('#' + id);
        button.disabled = startIdx === (offset < 0 ? 0 : finalStart);
        button.onclick = () => {
          clearScopeFeedback();
          setWindow(startIdx + offset);
          rerender();
          refocus(id, fallbackId);
        };
      }
    }
    const notice = container.querySelector('#bzvLuckScopeNotice');
    notice.textContent = [uiState.luckScopeNotice, offscreen ? `选中的 ${selected.y} 年不在当前视野。` : ''].filter(Boolean).join(' ');
    const returnBtn = container.querySelector('#bzvWindowSelected');
    returnBtn.hidden = !offscreen;
    returnBtn.onclick = () => {
      clearScopeFeedback();
      if (isDecade) uiState.luckZoomDecade = selected.decadeIndex;
      else setWindow(selectedIdx - 14);
      rerender();
      refocus(scopeIds[uiState.luckScope]);
    };
    const scopeLabel = container.querySelector('#bzvLuckScopeLabel');
    const scopeHint = container.querySelector('#bzvLuckScopeHint');
    if (isOverview) {
      scopeLabel.textContent = `全盘总览（${model.decades.length}步大运）`;
      scopeHint.textContent = '切到近30年或10年大运查看局部起伏。';
    } else if (isDecade) {
      const zDc = model.decades[uiState.luckZoomDecade];
      const lbl = technical ? zDc.natalProLbl : zDc.natalStdLbl;
      scopeLabel.textContent = `${zDc.gz}大运（${lbl}）`;
      scopeHint.textContent = `${zDc.startYear}–${zDc.endYear} · ${zDc.startAge}–${zDc.endAge}岁。局部纵轴随区间适配。`;
    } else {
      scopeLabel.textContent = `${flatYears.length}年视图`;
      scopeHint.textContent = `${flatYears[0].y}–${flatYears.at(-1).y}。局部纵轴随区间适配。`;
    }

    const compareBtn = container.querySelector('#bzvInlineCompareBtn');
    function exitComparison() {
      uiState.compare = null;
      rerender();
      container.querySelector('#bzvInlineCompareBtn').focus?.({ preventScroll: true });
    }
    compareBtn.disabled = flatYears.length < 2 || (offscreen && !uiState.compare);
    compareBtn.onclick = () => {
      if (uiState.compare) return exitComparison();
      const idx = flatYears.findIndex(yr => yr.y === uiState.selectedYear);
      const other = idx + 1 < flatYears.length ? idx + 1 : idx - 1;
      if (other >= 0) {
        uiState.compare = { a: uiState.selectedYear, b: flatYears[other].y };
        rerender();
        container.querySelector('#bzvInlineCompareBtn').focus?.({ preventScroll: true });
      }
    };

    const decadeHeader = 42;
    const M = { left: 48, right: 34, top: decadeHeader + (uiState.compare ? 47 : 0), bottom: uiState.compare ? 62 : 34 };
    const W = 920, H = M.top + 266 + M.bottom;
    const plotW = W - M.left - M.right;
    const plotH = H - M.top - M.bottom;
    const n = flatYears.length;
    const stepX = n > 1 ? plotW / (n - 1) : plotW;
    const xOf = idx => (n === 1 ? M.left + plotW / 2 : M.left + idx * stepX);

    const allEnvelopeWidths = getLuckEnvelopeWidths(allFlat);
    const startAt = allFlat.indexOf(flatYears[0]);
    const envelopeWidths = allEnvelopeWidths.slice(startAt, startAt + flatYears.length);
    const extVals = flatYears.flatMap((yr, idx) => {
      const { up, down } = envelopeWidths[idx];
      return [yr.displayPrevPlotLevel, yr.displayPlotLevel - down, yr.displayPlotLevel + up];
    });
    function levelScale(values, top, height) {
      const min = Math.min(...values), max = Math.max(...values);
      const span = Math.max(2.4, max - min), pad = Math.max(0.45, span * 0.10);
      const yMin = (min + max - span) / 2 - pad;
      const yMax = (min + max + span) / 2 + pad;
      return value => top + (yMax - value) * height / (yMax - yMin);
    }
    const yOf = levelScale(isOverview ? [0, ...extVals] : extVals, M.top, plotH);

    const mainSvg = container.querySelector('#bzvLuckMainSvg');
    mainSvg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    bindLuckPointerEvents(mainSvg);
    function selectYear(yr) {
      clearScopeFeedback();
      if (isDecade) uiState.luckZoomDecade = yr.decadeIndex;
      else if (!isOverview && !flatYears.includes(yr)) setWindow(allFlat.indexOf(yr) - 14);
      notifySelectYear(yr);
      if (container.querySelector('#bzvLuckMainSvg') === mainSvg) rerender();
    }

    const bandGroup = svgEl('g');
    let cursor = 0;
    decadeSlices.forEach(({ dc, years }, dIdx) => {
      const len = years.length;
      const xStart = cursor === 0 ? M.left : (xOf(cursor - 1) + xOf(cursor)) / 2;
      const xEnd = cursor + len >= n ? M.left + plotW : (xOf(cursor + len - 1) + xOf(cursor + len)) / 2;
      const bw = xEnd - xStart;

      const bandFill = dc.natalDir === 'positive'
        ? (dIdx % 2 === 0 ? 'rgba(37,111,84,0.055)' : 'rgba(37,111,84,0.028)')
        : (dc.natalDir === 'negative'
          ? (dIdx % 2 === 0 ? 'rgba(181,67,55,0.055)' : 'rgba(181,67,55,0.028)')
          : (dIdx % 2 === 0 ? 'rgba(156,114,47,0.05)' : 'rgba(156,114,47,0.025)'));

      bandGroup.appendChild(svgEl('rect', {
        x: xStart.toFixed(1), y: M.top, width: bw.toFixed(1), height: plotH, fill: bandFill
      }));
      if (cursor > 0) {
        bandGroup.appendChild(svgEl('line', {
          x1: xStart.toFixed(1), y1: M.top, x2: xStart.toFixed(1), y2: M.top + plotH,
          stroke: P.line, 'stroke-width': 1, opacity: 0.55
        }));
      }

      const cxBand = (xStart + xEnd) / 2;
      const statusDot = dc.natalDir === 'positive' ? P.pos : (dc.natalDir === 'negative' ? P.neg : P.mix);
      const dcLbl = technical ? dc.natalProLbl : dc.natalStdLbl;
      const hdr = svgEl('g', { style: !isDecade ? 'cursor:pointer' : 'default', 'data-decade-header': dc.index });
      hdr.appendChild(svgEl('title', {}, `${dc.gz}大运（${dcLbl}）\n${years[0].y}–${years.at(-1).y} · ${years[0].a}–${years.at(-1).a}岁${!isDecade ? '\n点击放大该大运' : ''}`));
      hdr.appendChild(svgEl('rect', {
        x: xStart.toFixed(1), y: 2, width: bw.toFixed(1), height: decadeHeader - 4, fill: 'transparent'
      }));

      if (!isDecade) {
        hdr.appendChild(svgEl('circle', {
          cx: (cxBand - 15).toFixed(1), cy: 14, r: 3.1, fill: statusDot
        }));
        hdr.appendChild(svgEl('text', {
          x: (cxBand + 5).toFixed(1), y: 18.5, 'text-anchor': 'middle', 'font-size': 12.5, 'font-weight': 700,
          fill: P.textDark, class: 'bzv-serif'
        }, dc.gz));
        hdr.appendChild(svgEl('text', {
          x: cxBand.toFixed(1), y: 33, 'text-anchor': 'middle', 'font-size': 10,
          fill: P.muted, class: 'bzv-tabular'
        }, `${years[0].a}–${years.at(-1).a}岁`));
      } else {
        hdr.appendChild(svgEl('circle', {
          cx: (cxBand - 54).toFixed(1), cy: 14.5, r: 3.5, fill: statusDot
        }));
        hdr.appendChild(svgEl('text', {
          x: (cxBand + 6).toFixed(1), y: 19, 'text-anchor': 'middle', 'font-size': 13.5, 'font-weight': 700,
          fill: P.textDark, class: 'bzv-serif'
        }, `${dc.gz}大运（${dcLbl}）`));
        hdr.appendChild(svgEl('text', {
          x: cxBand.toFixed(1), y: 34, 'text-anchor': 'middle', 'font-size': 11,
          fill: P.muted, class: 'bzv-tabular'
        }, `${dc.startYear}–${dc.endYear} · ${dc.startAge}–${dc.endAge}岁`));
      }

      if (!isDecade) {
        hdr.addEventListener('click', () => {
          clearScopeFeedback();
          uiState.luckScope = 'decade';
          uiState.luckZoomDecade = dc.index;
          uiState.luckWindow = null;
          if (selected.decadeIndex !== dc.index) selectYear(allFlat.find(year => year.decadeIndex === dc.index));
          else rerender();
        });
      }
      bandGroup.appendChild(hdr);
      cursor += len;
    });
    mainSvg.appendChild(bandGroup);
    const pts = flatYears.map((yr, idx) => ({ x: xOf(idx), y: yOf(yr.displayPlotLevel), yr }));
    function referenceLine(svg, y, label) {
      const line = svgEl('line', {
        x1: M.left, y1: y, x2: M.left + plotW, y2: y, stroke: P.line, opacity: 0.75
      });
      line.appendChild(svgEl('title', {}, label));
      svg.appendChild(line);
    }
    if (isOverview || (Math.min(...extVals) <= 0 && Math.max(...extVals) >= 0)) {
      referenceLine(mainSvg, yOf(0), '累计起点');
    }
    if (uiState.showWicks) {
      const color = '#3b6ea5';
      const upper = pts.map(({ x, yr }, idx) => ({ x, y: yOf(yr.displayPlotLevel + envelopeWidths[idx].up) }));
      const lower = pts.map(({ x, yr }, idx) => ({ x, y: yOf(yr.displayPlotLevel - envelopeWidths[idx].down) }));
      const upperPath = monotonePath(upper);
      const lowerPath = monotonePath(lower);
      mainSvg.appendChild(svgEl('path', {
        d: `${upperPath} ${monotonePath(lower.slice().reverse()).replace(/^M/, 'L')} Z`,
        fill: color, 'fill-opacity': 0.24, 'pointer-events': 'none', 'data-amplitude-band': 'true',
        ...(n === 1 && upper[0].y !== lower[0].y ? { stroke: color, 'stroke-opacity': 0.56, 'stroke-width': 3 } : {})
      }));
      if (n > 1 && upperPath !== lowerPath) {
        for (const [side, d] of [['upper', upperPath], ['lower', lowerPath]]) {
          mainSvg.appendChild(svgEl('path', {
            d, fill: 'none', stroke: color, 'stroke-width': 1.15, 'stroke-opacity': 0.56,
            'pointer-events': 'none', 'data-band-boundary': side
          }));
        }
      }
    }
    function drawYearLine() {
      const fadeDashes = ['3 5', '5 4', '7 3', '10 2', 'none'];
      pts.forEach((p, idx) => {
        const prev = pts[idx - 1];
        const pending = !p.yr.available;
        const fade = !pending && uiState.firstDecadeFadeIn && p.yr.decadeIndex === 0;
        const yearInDecade = p.yr.yearIndexInDecade;
        mainSvg.appendChild(svgEl('line', {
          x1: prev ? prev.x : Math.max(0, p.x - Math.min(20, stepX / 2)),
          y1: prev ? prev.y : yOf(p.yr.displayPrevPlotLevel),
          x2: p.x, y2: p.y, stroke: P.textDark, 'stroke-width': 2,
          'stroke-opacity': pending ? 0.45 : fade ? (0.30 + 0.70 * yearInDecade / 9).toFixed(2) : 1,
          'stroke-dasharray': pending ? '3 2.5' : fade ? fadeDashes[Math.floor(yearInDecade / 2)] : 'none',
          'data-year-segment': p.yr.y
        }));
      });
      pts.forEach(({x, y, yr}) => {
        if (yr.available) {
          if (!yr.originalPending) return;
          const marker = svgEl('circle', { cx: x, cy: y, r: clamp(stepX * 0.3, 3.5, 5),
            fill: 'none', stroke: P.gold, 'stroke-width': 1.5, 'data-orig-pending-year': yr.y });
          marker.appendChild(svgEl('title', {}, technical ? [`${yr.y} 原综合待判`, ...yr.originalReasons].join('；') : `${yr.y} ${followPendingPlain(yr)}`));
          mainSvg.appendChild(marker);
          return;
        }
        const marker = svgEl('circle', { cx: x, cy: y, r: clamp(stepX * 0.22, 1.8, 3.0),
          fill: P.paper, stroke: P.textDark, 'stroke-opacity': 0.58, 'stroke-width': 1.3, 'data-pending-year': yr.y });
        const reasons = technical ? yr.lines.resPro : yr.lines.resStd;
        const title = technical ? [`${yr.y} 待判，沿用上一绘图高度`, ...reasons,
          ...(yr.originalPending ? ['原综合待判', ...yr.originalReasons] : [])].join('；')
          : [`${yr.y} 暂难定论`, pendingPlain(reasons), followPendingPlain(yr)].filter(Boolean).join('；');
        marker.appendChild(svgEl('title', {}, title));
        mainSvg.appendChild(marker);
      });
    }
    drawYearLine();

    const nowY = model.currentYear;
    const idxNow = flatYears.findIndex(y => y.y === nowY);
    if (idxNow >= 0) {
      const xNow = xOf(idxNow);
      mainSvg.appendChild(svgEl('line', {
        x1: xNow.toFixed(1), y1: M.top, x2: xNow.toFixed(1), y2: M.top + plotH,
        stroke: P.gold, 'stroke-width': 1.1, 'stroke-dasharray': '3 3', opacity: 0.72
      }));
      const hideNowPill = uiState.compare && (Math.abs(uiState.compare.a - nowY) <= 4 || Math.abs(uiState.compare.b - nowY) <= 4);
      if (!hideNowPill) {
        mainSvg.appendChild(svgEl('rect', {
          x: (xNow - 21).toFixed(1), y: M.top + 3, width: 42, height: 16, rx: 8, fill: P.gold
        }));
        mainSvg.appendChild(svgEl('text', {
          x: xNow.toFixed(1), y: M.top + 14.5, 'text-anchor': 'middle',
          'font-size': 10, 'font-weight': 700, fill: '#fff'
        }, `${nowY} 今`));
      }
    }

    const dotsG = svgEl('g');
    pts.forEach((p, idx) => {
      const yr = p.yr;
      if (isDecade) {
        dotsG.appendChild(svgEl('text', {
          x: p.x.toFixed(1), y: M.top + plotH + 15, 'text-anchor': 'middle',
          'font-size': 11, 'font-weight': 600, fill: P.textDark, class: 'bzv-tabular'
        }, String(yr.y)));
        dotsG.appendChild(svgEl('text', {
          x: p.x.toFixed(1), y: M.top + plotH + 29, 'text-anchor': 'middle',
          'font-size': 11, fill: P.muted
        }, yr.gz));
      } else {
        if (idx % (isOverview ? 10 : 5) === 0 || idx === n - 1) {
          dotsG.appendChild(svgEl('text', {
            x: p.x.toFixed(1), y: M.top + plotH + 18, 'text-anchor': 'middle',
            'font-size': 11, fill: P.muted, class: 'bzv-tabular'
          }, String(yr.y)));
        }
      }
    });
    mainSvg.appendChild(dotsG);

    const activeIdx = flatYears.findIndex(y => y.y === (uiState.hoverYear ?? uiState.selectedYear));
    const actPt = pts[activeIdx] || pts[0];
    const crossLine = svgEl('line', {
      x1: actPt.x.toFixed(1), y1: M.top, x2: actPt.x.toFixed(1), y2: M.top + plotH,
      stroke: P.textDark, 'stroke-width': 1, 'stroke-dasharray': '4 3',
      opacity: uiState.compare || activeIdx < 0 ? 0 : 0.52
    });
    const focusRing = svgEl('circle', {
      cx: actPt.x.toFixed(1), cy: actPt.y.toFixed(1), r: 6.5,
      fill: 'none', stroke: P.gold, 'stroke-width': 2.2,
      opacity: uiState.compare || activeIdx < 0 ? 0 : 1, 'data-focus-ring': 'true'
    });
    mainSvg.appendChild(crossLine);
    mainSvg.appendChild(focusRing);

    const deltaSvg = container.querySelector('#bzvLuckDeltaSvg');
    const dH = compactViewport ? 62 : 76;
    const dZero = compactViewport ? 34 : 46;
    const dTop = compactViewport ? 6 : 18;
    if (typeof deltaSvg.setAttribute === 'function') {
      deltaSvg.setAttribute('viewBox', `0 0 920 ${dH}`);
    }
    const maxStep = Math.max(1.2, ...flatYears.map(yr => Math.abs(yr.displayImpulse)));
    if (!compactViewport) {
      deltaSvg.appendChild(svgEl('text', {
        x: M.left, y: 13, 'font-size': 11, 'font-weight': 600, fill: P.muted
      }, LUCK_DELTA_LABEL[mode]));
    }
    const deltaCompareG = svgEl('g');
    deltaSvg.appendChild(deltaCompareG);
    deltaSvg.appendChild(svgEl('line', {
      x1: M.left, y1: dZero, x2: M.left + plotW, y2: dZero, stroke: P.line, 'stroke-width': 1
    }));
    const barW = clamp(stepX * 0.56, 3, 18);
    flatYears.forEach((yr, idx) => {
      const cxB = xOf(idx);
      const isAct = yr.y === (uiState.hoverYear || uiState.selectedYear);
      const val = yr.displayImpulse;
      const mag = yr.available ? (Math.abs(val) / maxStep) * 22 : null;
      if (!yr.available) {
        const marker = svgEl('text', { x: cxB, y: dZero + 3, 'text-anchor': 'middle', fill: P.muted, 'font-size': 10, 'data-pending-year': yr.y }, '×');
        marker.appendChild(svgEl('title', {}, `${yr.y} ${technical ? '待判' : '暂难定论'}`));
        deltaSvg.appendChild(marker);
      } else if (val > 0) {
        deltaSvg.appendChild(svgEl('rect', {
          x: cxB - barW / 2, y: dZero - mag, width: barW, height: mag, rx: 1.5,
          fill: P.pos, opacity: isAct ? 1 : 0.75, 'data-year-bar': yr.y, 'data-annual-impulse': val
        }));
      } else if (val < 0) {
        deltaSvg.appendChild(svgEl('rect', {
          x: cxB - barW / 2, y: dZero, width: barW, height: mag, rx: 1.5,
          fill: P.neg, opacity: isAct ? 1 : 0.75, 'data-year-bar': yr.y, 'data-annual-impulse': val
        }));
      } else {
        deltaSvg.appendChild(svgEl('circle', {
          cx: cxB, cy: dZero, r: 2.3, fill: P.mix, opacity: 0.85, 'data-year-bar': yr.y, 'data-annual-impulse': val
        }));
      }
    });
    const deltaCross = svgEl('line', {
      x1: actPt.x.toFixed(1), y1: dTop, x2: actPt.x.toFixed(1), y2: dH - 4,
      stroke: P.textDark, 'stroke-width': 1, 'stroke-dasharray': '3 3',
      opacity: uiState.compare || activeIdx < 0 ? 0 : 0.5
    });
    deltaSvg.appendChild(deltaCross);

    const compareLayerG = svgEl('g');
    mainSvg.appendChild(compareLayerG);

    const tooltip = container.querySelector('#bzvLuckTooltip');
    tooltip.classList.toggle('bzv-tooltip-plain', !technical);
    const wealthCard = container.querySelector('#bzvWealthDetail');
    function fmtRange(range) {
      if (!range || range.min == null || range.max == null) return '待判';
      return range.min === range.max ? formatSigned(range.min) : `${formatSigned(range.min)}~${formatSigned(range.max)}`;
    }
    function settledRangeDetails(yr) {
      const m = yr.wealthMerge;
      if (!yr.available || !m || m.reversalRisk) return [];
      return [['基础综合推动', m.baseRange], ['合算推动', m.combinedRange]].flatMap(([label, range]) =>
        range && !range.pending && Number.isFinite(range.min) && Number.isFinite(range.max) && range.min !== range.max
          ? [`${label}区间 ${fmtRange(range)}（按最小确定幅度 ${formatSigned(range.guaranteed)} 入账）`] : []);
    }
    function plainWealthReasons(yr) {
      if (!yr.wealthAvailable) return [pendingPlain(yr.wealthUncertainty.length ? yr.wealthUncertainty : '财路待判')];
      return [...new Set(yr.wealthReasons.map(item => plainEvidenceText(item.plainText || item.text, '')).filter(Boolean))].slice(0, 2);
    }

    function wealthDetailPlain(yr) {
      const label = yr.branch ? rangeWealthLabelPlain(yr.route.W) : wealthLabelPlain(yr.wealthDir);
      let lines;
      if (yr.branch) {
        lines = followYearSummary(yr, followCopy).slice(1);
      } else {
        const m = yr.wealthMerge;
        let note;
        if (m?.weight === 0) note = '当前按整体大局展示，财路未单独计入主线。';
        else if (m?.reversalRisk) note = '加上财路变化后，不同走法可能偏顺也可能偏紧，整体先按虚线过渡。';
        else if (m?.wealthPending || !yr.wealthAvailable) note = yr.available
          ? '今年财路走向还不明确，主线暂按整体判断绘制。'
          : '今年财路和整体走向都还不明确。';
        else if (!yr.available) note = '今年' + label + '，整体仍暂难定论，财路暂未并入主线。';
        else if (m?.wealthApplied) {
          note = '今年财路' + (m.appliedDelta > 0 ? '偏顺' : '偏紧') + '的这部分变化已计入整体走势。';
          if (m.wealthBounded || [m.baseRange, m.combinedRange].some(range => range && range.min !== range.max)) {
            note += '不同走法幅度有差别，图上取较稳妥的一档。';
          }
        } else if (!m) note = '这里单独说明财路，整体走势请看主线。';
        else if (yr.wealthImpulse === 0 && yr.wealthDir === 'neutral') note = '今年财路大致持平，整体走势没有因此明显抬升或回落。';
        else note = '今年的财路变化未单独计入主线。';
        lines = [note, ...plainWealthReasons(yr)];
      }
      return `<strong>${yr.y} ${esc(yr.gz)} · 财运：${esc(label)}</strong>` +
        lines.map(line => `<div class="bzv-tooltip-line">${esc(line)}</div>`).join('');
    }

    function wealthDetail(yr) {
      if (!technical) return wealthDetailPlain(yr);
      if (yr.branch) {
        return followYearSummary(yr, followCopy).map(line => `<div class="bzv-tooltip-line">${esc(line)}</div>`).join('');
      }
      const m = yr.wealthMerge;
      const details = yr.wealthReasons.slice(0, 2).map(item => technical ? item.text : item.plainText || item.text);
      if (!yr.wealthAvailable) details.push(...yr.wealthUncertainty);
      if (!details.length && yr.wealthNote) details.push(yr.wealthNote);
      let meta = '';
      if (m) {
        const pct = Math.round((m.weight || 0) * 100);
        if (m.reversalRisk) {
          const wMin = m.wealthRange && m.wealthRange.min != null ? m.weight * m.wealthRange.min : 0;
          const wMax = m.wealthRange && m.wealthRange.max != null ? m.weight * m.wealthRange.max : 0;
          meta = `基础综合推动 ${fmtRange(m.baseRange)} · 财运加权（${pct}%）${wMin === wMax ? formatSigned(wMin) : `${formatSigned(wMin)}~${formatSigned(wMax)}`} · 反转风险：可行情景出现涨跌反转，该年综合主线按待判画虚线占位`;
        } else if (m.wealthPending) {
          meta = `当年财运待判，未纳入财运加权${yr.available ? '（基础综合推动照常显示）' : ''}`;
        } else if (!yr.available && yr.wealthAvailable && yr.wealthImpulse !== 0) {
          meta = `当年财运净力度 ${formatSigned(yr.wealthImpulse)}（当年综合待判，未并入主线）`;
        } else if (m.wealthApplied) {
          const baseVal = m.appliedBase ?? (m.baseRange && m.baseRange.guaranteed);
          meta = `当年财运净力度 ${formatSigned(yr.wealthImpulse)} · 基础推动 ${formatSigned(baseVal)} · 财运加权（${pct}%）${formatSigned(m.appliedDelta)}` +
            (m.wealthBounded && m.wealthRange ? ` · 已锁定区间 ${fmtRange(m.wealthRange)}（按合算保证值对应的情景加权）` : '');
        } else if (m.weight === 0) {
          meta = `当年财运净力度 ${formatSigned(yr.wealthImpulse)} · 财运权重已调回 0%，还原基础综合推动`;
        } else if (yr.wealthAvailable && yr.wealthImpulse === 0) {
          meta = `当年财运净力度 ${formatSigned(yr.wealthImpulse)} · 财路助阻相抵或持平`;
        } else if (yr.wealthAvailable) {
          meta = `当年财运净力度 ${formatSigned(yr.wealthImpulse)}（当年未并入主线）`;
        } else {
          meta = '当年财运待判，未纳入财运加权';
        }
      } else {
        meta = yr.wealthAvailable ? `当年财运净力度 ${formatSigned(yr.wealthImpulse)}` : '当年财运待判，未纳入财运加权';
      }
      return `<strong>${yr.y} ${esc(yr.gz)} · ${esc(yr.wealthLabel || '财路待判')}</strong>` +
        `<div class="bzv-tooltip-meta">${esc([meta, ...settledRangeDetails(yr)].join(' · '))}</div>` +
        details.map(line => `<div class="bzv-tooltip-line">${esc(line)}</div>`).join('');
    }
    function selectedInterval() {
      if (!uiState.compare) return null;
      const a = allFlat.find(yr => yr.y === uiState.compare.a);
      const b = allFlat.find(yr => yr.y === uiState.compare.b);
      return a && b ? { a, b, ...compareLuckInterval(allFlat, a, b) } : null;
    }
    function tooltipPlain(yr, comparison) {
      const badge = annualBadgePlain(yr);
      const badgeClass = yr.available && yr.displayImpulse !== 0
        ? (yr.displayImpulse > 0 ? 'bzv-dir-pos' : 'bzv-dir-neg') : 'bzv-dir-mix';
      const fade = yr.available && yr.displayFadeWeight !== 1 && yr.annualImpulse !== 0 ? ' · 早年淡入' : '';
      const preferredSide = yr.displayImpulse < 0 ? 'negative' : 'positive';
      const otherSide = preferredSide === 'positive' ? 'negative' : 'positive';
      const primary = yr.available ? plainYearPoints(yr, preferredSide)[0] || plainYearPoints(yr, otherSide)[0]
        : pendingPlain(yr.lines.resStd).split('；')[0];
      const tail = yr.branch ? '当前：' + describeAnnualImpulsePlain(yr) + '｜另一看法：' +
        followRouteImpulsePlain(yr.branch === 'A' ? 'B' : 'A', yr.otherRoute, { ...followCopy, year: yr }) + (yr.originalPending ? ' · 原先暂难定论' : '')
        : '财运：' + wealthLabelPlain(yr.wealthDir);
      return `
        <div class="bzv-tooltip-head"><span>${yr.y} ${esc(yr.gz)}（${yr.a}岁）</span><span class="${badgeClass}">${badge}</span></div>
        <div class="bzv-tooltip-meta">${describeAnnualImpulsePlain(yr)} · ${esc(yr.decade.gz)}大运${fade}</div>
        ${[primary, tail, comparison && comparePlain(comparison.diff, comparison.missing)].filter(Boolean).map(line =>
          `<div class="bzv-tooltip-line">${esc(line)}</div>`).join('')}
      `;
    }

    function syncHoverUI(idx, sourceSvg = mainSvg) {
      if (idx === null || idx === undefined) {
        tooltip.classList.add('bzv-hidden');
        const pt = pts.find(point => point.yr.y === uiState.selectedYear);
        crossLine.setAttribute('opacity', uiState.compare || !pt ? 0 : 0.52);
        focusRing.setAttribute('opacity', uiState.compare || !pt ? 0 : 1);
        deltaCross.setAttribute('opacity', uiState.compare || !pt ? 0 : 0.5);
        if (!pt) return;
        crossLine.setAttribute('x1', pt.x.toFixed(1));
        crossLine.setAttribute('x2', pt.x.toFixed(1));
        focusRing.setAttribute('cx', pt.x.toFixed(1));
        focusRing.setAttribute('cy', pt.y.toFixed(1));
        deltaCross.setAttribute('x1', pt.x.toFixed(1));
        deltaCross.setAttribute('x2', pt.x.toFixed(1));
        return;
      }
      const pt = pts[idx];
      if (!pt) return;
      const yr = pt.yr;
      crossLine.setAttribute('x1', pt.x.toFixed(1));
      crossLine.setAttribute('x2', pt.x.toFixed(1));
      crossLine.setAttribute('opacity', uiState.compare ? 0 : 0.52);
      focusRing.setAttribute('cx', pt.x.toFixed(1));
      focusRing.setAttribute('cy', pt.y.toFixed(1));
      focusRing.setAttribute('opacity', uiState.compare ? 0 : 1);
      deltaCross.setAttribute('opacity', uiState.compare ? 0 : 0.5);
      deltaCross.setAttribute('x1', pt.x.toFixed(1));
      deltaCross.setAttribute('x2', pt.x.toFixed(1));

      const dirLbl = yr.available ? (technical ? yr.proLbl : yr.stdLbl) : '待判';
      const badgeCls = yr.d === 'p' ? 'bzv-dir-pos' : (yr.d === 'n' ? 'bzv-dir-neg' : 'bzv-dir-mix');
      const posL = technical ? yr.lines.posPro : yr.lines.posStd;
      const negL = technical ? yr.lines.negPro : yr.lines.negStd;

      const comparison = selectedInterval();
      const pendingReasons = yr.available ? [] : (technical ? yr.lines.resPro : yr.lines.resStd);
      tooltip.innerHTML = !technical ? tooltipPlain(yr, comparison) : `
        <div class="bzv-tooltip-head">
          <span>${yr.y} ${esc(yr.gz)}（${yr.a}岁）</span>
          <span class="${badgeCls}">当年状态 ${esc(dirLbl)}</span>
        </div>
        <div class="bzv-tooltip-meta"> ${esc(describeAnnualImpulse(yr))} · ${yr.available ? esc(describeTrendLevel(yr)) + ' · ' : ''}${esc(yr.decade.gz)}大运</div>
        ${posL[0] ? `<div class="bzv-tooltip-line bzv-dir-pos">+ ${esc(posL[0])}</div>` : ''}
        ${negL[0] ? `<div class="bzv-tooltip-line bzv-dir-neg">- ${esc(negL[0])}</div>` : ''}
        ${pendingReasons.length ? `<div class="bzv-tooltip-line">${yr.branch ? '单路待判原因' : '整体待判原因'}：${esc(pendingReasons.join('；'))}</div>` : ''}
        ${comparison ? `<div class="bzv-tooltip-line">${esc(comparison.summary)}${comparison.missing ? ' · 完整区间峰谷未知' : ''}</div>` : ''}
        ${wealthDetail(yr)}
      `;
      const box = sourceSvg.getBoundingClientRect();
      const width = box.width || 800;
      const height = box.height || 300;
      const stage = tooltip.parentElement;
      const stageBox = stage?.getBoundingClientRect?.() || box;
      const stageW = stage?.clientWidth || stageBox.width || width;
      const stageH = stage?.clientHeight || stageBox.height || height;
      const visX = box.left - stageBox.left - (stage?.clientLeft || 0) + pt.x * width / W;
      const relY = box.top - stageBox.top - (stage?.clientTop || 0) + pt.y * height / H;
      tooltip.classList.remove('bzv-hidden');
      const tooltipW = tooltip.offsetWidth || 0;
      const tooltipH = tooltip.offsetHeight || 0;
      const left = visX + 14 + tooltipW <= stageW - 8 ? visX + 14 : visX - 14 - tooltipW;
      tooltip.style.left = `${clamp(left, 8, Math.max(8, stageW - tooltipW - 8))}px`;
      tooltip.style.top = `${clamp(relY - 34, 8, Math.max(8, stageH - tooltipH - 8))}px`;
    }

    function renderCompareCard() {
      const panelEl = container.querySelector('#bzvComparePanel');
      if (!uiState.compare) {
        panelEl.classList.add('bzv-hidden');
        panelEl.innerHTML = '';
        return;
      }
      const comparison = selectedInterval();
      if (!comparison) return;
      const { a: yrA, b: yrB, diff, missing, summary, peak, trough } = comparison;
      const spanYears = Math.abs(yrB.y - yrA.y);
      const diffCls = diff === null || diff === 0 ? 'is-mix' : (diff > 0 ? 'is-pos' : 'is-neg');
      const optionsHtml = selectedVal => flatYears.map(y =>
        `<option value="${y.y}" ${y.y === selectedVal ? 'selected' : ''}>${y.y} ${y.gz}（${y.a}岁）</option>`
      ).join('');

      const renderCol = (tag, yr) => {
        const dirLbl = !technical ? annualBadgePlain(yr)
          : (yr.available || yr.proLbl === '待判' ? yr.proLbl : '待判 · ' + yr.proLbl);
        const dcLbl = technical ? yr.decade.natalProLbl : yr.decade.natalStdLbl;
        const dir = technical ? yr.d : (yr.available ? Math.sign(yr.displayImpulse) : 0);
        const badgeCls = dir === 'p' || dir === 1 ? 'bzv-dir-pos' : dir === 'n' || dir === -1 ? 'bzv-dir-neg' : 'bzv-dir-mix';
        const posArr = technical ? yr.lines.posPro : plainYearPoints(yr, 'positive');
        const negArr = technical ? yr.lines.negPro : plainYearPoints(yr, 'negative');
        const pending = yr.available ? '' : technical
          ? (yr.lines.resPro.length ? (yr.branch ? '单路待判原因：' : '整体待判原因：') + yr.lines.resPro.join('；') : '')
          : '暂难定论原因：' + pendingPlain(yr.lines.resStd);
        const original = yr.originalPending ? (technical ? followOriginalPendingText(yr) : followPendingPlain(yr)) : '';
        return `
          <div class="bzv-compare-col">
            <div class="bzv-compare-col-head">
              <div>
                <span class="bzv-compare-tag">${tag}</span>
                <strong class="bzv-serif bzv-tabular" style="margin-left:6px">${yr.y} ${esc(yr.gz)}（${yr.a}岁）</strong>
              </div>
              <span class="${badgeCls}" style="font-weight:700">${technical ? '当年状态 ' + esc(dirLbl) + ' · ' + esc(yr.tl) : esc(dirLbl)}</span>
            </div>
            <div class="bzv-compare-metrics">
              <span><strong>${esc(technical ? describeTrendLevel(yr) : describeTrendLevelPlain(yr))}</strong></span>
              <span><strong>${esc(technical ? describeAnnualImpulse(yr) : '当年：' + describeAnnualImpulsePlain(yr))}</strong></span>
              <span>${technical ? '大运 ' + esc(yr.decade.gz) : esc(yr.decade.gz) + '大运'}（${esc(dcLbl)}）</span>
            </div>
            <div class="bzv-compare-notes">
              ${posArr.map(x => `<p class="bzv-dir-pos">+ ${esc(x)}</p>`).join('')}
              ${negArr.map(x => `<p class="bzv-dir-neg">- ${esc(x)}</p>`).join('')}
              ${[pending, original].filter(Boolean).map(line => `<p>${esc(line)}</p>`).join('')}
            </div>
          </div>
        `;
      };

      panelEl.classList.remove('bzv-hidden');
      panelEl.innerHTML = `
        <div class="bzv-compare-head">
          <div class="bzv-compare-controls">
            <strong>跨年对比</strong>
            <label>起点 A <select id="bzvCmpSelectA">${optionsHtml(yrA.y)}</select></label>
            <span>→</span>
            <label>终点 B <select id="bzvCmpSelectB">${optionsHtml(yrB.y)}</select></label>
            <span class="bzv-compare-diff ${diffCls}">跨度 ${spanYears} 年 · ${esc(technical ? summary : comparePlain(diff, missing))}</span>
          </div>
          <button type="button" class="bzv-btn" id="bzvCompareCloseBtn">关闭对比 ×</button>
          <div class="bzv-compare-extrema">
            ${technical ? (missing ? '完整区间峰谷未知' : `已知区间峰值 <strong>${peak.y} ${esc(peak.gz)} (${formatSigned(peak.displayLevel)})</strong> ·
            谷底 <strong>${trough.y} ${esc(trough.gz)} (${formatSigned(trough.displayLevel)})</strong>`)
            : (missing ? '区间有年份暂难定论，暂不排高低' : `这段走势最高：<strong>${peak.y} ${esc(peak.gz)}</strong> · 最低：<strong>${trough.y} ${esc(trough.gz)}</strong>`)}
          </div>
        </div>
        <div class="bzv-compare-cols">${renderCol('A', yrA)}${renderCol('B', yrB)}</div>
      `;

      const selA = panelEl.querySelector('#bzvCmpSelectA');
      const selB = panelEl.querySelector('#bzvCmpSelectB');
      panelEl.querySelector('#bzvCompareCloseBtn').onclick = exitComparison;
      const syncFromSelect = event => {
        const va = Number(selA.value), vb = Number(selB.value);
        uiState.compare = { a: va, b: vb };
        const focusedId = event?.currentTarget?.id;
        rerender();
        if (focusedId) container.querySelector('#' + focusedId)?.focus?.({ preventScroll: true });
      };
      selA.onchange = syncFromSelect;
      selB.onchange = syncFromSelect;
    }

    function syncCompareUI() {
      compareBtn.textContent = uiState.compare ? '退出对比' : '与他年对比';
      compareBtn.setAttribute('aria-expanded', String(!!uiState.compare));
      compareBtn.classList.toggle('is-comparing', !!uiState.compare);
      compareLayerG.innerHTML = '';
      deltaCompareG.innerHTML = '';
      if (!uiState.compare) {
        renderCompareCard();
        return;
      }
      const idxA = flatYears.findIndex(y => y.y === uiState.compare.a);
      const idxB = flatYears.findIndex(y => y.y === uiState.compare.b);
      if (idxA < 0 || idxB < 0) {
        renderCompareCard();
        return;
      }
      const pA = pts[idxA];
      const pB = pts[idxB];
      const { diff, missing, summary } = selectedInterval();
      const cmpColor = diff === null || diff === 0 ? P.gold : (diff > 0 ? P.pos : P.neg);
      const xLeft = Math.min(pA.x, pB.x);
      const spanW = Math.max(2, Math.abs(pB.x - pA.x));

      compareLayerG.appendChild(svgEl('rect', {
        x: xLeft.toFixed(1), y: M.top, width: spanW.toFixed(1), height: plotH,
        fill: P.gold, opacity: 0.11, 'pointer-events': 'none'
      }));
      deltaCompareG.appendChild(svgEl('rect', {
        x: xLeft.toFixed(1), y: dTop, width: spanW.toFixed(1), height: Math.max(8, dH - dTop - 4),
        fill: P.gold, opacity: 0.14
      }));
      if (diff !== null) compareLayerG.appendChild(svgEl('line', {
        'data-compare-link': 'true',
        x1: pA.x.toFixed(1), y1: pA.y.toFixed(1),
        x2: pB.x.toFixed(1), y2: pB.y.toFixed(1),
        stroke: cmpColor, 'stroke-width': 2, 'stroke-dasharray': '5 4', 'pointer-events': 'none'
      }));

      [
        { pt: pA, tag: 'A', which: 'a' },
        { pt: pB, tag: 'B', which: 'b' }
      ].forEach(({ pt, tag, which }) => {
        compareLayerG.appendChild(svgEl('line', {
          x1: pt.x.toFixed(1), y1: M.top, x2: pt.x.toFixed(1), y2: M.top + plotH,
          stroke: P.textDark, 'stroke-width': 1.4, opacity: 0.65, 'pointer-events': 'none'
        }));
        deltaCompareG.appendChild(svgEl('line', {
          x1: pt.x.toFixed(1), y1: dTop, x2: pt.x.toFixed(1), y2: dH - 4,
          stroke: P.textDark, 'stroke-width': 1.3, opacity: 0.6
        }));
        if (pt.yr.available) compareLayerG.appendChild(svgEl('circle', {
          'data-focus-ring': 'true', cx: pt.x.toFixed(1), cy: pt.y.toFixed(1), r: 6.5,
          fill: P.paper, stroke: cmpColor, 'stroke-width': 2.5, 'pointer-events': 'none'
        }));

        const close = Math.abs(pB.x - pA.x) < 88;
        const hy = decadeHeader + (which === 'b' && close ? 26 : 4);
        const label = `◂ ${tag} ${pt.yr.y}${pt.yr.available ? '' : technical ? ' 待判' : ' 待定'} ▸`;
        const hw = pt.yr.available ? 78 : 99;
        const hx = clamp(pt.x - hw / 2, M.left, M.left + plotW - hw);
        const hg = svgEl('g', {
          'data-handle': which,
          style: 'cursor:ew-resize; touch-action:none'
        });
        hg.appendChild(svgEl('rect', {
          x: hx.toFixed(1), y: hy, width: hw, height: 21, rx: 10.5,
          fill: P.textDark, stroke: P.paper, 'stroke-width': 1.4
        }));
        hg.appendChild(svgEl('text', {
          x: (hx + hw / 2).toFixed(1), y: hy + 14.2,
          'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700,
          fill: P.paper, class: 'bzv-tabular'
        }, label));
        compareLayerG.appendChild(hg);
      });

      if (M.top === decadeHeader) {
        renderCompareCard();
        return;
      }

      const mx = (pA.x + pB.x) / 2;
      const callout = `${pA.yr.y}→${pB.yr.y}  ${technical ? summary : missing ? '含 ' + missing + ' 个待定年' : comparePlain(diff, 0)}`;
      const cw = callout.length * 10 + 18;
      const cxBox = clamp(mx, M.left + cw / 2 + 4, M.left + plotW - cw / 2 - 4);
      const cyBox = H - 15;
      compareLayerG.appendChild(svgEl('rect', {
        x: (cxBox - cw / 2).toFixed(1), y: (cyBox - 12).toFixed(1),
        width: cw, height: 24, rx: 12,
        fill: P.paper, stroke: cmpColor, 'stroke-width': 1.6, 'pointer-events': 'none'
      }));
      compareLayerG.appendChild(svgEl('text', {
        x: cxBox.toFixed(1), y: (cyBox + 4).toFixed(1),
        'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700,
        fill: cmpColor, class: 'bzv-tabular', 'pointer-events': 'none'
      }, callout));

      renderCompareCard();
    }

    mainSvg._bzvCtx = { M, W, H, plotW, plotH, n, stepX, flatYears, pts, syncHoverUI, syncCompareUI, rerender, selectYear };

    container.querySelector('#bzvLuckLegend').textContent = (technical
      ? (branch !== 'dual'
        ? '主线累计单路推动，副柱显示当年净力度。空心点为单路待判，金色外圈为原综合待判。'
        : '主线累计综合推动，副柱显示当年净力度，空心点为待判。点选年份看财运明细，横向拖动可比较两年。')
      : (branch !== 'dual'
        ? '黑线按当前所选看法绘制，色柱看当年顺逆。空心点表示本看法暂难定论，金色外圈表示两种看法合起来时，原先暂难定论。'
        : '黑线看整体走势，色柱看当年顺逆，空心点表示暂难定论。点年份看详情；可拖动或使用跨年对比选择两年。')) +
      (uiState.showWicks ? (technical ? ' 靛青蓝带表示双向作用幅度，待判处的宽度仅作示意。' : ' 靛青蓝带表示正反力量的拉扯，暂难定论处的宽度仅作示意。') : technical ? ' 包络已关闭。' : ' 波动带已关闭。');

    const selYearObj = selected;
    if (wealthCard) wealthCard.innerHTML = wealthDetail(selYearObj);
    const followSummary = container.querySelector('#bzvFollowSummary');
    if (followSummary && selYearObj.branch) {
      followSummary.textContent = `${selYearObj.y} 年 · ${followYearSummary(selYearObj, followCopy).join('｜')}`;
    }
    const amplitudeDetail = container.querySelector('#bzvAmplitudeDetail');
    amplitudeDetail.setAttribute('data-detail-year', selYearObj.y);
    if (openDetailYear === String(selYearObj.y)) amplitudeDetail.open = true;
    function amplitudeDetailPlain() {
      const title = !selYearObj.available ? '为什么暂难定论（展开看原因）' : selYearObj.branch
        ? FOLLOW_PLAIN_LABEL[branch] + '看点（展开看要点）' : '这一年顺在哪、难在哪 · ' + describeAnnualImpulsePlain(selYearObj) + '（展开看要点）';
      const notes = [selYearObj.available ? describeTrendLevelPlain(selYearObj) : pendingPlain(selYearObj.lines.resStd),
        uiState.showWicks ? '靛青蓝波动带显示这一年正反力量的拉扯，暂难定论处仅作示意。' : '波动带已关闭。'];
      if (selYearObj.branch) notes.push(...followYearSummary(selYearObj, followCopy));
      const points = ['positive', 'negative'].flatMap(side => plainYearPoints(selYearObj, side)
        .map(line => (side === 'positive' ? '有利：' : '注意点：') + line));
      return `
        <summary>${selYearObj.y} ${esc(title)}</summary>
        ${notes.map(line => `<p class="bzv-sub-note">${esc(line)}</p>`).join('')}
        ${points.length ? `<ul>${points.map(line => `<li>${esc(line)}</li>`).join('')}</ul>` : ''}
      `;
    }
    const amp = selYearObj.amplitude;
    const wm = selYearObj.wealthMerge;
    const wmBase = wm ? (wm.appliedBase ?? (wm.baseRange && wm.baseRange.guaranteed)) : null;
    const wmSummary = wm ? (wm.reversalRisk ? '含反转风险（按待判处理）' : wm.wealthPending ? '当年财运待判，未纳入财运加权' : wm.wealthApplied ? `基础推动 ${formatSigned(wmBase)}，财运加权 ${formatSigned(wm.appliedDelta)}` : `基础推动 ${formatSigned(wmBase)}`) : '';
    const detailNotes = [describeTrendLevel(selYearObj), selYearObj.available ? describeAnnualImpulse(selYearObj) : '',
      wmSummary, ...settledRangeDetails(selYearObj), uiState.showWicks ? '靛青蓝波动带为当年双向作用幅度，待判处仅作示意' : '包络已关闭'].filter(Boolean);
    const netShown = amp ? (Number.isFinite(amp.net) ? amp.net : amp.positive - amp.negative) : 0;
    amplitudeDetail.innerHTML = !technical ? amplitudeDetailPlain() : selYearObj.branch ? `
      <summary>${selYearObj.y} 双边力度来源 · ${esc(FOLLOW_LABEL[branch])}</summary>
      <p class="bzv-sub-note">${uiState.showWicks ? '靛青蓝波动带为当年双向作用幅度，待判处仅作示意。' : '包络已关闭。'}</p>
      ${wealthDetail(selYearObj)}
      ${selYearObj.branchScenarios.map((scenario, i) => `
        <details><summary>情景 ${i + 1} · 基础 B ${scenario.missingB ? '待判' : formatSigned(scenario.B)} · 财运 W ${scenario.missingW ? '待判' : formatSigned(scenario.W)}</summary>
          <ul>${scenario.ledger.map(row => `<li>${esc(row.text || row.taskId || '')} · ${esc(row.side === 'positive' ? '助力' : row.side === 'negative' ? '阻力' : '说明')} ${row.contribution}</li>`).join('')}</ul>
        </details>`).join('')}
    ` : `
      <summary>${selYearObj.y} 双边力度来源 · ${amp && amp.available ? `助力 ${amp.positive.toFixed(2)} / 阻力 ${amp.negative.toFixed(2)} · 净值 ${formatSigned(netShown)}` : '待判'}</summary>
      <div class="bzv-sub-note">${esc(detailNotes.join('。'))}。${selYearObj.available ? '' : `缺口：${esc((technical ? selYearObj.lines.resPro : selYearObj.lines.resStd).join('；') || '年度条件待判')}。`}</div>
      ${amp ? `<div>强触发：正 ${amp.strongTrigger.positive ? '是' : '否'} / 负 ${amp.strongTrigger.negative ? '是' : '否'}</div>
      <ul>${amp.breakdown.map(row => `<li>${row.side === 'positive' ? '有利' : row.side === 'negative' ? '不利' : '提示/待判'} ${row.contribution > 0 ? row.contribution.toFixed(2) : '0'} · ${esc(row.text || (row.sourcePath === 'tone' ? '干支喜忌底色' : row.taskId || '条件尚待确认'))}${row.exclusion ? `（${esc({ 'legacy-reference': '旧判参考不计入', 'neutral': '中性提示不计入', 'undetermined': '未定作用', 'pending-condition': '潜在/待判不计入', 'explanatory-summary': '解释包装不重复计入', 'duplicate-cause': '同因已计入', 'duplicate-wealth-route': '与财路同因已计入', 'duplicate-seal-continuity': '与承接同因已计入', 'uncertain-replacement-strength': '替代药路强弱未分清', 'no-verified-temporal-action': '无独立岁运实证', 'missing-weight-source': '力度来源不足', 'side-soft-cap': '单侧平滑压缩' }[row.exclusion] || row.exclusion)}）` : ''}${technical ? ` · ${esc(row.ruleId || '')} ${esc(row.level || '')}` : ''}</li>`).join('')}</ul>` : ''}
    `;
    const globalIdx = allFlat.findIndex(y => y.y === selYearObj.y);

    const yrHead = `${selYearObj.y} ${selYearObj.gz} · ${selYearObj.a}岁`;
    const yrChg = !technical ? describeAnnualImpulsePlain(selYearObj) : selYearObj.available ? describeTrendLevel(selYearObj) : '当年待判';
    container.querySelector('#bzvStepperLabel').innerHTML =
      `<span class="bzv-stepper-yr">${esc(yrHead)}</span><span class="bzv-stepper-sep"> · </span><span class="bzv-stepper-chg">${esc(yrChg)}</span>`;
    const prevBtn = container.querySelector('#bzvPrevYearBtn');
    const nextBtn = container.querySelector('#bzvNextYearBtn');
    prevBtn.disabled = globalIdx <= 0;
    nextBtn.disabled = globalIdx >= allFlat.length - 1;
    const stepYear = (offset, id, alternateId) => {
      const target = allFlat[globalIdx + offset];
      if (!target) return;
      selectYear(target);
      const button = container.querySelector('#' + id);
      (button?.disabled ? container.querySelector('#' + alternateId) : button)?.focus?.({ preventScroll: true });
    };
    prevBtn.onclick = () => stepYear(-1, 'bzvPrevYearBtn', 'bzvNextYearBtn');
    nextBtn.onclick = () => stepYear(1, 'bzvNextYearBtn', 'bzvPrevYearBtn');

    syncCompareUI();

    const luckScrollEl = container.querySelector('#bzvLuckScroll');
    if (isCompactViewport() && luckScrollEl && activeIdx >= 0) {
      const centerLuckScroll = () => {
        if (luckScrollEl.scrollWidth > luckScrollEl.clientWidth) {
          const targetX = (actPt.x / W) * luckScrollEl.scrollWidth - luckScrollEl.clientWidth * 0.48;
          luckScrollEl.scrollLeft = clamp(Math.round(targetX), 0, luckScrollEl.scrollWidth - luckScrollEl.clientWidth);
        }
      };
      centerLuckScroll();
      if (typeof root.requestAnimationFrame === 'function') {
        root.requestAnimationFrame(centerLuckScroll);
      }
    }
  }

  function isLuckViewActive() {
    const doc = root.document;
    if (!doc) return false;
    const panel = doc.querySelector && doc.querySelector('[data-view-panel="luck"]');
    return !panel || panel.classList.contains('active');
  }

  function handleBaziView(detail) {
    const doc = root.document;
    if (!doc || !doc.getElementById) return;
    const snapshot = (detail && detail.snapshot) || lastSnapshot || root.currentBazi;
    const reopening = detail?.reason === 'render';
    lastSnapshot = snapshot || null;

    if (!snapshot || !snapshot.pillars || (detail && detail.reason === 'reset')) {
      luckJobToken++;
      uiState.chartKey = '';
      return;
    }

    const nextKey = chartFingerprint(snapshot);
    if (nextKey !== uiState.chartKey || reopening) {
      luckJobToken++;
      uiState.chartKey = nextKey;
      uiState.selectedNodeId = null;
      uiState.selectedSectorKey = null;
      uiState.selectedEdgeId = null;
      uiState.relZoomed = false;
      uiState.luckScope = 'near';
      uiState.luckZoomDecade = null;
      uiState.luckWindow = null;
      uiState.luckFollowSelection = false;
      uiState.luckScopeNotice = '';
      uiState.selectedYear = null;
      uiState.hoverYear = null;
      uiState.compare = null;
    }

    const lc = (detail && detail.luckContext) || lastLuckContext;
    if (lc && lc.flowYear) {
      lastLuckContext = lc;
      uiState.selectedDecadeIndex = lc.luckIndex;
      uiState.selectedYear = lc.flowYear.year;
      if (detail?.reason === 'luck-year' || detail?.reason === 'luck-luck') {
        uiState.luckFollowSelection = true;
        uiState.luckScopeNotice = '';
      }
    }

    const relContainer = doc.getElementById('baziRelationVisual');
    if (relContainer && (relContainer.clientWidth > 0 || !relContainer.firstElementChild)) {
      const restoreScroll = detail?.reason === 'view';
      const preserveScroll = restoreScroll || detail?.reason === 'mode';
      renderRelationSection(relContainer, snapshot, { recenter: !preserveScroll, restoreScroll });
    }

    const luckContainer = doc.getElementById('baziLuckVisual');
    if (luckContainer && isLuckViewActive()) {
      renderLuckSectionAsync(luckContainer, snapshot);
    }
  }

  function mount() {
    if (mounted) return;
    mounted = true;
    const doc = root.document;
    let lastCompact = isCompactViewport();
    let resizeTimer = null;
    if (root && typeof root.addEventListener === 'function') {
      root.addEventListener('bazi:view', event => handleBaziView(event && event.detail));
      root.addEventListener('resize', () => {
        if (resizeTimer && typeof root.clearTimeout === 'function') root.clearTimeout(resizeTimer);
        const schedule = typeof root.setTimeout === 'function' ? root.setTimeout.bind(root) : setTimeout;
        resizeTimer = schedule(() => {
          const nextCompact = isCompactViewport();
          if (nextCompact !== lastCompact) {
            lastCompact = nextCompact;
            if (lastSnapshot) handleBaziView({ snapshot: lastSnapshot, reason: 'resize' });
          }
        }, 160);
      });
    }
    if (doc && doc.getElementById && root.currentBazi) {
      handleBaziView({ snapshot: root.currentBazi, reason: 'mount' });
    }
  }

  return {
    mount,
    handleBaziView,
    buildRelationModel,
    buildLuckModel,
    computeWeightedSectorShares,
    computeSectorVisualGeometry,
    computeStarWheelViewBox,
    resolveOutputAction,
    STEM_IMAGERY,
    renderDayMasterInkMotif,
    buildDisplayFlowEdges,
    computeMatrixPositions,
    buildPositionFlowEdges,
    computeAnnualLevel,
    followPlainLabels: FOLLOW_PLAIN_LABEL,
    TREND_PARAMETERS,
    computeCumulativeSeries: (luckModel) => luckModel,
    renderRelationSection,
    renderLuckSection,
    renderLuckSectionAsync,
    followReview: Object.freeze({
      eligible: followEligible, labels: Object.freeze(FOLLOW_LABEL), options: FOLLOW_OPTIONS,
      questionPool: followQuestionPool, lockQuestions: lockFollowQuestions, judge: judgeFollowAnswers,
      signature: followDeckSignature, validPreference: followPreference, projectYear: projectFollowYear,
      routeText: followRouteText, yearSummary: followYearSummary
    }),
    _state: uiState
  };
});
