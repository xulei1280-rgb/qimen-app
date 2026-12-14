'use strict';
// Isolated synthetic storage only; exercise each normal automatic-save entry.
const assert = require('node:assert/strict');
const profiles = require('../shared-birth-profiles.js');
const alpha = require('../record-alpha-index.js');
const {chromium, launchOptions, url} = require('./check-playwright-env.cjs');

function checkProjectionAndSorting() {
  const source = new Map();
  const storage = {
    getItem: key => source.get(key) ?? null,
    setItem: (key, value) => source.set(key, value),
    removeItem: key => source.delete(key),
  };
  const recentKey = 'bazi_recent_birth_location_v1';
  for (const value of ['', '坏数据', '{"name":"地点","lng":null}', '{"name":"地点","lng":""}', '{"name":"地点","lng":181}', '{"name":"地点","lng":0,"lat":91}', '{"name":" ","lng":0}']) {
    storage.setItem(recentKey,value);
    assert.equal(profiles.recentLocation(storage),null,value);
  }
  const savedPlace = {name:'旧地点',lng:0,lat:30};
  storage.setItem(recentKey,JSON.stringify(savedPlace));
  assert.deepEqual(profiles.recentLocation(storage),savedPlace);
  assert.equal(profiles.recentLocation(storage,[]),null);
  assert.equal(profiles.recentLocation(storage,[savedPlace]),savedPlace);
  storage.removeItem(recentKey);
  const baziRow = { id: 'same-id', name: '编辑过的标题', aiHistory: ['私有问答'], bazi: { person: '曾甲', gender: '女',
    time: { calendarType: 'lunar', sourceDate: { year: 2023, month: 2, day: 2, isLeap: true },
      input: { year: 2023, month: 3, day: 23, hour: 8, minute: 20 }, enabled: true, daylightSaving: false,
      location: { name: '旧地点名', lng: 119.5, lat: 30 } } } };
  const ziweiRow = { id: 'same-id', localBirthData: { personLabel: '曾甲', gender: 'female', calendarType: 'solar',
    solarDate: '2023-03-23', birthTime: '08:20', timeBasis: 'trueSolar', useDaylightSaving: false,
    location: { name: '新地点名', lng: 119.5, lat: 31 } }, natalSnapshot: { private: 'source chart' } };
  storage.setItem('bazi_records', JSON.stringify([baziRow]));
  storage.setItem('ziwei_records_v1', JSON.stringify([ziweiRow]));
  const seed = [...source];
  assert.equal(profiles.incoming(storage, 'bazi').length, 0);
  assert.equal(profiles.incoming(storage, 'ziwei').length, 0);
  const westBazi=structuredClone(baziRow),westZiwei=structuredClone(ziweiRow);
  Object.assign(westBazi.bazi.time,{location:{name:'昆明',lng:102.7183},correction:-69});
  westZiwei.localBirthData.location={name:'昆明',lng:102.71834};
  westZiwei.natalSnapshot.effective={trueSolar:{correctionMinutes:-69.13}};
  const westStorage=new Map([['bazi_records',JSON.stringify([westBazi])],['ziwei_records_v1',JSON.stringify([westZiwei])]]);
  const west={getItem:key=>westStorage.get(key)};
  for(const module of ['bazi','ziwei'])assert.equal(profiles.incoming(west,module).length,0,'负校正分别按两套引擎取整比较');
  westBazi.bazi.time.correction=-69.5001;
  westStorage.set('bazi_records',JSON.stringify([westBazi]));
  for(const module of ['bazi','ziwei'])assert.equal(profiles.incoming(west,module).length,1,'跨越八字分钟边界不能合并');
  westBazi.bazi.time.correction=-69;
  westZiwei.natalSnapshot.effective.trueSolar.correctionMinutes=-69;
  westStorage.set('bazi_records',JSON.stringify([westBazi]));
  westStorage.set('ziwei_records_v1',JSON.stringify([westZiwei]));
  for(const module of ['bazi','ziwei'])assert.equal(profiles.incoming(west,module).length,1,'紫微秒数精度不足以排除跨分时不能合并');
  assert.deepEqual(profiles.people(storage).map(profile => profile.sourceModule), ['bazi']);
  const lunar = profiles.read(storage, 'bazi')[0];
  assert.equal(lunar.sourceDate.isLeap, true);
  assert.doesNotMatch(JSON.stringify(lunar), /编辑过的标题|私有问答/);
  assert.deepEqual([...source], seed, 'projection must never write either source');
  storage.setItem('bazi_records', 'bad raw record');
  const shown = profiles.incoming(storage, 'bazi')[0];
  assert.equal(shown.sourceModule, 'ziwei');
  assert.equal(storage.getItem('bazi_records'), 'bad raw record');
  assert(!('natalSnapshot' in shown));
  const distinct = { ...ziweiRow, localBirthData: { ...ziweiRow.localBirthData, personLabel: '曾乙' } };
  storage.setItem('ziwei_records_v1', JSON.stringify([distinct]));
  storage.setItem('bazi_records', JSON.stringify([baziRow]));
  assert.equal(profiles.people(storage).length, 2, 'equal local IDs do not identify people');
  const unknown = { ...baziRow, bazi: { ...baziRow.bazi, time: { ...baziRow.bazi.time, timeUnknown: true } } };
  assert.equal(profiles.project(unknown, 'bazi').clock, null);
  assert.equal(profiles.fingerprint(profiles.project(unknown, 'bazi')), '');
  assert.equal(profiles.project({ ...baziRow, bazi: { ...baziRow.bazi, person: '未命名' } },'bazi').person, '');
  const legacy = structuredClone(baziRow);
  delete legacy.bazi.time.daylightSaving;
  storage.setItem("bazi_records",JSON.stringify([legacy]));
  storage.setItem("ziwei_records_v1",JSON.stringify([ziweiRow]));
  assert.equal(profiles.project(legacy,"bazi").complete,false);
  assert.equal(profiles.people(storage).length,2);
  assert.equal(profiles.incoming(storage,"ziwei").length,0);
  assert.deepEqual(profiles.validatedOrigin(storage,legacy,"bazi",{sourceModule:"ziwei",sourceId:"same-id"}),{sourceModule:"ziwei",sourceId:"same-id"});
  assert.equal(profiles.validatedOrigin(storage,{...legacy,bazi:{...legacy.bazi,person:"他人"}},"bazi",{sourceModule:"ziwei",sourceId:"same-id"}),null);
  legacy.bazi.time.daylightSaving="false";
  storage.setItem("bazi_records",JSON.stringify([legacy]));
  assert.equal(profiles.incoming(storage,"ziwei").length,1);
  delete legacy.bazi.time.daylightSaving;
  legacy.bazi.person="";legacy.bazi.pillars={day:"甲子"};legacy.name="曾甲 甲子日";
  storage.setItem("bazi_records",JSON.stringify([legacy]));
  assert.equal(profiles.incoming(storage,"ziwei").length,0);
  storage.setItem("bazi_records",JSON.stringify([legacy,{...legacy,id:"second-legacy"}]));
  assert.equal(profiles.incoming(storage,"ziwei").length,2);
  assert(profiles.storeDraft(storage, { person:'曾甲', sourceDate:lunar.sourceDate, calendarType:'lunar', gender:'female' }, 1000));
  assert.equal(profiles.consumeDraft(storage, 2000, true).sourceDate.isLeap, true);
  assert.equal(profiles.consumeDraft(storage, 2000).sourceDate.isLeap, true);
  assert.equal(profiles.consumeDraft(storage, 2000), null);
  assert(profiles.storeDraft(storage, { person:'曾甲', sourceDate:lunar.sourceDate, calendarType:'lunar', gender:'female' }, 1000));
  assert.equal(profiles.consumeDraft(storage, 400000), null);
  for (const [name, letter] of [[' 曾甲','Z'], ['單乙','S'], ['區丙','O'], ['乐丁','Y'], ['Ａnn','A'], ['zhao','Z'], ['龘甲','D'], ['７仪','#'], ['@杨','#']]) {
    assert.equal(alpha.initial(name), letter, name);
  }
  const rows = ['赵甲','曾甲','Ad','Z','单','数字','123','A'].map((name,index)=>({ name, time:index, id:String(index) }));
  assert(!alpha.organize(rows.slice(1),'alpha').showIndex);
  assert(!alpha.organize(rows.map(row=>({...row,name:'A'})),'alpha').showIndex);
  assert(alpha.organize(rows,'alpha').showIndex);
  assert.deepEqual(alpha.organize(rows.filter(row=>row.id==='0'||row.id==='1'),'alpha').groups[0][1].map(row=>row.id),['1','0']);
  assert.equal(alpha.organize(rows,'oldest').groups[0][1][0].id,'0');
  console.log('PASS shared projection, ownership, corruption, identity, draft and offline A–Z groups');
}

const modules = [
  {page:'index.html', key:'qimen_auto_history', status:'#statusStrip', cast:p=>p.evaluate(()=>doPaiPan())},
  {page:'liuyao.html', key:'liuyao_records_v1', status:'#questionSummaryStatus', cast:p=>p.evaluate(()=>{document.getElementById('question').value='测试事项能否完成';finishCast('manual',[7,8,7,8,7,8],collectMeta())})},
  {page:'ziwei.html', key:'ziwei_records_v1', status:'#statusBanner', cast:async p=>{
    await p.locator('input[name="timeBasis"][value="beijing"]').check();
    await p.locator('#birthForm button[type="submit"]').click();
  }},
];

async function checkQimenLunarStorage(browser) {
  const context=await browser.newContext({timezoneId:'Asia/Shanghai'});
  try {
    const page=await context.newPage();
    await context.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
    await context.addInitScript(()=>{localStorage.setItem('qimen_guide_seen_v1','1')});
    await page.goto(url('index.html'));
    const expected={year:2025,month:6,day:3,isLeap:true,hour:9,minute:30};
    const auto='qimen_auto_history',saved='qimen_history';
    await page.evaluate(async t=>{await AssetLoader.load('lunar');setQimenCalendar('lunar',t)},expected);
    assert.equal(await page.evaluate(()=>doPaiPan()),true);
    page.once('dialog',dialog=>dialog.accept('闰六月记录核验'));
    await page.locator('#btnSave').click();
    const read=key=>page.evaluate(key=>localStorage.getItem(key),key);
    const autoRaw=await read(auto),savedRaw=await read(saved);
    for(const raw of [autoRaw,savedRaw]){
      const record=JSON.parse(raw)[0];
      assert.equal(record.currentCal,'lunar');
      assert.deepEqual(record.data.lunarInput,expected);
      assert.deepEqual(record.data.inputTime,{year:2025,month:7,day:27,hour:9,minute:30});
    }
    await page.reload();
    for(const [kind,raw] of [['auto',autoRaw],['saved',savedRaw]]){
      const id=JSON.parse(raw)[0].id;
      await page.evaluate(({id,kind})=>loadHistory(id,kind),{id,kind});
      assert.equal(await page.locator('#tabLunar').getAttribute('aria-pressed'),'true');
      assert(await page.locator('#qimenLunarLeap').isChecked());
      assert(await page.locator('#plateFreshness').evaluate(node=>node.hidden));
      assert.equal(await page.evaluate(()=>currentPlateInputFingerprint()===plateInputFingerprint),true);
    }
    assert.equal(await read(auto),autoRaw);assert.equal(await read(saved),savedRaw);
    await page.locator('#year').fill('');
    assert.equal(await page.evaluate(()=>doPaiPan()),false);
    assert.equal(await read(auto),autoRaw);assert.equal(await read(saved),savedRaw);

    await page.evaluate(({auto,raw})=>{
      const [source]=JSON.parse(raw);
      const old=(id,calendar,revise)=>{
        const item=JSON.parse(JSON.stringify(source));item.id=id;
        item.currentCal=item.data.currentCal=calendar;
        revise(item.data);return item;
      };
      const rows=[old(101,'solar',data=>{delete data.inputTime;delete data.lunarInput}),
        old(102,'lunar',data=>{delete data.lunarInput}),
        old(103,'lunar',data=>{delete data.inputTime;data.trueSolar={enabled:true,longitude:102.7183,correction:-69,location:{name:'昆明',lng:102.7183}}}),
        old(104,'lunar',data=>{data.lunarInput.day=4})];
      localStorage.setItem(auto,JSON.stringify(rows));
    },{auto,raw:autoRaw});
    const legacyRaw=await read(auto);
    for(const [id,mode] of [[101,'solar'],[102,'lunar'],[103,'solar'],[104,'lunar']]){
      await page.evaluate(id=>loadHistory(id,'auto'),id);
      assert.equal(await page.evaluate(()=>currentCal),mode);
      assert.equal(await page.evaluate(()=>currentPlateInputFingerprint()===plateInputFingerprint),true);
      if(mode==='lunar')assert.deepEqual(await page.evaluate(()=>plateData.lunarInput),expected);
      if(id===103){
        assert.deepEqual(await page.evaluate(()=>qimenTimeRows(plateData).map(row=>row[0])),['起盘用时','真太阳时']);
        assert.match(await page.locator('#solarPreview').textContent(),/仅保存起盘用时/);
      }
    }
    assert.equal(await read(auto),legacyRaw);

    const malformed='[{"id":"leave-unchanged"}]BROKEN';
    await page.evaluate(({auto,saved,malformed})=>{for(const key of [auto,saved])localStorage.setItem(key,malformed)},{auto,saved,malformed});
    await page.reload();
    await page.evaluate(async t=>{await AssetLoader.load('lunar');setQimenCalendar('lunar',t)},expected);
    assert.equal(await page.evaluate(()=>doPaiPan()),true);
    page.once('dialog',dialog=>dialog.accept('不应保存'));
    await page.locator('#btnSave').click();
    assert.equal(await read(auto),malformed);assert.equal(await read(saved),malformed);
    console.log('PASS Qimen lunar automatic/manual storage, old chart restoration, invalid-date zero writes and corrupt raw preservation');
  } finally { await context.close(); }
}

async function run() {
  checkProjectionAndSorting();
  const browser = await chromium.launch(launchOptions);
  try {
    for (const mod of modules) {
      for (const raw of ['[{"id":"recognizable-old-record"}]BROKEN', '{"old":"recognizable-old-record"}', null, '', '[]']) {
        const context = await browser.newContext({timezoneId:'Asia/Shanghai'});
        try {
          const page = await context.newPage(), errors = [];
          page.on('pageerror', e=>errors.push(e.message));
          await page.route('**/*', route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
          await page.addInitScript(({key,raw})=>{localStorage.setItem('qimen_guide_seen_v1','1');if(raw!==null)localStorage.setItem(key,raw)}, {key:mod.key,raw});
          await page.goto(url(mod.page));
          // Count writes after initialization, including any refused direct mutation.
          await page.evaluate(key=>{
            window.recordWrites=0;
            const set=Storage.prototype.setItem;
            Storage.prototype.setItem=function(k,v){if(k===key)window.recordWrites++;return set.call(this,k,v)};
          },mod.key);
          await mod.cast(page);
          const corrupt = raw && raw!=='[]';
          if (corrupt) {
            assert.equal(await page.evaluate(key=>localStorage.getItem(key),mod.key),raw,mod.page+' preserves raw');
            assert.match(await page.locator(mod.status).textContent(),/停止写入.*保护原数据/);
            assert.doesNotMatch(await page.locator(mod.status).textContent(),/已.*保存|保存成功/);
            assert.equal(await page.evaluate(()=>window.recordWrites),0);
            if (mod.page==='index.html') {
              await page.evaluate(()=>{updateCurrentAutoHistory();setRecords(AUTO_HISTORY_STORAGE,[])});
              // Independent keys still work, including the shared Bazi store.
              for(const other of ['qimen_history','bazi_records']) {
                assert.equal(await page.evaluate(key=>setRecords(key,[]),other),true);
              }
            } else if(mod.page==='liuyao.html') {
              await page.locator('#tabHistory').click();
              assert.match(await page.locator('#historyStatus').textContent(),/停止写入.*保护原数据/);
              await page.evaluate(()=>{persistCurrent('questionSummaryStatus');exportRecords()});
              assert.match(await page.locator('#historyStatus').textContent(),/无法导出/);
              await page.evaluate(()=>{try{writeRecords([])}catch(e){}});
            } else {
              await mod.cast(page);
              assert.match(await page.locator(mod.status).textContent(),/停止写入/);
            }
            assert.equal(await page.evaluate(()=>window.recordWrites),0);
            assert.equal(await page.evaluate(key=>localStorage.getItem(key),mod.key),raw);
          } else {
            let rows = await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),mod.key);
            assert.equal(rows.length,1,mod.page+' empty/missing storage can save');
            const id=rows[0].id;
            // A complete saved record survives an ordinary second update/build.
            if(mod.page==='index.html')await page.evaluate(()=>updateCurrentAutoHistory());
            else if(mod.page==='liuyao.html')await page.evaluate(()=>persistCurrent());
            else {await page.locator('#entryEdit').click();await page.locator('#birthForm button[type="submit"]').click()}
            rows=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),mod.key);
            assert.equal(rows.length,1);assert.equal(rows[0].id,id);
          }
          assert.deepEqual(errors,[],mod.page+' page errors');
        } finally {await context.close()}
      }
    }
    // Each Qimen key must fail independently, even when writes precede a read.
    for(const key of ['qimen_history','bazi_records']) {
      const context=await browser.newContext();
      try {
        const page=await context.newPage();
        await page.goto(url('index.html'));
        await page.evaluate(key=>localStorage.setItem(key,'{"old":"retain-me"}'),key);
        assert.equal(await page.evaluate(key=>setRecords(key,[]),key),false);
        assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),'{"old":"retain-me"}');
        assert.equal(await page.evaluate(()=>setRecords(AUTO_HISTORY_STORAGE,[])),true);
      }finally{await context.close()}
    }
    await checkQimenLunarStorage(browser);
    console.log('PASS record protection: 3 modules × malformed/non-array/missing/empty/valid; normal auto-save, update, refusal, export refusal, Qimen key isolation.');
  } finally {await browser.close()}
}
module.exports=run;
if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1});
