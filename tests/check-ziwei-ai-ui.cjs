// Isolated browser storage; never reads the user's existing records or calls AI.
const assert = require('node:assert/strict');
const path = require('node:path');
async function shot(locator,name){if(process.env.STAGE8_SCREENSHOT_DIR)await locator.screenshot({path:path.join(process.env.STAGE8_SCREENSHOT_DIR,name+'.png'),animations:'disabled'})}
const {chromium, launchOptions, url} = require('./check-playwright-env.cjs');
(async () => {
  const browser = await chromium.launch(launchOptions);
  try {
    const page = await browser.newPage({viewport:{width:1440,height:1000}});
    const errors=[]; page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
    await page.goto(process.argv[2] || url('ziwei.html'));
    await page.evaluate(() => {
      const snapshot=ZiweiEngine.buildNatal({calendarType:'solar',date:'1993-07-14',time:'08:20',gender:'male',timeBasis:'beijing'});
      const horoscope=ZiweiEngine.getHoroscope(snapshot,'2026-11-02');
      const record={schemaVersion:1,id:'ui-test',title:'折叠删除测试',localBirthData:{solarDate:'1993-07-14',birthTime:'08:20',gender:'male',calendarType:'solar',timeBasis:'beijing'},natalSnapshot:snapshot,currentHoroscope:horoscope,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),aiHistory:[1,2].map(i=>({id:'turn-'+i,question:'测试问题 '+i,answer:'## 一句话总结\n测试回答 '+i,model:'test',createdAt:new Date().toISOString(),horoscopeSnapshot:horoscope}))};
      localStorage.setItem('ziwei_records_v1',JSON.stringify([record]));
    });
    await page.reload();
    async function openRecord() {
      const home=page.locator('#zwHomeSaved');
      if(await home.isVisible()) await home.click();
      else await page.locator('[data-zw-tab="records"]').click();
      assert.equal(await page.locator('#exportRecords, #importRecords').count(),0);
      await page.locator('[data-open-record="ui-test"]').click();
      await page.locator('[data-zw-tab="ai"]').click();
    }
    await openRecord();
    const savedBefore=await page.evaluate(()=>localStorage.getItem('ziwei_records_v1'));
    assert.ok(await page.locator('#aiStyle').isVisible());
    assert.equal(await page.locator('#aiPanel .rule-chip').count(),0,'remove model badge from header');
    const buttonColor=await page.locator('#openApiKey').evaluate(e=>getComputedStyle(e).backgroundColor);
    assert.notEqual(buttonColor,'rgba(0, 0, 0, 0)','API button needs visible fill');
    const usedPresets=new Set();
    for(const direction of ['comprehensive','natal','career','wealth','relationship','wellbeing','decadal','yearly']) {
      await page.locator('#aiMode').selectOption(direction);
      const questions=await page.locator('#aiPresetQuestions button').allTextContents();
      assert.equal(questions.length,6);
      assert(questions.every(text=>text.length<=12));
      await page.locator('#aiPresetQuestions button').nth(5).click();
      const draft=await page.locator('#aiQuestion').inputValue();
      assert(draft.length>questions[5].length&&!usedPresets.has(draft));usedPresets.add(draft);
    }
    assert.equal(await page.locator('#aiSettings').evaluate(e=>e.tagName),'DIV');
    assert.equal(await page.locator('#apiKey').isVisible(),false);
    await page.locator('#openApiKey').click();
    assert.ok(await page.locator('#apiKeyDialog').isVisible());
    await page.locator('#apiKey').fill('test-local-key');
    await page.locator('#saveApiKey').click();
    assert.equal(await page.locator('#apiKeyDialog').isVisible(),false);
    assert.equal(await page.evaluate(()=>localStorage.getItem('qimen_deepseek_api_key')),'test-local-key');
    await page.locator('#openApiKey').click();await page.keyboard.press('Escape');
    assert.equal(await page.locator('#apiKeyDialog').isVisible(),false);
    assert.equal(await page.locator('#openApiKey').evaluate(e=>e===document.activeElement),true);
    for(const style of ['detail','conclusion','palaces','timing','brief']) {
      await page.locator('#aiStyle').selectOption(style);
      const label=await page.locator('#aiStyle option:checked').innerText();
      assert.ok(label.length>0);
    }
    await page.locator('#aiMode').selectOption('career');
    assert.equal(await page.evaluate(()=>localStorage.getItem('ziwei_records_v1')),savedBefore,'settings must not recalculate or alter saved records');
    const first=page.locator('details[data-turn-id="turn-1"]');
    assert.equal(await first.getAttribute('open'),'');
    await first.locator('summary').focus(); await page.keyboard.press('Enter');
    await page.waitForTimeout(50);
    assert.equal(await first.getAttribute('open'),null);
    assert.equal(await first.locator('.turn-answer').isVisible(),false);
    await openRecord(); assert.equal(await first.getAttribute('open'),null,'fold survives rerender');
    page.once('dialog',d=>d.dismiss());
    await page.locator('[data-delete-turn="turn-2"]').click();
    assert.equal(await page.locator('details[data-turn-id]').count(),2,'cancel does not delete');
    await page.evaluate(()=>{window.originalSetItem=Storage.prototype.setItem;Storage.prototype.setItem=function(){throw new Error('quota test')}});
    page.once('dialog',d=>d.accept()); await page.locator('[data-delete-turn="turn-2"]').click();
    assert.equal(await page.locator('details[data-turn-id]').count(),2,'failed storage restores answer');
    await page.evaluate(()=>{Storage.prototype.setItem=window.originalSetItem});
    page.once('dialog',d=>d.accept()); await page.locator('[data-delete-turn="turn-2"]').click();
    assert.equal(await page.locator('details[data-turn-id]').count(),1);
    assert.equal(await first.getAttribute('open'),null,'deleting another answer keeps fold');
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('ziwei_records_v1'))[0].aiHistory.length),1);
    await page.reload(); await openRecord();
    assert.equal(await page.locator('details[data-turn-id]').count(),1,'deletion persisted');
    await page.setViewportSize({width:390,height:844});
    await page.locator('summary.turn-question').focus();await page.keyboard.press('Space');
    await page.waitForTimeout(50);
    assert.equal(await page.locator('.turn-answer').isVisible(),false);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    assert.ok(await page.locator('#aiMode').isVisible());
    await page.locator('#openApiKey').click();assert.ok(await page.locator('#apiKeyDialog').isVisible());
    assert.ok(await page.locator('#apiKeyDialog').evaluate(e=>e.getBoundingClientRect().width<=innerWidth));
    await page.locator('#closeApiKey').click();
    await geometryAndAi(page);
    assert.deepEqual(errors,[]);
    console.log('PASS AI UI: keyboard fold/unfold, rerender state, cancel/delete/persist, quota rollback, removed import/export, mobile; no AI request.');
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});

async function geometryAndAi(page){
  const summary=page.locator('#entrySummary');
  for(const width of [320,375,390,430,600,601,1280]){
    await page.setViewportSize({width,height:900});
    for(const count of [2,3]){
      await page.locator('#entrySave').evaluate((node,count)=>{node.hidden=count===2},count);
      const layout=await summary.evaluate(el=>{
        const box=el.getBoundingClientRect(),controls=Array.from(el.querySelectorAll('.button-row button')).filter(node=>node.getClientRects().length);
        const byRow=new Map();for(const btn of controls){const b=btn.getBoundingClientRect();const y=Math.round(b.top);byRow.set(y,[...(byRow.get(y)||[]),b])}
        return {count:controls.length,direction:getComputedStyle(el).flexDirection, offsets:[...byRow.values()].map(row=>Math.abs((row[0].left+row.at(-1).right-box.left-box.right)/2)),fits:controls.every(node=>node.getBoundingClientRect().right<=innerWidth)};
      });
      assert.equal(layout.count,count);assert(layout.fits);
      if(width<=600)assert(layout.direction==='column'&&layout.offsets.every(offset=>offset<=1));
      else assert.equal(layout.direction,'row');
      if(width===375||width===601){
        const term=summary.locator('.zw-term').getByText('北京时间',{exact:true});
        assert.equal(await term.evaluate(el=>getComputedStyle(el).whiteSpace),'nowrap');
      }
      await shot(summary,'ziwei-birth-'+width+'-'+count+'buttons');
    }
  }
  await page.locator('#entrySave').evaluate(node=>{node.hidden=true});
  await page.setViewportSize({width:390,height:900});
  const panel=page.locator('#aiPanel');
  await shot(panel,'ziwei-ai-first');
  await page.evaluate(()=>{
    window.stage8Ai=[];window.stage8Release=null;
    window.fetch=(url,options)=>{const data=JSON.parse(options.body);window.stage8Ai.push(data);return new Promise(resolve=>{window.stage8Release=resolve})};
  });
  const finish=answer=>page.evaluate(value=>window.stage8Release(new Response(JSON.stringify({choices:[{message:{content:value},finish_reason:'stop'}]}),{status:200})),answer);
  await page.locator('#aiQuestion').fill('近期应该优先做什么？');
  const ask=page.locator('#askAi');
  const buttonWidth=(await ask.boundingBox()).width;
  await ask.click();
  await page.waitForFunction(()=>window.stage8Ai.length===1&&document.querySelector('#ziweiAiPending time').textContent!=='00:00');
  assert(await page.locator('#btnAiFollowup').isDisabled());
  assert(Math.abs((await ask.boundingBox()).width-buttonWidth)<=1,'pending state must keep the primary button width');
  const timer=page.locator('#ziweiAiPending');
  await page.emulateMedia({reducedMotion:'no-preference'});
  assert.deepEqual(await timer.evaluate(el=>[getComputedStyle(el).borderTopStyle,getComputedStyle(el,'::before').animationName]),['dashed','zw-ai-pulse']);
  await page.emulateMedia({reducedMotion:'reduce'});
  assert.equal(await timer.evaluate(el=>getComputedStyle(el,'::before').animationName),'none');
  await shot(panel,'ziwei-ai-timer');
  await finish('可以先梳理工作分工。');
  await page.locator('#ziweiAiPending').waitFor({state:'hidden'});
  assert.equal(await page.locator('details[data-turn-id]').count(),2);
  assert(await panel.locator('details[data-turn-id][open]').getByText('可以先梳理工作分工。',{exact:true}).isVisible());
  await shot(panel,'ziwei-ai-expanded');
  await page.locator('#collapseAllZiweiAi').click();
  assert.equal(await page.locator('details[data-turn-id][open]').count(),0);
  await shot(panel,'ziwei-ai-collapsed');
  await page.locator('#aiFollowupQuestion').fill('还有什么要问清楚？');
  await shot(panel,'ziwei-ai-followup');
  await page.locator('#aiFollowupQuestion').press('Control+Enter');
  await page.waitForFunction(()=>window.stage8Ai.length===2);
  await finish('【Z99】错误引用。');
  await page.waitForFunction(()=>window.stage8Ai.length===3);
  await finish('不妨先确认双方的时间安排。');
  await page.locator('#ziweiAiPending').waitFor({state:'hidden'});
  assert.equal(await page.locator('details[data-turn-id]').count(),3);
  assert(!/Z99|ai-basis/.test(await page.locator('#conversation').innerHTML()));
}
