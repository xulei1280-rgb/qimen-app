(function (root) {
  'use strict';
  const names = ['', '坎一', '坤二', '震三', '巽四', '中五', '乾六', '兑七', '艮八', '离九'];
  const innerYang = [1, 8, 3, 4];
  const elements = ['木', '火', '土', '金', '水'];

  function effectiveStem(gz, calendar) {
    if (!calendar.ganzhi.includes(gz)) return '';
    return gz[0] === '甲' ? calendar.yi[calendar.xun(gz)] || '' : gz[0];
  }

  function birthYear(birth, calendar) {
    if (!birth) return null;
    if (!birth.timeUnknown && calendar.ganzhi.includes(birth.savedYear)) return { year: birth.savedYear };
    if (!birth.solarDate) return null;
    if (birth.timeUnknown) {
      const early = calendar.yearAt({ ...birth.solarDate, hour: 0, minute: 0 });
      const late = calendar.yearAt({ ...birth.solarDate, hour: 23, minute: 59 });
      return early === late ? { year: early } : { candidates: [early, late] };
    }
    if (!birth.clock || (birth.timeBasis === 'trueSolar' && !birth.location)) return null;
    return { year: calendar.yearAt(calendar.used(birth)) };
  }

  function locate(data, stem) {
    if (!stem) return { sky: [], ground: null };
    const gongs = Object.values(data.gongs);
    const sky = gongs.filter(palace => palace.gong !== 5 && palace.tianPan?.includes(stem)).map(palace => palace.gong);
    const original = gongs.find(palace => palace.diPan === stem)?.gong;
    const hosted = original === 5 && data.gongs[2]?.jigan === stem;
    return { sky, ground: original ? { original, visible: hosted ? 2 : original, hosted } : null };
  }

  function zone(data, number) {
    if (number === 5) return '';
    if (!['阳', '阴'].includes(data.juInfo?.dun)) return '';
    return (innerYang.includes(number) === (data.juInfo.dun === '阳')) ? '内盘' : '外盘';
  }

  function facts(data, number, stem, layer) {
    const palace = data.gongs[number], flags = [];
    if (!palace) return '';
    if (palace.kongWang) flags.push('旬空');
    if (palace.maXing) flags.push('马星');
    if (palace.menPo) flags.push('门迫');
    const ground = number === 2 && palace.jigan ? palace.jigan + palace.diPan : palace.diPan;
    const index = (layer === 'Tian' ? palace.tianPan : ground)?.indexOf(stem) ?? -1;
    const stems = layer === 'Tian' ? palace.tianPan : ground;
    if (index >= 0) {
      if (palace['jx'+layer+'Stems']?.[index] || (stems?.length === 1 && palace['jiXing'+layer])) flags.push(stem+'击刑');
      if (palace['rm'+layer+'Stems']?.[index] || (stems?.length === 1 && palace['ruMu'+layer])) flags.push(stem+'入墓');
    }
    return [zone(data, number), palace.door && palace.door+'门', palace.star?.replace(',', '、'), palace.spirit, ...flags].filter(Boolean).join('、');
  }

  function relation(data, from, to) {
    if (from === to) return '同宫';
    const a = elements.indexOf(data.gongs[from]?.wuxing), b = elements.indexOf(data.gongs[to]?.wuxing);
    if (a < 0 || b < 0) return '';
    return ['同五行、分居两宫', '年命宫生对照宫', '年命宫克对照宫', '对照宫克年命宫', '对照宫生年命宫'][(b-a+5)%5];
  }

  function uniqueUseGod(data, type, calendar) {
    const map = {
      career: [['door','开'], ['door',data.juInfo?.zhiShi]], wealth: [['door','生']],
      love: [['spirit','六合'], ['stem',data.ganzhi?.hour]], cooperation: [['spirit','六合'], ['door','开']],
      travel: [['door','开'], ['door','景']], health: [['star','天芮'], ['door','死']],
      lost: [['stem',data.ganzhi?.hour], ['door',data.juInfo?.zhiShi]], exam: [['door','景']],
    };
    const selectors = map[type] || [];
    if (!selectors.length || selectors.some(([, value]) => !value)) return null;
    const hits = selectors.map(([field, value]) => field === 'stem'
      ? locate(data, effectiveStem(value, calendar)).sky
      : Object.values(data.gongs).filter(palace => palace.gong !== 5 && (palace[field] || '').split(',').includes(value)).map(palace => palace.gong));
    return hits.every(hit => hit.length === 1 && hit[0] === hits[0][0]) ? hits[0][0] : null;
  }

  function analyze(data, birth, type, calendar) {
    const value = birthYear(birth, calendar);
    if (!value) return { sky: [], text: birth ? '年命待核对出生资料。' : '' };
    if (value.candidates) return { sky: [], text: '出生当日逢立春，年命待核对：交节前 '+value.candidates[0]+'，交节后 '+value.candidates[1]+'。' };
    const stem = effectiveStem(value.year, calendar);
    const { sky, ground } = locate(data, stem);
    const skyText = sky.map(number => names[number]+'宫（'+facts(data, number, stem, 'Tian')+'）').join('；') || '未定位';
    const groundText = ground ? (ground.hosted ? '中五寄坤二' : names[ground.original]+'宫') +
      '（'+facts(data, ground.visible, stem, 'Di')+'）' : '未定位';
    const comparisons = [];
    if (sky.length === 1) {
      const day = locate(data, effectiveStem(data.ganzhi?.day, calendar)).sky;
      const useGod = uniqueUseGod(data, type, calendar);
      for (const [label, number] of [['日干', day.length === 1 ? day[0] : null], ['用神', useGod]]) {
        if (number) comparisons.push(label+'在'+names[number]+'宫（'+zone(data, number)+'）：'+relation(data, sky[0], number));
      }
    }
    return { sky, ground, text: '年命 '+value.year+'·'+stem+'。天盘 '+skyText+'。地盘 '+groundText+'。'+
      (comparisons.length ? comparisons.join('；')+'。' : '') };
  }

  const api = { effectiveStem, birthYear, locate, zone, facts, relation, analyze };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.QimenBirthLink = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
