(() => {
  const root = document.documentElement;
  function centerNavigation() {
    // Only the navigation compensates when a classic scrollbar reserves space.
    const width = window.innerWidth;
    const inset = `${(width - root.clientWidth) / 2}px`;
    if (root.style.getPropertyValue('--module-viewport-width') !== `${width}px`) {
      root.style.setProperty('--module-viewport-width', `${width}px`);
    }
    if (root.style.getPropertyValue('--module-scroll-inset') !== inset) {
      root.style.setProperty('--module-scroll-inset', inset);
    }
  }
  centerNavigation();
  const layout = new ResizeObserver(centerNavigation);
  layout.observe(root);
  layout.observe(document.body);
  new MutationObserver(centerNavigation).observe(root, { attributes: true, attributeFilter: ['class','style'] });
  window.addEventListener('resize', centerNavigation);

  // 3-step spotlight onboarding veil (desktop & mobile).
  // Auto-launches once on homepage first visit (2B); replayable anytime from any page footer.
  const GUIDE_KEY = 'qimen_guide_seen_v1';
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const STEPS = [
    {
      targets: ['index.html', 'liuyao.html'],
      title: '问具体一件事：奇门 · 六爻',
      body: '适合看合作、求职、感情进展或眼下的具体取舍。<b>同一件事只选一个起盘就行，不要既起奇门又起六爻。</b>',
      cta: '下一步',
    },
    {
      targets: ['bazi.html', 'ziwei.html'],
      title: '看个人命盘：八字 · 紫微',
      body: '适合看性格特点、整体格局与长期大运流年。两套体系各有侧重，可以分别看看对照。',
      cta: '下一步',
    },
    {
      targets: ['daily.html'],
      title: '每日节奏与复盘：日运',
      body: '结合你的出生档案，按天对照盘面变化并记下实际发生的事，方便长期复盘。',
      cta: '开始使用',
    },
  ];

  let tourEl = null;
  let stepIndex = 0;
  let lastTrigger = null;
  let restoreScrollY = null;

  function hasSeenGuide() {
    try { return localStorage.getItem(GUIDE_KEY) === '1'; } catch (_) { return true; }
  }
  function markGuideSeen() {
    try { localStorage.setItem(GUIDE_KEY, '1'); } catch (_) {}
  }

  function svgNode(tag, attrs) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, String(v));
    return el;
  }

  function clearLitLinks() {
    document.querySelectorAll('.appbar > .module-nav > a.sgt-lit').forEach(a => a.classList.remove('sgt-lit'));
  }

  function getTargetLinks(step) {
    return step.targets
      .map(href => document.querySelector(`.appbar > .module-nav > a[href="${href}"]`))
      .filter(Boolean);
  }

  function positionTour() {
    if (!tourEl) return;
    const step = STEPS[stepIndex];
    const links = getTargetLinks(step);
    const mask = tourEl.querySelector('#sgtMask');
    const rings = tourEl.querySelector('.sgt-rings');
    const card = tourEl.querySelector('.sgt-card');
    if (!mask || !rings || !card) return;

    mask.querySelectorAll('.sgt-hole').forEach(n => n.remove());
    rings.replaceChildren();

    const narrow = window.innerWidth <= 520;
    const padX = narrow ? 2 : 4;
    const padY = narrow ? 2 : 3;
    const rects = links.map(a => a.getBoundingClientRect()).filter(r => r.width > 0 && r.height > 0);

    for (const r of rects) {
      const x = Math.max(0, r.left - padX);
      const y = Math.max(0, r.top - padY);
      const w = r.width + padX * 2;
      const h = r.height + padY * 2;
      const rx = Math.round(h / 2);
      mask.appendChild(svgNode('rect', { class: 'sgt-hole', x, y, width: w, height: h, rx, ry: rx, fill: '#000' }));
      rings.appendChild(svgNode('rect', { class: 'sgt-ring', x, y, width: w, height: h, rx, ry: rx }));
    }

    const cardRect = card.getBoundingClientRect();
    const cardW = cardRect.width || Math.min(368, window.innerWidth - 24);
    const cardH = cardRect.height || 180;
    const minLeft = rects.length ? Math.min(...rects.map(r => r.left)) : window.innerWidth / 2;
    const maxRight = rects.length ? Math.max(...rects.map(r => r.right)) : window.innerWidth / 2;
    const maxBottom = rects.length ? Math.max(...rects.map(r => r.bottom)) : 80;
    const centerX = (minLeft + maxRight) / 2;

    const left = Math.max(12, Math.min(centerX - cardW / 2, window.innerWidth - cardW - 12));
    const top = Math.max(12, Math.min(maxBottom + 16, window.innerHeight - cardH - 12));
    const arrowX = Math.max(24, Math.min(centerX - left, cardW - 24));

    card.style.left = `${Math.round(left)}px`;
    card.style.top = `${Math.round(top)}px`;
    card.style.setProperty('--sgt-arrow-x', `${Math.round(arrowX)}px`);
  }

  function renderStep() {
    if (!tourEl) return;
    const step = STEPS[stepIndex];
    clearLitLinks();
    getTargetLinks(step).forEach(a => a.classList.add('sgt-lit'));

    tourEl.dataset.step = String(stepIndex + 1);
    tourEl.querySelector('.sgt-step').textContent = `第 ${stepIndex + 1} 步 · 共 ${STEPS.length} 步`;
    tourEl.querySelectorAll('.sgt-dots i').forEach((dot, i) => dot.classList.toggle('is-on', i === stepIndex));
    tourEl.querySelector('.sgt-title').textContent = step.title;
    tourEl.querySelector('.sgt-body').innerHTML = step.body;
    const nextBtn = tourEl.querySelector('.sgt-next');
    nextBtn.textContent = step.cta;
    const hint = tourEl.querySelector('.sgt-hint');
    hint.textContent = stepIndex < STEPS.length - 1 ? '点页面任意处继续' : '点任意处开始使用';

    positionTour();
  }

  function blockTourScroll(event) {
    if (!tourEl) return;
    event.preventDefault();
  }

  function pinTourScroll() {
    if (!tourEl) return;
    if (window.scrollY !== 0 || window.scrollX !== 0) {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    }
    positionTour();
  }

  function onTourKeydown(event) {
    if (!tourEl) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      closeTour();
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      advanceTour();
    } else if (event.key === 'ArrowLeft' && stepIndex > 0) {
      event.preventDefault();
      stepIndex -= 1;
      renderStep();
    } else if (event.key === 'Tab') {
      const focusables = [tourEl.querySelector('.sgt-skip'), tourEl.querySelector('.sgt-next')].filter(Boolean);
      if (focusables.length === 2) {
        event.preventDefault();
        const nextFocus = document.activeElement === focusables[0] ? focusables[1] : focusables[0];
        nextFocus.focus({ preventScroll: true });
      }
    } else if (event.key === 'PageDown' || event.key === 'PageUp' || event.key === 'Home' || event.key === 'End' || event.key === 'ArrowDown' || event.key === 'ArrowUp' || (event.key === ' ' && !event.target?.closest?.('#siteGuideTour button'))) {
      event.preventDefault();
    }
  }

  function closeTour() {
    if (!tourEl) return;
    markGuideSeen();
    clearLitLinks();
    root.classList.remove('sgt-lock');
    window.removeEventListener('resize', positionTour);
    window.removeEventListener('scroll', pinTourScroll, true);
    window.removeEventListener('wheel', blockTourScroll, true);
    window.removeEventListener('touchmove', blockTourScroll, true);
    document.removeEventListener('keydown', onTourKeydown, true);
    tourEl.remove();
    tourEl = null;

    const y = restoreScrollY;
    const trigger = lastTrigger;
    restoreScrollY = null;
    lastTrigger = null;
    if (typeof y === 'number' && y > 0) {
      window.scrollTo({ top: y, behavior: 'instant' });
    }
    if (trigger && trigger.isConnected) {
      try { trigger.focus({ preventScroll: true }); } catch (_) {}
    }
  }

  function advanceTour() {
    if (!tourEl) return;
    if (stepIndex < STEPS.length - 1) {
      stepIndex += 1;
      renderStep();
    } else {
      closeTour();
    }
  }

  function openTour(opts) {
    if (tourEl) return;
    if (!document.querySelector('.appbar > .module-nav > a')) return;
    lastTrigger = opts?.trigger || null;
    restoreScrollY = opts?.restoreScroll ? window.scrollY : null;
    if (window.scrollY > 0 || window.scrollX > 0) window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    root.classList.add('sgt-lock');
    centerNavigation();
    stepIndex = 0;

    const el = document.createElement('div');
    el.id = 'siteGuideTour';
    el.className = 'sgt-root';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-labelledby', 'sgtTitle');
    el.innerHTML =
      '<svg class="sgt-veil" aria-hidden="true">' +
        '<defs><mask id="sgtMask"><rect width="100%" height="100%" fill="#fff"/></mask></defs>' +
        '<rect class="sgt-dim" width="100%" height="100%" mask="url(#sgtMask)"/>' +
        '<g class="sgt-rings"></g>' +
      '</svg>' +
      '<div class="sgt-card">' +
        '<span class="sgt-arrow" aria-hidden="true"></span>' +
        '<div class="sgt-top">' +
          '<span class="sgt-meta"><span class="sgt-step"></span><span class="sgt-dots" aria-hidden="true"><i></i><i></i><i></i></span></span>' +
          '<button type="button" class="sgt-skip">跳过</button>' +
        '</div>' +
        '<h2 id="sgtTitle" class="sgt-title"></h2>' +
        '<p class="sgt-body"></p>' +
        '<div class="sgt-foot">' +
          '<span class="sgt-hint"></span>' +
          '<button type="button" class="sgt-next"></button>' +
        '</div>' +
      '</div>';

    el.addEventListener('click', event => {
      if (event.target.closest('.sgt-skip')) {
        closeTour();
        return;
      }
      if (event.target.closest('.sgt-next')) {
        advanceTour();
        return;
      }
      if (event.target.closest('.sgt-card')) return;
      advanceTour();
    });

    document.body.appendChild(el);
    tourEl = el;
    renderStep();
    window.addEventListener('resize', positionTour);
    window.addEventListener('scroll', pinTourScroll, true);
    window.addEventListener('wheel', blockTourScroll, { passive: false, capture: true });
    window.addEventListener('touchmove', blockTourScroll, { passive: false, capture: true });
    document.addEventListener('keydown', onTourKeydown, true);

    const nextBtn = el.querySelector('.sgt-next');
    if (nextBtn) {
      try { nextBtn.focus({ preventScroll: true }); } catch (_) {}
    }
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => { if (tourEl) positionTour(); });
    }
  }

  document.addEventListener('click', event => {
    const trigger = event.target.closest('[data-guide-open]');
    if (!trigger) return;
    event.preventDefault();
    openTour({ trigger, restoreScroll: true });
  });

  // 2B: auto-show once on homepage first visit only.
  const pageName = (location.pathname.split('/').pop() || '').toLowerCase();
  if ((pageName === '' || pageName === 'index.html') && !hasSeenGuide()) {
    const startAuto = () => requestAnimationFrame(() => {
      if (!hasSeenGuide()) openTour({ restoreScroll: false });
    });
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startAuto, { once: true });
    else startAuto();
  }

  window.SiteGuideTour = { open: openTour, close: closeTour, advance: advanceTour };
})();
;
/* 术数研习 · 共用视觉动效基础（premium-base.js）
 * 八字页与奇门页共用：减弱动效检测、题头罗盘与题签、标签滑块、数字滚动、
 * 滚动揭示、入场动画、折叠面板平滑展开。只做展示，不读写任何排盘数据。
 * 暴露 window.PremiumUI 供各页的 *-premium.js 调用。 */
(function(){
  'use strict';
  if(window.PremiumUI)return;
  var doc=document,root=doc.documentElement;
  var reduceQuery=window.matchMedia?window.matchMedia('(prefers-reduced-motion: reduce)'):null;
  function motionOK(){return !(reduceQuery&&reduceQuery.matches)}
  function syncMotionClass(){root.classList.toggle('pm-motion',motionOK())}
  syncMotionClass();
  if(reduceQuery){
    if(reduceQuery.addEventListener)reduceQuery.addEventListener('change',syncMotionClass);
    else if(reduceQuery.addListener)reduceQuery.addListener(syncMotionClass);
  }
  root.classList.add('pm-js');

  var STEMS='甲乙丙丁戊己庚辛壬癸',BRANCHES='子丑寅卯辰巳午未申酉戌亥';
  var raf=window.requestAnimationFrame?window.requestAnimationFrame.bind(window):function(fn){return setTimeout(fn,16)};
  function each(list,fn){Array.prototype.forEach.call(list||[],fn)}

  /* ---------- 题头：罗盘与题签 ---------- */
  function ringText(chars,r,size,offsetDeg){
    var out='',n=chars.length;
    for(var i=0;i<n;i++){
      var a=(i/n)*360+(offsetDeg||0),rad=(a-90)*Math.PI/180;
      var x=(200+r*Math.cos(rad)).toFixed(1),y=(200+r*Math.sin(rad)).toFixed(1);
      out+='<text x="'+x+'" y="'+y+'" font-size="'+size+'" text-anchor="middle" dominant-baseline="central" transform="rotate('+a.toFixed(1)+' '+x+' '+y+')">'+chars.charAt(i)+'</text>';
    }
    return out;
  }
  function ticks(count,r1,r2,width){
    var out='';
    for(var i=0;i<count;i++){
      var rad=(i/count)*2*Math.PI;
      out+='<line x1="'+(200+r1*Math.cos(rad)).toFixed(1)+'" y1="'+(200+r1*Math.sin(rad)).toFixed(1)+'" x2="'+(200+r2*Math.cos(rad)).toFixed(1)+'" y2="'+(200+r2*Math.sin(rad)).toFixed(1)+'" stroke="currentColor" stroke-width="'+width+'"/>';
    }
    return out;
  }
  /* opts: {seal:'命', eyebrow:'四柱 · 十神 · 岁运', outer:'子丑…', inner:'甲乙…'} */
  function decorateHero(opts){
    opts=opts||{};
    var top=doc.querySelector('.top');
    if(!top||top.querySelector('.pm-hero-ring'))return;
    var ring=doc.createElement('div');
    ring.className='pm-hero-ring';
    ring.setAttribute('aria-hidden','true');
    ring.innerHTML='<svg viewBox="0 0 400 400" fill="none">'+
      '<g class="pm-ring-outer">'+
        '<circle cx="200" cy="200" r="196" stroke="currentColor" stroke-width=".6"/>'+
        '<circle cx="200" cy="200" r="186" stroke="currentColor" stroke-width=".4" stroke-dasharray="1 5"/>'+
        ticks(72,186,192,.5)+
        ringText(opts.outer||BRANCHES,166,17,0)+
        '<circle cx="200" cy="200" r="146" stroke="currentColor" stroke-width=".5"/>'+
      '</g>'+
      '<g class="pm-ring-inner">'+
        ringText(opts.inner||STEMS,126,14,18)+
        '<circle cx="200" cy="200" r="106" stroke="currentColor" stroke-width=".4"/>'+
        ticks(24,96,106,.5)+
        '<circle cx="200" cy="200" r="70" stroke="currentColor" stroke-width=".5" stroke-dasharray="2 4"/>'+
        (opts.centerSvg||'<path d="M200 130a35 35 0 0 1 0 70a35 35 0 0 0 0 70a70 70 0 0 1 0-140z" fill="currentColor" fill-opacity=".14" stroke="currentColor" stroke-width=".5"/>')+
      '</g></svg>';
    top.appendChild(ring);
    var titleWrap=top.querySelector('.page-intro > div');
    var h1=titleWrap&&titleWrap.querySelector('h1');
    if(h1&&!titleWrap.querySelector('.pm-eyebrow')&&opts.seal){
      var eyebrow=doc.createElement('div');
      eyebrow.className='pm-eyebrow';
      eyebrow.setAttribute('aria-hidden','true');
      eyebrow.innerHTML='<span class="pm-seal">'+opts.seal+'</span><span>'+(opts.eyebrow||'')+'</span>';
      titleWrap.insertBefore(eyebrow,h1);
    }
  }

  /* ---------- 标签滑块：返回 {place, instant} ---------- */
  function tabInk(tabsSelector,activeSelector){
    activeSelector=activeSelector||'button.active';
    function place(){
      var tabs=doc.querySelector(tabsSelector);
      if(!tabs)return;
      var ink=tabs.querySelector('.pm-tab-ink');
      if(!ink){
        ink=doc.createElement('span');
        ink.className='pm-tab-ink';
        ink.setAttribute('aria-hidden','true');
        tabs.insertBefore(ink,tabs.firstChild);
        tabs.classList.add('pm-has-ink');
      }
      var active=tabs.querySelector(activeSelector);
      if(!active||!active.offsetWidth){ink.style.opacity='0';return}
      ink.style.width=active.offsetWidth+'px';
      ink.style.height=active.offsetHeight+'px';
      ink.style.transform='translate('+active.offsetLeft+'px,'+active.offsetTop+'px)';
      ink.style.opacity='1';
      if(!ink.classList.contains('pm-ready'))raf(function(){raf(function(){ink.classList.add('pm-ready')})});
    }
    function instant(){
      var ink=doc.querySelector(tabsSelector+' .pm-tab-ink');
      if(ink)ink.classList.remove('pm-ready');
      place();
    }
    return {place:place,instant:instant};
  }

  /* ---------- 数字滚动 ---------- */
  function countUp(el,duration){
    var finalText=el.textContent;
    var target=parseFloat(finalText);
    if(!isFinite(target)||!/^\s*-?\d+(\.\d+)?\s*$/.test(finalText))return;
    var decimals=(finalText.trim().split('.')[1]||'').length,start=null;
    el.textContent=(0).toFixed(decimals);
    function step(ts){
      if(start===null)start=ts;
      var p=Math.min(1,(ts-start)/duration),eased=1-Math.pow(1-p,3);
      if(p<1){el.textContent=(target*eased).toFixed(decimals);raf(step)}
      else el.textContent=finalText;
    }
    raf(step);
  }

  /* ---------- 滚动揭示 ---------- */
  var revealObserver=('IntersectionObserver' in window)?new IntersectionObserver(function(entries){
    var batch=0;
    entries.forEach(function(entry){
      if(!entry.isIntersecting)return;
      var el=entry.target;
      el.style.setProperty('--pm-i',String(Math.min(batch++,6)));
      el.classList.add('pm-in');
      revealObserver.unobserve(el);
    });
  },{rootMargin:'0px 0px -6% 0px',threshold:.06}):null;
  function setupReveal(scope,selector){
    if(!revealObserver||!motionOK()||!scope)return;
    each(scope.querySelectorAll(selector),function(el){
      el.classList.add('pm-reveal');
      revealObserver.observe(el);
    });
  }

  function enter(el,index){
    if(!el)return;
    el.style.setProperty('--pm-i',String(index));
    el.classList.remove('pm-enter');
    void el.offsetWidth;
    el.classList.add('pm-enter');
  }
  function replay(el,cls){
    if(!el)return;
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
  }

  /* ---------- 折叠面板平滑展开/收起 ---------- */
  var smoothSelectors=[];
  function closedHeight(det,summary){
    var cs=getComputedStyle(det),ss=getComputedStyle(summary);
    return summary.getBoundingClientRect().height+
      (parseFloat(ss.marginTop)||0)+(parseFloat(ss.marginBottom)||0)+
      (parseFloat(cs.paddingTop)||0)+(parseFloat(cs.paddingBottom)||0)+
      (parseFloat(cs.borderTopWidth)||0)+(parseFloat(cs.borderBottomWidth)||0);
  }
  function animateDetails(det,summary){
    if(det._pmAnim){det._pmAnim.cancel();det._pmAnim=null}
    var opening=!det.open;
    var from=det.getBoundingClientRect().height;
    if(opening)det.open=true;
    var to=opening?det.getBoundingClientRect().height:closedHeight(det,summary);
    if(Math.abs(to-from)<2){if(!opening)det.open=false;return}
    det.style.overflow='hidden';
    var anim=det.animate([{height:from+'px'},{height:to+'px'}],{duration:Math.round(Math.min(560,240+Math.abs(to-from)*.35)),easing:'cubic-bezier(.22,1,.36,1)'});
    det._pmAnim=anim;
    function done(){det.style.overflow='';if(det._pmAnim===anim)det._pmAnim=null}
    anim.onfinish=function(){if(!opening)det.open=false;done()};
    anim.oncancel=done;
  }
  doc.addEventListener('click',function(event){
    if(event.defaultPrevented||!motionOK()||!smoothSelectors.length)return;
    var target=event.target;
    var summary=target&&target.closest?target.closest('summary'):null;
    if(!summary)return;
    var det=summary.parentElement;
    if(!det||det.tagName!=='DETAILS'||!det.matches(smoothSelectors.join(',')))return;
    var interactive=target.closest('button,a,input,select,textarea,label');
    if(interactive&&summary.contains(interactive))return;
    if(typeof det.animate!=='function')return;
    event.preventDefault();
    animateDetails(det,summary);
  });
  function smoothDetails(selector){if(selector&&smoothSelectors.indexOf(selector)<0)smoothSelectors.push(selector)}

  function ready(fn){if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',fn);else fn()}

  window.PremiumUI={
    motionOK:motionOK,raf:raf,each:each,ready:ready,
    decorateHero:decorateHero,tabInk:tabInk,countUp:countUp,
    setupReveal:setupReveal,enter:enter,replay:replay,smoothDetails:smoothDetails
  };
})();
