'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { chromium, launchOptions, url } = require('./check-playwright-env.cjs');
globalThis.self = globalThis;
const ziweiEngine = require('../ziwei-engine.js');
delete globalThis.self;
const { locations } = require('../china-locations.js');

const calendar = vm.createContext({});
for (const path of ['qimen.js', 'birth-time.js', 'bazi-shensha.js', 'bazi-engine.js']) {
  vm.runInContext(fs.readFileSync(path, 'utf8'), calendar);
}
const baziEngine = calendar.BaziEngine;
const kunming = locations.find(place => place.name === '云南省 昆明市');
const urumqi = locations.find(place => place.name === '新疆维吾尔自治区 乌鲁木齐市');
const names = ['Alice', '白甲', '程乙', '单丙', '林丁', '王戊', '张己', '曾庚'];
const when = '2026-12-07T00:00:00.000Z';
const baziKey = 'bazi_records', ziweiKey = 'ziwei_records_v1', lyKey = 'liuyao_records_v1';
const recentKey = 'bazi_recent_birth_location_v1';
const draftKey = 'ziwei_to_bazi_birth_draft_v1';

function baziRow(id, name, input, flags = {}) {
  const time = baziEngine.buildBirthTime(input, flags.location, flags.trueSolar === true, false);
  time.calendarType = 'solar';
  time.sourceDate = { year: input.year, month: input.month, day: input.day };
  if (flags.unknown) time.timeUnknown = true;
  return { id, name: name || '未命名', createdAt: when, bazi: baziEngine.createBaziProfile({ person: name, gender: '女', time }),
    aiHistory: [{ question: '从源八字保留的问答', answer: '八字记录独立' }] };
}
function ziweiRow(id, name, date, time, flags = {}) {
  const natalSnapshot = ziweiEngine.buildNatal({ calendarType: 'solar', date, time, gender: 'female', timeBasis: 'beijing' });
  return { schemaVersion: 1, id, title: name, createdAt: when, updatedAt: when, natalSnapshot, currentHoroscope: null, aiHistory: [],
    localBirthData: { personLabel: name, solarDate: date, birthTime: time, gender: 'female', calendarType: 'solar',
      timeBasis: flags.trueSolar ? 'trueSolar' : 'beijing', useDaylightSaving: false, location: flags.location || null } };
}
function seed() {
  return {
    [baziKey]: [
      ...names.map((name,i)=>baziRow('bazi-'+i,name,{year:1992,month:5,day:i+1,hour:8,minute:20})),
      baziRow('unknown','立春未知',{year:2026,month:2,day:4,hour:12,minute:0},{unknown:true}),
      baziRow('unknown-next','立春次日',{year:2026,month:2,day:5,hour:12,minute:0},{unknown:true}),
      baziRow('cross-shift','跨时辰',{year:2024,month:6,day:1,hour:1,minute:10},{trueSolar:true,location:urumqi}),
      baziRow('match','同一人物',{year:1993,month:7,day:14,hour:8,minute:20}),
    ],
    [ziweiKey]: [
      ziweiRow('match','同一人物','1993-07-14','08:20'),
      ziweiRow('foreign-ziwei','紫微原档','1994-08-15','08:20'),
      ziweiRow('need-place','缺地点旧档','1994-08-15','08:20',{trueSolar:true}),
    ],
    [recentKey]: kunming,
  };
}
const visible = locator => locator.waitFor({ state: 'visible' });
const hidden = locator => locator.waitFor({ state: 'hidden' });
const raw = (page,key) => page.evaluate(key=>localStorage.getItem(key),key);
const overflow = page => page.evaluate(()=>document.documentElement.scrollWidth - innerWidth);
async function fits(page, label) { assert((await overflow(page)) <= 1, label+' page has horizontal overflow'); }
async function capture(locator, name) {
  if (!process.env.REFINE_SCREENSHOT_DIR) return;
  await locator.screenshot({path:path.join(process.env.REFINE_SCREENSHOT_DIR,name+'.png'),animations:'disabled'});
}
async function paint(page) {
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
}

async function indexFlow(context,page,width,listId,sortId,searchId) {
  const sort = page.locator(sortId);
  const alpha = sort.locator('[data-record-alpha]');
  const time = sort.locator('[data-record-time]');
  const rail = page.locator(listId+' + .record-alpha-rail');
  const list = page.locator(listId);
  await visible(time);
  assert.equal(await sort.locator('button').count(),2);
  assert.equal(await time.textContent(),'保存时间 ↓');
  await time.click();
  assert.equal(await time.textContent(),'保存时间 ↑');
  await alpha.click();
  await visible(rail);
  const a = rail.locator('[data-letter="A"]'), z = rail.locator('[data-letter="Z"]');
  assert.equal(await rail.locator('[data-letter="F"]').isDisabled(),true);
  if (width === 1440) {
    await a.focus();
    await page.keyboard.press('Enter');
    assert(await list.locator('[data-alpha-heading="A"]').evaluate(node=>node===document.activeElement));
    await z.click();
  } else {
    await a.scrollIntoViewIfNeeded();
    const cdp = await context.newCDPSession(page);
    const point = box => ({ x:Math.round(box.x+box.width/2), y:Math.round(box.y+box.height/2) });
    try {
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point(await a.boundingBox())]});
      await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[point(await z.boundingBox())]});
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    } finally { await cdp.detach(); }
  }
  assert.match(await rail.locator('..').locator('.record-alpha-status').textContent(),/已跳到 Z/);
  await page.locator(searchId).fill('Alice');
  await hidden(rail);
  await visible(list.locator('[data-alpha-heading="A"]'));
  await page.locator(searchId).fill('');
  await visible(rail);
  await fits(page,listId);
}

async function baziFlow(context,page,width) {
  await page.goto(url('bazi.html'));
  const source = await raw(page,ziweiKey), recent = await raw(page,recentKey);
  const history = page.locator('[data-home-view="history"]');
  await history.click();
  assert.equal(await page.locator('[data-record-id="match"][data-bazi-record-action="bring"]').count(),0);
  await indexFlow(context,page,width,'#historyList','#baziHistorySort','#baziHistorySearch');
  await page.locator('[data-record-id="need-place"][data-bazi-record-action="bring"]').click();
  await visible(page.locator('#locationSearch'));
  assert.equal(await page.locator('#personName').inputValue(),'缺地点旧档');
  assert.equal(await page.locator('#resultArea').isVisible(),false);
  await history.click();
  await page.locator('[data-record-id="foreign-ziwei"][data-bazi-record-action="bring"]').click();
  await visible(page.locator('#resultArea'));
  assert.match(await page.locator('.result-heading').textContent(),/紫微原档/);
  assert.equal(await raw(page,ziweiKey),source);
  assert.equal(await raw(page,recentKey),recent);
  const saved = JSON.parse(await raw(page,baziKey));
  assert.equal(saved.filter(item=>item.bazi.person==='紫微原档').length,1);
  assert.deepEqual(saved.find(item=>item.bazi.person==='紫微原档').originBirthRef,{sourceModule:'ziwei',sourceId:'foreign-ziwei'});
  await history.click();
  assert.equal(await page.locator('[data-record-id="foreign-ziwei"][data-bazi-record-action="bring"]').count(),0);
  const newId = saved.find(item=>item.bazi.person==='紫微原档').id;
  page.once('dialog',dialog=>dialog.accept());
  await page.locator('[data-bazi-record-action="delete"][data-record-id="'+newId+'"]').click();
  await visible(page.locator('[data-record-id="foreign-ziwei"][data-bazi-record-action="bring"]'));
  await fits(page,'Bazi');
}

async function ziweiFlow(context,page,width) {
  await page.goto(url('ziwei.html'));
  const source = await raw(page,baziKey);
  const form = page.locator('#birthForm'), tabs = page.locator('#zwHomeTabs');
  await visible(tabs);
  assert.equal(await page.locator('#recordList').count(),1);
  assert.equal(await page.locator('#recordList').isVisible(),false);
  assert.equal(await page.locator('#emptyState').isVisible(),false);
  assert(await page.locator('input[name="timeBasis"][value="beijing"]').isChecked());
  await hidden(page.locator('#locationTrigger'));
  await page.locator('input[name="timeBasis"][value="trueSolar"]').check();
  await form.locator('button[type="submit"]').click();
  assert(await page.locator('#locationSearch').evaluate(node=>node===document.activeElement));
  await visible(page.locator('#zwRecentLocation'));
  await page.locator('#zwRecentLocation').click();
  assert.match(await page.locator('#birthLocationDisplay').textContent(),/昆明/);
  const recent = await raw(page,recentKey);
  await page.locator('#zwHomeSaved').click();
  await indexFlow(context,page,width,'#recordList','#ziweiRecordSort','#recordSearch');
  assert.equal(await page.locator('[data-bring-birth="match"]').count(),0);
  page.once('dialog',dialog=>dialog.accept());
  await page.locator('[data-bring-birth="cross-shift"]').click();
  await visible(page.locator('#timeConfirmDialog'));
  assert.equal(await raw(page,recentKey),recent);
  await page.locator('#cancelTimeShift').click();
  await hidden(page.locator('#timeConfirmDialog'));
  await page.locator('#zwHomeSaved').click();
  await page.locator('[data-bring-birth="bazi-0"]').click();
  await visible(page.locator('#zwTabs'));
  assert.match(await page.locator('#entrySummaryText').textContent(),/Alice/);
  assert(JSON.parse(await raw(page,ziweiKey)).some(item=>item.originBirthRef?.sourceModule==='bazi'&&item.originBirthRef.sourceId==='bazi-0'));
  await page.locator('[data-zw-tab="records"]').click();
  assert.equal(await page.locator('#recordList').count(),1);
  await visible(page.locator('#recordList'));
  await page.locator('[data-zw-tab="natal"]').click();
  assert.equal(await page.locator('.zw-secondary-stars').count(),1);
  assert.equal(await page.locator('.zw-secondary-stars').evaluate(node=>node.open),false);
  await page.locator('#newBirth').click();
  assert(await page.locator('input[name="timeBasis"][value="beijing"]').isChecked());
  await page.locator('#zwHomeSaved').click();
  await page.locator('[data-bring-birth="unknown"]').click();
  assert.equal(await page.locator('#personLabel').inputValue(),'立春未知');
  assert(await page.locator('#birthHour').isDisabled());
  assert(await page.locator('#zwBuildBirth').isDisabled());
  const beforeSubmit = await raw(page,ziweiKey);
  await form.evaluate(current=>current.requestSubmit());
  await hidden(page.locator('#zwTabs'));
  assert.equal(await raw(page,ziweiKey),beforeSubmit);
  assert.equal(await raw(page,baziKey),source);
  assert.equal(await raw(page,recentKey),recent);
  await fits(page,'Ziwei');
  await Promise.all([page.waitForURL('**/bazi.html'),page.locator('#zwToBazi').click()]);
  assert.equal(await page.locator('#personName').inputValue(),'立春未知');
  assert(await page.locator('#birthTimeUnknown').isChecked());
  assert.equal(await page.evaluate(key=>sessionStorage.getItem(key),draftKey),null);
  assert.equal(await raw(page,baziKey),source);
  await page.reload();
  assert.equal(await page.locator('#personName').inputValue(),'');
  assert.equal(await page.locator('#birthTimeUnknown').isChecked(),false);
}

async function ziweiWheel(page) {
  for (const mode of ['Clear','Pro']) {
    await page.locator('#density'+mode).click();
    const viewport=page.locator('#chartViewport');
    assert.deepEqual(await viewport.evaluate(node=>{
      const css=getComputedStyle(node);
      return [css.overflowY,css.overscrollBehaviorY];
    }),['visible','auto']);
    await paint(page);
    for (const delta of [420,-420]) {
      const grid=page.locator('#chartGrid');
      await grid.evaluate(grid=>{
        const rect=grid.getBoundingClientRect();
        const center=rect.top+scrollY+rect.height/2;
        const limit=document.scrollingElement.scrollHeight-innerHeight;
        const top=Math.max(80,Math.min(limit-80,center-innerHeight/2));
        window.scrollTo({top,behavior:'instant'});
      });
      await paint(page);
      const cursor=await grid.evaluate(grid=>{
        const rect=grid.getBoundingClientRect();
        return {x:rect.left+rect.width/2,y:rect.top+rect.height/2,yBefore:scrollY,maxScroll:document.scrollingElement.scrollHeight-innerHeight};
      });
      const {x,y,yBefore}=cursor;
      assert(await page.evaluate(({x,y})=>Boolean(document.elementFromPoint(x,y)?.closest('#chartGrid')),{x,y}));
      assert(delta>0?cursor.maxScroll-yBefore>1:yBefore>1,`${mode} scroll setup ${delta}: ${JSON.stringify(cursor)}`);
      await page.mouse.move(x,y);
      await page.evaluate(()=>{
        window.wheelScrollDone=false;
        document.addEventListener('scrollend',()=>{window.wheelScrollDone=true},{once:true});
      });
      await page.mouse.wheel(0,delta);
      await page.waitForFunction(({yBefore,delta})=>window.wheelScrollDone&&(window.scrollY-yBefore)*Math.sign(delta)>0,{yBefore,delta},{timeout:5000});
      assert.equal(await viewport.evaluate(node=>node.scrollTop),0);
    }
  }
}

async function ziweiRefinement(browser) {
  const context=await browser.newContext({viewport:{width:1440,height:1000},reducedMotion:'reduce',timezoneId:'Asia/Shanghai'});
  try {
    const page=await context.newPage(), errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await context.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
    await page.goto(url('ziwei.html'));
    const birth=page.locator('#zwHomeBirth'), saved=page.locator('#zwHomeSaved');
    const card=page.locator('#entryCard'), form=page.locator('#birthForm'), guide=page.locator('.zw-entry-guide');
    const location=page.locator('#locationTrigger'), coord=page.locator('#birthLocationCoord');
    const trueSolar=page.locator('input[name="timeBasis"][value="trueSolar"]');
    const beijing=page.locator('input[name="timeBasis"][value="beijing"]');
    const help=page.locator('#zwSolarHelp');
    assert.equal((await birth.innerText()).trim(),'紫微排盘');
    assert.equal(await birth.evaluate(node=>getComputedStyle(node).backgroundColor),'rgba(0, 0, 0, 0)');
    await birth.focus();
    await page.keyboard.press('ArrowRight');
    await visible(page.locator('#zwHomeRecords'));
    assert(await saved.evaluate(node=>node===document.activeElement));
    assert.equal(await saved.evaluate(node=>getComputedStyle(node).backgroundColor),'rgba(0, 0, 0, 0)');
    assert.equal(await page.locator('#recordList').count(),1);
    assert.equal(Math.round((await page.locator('#zwHomeRecords').boundingBox()).width),1048);
    await page.keyboard.press('ArrowLeft');
    await visible(card);
    for (const width of [1440,850,760,680,390,320]) {
      await page.setViewportSize({width,height:1000});
      await visible(guide);
      const [cardBox,tabsBox,formBox,guideBox]=await Promise.all([card,page.locator('#zwHomeTabs'),form,guide].map(node=>node.boundingBox()));
      assert(cardBox.width<=1048.5 && Math.abs(tabsBox.width-cardBox.width)<1);
      if(width>800){
        assert(guideBox.x>=formBox.x+formBox.width);
        assert(Math.abs(guideBox.width-250)<1.5);
      }else assert(guideBox.y>=formBox.y+formBox.height);
      assert.equal(await guide.locator('ol').evaluate(node=>getComputedStyle(node).gridTemplateColumns.split(' ').length),width>520&&width<=800?3:1);
      await hidden(location);
      await hidden(coord);
      await hidden(page.locator('#resetBirth'));
      await hidden(page.locator('#inputState'));
      const primary=await page.locator('#zwBuildBirth').boundingBox();
      const actions=await page.locator('#zwBirthActions').boundingBox();
      assert(primary.height>=54 && Math.abs(primary.width-actions.width)<1,`Ziwei primary at ${width}px: ${JSON.stringify({primary,actions})}`);
      assert(await page.evaluate(()=>{
        const row=document.querySelector('#zwTimeOptions');
        const nodes=[row.querySelector('.zw-time-label'),row.querySelector('[value=beijing]'),row.querySelector('[value=trueSolar]'),document.querySelector('#zwSolarHelp'),
          row.querySelector('#useDaylightSaving'),row.querySelector('[data-zw-term="夏令时"]'),
          row.querySelector('#autoSaveBuild')];
        if(nodes.some(node=>!node)||!nodes.slice(1).every((node,i)=>nodes[i].compareDocumentPosition(node)&Node.DOCUMENT_POSITION_FOLLOWING))return false;
        const label=document.querySelector('#zwSolarOption label').getBoundingClientRect(),help=nodes[3].getBoundingClientRect();
        return help.left>=label.right-.5 && help.left-label.right<10 &&
          Math.abs((label.top+label.bottom)-(help.top+help.bottom))<3 &&
          !document.querySelector('#zwTimeLegend button');
      }));
      await fits(page,'Ziwei home '+width);
      await capture(card,'ziwei-home-'+width);
    }
    await page.locator('#birthYear').fill('1990');
    await page.locator('#birthYear').press('Tab');
    await page.locator('#birthMonth').selectOption('6');
    assert(await page.locator('#useDaylightSaving').isEnabled());
    await trueSolar.check();
    await visible(location);
    assert.match(await location.innerText(),/请选择出生地.*编辑/s);
    await trueSolar.focus();
    for(const selector of ['#zwSolarHelp','#useDaylightSaving','[data-zw-term="夏令时"]','#autoSaveBuild']){
      await page.keyboard.press('Tab');
      assert(await page.locator(selector).evaluate(node=>node===document.activeElement),selector);
    }
    for(const term of [help,page.locator('[data-zw-term="夏令时"]')]){
      await term.click();
      await visible(page.locator('#zwTermPopTitle'));
      await page.keyboard.press('Escape');
      await hidden(page.locator('#zwTermPopTitle'));
      assert(await term.evaluate(node=>node===document.activeElement));
    }
    await page.locator('#personLabel').fill('精修验证');
    await hidden(page.locator('#resetBirth'));
    await hidden(page.locator('#inputState'));
    await location.click();
    await page.locator('#locationSearch').fill('昆明');
    await page.locator('#locationList button').filter({hasText:'昆明市'}).first().click();
    assert.match(await location.innerText(),/昆明.*编辑/s);
    await visible(coord);
    await page.setViewportSize({width:1440,height:1000});
    await beijing.check();
    await hidden(location);
    await page.locator('#zwBuildBirth').click();
    await visible(page.locator('#zwTabs'));
    assert((await card.boundingBox()).width>1048);
    await page.locator('#entryEdit').click();
    assert((await card.boundingBox()).width>1048);
    await visible(page.locator('#resetBirth'));
    await visible(page.locator('#inputState'));
    assert.match(await page.locator('#zwBuildBirth').innerText(),/更新并保存当前命盘/);
    assert(await help.evaluate(node=>node.parentElement.id==='zwTimeLegend'));
    assert(await page.locator('#zwSaveChoice').evaluate(node=>node.parentElement.id==='zwBirthActions'));
    await capture(card,'ziwei-result-edit-1440');
    await ziweiWheel(page);
    await page.locator('#zwDictBtn').click();
    assert(await page.evaluate(()=>document.documentElement.classList.contains('zw-dict-lock')));
    await page.keyboard.press('Escape');
    assert(await page.evaluate(()=>!document.documentElement.classList.contains('zw-dict-lock')));
    await ziweiWheel(page);
    for(const width of [760,761]){
      await page.setViewportSize({width,height:1000});
      assert.deepEqual(await page.locator('#chartViewport').evaluate(node=>{
        const css=getComputedStyle(node);
        return [css.overflowY,css.overscrollBehaviorY];
      }),[width===760?'hidden':'visible','auto']);
      const viewport=await page.locator('#chartViewport').boundingBox();
      assert(viewport.x>=0 && viewport.x+viewport.width<=width+1,`Ziwei chart viewport fits ${width}px`);
    }
    await page.setViewportSize({width:1440,height:1000});
    await paint(page);
    assert(await page.evaluate(()=>{
      const intro=document.querySelector('.page-intro').getBoundingClientRect(),main=document.querySelector('main').getBoundingClientRect();
      const card=document.querySelector('#entryCard').getBoundingClientRect();
      return Math.abs(intro.x-card.x)<=1&&Math.abs(main.width-1240)<=1&&Math.abs(card.width-1240)<=1;
    }),'cast and edit keep the original 1240px alignment');
    page.once('dialog',dialog=>dialog.accept());
    const reset=page.locator('#resetBirth');
    await reset.evaluate(button=>button.addEventListener('click',()=>{
      const title=document.querySelector('#page-title').getBoundingClientRect();
      const brand=document.querySelector('.app-brand').getBoundingClientRect();
      window.stage10ResetHeading={title:title.left,brand:brand.left};
    },{once:true}));
    await reset.click();
    const resetHeading=await page.evaluate(()=>window.stage10ResetHeading);
    assert(Math.abs(resetHeading.title-resetHeading.brand)<=1,`Ziwei reset moved the title in its first frame: ${JSON.stringify(resetHeading)}`);
    await visible(birth);
    assert(await page.evaluate(()=>!document.body.classList.contains('zw-cast')));
    assert(await page.evaluate(()=>Math.abs(document.querySelector('#page-title').getBoundingClientRect().left-document.querySelector('.app-brand').getBoundingClientRect().left)<=1));
    assert.deepEqual(errors,[]);
    console.log('PASS Edge 紫微首页 1440/850/760/680/390/320、键盘与问号、结果编辑、桌面双模式滚轮及 760/761 断点');
  } finally { await context.close(); }
}

async function ziweiTouchZoom(browser) {
  const context=await browser.newContext({viewport:{width:390,height:900},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
  try {
    const page=await context.newPage();
    await page.goto(url('ziwei.html'));
    await page.locator('input[name="timeBasis"][value="beijing"]').check();
    await page.locator('#zwBuildBirth').click();
    await page.locator('#densityPro').click();
    const port=page.locator('#chartViewport');
    await port.scrollIntoViewIfNeeded();
    const box=await port.boundingBox(),x=Math.round(box.x+box.width/2),y=Math.round(box.y+box.height/2);
    const cdp=await context.newCDPSession(page);
    const touch=(type,points)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points});
    const spread=radius=>[{id:1,x:x-radius,y},{id:2,x:x+radius,y}];
    await touch('touchStart',spread(24));
    await touch('touchMove',spread(65));
    await touch('touchMove',spread(91));
    await touch('touchEnd',[]);
    await page.locator('#chartViewport.is-zoomed').waitFor();
    assert.deepEqual(await port.evaluate(node=>{
      const css=getComputedStyle(node);
      return [css.overflowY,css.overscrollBehaviorY,node.scrollHeight>node.clientHeight];
    }),['auto','contain',true]);
    await port.evaluate(node=>{node.scrollTop=0});
    await touch('touchStart',[{id:1,x,y:y+45}]);
    await touch('touchMove',[{id:1,x,y:y-25}]);
    await touch('touchMove',[{id:1,x,y:y-55}]);
    await touch('touchEnd',[]);
    await page.waitForFunction(()=>document.getElementById('chartViewport').scrollTop>0);
    await cdp.detach();
    await page.locator('#densityClear').click();
    await hidden(page.locator('#chartViewport.is-zoomed'));
    assert.deepEqual(await port.evaluate(node=>{
      const css=getComputedStyle(node);
      return [css.overflowY,css.overscrollBehaviorY,node.style.height,node.scrollTop];
    }),['visible','auto','',0]);
    await fits(page,'Ziwei touch zoom restored');
    console.log('PASS Edge 390 紫微双指放大、放大态拖看、简洁恢复');
  } finally { await context.close(); }
}

async function qimenFlow(page,width) {
  await page.goto(url('index.html'));
  const source = await raw(page,ziweiKey);
  const combo = page.locator('#qimenBaziRecord');
  const cast = page.locator('#qimenCast');
  const demo = page.locator('#sideContent .legend + .qm-demo-figure .qm-palace-demo');
  assert.equal(await demo.count(),0);
  assert.match(await page.locator('#sideContent').textContent(),/点击「起盘」显示/);
  await page.locator('#qimenBaziLink summary').click();
  await combo.selectOption('ziwei:foreign-ziwei');
  await page.waitForFunction(()=>qimenLinkedBazi?.sourceId==='foreign-ziwei');
  await cast.click();
  assert.match(await page.locator('.qm-year-life').textContent(),/年命.*天盘.*地盘/);
  assert.equal(await raw(page,ziweiKey),source);
  await combo.selectOption('bazi:unknown');
  await cast.click();
  assert.equal(await page.locator('#board .p-ming').filter({hasText:'命'}).count(),0);
  assert.match(await page.locator('.qm-year-life').textContent(),/立春.*乙巳.*丙午/);
  const ctx = await page.evaluate(()=>buildQimenBaziContext(plateData.linkedBazi,plateData,'general'));
  assert.doesNotMatch(ctx,/立春未知|2026-02-04|旺衰|大运|四柱|经度/);
  await combo.selectOption('bazi:unknown-next');
  await cast.click();
  assert.equal(await page.locator('#board .p-ming').filter({hasText:'命'}).count(),1);
  assert.match(await page.evaluate(()=>buildPlateText(plateData)),/关联年命（快照）/);
  await visible(demo);
  assert.equal(await demo.count(),1);
  assert.equal(await page.locator('.palace').count(),9);
  assert.equal(await demo.locator('button, [tabindex], [id^="p"]').count(),0);
  await demo.click();
  assert.equal(await page.locator('.palace.selected').count(),0);
  await demo.evaluate(node=>{
    const parts=Array.from(node.children).filter(part=>!part.classList.contains('palace-dir'));
    const rect=node.getBoundingClientRect();
    for(const [i,part] of parts.entries()){
      const a=part.getBoundingClientRect();
      if(a.left<rect.left || a.right>rect.right || a.top<rect.top || a.bottom>rect.bottom) throw Error('clipped demo: '+part.className);
      for(const other of parts.slice(i+1)){
        const b=other.getBoundingClientRect();
        if(a.right>b.left+.5 && b.right>a.left+.5 && a.bottom>b.top+.5 && b.bottom>a.top+.5) throw Error('overlap: '+part.className+' / '+other.className);
      }
    }
  });
  if(process.env.REFINE_SCREENSHOT_DIR){
    const figure=page.locator('#sideContent .qm-demo-figure');
    await figure.evaluate(node=>node.scrollIntoView({block:'center',behavior:'instant'}));
    await paint(page);
    if(width<800) await page.screenshot({path:path.join(process.env.REFINE_SCREENSHOT_DIR,`qimen-demo-${width}.png`),animations:'disabled'});
    else await capture(figure,'qimen-demo-'+width);
  }
  await page.emulateMedia({media:'print'});
  await hidden(demo);
  await page.emulateMedia({media:'screen'});
  await page.locator('#p1').click();
  const term = page.locator((width<800?'#qmPalaceSheet ':'.side-focus ')+'[data-qm-term="天盘干"]');
  await visible(term);
  await term.focus();
  await page.keyboard.press('Enter');
  await visible(page.locator('#qmTermDialog'));
  await page.keyboard.press('Escape');
  await hidden(page.locator('#qmTermDialog'));
  assert(await term.evaluate(node=>node===document.activeElement));
  assert(await page.locator('#p1').evaluate(node=>node.classList.contains('selected')));
  assert.equal(await page.locator('.record-alpha-rail').count(),0);
  await fits(page,'Qimen');
  if (width === 320) {
    await page.keyboard.press('Escape');
    await hidden(page.locator('#qmPalaceSheet'));
    const collision = await page.evaluate(()=>{
      let data, palace;
      for (let day=1;day<=31&&!palace;day++) {
        for (let hour=0;hour<24&&!palace;hour++) {
          data=paiPan(2026,12,day,hour,0);
          palace=Object.values(data.gongs).find(g=>g.tianPan.length===2&&g.maXing&&g.kongWang);
        }
      }
      if (!palace) return null;
      const savedYear=GZ60.find(value=>value[0]===palace.tianPan[0]);
      plateData={...data,linkedBazi:{birth:{savedYear}}};
      renderPlate(plateData);
      const cell = document.getElementById('p'+palace.gong);
      const box = selector => cell.querySelector(selector).getBoundingClientRect().toJSON();
      return ['.p-ming','.p-ma','.p-kong','.p-heaven','.p-yingan','.p-num'].map(box);
    });
    assert(collision, 'fixture must place horse, void, double stems and year-life in one cell');
    const [ming,...other] = collision;
    assert(ming.width > 0 && ming.height > 0);
    for (const box of other) {
      assert(ming.right <= box.left || box.right <= ming.left || ming.bottom <= box.top || box.bottom <= ming.top,
        'the year-life badge must not overlap existing marks or stems');
    }
  }
}

async function qimenSolarFlow(page,width) {
  const key='qimen_auto_history';
  await page.goto(url('index.html'));
  const solar=page.locator('#useTrueSolar'), fields=page.locator('#qimenSolarFields');
  const search=page.locator('#eventLocationSearch'), display=page.locator('#eventLocationDisplay');
  const preview=page.locator('#solarPreview'), gps=page.locator('#qimenGeolocate');
  assert.equal(await solar.isChecked(),false);
  await hidden(fields);
  assert.equal(await page.locator('#longitude').inputValue(),'');
  assert.doesNotMatch(await page.locator('body').innerText(),/师宗县（默认）/);
  await page.evaluate(()=>{
    localStorage.setItem('qimen_location',JSON.stringify({name:'云南省 曲靖市 师宗县（默认）',lng:103.99505}));
    localStorage.setItem('qimen_longitude','103.99505');
  });
  await page.reload();
  assert.equal(await raw(page,'qimen_location'),null);
  assert.equal(await raw(page,'qimen_longitude'),null);
  await page.locator('#qimenCast').click();
  if(width<1100)await page.waitForTimeout(120);
  const history=await raw(page,key);
  await page.evaluate(()=>{window.previousPlate=plateData; aiHistory.push({q:'isolated pending chart'}); window.previousAi=aiHistory;});
  await solar.check();
  await visible(fields);
  assert.match(await display.innerText(),/请选择起局地点/);
  assert.match(await preview.innerText(),/先搜索选择地点或点击定位/);
  for (const id of ['#qimenCast','#qimenCastNow']) {
    const button=page.locator(id);
    if(width<800)await button.tap();else await button.click();
    await visible(search);
    await page.waitForTimeout(160);
    const focused=await search.evaluate(node=>{
      const r=node.getBoundingClientRect();
      return {active:document.activeElement.id,top:r.top,bottom:r.bottom,height:innerHeight};
    });
    assert(focused.active==='eventLocationSearch' && focused.top>=0 && focused.bottom<=focused.height+1,
      `blocked Qimen ${width} ${id}: ${JSON.stringify(focused)}`);
    assert.equal(await raw(page,key),history);
    assert(await page.evaluate(()=>plateData===previousPlate&&aiHistory===previousAi));
  }
  assert.equal(await page.evaluate(()=>doPaiPan()),false);
  assert.equal(await raw(page,key),history);
  await page.evaluate(()=>{
    window.geolocationPending=[];
    Object.defineProperty(navigator,'geolocation',{configurable:true,value:{
      getCurrentPosition(resolve,reject){geolocationPending.push({resolve,reject})}
    }});
  });
  const resolve=(longitude,latitude)=>page.evaluate(({longitude,latitude})=>geolocationPending.shift().resolve({coords:{longitude,latitude}}),{longitude,latitude});
  await gps.click();
  await page.evaluate(()=>geolocationPending.shift().reject({code:1}));
  assert.match(await preview.innerText(),/暂时无法定位/);
  assert(await search.evaluate(node=>node===document.activeElement));
  await gps.click();
  await resolve(0,0);
  assert.equal(await page.locator('#longitude').inputValue(),'0');
  assert.equal(await page.evaluate(()=>getPaiPanTime(getTimeInput()).longitude),0);
  await gps.click();
  await solar.uncheck();
  await hidden(fields);
  assert.equal(await display.getAttribute('aria-expanded'),'false');
  await resolve(120,30);
  assert.equal(await page.locator('#longitude').inputValue(),'0');
  assert(await page.evaluate(()=>{
    const before=currentPlateInputFingerprint();
    presentQimenLocation({name:'仅测试折叠时的地点',lng:61});
    const same=before===currentPlateInputFingerprint();
    presentQimenLocation(qimenRememberedLocation);
    return same;
  }));
  await solar.check();
  assert.equal(await page.locator('#longitude').inputValue(),'0');
  await gps.click();
  await display.click();
  await search.fill('师宗');
  await page.locator('#eventLocationList button').filter({hasText:'师宗县'}).first().click();
  assert.match(await display.innerText(),/师宗县/);
  const manual=await raw(page,'qimen_location');
  await resolve(120,30);
  assert.equal(await raw(page,'qimen_location'),manual);
  await page.locator('#qimenCastNow').click();
  assert.match(await raw(page,key),/师宗县/);
  await page.evaluate(key=>{
    const saved=JSON.parse(localStorage.getItem(key));
    const legacy=structuredClone(saved[0]);
    legacy.id=999;
    legacy.data.trueSolar={enabled:true,longitude:103.99505,correction:0,location:{name:'师宗县（默认）',lng:103.99505}};
    localStorage.setItem(key,JSON.stringify([...saved,legacy]));
  },key);
  const withLegacy=await raw(page,key);
  await gps.click();
  await page.evaluate(()=>loadHistory(999,'auto'));
  await resolve(121,30);
  await visible(fields);
  assert.match(await display.innerText(),/历史起局地点/);
  assert.match(await preview.innerText(),/103\.99505/);
  assert.equal(await raw(page,'qimen_location'),manual);
  assert.equal(await raw(page,key),withLegacy);
  assert.doesNotMatch(await page.locator('body').innerText(),/师宗县（默认）/);
  await page.locator('#qimenCast').click();
  assert.equal(await raw(page,key),withLegacy);
  await solar.uncheck();
  await solar.check();
  assert.match(await display.innerText(),/师宗县/);
  await page.locator('#qimenCast').click();
  assert.notEqual(await raw(page,key),withLegacy);
  await fits(page,'Qimen true solar');
  await capture(page.locator('.solar-bar'),'qimen-solar-'+width);
}

function qimenClock(year,month,day,hour=0,minute=0){return {year,month,day,hour,minute}}

async function qimenLunarFlow(browser) {
  for(const width of [1440,768,390,320]){
    const ctx=await browser.newContext({viewport:{width,height:900},timezoneId:'Asia/Shanghai',reducedMotion:'reduce',hasTouch:width<800,isMobile:width<800});
    try{
      const page=await ctx.newPage(),errors=[];
      page.setDefaultTimeout(8500);
      page.on('pageerror',error=>errors.push(error.message));
      await ctx.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
      await ctx.addInitScript(()=>{localStorage.setItem('qimen_guide_seen_v1','1')});
      await ctx.grantPermissions(['clipboard-read','clipboard-write'],{origin:new URL(url('index.html')).origin});
      await page.goto(url('index.html'));
      const solar=page.locator('#tabSolar'),lunar=page.locator('#tabLunar'),leap=page.locator('#qimenLunarLeap');
      const error=page.locator('#qimenCalError'),preview=page.locator('#qimenLunarSolarPreview'),year=page.locator('#year');
      const current=()=>page.evaluate(()=>getTimeInput());
      const initial=qimenClock(2025,7,27,9,30);
      const setSolar=t=>page.evaluate(t=>setQimenCalendar('solar',t),t);
      const cast=page.locator('#qimenCast'),nowCast=page.locator('#qimenCastNow');
      const date=page.locator('#day'),month=page.locator('#month');
      const optionCount=()=>date.locator('option').count();
      const inkAligned=()=>page.locator('.cal-tabs').evaluate(tabs=>{
        const active=tabs.querySelector('[aria-pressed=true]').getBoundingClientRect();
        const ink=tabs.querySelector('.pm-tab-ink').getBoundingClientRect();
        return ['x','y','width','height'].every(key=>Math.abs(active[key]-ink[key])<=1);
      });
      await setSolar(initial);
      await solar.focus();
      await page.keyboard.press('Tab');
      assert(await lunar.evaluate(node=>node===document.activeElement));
      await page.keyboard.press('Space');
      await page.locator('#tabLunar[aria-pressed=true]').waitFor();
      await paint(page);
      assert(await inkAligned());
      assert.deepEqual(await current(),initial);
      assert.equal(await lunar.getAttribute('aria-pressed'),'true');
      assert(await leap.isChecked());assert.equal(await optionCount(),29);
      assert.match(await preview.textContent(),/2025-07-27/);
      await leap.uncheck();assert.equal(await optionCount(),30);
      await date.selectOption('30');await leap.check();
      assert.equal(await date.inputValue(),'29');assert.match(await preview.textContent(),/2025-08-22/);
      await month.selectOption('12');
      assert(await leap.isDisabled());assert.equal(await leap.isChecked(),false);
      const textFit=await page.locator('.qm-date-grid').evaluate(grid=>{
        const font=document.createElement('canvas').getContext('2d');
        return ['month','day'].every(id=>{
          const select=grid.querySelector('#'+id),css=getComputedStyle(select);
          const unit=select.previousElementSibling;
          font.font=css.fontSize+' '+css.fontFamily;
          const labels=id==='month'?['正月','腊月']:['初一','廿九','三十'];
          return getComputedStyle(unit).visibility==='hidden'&&
            Math.max(...labels.map(label=>font.measureText(label).width))<=select.clientWidth-parseFloat(css.paddingLeft)-parseFloat(css.paddingRight);
        });
      });
      assert(textFit,`Qimen lunar glyph fit ${width}`);
      await fits(page,'Qimen lunar '+width);
      await capture(page.locator('#qmSetup .time-bar'),'qimen-lunar-fields-'+width);
      await solar.focus();await page.keyboard.press('Enter');await paint(page);assert(await inkAligned());
      await setSolar(initial);await lunar.click();
      await page.locator('#question').fill('冻结的问事文案');
      await cast.click();
      if(width<1100)await page.waitForTimeout(120);
      const freshness=page.locator('#plateFreshness'),copy=page.locator('#btnCopy');
      await hidden(freshness);
      assert.match(await page.locator('#sideContent').textContent(),/农历输入.*2025年闰六月初三 09:30.*对应公历（起盘用时）.*2025-07-27 09:30.*四柱干支/s);
      await page.locator('#questionType').selectOption('career');
      assert.match(await page.locator('#infoPanel').textContent(),/农历输入.*对应公历（起盘用时）/s);
      const aiSequence=await page.evaluate(()=>qimenAiRequestSeq);
      await solar.click();await hidden(freshness);assert(await copy.isEnabled());
      await lunar.click();await hidden(freshness);assert(await copy.isEnabled());
      assert.equal(await page.evaluate(()=>qimenAiRequestSeq),aiSequence);
      if(width===1440){
        await page.locator('#question').fill('后来编辑的文案');
        await copy.click();
        await copy.filter({hasText:'已复制'}).waitFor();
        const text=(await page.evaluate(()=>navigator.clipboard.readText())).replace(/\r\n/g,'\n');
        assert.match(text,/排盘\n农历输入：2025年闰六月初三 09:30\n对应公历（起盘用时）：2025-07-27 09:30\n四柱干支/);
        assert.match(text,/\n问题：冻结的问事文案/);
        assert.doesNotMatch(text,/\\n|后来编辑的文案/);
        await capture(page.locator('#infoPanel'),'qimen-lunar-summary-1440');
      }
      await date.selectOption('4');await visible(freshness);assert(await copy.isDisabled());
      await year.fill('');assert.equal(await preview.textContent(),'');
      await cast.click();assert.match(await error.textContent(),/农历年份/);
      assert(await year.evaluate(node=>node===document.activeElement));
      assert.equal(await page.evaluate(()=>currentPlateInputFingerprint()),null);
      assert.deepEqual(errors,[]);
      console.log(`PASS Edge ${width} 奇门农历字号、闰月与大小月、键盘滑块及盘面指纹`);
    }finally{await ctx.close()}
  }
}

async function qimenLunarBoundaries(browser) {
  const ctx=await browser.newContext({viewport:{width:320,height:900},timezoneId:'Asia/Shanghai',reducedMotion:'reduce',hasTouch:true,isMobile:true});
  try{
    const page=await ctx.newPage(),errors=[];
    page.setDefaultTimeout(8500);page.on('pageerror',e=>errors.push(e.message));
    await ctx.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
    await ctx.addInitScript(()=>{localStorage.setItem('qimen_guide_seen_v1','1')});
    await page.goto(url('index.html'));
    const choose=async t=>{
      await page.evaluate(t=>setQimenCalendar('solar',t),t);
      await page.locator('#tabLunar').click();
      await page.waitForFunction(()=>document.getElementById('tabLunar').ariaPressed==='true'||/1900-01-31 至 2100-02-08/.test(document.getElementById('qimenCalError').textContent));
    };
    const current=()=>page.evaluate(()=>getTimeInput());
    const year=page.locator('#year'),error=page.locator('#qimenCalError');
    const lunar=page.locator('#tabLunar'),leap=page.locator('#qimenLunarLeap');
    const advance=page.getByRole('button',{name:'时辰 →',exact:true});
    const retreat=page.getByRole('button',{name:'← 时辰',exact:true});
    for(const [start,target,isLeap] of [[qimenClock(2025,7,24,23,30),qimenClock(2025,7,25,1,30),true],
      [qimenClock(2025,8,22,23,30),qimenClock(2025,8,23,1,30),false],
      [qimenClock(2026,2,16,23,30),qimenClock(2026,2,17,1,30),false]]){
      await choose(start);await advance.click();assert.deepEqual(await current(),target);
      assert.equal(await leap.isChecked(),isLeap);
      await retreat.click();assert.deepEqual(await current(),start);
    }
    for(const [input,button,lunarYear] of [[qimenClock(1900,1,31),retreat,'1900'],[qimenClock(2100,2,8,23),advance,'2099']]){
      await choose(input);assert.equal(await year.inputValue(),lunarYear);
      await button.click();assert.deepEqual(await current(),input);assert.match(await error.textContent(),/切换公历/);
    }
    for(const input of [qimenClock(1900,1,30),qimenClock(2100,2,9)]){
      await choose(input);assert.equal(await lunar.getAttribute('aria-pressed'),'false');
      assert.match(await error.textContent(),/1900-01-31 至 2100-02-08/);assert.deepEqual(await current(),input);
      assert.equal(await page.evaluate(()=>doPaiPan({skipRecord:true})),true);
    }
    const sample=qimenClock(2025,7,27,9,30);
    await choose(sample);await year.fill('');
    await page.clock.setFixedTime(new Date('2025-07-27T01:30:00Z'));
    await page.getByRole('button',{name:'当前时间',exact:true}).click();
    assert.deepEqual(await current(),sample);assert(await leap.isChecked());
    await year.fill('');await page.locator('#qimenCastNow').click();
    assert.deepEqual(await page.evaluate(()=>plateData.inputTime),sample);
    assert.equal(await page.evaluate(()=>plateData.currentCal),'lunar');
    await page.clock.setFixedTime(new Date('2100-02-09T01:30:00Z'));
    await page.getByRole('button',{name:'当前时间',exact:true}).click();
    assert.equal(await lunar.getAttribute('aria-pressed'),'false');assert.match(await error.textContent(),/已切回公历/);
    await choose(qimenClock(2025,7,25,0,30));
    await page.locator('#useTrueSolar').check();
    await page.evaluate(()=>setQimenLocation({name:'云南省 昆明市',lng:102.7183,lat:25.0389}));
    assert.match(await page.locator('#solarPreview').textContent(),/2025-07-24 23:/);
    await page.locator('#qimenCast').click();
    assert.equal(await leap.isChecked(),true);
    assert.match(await page.locator('#infoPanel').textContent(),/对应公历：2025-07-25 00:30.*起盘用时：2025-07-24 23:/s);
    const corrected=await page.evaluate(()=>plateData.solarTime);
    assert.equal(corrected.day,24);
    await choose(qimenClock(2100,2,8,23,50));
    await page.evaluate(()=>setQimenLocation({name:'东经 135 度联测',lng:135}));
    await page.locator('#qimenCast').click();
    assert.equal(await page.evaluate(()=>plateData.solarTime.day),9);
    assert.equal(await page.evaluate(()=>plateData.currentCal),'lunar');
    await page.waitForTimeout(140);

    const guarded=await page.evaluate(async()=>{
      const calls=[],real=Element.prototype.scrollIntoView,oldEngine=paiPan;
      Element.prototype.scrollIntoView=function(...args){calls.push(this.id);return real.apply(this,args)};
      let engineCalls=0;
      paiPan=function(...args){engineCalls++;return oldEngine.apply(this,args)};
      try{
        const ok=doPaiPan({skipRecord:true});
        const previous=plateData,raw=localStorage.getItem(AUTO_HISTORY_STORAGE);
        aiHistory.push({q:'隔离旧回答',a:'保留内容'});
        const history=aiHistory;
        document.getElementById('year').value='';
        const blocked=requestQimenCast(false);
        const direct=doPaiPan();
        await new Promise(resolve=>setTimeout(resolve,180));
        return {ok,blocked,direct,engineCalls,calls,active:document.activeElement.id,
          unchanged:plateData===previous&&localStorage.getItem(AUTO_HISTORY_STORAGE)===raw&&history===aiHistory&&aiHistory.length===1};
      }finally{Element.prototype.scrollIntoView=real;paiPan=oldEngine}
    });
    assert(guarded.ok && guarded.blocked===false && guarded.direct===false && guarded.engineCalls===1 && guarded.unchanged);
    assert.equal(guarded.active,'year');assert(!guarded.calls.includes('qmPlate'));
    assert.equal(await page.locator('#solarPreview').textContent(),'');
    assert.deepEqual(errors,[]);
    await page.route('**/vendor/iztro/2.5.8/iztro.min.js',r=>r.abort());
    await page.reload();
    await page.evaluate(()=>{document.getElementById('useTrueSolar').checked=false});
    await page.evaluate(t=>setQimenCalendar('solar',t),sample);
    await lunar.click();
    await error.filter({hasText:"农历换算暂不可用"}).waitFor();
    assert.equal(await page.evaluate(()=>doPaiPan({skipRecord:true})),true);
    console.log('PASS Edge 奇门农历上下限、跨闰月与春节、固定时钟、真太阳时跨日、旧盘失败不滚与离线降级');
  }finally{await ctx.close()}
}

async function liuyaoFlow(context,page,width) {
  await page.goto(url('liuyao.html'));
  assert.equal(await page.locator('#dayBoundary, #askerMode').count(),0);
  assert.equal(await page.locator('#castTime, #gender, #personName').count(),3);
  assert.equal(await page.locator('#moreFields').count(),0);
  const name=page.locator('#personName'),gender=page.locator('#gender'),question=page.locator('#question');
  await Promise.all([name,gender,question].map(visible));
  assert.deepEqual(await gender.locator('option').evaluateAll(options=>options.map(option=>option.value)),['男','女']);
  const [nameBox,genderBox,questionBox]=await Promise.all([name,gender,question].map(field=>field.boundingBox()));
  if(width===1440)assert(nameBox.x<genderBox.x && Math.abs(nameBox.y-genderBox.y)<=1);
  else assert(nameBox.y<genderBox.y);
  assert(genderBox.y+genderBox.height<=questionBox.y);
  await name.focus();
  await page.keyboard.press('Tab');
  assert(await gender.evaluate(node=>node===document.activeElement));
  await page.keyboard.press('Tab');
  assert(await question.evaluate(node=>node===document.activeElement));
  await page.locator('#questionType').selectOption('love');
  await visible(page.locator('#genderHint'));
  await page.locator('#questionType').selectOption('career');
  await hidden(page.locator('#genderHint'));
  await capture(page.locator('#castFields'),'liuyao-question-fields-'+width);
  await name.fill('联测标记');
  await gender.selectOption('女');
  await page.locator('#castTimeYear').fill('2026');
  await page.locator('#castTimePicker .cn-dt-month').selectOption('12');
  await page.locator('#castTimePicker .cn-dt-day').selectOption('7');
  await page.locator('#castTimePicker .cn-dt-hour').selectOption('23');
  await page.locator('#castTimePicker .cn-dt-minute').selectOption('15');
  assert.match(await page.locator('#castTimeInfo').textContent(),/已按次日日辰/);
  await page.locator('#question').fill('朋友欠我的钱能要回来吗');
  await page.locator('#btnQuick').click();
  await visible(page.locator('#plateCard'));
  let records = JSON.parse(await raw(page,lyKey));
  assert.deepEqual(records[0].asker,{mode:'self',name:'联测标记',gender:'女'});
  assert.equal(records[0].castTime.dayBoundary,'23');
  assert.equal(records[0].castTime.input,'2026-12-07T23:15');
  assert(!(await page.evaluate(()=>performance.getEntriesByType('resource').some(entry=>/\/bazi-(?:engine|shensha)\.js/.test(entry.name)))));
  if(width===390){
    const dock=page.locator('#lyDock');
    await visible(dock);
    const fixed=await dock.boundingBox();
    await page.evaluate(()=>window.scrollTo(0,0));
    await paint(page);
    assert(Math.abs((await dock.boundingBox()).y-fixed.y)<=1,'dock must stay fixed during scroll');
    const canScroll=el=>{el.scrollLeft=0;el.scrollLeft=el.scrollWidth;return el.scrollLeft>0};
    assert(await page.locator('#plateCard .plate').first().evaluate(canScroll),'plate remains horizontally scrollable');
    // The random cast still tests the real entry point. Give the relationship chart a fixed input.
    const useGodLine=page.locator('#useGodLine');
    if(!await useGodLine.isVisible())await page.locator('#btnUseGodChange').click();
    await useGodLine.selectOption('1');
    await page.locator('#useGodReason').fill('固定初爻，用于验证关系图横滚。');
    await page.getByRole('button',{name:'确认并保存用神',exact:true}).click();
    assert.deepEqual(await page.evaluate(()=>[currentRecord.useGod?.position,activeUseGod()?.position]),[1,1]);
    assert(await page.locator('.relation-orbit-scroll').evaluate(canScroll),'relation chart remains horizontally scrollable');
    await page.locator('#btnUseGodLibraryStrip').click();
    const reference=page.locator('#useGodLibrary .reference-table-wrap');
    await visible(reference);
    assert(await reference.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'mobile reference cards fit the dialog');
    await page.keyboard.press('Escape');
    await hidden(page.locator('#useGodLibrary'));
  }
  if(width===1440){
    await page.locator('#btnUseGodLibraryStrip').click();
    await page.locator('#useGodLibrary').evaluate(el=>{el.style.width='490px'});
    assert(await page.locator('#useGodLibrary .reference-table-wrap').evaluate(el=>{
      el.scrollLeft=el.scrollWidth;
      return el.scrollLeft>0;
    }),'desktop reference table remains horizontally scrollable when constrained');
    await page.keyboard.press('Escape');
    await hidden(page.locator('#useGodLibrary'));
  }
  await page.locator('#useGodWhyTitle button').click();
  await visible(page.locator('#termDialog'));
  await page.keyboard.press('Escape');
  await hidden(page.locator('#termDialog'));
  await page.locator('#whyDetails > summary').click();
  assert.doesNotMatch(await page.locator('#verdictCard, #whyDetails').allTextContents().then(value=>value.join(' ')),/规则\s+D\d|R\s*=|M\s*=|T\s*=|20260905-v2/);
  await page.evaluate(({names,key})=>{
    const row = JSON.parse(localStorage.getItem(key))[0];
    const pillars=computePillars(parseCastTime(row.castTime.input),0);
    const plate=LiuyaoEngine.buildPlate({lines:row.lines,monthGZ:pillars.month,dayGZ:pillars.day});
    const legacy = { ...row, id:'legacy-zero', asker:{ mode:'other', gender:'不透露', name:'纪旧例' },
      castTime:{...row.castTime,dayBoundary:0,pillars,dayGZ:plate.calendar.dayGZ,monthBuild:plate.calendar.monthBuild,voidBranches:plate.calendar.voidBranches},
      plateSnapshot:plate, question:'旧跨日盘' };
    const seeded = names.map((name,i)=>({...row,id:'ly-'+i,asker:{...row.asker,name},question:name+' 的卦例'}));
    localStorage.setItem(key,JSON.stringify([legacy,...seeded]));
  },{ names, key:lyKey });
  await page.locator('#tabHistory').click();
  await indexFlow(context,page,width,'#historyList','#liuyaoRecordSort','#historySearch');
  await page.locator('[data-history-action="open"][data-record-id="legacy-zero"]').click();
  const history = await page.evaluate(()=>({day:currentRecord.castTime.dayBoundary,mode:currentRecord.asker.mode,gender:currentRecord.asker.gender,sha:JSON.stringify(currentPlate.input)}));
  assert.equal(history.day,0);
  assert.equal(history.mode,'other');
  assert.equal(history.gender,'不透露');
  await page.evaluate(()=>persistCurrent());
  records = JSON.parse(await raw(page,lyKey));
  assert.equal(records.find(row=>row.id==='legacy-zero').castTime.dayBoundary,0);
  assert.equal(records.find(row=>row.id==='legacy-zero').asker.gender,'不透露');
  assert.equal(JSON.stringify(records.find(row=>row.id==='legacy-zero').plateSnapshot.input),history.sha);
  await page.locator('#questionSummary button').filter({hasText:'重新起卦'}).click();
  assert(await name.evaluate(node=>node===document.activeElement));
  await fits(page,'Liuyao');
}


async function navGeometry(page) {
  return page.evaluate(()=>{
    const rect=element=>{const r=element.getBoundingClientRect();return [r.x,r.y,r.width,r.height]};
    const bar=document.querySelector('.appbar');
    return [bar,bar.querySelector('.app-brand'),bar.querySelector('.app-brand svg'),...bar.querySelectorAll('.module-nav a')].map(rect);
  });
}

function equalGeometry(expected,actual,label) {
  assert.equal(actual.length,8);
  actual.forEach((rect,i)=>rect.forEach((value,j)=>assert(Math.abs(value-expected[i][j])<=1,
    label+' element '+i+' coordinate '+j+': '+value+' vs '+expected[i][j])));
}

async function navigationAlignment() {
  const browser=await chromium.launch({...launchOptions,ignoreDefaultArgs:['--hide-scrollbars'],args:['--disable-features=OverlayScrollbar,FluentOverlayScrollbar']});
  const ctx=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'});
  try {
    await ctx.addInitScript(()=>{localStorage.setItem('qimen_guide_seen_v1','1')});
    const page=await ctx.newPage();
    await ctx.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
    const pages=['index','bazi','liuyao','ziwei','daily'];
    for(const width of [1440,801,800,768,521,520,390,320]){
      await page.setViewportSize({width,height:900});
      let reference;
      for(const name of pages){
        await page.goto(url(name+'.html'));
        await page.evaluate(()=>document.fonts.ready);
        await paint(page);
        const geometry=await navGeometry(page);
        reference ||= geometry;
        equalGeometry(reference,geometry,width+' '+name);
        const [bar,brand,,...links]=geometry;
        assert.equal(Math.round(bar[2]),Math.min(1048,width-40));
        assert(Math.abs(bar[0]+bar[2]/2-width/2)<=1 && Math.abs(bar[1])<=1);
        assert(links.every(link=>Math.abs(link[3]-44)<=1));
        if(width>520) {
          assert(Math.abs(bar[3]-(width>800?88:76))<=1);
          assert(brand[0]+brand[2]<=links[0][0]);
        } else {
          assert(brand[1]+brand[3]<=links[0][1]);
          assert(links.every(link=>Math.abs(link[2]-links[0][2])<=1));
        }
        const nav=page.locator('.appbar .module-nav');
        assert.deepEqual(await nav.locator('a').evaluateAll(a=>a.map(node=>node.getAttribute('href'))),pages.map(name=>name+'.html'));
        assert.equal(await nav.locator('[aria-current=page]').getAttribute('href'),name+'.html');
        if(width===1440||width===320){
          await page.locator('html').evaluate(node=>{node.style.overflowY='scroll'});
          await paint(page);
          const withBar=await navGeometry(page);
          assert(await page.evaluate(()=>innerWidth-document.documentElement.clientWidth)>=10,'classical Edge scrollbar');
          await page.locator('html').evaluate(node=>{node.style.overflowY='hidden'});
          await paint(page);
          assert.equal(await page.evaluate(()=>innerWidth-document.documentElement.clientWidth),0);
          equalGeometry(withBar,await navGeometry(page),width+' '+name+' scrollbar');
          await page.locator('html').evaluate(node=>{node.style.overflowY=''});
          await paint(page);
          if(name==='ziwei') {
            const before=await navGeometry(page);
            await page.locator('#zwDictBtn').click();
            await paint(page);
            assert(await page.locator('html').evaluate(node=>node.classList.contains('zw-dict-lock')));
            equalGeometry(before,await navGeometry(page),'dictionary open');
            await page.keyboard.press('Escape');
            await paint(page);
            equalGeometry(before,await navGeometry(page),'dictionary closed');
          }
          await capture(page.locator('.appbar'),'nav-'+name+'-'+width);
        }
      }
      console.log('PASS Edge '+width+' 五页导航 1px 对齐');
    }
    await stage10ZiweiHeading(page);
  } finally { await browser.close(); }
}

async function stage10ZiweiHeading(page) {
  const dir=process.env.STAGE10_SCREENSHOT_DIR;
  const metrics=()=>page.evaluate(()=>{
    const box=selector=>document.querySelector(selector).getBoundingClientRect();
    const root=document.documentElement;
    return {
      main:box('main').width, mainX:box('main').left, title:box('#page-title').left,
      info:box('#zwInfo').left, brand:box('.app-brand').left, ring:[box('.pm-hero-ring').left,box('.pm-hero-ring').right],
      scroll:innerWidth-root.clientWidth, layout:root.clientWidth, contents:root.scrollWidth
    };
  });
  for(const width of [320,390,760,761,800,1088,1280,1440]){
    await page.setViewportSize({width,height:900});
    await page.goto(url('ziwei.html'));
    await page.locator('.pm-hero-ring').waitFor({state:'attached'});
    await page.evaluate(()=>document.fonts.ready);
    const info=page.locator('#zwInfoBtn');
    for(const withScrollbar of [false,true]){
      await page.locator('html').evaluate((root,show)=>root.style.overflowY=show?'scroll':'hidden',withScrollbar);
      await paint(page);
      const before=await metrics();
      const expectedX=width>760?before.brand:before.mainX;
      assert(Math.abs(before.title-expectedX)<=1,`${width}px homepage heading missed its alignment: ${JSON.stringify(before)}`);
      assert(Math.abs(before.main-Math.min(1240,before.layout-(width>760?40:24)))<=1,`${width}px main width changed`);
      assert(withScrollbar?before.scroll>=10:before.scroll===0,`${width}px classic scrollbar mode`);
      assert(before.ring[0]>=-1&&before.ring[1]<=before.layout+1&&before.contents<=before.layout+1,`${width}px ring or document overflow: ${JSON.stringify(before)}`);
      if(dir&&withScrollbar&&[390,1280,1440].includes(width))await page.screenshot({path:path.join(dir,`ziwei-home-${width}.png`),animations:'disabled'});
      await info.click();
      await paint(page);
      const opened=await metrics();
      assert.equal(await info.getAttribute('aria-expanded'),'true');
      assert(Math.abs(opened.title-expectedX)<=1&&Math.abs(opened.info-expectedX)<=1,`${width}px opening explanation misaligned: ${JSON.stringify(opened)}`);
      if(dir&&withScrollbar&&[390,1280,1440].includes(width))await page.screenshot({path:path.join(dir,`ziwei-info-${width}.png`),animations:'disabled'});
      await info.click();
      await paint(page);
      assert.equal(await info.getAttribute('aria-expanded'),'false');
      assert(Math.abs((await metrics()).title-expectedX)<=1);
    }
    await page.locator('html').evaluate(root=>root.style.overflowY='');
  }
  await page.locator('#zwBeijingOption input').check();
  await page.locator('#zwBuildBirth').click();
  await visible(page.locator('#zwTabs'));
  if(dir){
    await page.waitForFunction(()=>scrollY>0);
    await page.evaluate(async()=>{
      await document.fonts.ready;
      // The page scrolls smoothly to the chart after casting. Wait for it to stop before returning to the heading.
      let previous=scrollY,stableFrames=0;
      while(stableFrames<4){
        await new Promise(requestAnimationFrame);
        stableFrames=scrollY===previous?stableFrames+1:0;
        previous=scrollY;
      }
      window.scrollTo({top:0,behavior:'instant'});
    });
    await paint(page);
    assert.equal(await page.evaluate(()=>window.scrollY),0,'cast screenshot must show the full heading');
    await page.screenshot({path:path.join(dir,'ziwei-cast-1440.png'),animations:'disabled',fullPage:true});
  }
  console.log('PASS Edge 紫微题头 8 宽度、经典滚条、说明开合与星环边界');
}

async function recordRefinement(browser) {
  const ctx=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'});
  try {
    const fixtures=seed(), long='超长标题用于验证完整读屏名称和窄屏卡片'.repeat(5);
    fixtures[baziKey][0].name=long;
    fixtures[ziweiKey][1].title=long;
    await ctx.addInitScript(fixtures=>{
      if(sessionStorage.getItem('record-layout-seeded'))return;
      for(const [key,value] of Object.entries(fixtures))localStorage.setItem(key,JSON.stringify(value));
      sessionStorage.setItem('record-layout-seeded','1');
    },fixtures);
    const page=await ctx.newPage();
    await ctx.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
    for(const name of ['bazi','ziwei','liuyao']){
      const ziwei=name==='ziwei', liuyao=name==='liuyao';
      await page.goto(url(name+'.html'));
      await page.locator(ziwei?'#zwHomeSaved':liuyao?'#tabHistory':'[data-home-view=history]').click();
      const toolbar=page.locator('.birth-record-toolbar');
      await visible(toolbar.locator('[data-record-time]'));
      if(!ziwei){
        assert.equal(await toolbar.getByRole('button',{name:/导入|导出/}).count(),0);
        assert.equal(await toolbar.locator('input[type=file]').count(),0);
        assert.deepEqual(await page.evaluate(liuyao?()=>[typeof exportRecords,typeof importRecords,typeof validImportedRecord]
          :()=>[typeof exportBaziRecords,typeof importBaziRecords,typeof exportBaziReport,typeof setupBaziRecordMigration]),
          Array(liuyao?3:4).fill('function'));
      }
      for(const width of [1440,601,600,390,320]){
        await page.setViewportSize({width,height:900});
        await paint(page);
        const boxes=await toolbar.evaluate(node=>[node.querySelector('input'),...node.querySelectorAll('.record-sort-controls button'),node.querySelector('select')].filter(Boolean).map(e=>{
          const r=e.getBoundingClientRect();return [r.left,r.top,r.right,r.height];
        }));
        const [input,time,alpha,filter]=boxes;
        assert(Math.abs(time[1]-alpha[1])<=1 && time[2]<=alpha[0],name+' sorting '+width);
        if(width>600) assert(Math.abs(input[1]+input[3]/2-time[1]-time[3]/2)<=1 && input[2]<=time[0],name+' single row '+width+': '+JSON.stringify(boxes));
        else assert(time[1]>input[1] && (!filter||filter[2]<=time[0]),name+' narrow row '+width);
        assert((await overflow(page))<=1, name+' records '+width+' overflow '+JSON.stringify(await page.evaluate(()=>({
          width:document.documentElement.scrollWidth,
          elements:[...document.querySelectorAll('.appbar,.pm-hero-ring,.birth-record-toolbar,.birth-record-main,#zwRecordsPanel')]
            .map(e=>[e.className||e.id,Math.round(e.getBoundingClientRect().right),e.scrollWidth,e.clientWidth])
            .filter(([,right,scroll,client])=>right>innerWidth+1||scroll>client+1).slice(0,10)
        }))));
        if(width===1440||width===320) await capture(toolbar,'records-tools-'+name+'-'+width);
      }
      if(liuyao)continue;
      const list=page.locator(ziwei?'#recordList':'#historyList');
      const own=ziwei?'[data-open-record=foreign-ziwei]':'[data-bazi-record-action=open][data-record-id=bazi-0]';
      const foreign=ziwei?'[data-bring-birth=unknown]':'[data-bazi-record-action=bring][data-record-id=need-place]';
      const del=ziwei?'[data-delete-record=foreign-ziwei]':'[data-bazi-record-action=delete][data-record-id=bazi-0]';
      await toolbar.locator('[data-record-alpha]').click();
      await visible(page.locator('.record-alpha-rail'));
      await page.locator('.record-alpha-rail button:not([disabled])').first().press('Enter');
      assert(await page.locator('.record-alpha-heading:focus').count());
      const title=list.locator(own).locator('.birth-record-title');
      assert(await title.evaluate(element=>element.scrollWidth>element.clientWidth));
      assert((await list.locator(own).getAttribute('aria-label')).includes(long));
      assert.equal(await list.locator(foreign).evaluate(node=>node.tagName),'BUTTON');
      assert.equal(await list.locator(foreign).locator('..').locator('button').count(),1);
      assert.equal(await list.locator(del).locator('button').count(),0);
      await capture(list.locator(foreign).locator('..'),'record-row-'+name+'-320');
      await page.setViewportSize({width:1440,height:900});
      await paint(page);
      const row=await list.locator(own).locator('..').boundingBox();
      assert(row.height>=54&&row.height<=58,name+' row height '+row.height);
      if(ziwei){
        assert.equal(Math.round((await page.locator('#zwRecordsPanel').boundingBox()).width),1048);
        assert.equal(await list.evaluate(node=>getComputedStyle(node).overflowY),'visible');
      }
      await list.locator(own).press('Space');
      const destination=page.locator(ziwei?'#chartPanel':'#resultArea');
      await visible(destination);
      assert(await destination.evaluate(node=>node===document.activeElement));
      await page.locator(ziwei?'#zwTabs [data-zw-tab=records]':'[data-home-view=history]').click();
      assert.equal(await list.count(),1);
      const deleteButton=list.locator(del);
      page.once('dialog',dialog=>dialog.dismiss());
      await deleteButton.press('Enter');
      await visible(deleteButton);
      assert(await deleteButton.evaluate(node=>node===document.activeElement));
      page.once('dialog',dialog=>dialog.accept());
      await deleteButton.press('Enter');
      await hidden(deleteButton);
      assert(await list.evaluate(node=>node===document.activeElement || node.contains(document.activeElement)&&document.activeElement.matches('.birth-record-main')));
      page.once('dialog',dialog=>dialog.accept());
      await list.locator(foreign).locator('.birth-record-title').click();
      const stop=page.locator(ziwei?'#zwBirthTimeUnknown':'#locationSearch');
      await visible(stop);
      assert(await stop.evaluate(node=>node===document.activeElement));
    }
    console.log('PASS Edge 八字/紫微整行、长标题、焦点与独立删除、A–Z；三页工具栏与去入口留函数');
  } finally { await ctx.close(); }
}

async function dailySyncFlow(browser) {
  const ctx=await browser.newContext({viewport:{width:1440,height:900},timezoneId:'Asia/Shanghai',reducedMotion:'reduce'});
  try {
    const fixture=seed()[baziKey].slice(0,2);
    await ctx.addInitScript(({key,rows})=>{
      if(!sessionStorage.getItem('daily-sync-seeded')){
        localStorage.setItem(key,JSON.stringify(rows.slice(0,1)));
        sessionStorage.setItem('daily-sync-seeded','1');
      }
    },{rows:fixture,key:baziKey});
    await ctx.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
    const page=await ctx.newPage(), errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(url('daily.html'));
    await page.waitForFunction(()=>activeDay?.entries?.length===0);
    const selector=page.locator('#profileSelect');
    const first=await selector.inputValue();
    await page.locator('#eventText').fill('联测日记保留');
    await page.locator('#eventSubmit').click();
    await visible(page.locator('#eventList').getByText('联测日记保留'));
    const original=await page.evaluate(()=>JSON.stringify(activeDay));
    fixture[0].bazi.person='八字来源改名';
    await page.evaluate(({key,rows})=>localStorage.setItem(key,JSON.stringify([...rows,{bazi:{pillars:{},time:{used:{}}}}])),{key:baziKey,rows:fixture});
    await page.reload();
    await page.waitForFunction(()=>document.querySelector('#profileSelect').options.length===2 && activeDay?.entries?.length===1);
    assert(!await selector.innerText().then(text=>text.includes('八字来源改名')));
    assert.equal(await page.evaluate(()=>JSON.stringify(activeDay)),original);
    const second=await selector.locator('option').evaluateAll((options,first)=>options.find(node=>node.value!==first).value,first);
    assert.equal(await page.getByRole('button',{name:'同步已有八字档案'}).count(),0);
    assert.equal(await page.evaluate(()=>typeof syncBaziProfiles),'function');
    await visible(page.getByRole('button',{name:'导入备份'}));
    const downloadEvent=page.waitForEvent('download');
    await page.getByRole('button',{name:'导出全部'}).click();
    const stream=await (await downloadEvent).createReadStream(),chunks=[];
    for await(const chunk of stream)chunks.push(chunk);
    const backup=JSON.parse(Buffer.concat(chunks).toString());
    assert.equal(backup.version,3);
    assert.equal(backup.profiles.length,2);
    assert(!('dismissed' in backup));
    async function removeSecond(){
      await selector.selectOption(second);
      await page.waitForFunction(id=>activeProfile?.id===id,second);
      page.once('dialog',dialog=>dialog.accept());
      await page.locator('#deleteProfileButton').click();
      await page.waitForFunction(()=>document.querySelector('#profileSelect').options.length===1);
      assert(await page.evaluate(id=>JSON.parse(localStorage.getItem(DISMISSED_PROFILES_STORAGE)).includes(id),second));
    }
    await removeSecond();
    await page.reload();
    await page.waitForFunction(()=>activeDay?.entries?.length===1);
    assert.equal(await selector.locator('option').count(),1);
    await page.evaluate(()=>localStorage.setItem('bazi_records','{原样保留'));
    await page.reload();
    await visible(page.locator('#eventList').getByText('联测日记保留'));
    assert.match(await page.locator('#appStatus').textContent(),/八字保存记录格式异常。请保留原始数据。/);
    assert.equal(await raw(page,baziKey),'{原样保留');
    page.on('dialog',dialog=>dialog.dismiss());
    await page.locator('#importFile').setInputFiles({name:'daily.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(backup))});
    await page.waitForFunction(id=>[...document.querySelector('#profileSelect').options].some(option=>option.value===id),second);
    assert(!await page.evaluate(id=>JSON.parse(localStorage.getItem(DISMISSED_PROFILES_STORAGE)).includes(id),second));
    page.removeAllListeners('dialog');
    await removeSecond();
    await page.locator('#profileCreateToggle').click();
    await page.locator('#profileName').fill('手动重建白甲');
    await page.locator('.daily-gender-options label').filter({hasText:'女'}).click();
    await page.evaluate(()=>dailyDateInput.setDate('solar',{year:1992,month:5,day:2},{hour:8,minute:20}));
    await page.locator('#dailyBeijing').check();
    await page.locator('#profileCreateForm button[type=submit]').click();
    await page.waitForFunction(id=>document.querySelector('#profileSelect').value===id,second);
    assert(!await page.evaluate(id=>JSON.parse(localStorage.getItem(DISMISSED_PROFILES_STORAGE)).includes(id),second));
    const external=seed()[ziweiKey];
    const same=ziweiRow('same','紫微同人','1992-05-02','08:20');
    const ziweiRaw=JSON.stringify([external[1],external[2],same]);
    await page.evaluate(({key,value})=>localStorage.setItem(key,value),{key:ziweiKey,value:ziweiRaw});
    await page.reload();
    await page.waitForFunction(()=>document.querySelector('#profileSelect').options.length===3);
    assert.match(await selector.innerText(),/紫微原档/);
    assert.doesNotMatch(await selector.innerText(),/紫微同人|缺地点旧档/);
    assert.equal(await raw(page,ziweiKey),ziweiRaw);
    assert.equal(await raw(page,baziKey),'{原样保留');
    const baziRaw=JSON.stringify([...fixture,baziRow('bazi-fresh','损坏仍同步',{year:1990,month:1,day:3,hour:10,minute:4})]);
    await page.evaluate(({baziKey,baziRaw,ziweiKey})=>{
      localStorage.setItem(baziKey,baziRaw);localStorage.setItem(ziweiKey,'{"坏源":true}');
    },{baziKey,baziRaw,ziweiKey});
    await page.reload();
    await page.waitForFunction(()=>document.querySelector('#profileSelect').options.length===4);
    assert.match(await page.locator('#appStatus').textContent(),/紫微保存记录格式异常/);
    assert.equal(await raw(page,baziKey),baziRaw);
    assert.equal(await raw(page,ziweiKey),'{"坏源":true}');
    await capture(page.locator('.profile-deck'),'daily-auto-profile-1440');
    assert.deepEqual(errors,[]);
    console.log('PASS Edge 日运每次增量同步、旧日记不变、删除防复活、损坏降级、备份恢复和手动同 ID 重建');
  } finally { await ctx.close(); }
}

async function liuyaoAiUx(page,width) {
  await page.locator("#question").fill("地球上有没有外星人？");
  await page.evaluate(()=>finishCast("manual",[7,8,7,8,7,8],collectMeta()));
  const box=page.locator("#aiBox"),clock=page.locator("#liuyaoAiPending");
  assert.equal(await page.evaluate(()=>LiuyaoUseGod.classify(currentRecord).target.category),"existence");
  assert.doesNotMatch(await page.locator("#verdictCard").innerText(),/把这件事办成/);
  const dir=process.env.STAGE8_SCREENSHOT_DIR;
  const shot=(locator,name)=>dir?locator.screenshot({path:path.join(dir,"liuyao-"+width+"-"+name+".png"),animations:"disabled"}):Promise.resolve();
  await shot(page.locator("#verdictCard"),"existence");await shot(box,"first");
  await page.evaluate(()=>{
    localStorage.setItem("qimen_deepseek_api_key","offline-mock");
    window.__lyCalls=[];window.__lyRelease=null;
    window.fetch=(url,options)=>{window.__lyCalls.push(JSON.parse(options.body));return new Promise(resolve=>{window.__lyRelease=resolve})};
    window.__oldPlate=document.getElementById("plateRows");
  });
  const finish=answer=>page.evaluate(value=>window.__lyRelease(new Response(JSON.stringify({choices:[{message:{content:value},finish_reason:"stop"}]}),{status:200})),answer);
  await page.locator("#btnAI").click();
  await page.waitForFunction(()=>window.__lyCalls.length===1&&document.querySelector("#liuyaoAiPending time").textContent!=="00:00");
  await shot(box,"timer");
  await finish("**依卦象偏有。**【U01】");
  await clock.waitFor({state:"hidden"});
  assert.equal(await page.locator(".ai-turn").count(),1);
  assert.equal(await page.evaluate(()=>__oldPlate===document.getElementById("plateRows")&&currentPlateFocus==="useGod"),true);
  assert.doesNotMatch(await page.locator("#aiHistory").innerText(),/U01|\*\*/);
  await box.getByRole("button",{name:"一键收起"}).click();
  assert.equal(await page.locator(".ai-turn[open]").count(),0);
  await shot(box,"collapsed");
  await page.locator("#aiFollowupQuestion").fill("现实中应该观察什么？");
  await shot(box,"followup");
  await page.locator("#aiFollowupQuestion").press("Control+Enter");
  await page.waitForFunction(()=>window.__lyCalls.length===2);
  await page.evaluate(()=>openRecord(currentRecord.id));
  await clock.waitFor({state:"hidden"});
  await finish("晚到的解读");
  assert.equal(await page.locator(".ai-turn").count(),1);
}

async function stage7Mobile(browser) {
  for (const width of [390,375,320]) {
    const context=await browser.newContext({viewport:{width,height:850},hasTouch:true,isMobile:true,reducedMotion:"reduce",timezoneId:"Asia/Shanghai"});
    try {
      const page=await context.newPage(), errors=[];
      page.setDefaultTimeout(7000);
      page.on("pageerror",error=>errors.push(error.message));
      await context.route("**/*",route=>new URL(route.request().url()).hostname==="127.0.0.1"?route.continue():route.abort());
      await context.addInitScript(()=>{localStorage.setItem('qimen_guide_seen_v1','1')});
      const focused=selector=>page.locator(selector).evaluate(el=>el===document.activeElement);
      async function textControls(selector) {
        const fields=page.locator(selector);
        assert(await fields.count());
        for(const el of await fields.all()){
          assert(await el.isVisible(),selector);
          assert(await el.evaluate(node=>{
            const box=node.getBoundingClientRect();
            return parseFloat(getComputedStyle(node).fontSize)>=16&&box.width>0&&box.left>=0&&box.right<=innerWidth+1;
          }),selector+" must fit at 16px");
        }
      }
      async function options(layout){
        const {title,rows,help,section,pop}=layout;
        const boxes=await Promise.all(rows.split(",").map(selector=>page.locator(selector.trim()).boundingBox()));
        const label=await page.locator(title).boundingBox();
        assert(label&&boxes.every(Boolean),section+" has visible labels and controls");
        assert(label.y+label.height<=boxes[0].y,section+" label leads the options");
        assert(Math.abs(boxes[0].y-boxes[1].y)<=2,section+" first two options aligned");
        if(width>320)assert(Math.abs(boxes[0].y-boxes[2].y)<=2,section+" all three options aligned");
        for(const box of boxes)assert(box.x>=0&&box.x+box.width<=width+1,section+" options fit");
        await capture(page.locator(section),layout.image+"-"+width);
        for(const button of await page.locator(help).all()){
          await button.click();
          const panel=page.locator(pop).filter({visible:true});
          await visible(panel);
          assert(await panel.evaluate(el=>{const b=el.getBoundingClientRect();return b.left>=0&&b.right<=innerWidth+1&&b.top>=0&&b.bottom<=innerHeight+1}),"help bubble inside viewport");
          await page.keyboard.press("Escape");
          await hidden(panel);
          await button.click();
          const target=await button.boundingBox();
          await page.mouse.click(target.x+target.width/2,target.y+target.height/2);
          await hidden(panel);
        }
        await fits(page,section);
      }
      async function focusPanel(trigger, focus, panel, name) {
        await page.locator(trigger).click();
        assert(await focused(focus),name+" initial focus");
        await capture(page.locator(panel),name+"-"+width);
        await page.keyboard.press("Escape");
        await hidden(page.locator(panel));
        assert(await focused(trigger),name+" restores focus");
      }
      await page.goto(url("bazi.html"));
      const baziOptions={title:"#timeBasisLabel",rows:"#useBeijingTime,#useTrueSolar,#useDaylightSaving",help:".birth-time-options .explain-help-button",section:".birth-time-options",image:"bazi-time-options",pop:".birth-time-options .explain-help-popover[aria-hidden=false]"};
      await options(baziOptions);
      await focusPanel("#bzDictBtn",".bz-dict-x",".bz-dict-panel","bazi-dictionary");
      await page.locator("#useTrueSolar").check();
      await page.locator("#birthLocationDisplay").click();
      await textControls("#locationSearch");
      await page.locator("[data-home-view=history]").click();
      await textControls("#baziHistorySearch");
      await page.goto(url("ziwei.html"));
      const ziweiOptions={title:".zw-time-label",rows:"#zwBeijingOption input,#zwSolarOption input,#useDaylightSaving",help:"#zwTimeOptions .zw-help",section:"#zwTimeOptions",image:"ziwei-time-home",pop:".zw-pop-sheet"};
      await options(ziweiOptions);
      await focusPanel("#zwDictBtn",".zw-dict-x",".zw-dict-panel","ziwei-dictionary");
      await page.locator("#zwSolarOption input").check();
      await focusPanel("#locationTrigger","#locationTrigger","#locationPanel","ziwei-location");
      await page.locator("#zwBeijingOption input").check();
      await page.locator("#zwBuildBirth").click();
      await visible(page.locator("#chartPanel"));
      const chart=await page.locator("#chartPanel").boundingBox();
      await page.locator("#entryEdit").click();
      await options({...ziweiOptions,image:"ziwei-time-edit"});
      await page.locator("[data-zw-tab=luck]").click();
      const luck=await page.locator(".horoscope-card").boundingBox();
      assert(Math.abs(chart.x-luck.x)<=1&&Math.abs(chart.width-luck.width)<=1,"Ziwei luck and natal card align");
      await textControls(".cn-dt:has(#targetDate) .cn-dt-year, .cn-dt:has(#targetDate) select");
      assert(await page.locator("#zwTimeline").evaluate(el=>{el.scrollLeft=60;return el.scrollLeft>0&&el.scrollWidth>el.clientWidth}));
      await capture(page.locator(".horoscope-card"),"ziwei-luck-"+width);
      await fits(page,"Ziwei luck");
      await page.goto(url("index.html"));
      await page.locator("#useTrueSolar").check();
      await focusPanel("#eventLocationDisplay","#eventLocationDisplay","#eventLocationPanel","qimen-location");
      await page.locator("#qimenBaziLink > summary").click();
      await page.getByRole("button",{name:"新建八字"}).click();
      await page.locator("#qimenBaziTrueSolar").check();
      await textControls(".cn-dt:has(#qimenBaziDate) .cn-dt-year, .cn-dt:has(#qimenBaziDate) select, .cn-dt:has(#qimenBaziTime) select, #qimenBaziLocationSearch");
      await fits(page,"Qimen birth profile");
      await page.goto(url("liuyao.html"));
      await textControls("#castTimePicker .cn-dt-year, #castTimePicker select");
      assert(await page.locator("#castTimePicker").evaluate(el=>{
        const boxes=['.cn-dt-year','.cn-dt-month','.cn-dt-day','.cn-dt-hour','.cn-dt-minute','.cast-now-btn'].map(s=>el.querySelector(s).getBoundingClientRect());
        return Math.abs(boxes[0].top-boxes[1].top)<=2 && Math.abs(boxes[1].top-boxes[2].top)<=2
          && boxes[3].top>=boxes[0].bottom-1
          && Math.abs(boxes[3].top-boxes[4].top)<=2 && Math.abs(boxes[4].top-boxes[5].top)<=2;
      }),"Liuyao mobile time grid puts Y/M/D on row 1 and H/M/Now on row 2");
      await page.locator("#question").fill("朋友欠我的钱能要回来吗");
      await page.evaluate(()=>finishCast("manual",[7,8,7,8,7,8],collectMeta()));
      await page.locator("#whyDetails > summary").click();
      const first=page.locator(".vd-table tbody tr").first();
      assert(await first.evaluate(row=>{const b=[...row.cells].map(c=>c.getBoundingClientRect());return b.length===3&&b[0].bottom<=b[1].top&&b[1].bottom<=b[2].top&&b.every(cell=>cell.width>100)}));
      assert.deepEqual(await first.locator("td").evaluateAll(cells=>cells.map(c=>document.getElementById(c.headers)?.textContent)),["层次","依据","出处"]);
      await capture(first,"liuyao-verdict-evidence-"+width);
      await focusPanel("#btnUseGodLibraryStrip",".ug-library-close","#useGodLibrary","liuyao-usegod-library");
      await page.locator("#reviewBox > summary").click();
      await textControls(".cn-dt:has(#reviewObserved) .cn-dt-year, .cn-dt:has(#reviewObserved) select");
      await page.locator("#tabHistory").click();
      await page.locator(".history-advanced > summary").click();
      await textControls(".cn-dt:has(#historyDateFrom) .cn-dt-year, .cn-dt:has(#historyDateFrom) select, .cn-dt:has(#historyDateTo) .cn-dt-year, .cn-dt:has(#historyDateTo) select");
      await fits(page,"Liuyao history and date inputs");
      assert.deepEqual(errors,[]);
      console.log("PASS Edge Stage 7 mobile UX "+width);
    } finally { await context.close(); }
  }
}


async function stage9FirstPaint(browser) {
  const dir=process.env.STAGE9B_SCREENSHOT_DIR || process.env.STAGE9_SCREENSHOT_DIR;
  const targets={
    bazi:['.top','#entryPanel','#birthYear','#solarPreview'],
    index:['.top','#qmSetup','#year','#month'],
    liuyao:['.top','#question','#castTimePicker','#castTimeInfo']
  };
  const scriptUrl=u=>/\.js(?:\?|$)/.test(u.pathname+u.search);
  for(const [name,selectors] of Object.entries(targets)){
    for(const width of [390,1280]){
      const context=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce',timezoneId:'Asia/Shanghai'});
      try{
        const page=await context.newPage(),blocked=new Set(),errors=[],fonts=[];
        await page.addInitScript(()=>{window.requestIdleCallback=()=>0});
        page.on('pageerror',error=>errors.push(error.message));
        page.on('response',response=>{if(new URL(response.url()).pathname.endsWith('.woff2'))fonts.push([response.url(),response.status()])});
        await page.clock.setFixedTime(new Date('2026-12-07T04:05:00Z'));
        await context.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
        await page.route(scriptUrl,route=>{blocked.add(route.request().url());return route.abort()});
        const layout=()=>page.locator(selectors.join(',')).evaluateAll(nodes=>nodes.map(node=>{const r=node.getBoundingClientRect();return [r.y,r.height]}));
        await page.goto(url(name+'.html'));
        await page.evaluate(()=>document.fonts.ready);
        const scripts=await page.locator('script[src]').evaluateAll(nodes=>nodes.map(node=>node.src));
        assert(scripts.length&&scripts.every(src=>blocked.has(src)));
        assert.equal(await page.locator('.page-intro .pm-eyebrow').count(),1);
        if(name==='bazi'){
          assert(await page.locator('#bzDictBtn').isVisible());
          assert.equal(await page.locator('#birthYear').inputValue(),'2026');
          assert.equal(await page.locator('#birthMinute').inputValue(),'5');
        }
        if(name==='index'){
          assert.equal(await page.locator('#year').inputValue(),'2026');
          assert.equal(await page.locator('#minute').inputValue(),'5');
          assert.equal(await page.locator('#qimenBaziRecord option').count(),1);
        }
        if(name==='liuyao'){
          assert.equal(await page.locator('.coin-zi[aria-hidden=true] i').count(),12);
          assert.equal(await page.locator('.skip').getAttribute('href'),'#main');
        }
        const before=await layout();
        if(dir)await page.screenshot({path:path.join(dir,name+'-prejs-'+width+'.png'),fullPage:true,animations:'disabled'});
        await page.unroute(scriptUrl);
        fonts.length=0;
        await page.reload();
        await page.evaluate(async()=>{await document.fonts.load('600 20px "Premium Serif"');await document.fonts.ready});
        assert(fonts.length>0&&fonts.every(([,status])=>status===200),name+' font responses '+JSON.stringify(fonts));
        const after=await layout();
        const maxShift=Math.max(...after.flatMap((r,i)=>r.map((v,j)=>Math.abs(v-before[i][j]))));
        assert(maxShift<=4,name+' '+width+'px first-paint drift '+maxShift+' CSS px '+JSON.stringify({before,after}));
        const desktopLiuyao=name==='liuyao'&&width===1280;
        if(desktopLiuyao){
          assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),1280);
          assert(await page.locator('.pm-hero-ring').evaluate(el=>el.getBoundingClientRect().right<=1280),'hero ring must stay within the 1280px viewport');
        }
        const postPath=(desktopLiuyao&&process.env.LIUYAO_1280_SCREENSHOT)||(dir?path.join(dir,name+'-postjs-'+width+'.png'):undefined);
        if(postPath||desktopLiuyao){
          const png=await page.screenshot({path:postPath,fullPage:true,animations:'disabled'});
          if(desktopLiuyao)assert.equal(png.readUInt32BE(16),1280,'full-page PNG width must be exactly 1280 pixels');
        }
        assert.equal(await page.locator('.page-intro .pm-eyebrow').count(),1);
        if(name==='bazi'){
          const dict=page.locator('#bzDictBtn');
          assert.equal(await dict.count(),1);
          assert.match(await dict.locator('i').textContent(),/\d+ 条/);
          await dict.press('Enter');
          await visible(page.locator('.bz-dict-panel'));
          await page.keyboard.press('Escape');
          await hidden(page.locator('.bz-dict-panel'));
          assert(await dict.evaluate(el=>el===document.activeElement));
        }
        if(name==='index')assert.equal(await page.locator('#month option').count(),12);
        if(name==='liuyao'){
          assert.match(await page.locator('#castTime').inputValue(),/2026-12-07T12:05/);
          const resources=await page.evaluate(()=>performance.getEntriesByType('resource').map(entry=>entry.name));
          assert(!resources.some(url=>/\/bazi-(?:engine|shensha)\.js/.test(url)));
          if(desktopLiuyao){
            const button=await page.locator('#tabHistory').boundingBox();
            assert(button.x>=0&&button.x+button.width<=width);
          }
        }
        assert.deepEqual(errors,[]);
        console.log('PASS Edge Pre-JS '+name+' '+width+'px max shift '+maxShift+' CSS px');
      } finally { await context.close(); }
    }
  }
}

async function stage9LazyAssets(browser) {
  const context=await browser.newContext({viewport:{width:390,height:900},timezoneId:'Asia/Shanghai',reducedMotion:'reduce',geolocation:{latitude:25.04,longitude:102.71},permissions:['geolocation']});
  let releaseLunar,releaseLocations;
  try{
    await context.addInitScript(()=>{window.requestIdleCallback=()=>0});
    const page=await context.newPage(),errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await context.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
    await context.addInitScript(()=>{localStorage.setItem('qimen_guide_seen_v1','1')});
    let lunarCalls=0, locationCalls=0;
    const lunarUrl='**/iztro.min.js', locationUrl='**/china-locations.js*';
    await page.route(lunarUrl,async route=>{lunarCalls++;await new Promise(resolve=>{releaseLunar=resolve});await route.continue()});
    await page.route(locationUrl,async route=>{
      locationCalls++;
      if(locationCalls===1){await new Promise(resolve=>{releaseLocations=resolve});await route.abort();return}
      await route.continue();
    });
    await page.goto(url('index.html'));
    assert.equal(lunarCalls,0);
    assert.equal(locationCalls,0);
    const lunar=page.locator('#tabLunar');
    await lunar.click();
    await visible(page.locator('#qimenCalError').filter({hasText:'正在准备农历'}));
    assert.equal(lunarCalls,1,'pointerdown and click should share one request');
    await page.locator('#tabSolar').click();
    releaseLunar();
    await page.waitForFunction(()=>!!window.iztro?.astro);
    assert.equal(await lunar.getAttribute('aria-pressed'),'false','late response must not undo solar selection');
    await lunar.click();
    assert.equal(await lunar.getAttribute('aria-pressed'),'true');
    assert.equal(lunarCalls,1);
    await page.locator('#useTrueSolar').check();
    const place=page.locator('#eventLocationDisplay'),list=page.locator('#eventLocationList');
    await place.click();
    await visible(list.filter({hasText:'正在准备'}));
    await place.click();
    releaseLocations();
    await page.waitForFunction(()=>!document.querySelector('script[src*="china-locations"]'));
    assert.equal(await page.locator('#eventLocationPanel').isVisible(),false);
    assert.doesNotMatch(await list.textContent(),/暂不可用/,'closed panels must not get a late failure repaint');
    await place.click();
    await page.locator('#eventLocationSearch').fill('昆明');
    await visible(list.getByRole('button',{name:'云南省 昆明市',exact:true}));
    assert.equal(locationCalls,2,'failed script must be removed and retry must dedupe');
    await page.unroute(locationUrl);
    await page.route(locationUrl,r=>r.abort());
    await page.reload();
    await page.locator('#useTrueSolar').check();
    await page.locator('#qimenGeolocate').click();
    await page.waitForFunction(()=>document.getElementById('longitude').value==='102.71');
    assert.equal(await place.textContent(),'当前位置');

    await page.unroute(lunarUrl);
    await page.goto(url('bazi.html'));
    await page.evaluate(()=>SharedBirthProfiles.storeDraft(sessionStorage,{person:'待恢复草稿',gender:'female',calendarType:'lunar',
      sourceDate:{year:2025,month:6,day:3,isLeap:true}}));
    await page.route(lunarUrl,r=>r.abort());
    await page.reload();
    await visible(page.locator('#solarPreview').filter({hasText:'农历换算暂不可用'}));
    assert(await page.evaluate(()=>!!SharedBirthProfiles.peekDraft(sessionStorage)));
    assert.equal(await page.locator('#personName').inputValue(),'');
    await page.unroute(lunarUrl);
    await page.locator('#baziDraftRetry').click();
    await page.waitForFunction(()=>document.getElementById('personName').value==='待恢复草稿');
    assert.equal(await page.evaluate(()=>SharedBirthProfiles.peekDraft(sessionStorage)),null);
    assert(await page.locator('#birthTimeUnknown').isChecked());

    let releaseRecords,recordCalls=0;
    await page.route('**/record-alpha-index.js*',async route=>{
      recordCalls++;
      await new Promise(resolve=>{releaseRecords=resolve});
      await route.continue();
    });
    await page.reload();
    const records=page.locator('[data-home-view=history]');
    await records.click();
    await visible(page.locator('#baziHistorySearch'));
    assert.equal(recordCalls,1);
    await page.locator('#homeNewBazi').click();
    releaseRecords();
    await page.waitForFunction(()=>!!window.RecordAlphaIndex);
    assert.equal(await page.locator('#baziHistorySort [data-record-alpha]').count(),0,'do not mount after leaving records');
    await records.click();
    await visible(page.locator('#baziHistorySort [data-record-alpha]'));
    assert.equal(recordCalls,1);

    let releaseEngine;
    await page.route('**/shared-boot.bundle.js*',async route=>{
      await new Promise(resolve=>{releaseEngine=resolve});
      await route.continue();
    });
    await page.goto(url('bazi.html'),{waitUntil:'commit'});
    await visible(page.locator('#birthMonth'));
    await page.locator('#personName').fill('脚本到达前已填');
    await page.locator('#birthMonth').selectOption('4');
    await page.locator('#birthYear').fill('');
    releaseEngine();
    await page.waitForLoadState('domcontentloaded');
    assert.equal(await page.locator('#personName').inputValue(),'脚本到达前已填');
    assert.equal(await page.locator('#birthMonth').inputValue(),'4');
    assert.equal(await page.locator('#birthYear').inputValue(),'');
    assert.equal(await page.locator('#birthMonth option').count(),12);
    assert.deepEqual(errors,[]);
    console.log('PASS Edge 资产意图抢跑、URL 请求去重、反选/关面板、失败重试、GPS 与农历草稿保留');
  } finally { releaseLunar?.();releaseLocations?.();await context.close(); }
}


async function stage9BFirstPaintAndAssets(browser) {
  const dir=process.env.STAGE9B_SCREENSHOT_DIR;
  for(const name of ['ziwei','daily']){
    for(const width of [390,1280]){
      const page=await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce',timezoneId:'Asia/Shanghai'});
      try{
        const responses=[],errors=[];
        page.on('response',res=>{if(new URL(res.url()).pathname.endsWith('.woff2'))responses.push(res.status())});
        page.on('pageerror',error=>errors.push(error.message));
        await page.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
        await page.goto(url(name+'.html'));
        if(name==='daily')await page.locator('#profileCreator').waitFor({state:'visible'});
        await page.evaluate(async()=>{await document.fonts.load('600 20px "Premium Serif"');await document.fonts.ready});
        assert(responses.length>0&&responses.every(code=>code===200),name+' fonts '+responses);
        assert.deepEqual(errors,[]);
        if(dir)await page.screenshot({path:path.join(dir,name+'-postjs-'+width+'.png'),fullPage:true,animations:'disabled'});
      }finally{await page.close()}
    }
  }

  const context=await browser.newContext({viewport:{width:390,height:900},reducedMotion:'reduce',timezoneId:'Asia/Shanghai'});
  try{
    await context.addInitScript(()=>{window.requestIdleCallback=()=>0;localStorage.setItem('qimen_guide_seen_v1','1')});
    await context.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
    const page=await context.newPage(),errors=[],requested=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.on('request',request=>requested.push(new URL(request.url()).pathname));
    const chartAssets=()=>requested.filter(path=>/\/(?:bazi-(?:shensha|engine)|qimen-birth-link)\.js$/.test(path));
    await page.goto(url('index.html'));
    await page.locator('#qimenCast').click();
    assert.equal(chartAssets().length,0,'ordinary Qimen cast must stay cold');
    await page.evaluate(()=>{
      localStorage.setItem('qimen_deepseek_api_key','mock-qimen-key');
      window.fetch=()=>Promise.resolve(new Response(JSON.stringify({choices:[{message:{content:'模拟奇门回答。'},finish_reason:'stop'}]}),{status:200}));
      document.getElementById('question').value='现在先处理哪一步？';
      return analyzeWithAI();
    });
    assert.equal(await page.evaluate(()=>aiHistory.length),1);
    assert.equal(chartAssets().length,0,'ordinary Qimen AI stays cold too');
    await page.evaluate(row=>localStorage.setItem('ziwei_records_v1',JSON.stringify([row])),ziweiRow('load-test','按需关联','1994-08-15','08:20'));
    await page.reload();
    let failures=0;
    const denyEngine=route=>{failures++;return route.abort()};
    await page.route('**/bazi-engine.js*',denyEngine);
    await page.locator('#qimenBaziLink summary').click();
    const combo=page.locator('#qimenBaziRecord');
    await combo.selectOption('ziwei:load-test');
    await visible(page.locator('#qimenBaziSummary').filter({hasText:'暂不可用'}));
    assert(failures>0);
    assert.equal(await page.evaluate(()=>qimenLinkedBazi),null);
    await page.unroute('**/bazi-engine.js*',denyEngine);
    await combo.selectOption('ziwei:load-test');
    await page.waitForFunction(()=>qimenLinkedBazi?.sourceId==='load-test');
    const trio=chartAssets();
    assert(trio[0].endsWith('/bazi-shensha.js')&&trio.at(-1).endsWith('/qimen-birth-link.js'));
    await page.evaluate(async()=>{
      await AssetLoader.load('lunar');
      setQimenCalendar('lunar',{year:2025,month:6,day:3,hour:9,minute:30,isLeap:true});
      doPaiPan();
    });
    const linkedId=await page.evaluate(()=>currentAutoHistoryId);
    assert(linkedId);
    await page.reload();
    await page.locator('#qimenCast').click();
    const pureId=await page.evaluate(()=>currentAutoHistoryId);
    let releaseLunar,releaseBirth,beginLunar,beginBirth;
    const lunarStarted=new Promise(resolve=>{beginLunar=resolve}),birthStarted=new Promise(resolve=>{beginBirth=resolve});
    const gateLunar=new Promise(resolve=>{releaseLunar=resolve}),gateBirth=new Promise(resolve=>{releaseBirth=resolve});
    await page.route('**/iztro.min.js',async route=>{beginLunar();await gateLunar;await route.continue()});
    await page.route('**/bazi-shensha.js*',async route=>{beginBirth();await gateBirth;await route.continue()});
    const pending=page.evaluate(id=>loadHistory(id,'auto'),linkedId);
    try {
      await Promise.all([lunarStarted,birthStarted]);
      releaseLunar();
      await page.waitForFunction(()=>!!window.iztro?.astro);
      assert.equal(await page.evaluate(()=>currentAutoHistoryId),pureId);
      await page.evaluate(()=>clearQimenLinkedBazi());
    }finally{releaseLunar();releaseBirth()}
    await pending;
    assert.equal(await page.locator('#qimenCalError').textContent(),'');
    assert.equal(await page.evaluate(()=>currentAutoHistoryId),pureId,'cancelled historical switch must leave the current plate');
    await page.evaluate(id=>loadHistory(id,'auto'),linkedId);
    assert.deepEqual(await page.evaluate(()=>[currentCal,qimenLinkedBazi?.sourceId]),['lunar','load-test']);
    await page.unroute('**/iztro.min.js');
    await page.unroute('**/bazi-shensha.js*');

    requested.length=0;
    await page.goto(url('bazi.html'));
    assert.equal(requested.filter(path=>/\/bazi-(?:engine|shensha|visuals|glossary)\.js$/.test(path)).length,0);
    await page.locator('#useTrueSolar').check();
    assert.equal(await page.evaluate(()=>buildBazi()),false);
    assert.equal(chartAssets().length,0,'missing location should be validated before a programmatic build');
    const solarSamples=await page.evaluate(()=>{
      const results=[];
      for (const [hour,lng] of [[0,75],[23,135]]) {
        const input={year:1992,month:1,day:1,hour,minute:hour?50:10};
        const location={name:'测试坐标',lng,lat:null};
        birthDateInput.setDate('solar',input,input);
        selectedLocation=location;
        const preview=getUsedTime();
        results.push({input,location,used:preview.used,correction:preview.correction});
      }
      selectedLocation=null;
      return results;
    });
    assert.deepEqual(solarSamples.map(row=>[Math.sign(row.correction),row.used.day]),[[-1,31],[1,2]]);
    await page.locator('#useBeijingTime').check();
    await page.locator('#personName').fill('等待资源的命主');
    await page.route('**/bazi-visuals.js*',route=>route.abort());
    await page.locator('#btnBuild').click();
    await visible(page.locator('#solarPreview').filter({hasText:'资源暂不可用'}));
    assert.equal(await page.locator('#personName').inputValue(),'等待资源的命主');
    assert.equal(await page.evaluate(()=>currentBazi),null);
    await page.unroute('**/bazi-visuals.js*');
    await page.locator('#btnBuild').click();
    await visible(page.locator('#resultArea'));
    assert.equal(await page.evaluate(()=>currentBazi.person),'等待资源的命主');
    assert(await page.evaluate(samples=>samples.every(({input,location,used,correction})=>{
      const full=BaziEngine.buildBirthTime(input,location,true,false);
      return full.correction===correction&&JSON.stringify(full.used)===JSON.stringify(used);
    }),solarSamples),'cold true-solar preview agrees with the frozen engine for both midnight crossings');
    assert.deepEqual(errors,[]);
    console.log('PASS Edge 9B font HTTP 200, cold Qimen/Bazi, failure retry and atomic linked lunar history');
  }finally{await context.close()}
}

async function stage12ExperienceFlow(browser) {
  const context=await browser.newContext({viewport:{width:1440,height:960},reducedMotion:'reduce',timezoneId:'Asia/Shanghai'});
  try{
    const page=await context.newPage(),errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await context.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());

    // 1. 2B non-homepage pages must NOT auto-open spotlight tour; zero native inputs; footer replay works across all 5 pages
    for(const name of ['bazi','liuyao','ziwei','daily']){
      await page.goto(url(name+'.html'));
      await paint(page);
      const nativeCount=await page.locator('input[type="date"],input[type="time"],input[type="datetime-local"]').count();
      assert.equal(nativeCount,0,name+' must not have native date/time inputs');
      assert.equal(await page.locator('#siteGuideTour').count(),0,name+' must not auto-open homepage-only spotlight tour');
      const replay=page.locator('[data-guide-open]');
      await replay.scrollIntoViewIfNeeded();
      await visible(replay);
      await replay.click();
      const tour=page.locator('#siteGuideTour');
      await visible(tour);
      assert.match(await tour.textContent(),/不要既起奇门又起六爻/);
      await page.keyboard.press('Escape');
      await hidden(tour);
      assert(await replay.evaluate(el=>el===document.activeElement),name+' footer replay restores focus on Escape');
    }

    // 2. Homepage first-visit 3-step spotlight tour (1A + 2B) on desktop + mobile + scroll lock + persistence
    await page.evaluate(()=>localStorage.removeItem('qimen_guide_seen_v1'));
    await page.goto(url('index.html'));
    const tour=page.locator('#siteGuideTour');
    await visible(tour);
    assert.equal(await tour.getAttribute('data-step'),'1');
    assert.match(await tour.textContent(),/不要既起奇门又起六爻/);
    assert.deepEqual(await page.locator('.appbar .module-nav a.sgt-lit').evaluateAll(a=>a.map(n=>n.getAttribute('href'))),['index.html','liuyao.html']);
    // Verify scroll lock while spotlight tour is open (wheel + programmatic scroll stay pinned at top)
    assert(await page.evaluate(()=>document.documentElement.classList.contains('sgt-lock')),'html.sgt-lock active during tour');
    await page.mouse.wheel(0,600);
    await page.evaluate(()=>window.scrollTo(0,500));
    await paint(page);
    assert.equal(await page.evaluate(()=>window.scrollY),0,'page must stay locked at top while spotlight tour is open');
    // Clicking dim veil advances Step 1 -> Step 2 (八字 · 紫微)
    await page.mouse.click(20,500);
    assert.equal(await tour.getAttribute('data-step'),'2');
    assert.deepEqual(await page.locator('.appbar .module-nav a.sgt-lit').evaluateAll(a=>a.map(n=>n.getAttribute('href'))),['bazi.html','ziwei.html']);
    // Clicking Next advances Step 2 -> Step 3 (日运)
    await tour.locator('.sgt-next').click();
    assert.equal(await tour.getAttribute('data-step'),'3');
    assert.deepEqual(await page.locator('.appbar .module-nav a.sgt-lit').evaluateAll(a=>a.map(n=>n.getAttribute('href'))),['daily.html']);
    // Clicking 开始使用 closes & releases scroll lock & persists seen flag
    await tour.locator('.sgt-next').click();
    await hidden(tour);
    assert.equal(await page.evaluate(()=>document.documentElement.classList.contains('sgt-lock')),false,'html.sgt-lock released after tour');
    assert.equal(await page.locator('.appbar .module-nav a.sgt-lit').count(),0);
    assert.equal(await page.evaluate(()=>localStorage.getItem('qimen_guide_seen_v1')),'1');
    await page.reload();
    await paint(page);
    assert.equal(await tour.count(),0,'homepage must not re-open spotlight tour after completion');
    // Verify 390px mobile spotlight tour fits cleanly inside viewport with zero horizontal overflow
    await page.setViewportSize({width:390,height:844});
    await paint(page);
    await page.locator('[data-guide-open]').click();
    await visible(tour);
    const mobCard=await tour.locator('.sgt-card').boundingBox();
    assert(mobCard && mobCard.x>=8 && mobCard.x+mobCard.width<=382,'mobile spotlight card fits 390px viewport: '+JSON.stringify(mobCard));
    await fits(page,'Mobile spotlight tour');
    await tour.locator('.sgt-skip').click();
    await hidden(tour);
    await page.setViewportSize({width:1440,height:960});
    await paint(page);

    // 3. Shared 3-level cascade + smart full-path search on Bazi
    await page.goto(url('bazi.html'));
    assert(await page.locator('#useBeijingTime').isChecked(),'Bazi defaults to Beijing time');
    await hidden(page.locator('#birthLocationField'));
    await page.locator('#useTrueSolar').check();
    await visible(page.locator('#birthLocationField'));
    await page.locator('#birthLocationDisplay').click();
    await visible(page.locator('#locationCascade .loc-province'));
    await page.locator('#locationCascade .loc-province').selectOption('云南省');
    await page.locator('#locationCascade .loc-city').selectOption('曲靖市');
    await page.locator('#locationCascade .loc-district').selectOption({label:'师宗县'});
    assert.match(await page.locator('#birthLocationDisplay').textContent(),/师宗县/);
    await page.locator('#birthLocationDisplay').click();
    await page.locator('#locationCascade .loc-province').selectOption('北京市');
    await hidden(page.locator('#locationCascade .loc-district'));
    await page.locator('#locationCascade .loc-city').selectOption({label:'朝阳区'});
    assert.match(await page.locator('#birthLocationDisplay').textContent(),/朝阳区/);
    await page.locator('#birthLocationDisplay').click();
    await page.locator('#locationCascade .loc-province').selectOption('广东省');
    await page.locator('#locationCascade .loc-city').selectOption('东莞市');
    await hidden(page.locator('#locationCascade .loc-district'));
    assert.match(await page.locator('#birthLocationDisplay').textContent(),/东莞市/);
    await page.locator('#birthLocationDisplay').click();
    await page.locator('#locationSearch').fill('云南省曲靖市师宗县');
    assert.match(await page.locator('#locationList button').first().textContent(),/师宗县/);
    await page.locator('#locationSearch').fill('曲靖市');
    const qjList=await page.locator('#locationList button').allTextContents();
    assert(qjList.length>=5&&/曲靖市/.test(qjList[0])&&qjList.some(t=>/麒麟区/.test(t))&&qjList.some(t=>/师宗县/.test(t)));

    // 4. Ziwei non-sticky tabs, center palace readability & flying-star yield, unified #targetDatePicker
    await page.goto(url('ziwei.html'));
    assert(await page.locator('#zwBeijingOption input').isChecked());
    await page.locator('#zwBuildBirth').click();
    await visible(page.locator('#chartPanel'));
    assert.equal(await page.locator('#zwTabs').evaluate(el=>getComputedStyle(el).position),'relative');
    assert.equal(await page.locator('.center-content').evaluate(el=>getComputedStyle(el).zIndex),'6');
    await page.locator('#chartGrid .palace').first().click();
    assert.equal(await page.locator('.center-content').evaluate(el=>getComputedStyle(el).zIndex),'6');
    await page.locator('[data-zw-layer="fly"]').click();
    assert.equal(await page.locator('#chartGrid').evaluate(el=>el.classList.contains('zw-busy')),true);
    assert.equal(await page.locator('.center-content').evaluate(el=>getComputedStyle(el).zIndex),'2');
    await page.locator('[data-zw-tab="luck"]').click();
    await page.locator('.cn-dt:has(#targetDate) .cn-dt-year').fill('2028');
    await page.locator('.cn-dt:has(#targetDate) .cn-dt-month').selectOption('5');
    await page.locator('.cn-dt:has(#targetDate) .cn-dt-day').selectOption('15');
    assert.equal(await page.locator('#targetDate').inputValue(),'2028-05-15');

    // 5. Daily unnamed synced profile (created by Ziwei above) + activeDate change dispatch + invalid year restore + reset sync + geometry
    await page.goto(url('daily.html'));
    await visible(page.locator('#workspace'));
    assert.match(await page.locator('#profileSelect option').first().textContent(),/未命名（1990-01-01）/);
    assert.equal(await page.evaluate(()=>activeProfile.name),'未命名');
    const yearBox=await page.locator('.daily-active-dt .cn-dt-year').boundingBox();
    assert(yearBox && yearBox.width>=66,'Daily activeDate year input must not be crushed: '+JSON.stringify(yearBox));
    // Verify changing Chinese date selects ACTUALLY triggers onchange -> loadDay()
    await page.locator('.daily-active-dt .cn-dt-year').fill('2025');
    await page.locator('.daily-active-dt .cn-dt-month').selectOption('5');
    await page.locator('.daily-active-dt .cn-dt-day').selectOption('20');
    await page.waitForFunction(()=>activeDay?.date==='2025-05-20');
    // Verify invalid out-of-range year restores on blur (zero desync between visible UI and hidden value)
    await page.locator('.daily-active-dt .cn-dt-year').fill('1899');
    await page.locator('.daily-active-dt .cn-dt-year').blur();
    assert.equal(await page.locator('.daily-active-dt .cn-dt-year').inputValue(),'2025');
    assert.equal(await page.locator('#activeDate').inputValue(),'2025-05-20');
    // Verify leap-year clamping (2024-02-29 -> 2025-02-28)
    await page.locator('.daily-active-dt .cn-dt-year').fill('2024');
    await page.locator('.daily-active-dt .cn-dt-month').selectOption('2');
    await page.locator('.daily-active-dt .cn-dt-day').selectOption('29');
    await page.waitForFunction(()=>activeDay?.date==='2024-02-29');
    await page.locator('.daily-active-dt .cn-dt-year').fill('2025');
    await page.locator('.daily-active-dt .cn-dt-year').blur();
    await page.waitForFunction(()=>activeDay?.date==='2025-02-28');
    await page.locator('#eventTimeHour').selectOption('10');
    await page.locator('.daily-event-dt .cn-dt-minute').selectOption('25');
    await page.locator('#eventText').fill('中文时间重置校验');
    await page.locator('#eventSubmit').click();
    await page.locator('#eventList').getByText('中文时间重置校验').waitFor();
    const afterReset=await page.evaluate(async()=>{
      document.getElementById('eventForm').reset();
      document.getElementById('eventTime').value='17:45';
      await Promise.resolve();
      return [document.getElementById('eventTime').value,document.getElementById('eventTimeHour').value,document.querySelector('.daily-event-dt .cn-dt-minute').value];
    });
    assert.deepEqual(afterReset,['17:45','17','45'],'synchronous .value assignment after form.reset() must not be clobbered by reset microtask');
    // Verify mobile 390px Daily year input & profileSelect never clip + 320px left alignment + Daily wheel row height isolation
    await page.setViewportSize({width:390,height:844});
    await paint(page);
    const mobYear=await page.locator('.daily-active-dt .cn-dt-year').boundingBox();
    const mobProfile=await page.locator('#profileSelect').boundingBox();
    assert(mobYear && mobYear.width>=70,'Mobile Daily year input >= 70px: '+JSON.stringify(mobYear));
    assert(mobProfile && mobProfile.width>=170,'Mobile Daily #profileSelect >= 170px: '+JSON.stringify(mobProfile));
    assert.equal(await page.locator('.daily-active-dt .cn-dt-year').evaluate(el=>getComputedStyle(el).textAlign),'left');
    await page.locator('.daily-active-dt .cn-dt-year').click();
    await visible(page.locator('#yearWheelOverlay .yw-panel'));
    const dailyWheel=await page.evaluate(()=>{
      const overlay=document.getElementById('yearWheelOverlay');
      const vp=overlay.querySelector('.yw-viewport');
      const item=overlay.querySelector('.yw-item');
      return { itemH:item.offsetHeight, rows:Math.round(vp.clientHeight/(item.offsetHeight||36)), border:getComputedStyle(item).borderTopWidth };
    });
    assert.equal(dailyWheel.itemH,36,'Daily page button rules must not inflate wheel row height: '+JSON.stringify(dailyWheel));
    assert.equal(dailyWheel.rows,9);
    assert.equal(dailyWheel.border,'0px');
    await page.locator('#yearWheelOverlay .yw-cancel').click();
    await hidden(page.locator('#yearWheelOverlay'));
    await fits(page,'Daily Stage 12 mobile');
    await page.setViewportSize({width:320,height:667});
    await paint(page);
    await fits(page,'Daily Stage 12 320px');

    // 6. Full-site left alignment + Apple single-column 9-row year wheel (desktop popover & mobile sheet, solar pre-1900 & lunar guard)
    await page.setViewportSize({width:1440,height:900});
    await page.goto(url('bazi.html'));
    assert.equal(await page.locator('#birthYear').evaluate(el=>getComputedStyle(el).textAlign),'left');
    assert.match(await page.locator('#birthYear').evaluate(el=>getComputedStyle(el).backgroundImage),/data:image\/svg\+xml/);
    await page.locator('#birthYear').click();
    await visible(page.locator('#yearWheelOverlay .yw-panel'));
    const deskWheel=await page.evaluate(()=>{
      const overlay=document.getElementById('yearWheelOverlay');
      const vp=overlay.querySelector('.yw-viewport');
      const item=overlay.querySelector('.yw-item');
      const direct=overlay.querySelector('.yw-direct-input');
      return {
        isPopover:overlay.classList.contains('yw-popover')&&overlay.classList.contains('yw-open'),
        rows:Math.round(vp.clientHeight/(item.offsetHeight||34)),
        directFocused:document.activeElement===direct,
        itemCount:overlay.querySelectorAll('.yw-item').length,
      };
    });
    assert.equal(deskWheel.isPopover,true);
    assert.equal(deskWheel.rows,9,'Desktop year wheel must show 9 visible rows: '+JSON.stringify(deskWheel));
    assert.equal(deskWheel.directFocused,false,'Opening wheel must not auto-focus direct numeric input');
    assert(deskWheel.itemCount>=200);
    await page.locator('#yearWheelOverlay .yw-item[data-year="1988"]').click();
    await page.locator('#yearWheelOverlay .yw-confirm').click();
    await hidden(page.locator('#yearWheelOverlay'));
    assert.equal(await page.locator('#birthYear').inputValue(),'1988');
    // Pre-1900 solar year via top direct input
    await page.locator('#birthYear').click();
    await visible(page.locator('#yearWheelOverlay .yw-panel'));
    await page.locator('#yearWheelOverlay .yw-direct-input').fill('1860');
    assert.match(await page.locator('#yearWheelOverlay .yw-status').textContent(),/1860/);
    await page.locator('#yearWheelOverlay .yw-confirm').click();
    await hidden(page.locator('#yearWheelOverlay'));
    assert.equal(await page.locator('#birthYear').inputValue(),'1860');
    // Lunar range validation in wheel
    await page.locator('#birthYear').fill('1990');
    await page.locator('input[name="calendarType"][value="lunar"]').check({force:true});
    await page.locator('#birthYear').click();
    await visible(page.locator('#yearWheelOverlay .yw-panel'));
    await page.locator('#yearWheelOverlay .yw-direct-input').fill('1860');
    await page.locator('#yearWheelOverlay .yw-confirm').click();
    await visible(page.locator('#yearWheelOverlay .yw-panel'));
    assert.match(await page.locator('#yearWheelOverlay .yw-status').textContent(),/农历仅支持 1900 至 2099/);
    await page.locator('#yearWheelOverlay .yw-direct-input').fill('1995');
    await page.locator('#yearWheelOverlay .yw-confirm').click();
    await hidden(page.locator('#yearWheelOverlay'));
    assert.equal(await page.locator('#birthYear').inputValue(),'1995');

    // Qimen desktop year wheel + left alignment
    await page.goto(url('index.html'));
    assert.equal(await page.locator('#year').evaluate(el=>getComputedStyle(el).textAlign),'left');
    await page.locator('#year').click();
    await visible(page.locator('#yearWheelOverlay .yw-panel'));
    await page.locator('#yearWheelOverlay .yw-item[data-year="2024"]').click();
    await page.locator('#yearWheelOverlay .yw-confirm').click();
    await hidden(page.locator('#yearWheelOverlay'));
    assert.equal(await page.locator('#year').inputValue(),'2024');

    // Liuyao mobile 390px: unified left alignment + 9-row bottom sheet + pre-1900 direct input + scroll lock
    await page.setViewportSize({width:390,height:844});
    await page.goto(url('liuyao.html'));
    const lyAlign=await page.locator('#castTimePicker').evaluate(el=>['.cn-dt-year','.cn-dt-month','.cn-dt-day','.cn-dt-hour','.cn-dt-minute'].map(s=>getComputedStyle(el.querySelector(s)).textAlign));
    assert.deepEqual(lyAlign,['left','left','left','left','left'],'Liuyao year/month/day/hour/minute must all be left-aligned');
    await page.locator('#castTimeYear').click();
    await visible(page.locator('#yearWheelOverlay .yw-panel'));
    const mobWheel=await page.evaluate(()=>{
      const overlay=document.getElementById('yearWheelOverlay');
      const vp=overlay.querySelector('.yw-viewport');
      const item=overlay.querySelector('.yw-item');
      return {
        isSheet:overlay.classList.contains('yw-sheet')&&overlay.classList.contains('yw-open'),
        locked:document.documentElement.classList.contains('yw-lock'),
        rows:Math.round(vp.clientHeight/(item.offsetHeight||36)),
        directFocused:document.activeElement===overlay.querySelector('.yw-direct-input'),
      };
    });
    assert.equal(mobWheel.isSheet,true);
    assert.equal(mobWheel.locked,true);
    assert.equal(mobWheel.rows,9,'Mobile year wheel must show 9 visible rows: '+JSON.stringify(mobWheel));
    assert.equal(mobWheel.directFocused,false);
    await page.locator('#yearWheelOverlay .yw-direct-input').fill('1860');
    await page.locator('#yearWheelOverlay .yw-confirm').click();
    await hidden(page.locator('#yearWheelOverlay'));
    assert.equal(await page.evaluate(()=>document.documentElement.classList.contains('yw-lock')),false);
    assert.equal(await page.locator('#castTimeYear').inputValue(),'1860');
    assert.match(await page.locator('#castTime').inputValue(),/^1860-/);
    await fits(page,'Liuyao Stage 12 mobile wheel');

    assert.deepEqual(errors,[]);
    console.log('PASS Edge Stage 12 怎么用、省市县联动、中文时间、紫微中宫与日运未命名');
  }finally{await context.close()}
}

async function run() {
  assert.equal(launchOptions.channel,'msedge','Use the installed Microsoft Edge channel');
  const browser = await chromium.launch(launchOptions);
  try {
    await stage12ExperienceFlow(browser);
    await stage9FirstPaint(browser);
    await stage9LazyAssets(browser);
    await stage9BFirstPaintAndAssets(browser);
    const fixtures=seed();
    for (const width of [1440,390,320]) {
      const context=await browser.newContext({viewport:{width,height:900},hasTouch:width<800,isMobile:width<800,reducedMotion:'reduce',timezoneId:'Asia/Shanghai'});
      try {
        const page=await context.newPage(), errors=[];
        page.setDefaultTimeout(8500);
        page.on('pageerror',error=>errors.push(error.message));
        await context.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
        await page.addInitScript(fixtures=>{
          if (!sessionStorage.getItem('stage5-test-seeded')) {
            for (const [key,rows] of Object.entries(fixtures)) localStorage.setItem(key,JSON.stringify(rows));
            localStorage.setItem('qimen_guide_seen_v1','1');
            sessionStorage.setItem('stage5-test-seeded','1');
          }
        },fixtures);
        assert.match(await page.evaluate(()=>navigator.userAgent),/Edg\//);
        await baziFlow(context,page,width);
        console.log(`PASS Edge ${width} 八字互通、新存删除、A–Z`);
        await ziweiFlow(context,page,width);
        console.log(`PASS Edge ${width} 紫微首页、校时、互通、一次性草稿、A–Z`);
        await qimenFlow(page,width);
        console.log(`PASS Edge ${width} 奇门年命、单宫、术语键盘`);
        await qimenSolarFlow(page,width);
        console.log(`PASS Edge ${width} 奇门旧地点、双入口、定位代次与历史快照`);
        await liuyaoFlow(context,page,width);
        await liuyaoAiUx(page,width);
        console.log(`PASS Edge ${width} 六爻起卦、旧盘、术语、A–Z`);
        assert.deepEqual(errors,[]);
      } finally { await context.close(); }
    }
    await stage7Mobile(browser);
    await ziweiRefinement(browser);
    await qimenLunarFlow(browser);
    await qimenLunarBoundaries(browser);
    await ziweiTouchZoom(browser);
    await navigationAlignment();
    await recordRefinement(browser);
    await dailySyncFlow(browser);
  } finally { await browser.close(); }
}
run().catch(error=>{ console.error(error); process.exitCode=1; });
