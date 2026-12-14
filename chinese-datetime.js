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

    if ((hasDate && (!yearEl || !monthEl || !dayEl)) || (hasTime && (!hourEl || !minuteEl))) {
      const frag = document.createDocumentFragment();
      if (hasDate) {
        yearEl = document.createElement('input');
        yearEl.type = 'number'; yearEl.className = 'cn-dt-year';
        yearEl.min = '1900'; yearEl.max = '2100'; yearEl.inputMode = 'numeric';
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
      fillSelect(monthEl, 1, 12, n => n + '月', allowEmpty, '月');
      fillSelect(dayEl, 1, 31, n => n + '日', allowEmpty, '日');
    }
    if (hasTime) {
      fillSelect(hourEl, 0, 23, n => pad(n) + '时', allowEmpty, '时');
      fillSelect(minuteEl, 0, 59, n => pad(n) + '分', allowEmpty, '分');
    }

    const minYear = Number(yearEl?.min) || 1900;
    const maxYear = Number(yearEl?.max) || 2100;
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

  function mountAll(scope) {
    const rootNode = scope || document;
    const nodes = rootNode.querySelectorAll('[data-cn-dt]');
    nodes.forEach(node => bind(node));
  }

  root.ChineseDateTime = { bind, mountAll, parseCanonical, formatCanonical, daysInMonth };
})(typeof globalThis !== 'undefined' ? globalThis : this);
