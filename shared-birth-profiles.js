(function (root) {
  'use strict';

  const keys = { bazi: 'bazi_records', ziwei: 'ziwei_records_v1' };
  const recentKey = 'bazi_recent_birth_location_v1';
  const draftKey = 'ziwei_to_bazi_birth_draft_v1';
  const ttl = 5 * 60 * 1000;

  function string(value) { return typeof value === 'string' ? value.trim() : ''; }
  function number(value) {
    return (typeof value === 'number' || string(value)) && Number.isFinite(Number(value)) ? Number(value) : null;
  }
  function location(value) {
    const lng = number(value?.lng);
    if (lng === null || Math.abs(lng) > 180) return null;
    const lat = number(value.lat);
    return { name: string(value.name) || '自定义地点', lng, lat: lat !== null && Math.abs(lat) <= 90 ? lat : null };
  }
  function date(value, lunar = false) {
    if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
      const [year, month, day] = value.split('-').map(Number);
      value = { year, month, day };
    }
    const [year, month, day] = [number(value?.year), number(value?.month), number(value?.day)];
    if (!Number.isInteger(year) || year < 1900 || year > (lunar ? 2099 : 2100) ||
        !Number.isInteger(month) || month < 1 || month > 12 ||
        !Number.isInteger(day) || day < 1 || day > (lunar ? 30 : new Date(Date.UTC(year, month, 0)).getUTCDate())) return null;
    return lunar ? { year, month, day, isLeap: value.isLeap === true } : { year, month, day };
  }
  function clock(value) {
    if (typeof value === 'string' && /^\d{2}:\d{2}$/.test(value)) {
      const [hour, minute] = value.split(':').map(Number);
      value = { hour, minute };
    }
    const hour = number(value?.hour), minute = number(value?.minute);
    return Number.isInteger(hour) && hour >= 0 && hour < 24 && Number.isInteger(minute) && minute >= 0 && minute < 60
      ? { hour, minute } : null;
  }
  function sex(value) {
    if (value === '男' || value === 'male') return 'male';
    if (value === '女' || value === 'female') return 'female';
    return '';
  }
  function personName(record, module) {
    const name = string(module === 'bazi' ? record?.bazi?.person : record?.localBirthData?.personLabel);
    return module === 'bazi' && /^(?:未命名|测试)$/.test(name) ? '' : name;
  }

  function project(record, sourceModule) {
    const rawId = record?.id;
    if (!((typeof rawId === 'string' && rawId.trim()) || Number.isSafeInteger(rawId))) return null;
    const bazi = sourceModule === 'bazi';
    const raw = bazi ? record.bazi?.time : record.localBirthData;
    if (!raw) return null;
    const basis = bazi ? (raw.enabled === false ? 'beijing' : raw.enabled === true ? 'trueSolar' : '') : raw.timeBasis;
    const timeBasis = basis === 'trueSolar' ? 'trueSolar' : 'beijing';
    const enteredClock = clock(bazi ? raw.input : raw.birthTime);
    const timeUnknown = raw.timeUnknown === true || !enteredClock;
    const calendarType = raw.calendarType === 'lunar' ? 'lunar' : 'solar';
    const lunar = calendarType === 'lunar';
    const solarDate = date(bazi ? raw.input : raw.solarDate);
    const sourceDate = lunar ? date(bazi ? raw.sourceDate : {
      year: raw.lunarYear, month: raw.lunarMonth, day: raw.lunarDay, isLeap: raw.isLeapMonth,
    }, true) : solarDate;
    const civilClock = timeUnknown ? null : enteredClock;
    const gender = sex(bazi ? record.bazi.gender : raw.gender);
    if (!solarDate || !sourceDate || !gender || (!timeUnknown && !civilClock)) return null;
    const place = location(raw.location) || (!bazi && location({ lng: raw.longitude }));
    const daylight = bazi ? raw.daylightSaving : raw.useDaylightSaving;
    const timestamp = [record.createdTs, record.createdAt, record.updatedTs, record.updatedAt]
      .map(value => typeof value === 'number' ? value : Date.parse(value)).find(Number.isFinite) ?? 0;
    const savedYear = bazi ? string(record.bazi.pillars?.year) : '';
    return {
      sourceModule, sourceId: String(rawId), person: personName(record, sourceModule), gender, calendarType, sourceDate,
      solarDate, clock: civilClock, timeUnknown, timeBasis, useDaylightSaving: daylight === true, location: place || null,
      timestamp, savedYear, complete: Boolean((basis === 'beijing' || basis === 'trueSolar') && typeof daylight === 'boolean'),
    };
  }

  function readRows(storage, module) {
    try {
      const raw = storage.getItem(keys[module]);
      const records = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(records)) return [];
      return records.map(record => ({ record, profile: project(record, module) })).filter(row => row.profile);
    } catch (_) { return []; }
  }
  function read(storage, module) { return readRows(storage, module).map(row => row.profile); }

  function fingerprint(profile) {
    if (!profile.person || !profile.complete || profile.timeUnknown || !profile.clock ||
        (profile.timeBasis === 'trueSolar' && !profile.location)) return '';
    return JSON.stringify([
      profile.person.normalize('NFC'), profile.gender, profile.solarDate, profile.clock, profile.timeUnknown,
      profile.timeBasis, profile.useDaylightSaving, profile.timeBasis === 'trueSolar' ? profile.location.lng : null,
    ]);
  }
  function legacyTitle(record) {
    const title = string(record.name);
    const day = record.bazi?.pillars?.day;
    if (!/^[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]$/.test(day || "") || !title.endsWith(" " + day + "日")) return "";
    const person = title.slice(0, -(day.length + 2)).trim();
    return /^(?:未命名|测试)$/.test(person) ? "" : person;
  }
  function comparisonRow(row, allowLegacyTitle) {
    const {record, profile} = row;
    const bazi = profile.sourceModule === "bazi";
    const raw = bazi ? record.bazi.time : record.localBirthData;
    const basis = bazi ? raw.enabled === true || raw.enabled === false : ["beijing", "trueSolar"].includes(raw.timeBasis);
    const daylight = bazi ? raw.daylightSaving : raw.useDaylightSaving;
    const person = profile.person || (allowLegacyTitle && bazi ? legacyTitle(record) : "");
    if (!person || !basis || profile.timeUnknown || !profile.clock || (daylight != null && typeof daylight !== "boolean")) return null;
    const lng = profile.timeBasis === "trueSolar" ? profile.location?.lng : null;
    if (lng === undefined) return null;
    return { ...row, lng, key: JSON.stringify([person.normalize("NFC"), profile.gender, profile.solarDate, profile.clock, profile.timeBasis, daylight === true]),
      usedTitle: !profile.person, correction: bazi ? raw.correction : record.natalSnapshot?.effective?.trueSolar?.correctionMinutes };
  }
  function sameSolarMinute(a, b) {
    if (a.lng === b.lng) return true;
    if (Math.round(a.lng * 10000) !== Math.round(b.lng * 10000)) return false;
    const bazi = a.profile.sourceModule === "bazi" ? a : b, ziwei = bazi === a ? b : a;
    if (!Number.isFinite(bazi.correction) || !Number.isFinite(ziwei.correction)) return false;
    const delta = (ziwei.lng - bazi.lng) * 4;
    const baziMinute = Math.round(bazi.correction), ziweiMinute = Math.floor(ziwei.correction);
    // Ziwei persists the correction rounded to 0.01 minute. Keep the pair
    // visible if that uncertainty could affect a minute or date boundary.
    return Math.round(bazi.correction + delta) === baziMinute &&
      [ziwei.correction, ziwei.correction - delta].every(value =>
        Math.floor(value - .005) === ziweiMinute && Math.floor(value + .005) === ziweiMinute);
  }
  function sameIdentity(a, b) { return Boolean(a && b && a.key === b.key && sameSolarMinute(a, b)); }
  function pointsTo(record, profile) {
    const ref = record.originBirthRef;
    return ref?.sourceModule === profile.sourceModule && ref.sourceId === profile.sourceId;
  }
  function validatedOrigin(storage, record, module, ref) {
    const other = module === "bazi" ? "ziwei" : "bazi";
    if (ref?.sourceModule !== other || typeof ref.sourceId !== "string") return null;
    const profile = project(record, module);
    const source = readRows(storage, other).find(row => row.profile.sourceId === ref.sourceId);
    const candidate = profile && comparisonRow({record, profile}, false);
    const original = source && comparisonRow(source, false);
    return candidate && original && candidate.key === original.key && candidate.lng === original.lng
      ? { sourceModule: other, sourceId: ref.sourceId } : null;
  }
  function incoming(storage, target) {
    const native = readRows(storage, target), foreign = readRows(storage, target === "bazi" ? "ziwei" : "bazi");
    const formal = new Set(native.map(row => fingerprint(row.profile)).filter(Boolean));
    const localKeys = native.map(row => comparisonRow(row, true)).filter(Boolean);
    const foreignKeys = foreign.map(row => comparisonRow(row, true)).filter(Boolean);
    return foreign.filter(row => {
      if (formal.has(fingerprint(row.profile))) return false;
      const candidate = comparisonRow(row, true);
      if (!candidate) return true;
      const matches = localKeys.filter(local => sameIdentity(local, candidate));
      if (matches.some(local => !local.usedTitle && !candidate.usedTitle &&
        (pointsTo(local.record, row.profile) || pointsTo(row.record, local.profile)))) return false;
      return matches.length !== 1 || foreignKeys.filter(other => sameIdentity(matches[0], other)).length !== 1;
    }).map(row => row.profile);
  }
  function people(storage) {
    const seen = new Set();
    return [...read(storage, 'bazi'), ...read(storage, 'ziwei')].filter(profile => {
      const key = fingerprint(profile);
      if (!key) return true;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).sort((a, b) => Number(Boolean(b.person)) - Number(Boolean(a.person)) || b.timestamp - a.timestamp);
  }
  function civilText(profile) {
    const pad = value => String(value).padStart(2, '0');
    const { year, month, day } = profile.solarDate;
    return `${year}-${pad(month)}-${pad(day)}` +
      (profile.clock ? ` ${pad(profile.clock.hour)}:${pad(profile.clock.minute)}` : ' · 缺少时辰');
  }
  function recentLocation(storage, places) {
    try {
      const value = JSON.parse(storage.getItem(recentKey));
      if (Array.isArray(places)) return value && places.find(place => place.name === value.name && place.lng === value.lng) || null;
      if (typeof value?.name !== 'string' || !value.name.trim() ||
          typeof value.lng !== 'number' || !Number.isFinite(value.lng) || Math.abs(value.lng) > 180 ||
          (value.lat != null && (typeof value.lat !== 'number' || !Number.isFinite(value.lat) || Math.abs(value.lat) > 90))) return null;
      return { name: value.name, lng: value.lng, lat: value.lat ?? null };
    } catch (_) { return null; }
  }
  function rememberLocation(storage, place) {
    try { storage.setItem(recentKey, JSON.stringify(location(place))); } catch (_) { /* form remains usable */ }
  }

  function storeDraft(storage, birth, now = Date.now()) {
    const calendarType = birth.calendarType === 'lunar' ? 'lunar' : 'solar';
    const sourceDate = date(birth.sourceDate, calendarType === 'lunar');
    const payload = { version: 1, source: 'ziwei', expiresAt: now + ttl, person: string(birth.person).slice(0, 40),
      gender: sex(birth.gender), calendarType, sourceDate, timeUnknown: true };
    if (!payload.gender || !sourceDate) return false;
    try { storage.setItem(draftKey, JSON.stringify(payload)); return true; } catch (_) { return false; }
  }
  function consumeDraft(storage, now = Date.now(), peek = false) {
    try {
      const raw = storage.getItem(draftKey);
      if (!raw) return null;
      if (!peek) storage.removeItem(draftKey);
      const payload = JSON.parse(raw);
      if (!payload || payload.version !== 1 || payload.source !== 'ziwei' || payload.timeUnknown !== true ||
          !Number.isFinite(payload.expiresAt) || payload.expiresAt <= now || payload.expiresAt > now + ttl ||
          !['solar', 'lunar'].includes(payload.calendarType) || !sex(payload.gender)) return null;
      const sourceDate = date(payload.sourceDate, payload.calendarType === 'lunar');
      return sourceDate && { ...payload, person: string(payload.person).slice(0, 40), sourceDate, ...(peek ? { raw } : {}) };
    } catch (_) { return null; }
  }

  const api = { read, incoming, people, project, fingerprint, personName, civilText, location, validatedOrigin,
    recentLocation, rememberLocation, storeDraft, consumeDraft, peekDraft: storage => consumeDraft(storage, Date.now(), true) };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SharedBirthProfiles = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
