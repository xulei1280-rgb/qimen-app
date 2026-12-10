(function (root) {
  'use strict';
  const assets = {
    locations: ['china-locations.js?v=20261122.1', 'ChinaLocations'],
    lunar: ['vendor/iztro/2.5.8/iztro.min.js', 'iztro'],
    records: ['record-alpha-index.js?v=20261207.2', 'RecordAlphaIndex'],
    baziShenSha: ['bazi-shensha.js?v=20261122.1', 'BaziShenSha'],
    baziEngine: ['bazi-engine.js?v=luck-20261128.19', 'BaziEngine'],
    qimenBazi: ['qimen-birth-link.js?v=20261207.1', 'QimenBirthLink'],
    baziVisuals: ['bazi-visuals.js?v=20261206.1', 'BaziVisuals'],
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
