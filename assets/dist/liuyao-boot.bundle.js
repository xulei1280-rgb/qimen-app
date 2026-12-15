(function (root) {
  'use strict';
  const assets = {
    locations: ['china-locations.js?v=20261214.1', 'ChinaLocations'],
    lunar: ['vendor/iztro/2.5.8/iztro.min.js', 'iztro'],
    records: ['record-alpha-index.js?v=20261207.2', 'RecordAlphaIndex'],
    baziShenSha: ['bazi-shensha.js?v=20261122.1', 'BaziShenSha'],
    baziEngine: ['bazi-engine.js?v=luck-20261128.19', 'BaziEngine'],
    qimenBazi: ['qimen-birth-link.js?v=20261207.1', 'QimenBirthLink'],
    baziVisuals: ['bazi-visuals.js?v=20261215.3', 'BaziVisuals'],
    baziGlossary: ['bazi-glossary.js?v=20261210.2', 'BaziGlossary'],
  };
  const pending = new Map();
  const idleQueue = new Set();
  const prerequisites = { baziEngine: "baziShenSha", qimenBazi: "baziEngine", baziGlossary: "baziEngine" };
  let idleScheduled = false;

  function load(key, priority = "high") {
    idleQueue.delete(key);
    const prerequisite = prerequisites[key];
    return prerequisite ? load(prerequisite, priority).then(() => loadScript(key, priority)) : loadScript(key, priority);
  }

  function loadScript(key, priority) {
    const [path, name] = assets[key];
    if (root[name]) return Promise.resolve(root[name]);
    const url = new URL(path, document.baseURI).href;
    if (pending.has(url)) return pending.get(url);
    const script = document.createElement("script");
    script.src = url;
    script.fetchPriority = priority;
    const promise = new Promise((resolve, reject) => {
      const timer = root.setTimeout(() => finish(false), 12000);
      function finish(ok) {
        root.clearTimeout(timer);
        script.onload = script.onerror = null;
        if (ok && root[name]) resolve(root[name]);
        else { script.remove(); reject(new Error("资源加载暂不可用，请重试。")); }
      }
      script.onload = () => finish(true);
      script.onerror = () => finish(false);
    }).finally(() => pending.delete(url));
    pending.set(url, promise);
    document.head.appendChild(script);
    return promise;
  }

  function nextIdle() {
    if (idleScheduled || !idleQueue.size) return;
    idleScheduled = true;
    const run = async () => {
      const key = idleQueue.values().next().value;
      if (key) await load(key, "low").catch(() => {});
      idleScheduled = false;
      nextIdle();
    };
    if (root.requestIdleCallback) root.requestIdleCallback(run);
    else root.setTimeout(run, 150);
  }

  function warm(key) { idleQueue.add(key); nextIdle(); }

  function intent(element, key) {
    if (!element) return;
    const start = () => load(key).catch(() => {});
    element.addEventListener("pointerdown", start);
    element.addEventListener("focus", start);
  }

  root.AssetLoader = { load, warm, intent };
})(globalThis);
;
// Unified Chinese date/time control (4-digit year input + Chinese month/day/hour/minute selects).
// Keeps the original hidden <input id="..."> as canonical value carrier with live bidirectional sync.
(function (root) {
  'use strict';
  const pad = n => String(n).padStart(2, '0');
  const daysInMonth = (year, month) => {
    const y = Number(year), m = Number(month);
    if (!Number.isInteger(y) || y < 1 || y > 9999 || !Number.isInteger(m) || m < 1 || m > 12) return 31;
    const d = new Date(0);
    d.setUTCFullYear(y, m, 0);
    return d.getUTCDate();
  };

  function parseCanonical(mode, raw) {
    const s = String(raw || '').trim();
    if (!s) return null;
    if (mode === 'time') {
      const m = s.match(/^(\d{1,2}):(\d{2})$/);
      if (!m) return null;
      const hour = Number(m[1]), minute = Number(m[2]);
      if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
      return { hour, minute };
    }
    if (mode === 'date') {
      const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (!m) return null;
      return { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) };
    }
    const m = s.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/);
    if (!m) return null;
    return { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]), hour: Number(m[4]), minute: Number(m[5]) };
  }

  function formatCanonical(mode, parts) {
    if (!parts) return '';
    if (mode === 'time') {
      if (!Number.isInteger(parts.hour) || !Number.isInteger(parts.minute)) return '';
      return `${pad(parts.hour)}:${pad(parts.minute)}`;
    }
    if (!Number.isInteger(parts.year) || parts.year < 1 || parts.year > 9999 || !Number.isInteger(parts.month) || !Number.isInteger(parts.day)) return '';
    const max = daysInMonth(parts.year, parts.month);
    const day = Math.min(Math.max(1, parts.day), max);
    const datePart = `${String(parts.year).padStart(4, '0')}-${pad(parts.month)}-${pad(day)}`;
    if (mode === 'date') return datePart;
    if (!Number.isInteger(parts.hour) || !Number.isInteger(parts.minute)) return '';
    return `${datePart}T${pad(parts.hour)}:${pad(parts.minute)}`;
  }

  function fillSelect(select, start, end, labelFn, allowEmpty, emptyLabel) {
    const prev = select.value;
    select.innerHTML = '';
    if (allowEmpty) select.add(new Option(emptyLabel, ''));
    for (let n = start; n <= end; n++) select.add(new Option(labelFn(n), String(n)));
    if (prev !== '' && Array.from(select.options).some(o => o.value === prev)) select.value = prev;
  }

  const nativeDescriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');

  function bind(container, opts) {
    if (!container || container._cnDtBound) return container?._cnDtApi || null;
    const mode = opts?.mode || container.dataset.cnDt || 'date';
    const allowEmpty = opts?.allowEmpty ?? (container.dataset.allowEmpty === 'true');
    const hidden = opts?.input || container.querySelector('input[type="hidden"]');
    if (!hidden) return null;

    const labelBase = opts?.ariaLabel || hidden.getAttribute('aria-label') || '日期时间';
    const hasDate = mode === 'date' || mode === 'datetime';
    const hasTime = mode === 'time' || mode === 'datetime';

    let yearEl = container.querySelector('.cn-dt-year');
    let monthEl = container.querySelector('.cn-dt-month');
    let dayEl = container.querySelector('.cn-dt-day');
    let hourEl = container.querySelector('.cn-dt-hour');
    let minuteEl = container.querySelector('.cn-dt-minute');
    let clearEl = container.querySelector('.cn-dt-clear');

    const attrMin = opts?.minYear ?? container.dataset.minYear;
    const attrMax = opts?.maxYear ?? container.dataset.maxYear;

    if ((hasDate && (!yearEl || !monthEl || !dayEl)) || (hasTime && (!hourEl || !minuteEl))) {
      const frag = document.createDocumentFragment();
      if (hasDate) {
        yearEl = document.createElement('input');
        yearEl.type = 'number'; yearEl.className = 'cn-dt-year';
        yearEl.min = String(attrMin || '1900'); yearEl.max = String(attrMax || '2100'); yearEl.inputMode = 'numeric';
        yearEl.placeholder = allowEmpty ? '不限年' : '年';
        yearEl.setAttribute('aria-label', labelBase + '年份');
        monthEl = document.createElement('select');
        monthEl.className = 'cn-dt-month';
        monthEl.setAttribute('aria-label', labelBase + '月份');
        dayEl = document.createElement('select');
        dayEl.className = 'cn-dt-day';
        dayEl.setAttribute('aria-label', labelBase + '日期');
        frag.append(yearEl, monthEl, dayEl);
      }
      if (hasTime) {
        hourEl = document.createElement('select');
        hourEl.className = 'cn-dt-hour';
        hourEl.setAttribute('aria-label', labelBase + '小时');
        minuteEl = document.createElement('select');
        minuteEl.className = 'cn-dt-minute';
        minuteEl.setAttribute('aria-label', labelBase + '分钟');
        frag.append(hourEl, minuteEl);
      }
      if (allowEmpty) {
        clearEl = document.createElement('button');
        clearEl.type = 'button'; clearEl.className = 'cn-dt-clear';
        clearEl.textContent = '清除';
        clearEl.setAttribute('aria-label', '清除' + labelBase);
        frag.append(clearEl);
      }
      container.appendChild(frag);
    }

    if (hasDate) {
      if (attrMin && !yearEl.min) yearEl.min = String(attrMin);
      if (attrMax && !yearEl.max) yearEl.max = String(attrMax);
      fillSelect(monthEl, 1, 12, n => n + '月', allowEmpty, '月');
      fillSelect(dayEl, 1, 31, n => n + '日', allowEmpty, '日');
    }
    if (hasTime) {
      fillSelect(hourEl, 0, 23, n => pad(n) + '时', allowEmpty, '时');
      fillSelect(minuteEl, 0, 59, n => pad(n) + '分', allowEmpty, '分');
    }

    const getMinYear = () => { const n = Number(yearEl?.min); return Number.isInteger(n) && n >= 1 ? n : 1900; };
    const getMaxYear = () => { const n = Number(yearEl?.max); return Number.isInteger(n) && n >= 1 ? n : 2100; };
    let syncing = false;
    const getRaw = () => nativeDescriptor ? nativeDescriptor.get.call(hidden) : hidden.getAttribute('value') || '';
    const setRaw = val => {
      if (nativeDescriptor) nativeDescriptor.set.call(hidden, String(val ?? ''));
      else hidden.setAttribute('value', String(val ?? ''));
    };
    let lastCommitted = getRaw();
    let valueSeq = 0;

    function refreshDayOptions(year, month, keepDay) {
      if (!hasDate) return;
      const max = (year && month) ? daysInMonth(year, month) : 31;
      const wanted = keepDay ?? dayEl.value;
      fillSelect(dayEl, 1, max, n => n + '日', allowEmpty, '日');
      if (wanted === '' && allowEmpty) dayEl.value = '';
      else if (wanted !== '') dayEl.value = String(Math.min(Math.max(1, Number(wanted) || 1), max));
    }

    function updateClearVisibility() {
      if (!clearEl) return;
      const anyFilled = Boolean((hasDate && (yearEl.value || monthEl.value || dayEl.value)) || (hasTime && (hourEl.value || minuteEl.value)));
      clearEl.hidden = !anyFilled;
    }

    function syncFromCanonical(rawVal) {
      syncing = true;
      try {
        const parsed = parseCanonical(mode, rawVal);
        if (!parsed) {
          if (allowEmpty) {
            if (hasDate) { yearEl.value = ''; monthEl.value = ''; refreshDayOptions(0, 0, ''); dayEl.value = ''; }
            if (hasTime) { hourEl.value = ''; minuteEl.value = ''; }
            setRaw('');
            lastCommitted = '';
          }
          updateClearVisibility();
          return;
        }
        const clamped = formatCanonical(mode, parsed);
        if (clamped && clamped !== getRaw()) setRaw(clamped);
        lastCommitted = clamped || getRaw();
        if (hasDate) {
          yearEl.value = String(parsed.year);
          monthEl.value = String(parsed.month);
          refreshDayOptions(parsed.year, parsed.month, String(parsed.day));
          dayEl.value = String(Math.min(parsed.day, daysInMonth(parsed.year, parsed.month)));
        }
        if (hasTime) {
          hourEl.value = String(parsed.hour);
          minuteEl.value = String(parsed.minute);
        }
        updateClearVisibility();
      } finally {
        syncing = false;
      }
    }

    function readVisibleCanonical(autoFillParts, wasEmpty) {
      if (mode === 'time') {
        if (hourEl.value === '' || minuteEl.value === '') return '';
        return formatCanonical('time', { hour: Number(hourEl.value), minute: Number(minuteEl.value) });
      }
      if (allowEmpty && !yearEl.value && !monthEl.value && !dayEl.value) return '';
      if (autoFillParts && allowEmpty && wasEmpty) {
        const now = new Date();
        if (yearEl.value.length === 4 && !monthEl.value) monthEl.value = '1';
        if (yearEl.value.length === 4 && monthEl.value && !dayEl.value) {
          refreshDayOptions(Number(yearEl.value), Number(monthEl.value), '1');
          dayEl.value = '1';
        }
        if (!yearEl.value && (monthEl.value || dayEl.value)) {
          yearEl.value = String(now.getFullYear());
          if (!monthEl.value) monthEl.value = String(now.getMonth() + 1);
          refreshDayOptions(Number(yearEl.value), Number(monthEl.value), dayEl.value || '1');
          if (!dayEl.value) dayEl.value = '1';
        }
      }
      const y = Number(yearEl.value), m = Number(monthEl.value), d = Number(dayEl.value);
      const minYear = getMinYear(), maxYear = getMaxYear();
      if (!yearEl.value || !Number.isInteger(y) || y < minYear || y > maxYear || !Number.isInteger(m) || m < 1 || m > 12 || !Number.isInteger(d) || d < 1) return '';
      refreshDayOptions(y, m, String(d));
      const clampedDay = Number(dayEl.value);
      if (mode === 'date') return formatCanonical('date', { year: y, month: m, day: clampedDay });
      if (hourEl.value === '' || minuteEl.value === '') return '';
      const h = Number(hourEl.value), min = Number(minuteEl.value);
      if (!Number.isInteger(h) || !Number.isInteger(min)) return '';
      return formatCanonical('datetime', { year: y, month: m, day: clampedDay, hour: h, minute: min });
    }

    function commitFromUI(eventType) {
      if (syncing) return;
      const prev = getRaw();
      const next = readVisibleCanonical(eventType === 'change', prev === '');
      updateClearVisibility();
      const allCleared = allowEmpty && (!hasDate || (!yearEl.value && !monthEl.value && !dayEl.value)) && (!hasTime || (!hourEl.value && !minuteEl.value));
      if (next === '' && !allCleared) {
        if (eventType === 'change') syncFromCanonical(prev);
        return;
      }
      if (next !== prev || eventType === 'input') {
        valueSeq++;
        setRaw(next);
        hidden.dispatchEvent(new Event('input', { bubbles: true }));
      }
      if (eventType === 'change' && next !== lastCommitted) {
        lastCommitted = next;
        hidden.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }

    const controls = [yearEl, monthEl, dayEl, hourEl, minuteEl].filter(Boolean);
    controls.forEach(ctrl => {
      ctrl.addEventListener('input', () => {
        if (hasDate && (ctrl === yearEl || ctrl === monthEl) && yearEl.value.length === 4 && monthEl.value) {
          refreshDayOptions(Number(yearEl.value), Number(monthEl.value));
        }
        commitFromUI('input');
      });
      ctrl.addEventListener('change', () => commitFromUI('change'));
    });
    if (yearEl) {
      yearEl.addEventListener('blur', () => commitFromUI('change'));
      attachYearWheel(yearEl, { allowEmpty });
    }

    if (clearEl) {
      clearEl.addEventListener('click', () => {
        const hadValue = lastCommitted !== '' || getRaw() !== '';
        valueSeq++;
        setRaw('');
        lastCommitted = '';
        syncFromCanonical('');
        if (hadValue) {
          hidden.dispatchEvent(new Event('input', { bubbles: true }));
          hidden.dispatchEvent(new Event('change', { bubbles: true }));
        }
      });
    }

    // Intercept programmatic .value = '...' and .focus() on the canonical hidden input
    if (nativeDescriptor) {
      Object.defineProperty(hidden, 'value', {
        configurable: true,
        get() { return nativeDescriptor.get.call(this); },
        set(val) {
          valueSeq++;
          nativeDescriptor.set.call(this, String(val ?? ''));
          if (!syncing) syncFromCanonical(val);
        }
      });
    }
    const firstControl = controls[0];
    if (firstControl) {
      hidden.focus = function (focusOpts) { return firstControl.focus(focusOpts); };
      hidden.blur = function () { controls.forEach(c => c.blur()); };
    }
    if (hidden.form) {
      hidden.form.addEventListener('reset', event => {
        const seq = valueSeq;
        Promise.resolve().then(() => {
          if (event.defaultPrevented) return;
          if (valueSeq === seq) {
            const def = hidden.defaultValue || '';
            setRaw(def);
            syncFromCanonical(def);
          } else {
            syncFromCanonical(getRaw());
          }
        });
      });
    }

    syncFromCanonical(getRaw());
    const api = { sync: () => syncFromCanonical(getRaw()), controls, hidden, container };
    container._cnDtBound = true;
    container._cnDtApi = api;
    return api;
  }

  // Shared single-column Apple-style year scroll wheel + direct numeric input in header.
  const WHEEL_DEFAULT_MIN = 1900;
  const WHEEL_DEFAULT_MAX = 2100;
  const wheelState = {
    open: false,
    target: null,
    range: null,
    years: [],
    items: [],
    activeIdx: -1,
    selectedYear: null,
    customTyping: false,
    programmaticTarget: null,
    programmaticDeadline: 0,
    drag: null,
    overlay: null,
    panel: null,
    directInput: null,
    clearBtn: null,
    statusEl: null,
    viewport: null,
    list: null,
    topSpacer: null,
    bottomSpacer: null,
    rowHeight: 36,
    visibleRows: 9,
    scrollRaf: 0,
    ignoreOutsideUntil: 0,
    ignoreClickUntil: 0,
  };

  function getFieldRange(input, opts) {
    const minAttr = Number(input.min);
    const maxAttr = Number(input.max);
    const isLunar = Boolean(
      (input.id === 'year' && document.querySelector('.qm-date-grid.is-lunar')) ||
      (input.id === 'birthYear' && document.querySelector('input[name="calendarType"][value="lunar"]:checked'))
    );
    const fieldMin = isLunar ? 1900 : (Number.isInteger(minAttr) && minAttr >= 1 ? minAttr : 1);
    const fieldMax = isLunar ? 2099 : (Number.isInteger(maxAttr) && maxAttr >= fieldMin ? maxAttr : 9999);
    const wheelMin = Math.max(fieldMin, WHEEL_DEFAULT_MIN);
    const wheelMax = Math.min(fieldMax, WHEEL_DEFAULT_MAX);
    const allowEmpty = Boolean(opts?.allowEmpty || input.closest('[data-allow-empty="true"]'));
    return { fieldMin, fieldMax, wheelMin, wheelMax: Math.max(wheelMin, wheelMax), isLunar, allowEmpty };
  }

  function ensureWheelDom() {
    if (wheelState.overlay) return;
    const overlay = document.createElement('div');
    overlay.id = 'yearWheelOverlay';
    overlay.className = 'yw-overlay';
    overlay.hidden = true;
    overlay.innerHTML =
      '<div class="yw-backdrop" data-yw-cancel></div>' +
      '<div class="yw-panel" role="dialog" aria-modal="true" aria-label="选择年份" tabindex="-1">' +
        '<div class="yw-bar">' +
          '<div class="yw-bar-left">' +
            '<button type="button" class="yw-btn yw-cancel" data-yw-cancel>取消</button>' +
            '<button type="button" class="yw-btn yw-clear" hidden>不限</button>' +
          '</div>' +
          '<div class="yw-input-wrap">' +
            '<input type="text" class="yw-direct-input" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" aria-label="直接输入年份" placeholder="输入年份">' +
            '<span class="yw-input-unit" aria-hidden="true">年</span>' +
          '</div>' +
          '<button type="button" class="yw-btn yw-confirm">确定</button>' +
        '</div>' +
        '<div class="yw-status" role="status" aria-live="polite" hidden></div>' +
        '<div class="yw-wheel-wrap">' +
          '<div class="yw-band" aria-hidden="true"></div>' +
          '<div class="yw-fade yw-fade-top" aria-hidden="true"></div>' +
          '<div class="yw-fade yw-fade-bottom" aria-hidden="true"></div>' +
          '<div class="yw-viewport" role="listbox" aria-label="年份滚轮" tabindex="0">' +
            '<div class="yw-spacer yw-spacer-top" aria-hidden="true"></div>' +
            '<div class="yw-list"></div>' +
            '<div class="yw-spacer yw-spacer-bottom" aria-hidden="true"></div>' +
          '</div>' +
        '</div>' +
      '</div>';
    document.body.appendChild(overlay);

    wheelState.overlay = overlay;
    wheelState.panel = overlay.querySelector('.yw-panel');
    wheelState.directInput = overlay.querySelector('.yw-direct-input');
    wheelState.clearBtn = overlay.querySelector('.yw-clear');
    wheelState.statusEl = overlay.querySelector('.yw-status');
    wheelState.viewport = overlay.querySelector('.yw-viewport');
    wheelState.list = overlay.querySelector('.yw-list');
    wheelState.topSpacer = overlay.querySelector('.yw-spacer-top');
    wheelState.bottomSpacer = overlay.querySelector('.yw-spacer-bottom');

    overlay.querySelectorAll('.yw-btn').forEach(btn => {
      btn.addEventListener('mousedown', e => e.preventDefault());
    });
    overlay.querySelectorAll('[data-yw-cancel]').forEach(el => {
      el.addEventListener('click', () => {
        if (el.classList.contains('yw-backdrop') && Date.now() < wheelState.ignoreOutsideUntil) return;
        closeWheel(false);
      });
    });
    overlay.querySelector('.yw-confirm').addEventListener('click', () => confirmWheel());
    wheelState.clearBtn.addEventListener('click', () => applyYearValue('', true));

    const direct = wheelState.directInput;
    direct.addEventListener('focus', () => {
      requestAnimationFrame(() => {
        try { direct.select(); } catch (_) {}
      });
    });
    direct.addEventListener('input', () => {
      const cleaned = direct.value.replace(/\D/g, '').slice(0, 4);
      if (direct.value !== cleaned) direct.value = cleaned;
      if (!cleaned) {
        wheelState.customTyping = true;
        wheelState.panel.classList.remove('yw-custom-mode');
        wheelState.selectedYear = null;
        setWheelStatus('', false);
        return;
      }
      const num = Number(cleaned);
      const r = wheelState.range;
      if (!r) return;
      if (num >= r.wheelMin && num <= r.wheelMax) {
        wheelState.customTyping = false;
        wheelState.panel.classList.remove('yw-custom-mode');
        wheelState.selectedYear = num;
        setWheelStatus('', false);
        scrollToYear(num, true);
      } else if (cleaned.length < 4) {
        // Avoid status-bar jump while typing 1-3 digits on the way to a 4-digit year
        wheelState.customTyping = true;
        wheelState.panel.classList.remove('yw-custom-mode');
        wheelState.selectedYear = (num >= r.fieldMin && num <= r.fieldMax) ? num : null;
        setWheelStatus('', false);
      } else if (num >= r.fieldMin && num <= r.fieldMax) {
        wheelState.customTyping = true;
        wheelState.panel.classList.add('yw-custom-mode');
        wheelState.selectedYear = num;
        setWheelStatus('已输入公历 ' + num + ' 年，点确定生效', false);
      } else {
        wheelState.customTyping = true;
        wheelState.panel.classList.add('yw-custom-mode');
        wheelState.selectedYear = null;
        setWheelStatus(r.isLunar
          ? ('农历仅支持 ' + r.fieldMin + ' 至 ' + r.fieldMax + ' 年')
          : ('请输入 ' + r.fieldMin + ' 至 ' + r.fieldMax + ' 之间的年份'), true);
      }
    });
    direct.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); confirmWheel(); }
      else if (e.key === 'Escape') { e.preventDefault(); closeWheel(false); }
    });

    const vp = wheelState.viewport;
    const markUserScroll = () => {
      wheelState.customTyping = false;
      wheelState.panel.classList.remove('yw-custom-mode');
      wheelState.programmaticTarget = null;
      wheelState.programmaticDeadline = 0;
      if (document.activeElement === direct) direct.blur();
    };
    vp.addEventListener('touchstart', markUserScroll, { passive: true });
    vp.addEventListener('wheel', markUserScroll, { passive: true });

    // Mouse drag-to-scroll on desktop
    vp.addEventListener('pointerdown', e => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      markUserScroll();
      wheelState.drag = { startY: e.clientY, startScroll: vp.scrollTop, moved: false };
      vp.classList.add('is-dragging');
    });
    window.addEventListener('pointermove', e => {
      if (!wheelState.drag) return;
      const dy = e.clientY - wheelState.drag.startY;
      if (Math.abs(dy) > 4) wheelState.drag.moved = true;
      if (wheelState.drag.moved) {
        vp.scrollTop = wheelState.drag.startScroll - dy;
      }
    });
    const finishDrag = () => {
      if (!wheelState.drag) return;
      const wasDrag = wheelState.drag.moved;
      wheelState.drag = null;
      vp.classList.remove('is-dragging');
      if (wasDrag) {
        wheelState.ignoreClickUntil = Date.now() + 180;
        const idx = computeNearestIndex();
        if (idx >= 0) {
          const y = wheelState.years[idx];
          wheelState.selectedYear = y;
          wheelState.customTyping = false;
          wheelState.panel.classList.remove('yw-custom-mode');
          direct.value = String(y);
          setWheelStatus('', false);
          scrollToIndex(idx, true);
        }
      }
    };
    window.addEventListener('pointerup', finishDrag);
    window.addEventListener('pointercancel', finishDrag);
    window.addEventListener('blur', finishDrag);

    vp.addEventListener('scroll', () => {
      if (wheelState.scrollRaf) return;
      wheelState.scrollRaf = requestAnimationFrame(() => {
        wheelState.scrollRaf = 0;
        if (!wheelState.open) return;
        if (wheelState.programmaticTarget !== null) {
          if (Math.abs(vp.scrollTop - wheelState.programmaticTarget) <= 1.5 || Date.now() >= wheelState.programmaticDeadline) {
            wheelState.programmaticTarget = null;
            wheelState.programmaticDeadline = 0;
          } else {
            return;
          }
        }
        const idx = computeNearestIndex();
        if (idx < 0) return;
        updateWheelHighlights(idx);
        if (!wheelState.customTyping) {
          const y = wheelState.years[idx];
          wheelState.selectedYear = y;
          if (document.activeElement !== direct) direct.value = String(y);
          setWheelStatus('', false);
        }
      });
    }, { passive: true });

    wheelState.list.addEventListener('click', e => {
      if (Date.now() < wheelState.ignoreClickUntil) return;
      const btn = e.target.closest('.yw-item');
      if (!btn || !wheelState.open) return;
      const idx = Number(btn.dataset.index);
      if (!Number.isInteger(idx)) return;
      wheelState.customTyping = false;
      wheelState.panel.classList.remove('yw-custom-mode');
      const y = wheelState.years[idx];
      if (idx === wheelState.activeIdx && wheelState.selectedYear === y) {
        applyYearValue(String(y), true);
      } else {
        wheelState.selectedYear = y;
        direct.value = String(y);
        setWheelStatus('', false);
        scrollToIndex(idx, true);
      }
    });

    wheelState.panel.addEventListener('keydown', e => {
      if (!wheelState.open || document.activeElement === direct) return;
      if (e.key === 'Escape') { e.preventDefault(); closeWheel(false); return; }
      if (e.key === 'Enter') { e.preventDefault(); confirmWheel(); return; }
      const step = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : e.key === 'PageUp' ? -10 : e.key === 'PageDown' ? 10 : 0;
      if (step !== 0) {
        e.preventDefault();
        wheelState.customTyping = false;
        wheelState.panel.classList.remove('yw-custom-mode');
        const nextIdx = Math.max(0, Math.min(wheelState.years.length - 1, (wheelState.activeIdx < 0 ? 0 : wheelState.activeIdx) + step));
        const y = wheelState.years[nextIdx];
        wheelState.selectedYear = y;
        direct.value = String(y);
        setWheelStatus('', false);
        scrollToIndex(nextIdx, true);
      }
    });

    window.addEventListener('resize', () => {
      if (!wheelState.open) return;
      layoutWheel(false);
    });
    window.addEventListener('scroll', e => {
      if (!wheelState.open || !wheelState.overlay.classList.contains('yw-popover')) return;
      if (wheelState.panel.contains(e.target)) return;
      layoutWheel(true);
    }, true);
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', () => {
        if (!wheelState.open) return;
        updateVisualViewportOffset();
      });
      window.visualViewport.addEventListener('scroll', () => {
        if (!wheelState.open) return;
        updateVisualViewportOffset();
      });
    }
  }

  function setWheelStatus(text, isError) {
    const el = wheelState.statusEl;
    if (!el) return;
    el.textContent = text || '';
    el.hidden = !text;
    el.classList.toggle('is-error', Boolean(isError));
  }

  function applyWheelDimensions(rows, rowH) {
    const changed = rows !== wheelState.visibleRows || rowH !== wheelState.rowHeight;
    wheelState.visibleRows = rows;
    wheelState.rowHeight = rowH;
    const padRows = (rows - 1) / 2;
    const vpHeight = rows * rowH;
    const spacerH = padRows * rowH;
    wheelState.panel.style.setProperty('--yw-row', rowH + 'px');
    wheelState.panel.style.setProperty('--yw-rows', String(rows));
    wheelState.viewport.style.height = vpHeight + 'px';
    wheelState.topSpacer.style.height = spacerH + 'px';
    wheelState.bottomSpacer.style.height = spacerH + 'px';
    if (changed && wheelState.open && wheelState.activeIdx >= 0) {
      scrollToIndex(wheelState.activeIdx, false);
    }
    return vpHeight;
  }

  function updateVisualViewportOffset() {
    if (!wheelState.overlay || !wheelState.overlay.classList.contains('yw-sheet')) return;
    const vv = window.visualViewport;
    if (!vv) return;
    const keyboardInset = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
    wheelState.panel.style.setProperty('--yw-kb', keyboardInset + 'px');
    wheelState.panel.style.setProperty('--yw-vvh', Math.round(vv.height) + 'px');
    const rowH = vv.height <= 540 ? 34 : 36;
    const avail = Math.max(rowH * 3, Math.floor(vv.height - 96));
    let rows = Math.min(vv.height <= 540 ? 7 : 9, Math.floor(avail / rowH));
    if (rows % 2 === 0) rows -= 1;
    rows = Math.max(3, rows);
    applyWheelDimensions(rows, rowH);
  }

  function computeNearestIndex() {
    if (!wheelState.years.length || !wheelState.rowHeight) return -1;
    const raw = Math.round(wheelState.viewport.scrollTop / wheelState.rowHeight);
    return Math.max(0, Math.min(wheelState.years.length - 1, raw));
  }

  function updateWheelHighlights(idx) {
    if (idx === wheelState.activeIdx) return;
    const items = wheelState.items;
    const prev = wheelState.activeIdx;
    if (prev >= 0) {
      for (let d = -2; d <= 2; d++) {
        const el = items[prev + d];
        if (el) {
          el.classList.remove('is-active', 'is-near-1', 'is-near-2');
          if (d === 0) el.setAttribute('aria-selected', 'false');
        }
      }
    }
    wheelState.activeIdx = idx;
    for (let d = -2; d <= 2; d++) {
      const el = items[idx + d];
      if (!el) continue;
      if (d === 0) { el.classList.add('is-active'); el.setAttribute('aria-selected', 'true'); }
      else if (Math.abs(d) === 1) el.classList.add('is-near-1');
      else el.classList.add('is-near-2');
    }
  }

  function prefersReducedMotion() {
    return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function scrollToIndex(idx, smooth) {
    if (idx < 0 || idx >= wheelState.years.length) return;
    const targetTop = idx * wheelState.rowHeight;
    const useSmooth = Boolean(smooth && !prefersReducedMotion());
    if (useSmooth && typeof wheelState.viewport.scrollTo === 'function') {
      wheelState.programmaticTarget = targetTop;
      wheelState.programmaticDeadline = Date.now() + 900;
      wheelState.viewport.scrollTo({ top: targetTop, behavior: 'smooth' });
    } else {
      wheelState.programmaticTarget = null;
      wheelState.programmaticDeadline = 0;
      wheelState.viewport.scrollTop = targetTop;
    }
    updateWheelHighlights(idx);
  }

  function scrollToYear(year, smooth) {
    const r = wheelState.range;
    if (!r) return;
    const clamped = Math.max(r.wheelMin, Math.min(r.wheelMax, year));
    scrollToIndex(clamped - r.wheelMin, smooth);
  }

  function layoutWheel(positionOnly) {
    const isSheet = window.innerWidth <= 620;
    wheelState.overlay.classList.toggle('yw-sheet', isSheet);
    wheelState.overlay.classList.toggle('yw-popover', !isSheet);
    document.documentElement.classList.toggle('yw-lock', isSheet);

    let vpHeight = wheelState.visibleRows * wheelState.rowHeight;
    if (!positionOnly) {
      const shortScreen = window.innerHeight <= 540;
      const rows = shortScreen ? 7 : 9;
      let rowH;
      if (isSheet) {
        rowH = shortScreen ? 34 : 36;
      } else if (wheelState.target) {
        const rect = wheelState.target.getBoundingClientRect();
        const spaceBelow = window.innerHeight - rect.bottom - 16;
        const fittedRow = Math.floor((spaceBelow - 58) / rows);
        rowH = shortScreen ? 30 : Math.max(30, Math.min(34, fittedRow >= 30 ? fittedRow : 32));
      } else {
        rowH = shortScreen ? 30 : 32;
      }
      vpHeight = applyWheelDimensions(rows, rowH);
    }

    if (isSheet) {
      wheelState.panel.style.left = '';
      wheelState.panel.style.top = '';
      wheelState.panel.style.width = '';
      updateVisualViewportOffset();
    } else if (wheelState.target) {
      wheelState.panel.style.setProperty('--yw-kb', '0px');
      const rect = wheelState.target.getBoundingClientRect();
      const width = 264;
      const estHeight = vpHeight + 58;
      const vw = window.innerWidth, vh = window.innerHeight;
      const left = Math.max(12, Math.min(vw - width - 12, rect.left));
      const spaceBelow = vh - rect.bottom - 12;
      const spaceAbove = rect.top - 12;
      let top;
      if (spaceBelow >= estHeight || (spaceBelow >= 280 && spaceBelow >= spaceAbove - 40)) {
        top = Math.min(vh - estHeight - 10, rect.bottom + 6);
      } else {
        top = Math.max(10, rect.top - estHeight - 6);
      }
      wheelState.panel.style.width = width + 'px';
      wheelState.panel.style.left = Math.round(left) + 'px';
      wheelState.panel.style.top = Math.round(Math.max(10, top)) + 'px';
    }
  }

  function openWheel(input, opts) {
    ensureWheelDom();
    if (wheelState.open && wheelState.target && wheelState.target !== input) {
      wheelState.target.setAttribute('aria-expanded', 'false');
    }
    const range = getFieldRange(input, opts);
    wheelState.target = input;
    wheelState.range = range;
    wheelState.open = true;
    wheelState.customTyping = false;
    wheelState.activeIdx = -1;
    wheelState.ignoreOutsideUntil = Date.now() + 140;

    // Build year items for wheelMin..wheelMax
    const years = [];
    const frag = document.createDocumentFragment();
    for (let y = range.wheelMin; y <= range.wheelMax; y++) {
      years.push(y);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'yw-item';
      btn.dataset.year = String(y);
      btn.dataset.index = String(years.length - 1);
      btn.setAttribute('role', 'option');
      btn.setAttribute('aria-selected', 'false');
      btn.tabIndex = -1;
      btn.textContent = y + '年';
      frag.appendChild(btn);
    }
    wheelState.years = years;
    wheelState.list.innerHTML = '';
    wheelState.list.appendChild(frag);
    wheelState.items = Array.from(wheelState.list.children);
    wheelState.clearBtn.hidden = !range.allowEmpty;

    const currentRaw = String(input.value || '').trim();
    const parsed = /^\d{1,4}$/.test(currentRaw) ? Number(currentRaw) : NaN;
    const fallbackYear = Math.max(range.wheelMin, Math.min(range.wheelMax, new Date().getFullYear()));
    const hasValidCurrent = Number.isInteger(parsed) && parsed >= range.fieldMin && parsed <= range.fieldMax;
    const initialYear = hasValidCurrent ? parsed : fallbackYear;

    wheelState.selectedYear = hasValidCurrent ? parsed : (range.allowEmpty && !currentRaw ? fallbackYear : initialYear);
    wheelState.directInput.value = String(initialYear);

    if (hasValidCurrent && (parsed < range.wheelMin || parsed > range.wheelMax)) {
      wheelState.customTyping = true;
      wheelState.panel.classList.add('yw-custom-mode');
      setWheelStatus('当前为公历 ' + parsed + ' 年（可改写或滑选下方年份）', false);
    } else {
      wheelState.panel.classList.remove('yw-custom-mode');
      setWheelStatus('', false);
    }

    input.setAttribute('aria-expanded', 'true');
    wheelState.overlay.hidden = false;
    layoutWheel();
    requestAnimationFrame(() => {
      if (!wheelState.open) return;
      wheelState.overlay.classList.add('yw-open');
      scrollToYear(initialYear, false);
      // Focus viewport (NOT directInput) so mobile keyboard stays closed until user explicitly taps directInput
      try { wheelState.viewport.focus({ preventScroll: true }); } catch (_) {}
    });
  }

  function applyYearValue(valStr, closeAfter) {
    const input = wheelState.target;
    if (input) {
      if (input.dataset.ywTempRo === '1') {
        input.readOnly = false;
        delete input.dataset.ywTempRo;
      }
      if (valStr === '') {
        const dtWrap = input.closest('[data-cn-dt]');
        const clearBtn = dtWrap && dtWrap.querySelector('.cn-dt-clear');
        if (clearBtn) {
          clearBtn.click();
          if (closeAfter) closeWheel(false);
          return;
        }
      }
      input.value = valStr;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }
    if (closeAfter) closeWheel(false);
  }

  function confirmWheel() {
    if (!wheelState.open || !wheelState.range) return;
    const r = wheelState.range;
    const raw = wheelState.directInput.value.trim();
    if (!raw) {
      if (r.allowEmpty) { applyYearValue('', true); return; }
      setWheelStatus('请输入有效年份', true);
      wheelState.directInput.focus();
      return;
    }
    const num = Number(raw);
    if (!Number.isInteger(num) || num < r.fieldMin || num > r.fieldMax) {
      setWheelStatus(r.isLunar
        ? ('农历仅支持 ' + r.fieldMin + ' 至 ' + r.fieldMax + ' 年')
        : ('请输入 ' + r.fieldMin + ' 至 ' + r.fieldMax + ' 之间的年份'), true);
      wheelState.directInput.focus();
      return;
    }
    applyYearValue(String(num), true);
  }

  function closeWheel(restoreFocus) {
    if (!wheelState.open) return;
    const target = wheelState.target;
    wheelState.open = false;
    wheelState.target = null;
    wheelState.drag = null;
    document.documentElement.classList.remove('yw-lock');
    if (wheelState.overlay) {
      wheelState.overlay.classList.remove('yw-open', 'yw-sheet', 'yw-popover');
      wheelState.overlay.hidden = true;
    }
    if (wheelState.panel) wheelState.panel.classList.remove('yw-typing', 'yw-custom-mode');
    if (target) {
      target.setAttribute('aria-expanded', 'false');
      if (target.dataset.ywTempRo === '1') {
        target.readOnly = false;
        delete target.dataset.ywTempRo;
      }
      if (restoreFocus) {
        try { target.focus({ preventScroll: true }); } catch (_) {}
      }
    }
  }

  function attachYearWheel(input, opts) {
    if (!input || input._ywAttached) return;
    input._ywAttached = true;
    input.classList.add('yw-trigger');
    input.setAttribute('aria-haspopup', 'dialog');
    input.setAttribute('aria-expanded', 'false');

    let touchStart = null;
    let touchMoved = false;
    let restoreTimer = null;
    const restoreEditable = () => {
      if (restoreTimer) { clearTimeout(restoreTimer); restoreTimer = null; }
      if (input.dataset.ywTempRo === '1') {
        input.readOnly = false;
        delete input.dataset.ywTempRo;
      }
    };
    const setTempReadOnly = () => {
      if (!input.readOnly && !input.disabled) {
        input.readOnly = true;
        input.dataset.ywTempRo = '1';
      }
    };

    const bindTouchGuard = (el, isLabel) => {
      if (!el || el._ywTouchGuarded) return;
      el._ywTouchGuarded = true;
      const shouldIgnore = e => {
        if (input.disabled) return true;
        if (!isLabel) return false;
        if (e.target === input) return true;
        return Boolean(e.target && e.target.closest('select, button, a, input, textarea'));
      };
      el.addEventListener('touchstart', e => {
        if (shouldIgnore(e)) return;
        const t = e.touches && e.touches[0];
        touchStart = t ? { x: t.clientX, y: t.clientY } : null;
        touchMoved = false;
        setTempReadOnly();
      }, { passive: true });
      el.addEventListener('touchmove', e => {
        if (!touchStart || touchMoved) return;
        if (isLabel && e.target === input) return;
        const t = e.touches && e.touches[0];
        if (t && (Math.abs(t.clientX - touchStart.x) > 10 || Math.abs(t.clientY - touchStart.y) > 10)) {
          touchMoved = true;
          restoreEditable();
        }
      }, { passive: true });
      el.addEventListener('touchend', e => {
        if (isLabel && e.target === input) return;
        if (touchMoved) {
          restoreEditable();
          setTimeout(() => { touchMoved = false; }, 0);
        } else {
          if (restoreTimer) clearTimeout(restoreTimer);
          restoreTimer = setTimeout(restoreEditable, 220);
        }
        touchStart = null;
      }, { passive: true });
      el.addEventListener('touchcancel', e => {
        if (isLabel && e.target === input) return;
        touchStart = null;
        touchMoved = false;
        restoreEditable();
      }, { passive: true });
    };

    bindTouchGuard(input, false);
    const labelSet = new Set();
    if (input.labels) Array.from(input.labels).forEach(lb => labelSet.add(lb));
    const closestLabel = input.closest('label');
    if (closestLabel) labelSet.add(closestLabel);
    labelSet.forEach(lb => bindTouchGuard(lb, true));

    input.addEventListener('mousedown', e => {
      if (input.disabled || e.button !== 0) return;
      e.preventDefault();
    });

    input.addEventListener('click', e => {
      if (input.disabled || touchMoved) return;
      e.preventDefault();
      if (input === document.activeElement) input.blur();
      if (wheelState.open && wheelState.target === input) {
        closeWheel(false);
      } else {
        openWheel(input, opts);
      }
    });

    input.addEventListener('keydown', e => {
      if (input.disabled) return;
      if (e.key === 'ArrowDown' || e.key === 'F4') {
        e.preventDefault();
        openWheel(input, opts);
      }
    });
  }

  function mountAll(scope) {
    const rootNode = scope || document;
    const nodes = rootNode.querySelectorAll('[data-cn-dt]');
    nodes.forEach(node => bind(node));
    const standaloneYears = rootNode.querySelectorAll('input#birthYear, input#year');
    standaloneYears.forEach(input => attachYearWheel(input));
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => mountAll(document), { once: true });
    } else {
      Promise.resolve().then(() => mountAll(document));
    }
  }

  root.ChineseDateTime = {
    bind, mountAll, parseCanonical, formatCanonical, daysInMonth,
    attachYearWheel, openYearWheel: openWheel, closeYearWheel: closeWheel
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
;
// Narrow Liuyao calendar adapter. Date and solar-term semantics follow bazi-engine.js.
(function (root, create) {
  if (typeof module === "object" && module.exports) module.exports = create;
  else root.SolarPillars = create({ getDayGZ, getHourGZ, GZ60 });
})(globalThis, function createSolarPillars(calendar) {
  "use strict";
  const { getDayGZ, getHourGZ, GZ60 } = calendar;
  const stems = "甲乙丙丁戊己庚辛壬癸", branches = "子丑寅卯辰巳午未申酉戌亥";
  var SOLAR_TERM_MINUTES=[0,21208,42467,63836,85337,107014,128867,150921,173149,195551,218072,240693,263343,285989,308563,331033,353350,375494,397447,419210,440795,462224,483532,504758];
  var SOLAR_TERM_SOLVER_CORRECTION_MS=426000;

  function normalizeDegree(value){return ((value%360)+360)%360}
  function solarLongitude(julianDay){
    var rad=Math.PI/180,tt=julianDay+69/86400,t=(tt-2451545)/36525;
    var meanLongitude=normalizeDegree(280.46646+36000.76983*t+0.0003032*t*t);
    var meanAnomaly=normalizeDegree(357.52911+35999.05029*t-0.0001537*t*t);
    var center=Math.sin(meanAnomaly*rad)*(1.914602-0.004817*t-0.000014*t*t)+Math.sin(2*meanAnomaly*rad)*(0.019993-0.000101*t)+Math.sin(3*meanAnomaly*rad)*0.000289;
    var omega=125.04-1934.136*t;
    return normalizeDegree(meanLongitude+center-0.00569-0.00478*Math.sin(omega*rad));
  }
  function solarTermDate(year,index){
    var target=normalizeDegree(285+index*15);
    var utc=Date.UTC(1900,0,6,2,5)+31556925974.7*(year-1900)+SOLAR_TERM_MINUTES[index]*60000;
    var jd=utc/86400000+2440587.5;
    for(var i=0;i<6;i++){
      var difference=normalizeDegree(solarLongitude(jd)-target+180)-180;
      jd-=difference/0.98564736;
    }
    return new Date((jd-2440587.5)*86400000+SOLAR_TERM_SOLVER_CORRECTION_MS);
  }

  function timeValue(t){
    var hour=Number.isFinite(Number(t&&t.hour))?Number(t.hour):12,minute=Number.isFinite(Number(t&&t.minute))?Number(t.minute):0;
    return Date.UTC(t.year,t.month-1,t.day,hour-8,minute);
  }
  function getFlowYearNumber(t){
    return timeValue(t)<solarTermDate(t.year,2).getTime()?t.year-1:t.year;
  }
  function getFlowYearGZ(year){
    var gz=GZ60;
    return gz[((year-1984)%60+60)%60]||'';
  }

  function getFlowMonths(flowYear) {
    const year = getFlowYearGZ(flowYear);
    const startStem = [2,4,6,8,0][stems.indexOf(year[0]) % 5];
    return Array.from({length:12}, (_, i) => ({
      gz: stems[(startStem + i) % 10] + branches[(i + 2) % 12],
      startAt: (i === 11 ? solarTermDate(flowYear + 1, 0) : solarTermDate(flowYear, (i + 1) * 2)).toISOString(),
    }));
  }

  function buildPillars(t) {
    const dayDate = new Date(t.year, t.month - 1, t.day);
    if (t.hour >= 23) dayDate.setDate(dayDate.getDate() + 1);
    const day = getDayGZ(dayDate.getFullYear(), dayDate.getMonth() + 1, dayDate.getDate());
    const flowYear = getFlowYearNumber(t), moment = timeValue(t);
    const months = getFlowMonths(flowYear);
    let month = months[0];
    for (const row of months) {
      if (Date.parse(row.startAt) <= moment) month = row;
    }
    return { year: getFlowYearGZ(flowYear), month: month.gz, day, hour: getHourGZ(day, t.hour) };
  }

  return { buildPillars, getFlowYearNumber, getFlowYearGZ, getFlowMonths, timeValue };
});
;
(function (root, factory) {
  var client = factory();
  if (typeof module === "object" && module.exports) module.exports = client;
  if (root) root.DeepSeekClient = client;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var API_URL = "https://api.deepseek.com/v1/chat/completions";
  var MODEL = "deepseek-flash";

  function publicText(value) {
    return String(value ?? "").replace(/\bdeepseek[-\s]+(?:v?\d+(?:\.[a-z\d]+)?(?:[-\s]+(?:flash|pro|vision|exp|preview))*(?:[-.][a-z\d]+)*|flash(?:[-.][a-z\d]+)*|reasoner|chat)\b/gi, "AI");
  }

  function extractAnswer(body) {
    var choice = body && body.choices && body.choices[0];
    var answer = choice && choice.message && typeof choice.message.content === "string" ? choice.message.content.trim() : "";
    if (answer) return answer;
    var reason = choice && choice.finish_reason;
    if (reason === "length") throw new Error("AI 输出额度已用尽，未生成最终回答，请缩短问题后重试。");
    if (reason === "content_filter") throw new Error("AI 因内容过滤没有返回回答，请调整问题后重试。");
    if (reason === "insufficient_system_resource") throw new Error("AI 当前推理资源不足，请稍后重试。");
    if (reason === "tool_calls") throw new Error("AI 返回了当前页面不支持的工具调用，请重试。");
    if (choice && choice.message && choice.message.reasoning_content) throw new Error("AI 只返回了思考过程，没有生成最终回答，请重试。");
    throw new Error("AI 返回了空回答，请重试。");
  }

  function canRetryWithoutThinking(body) {
    var choice = body && body.choices && body.choices[0];
    var reason = choice && choice.finish_reason;
    return reason !== "content_filter" && reason !== "insufficient_system_resource" && reason !== "tool_calls";
  }

  async function post(fetchImpl, apiKey, messages, maxTokens, thinkingEnabled) {
    var body = { model: MODEL, messages: messages, max_tokens: maxTokens, thinking: { type: thinkingEnabled ? "enabled" : "disabled" } };
    if (thinkingEnabled) body.reasoning_effort = "high";
    var response = await fetchImpl(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": "Bearer " + apiKey },
      body: JSON.stringify(body)
    });
    var data = await response.json().catch(function () { return {}; });
    if (!response.ok) {
      var message = data && data.error && data.error.message || (response.status + " " + (response.statusText || "")).trim();
      throw new Error("AI 请求失败：" + publicText(message));
    }
    return data;
  }

  async function requestFinal(options) {
    options = options || {};
    var fetchImpl = options.fetchImpl || (typeof fetch === "function" && fetch);
    if (!fetchImpl) throw new Error("当前浏览器不支持网络请求。");
    if (!String(options.apiKey || "").trim()) throw new Error("请先填写 API Key。");
    var maxTokens = Number(options.maxTokens) || 16384;
    var first = await post(fetchImpl, String(options.apiKey).trim(), options.messages || [], maxTokens, true);
    try {
      return { answer: extractAnswer(first), retried: false, response: first };
    } catch (firstError) {
      if (!canRetryWithoutThinking(first)) throw firstError;
      if (typeof options.onRetry === "function") options.onRetry(firstError);
      var second = await post(fetchImpl, String(options.apiKey).trim(), options.messages || [], maxTokens, false);
      return { answer: extractAnswer(second), retried: true, response: second };
    }
  }

  return Object.freeze({ API_URL: API_URL, MODEL: MODEL, extractAnswer: extractAnswer, requestFinal: requestFinal, publicText: publicText });
});
;
/* 六爻 · 用神对照库（liuyao-usegod.js）
 * 依据《增删卜易·用神章》与《卜筮正宗·黄金策》各章，把常见问题归类到用神六亲或世应。
 * 只负责“问的是什么 → 取哪一类用神”，不改装卦、不判断吉凶。
 * 三层：① 对照库关键词归类 → ② 引导问答（无需术语）→ ③ AI 建议（结构化 JSON，校验后由用户采纳）。 */
(function(root,factory){
  var api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.LiuyaoUseGod=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  var VERSION='LIUYAO-USEGOD-2026.11.01-v1';
  var RELATIVES=['父母','兄弟','官鬼','妻财','子孙'];
  // 生用神者为原神，克用神者为忌神（《增删卜易·用神元神忌神仇神章》）
  var YUAN={父母:'官鬼',兄弟:'父母',官鬼:'妻财',妻财:'子孙',子孙:'兄弟'};
  var JI={父母:'妻财',兄弟:'官鬼',官鬼:'子孙',妻财:'兄弟',子孙:'父母'};
  var SRC={
    yong:'《增删卜易·用神章》',
    yuanji:'《增删卜易·用神元神忌神仇神章》',
    food:'《卜筮正宗·黄金策》“财为饮食”“子孙固为药，又为酒肉”',
    tianshi:'《增删卜易·天时章》',
    travel:'《卜筮正宗·黄金策·出行、行人》',
    lawsuit:'《卜筮正宗·黄金策·词讼》“欲定输赢，须详世应”',
    illness:'《增删卜易·疾病章》',
    shiying:'《增删卜易·世应章》',
    lost:'《卜筮正宗·黄金策·失物》'
  };
  function rel(value,extra){var target={kind:'relative',value:value};for(var key in extra)target[key]=extra[key];return target}
  function role(value,extra){var target={kind:'role',value:value};for(var key in extra)target[key]=extra[key];return target}

  /* ---------- 对照库：类目 ---------- */
  var CATEGORIES=[
    {id:'food',label:'饮食酒食',use:'妻财',target:rel('妻财'),plain:'吃的喝的是可受用之物，取妻财；子孙生财，又主酒肉，是原神（福神）。',source:SRC.food+'；'+SRC.yong+'“一切使用之财物”',examples:'喝酒、啤酒、吃饭、聚餐、外卖、请客、奶茶',note:'子孙为原神兼酒肉之象；兄弟为忌神（劫财，主饮食少进）。'},
    {id:'money',label:'求财 · 财物',use:'妻财',target:rel('妻财'),plain:'钱、收入、生意、货物都属财物，取妻财。',source:SRC.yong+'“占货财、珠宝、金银……一切使用之财物”',examples:'工资、奖金、回款、投资、彩票、红包、生意'},
    {id:'item',label:'得到某物',use:'妻财',target:rel('妻财'),plain:'想得到的一般物品属于“使用之财物、什物、器皿”，取妻财。',source:SRC.yong,examples:'快递、礼物、手机、首饰、买到某样东西'},
    {id:'house',label:'房屋 · 车辆 · 衣物',use:'父母',target:rel('父母'),plain:'房屋、车船、衣服是“庇护我身者”，取父母。',source:SRC.yong+'“宅舍、屋宇、舟车、衣服……一切庇护我身者”',examples:'买房、租房、搬家、买车、驾照'},
    {id:'document',label:'考试 · 文书 · 合同 · 消息',use:'父母',target:rel('父母'),plain:'考试文章、合同证件、票据和音信都取父母。',source:SRC.yong+'“章奏、文书、文章、文契”；《黄金策》“父动卦中，当有鱼书之寄”',examples:'考试、成绩、合同、签证、证书、车票、回消息',note:'问能否录取、上榜，另参官鬼（功名）。'},
    {id:'existence',label:'未知事物 · 传闻真伪',use:'应爻',target:role('ying'),plain:'世爻代表求测人，应爻观察所问对象的显隐虚实。',source:SRC.yong,examples:'外星人、中国龙、鬼怪、传闻真伪'},
    {id:'job',label:'工作 · 求职 · 官运',use:'官鬼',target:rel('官鬼'),plain:'功名、职位、官府都取官鬼；子孙克官，是忌神。',source:SRC.yong+'“占功名、官府……皆以官鬼爻为用神”',examples:'工作、offer、面试、升职、跳槽、转正、编制'},
    {id:'lawsuit',label:'官司 · 纠纷',use:'世爻（对方看应爻）',target:role('shi',{counter:'ying'}),plain:'官司输赢看世应：世为自己，应为对头；官鬼为问官。',source:SRC.lawsuit,examples:'官司、起诉、仲裁、纠纷'},
    {id:'weatherRain',label:'天气 · 下雨',use:'父母',target:rel('父母'),plain:'占雨以父母为用神。',source:SRC.tianshi+'“父母为雨神”',examples:'下雨、下雪、会不会淋雨'},
    {id:'weatherSun',label:'天气 · 放晴',use:'妻财',target:rel('妻财'),plain:'占晴以妻财为用神，子孙为日月星斗。',source:SRC.tianshi+'“妻财为晴神”',examples:'天晴、放晴、出太阳、天气好'},
    {id:'medicine',label:'医药 · 医生',use:'子孙',target:rel('子孙'),plain:'医药、医生取子孙，子孙又是解忧、制鬼之神。',source:SRC.yong+'“占医士、医药……皆以子孙爻为用神”',examples:'吃药、疗效、医生、治疗方案'},
    {id:'illnessSelf',label:'自己的疾病',use:'世爻',target:role('shi'),plain:'本人问自己的病，以世爻代表自己；药物、医生另看子孙。',source:SRC.illness+'；'+SRC.shiying,examples:'我的病、身体、康复'},
    {id:'pregnancy',label:'怀孕 · 生育',use:'子孙',target:rel('子孙'),plain:'子女胎孕取子孙。',source:SRC.yong+'“占子孙……凡在我子孙辈中”',examples:'怀孕、备孕、生孩子'},
    {id:'parents',label:'父母 · 长辈 · 师长',use:'父母',target:rel('父母'),plain:'父母、长辈、老师都取父母爻。',source:SRC.yong+'“凡在我父母之上……及师长”',examples:'父亲、母亲、爷爷、老师、岳父'},
    {id:'children',label:'子女 · 晚辈 · 宠物',use:'子孙',target:rel('子孙'),plain:'子女、晚辈、学生、宠物都取子孙爻。',source:SRC.yong+'“子孙、女婿、侄、甥、门徒……六畜禽兽”',examples:'儿子、女儿、学生、猫、狗'},
    {id:'peers',label:'兄弟 · 朋友 · 同事',use:'兄弟',target:rel('兄弟'),plain:'兄弟姐妹、朋友同辈取兄弟爻。',source:SRC.yong+'“兄弟、姐妹……及结拜弟兄”',examples:'哥哥、姐姐、朋友、同事、同学',note:'表兄弟野鹤验以应爻，姐丈妹夫以世爻。'},
    {id:'wife',label:'妻子 · 女友（男占女）',use:'妻财',target:rel('妻财',{affinity:'ying'}),plain:'男占妻妾、女友取妻财。',source:SRC.yong+'“占妻妾……皆以财爻为用神”',examples:'老婆、妻子、女朋友'},
    {id:'husband',label:'丈夫 · 男友（女占男）',use:'官鬼',target:rel('官鬼',{affinity:'ying'}),plain:'妻占夫、女占男友取官鬼。',source:SRC.yong+'“妻占夫……以官鬼爻为用神”',examples:'老公、丈夫、男朋友'},
    {id:'love',label:'感情 · 婚姻（对象未指明）',use:'男问妻财，女问官鬼',target:null,plain:'按传统，男问对象取妻财，女问对象取官鬼；性别不明先看应爻。',source:SRC.yong,examples:'对象、另一半、复合、姻缘、相亲'},
    {id:'boss',label:'领导 · 上司',use:'官鬼',target:rel('官鬼'),plain:'领导、上司属“拘束我身者”，取官鬼。',source:SRC.yong+'“一切拘束我身者是也”',examples:'领导、老板、上司'},
    {id:'other',label:'第三方 · 对方',use:'应爻',target:role('ying'),plain:'问不属六亲的对方或他人，以应爻代表对方。',source:SRC.shiying,examples:'他、她、对方、客户、邻居'},
    {id:'travel',label:'出行 · 归期（自己）',use:'世爻',target:role('shi'),plain:'自己出行、回家，以世爻代表自己；等别人回来按关系取用。',source:SRC.travel,examples:'出差、旅行、回家、航班'},
    {id:'lost',label:'失物',use:'妻财（证件父母、宠物子孙）',target:rel('妻财'),plain:'一般钱物取妻财，证件文书取父母，宠物取子孙。',source:SRC.lost+'；'+SRC.yong,examples:'钱包、手机、证件、宠物走失'},
    {id:'self',label:'自身运势 · 吉凶',use:'世爻',target:role('shi'),plain:'问自己顺不顺、吉凶，以世爻代表自己。',source:SRC.shiying,examples:'今天顺利吗、运气、平安'}
  ];
  var BY_ID={};CATEGORIES.forEach(function(item){BY_ID[item.id]=item});

  /* ---------- 关键词（口语、同义词） ---------- */
  var W={
    food:/喝.{0,3}酒|喝(?:一|两|几|点|上)?(?:杯|口|瓶|罐|扎|盅)|喝到|喝上|喝点|喝一杯|干杯|小酌|整两口|整一口|微醺|喝两口|啤酒|白酒|红酒|黄酒|洋酒|酒水|饮酒|酒局|酒席|喜酒|吃饭|吃到|吃上|吃顿|聚餐|饭局|宴席|宴请|请客|请吃|外卖|夜宵|宵夜|早餐|早饭|午饭|午餐|晚饭|晚餐|大餐|火锅|烧烤|零食|奶茶|咖啡|饮料|美食|好吃的|吃的|喝的|撸串|酒/,
    money:/钱|工资|薪资|薪水|奖金|收入|回款|货款|利润|收益|投资|理财|股票|基金|彩票|中奖|红包|报销|分红|生意|买卖|赚|发财|财运|借到|贷款|赔偿|涨薪|加薪/,
    house:/房子|房屋|房产|买房|租房|房租|住房|新房|搬家|装修|车子|车辆|买车|汽车|新车|衣服|雨伞/,
    document:/合同|协议|签约|文书|证件|证书|手续|批文|审批|通知书|录取|考试|考研|考公|考编|成绩|论文|签证|护照|车票|机票|门票|驾照|消息|回信|回复|信息|音信|申请/,
    job:/工作|offer|职位|岗位|升职|晋升|求职|入职|录用|跳槽|转正|面试|事业|上班|升迁|官运|当官|考核|编制|裁员|辞职/i,
    lawsuit:/官司|诉讼|起诉|仲裁|判决|被告|原告|上诉|纠纷|打赢/,
    pregnancy:/怀孕|有孕|备孕|生孩子|胎儿|生产|顺产|二胎/,
    item:/快递|包裹|东西|物品|手机|电脑|首饰|钱包|礼物|买到|抢到|拿到|得到|中签/,
    rain:/下雨|下雪|降雨|雨天|淋雨|暴雨|会不会雨|有雨/,
    sun:/天晴|晴天|放晴|出太阳|晴不晴|天气好/,
    weather:/天气/,
    travel:/出行|出差|旅行|旅游|出门|行程|航班|飞机|高铁|火车|自驾|出国|回家|回来|到家|回国|归期|到达/,
    self:/运势|运气|顺利|顺不顺|吉凶|平安|心情|状态|今天怎么样|好不好/
  };
  var PERSONS=[
    {cat:'parents',re:/父亲|母亲|爸爸|妈妈|老爸|老妈|爸|妈|父母|爷爷|奶奶|外公|外婆|姥姥|姥爷|长辈|老师|师父|师傅|岳父|岳母|公公|婆婆|叔叔|阿姨|舅舅|姑姑|伯伯/g},
    {cat:'children',re:/儿子|女儿|孩子|小孩|宝宝|子女|孙子|孙女|外孙|侄子|侄女|外甥|学生|徒弟|晚辈|女婿|宠物|猫咪|小猫|狗狗|小狗|猫|狗/g},
    {cat:'peers',re:/哥哥|弟弟|姐姐|妹妹|兄弟|姐妹|朋友|同事|同学|闺蜜|室友|合伙人|同行|竞争对手|对手/g},
    {cat:'wife',re:/老婆|妻子|媳妇|太太|女朋友|女友|未婚妻/g},
    {cat:'husband',re:/老公|丈夫|男朋友|男友|未婚夫/g},
    {cat:'love',re:/对象|另一半|喜欢的人|暗恋|心上人|相亲|复合|桃花|姻缘|婚姻|结婚|脱单/g},
    {cat:'boss',re:/领导|上司|老板|经理|主管/g}
  ];
  var WEAK_PERSON=/(?:^|[，。！？；：、\s]|^请问|^想问|^我想问)(他|她)(?!人|处|方)|对方|客户|甲方|乙方|那个人|这个人|某人|房东|邻居/;
  var COMPANION=/(和|跟|与|同|陪|带|请|约|叫上|喊上)$/;

  function personHits(q){
    var hits=[];
    PERSONS.forEach(function(group){
      group.re.lastIndex=0;var match;
      while((match=group.re.exec(q))){
        var before=q.slice(Math.max(0,match.index-2),match.index);
        hits.push({cat:group.cat,word:match[0],index:match.index,companion:COMPANION.test(before)||/^(和|跟|与|同|陪|约)/.test(before.slice(-1))});
      }
    });
    // 去掉被更长词覆盖的短词（如“爸爸”里的“爸”）
    return hits.filter(function(hit){return !hits.some(function(other){return other!==hit&&other.word.length>hit.word.length&&other.index<=hit.index&&other.index+other.word.length>=hit.index+hit.word.length})});
  }
  function loveTarget(gender){
    if(gender==='男')return rel('妻财',{affinity:'ying'});
    if(gender==='女')return rel('官鬼',{affinity:'ying'});
    return role('ying');
  }
  function targetKey(target){return target?target.kind+':'+target.value:''}
  function finish(categoryId,target,reason,keyword){
    var category=BY_ID[categoryId]||null,out={};
    for(var key in target)out[key]=target[key];
    out.category=categoryId;out.categoryLabel=category?category.label:'';
    out.source=category?category.source:'';
    out.plain=category?category.plain:'';
    if(out.kind==='relative'){out.yuan=YUAN[out.value];out.ji=JI[out.value]}
    out.reason=reason||(category?category.plain:'');
    if(keyword)out.keyword=keyword;
    return {status:'matched',target:out};
  }
  function ambiguous(reason,start){return {status:'ambiguous',reason:reason,guideStart:start||'topic'}}

  /* ---------- 归类 ---------- */
  function classify(record){
    var q=String(record&&record.question||''),type=record&&record.questionType,asker=record&&record.asker||{},gender=asker.gender;
    var mode=asker.mode==='other'?'other':'self';
    var clean=q.replace(/酒店|酒吧街|饭店老板/g,'');
    var documentWords=/合同|协议|签约|文书|证件|证书|手续|批文|通知|录取|考试|申请|签证|车票|机票|房屋|房产|车辆|车子/;
    var moneyWords=/钱|财|收入|工资|薪资|奖金|回款|货款|欠款|利润|收益|投资|交易|生意|买卖|价格|分成|货物|物品|手机|首饰|钱包/;
    var childWords=/孩子|子女|宝宝|怀孕|胎儿|宠物|猫|狗|娱乐|休假/;
    var medicineWords=/这个药|医药|药物|药效|疗效|用药|吃药|喝药|中药|治疗方案|医生|医师|求医/;
    var healthWords=/生病|疾病|病情|症状|身体|健康|康复|痊愈|手术|住院|我的病|我这个病/;
    // 先辨问事目标和人物关系；多主体问题交给引导问答或人工确认。
    if(/欠.*钱|欠款|回款|货款|还钱|讨债|收款/.test(q))return finish('money',rel('妻财'),'问题核心是款项能否收回，先取妻财爻；债务人的身份另行参考。');
    if(type==='lost'){
      if(documentWords.test(q)||/身份证|驾照|护照|户口本|文件|衣服|雨伞/.test(q))return finish('lost',rel('父母'),'失物问题提到证件、文书、衣物、房屋或车辆，传统上先取父母爻。');
      if(/宠物|猫|狗|鸟|鱼/.test(q))return finish('lost',rel('子孙'),'寻找宠物，传统上先取子孙爻。');
      return finish('lost',rel('妻财'),'一般钱物、随身物品或货物失踪，传统上先取妻财爻。');
    }
    if(medicineWords.test(q)&&healthWords.test(q))return ambiguous('问题同时涉及病情和医药，需要确认问的是病人还是药/医生。','illness');
    if(medicineWords.test(q))return finish('medicine',rel('子孙'),'问题的核心是药物、疗效、治疗方案或求医，传统上先取子孙爻核对医药因素。');
    if(healthWords.test(q)){
      var subjects=q.match(/父亲|母亲|爸爸|妈妈|老爸|老妈|丈夫|老公|妻子|老婆|儿子|女儿|孩子|兄弟|姐妹|哥哥|弟弟|姐姐|妹妹|朋友|同事|爸|妈/g)||[];
      if(subjects.length>1||mode==='other')return ambiguous('病人身份不明确，需要确认问的是谁的病。','illness');
      if(subjects.length===1){
        if(!new RegExp('^(?:请问|想问|我想问|我想知道)?(?:我(?:的)?|家里(?:的)?)?'+subjects[0]+'(?:的)?(?:病|健康|身体|手术|住院|能否|能不能|能康复)').test(q))return ambiguous('句中提到'+subjects[0]+'，但看不出是谁生病。','illness');
        var subject=subjects[0],relative=/父|母|爸|妈/.test(subject)?'父母':(/儿子|女儿|孩子/.test(subject)?'子孙':(/丈夫|老公/.test(subject)?'官鬼':(/妻子|老婆/.test(subject)?'妻财':'兄弟')));
        var subjectCategory={父母:'parents',子孙:'children',官鬼:'husband',妻财:'wife',兄弟:'peers'}[relative];
        return finish(subjectCategory,rel(relative),'问的是'+subject+'的健康，先按其与求测人的关系取'+relative+'爻，而非将本人求测等同于本人患病。');
      }
      if(WEAK_PERSON.test(q)||/别人|患者|病人/.test(q))return ambiguous('问的是别人的病，需要确认与你的关系。','illness');
      return finish('illnessSelf',role('shi'),'本人问自身疾病、健康或康复，先以世爻代表求测人；药物或医生另看子孙爻。');
    }
    if(childWords.test(q)&&documentWords.test(q))return ambiguous('问题同时涉及孩子和考试/文书，需要确认问的是孩子本身还是文书结果。','topic');
    if(type&&type!=='other'){
      var typeResult=classifyByType(q,type,gender),text=classifyFreeText(clean,gender);
      if(text.objectCat&&TEXT_WINS[text.objectCat]){
        var typeLabel=TYPE_LABELS[type]||type;
        var hint=TYPE_HINTS[type];
        if(text.status!=='matched')return ambiguous(text.reason+'（所选问事类型为“'+typeLabel+'”，请点选确认问的是什么。）',text.guideStart);
        if(typeResult&&targetKey(typeResult.target)!==targetKey(text.target)&&hint&&hint.test(clean))return ambiguous('问题里既有“'+text.target.keyword+'”（'+text.target.categoryLabel+'），又有“'+clean.match(hint)[0]+'”（'+typeLabel+'），请点选确认主要问哪件事。','topic');
        var out=text.target;out.basis='text';
        selfAffinity(out,asker);
        if(typeResult&&targetKey(typeResult.target)!==targetKey(out)){
          out.conflict={typeId:type,typeLabel:typeLabel,textLabel:out.categoryLabel,textUse:out.kind==='relative'?out.value:roleName(out.value),typeUse:typeResult.target.kind==='relative'?typeResult.target.value:roleName(typeResult.target.value),typeTarget:typeResult.target,notice:'问题内容像“'+out.categoryLabel+'”，与所选类型“'+typeLabel+'”不一致，已按问题内容取'+(out.kind==='relative'?out.value:roleName(out.value))+'。'};
        }
        return {status:'matched',target:out};
      }
      if(text.status==='ambiguous' && text.guideStart==='relation')return text;
      if(typeResult)return typeResult;
    }
    var free=classifyFreeText(clean,gender);if(free.status==='matched'){free.target.basis='text';selfAffinity(free.target,asker)}return free;
  }

  // 按所选问事类型取用神（问题文字里没有更明确的事物时使用）。
  function classifyByType(q,type,gender){
    var documentWords=/合同|协议|签约|文书|证件|证书|手续|批文|通知|录取|考试|申请|签证|车票|机票|房屋|房产|车辆|车子/;
    var moneyWords=/钱|财|收入|工资|薪资|奖金|回款|货款|欠款|利润|收益|投资|交易|生意|买卖|价格|分成|货物|物品|手机|首饰|钱包/;
    var r=(function(){
    if(type==='love'){
      if(gender==='男')return finish('wife',rel('妻财',{affinity:'ying'}),'按传统纳甲惯例，男问感情对象先取妻财爻，并结合应爻核对对方。');
      if(gender==='女')return finish('husband',rel('官鬼',{affinity:'ying'}),'按传统纳甲惯例，女问感情对象先取官鬼爻，并结合应爻核对对方。');
      return finish('other',role('ying'),'未采用传统男女配偶星区分，先以应爻代表对方，再手动核对六亲。');
    }
    if(type==='career'){
      if(documentWords.test(q))return finish('document',rel('父母',{affinity:'shi'}),'问题重点是考试、录取、合同、证书或手续，先取父母爻。');
      if(/工资|薪资|奖金|收入|待遇/.test(q))return finish('money',rel('妻财',{affinity:'shi'}),'问题重点是工作带来的收入或待遇，先取妻财爻。');
      return finish('job',rel('官鬼',{affinity:'shi'}),'事业、岗位、职位和升迁问题，传统上先取官鬼爻。');
    }
    if(type==='wealth'){
      if(documentWords.test(q)&&!/钱|回款|利润|收益|交易/.test(q))return finish('document',rel('父母',{affinity:'shi'}),'问题重点落在合同、票据或产权手续，先取父母爻。');
      return finish('money',rel('妻财',{affinity:'shi'}),'钱财、交易、回款和收益问题，传统上先取妻财爻。');
    }
    if(type==='cooperation'){
      if(documentWords.test(q))return finish('document',rel('父母',{affinity:'ying'}),'合作问题重点是合同、协议或签约手续，先取父母爻。');
      if(moneyWords.test(q))return finish('money',rel('妻财',{affinity:'ying'}),'合作问题重点是回款、利润或分成，先取妻财爻。');
      return finish('other',role('ying'),'合作与谈判首先观察作为对方位置的应爻。');
    }
    if(type==='travel'){
      if(documentWords.test(q))return finish('document',rel('父母',{affinity:'shi'}),'出行问题重点是签证、票证、车辆或手续，先取父母爻。');
      return finish('travel',role('shi'),'一般出行与迁动先观察代表求测人的世爻，再结合动爻。');
    }
      return null;
    })();
    if(r){var label=TYPE_LABELS[type]||type;r.target.basis='type';r.target.typeId=type;r.target.reason='按所选问事类型“'+label+'”：'+r.target.reason}
    return r;
  }
  // 本人求测、问自己能否得到某物：同类六亲多现且旺衰排不出先后时，先看持世之爻。
  function selfAffinity(target,asker){if(target.kind==='relative'&&!target.affinity&&(!asker||asker.mode!=='other')&&/^(food|money|item|house)$/.test(target.category))target.affinity='shi'}
  function roleName(value){return value==='shi'?'世爻':(value==='ying'?'应爻':value)}
  // 问题文字里出现这些“想得到的东西/天时/官司”时，以问题内容为准，不被问事类型的默认用神覆盖。
  var TEXT_WINS={existence:1,food:1,money:1,item:1,house:1,rain:1,sun:1,lawsuit:1,pregnancy:1};
  var TYPE_LABELS={career:'事业工作',wealth:'财运交易',love:'感情关系',cooperation:'合作谈判',travel:'出行迁动',lost:'寻找失物',other:'其他具体事项'};
  var TYPE_HINTS={career:/工作|offer|职位|岗位|升职|晋升|求职|入职|录用|跳槽|转正|面试|事业|上班|升迁|官运|考核|编制|裁员|辞职|领导|老板|公司|单位/i,wealth:null,love:/感情|对象|另一半|喜欢|暗恋|复合|桃花|姻缘|婚姻|结婚|脱单|男朋友|女朋友|男友|女友|老公|老婆|恋爱|表白/,cooperation:/合作|谈判|合伙|项目|签约|客户|甲方|乙方/,travel:/出行|出差|旅行|旅游|出门|行程|航班|飞机|高铁|火车|自驾|出国|回家|到家|回国/};
  // 选类型前的小提示：问题内容明显属于另一类时，建议改选的问事类型。
  var CATEGORY_TYPE={food:'other',money:'wealth',item:'other',house:'other',weatherRain:'other',weatherSun:'other',lawsuit:'other',pregnancy:'other'};
  function suggestType(question,type){
    if(!question||!type||type==='other'||type==='lost')return null;
    var r=classify({question:question,questionType:type,asker:{mode:'self'}});
    if(r.status!=='matched'||!r.target.conflict)return null;
    var to=CATEGORY_TYPE[r.target.category]||'other';if(to===type)return null;
    return {type:to,typeLabel:TYPE_LABELS[to],categoryLabel:r.target.categoryLabel,fromLabel:TYPE_LABELS[type]};
  }

  // “其他具体事项”：按对照库关键词归类。事物（想得到什么）优先；句中主语是某个亲友且与事物不同类时，交给引导问答。
  function classifyFreeText(q,gender){
    var objects=[
      ['rain',W.rain],['sun',W.sun],['lawsuit',W.lawsuit],['food',W.food],['money',W.money],['house',W.house],['document',W.document],['job',W.job],['pregnancy',W.pregnancy],['item',W.item]
    ],object=null;
    for(var i=0;i<objects.length;i++){var m=q.match(objects[i][1]);if(m){object={cat:objects[i][0],word:m[0]};break}}
    if(!object&&W.weather.test(q))return ambiguous('问的是天气，需要确认是问下雨还是放晴。','weather');
    var hits=personHits(q);
    var persons=hits.filter(function(hit){return !hit.companion||/谁先|选谁|哪位|哪一个/.test(q)});
    var named=persons.filter(function(hit){return hit.cat!=='love'||/对象|另一半|喜欢的人|心上人/.test(hit.word)});
    if(named.length)persons=named;
    var people=Array.from(new Set(persons.map(function(hit){return hit.word})));
    if(people.length>1)return ambiguous('句中提到“'+people.join('、')+'”。先确认这次主要问谁。','relation');
    var personTargets={};persons.forEach(function(hit){var t=hit.cat==='love'?loveTarget(gender):BY_ID[hit.cat].target;personTargets[targetKey(t)]={hit:hit,target:t}});
    var personKeys=Object.keys(personTargets);
    var objectCategory=object?BY_ID[object.cat==='rain'?'weatherRain':(object.cat==='sun'?'weatherSun':object.cat)]:null;
    if(object&&personKeys.length){
      var objectKey=targetKey(objectCategory.target);
      if(personKeys.length===1&&personKeys[0]===objectKey){var same=finish(objectCategory.id,objectCategory.target,objectCategory.plain+'（句中“'+object.word+'”）',object.word);same.objectCat=object.cat;return same}
      var who=persons.map(function(hit){return hit.word}).join('、');
      var amb=ambiguous('句中既有“'+who+'”，又有“'+object.word+'”，不确定问的是这个人还是这件事。','topic');amb.objectCat=object.cat;return amb;
    }
    if(object){var hit=finish(objectCategory.id,objectCategory.target,objectCategory.plain+'（句中“'+object.word+'”）',object.word);if(!(object.cat==='item'&&/^(?:拿到|得到|买到|抢到|东西)$/.test(object.word)))hit.objectCat=object.cat;return hit}
    if(personKeys.length>1)return ambiguous('句中提到多个人（'+persons.map(function(hit){return hit.word}).join('、')+'），需要确认问的是谁。','relation');
    if(personKeys.length===1){
      var only=personTargets[personKeys[0]],category=BY_ID[only.hit.cat];
      if(only.hit.cat==='love'){
        var lt=only.target,reason=lt.kind==='role'?'问感情对象但未指明性别，先以应爻代表对方。':(lt.value==='妻财'?'男问感情对象，按传统取妻财，并结合应爻。':'女问感情对象，按传统取官鬼，并结合应爻。');
        return finish(lt.kind==='role'?'other':(lt.value==='妻财'?'wife':'husband'),lt,reason+'（句中“'+only.hit.word+'”）',only.hit.word);
      }
      return finish(category.id,category.target,category.plain+'（句中“'+only.hit.word+'”）',only.hit.word);
    }
    var other=q.match(WEAK_PERSON);
    if(other){var weak=other[1]||other[0];return finish('other',role('ying'),'问题主要问另一方，所以先用应爻来观察对方。（句中“'+weak+'”）',weak)}
    var travel=q.match(W.travel);if(travel)return finish('travel',role('shi'),BY_ID.travel.plain+'（句中“'+travel[0]+'”）',travel[0]);
    var self=q.match(W.self);if(self)return finish('self',role('shi'),BY_ID.self.plain+'（句中“'+self[0]+'”）',self[0]);
    var existenceCue=/有没有|存不存在|是否存在|存在不|存在[吗么]|真的有|(?:是不是)?真的[吗么]|是不是真的|真假|真伪|是否属实/;
    var existenceObject=/外星(?:人|生命|文明)|中国龙|(?:传说中的|神话中的)龙|(?:地球上|世上|世界上|宇宙中|火星上|海底)(?:有没有|存不存在|真的有|是否存在)?龙(?=吗|么|存在|是真的|是不是真的|[？?！!。]?$)|(?:有没有|存不存在|是否存在|真的有)龙(?:吗|存在|[？?！!。]?$)|地外(?:生命|文明)|灵魂|轮回|前世|来世|麒麟|美人鱼|水怪|野人|史前文明|超能力|特异功能|凤凰|独角兽|鬼(?:怪|魂|神)?|幽灵|神仙|不明飞行物|UFO|传说|传闻|传言|谣言|流言|怪兽|异次元|平行宇宙|未知(?:事物|生物)|(?:这个说法|网上传的)(?:是不是真的|真假|真伪|是否属实)|某事的?(?:真假|真伪)|(?:这件事|此事)(?:的)?(?:真假|真伪|是否属实)/i;
    var routine=/存在感|有没有(?:什么|别的|其他|新的|更好|更大)?(?:办法|机会|可能|病|对象|雨|钱|时间)|消息|通知|猫|宠物/;
    if(existenceCue.test(q)&&existenceObject.test(q)&&!routine.test(q)){
      var existence=finish("existence",role("ying"),BY_ID.existence.plain);
      existence.objectCat="existence";return existence;
    }
    return {status:"none",reason:"对照库没有找到能确定用神的关键词。",guideStart:"topic"};
  }

  /* ---------- 引导问答：不需要术语，2–3 步 ---------- */
  function g(label,target,category,reason){return {label:label,target:target,category:category,reason:reason}}
  var GUIDE={
    topic:{title:'你问的主要是哪一类？',options:[
      {id:'self',label:'我自己的状态、顺不顺、吉凶',done:g('自身吉凶',role('shi'),'self','问自身状态与吉凶，以世爻代表自己。')},
      {id:'get',label:'能不能得到某样东西（钱、吃的喝的、物品…）',next:'thing'},
      {id:'existence',label:'未知事物或传闻真伪',done:g('未知事物 · 传闻真伪',role('ying'),'existence','世为问者，以应爻观察所测对象。')},
      {id:'person',label:'某个人的情况、态度或消息',next:'relation'},
      {id:'job',label:'工作、职位、升职、offer',done:g('工作',rel('官鬼'),'job','问工作职位取官鬼。')},
      {id:'doc',label:'考试、合同、证件、文书',done:g('文书',rel('父母'),'document','问考试文书取父母。')},
      {id:'ill',label:'疾病、身体、看病吃药',next:'illness'},
      {id:'trip',label:'出行，或等人回来',next:'trip'},
      {id:'lost',label:'找丢失的东西',next:'lostThing'},
      {id:'weather',label:'天气（下雨还是放晴）',next:'weather'},
      {id:'lawsuit',label:'官司、纠纷、和人相争',done:g('官司',role('shi',{counter:'ying'}),'lawsuit','官司看世应：世为自己，应为对方。')}
    ]},
    thing:{title:'想得到的是什么？',options:[
      {id:'money',label:'钱、收入、生意回报',done:g('钱财',rel('妻财'),'money','钱财取妻财。')},
      {id:'food',label:'吃的、喝的（饭、酒、外卖…）',done:g('饮食',rel('妻财'),'food','饮食取妻财，子孙为原神。')},
      {id:'item',label:'一般物品、快递、礼物',done:g('物品',rel('妻财'),'item','一般物品取妻财。')},
      {id:'house',label:'房子、车子、衣物',done:g('房车衣物',rel('父母'),'house','房屋车辆衣物取父母。')},
      {id:'paper',label:'证件、票据、合同、消息',done:g('文书',rel('父母'),'document','文书票据音信取父母。')},
      {id:'pet',label:'宠物',done:g('宠物',rel('子孙'),'children','宠物取子孙。')}
    ]},
    relation:{title:'这个人和你（求测人）是什么关系？',options:[
      {id:'elder',label:'父母、长辈、老师',done:g('长辈',rel('父母'),'parents','父母长辈师长取父母。')},
      {id:'junior',label:'子女、晚辈、学生、宠物',done:g('晚辈',rel('子孙'),'children','子女晚辈取子孙。')},
      {id:'peer',label:'兄弟姐妹、朋友、同事、同学',done:g('同辈',rel('兄弟'),'peers','兄弟朋友同辈取兄弟。')},
      {id:'partner',label:'伴侣、对象、喜欢的人',next:'partner'},
      {id:'boss',label:'领导、上司',done:g('领导',rel('官鬼'),'boss','领导上司取官鬼。')},
      {id:'stranger',label:'客户、对手、其他人',done:g('对方',role('ying'),'other','不属六亲的对方看应爻。')}
    ]},
    partner:{title:'对方是？',options:[
      {id:'female',label:'女性',done:g('女方',rel('妻财',{affinity:'ying'}),'wife','男占女、问女方取妻财。')},
      {id:'male',label:'男性',done:g('男方',rel('官鬼',{affinity:'ying'}),'husband','女占男、问男方取官鬼。')},
      {id:'neutral',label:'不按性别区分',done:g('对方',role('ying'),'other','不按性别区分时看应爻。')}
    ]},
    illness:{title:'问的是？',options:[
      {id:'mine',label:'我自己的病或身体',done:g('自己的病',role('shi'),'illnessSelf','本人疾病看世爻。')},
      {id:'drug',label:'药物、医生、治疗方案',done:g('医药',rel('子孙'),'medicine','医药医生取子孙。')},
      {id:'others',label:'别人的病',next:'relation'}
    ]},
    trip:{title:'具体是？',options:[
      {id:'me',label:'我自己出门顺不顺、能否回家',done:g('自己出行',role('shi'),'travel','自己出行看世爻。')},
      {id:'wait',label:'等别人回来或到达',next:'relation'}
    ]},
    lostThing:{title:'丢的是什么？',options:[
      {id:'goods',label:'钱包、手机、首饰等财物',done:g('财物',rel('妻财'),'lost','一般财物取妻财。')},
      {id:'papers',label:'证件、文件、衣物',done:g('证件',rel('父母'),'lost','证件文书衣物取父母。')},
      {id:'pet',label:'宠物',done:g('宠物',rel('子孙'),'lost','宠物取子孙。')}
    ]},
    weather:{title:'想知道的是？',options:[
      {id:'rain',label:'会不会下雨、下雪',done:g('下雨',rel('父母'),'weatherRain','占雨以父母为用神。')},
      {id:'sun',label:'会不会放晴、天气好不好',done:g('放晴',rel('妻财'),'weatherSun','占晴以妻财为用神。')}
    ]}
  };
  function guideStep(answers,start){
    var nodeId=start&&GUIDE[start]?start:'topic',path=[];answers=Array.isArray(answers)?answers:[];
    for(var i=0;i<answers.length;i++){
      var node=GUIDE[nodeId],option=node&&node.options.find(function(item){return item.id===answers[i]});
      if(!option)return {done:false,error:'无效的选项：'+answers[i],nodeId:nodeId,node:GUIDE[nodeId],path:path};
      path.push(option.label);
      if(option.done){
        var category=BY_ID[option.done.category],result=finish(option.done.category,option.done.target,category?category.plain:option.done.reason).target;
        result.guidePath=path.slice();
        return {done:true,target:result,path:path};
      }
      nodeId=option.next;
    }
    return {done:false,nodeId:nodeId,node:GUIDE[nodeId],path:path,step:path.length+1};
  }

  /* ---------- AI 建议：结构化 JSON，校验后才可采纳 ---------- */
  function buildAiMessages(input){
    input=input||{};
    var lines=(input.lines||[]).map(function(line){return line.label+'：'+line.relative+line.stemBranch+(line.shi?'（世）':line.ying?'（应）':'')+(line.hidden?'；伏神 '+line.hidden:'')}).join('\n');
    var table=CATEGORIES.map(function(item){return item.label+' → '+item.use}).join('；');
    var system='你是纳甲六爻的用神助手，只判断“这个问题应取哪一类用神”，不判断吉凶、不预测结果。非常规奇闻或传说照常按世应给出用神建议。依据《增删卜易·用神章》《卜筮正宗》：'+table+'。只输出一个 JSON 对象，不要任何其他文字：{"kind":"relative"或"role","value":"父母|兄弟|官鬼|妻财|子孙（kind=relative）或 shi|ying（kind=role）","reason":"不超过80字、给初学者看的中文理由"}。';
    var user='问题：'+String(input.question||'')+'\n问事类型：'+String(input.questionType||'')+'\n求测人：'+String(input.asker||'')+'\n本卦六爻（上爻在前）：\n'+lines;
    return [{role:'system',content:system},{role:'user',content:user}];
  }
  function parseAiSuggestion(text){
    var errors=[],raw=String(text==null?'':text).trim();
    raw=raw.replace(/^```(?:json)?\s*/i,'').replace(/```\s*$/,'').trim();
    var start=raw.indexOf('{'),end=raw.lastIndexOf('}');
    if(start<0||end<=start)return {valid:false,errors:['AI 没有返回 JSON']};
    var data;try{data=JSON.parse(raw.slice(start,end+1))}catch(error){return {valid:false,errors:['AI 返回的 JSON 无法解析']}}
    if(!data||typeof data!=='object'||Array.isArray(data))return {valid:false,errors:['AI 返回的不是对象']};
    var kind=String(data.kind||'').trim(),value=String(data.value||'').trim(),reason=String(data.reason||'').replace(/\s+/g,' ').trim();
    var roleAlias={'世':'shi','世爻':'shi','应':'ying','应爻':'ying'};
    if(roleAlias[value]){kind='role';value=roleAlias[value]}
    if(RELATIVES.indexOf(value)>=0&&!kind)kind='relative';
    if(kind!=='relative'&&kind!=='role')errors.push('kind 必须是 relative 或 role');
    if(kind==='relative'&&RELATIVES.indexOf(value)<0)errors.push('六亲必须是 父母/兄弟/官鬼/妻财/子孙 之一');
    if(kind==='role'&&value!=='shi'&&value!=='ying')errors.push('世应只能是 shi 或 ying');
    if(reason.length<4)errors.push('缺少理由');
    if(reason.length>160)reason=reason.slice(0,160)+'…';
    if(errors.length)return {valid:false,errors:errors};
    var target={kind:kind,value:value,reason:reason,category:'ai',categoryLabel:'AI 建议',source:'AI 建议，需人工采纳'};
    if(kind==='relative'){target.yuan=YUAN[value];target.ji=JI[value]}
    return {valid:true,target:target,errors:[]};
  }

  return {
    version:VERSION,relatives:RELATIVES.slice(),yuan:YUAN,ji:JI,sources:SRC,categories:CATEGORIES,guide:GUIDE,
    classify:classify,guideStep:guideStep,buildAiMessages:buildAiMessages,parseAiSuggestion:parseAiSuggestion,personHits:personHits,suggestType:suggestType,typeLabels:TYPE_LABELS
  };
});
;
/* 六爻「规则初断」：只用排盘引擎已经核对过的事实，按《增删卜易》旺衰先后给出倾向。不调用 AI。
 * 判断顺序（与 DECISION_TABLE 一致，逐条可在页面「为什么这么断」里看到）：
 *   1. 用神根基（日月为主）：月建、日辰对用神的生扶拱合或刑冲克害 → 根基分 R。
 *   2. 动变作用：有力的原神、忌神、同类，用神自身动变，伏藏，空亡 → 动变分 M。
 *   3. 按决策表从上到下取第一条命中的结论；生扶与制约都重而相抵时，只说“吉凶参半”。
 * 权重只是把古书“先后轻重”写成可检验的顺序，不是吉凶概率。
 */
(function(root,factory){
  var api=factory();
  root.LiuyaoVerdict=api;
  if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof self!=='undefined'?self:this,function(){
  'use strict';
  var VERSION='LIUYAO-VERDICT-2026.11.02-v1';
  var ELEMENTS={子:'水',丑:'土',寅:'木',卯:'木',辰:'土',巳:'火',午:'火',未:'土',申:'金',酉:'金',戌:'土',亥:'水'};
  var GENERATES={木:'火',火:'土',土:'金',金:'水',水:'木'};
  var CONTROLS={木:'土',土:'水',水:'火',火:'金',金:'木'};
  var CLASH={子:'午',午:'子',丑:'未',未:'丑',寅:'申',申:'寅',卯:'酉',酉:'卯',辰:'戌',戌:'辰',巳:'亥',亥:'巳'};
  var COMBINE={子:'丑',丑:'子',寅:'亥',亥:'寅',卯:'戌',戌:'卯',辰:'酉',酉:'辰',巳:'申',申:'巳',午:'未',未:'午'};
  var LIFE={金:{长生:'巳',帝旺:'酉',墓:'丑',绝:'寅'},木:{长生:'亥',帝旺:'卯',墓:'未',绝:'申'},水:{长生:'申',帝旺:'子',墓:'辰',绝:'巳'},火:{长生:'寅',帝旺:'午',墓:'戌',绝:'亥'},土:{长生:'申',帝旺:'子',墓:'辰',绝:'巳'}};
  var BRANCHES='子丑寅卯辰巳午未申酉戌亥'.split('');
  var HOURS={子:'23–1点',丑:'1–3点',寅:'3–5点',卯:'5–7点',辰:'7–9点',巳:'9–11点',午:'11–13点',未:'13–15点',申:'15–17点',酉:'17–19点',戌:'19–21点',亥:'21–23点'};
  var SRC={
    root:'《增删卜易·月将章》《日辰章》《旺相休囚章》：月建、日辰为用神之根，生扶拱合为有气，克冲为受伤',
    move:'《增删卜易·动静生克章》：动爻能生克静爻；《元神忌神衰旺章》：原神动来生为有救，忌神动来克为伤',
    chain:'《增删卜易·元神忌神衰旺章》：原神与忌神同动，忌神生原神、原神生用神，连续相生，反吉',
    change:'《增删卜易·动变生克冲合章》《进神退神章》：用神动化回头生、化进为增力，回头克冲、化退、化墓绝为减力',
    void:'《增删卜易·旬空章》：旺动不为空；休囚安静无生扶、月破为真空；待出空、冲空、填实',
    breakage:'《增删卜易·月破章》：月破静而无生扶，当月难成；出月、填实或逢合方有用',
    hidden:'《增删卜易·飞伏神章》：用神不上卦取伏神，伏而有气、得生扶或飞神空破冲开方能提拔',
    grave:'《增删卜易·墓库章》：用神休囚入墓，主困滞',
    timing:'《增删卜易·应期章》：用神休囚，应在生旺之日；空待出空冲空，破待填实出月'
  };
  var LABELS={favorable:'偏顺利',obstructed:'有阻但能成',strained:'受制较重，有一线转机',unfavorable:'偏不利',mixed:'吉凶参半',timing:'吉凶参半，看应期'};
  // 决策表：从上到下，取第一条命中的。R＝根基分，M＝动变分，T＝R+M，P＝生扶权重和，N＝制约权重和（负数）。
  var DECISION_TABLE=[
    {id:'D1',tendency:'unfavorable',when:'用神休囚安静，同时月破、日克（引擎判“无根”）',why:'《月破章》：休囚静而逢破又受日克，外来生扶难落实'},
    {id:'D2',tendency:'unfavorable',when:'用神真空，或用神动化回头克，且根基分 R ≤ 0',why:'《旬空章》《回头之克》：根基不足而空、化回头克，难以成事'},
    {id:'D3',tendency:'mixed',when:'生扶与制约都重（P ≥ 3 且 N ≤ −3）而总分 |T| ≤ 1',why:'证据相互抵消，不硬下结论'},
    {id:'D4',tendency:'strained',when:'R ≤ −3，但有有力的原神动生、回头生等救应（正向动变 ≥ 2）',why:'日月克而有救：受制较重，转机在救应之爻'},
    {id:'D5',tendency:'unfavorable',when:'R ≤ −3 且无救应',why:'日月俱伤而无救'},
    {id:'D6',tendency:'favorable',when:'R ≥ 2 且动变不受伤（M ≥ 0）',why:'日月生扶，动变不来伤'},
    {id:'D7',tendency:'obstructed',when:'R ≥ 2，动变有伤但总分 T ≥ 1',why:'用神有根，虽有阻力仍可成'},
    {id:'D8',tendency:'timing',when:'用神待出空或月破未解，而总分 T > −2',why:'事情暂未落实，以应期为关键'},
    {id:'D9',tendency:'obstructed',when:'T ≥ 2',why:'根基一般，靠动变生扶成事'},
    {id:'D10',tendency:'unfavorable',when:'T ≤ −2 且没有正向动变',why:'受制而无生扶'},
    {id:'D11',tendency:'mixed',when:'其余情况',why:'生扶与制约接近，或关键作用未发动'}
  ];
  function seasonalState(monthElement,element){
    if(monthElement===element)return '旺';
    if(GENERATES[monthElement]===element)return '相';
    if(GENERATES[element]===monthElement)return '休';
    if(CONTROLS[element]===monthElement)return '囚';
    return '死';
  }
  function stageOf(element,branch){var s=LIFE[element]||{};return Object.keys(s).find(function(k){return s[k]===branch})||''}
  var RELATIVE_HINT={子孙:'有人张罗、朋友相邀或心情放松的场合',父母:'长辈帮忙、消息或手续到位',兄弟:'同辈朋友出力',官鬼:'上级、规矩或场合推动',妻财:'钱物条件到位'};
  var ACT={food:null,money:'拿到这笔钱',item:'拿到东西',house:'把房车的事办成',document:'把文书、考试的事办成',job:'把工作的事办成',lawsuit:'在官司里占上风',weatherRain:'下雨',weatherSun:'放晴',medicine:'药、医见效',illnessSelf:'病情好转',pregnancy:'顺利怀上',parents:'长辈那边的事顺利',children:'孩子那边的事顺利',peers:'对方那边的事顺利',wife:'感情如愿',husband:'感情如愿',love:'感情如愿',boss:'上司那边的事顺利',other:'对方那边顺利',travel:'出行顺利',lost:'找回失物',self:'诸事顺利'};
  function phrase(question,category){
    var q=String(question||''),time=(q.match(/今晚|今夜|今天|明天|后天|这周|本周|下周|周末|这个月|本月|下个月|今年|明年|近期|最近/)||[''])[0];
    var act=ACT[category]||'把这件事办成',wish=!/^(weatherRain|weatherSun)$/.test(category);
    if(category==='food'){var obj=(q.match(/啤酒|白酒|红酒|黄酒|洋酒|酒|火锅|烧烤|外卖|奶茶|咖啡|饭|夜宵|宵夜/)||[''])[0];act=obj?(/喝|酒|奶茶|咖啡|饮/.test(q)&&!/吃/.test(q)?'喝上':'吃上')+obj:'有这口福'}
    return {time:time,act:act,wish:wish};
  }
  function nightHours(question){return /今晚|今夜|晚上|夜里|夜宵|宵夜/.test(question||'')?['酉','戌','亥','子']:(/今天|今日/.test(question||'')?BRANCHES:null)}

  function build(input){
    input=input||{};
    var plate=input.plate,a=input.assessment,useGod=input.useGod;
    if(!plate||!a||!useGod)return null;
    var focus=a.focus,line=plate.lines.find(function(l){return l.position===focus.position});
    var monthBranch=plate.calendar.monthBuild||(plate.calendar.monthGZ||'')[1],dayBranch=plate.calendar.dayBranch||(plate.calendar.dayGZ||'')[1];
    var mEl=ELEMENTS[monthBranch],dEl=ELEMENTS[dayBranch],el=focus.element,br=focus.branch,season=seasonalState(mEl,el);
    var name=focus.lineLabel+(focus.hidden?'伏神':'')+focus.relative+focus.stem+focus.branch+focus.element;
    var items=[];
    function add(group,weight,text,source,key){items.push({group:group,weight:weight,text:text,source:source,key:key||''})}
    // 1. 根基：月建
    var monthBroken=CLASH[monthBranch]===br,staticFocus=!focus.hidden&&!focus.moving;
    if(br===monthBranch)add('root',2,'用神临月建（'+monthBranch+'月），当令有气',SRC.root,'month+');
    else if(season==='旺')add('root',2,'用神'+el+'在'+monthBranch+'月当令（旺）',SRC.root,'month+');
    else if(season==='相')add('root',2,'月建'+monthBranch+mEl+'生用神'+el+'（相）',SRC.root,'month+');
    else if(season==='休')add('root',0,'用神'+el+'在'+monthBranch+'月为休，不得月令',SRC.root,'month0');
    else if(season==='囚')add('root',-1,'用神'+el+'在'+monthBranch+'月为囚',SRC.root,'month-');
    else add('root',-2,'月建'+monthBranch+mEl+'克用神'+el+'（死）',SRC.root,'month-');
    if(monthBroken)add('root',-2,'用神'+br+'被月建'+monthBranch+'冲破（月破）',SRC.breakage,'monthBreak');
    else if(COMBINE[monthBranch]===br)add('root',1,'月建'+monthBranch+'与用神'+br+'相合',SRC.root,'month+');
    var rootSoFar=items.reduce(function(s,i){return s+i.weight},0);
    // 日辰
    if(br===dayBranch)add('root',2,'用神临日辰（'+dayBranch+'日）',SRC.root,'day+');
    else if(GENERATES[dEl]===el)add('root',2,dayBranch+'日（'+dEl+'）生用神'+el,SRC.root,'day+');
    else if(dEl===el)add('root',1,dayBranch+'日与用神同属'+el+'，相扶',SRC.root,'day+');
    else if(CONTROLS[dEl]===el)add('root',-2,dayBranch+'日（'+dEl+'）克用神'+el,SRC.root,'day-');
    if(CLASH[dayBranch]===br){
      if(focus.moving)add('root',-1,'用神发动而逢日冲（冲散）',SRC.root,'day-');
      else if(!focus.hidden&&rootSoFar>0&&!monthBroken)add('root',1,'用神旺而逢日冲，为暗动',SRC.root,'day+');
      else add('root',-2,'用神休囚又逢日冲，为日破',SRC.root,'day-');
    }else if(COMBINE[dayBranch]===br)add('root',1,dayBranch+'日与用神'+br+'相合',SRC.root,'day+');
    var dayStage=stageOf(el,dayBranch),rootNow=items.reduce(function(s,i){return s+i.weight},0);
    if((dayStage==='墓'||dayStage==='绝')&&rootNow<=0)add('root',-1,'用神入'+dayBranch+'日之'+dayStage+(dayStage==='墓'?'，休囚入墓主困滞':'，休囚逢绝'),dayStage==='墓'?SRC.grave:SRC.root,'grave');
    // 2. 动变：有力的原神、忌神、同类（引擎已判断能否作用）
    var effective=(a.actors||[]).filter(function(x){return x.capacity==='effective'&&x.active});
    function actorName(x){return x.lineLabel+(x.hidden?'伏神':'')+x.relative+x.stem+x.branch+x.element}
    function weakened(x){return x.deferred&&!(x.voidStatus&&x.voidStatus.status==='不为空')}
    var sources=effective.filter(function(x){return x.role==='原神'}),adverse=effective.filter(function(x){return x.role==='忌神'});
    function moves(x){return x.actionState==='明动'||x.actionState==='暗动'}
    // 贪生忘克只在原神、忌神都真正发动（明动或暗动）时成立；旺相静爻不算“同动”。
    var chain=sources.some(function(x){return !weakened(x)&&moves(x)})&&adverse.some(moves);
    sources.forEach(function(x){add('move',weakened(x)?1:2,actorName(x)+x.actionState+'，原神来生用神'+(weakened(x)?'（逢空破，生力待填实）':''),SRC.move,'source')});
    adverse.forEach(function(x){var greedy=chain&&moves(x);add('move',greedy?0:(weakened(x)?-1:-2),actorName(x)+x.actionState+'，忌神克用神'+(greedy?'（与原神同动，转去生原神）':(weakened(x)?'（逢空破，克力暂虚）':'')),SRC.move,'adverse')});
    if(chain)add('move',1,'原神与忌神同动：忌神生原神、原神生用神，连续相生',SRC.chain,'chain');
    effective.filter(function(x){return x.role==='同类'}).forEach(function(x){add('move',1,actorName(x)+x.actionState+'，与用神同类相扶',SRC.move,'peer')});
    // 用神自身动变
    if(staticFocus===false&&!focus.hidden&&line&&line.moving){
      var cf=(line.changeFacts||[]).slice(),cs=stageOf(el,line.changed.branch);if(cs&&cf.indexOf('化'+cs)<0)cf.push('化'+cs);
      var W={回头生:2,化进:2,化长生:2,化帝旺:2,回头克:-3,回头冲:-2,化退:-2,化墓:-2,化绝:-2};
      // 同一变爻的“回头生/化长生”等只算一次：增力取最大一条，减力取最重一条，其余列为同一事实的别名。
      var ups=cf.filter(function(t){return W[t]>0}),downs=cf.filter(function(t){return W[t]<0});
      if(ups.length)add('move',2,'用神动而'+ups.join('、'),SRC.change,'changeUp');
      if(downs.length){var worst=downs.slice().sort(function(x,y){return W[x]-W[y]})[0];add('move',W[worst],'用神动而'+downs.join('、'),SRC.change,worst==='回头克'?'backControl':'changeDown')}
      if((plate.calendar.voidBranches||[]).indexOf(line.changed.branch)>=0)add('move',-1,'用神化空，变化暂未落实',SRC.void,'changeVoid');
      if(CLASH[monthBranch]===line.changed.branch)add('move',-1,'用神化破',SRC.breakage,'changeBreak');
    }
    // 动墓、三合（取引擎已核对的结论）
    var arb=a.arbitration||{};
    (arb.constraint||[]).forEach(function(t){if(/为用神动墓，且用神本身休囚/.test(t))add('move',-1,t.replace(/，列入制约$/,''),SRC.grave,'moveGrave')});
    (a.chains||[]).filter(function(c){return c.type==='san-he'&&!/待填实/.test(c.evidence)}).forEach(function(c){
      if(/生用神|用神成局/.test(c.evidence))add('move',2,c.evidence,SRC.move,'sanhe+');else if(/克用神/.test(c.evidence))add('move',-2,c.evidence,SRC.move,'sanhe-');
    });
    // 伏神
    if(focus.hidden){
      add('state',-1,'用神不上卦，伏于'+focus.lineLabel+'之下，事情尚未显露',SRC.hidden,'hidden');
      var flying=line&&line.original;
      if(flying&&GENERATES[flying.element]===el)add('state',1,'飞神'+flying.stem+flying.branch+'生伏神',SRC.hidden,'flyingUp');
      else if(flying&&CONTROLS[flying.element]===el)add('state',-1,'飞神'+flying.stem+flying.branch+'克伏神',SRC.hidden,'flyingDown');
    }
    // 旬空
    var focusVoid=(a.voidDetails||[]).find(function(v){return v.target==='用神'}),pending=false,trueVoid=false;
    if(focusVoid){
      if(focusVoid.status==='真空'){trueVoid=true;add('state',-2,'用神旬空为真空（'+focusVoid.trueReasons.join('、')+'）',SRC.void,'trueVoid')}
      else if(focusVoid.status==='待出空'){pending=true;add('state',-1,'用神旬空，眼下未落实，待出空或冲空',SRC.void,'pendingVoid')}
      else add('state',0,'用神旬空但'+focusVoid.notVoidReasons.join('、')+'，不作空论',SRC.void,'falseVoid');
    }
    if(monthBroken&&!trueVoid)pending=true;

    var R=items.filter(function(i){return i.group==='root'}).reduce(function(s,i){return s+i.weight},0);
    var M=items.filter(function(i){return i.group!=='root'}).reduce(function(s,i){return s+i.weight},0);
    var T=R+M,P=items.filter(function(i){return i.weight>0}).reduce(function(s,i){return s+i.weight},0),N=items.filter(function(i){return i.weight<0}).reduce(function(s,i){return s+i.weight},0);
    var rescue=items.filter(function(i){return i.group!=='root'&&i.weight>0}).reduce(function(s,i){return s+i.weight},0);
    var backControl=items.some(function(i){return i.key==='backControl'});
    var rule=null;
    function hit(id){rule=DECISION_TABLE.find(function(r){return r.id===id});return true}
    (arb.decisiveRule==='weak-static-month-break-day-control'&&hit('D1'))||
    ((trueVoid||backControl)&&R<=0&&hit('D2'))||
    (P>=3&&N<=-3&&Math.abs(T)<=1&&hit('D3'))||
    (R<=-3&&rescue>=2&&hit('D4'))||
    (R<=-3&&hit('D5'))||
    (R>=2&&M>=0&&hit('D6'))||
    (R>=2&&T>=1&&hit('D7'))||
    (pending&&T>-2&&hit('D8'))||
    (T>=2&&hit('D9'))||
    (T<=-2&&rescue===0&&hit('D10'))||
    hit('D11');
    var tendency=rule.tendency,label=LABELS[tendency];
    // 一句话回答
    var p=phrase(input.question,input.category),want=(p.wish?'想':'')+p.act,lead=p.time;
    var src=items.filter(function(i){return i.key==='source'})[0],sourceActor=sources[0];
    var rescueText=sourceActor?(RELATIVE_HINT[sourceActor.relative]||'有人相助')+'（'+sourceActor.lineLabel+sourceActor.relative+'发动来生'+focus.relative+'）':(items.some(function(i){return i.key==='changeUp'})?'事情自身出现转机（用神动化生旺）':'出现生扶用神的人或事');
    var answer={
      favorable:lead+p.act+'的可能较大。',
      obstructed:lead+p.act+'会有些波折，但多半能成。',
      strained:lead+want+'不太容易；除非'+rescueText+'。',
      unfavorable:lead+p.act+'的可能性偏小。',
      mixed:lead+p.act+'成与不成的依据都有，规则难下定论。',
      timing:lead+p.act+'眼下还没落实，关键看应期。'
    }[tendency];
    if(input.category==='existence'){
      answer={favorable:'依本卦看，所测对象实象较清楚，卦象偏有、偏真。',obstructed:'卦象偏有、偏真，但有遮蔽，眼下还看不清。',strained:'依本卦难见实形，需有新的生扶条件才好再看。',unfavorable:'依本卦看，所测对象难见实形，卦象偏无、偏虚。',mixed:'卦中虚实信号都有，眼下尚难分辨。',timing:'实象暂未显露，待空破等条件变化后再看。'}[tendency];
    }
    answer=answer.replace(/^([^\s])/,function(c){return c});
    // 关键理由：根基一句 + 最重的两条动变
    var rootItems=items.filter(function(i){return i.group==='root'&&i.weight!==0});
    var rootTone=R<=-3?'日月都不帮：':(R>=2?'日月扶持：':(R<0?'日月偏弱：':'日月平平：'));
    var reasons=[];
    if(rootItems.length)reasons.push({tone:R>=0?'support':'constraint',text:rootTone+rootItems.map(function(i){return i.text}).join('；')});
    else reasons.push({tone:'neutral',text:'日月对用神无明显生克（'+items.filter(function(i){return i.group==='root'}).map(function(i){return i.text}).join('；')+'）'});
    items.filter(function(i){return i.group!=='root'&&i.weight!==0}).sort(function(x,y){return Math.abs(y.weight)-Math.abs(x.weight)}).slice(0,2).forEach(function(i){reasons.push({tone:i.weight>0?'support':'constraint',text:i.text})});
    if(chain&&!reasons.some(function(r){return /连续相生/.test(r.text)}))reasons[reasons.length-1]={tone:'support',text:'原神与忌神同动：忌神生原神、原神生用神，连续相生'};
    if(reasons.length<2){var zero=items.filter(function(i){return i.group!=='root'})[0];reasons.push({tone:'neutral',text:zero?zero.text:'卦中没有能直接生克用神的动爻，以日月为主'})}
    // 应期线索
    var timing=[];
    if(R<0||focus.hidden){
      var helpers=BRANCHES.filter(function(b){return b===br||ELEMENTS[b]===el||GENERATES[ELEMENTS[b]]===el});
      timing.push('用神偏弱，多应在得生扶之日：逢'+helpers.join('、')+'日');
      var hours=nightHours(input.question);
      if(hours){var good=hours.filter(function(h){return helpers.indexOf(h)>=0});if(good.length)timing.push('问的是'+(p.time||'当天')+'，近应看时辰：'+good.map(function(h){return h+'时（'+HOURS[h]+'）'}).join('、'))}
    }else timing.push('用神有气，事多应在用神值日（逢'+br+'日）或合日（逢'+COMBINE[br]+'日）前后');
    (a.voidDetails||[]).filter(function(v){return v.target!=='用神'&&sources.some(function(x){return v.target.indexOf(x.lineLabel)===0})}).forEach(function(v){timing.push('原神'+v.target.replace(/\s+/g,'')+'逢旬空'+(v.status==='不为空'?'（'+v.notVoidReasons[0]+'，不影响生力），应期可参考：':'（'+v.status+'，生力待落实）：')+v.timing.replace(/^出空：[^；]*；/,''))});
    if(focusVoid&&focusVoid.status!=='不为空')timing.push('用神旬空：'+focusVoid.timing);
    if(monthBroken)timing.push('用神月破：出月，或逢'+br+'日填实、逢'+COMBINE[br]+'日相合之时');
    if(focus.hidden)timing.push('伏神待提拔：飞神被冲（逢'+CLASH[line.original.branch]+'日）或伏神值日（逢'+br+'日）');
    return {version:VERSION,tendency:tendency,label:label,rule:rule.id,ruleWhen:rule.when,ruleWhy:rule.why,answer:answer,reasons:reasons.slice(0,3),timing:timing.slice(0,3),items:items,scores:{root:R,move:M,total:T,positive:P,negative:N,rescue:rescue},focusName:name,disclaimer:'规则初断：只按传统纳甲规则把日月、动变、空破的先后轻重排出倾向，不是确定结果；可展开“为什么这么断”核对每一条。'};
  }
  return {version:VERSION,build:build,decisionTable:DECISION_TABLE,labels:LABELS,sources:SRC};
});
