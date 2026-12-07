const fs = require('fs');
{const readFileSync=fs.readFileSync;fs.readFileSync=function(){const out=readFileSync.apply(fs,arguments);return typeof out==='string'?out.replace(/\r\n/g,'\n'):out}} // 兼容 CRLF 检出

const html = fs.readFileSync('index.html', 'utf8');
function assert(condition, message) {
  if (!condition) throw new Error(message);
}
assert(['年','月','日','时','分'].every(unit=>html.includes('<span>'+unit+'</span>')), 'Qimen date/time controls should expose visible units');
assert((html.match(/class="qm-time-field"/g)||[]).length===5, 'Qimen date/time controls should use five consistent labeled fields');

assert(html.includes('<textarea rows="2" placeholder="输入你想问的事情..." id="question"'), 'main Qimen question should support multi-line entry');
assert(html.includes('<textarea id="followupQuestion" rows="2"'), 'Qimen follow-up question should support multi-line entry');
assert(html.includes('handleQimenAiKeydown(event)') && html.includes('handleQimenAiKeydown(event,true)'), 'Qimen question fields should support Ctrl/Cmd+Enter sending');
assert(html.includes('function autoGrowQimenAiTextarea') && html.includes('max=164') && html.includes('function resetQimenAiTextarea'), 'Qimen question fields should auto-grow and reset after sending');
assert(html.includes('function showQimenAiPending') && html.includes('id="qimenAiPending"') && html.includes('AI 正在分析 · 已用 '), 'Qimen AI should show an elapsed analysis status');
assert(/async function analyzeWithAI\(\)[\s\S]*?showQimenAiPending\(aiRequestId\)[\s\S]*?clearQimenAiPending\(aiRequestId\)/.test(html), 'Qimen AI pending status should start and stop with each request');
assert(html.includes('src="deepseek-client.js?v=20260817.1"') && html.includes('DeepSeekClient.requestFinal({apiKey:apiKey,messages:messages,maxTokens:16384'), 'Qimen AI should use the shared DeepSeek final-answer fallback');
assert(html.includes('src="bazi-engine.js?v=luck-20261128.19"') && html.includes('id="qimenBaziRecord"') && html.includes('function createQimenBaziProfile'), 'Qimen should support selecting or creating a linked Bazi profile');
assert(html.includes('BAZI_RECORDS_STORAGE') && html.includes('BaziEngine.createBaziProfile') && html.includes('清除关联'), 'new Qimen Bazi profiles should reuse the Bazi record store and allow clearing');
assert(html.includes('plateData.linkedBazi=cloneQimenBazi(qimenLinkedBazi)') && html.includes('qimenLinkedBazi=cloneQimenBazi(plateData.linkedBazi)'), 'Qimen plate creation and history loading should retain a frozen Bazi snapshot');
assert(html.includes('奇门是当前问题、决策与短期应期的主依据') && html.includes('八字只能补充长期趋势、所处阶段与个人倾向'), 'Qimen AI prompt should keep Qimen primary and Bazi supplemental');
assert(/href="index\.html" aria-current="page">奇门<\/a>[\s\S]*href="bazi\.html">八字<\/a>[\s\S]*href="liuyao\.html">六爻<\/a>[\s\S]*href="ziwei\.html">紫微<\/a>[\s\S]*href="daily\.html">日运<\/a>/.test(html), 'Qimen should expose the unified five-module navigation');
assert(!html.includes('record-alpha-index') && !html.includes('qm-example-grid'), 'Qimen keeps both history orders and removes the old example');
assert(html.includes('class="qm-palace-demo"') && /qm-ming-sample">命<\/span> 天盘年命<\/div><\/div>'\+renderQimenPalaceDemo\(\)/.test(html), 'the static demo follows the right legend');
assert(/id="longitude" value=""/.test(html) && !html.includes('103.99505'), 'longitude must not have an anonymous default');
assert(/id="qimenSolarFields"[^>]*hidden/.test(html), 'location controls start collapsed');
assert(html.includes('onclick="requestQimenCast(false)"') && html.includes('onclick="requestQimenCast(true)"'), 'both buttons must preflight before the cast wrapper');
const a = require('node:assert/strict');
const vm = require('node:vm');
const birthLink = require('./qimen-birth-link.js');
const q = vm.createContext({});
for (const file of ['qimen.js','birth-time.js','bazi-shensha.js','bazi-engine.js']) vm.runInContext(fs.readFileSync(file,'utf8'),q);
const calendar = vm.runInContext('({ganzhi:GZ60, yi:XUN_SHOU_YI_MAP, xun:getXunShou, yearAt:t=>BaziEngine.getFlowYearGZ(BaziEngine.getFlowYearNumber(t))})',q);
for (const [year, stem] of [['甲子','戊'],['甲戌','己'],['甲申','庚'],['甲午','辛'],['甲辰','壬'],['甲寅','癸'],['癸酉','癸'],['甲亥','']]) {
  a.equal(birthLink.effectiveStem(year,calendar),stem);
}
const real = vm.runInContext(`(() => {
  for(let d=1;d<=12;d++){const data=paiPan(2026,12,d,9,0);if(data.riZhu==='甲')return data}
})()`,q);
a.equal(birthLink.locate(real,'辛').ground.hosted,true);
a.equal(birthLink.locate(real,'辛').ground.visible,2);
a.deepEqual(birthLink.locate(real,'辛').sky,[3]);
a.equal(birthLink.zone({juInfo:{dun:'阳'}},1),'内盘');
a.equal(birthLink.zone({juInfo:{dun:'阴'}},1),'外盘');
a.equal(birthLink.zone({juInfo:{dun:'阴'}},2),'内盘');
const flagged={...real,gongs:{...real.gongs,3:{...real.gongs[3],tianPan:'辛丁',jiaXingTian:true,jxTianStems:[false,true],rmTianStems:[false,true],menPo:true}}};
a.doesNotMatch(birthLink.facts(flagged,3,'辛','Tian'),/击刑|入墓/);
a.match(birthLink.facts(flagged,3,'丁','Tian'),/丁击刑.*丁入墓/);
const birth={timeUnknown:true,solarDate:{year:2026,month:2,day:4},savedYear:'甲子'};
const pending=birthLink.analyze(real,birth,'career',calendar);
a.deepEqual(pending.sky,[]);
a.match(pending.text,/乙巳.*丙午/);
a.match(birthLink.analyze(real,{...birth,solarDate:{year:2026,month:2,day:5}},'general',calendar).text,/天盘.*地盘/);
a.match(birthLink.analyze(real,{savedYear:'甲午'},'general',calendar).text,/中五寄坤二/);

console.log('qimen page checks ok');
require('./check-location-search.js');
