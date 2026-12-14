'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, launchOptions, url } = require('./check-playwright-env.cjs');

const day = '2026-12-07';
const artifactDir = process.env.DAILY_SCREENSHOT_DIR;
const archivedEvent = '旧日记原封保留';

async function setup(browser, width) {
  const context = await browser.newContext({
    viewport: { width, height: 900 }, hasTouch: width<800, isMobile: width<800, timezoneId: 'Asia/Shanghai', reducedMotion: 'reduce',
  });
  const unexpectedRequests = [];
  await context.route('**/*', route => {
    if (new URL(route.request().url()).hostname === '127.0.0.1') return route.continue();
    unexpectedRequests.push(route.request().url());
    return route.abort();
  });
  await context.addInitScript(() => {
    window.decadeWorkers = 0;
    window.Worker = new Proxy(window.Worker, {
      construct(Target, args) {
        window.decadeWorkers++;
        return new Target(...args);
      },
    });
  });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', error => { errors.push(error.message); console.error('Page error:',error.message); });
  await page.clock.setFixedTime(new Date('2026-12-07T04:00:00Z'));
  await page.goto(url('daily.html'));
  await page.waitForFunction(() => dailyDateInput && dailyDbPromise);
  return { context, page, verify() { assert.deepEqual(errors, []); assert.deepEqual(unexpectedRequests, []); } };
}

async function screenshot(page, name) {
  if (!artifactDir) return;
  await page.evaluate(() => window.scrollTo({top:0,behavior:'instant'}));
  await page.screenshot({ path: path.join(artifactDir, name + '.png'), fullPage: true });
}

async function assertFits(page, label) {
  assert(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth <= 1), label);
}

async function emptyProfile(page, width) {
  const main=page.locator('main.is-empty'), form=page.locator('#profileCreateForm');
  await form.waitFor();
  assert(await main.isVisible());
  assert.equal(await page.locator('#profileSelect').isVisible(),false);
  assert.equal(await page.locator('#deleteProfileButton').isVisible(),false);
  assert.equal(await page.locator('#workspace').isVisible(),false);
  assert.equal(await page.locator('#dailyBirthEcho').isVisible(),false);
  const title=page.locator('#profileTitle'), guide=page.locator('#dailyGuideTitle');
  assert(await guide.isVisible());
  assert.equal(await form.locator('.birth-date-controls > :is(input, select)').count(),5);
  const [left,right]=await Promise.all([title.boundingBox(),guide.boundingBox()]);
  if(width===1440) {
    assert(Math.abs(left.y-right.y)<10 && right.x>left.x+490,'desktop form and guide share the top row');
    const [nav,shell]=await Promise.all([page.locator('.appbar').boundingBox(),main.boundingBox()]);
    assert(Math.abs(nav.x-shell.x)<=1 && Math.abs(nav.width-shell.width)<=1 && shell.width===1048);
  } else assert(right.y>left.y+220,'narrow form flows before the guide');
  assert.equal(await page.locator('.daily-basis input').first().evaluate(el=>getComputedStyle(el).accentColor),'rgb(138, 106, 47)');
  assert.equal(await page.locator('.daily-help').first().evaluate(el=>Math.round(el.getBoundingClientRect().width)),24);
  assert(await page.locator('input[name="profileGender"][value="男"]').isChecked());
  await page.locator('input[name="profileGender"][value="男"]').press('ArrowRight');
  assert(await page.locator('input[name="profileGender"][value="女"]').isChecked());
  await page.locator('input[name="profileGender"][value="女"]').press('ArrowLeft');
  assert(await page.locator('input[name="profileGender"][value="男"]').isChecked());
  if(width<800){
    const controls=form.locator(".birth-date-controls :is(input,select)");
    assert(await controls.evaluateAll(nodes=>nodes.length===5&&nodes.every(el=>parseFloat(getComputedStyle(el).fontSize)>=16)));
    const boxes=await controls.evaluateAll(nodes=>nodes.map(el=>el.getBoundingClientRect().top));
    assert(boxes[0]===boxes[1]&&boxes[1]===boxes[2]&&boxes[3]===boxes[4]&&boxes[2]<boxes[3]);
    const timeOptions=await form.locator(".daily-basis-option").evaluateAll(nodes=>nodes.map(el=>el.getBoundingClientRect().top));
    assert(timeOptions[0]===timeOptions[1]&&(width===320||timeOptions[0]===timeOptions[2]));
    for(const help of await form.locator(".daily-help").all()){
      await help.click();
      const dialog=page.locator("#dailyTermDialog");
      await dialog.waitFor();
      assert(await dialog.evaluate(el=>{const box=el.getBoundingClientRect();return box.left>=0&&box.right<=innerWidth&&box.top>=0&&box.bottom<=innerHeight}));
      await page.keyboard.press("Escape");await dialog.waitFor({state:"hidden"});
      await help.click();
      const b=await help.boundingBox();await page.mouse.click(b.x+b.width/2,b.y+b.height/2);
      await dialog.waitFor({state:"hidden"});
    }
  }
  await page.evaluate(()=>document.activeElement.blur());
  await assertFits(page,'empty profile viewport overflow');
  await screenshot(page,'daily-'+width+'-empty-profile');
}

async function seedProfiles(page) {
  return page.evaluate(async ({ day, archivedEvent }) => {
    const fixtures = [
      ['日运普通样本', 1992, 5, 2, 8, 20, '女'],
      ['年度待判样本', 1993, 11, 12, 2, 30, '男'],
      ['新生未起运样本', 2026, 2, 25, 22, 30, '男'],
      ['未知时辰样本', 1992, 5, 2, 12, 0, '女', true],
    ];
    const ids = {};
    for (const [person, year, month, date, hour, minute, gender, unknown] of fixtures) {
      const time = BaziEngine.buildBirthTime({year,month,day:date,hour,minute}, null, false, false);
      if (unknown) time.timeUnknown = true;
      const bazi = BaziEngine.createBaziProfile({person, gender, time});
      const profile = DailyFortuneEngine.profileFromBaziRecord({id:person,bazi});
      ids[person] = profile.id;
      await storePut('profiles', profile);
    }
    const profileId = ids['日运普通样本'];
    const profile = await storeGet('profiles', profileId);
    const snapshot = DailyFortuneEngine.buildSnapshot(profile, day, '2026-12-06T04:00:00Z');
    snapshot.version = 'DAILY-FORTUNE-2026.08-v3.1';
    snapshot.outlookRevision = 'DAILY-FOCUS-2026.08-v3.1';
    const firstEntryAt = '2026-12-07T04:00:00Z';
    await storePut('days', { key: profileId+'|'+day, profileId, date:day, snapshot, firstEntryAt,
      entries:[{id:'archived',time:'08:30',text:archivedEvent,valence:'顺心',category:'工作',includeInAi:false}],
      entryRevision:1, ai:[{type:'review',answer:'旧解读 ZP-HC-04',promptVersion:'OLD',entryRevision:1,createdAt:firstEntryAt}] });
    localStorage.setItem(ACTIVE_PROFILE_STORAGE, profileId);
    return { ids, snapshot };
  }, { day, archivedEvent });
}

async function todayAndJournal(page, width, original) {
  const fortune = page.locator('#fortuneTitle'), diary = page.locator('#diaryTitle'), evidence = page.locator('#dailyEvidence');
  await fortune.waitFor();
  assert.match(await fortune.textContent(), /^[\s\S]{12,24}$/u);
  for(const selector of ['#dailyEvidence','#snapshotState','#flowDayGz','#layerStrip','#todayFocus','.ai-model']){
    assert.equal(await page.locator(selector).isVisible(),false,selector);
  }
  const ax=await page.locator('#todayView').ariaSnapshot();
  assert.match(ax,/顺手可做[\s\S]*多留个心/);
  assert.doesNotMatch(ax,/查看今日命理依据|主看 ·|日记版本|命理采用|ZP-|十神|按新版重新解读/);
  assert.doesNotMatch(await page.locator('.daily-intro').innerText(),/原局/);
  await page.locator('#aiHistory .stale').evaluate(item=>item.open=true);
  await page.locator('#eventText').fill('未提交的日记草稿');
  const savedBefore=await page.evaluate(()=>JSON.stringify([activeDay.snapshot,activeDay.initialSnapshot]));
  assert.equal(await evidence.getAttribute('open'), null);
  await page.locator('[data-daily-mode="pro"]').click();
  assert.equal(await evidence.getAttribute('open'), '');
  assert.equal(await page.locator('#aiHistory .stale').getAttribute('open'), '');
  assert.equal(await page.locator('#eventText').inputValue(),'未提交的日记草稿');
  assert.equal(await page.evaluate(()=>JSON.stringify([activeDay.snapshot,activeDay.initialSnapshot])),savedBefore);
  await page.reload();
  await page.waitForFunction(() => activeDay?.snapshot?.recomputedAt);
  assert.equal(await evidence.getAttribute('open'), '');
  assert.deepEqual(await page.evaluate(() => activeDay.initialSnapshot), original);
  assert.match(await page.locator('#snapshotState').textContent(), /按新版重新解读/);
  assert.doesNotMatch(await page.locator('#snapshotState').textContent(), /DAILY-/);
  await page.locator('#aiHistory .stale').waitFor();
  assert.equal(await page.locator('#aiHistory .stale').getAttribute('open'), null);
  assert.doesNotMatch(await page.locator('#aiHistory .stale').textContent(), /ZP-/);
  await assertFits(page, 'professional viewport overflow');
  await screenshot(page, 'daily-'+width+'-professional');
  await page.locator('[data-daily-mode="plain"]').click();
  assert.equal(await evidence.getAttribute('open'), null);
  const positions = await Promise.all([fortune, diary].map(node=>node.boundingBox()));
  if (width < 800) {
    assert(positions[0].y < positions[1].y, 'mobile must show summary before diary');
    await page.locator('.date-rail .today-button').focus();
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'eventTimeHour');
    // Unified Chinese time selects take hour -> minute -> category.
    const visited = [];
    for (let step = 0; step < 6; step++) {
      await page.keyboard.press('Tab');
      visited.push(await page.evaluate(() => document.activeElement.id || document.activeElement.className));
      if (visited.at(-1) === 'eventCategory') break;
    }
    assert.equal(visited.at(-1), 'eventCategory');
    assert(visited.slice(0,-1).every(token=>/cn-dt-/.test(token)));
  } else {
    assert(positions[0].x < positions[1].x && Math.abs(positions[0].y - positions[1].y) < 90, 'desktop diary is beside summary');
  }
  assert.equal(await page.locator('#bzTermPop').count(), 0);
  await page.locator('[data-daily-mode="pro"]').click();
  const term = page.locator('#layerStrip .daily-term').first();
  const navBefore=await page.locator('.appbar').boundingBox();
  await term.press('Space');
  await page.locator('#dailyTermDialog[open]').waitFor();
  assert((await page.locator('#dailyTermBody').textContent()).length > 5);
  const navWithTerm=await page.locator('.appbar').boundingBox();
  for (const key of ['x','width','height']) assert(Math.abs(navBefore[key]-navWithTerm[key])<=1,'dialog preserves nav '+key);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.activeElement.matches('#layerStrip .daily-term'));
  await page.locator('#eventTimeHour').selectOption('23');
  await page.locator('.daily-event-dt .cn-dt-minute').selectOption('0');
  await page.locator('input[name="eventValence"][value="坏事"]').check();
  await page.locator('#eventText').fill('夜间新记');
  await page.locator('#eventIncludeAi').uncheck();
  await page.locator('#eventSubmit').click();
  await page.locator('#eventList').getByText('夜间新记').waitFor();
  assert.match(await page.locator('#eventList').textContent(), /2026-12-08.+23点换日/);
  await page.locator('[data-daily-mode="plain"]').click();
  assert.match(await page.locator('#eventList').innerText(),/23点后按次日计（归入 2026-12-08）/);
  assert.doesNotMatch(await page.locator('#eventList').innerText(),/命理采用/);
  assert.doesNotMatch(await page.locator('#appStatus').innerText(),/事前日运/);
  assert.equal(await page.evaluate(() => activeDay.entries.at(-1).valence), '坏事');
  await page.locator('#journalCalendar button .daily-feeling-dot').first().waitFor();
  assert.equal(await page.locator('#journalCalendar button .daily-feeling-dot').count(), 2);
  await page.locator('#journalFeeling').selectOption('坏事');
  assert.match(await page.locator('#recentList').textContent(), /夜间新记/);
  assert.doesNotMatch(await page.locator('#recentList').textContent(), /旧日记/);
  await page.locator('#journalSearch').fill('无此关键词');
  assert.equal(await page.locator('#recentList button').count(), 0);
  await page.locator('#journalSearch').fill('');
  await page.getByRole('button',{name:'上个月'}).click();
  assert.match(await page.locator('#journalMonth').textContent(), /11 月/);
  await page.getByRole('button',{name:'下个月'}).click();
  const [calendar,entries]=await Promise.all([page.locator('#journalCalendar').boundingBox(),page.locator('.daily-review-entries').boundingBox()]);
  if(width===1440) assert(calendar.x+calendar.width<entries.x,'desktop review divides the calendar and journal results');
  else assert(calendar.y<entries.y,'mobile has calendar before the journal results');
  await page.locator('#journalCalendar button').click();
  await page.waitForFunction(() => document.activeElement && document.activeElement.matches('.daily-active-dt .cn-dt-year'));
  await assertFits(page, 'today viewport overflow');
  await page.evaluate(()=>document.activeElement&&document.activeElement.blur());
  await screenshot(page, 'daily-'+width+'-plain');
}

async function timelineScrollAnchor(page,width) {
  const tree=page.locator("#timelineTree");
  const button=tree.locator(":scope > .timeline-node > .timeline-toggle").nth(6);
  await button.waitFor();
  await page.evaluate(()=>{
    const read=profileDays;
    profileDays=async function(id){await new Promise(resolve=>setTimeout(resolve,200));return read(id)};
  });
  await button.evaluate(node=>node.scrollIntoView({block:"center",behavior:"instant"}));
  const y=await button.evaluate(node=>node.getBoundingClientRect().top);
  const height=await tree.evaluate(node=>node.offsetHeight);
  await button.click();
  assert.equal(await tree.getAttribute("aria-busy"),"true");
  assert.equal(await tree.evaluate(node=>node.offsetHeight),height,"pending read keeps old geometry");
  await tree.locator(".timeline-children").first().waitFor();
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  assert(Math.abs(y-await button.evaluate(node=>node.getBoundingClientRect().top))<=2,"expand preserves viewport anchor");
  if(artifactDir)await page.screenshot({path:path.join(artifactDir,"daily-"+width+"-timeline-anchor.png"),animations:"disabled"});
  await button.click();
  await page.waitForFunction(()=>!document.querySelector(".timeline-children")&&document.getElementById("timelineTree").getAttribute("aria-busy")==="false");
  assert(Math.abs(y-await button.evaluate(node=>node.getBoundingClientRect().top))<=2,"collapse preserves viewport anchor");
}

async function timelinePreview(page,width) {
  await page.locator('#timelineTab').click();
  await page.locator('#timelineTree[aria-busy=false] .timeline-node').first().waitFor();
  await assertFits(page,'populated timeline viewport overflow');
  await screenshot(page, 'daily-'+width+'-timeline');
  if(width<800)await timelineScrollAnchor(page,width);
  if(width===1440)await timelineModePreservation(page,width);
  await page.locator('#todayTab').click();
}

async function timelineModePreservation(page,width){
  const tree=page.locator('#timelineTree');
  const ready=()=>page.waitForFunction(()=>document.querySelector('#timelineTree').getAttribute('aria-busy')==='false');
  await tree.locator(':scope > .timeline-node > .timeline-toggle').nth(2).click();
  await ready();
  await tree.locator('.timeline-node.month > button').nth(2).click();
  await ready();
  const day=tree.locator('.timeline-day-button').nth(3);
  await day.click();
  await ready();
  const key=await day.getAttribute('data-timeline-focus');
  const button=tree.locator(`[data-timeline-focus="${key}"]`);
  const openKeys=()=>tree.locator('[data-timeline-focus][aria-expanded="true"]').evaluateAll(nodes=>nodes.map(node=>node.dataset.timelineFocus));
  const before=await openKeys(),workers=await page.evaluate(()=>decadeWorkers);
  assert.equal(before.length,3);
  await tree.locator('.timeline-day-detail').getByRole('heading',{name:'当日提示'}).waitFor();
  const [plainMarkup,proMarkup,fallback]=await page.evaluate(()=>{
    const raw='旧编号 ZP-HC-04 正财',node={date:'2026-12-07',periodKey:'day:2026-12-07',topEvidence:[raw]};
    const day={entries:[{time:'12:00',valence:'普通',category:'其他',text:'我的记录：'+raw}]};
    return [
      renderDayDetail(node,day,DailyPlain.describe()),
      renderDayDetail(node,day,null),
      renderDayDetail({date:node.date,periodKey:node.periodKey},null,null),
    ];
  });
  assert(plainMarkup.includes('我的记录：旧编号 ZP-HC-04 正财'),'diary text is untouched in plain mode');
  assert.match(proMarkup,/<p>旧编号\s*正财<\/p>/);
  assert.match(fallback,/未见突出触发/);
  await assertFits(page,'expanded plain timeline overflow');
  if(width===1440){
    const layout=await button.evaluate(el=>{
      const card=el.closest('.timeline-day'),row=card.parentElement;
      const neighbor=row.querySelector('.timeline-day:not(:has(> .timeline-day-detail))');
      const collapsed=neighbor.getBoundingClientRect(),toggle=neighbor.querySelector('button').getBoundingClientRect();
      const expanded=card.getBoundingClientRect(),style=getComputedStyle(row);
      return {span:getComputedStyle(card).gridColumn,expanded:expanded.width,collapsed:collapsed.width,
        gap:parseFloat(style.columnGap),emptyHeight:collapsed.height-toggle.height};
    });
    assert.equal(layout.span,'1 / -1');
    assert(Math.abs(layout.expanded-(2*layout.collapsed+layout.gap))<=1&&layout.emptyHeight<=3,JSON.stringify(layout));
  }
  if(artifactDir){
    await button.evaluate(el=>el.scrollIntoView({block:'center'}));
    await page.screenshot({path:path.join(artifactDir,`daily-${width}-timeline-expanded.png`),animations:'disabled'});
  }
  for(const mode of ['pro','plain']){
    await button.evaluate(el=>window.scrollBy({top:el.getBoundingClientRect().top-390,behavior:'instant'}));
    const top=await button.evaluate(el=>el.getBoundingClientRect().top);
    const toggle=page.locator(`[data-daily-mode="${mode}"]`);
    await toggle.evaluate(el=>el.focus({preventScroll:true}));
    await page.keyboard.press('Space');
    await page.waitForFunction(expected=>document.querySelector('#main').dataset.mode===expected,mode);
    assert.deepEqual(await openKeys(),before);
    assert(Math.abs(await button.evaluate(el=>el.getBoundingClientRect().top)-top)<=1,`timeline moved on ${mode} toggle`);
    assert(await toggle.evaluate(el=>el===document.activeElement),'mode button retains keyboard focus');
    assert.equal(await page.evaluate(()=>decadeWorkers),workers);
    const reading=tree.locator('.timeline-day-detail');
    await reading.getByRole('heading',{name:mode==='plain'?'当日提示':'事前信号'}).waitFor();
    assert.doesNotMatch(await reading.innerText(),/ZP-|DAILY-/);
  }
  await tree.locator(':scope > .timeline-node > .timeline-toggle[aria-expanded="true"]').click();
  await ready();
}

async function timeline(page, ids) {
  await page.locator('#timelineTab').click();
  await page.locator('#timelineTree[aria-busy=false] .timeline-node').first().waitFor();
  assert.equal(await page.evaluate(() => decadeWorkers), 1);
  const current = await page.locator('#timelineLuck').textContent();
  await assertFits(page,'populated timeline viewport overflow');
  await screenshot(page, 'daily-390-timeline');
  await timelineScrollAnchor(page,390);
  await page.locator('#luckNext').click();
  await page.locator('#timelineTree[aria-busy=false] .timeline-node').first().waitFor();
  await page.locator('#luckCurrent').click();
  await page.locator('#timelineTree[aria-busy=false] .timeline-node').first().waitFor();
  assert.equal(await page.evaluate(() => decadeWorkers), 2, 'return to cached decade without a worker');
  await page.evaluate(() => {
    document.querySelector('#luckPrevious').click();
    document.querySelector('#luckNext').click();
    document.querySelector('#luckNext').click();
  });
  await page.locator('#timelineTree[aria-busy=false] .timeline-node').first().waitFor();
  assert.match(await page.locator('#timelineLuck').textContent(), /2032—2041/);
  assert.match(await page.locator('#timelineTree .timeline-node').first().textContent(), /2032/);
  await page.locator('#luckCurrent').click();
  await page.locator('#timelineTree[aria-busy=false] .timeline-node').first().waitFor();
  assert.equal(await page.locator('#timelineLuck').textContent(), current);
  await timelineModePreservation(page,390);
  await page.locator('#timelineJournalOnly').check();
  await page.waitForFunction(() => document.querySelectorAll('#timelineTree > .timeline-node').length === 1);
  assert.match(await page.locator('#timelineTree').textContent(), /已记 2 件事/);
  await page.locator('#timelineTree .timeline-toggle').first().click();
  await page.locator('#timelineTree .timeline-actions button').first().waitFor();
  await page.locator('#timelineTree .timeline-actions button').first().click();
  await page.locator('#dailyKeyDialog[open]').waitFor();
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.activeElement.matches('.timeline-actions button'));
  await page.locator('#timelineJournalOnly').uncheck();
  await page.locator('#profileSelect').selectOption(ids['年度待判样本']);
  await page.waitForFunction(() => /多种可能待定/.test(document.querySelector('#timelineTree').textContent));
  assert.doesNotMatch(await page.locator('#timelineTree').textContent(), /双情景|假从|账本/);
  await page.locator('#profileSelect').selectOption(ids['新生未起运样本']);
  await page.waitForFunction(() => document.querySelector('#timelineLuck').textContent.includes('还没进入长期阶段') &&
      document.querySelectorAll('#timelineTree > .timeline-node').length===1);
  assert.match(await page.locator('#timelineLuck').textContent(), /^当年还没进入长期阶段/);
  await page.locator('#luckNext').click();
  await page.waitForFunction(()=>document.querySelectorAll('#timelineTree > .timeline-node').length===10);
  assert.match(await page.locator('#timelineLuck').textContent(), /还没进入长期阶段 · 所选阶段/);
  const workers = await page.evaluate(() => decadeWorkers);
  await page.locator('#profileSelect').selectOption(ids['未知时辰样本']);
  await page.waitForFunction(() => document.querySelector('#timelineTree').textContent.includes('未填出生时辰'));
  assert.equal(await page.evaluate(() => decadeWorkers), workers);
  assert.equal(await page.evaluate(() => activeDay.snapshot.facts.natal.length), 3);
  assert.doesNotMatch(await page.evaluate(() => JSON.stringify(activeDay.snapshot.facts)), /natalHour|原局时柱/);
  assert.match(await page.locator('#profileIdentity').innerText(), /未填出生时辰/);
  assert.doesNotMatch(await page.locator('#profileIdentity').innerText(), /前三柱/);
  await assertFits(page, 'timeline viewport overflow');
  await screenshot(page,'daily-390-unknown-timeline');
}

async function keyAndBackup(page, ids, original) {
  await page.locator('#todayTab').click();
  await page.locator('#profileSelect').selectOption(ids['日运普通样本']);
  await page.waitForFunction(() => activeDay?.entries?.length===2);
  await page.locator('#generateAiButton').click();
  await page.locator('#dailyKeyDialog[open]').waitFor();
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.activeElement.id==='generateAiButton');
  await page.locator('#dailyKeyButton').click();
  await page.locator('#dailyKeyInput').fill('secret-test-key');
  await page.getByRole('button',{name:'保存',exact:true}).click();
  assert.equal(await page.evaluate(()=>localStorage.getItem(API_KEY_STORAGE)), 'secret-test-key');
  await page.locator('#dailyKeyButton').click();
  assert.match(await page.locator('#dailyKeyState').textContent(), /已设置/);
  const [download] = await Promise.all([page.waitForEvent('download'), (async()=>{
    await page.keyboard.press('Escape');
    await page.getByRole('button',{name:'导出全部'}).click();
  })()]);
  const stream = await download.createReadStream(), chunks=[];
  for await (const chunk of stream) chunks.push(chunk);
  const file=Buffer.concat(chunks).toString();
  assert(!file.includes('secret-test-key'));
  const backup = JSON.parse(file);
  assert.equal(backup.version,3);
  assert.deepEqual(backup.days.find(item=>item.profileId===ids['日运普通样本']).initialSnapshot, original);
  for (const version of [1,2,3]) {
    const id='version-'+version;
    const sample=backup.profiles.find(item=>item.id===ids['日运普通样本']);
    const note=backup.days.find(item=>item.profileId===sample.id);
    await page.locator('#importFile').setInputFiles({ name:'daily.json',mimeType:'application/json',
      buffer:Buffer.from(JSON.stringify({version,profiles:[{...sample,id}],days:[{...note,profileId:id,key:id+'|'+day}]})) });
    await page.waitForFunction(id=>[...document.querySelector('#profileSelect').options].some(option=>option.value===id), id);
    const restored=await page.evaluate(key=>storeGet('days',key),id+'|'+day);
    assert.deepEqual(restored.initialSnapshot,original);
  }
  await page.locator('#dailyKeyButton').click();
  await page.getByRole('button',{name:'清空',exact:true}).click();
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(()=>localStorage.getItem(API_KEY_STORAGE)),null);
  await page.locator('#profileSelect').selectOption(ids['日运普通样本']);
  await page.waitForFunction(()=>activeDay?.entries?.length===2);
  for(let count=2;count>0;count--){
    page.once('dialog',dialog=>dialog.accept());
    await page.locator('#eventList').getByRole('button',{name:'删除',exact:true}).first().click();
    await page.waitForFunction(count=>activeDay.entries.length===count,count-1);
  }
  assert.equal(await page.evaluate(()=>aiType()),'retroactive');
  assert.deepEqual(await page.evaluate(()=>activeDay.initialSnapshot),original);
}

async function legacyAliases(page) {
  const fixture=await page.evaluate(async()=>{
    const input={year:1992,month:1,day:1,hour:8,minute:20}, location=(await AssetLoader.load('locations')).locations.find(place=>place.name==='云南省 昆明市');
    const modern=BaziEngine.createBaziProfile({input,location,gender:'女',useTrueSolar:true,person:'旧手工校时验证'});
    const dayOfYear=(Date.UTC(1992,0,1)-Date.UTC(1992,0,0))/86400000;
    const angle=2*Math.PI*(dayOfYear-81)/364,minutes=Math.round((location.lng-120)*4+9.87*Math.sin(2*angle)-7.53*Math.cos(angle)-1.5*Math.sin(angle));
    const stamp=new Date(Date.UTC(1992,0,1,8,20+minutes));
    const used={year:stamp.getUTCFullYear(),month:stamp.getUTCMonth()+1,day:stamp.getUTCDate(),hour:stamp.getUTCHours(),minute:stamp.getUTCMinutes()};
    const legacy={...modern,time:{input,used,enabled:true,location},pillars:BaziEngine.buildPillars(used)};
    const profile=DailyFortuneEngine.profileFromBaziRecord({id:'daily-direct-old',bazi:legacy});
    const modernId=DailyFortuneEngine.profileId(modern);
    await storePut('profiles',profile);
    const date='2026-12-07',key=profile.id+'|'+date;
    await storePut('days',{key,profileId:profile.id,date,snapshot:DailyFortuneEngine.buildSnapshot(profile,date),
      entries:[{id:'proof',time:'18:00',text:'旧校时主键下的日记',valence:'普通'}],entryRevision:1,ai:[]});
    const source=JSON.stringify([{id:'standard-source',bazi:modern}]);
    localStorage.setItem('bazi_records',source);
    localStorage.setItem(ACTIVE_PROFILE_STORAGE,profile.id);
    return {legacyId:profile.id,modernId,source};
  });
  assert.notEqual(fixture.legacyId,fixture.modernId,'test must use a real old-versus-standard minute difference');
  await page.reload();
  await page.locator('#eventList').getByText('旧校时主键下的日记').waitFor();
  assert.equal(await page.locator('#profileSelect').inputValue(),fixture.legacyId);
  assert.equal(await page.locator('#profileSelect option[value="'+fixture.modernId+'"]').count(),0);
  page.once('dialog',dialog=>dialog.accept());
  await page.locator('#deleteProfileButton').click();
  await page.waitForFunction(id=>!Array.from(document.querySelector('#profileSelect').options).some(option=>option.value===id),fixture.legacyId);
  await page.reload();
  await page.waitForFunction(()=>activeDay?.snapshot);
  assert.equal(await page.locator('#profileSelect option[value="'+fixture.modernId+'"]').count(),0);
  assert.equal(await page.evaluate(()=>localStorage.getItem('bazi_records')),fixture.source);
  console.log('PASS Edge 日运旧手工校时 ID、原日记键、跨指纹防复活');
}

async function birthForm(page) {
  await page.locator('#profileCreateToggle').click();
  await page.locator('#profileName').fill('闰月离线样本');
  assert(await page.locator('#dailyBeijing').isChecked());
  assert.equal(await page.locator('#dailyLocationField').isVisible(),false);
  await page.locator('#dailyTrueSolar').check();
  assert(await page.locator('#dailyTrueSolar').isChecked());
  await page.locator('#birthYear').fill('2025');
  await page.locator('#birthMonth').selectOption('7');
  await page.locator('#birthDay').selectOption('25');
  await page.locator('.birth-calendar-switch label:has(input[value="lunar"])').click();
  await page.waitForFunction(()=>document.querySelector('input[name=calendarType][value=lunar]').checked);
  assert(await page.locator('#birthLeap').isChecked());
  assert.equal(await page.locator('#birthDay option').count(),29);
  assert.match(await page.locator('#dailyBirthEcho').textContent(),/2025-07-25/);
  await page.locator('#dailyTimeUnknown').check();
  assert(await page.locator('#birthHour').isDisabled());
  assert(await page.locator('#dailyTrueSolar').isDisabled());
  assert(await page.locator('#dailyBeijing').isChecked());
  await page.locator('#dailyTimeUnknown').uncheck();
  assert(await page.locator('#dailyTrueSolar').isChecked());
  await page.locator('#dailyLocationSearch').fill('昆明');
  await page.locator('#dailyLocationResults button').first().click();
  await assertFits(page,'birth form viewport overflow');
  await screenshot(page,'daily-320-lunar-form');
  await page.locator('#profileCreateForm button[type=submit]').click();
  await page.waitForFunction(()=>activeProfile?.name==='闰月离线样本');
  assert(await page.evaluate(()=>activeProfile.bazi.time.sourceDate.isLeap));
  await page.locator('#profileCreator').waitFor({state:'hidden'});
  await page.locator('#profileCreateToggle').click();
  await page.locator('#profileName').fill('夏令时离线样本');
  await page.locator('.birth-calendar-switch label:has(input[value="solar"])').click();
  await page.locator('#birthYear').fill('1991');
  await page.locator('#birthMonth').selectOption('6');
  await page.locator('#birthDay').selectOption('1');
  await page.locator('#birthHour').selectOption('8');
  await page.locator('#birthMinute').selectOption('20');
  await page.locator('#dailyBeijing').check();
  await page.locator('#dailyDaylight').check();
  await page.locator('#profileCreateForm button[type=submit]').click();
  await page.waitForFunction(()=>activeProfile?.name==='夏令时离线样本');
  assert.equal(await page.evaluate(()=>activeProfile.bazi.time.used.hour),7);
  assert.equal(await page.evaluate(()=>activeProfile.bazi.time.daylightSaving),true);
}


async function startupProfiles(browser) {
  const noCold = /\/(?:china-locations|iztro(?:\.min)?)\.js(?:\?|$)/;
  const allScripts = routeUrl => /\.js(?:\?|$)/.test(routeUrl.pathname + routeUrl.search);
  const dir = process.env.STAGE9_SCREENSHOT_DIR;
  for (const width of [390,1280]) {
    const {context,page,verify} = await setup(browser,width);
    try {
      await seedProfiles(page);
      await page.evaluate(()=>{localStorage.removeItem(ACTIVE_PROFILE_STORAGE);localStorage.setItem('daily_display_mode_v1','pro')});
      const cold = [], blocked = new Set();
      page.on('request',req=>{if(noCold.test(req.url()))cold.push(req.url())});
      await page.route(allScripts,route=>{blocked.add(route.request().url());return route.abort()});
      await page.reload();
      assert((await page.locator('script[src]').evaluateAll(nodes=>nodes.map(node=>node.src))).every(src=>blocked.has(src)));
      assert(await page.locator('#dailyStartup').isVisible());
      assert.equal(await page.locator('#main').getAttribute('data-mode'),'pro','inline first paint holds saved mode with external JS blocked');
      assert.equal(await page.locator('#profileCreator').isVisible(),false,'returning IndexedDB-only profile must not flash the creator');
      assert.equal(await page.locator('#birthYear').inputValue(),'2026');
      if(dir)await page.screenshot({path:path.join(dir,'daily-returning-prejs-'+width+'.png'),fullPage:true,animations:'disabled'});
      await page.unroute(allScripts);
      await page.reload();
      await page.locator('#workspace').waitFor({state:'visible'});
      assert.equal(await page.locator('#main').getAttribute('data-mode'),'pro');
      await page.locator('#dailyStartup').waitFor({state:'hidden'});
      assert.equal(await page.locator('#profileCreator').isVisible(),false);
      if(dir)await page.screenshot({path:path.join(dir,'daily-returning-postjs-'+width+'.png'),fullPage:true,animations:'disabled'});
      assert.deepEqual(cold,[]);
      const scripts=await page.locator('script[src]').evaluateAll(nodes=>nodes.map(node=>new URL(node.src).pathname));
      assert.equal(scripts.filter(src=>src.endsWith('/shared-boot.bundle.js')).length,1);
      assert(scripts.some(src=>src.endsWith('/module-nav.js'))&&!scripts.some(src=>src.endsWith('/shared-ui.bundle.js')));
      verify();
    } finally { await context.close(); }
  }
  for (const scenario of ['stale-id','malformed-sources','empty-sources','all-dismissed','db-error']) {
    const {context,page,verify} = await setup(browser,390);
    try {
      await page.waitForFunction(()=>!document.getElementById('main').dataset.profileStartup);
      if(scenario==='all-dismissed'){
        await page.evaluate(async()=>{
          const record={id:'dismissed99',bazi:BaziEngine.createBaziProfile({
            person:'已删日运样本',gender:'男',input:{year:1990,month:1,day:1,hour:12,minute:0},useTrueSolar:false
          })};
          const profile=DailyFortuneEngine.profileFromBaziRecord(record);
          for(const id of profileAliases(profile))setProfileDismissed(id,true);
          localStorage.setItem('bazi_records',JSON.stringify([record]));
        });
      }
      await page.evaluate(scenario=>{
        localStorage.setItem(ACTIVE_PROFILE_STORAGE,'stale-profile');
        if(scenario==='malformed-sources'){
          localStorage.setItem('bazi_records','[{"broken":');
          localStorage.setItem('ziwei_records_v1','{}');
        }
        if(scenario==='empty-sources'){
          localStorage.setItem('bazi_records','[]');
          localStorage.setItem('ziwei_records_v1','[]');
        }
      },scenario);
      if(scenario==='db-error')await page.addInitScript(()=>{
        IDBFactory.prototype.open=function(){throw new Error('测试档案库不可用')};
      });
      const cold = [];
      page.on('request',req=>{if(noCold.test(req.url()))cold.push(req.url())});
      await page.reload();
      await page.locator('#profileCreator').waitFor({state:'visible'});
      assert.equal(await page.locator('#workspace').isVisible(),false,scenario);
      assert.equal(await page.locator('#dailyStartup').isVisible(),false,scenario);
      assert.deepEqual(cold,[],scenario);
      if(scenario==='malformed-sources')assert.match(await page.locator('#appStatus').textContent(),/格式异常/);
      if(scenario==='db-error')assert.match(await page.locator('#appStatus').textContent(),/档案库不可用/);
      verify();
    } finally { await context.close(); }
  }
  console.log('PASS Edge 日运首屏 390/1280，陈旧指针、损坏/空来源、忽略名单与 DB 异常恢复，老用户零冷资源请求');
}

(async () => {
  assert.equal(launchOptions.channel,'msedge');
  if (artifactDir) fs.mkdirSync(artifactDir,{recursive:true});
  const browser=await chromium.launch(launchOptions);
  try {
    await startupProfiles(browser);
    for (const width of [1440,390,375,320]) {
      const {context,page,verify}=await setup(browser,width);
      try {
        await emptyProfile(page,width);
        const {ids,snapshot}=await seedProfiles(page);
        await page.reload();
        await page.waitForFunction(()=>activeDay?.snapshot?.recomputedAt);
        assert.equal(await page.locator('#profileCreator').isVisible(),false);
        const toggle=page.locator('#profileCreateToggle');
        await toggle.click();
        assert.equal(await toggle.getAttribute('aria-expanded'),'true');
        assert(await page.locator('#profileCreator').isVisible());
        assert(await toggle.evaluate(el=>document.activeElement===el));
        await toggle.click();
        assert.equal(await toggle.getAttribute('aria-expanded'),'false');
        if(width<800){
          const controls=page.locator("#eventForm :is(input[type=time],select,textarea)");
          assert(await controls.evaluateAll(nodes=>nodes.length>=3&&nodes.every(el=>parseFloat(getComputedStyle(el).fontSize)>=16)));
          if(artifactDir)await page.locator("#eventForm").screenshot({path:path.join(artifactDir,"daily-"+width+"-event-form.png")});
        }
        await todayAndJournal(page,width,snapshot);
        if (width===390) {
          await timeline(page,ids);
          await keyAndBackup(page,ids,snapshot);
        }
        if (width!==390) await timelinePreview(page,width);
        if(width===390)await dailyAiUx(page,ids["日运普通样本"]);
        if (width===1440) await legacyAliases(page);
        if (width===320) await birthForm(page);
        verify();
        console.log('PASS Edge 日运',width,'空态建档、双模式、日记回顾与时间轴'+(width===390?'、时间轴与备份':width===320?'、闰月与夏令时':''));
      } finally { await context.close(); }
    }
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1});

async function dailyAiUx(page,profile){
  await page.evaluate(async id=>{
    await switchProfile(id);await switchDailyView("today");await loadDay("2026-12-07");
    activeDay.ai=[];
    if(activeDay.entries.length)activeDay.entries[0].includeInAi=true;
    await saveActiveDay();
    localStorage.setItem(API_KEY_STORAGE,"offline-mock");localStorage.setItem(PRIVACY_ACK_STORAGE,"1");localStorage.setItem(TIMELINE_PRIVACY_ACK_STORAGE,"1");
    window.__dailyCalls=[];window.__dailyRelease=null;
    window.fetch=(url,options)=>{window.__dailyCalls.push(JSON.parse(options.body));return new Promise(resolve=>{window.__dailyRelease=resolve})};
  },profile);
  const dir=process.env.STAGE8_SCREENSHOT_DIR;
  const finish=answer=>page.evaluate(value=>window.__dailyRelease(new Response(JSON.stringify({choices:[{message:{content:value},finish_reason:"stop"}]}),{status:200})),answer);
  async function pending(locator,name,calls){
    await locator.waitFor({timeout:6000});
    await page.waitForFunction(n=>window.__dailyCalls.length===n,calls,{timeout:6000});
    await page.evaluate(()=>{dailyAiRequest.startedAt-=3000});
    await page.waitForFunction(()=>Array.from(document.querySelectorAll(".ai-pending:not([hidden]) time")).some(time=>time.textContent!=="00:00"),undefined,{timeout:6000});
    if(dir)await locator.locator("..").screenshot({path:path.join(dir,"daily-"+name+"-timer.png"),animations:"disabled"});
  }
  await page.locator("#generateAiButton").click();
  await pending(page.locator("#dailyAiPending"),"today",1);
  await page.evaluate(()=>{window.stage10Request=dailyAiRequest});
  await page.locator('[data-daily-mode="pro"]').click();
  await page.locator('[data-daily-mode="plain"]').click();
  assert(await page.evaluate(()=>dailyAiRequest===window.stage10Request),'mode preserves the in-flight request and timer');
  await finish("今天先检查安排。原局正财见冲 ZP-HC-04。");
  await page.locator("#dailyAiPending").waitFor({state:"hidden"});
  assert.match(await page.locator("#aiHistory").innerText(),/先检查安排/);
  assert.doesNotMatch(await page.locator("#aiHistory").innerText(),/原局|正财|ZP-/);
  assert(await page.evaluate(()=>activeDay.ai.at(-1).answer.includes('原局正财')),'plain presentation leaves the stored answer intact');
  await page.locator("#timelineTab").click();
  const year=page.locator("#timelineTree > .timeline-node > .timeline-toggle").first();
  await year.click();
  const period=page.locator("#timelineTree [data-daily-ai]").first();
  await period.click();
  await pending(page.locator("#timelineTree [data-daily-clock]:visible"),"period",2);
  await finish("周期观察：先落实准备事项。");
  await page.waitForFunction(()=>!dailyAiRequest&&document.getElementById("timelineTree").getAttribute("aria-busy")==="false");
  await page.locator("#timelineTree .timeline-node.month > button").first().click();
  await page.locator("#timelineTree .timeline-day > button").first().click();
  const dayButton=page.locator("#timelineTree .timeline-day-detail [data-daily-ai]");
  await dayButton.evaluate(button=>{button.click();button.click()});
  await pending(page.locator("#timelineTree [data-daily-clock]:visible"),"day",3);
  await page.locator("#todayTab").click();
  await finish("过期的单日解读");
  assert.equal(await page.evaluate(()=>dailyAiRequest),null);
  assert(!JSON.stringify(await page.evaluate(()=>storeAll("days"))).includes("过期的单日解读"));
}
