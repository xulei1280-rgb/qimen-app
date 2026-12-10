'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const createSolarPillars = require('../solar-pillars.js');
const context = vm.createContext({});
for (const file of ['qimen.js','birth-time.js','bazi-shensha.js','bazi-engine.js','solar-pillars.js']) {
  vm.runInContext(fs.readFileSync(file,'utf8'),context,{filename:file});
}
const helpers = vm.runInContext('({getDayGZ,getHourGZ,GZ60})',context);
const explicit = createSolarPillars(helpers);
const {BaziEngine, SolarPillars} = context;
const minute = 60000;
function civil(timestamp) {
  const date = new Date(timestamp + 8 * 60 * minute);
  return {year:date.getUTCFullYear(),month:date.getUTCMonth()+1,day:date.getUTCDate(),hour:date.getUTCHours(),minute:date.getUTCMinutes()};
}
let comparisons = 0;
function compare(time) {
  const expected = {...BaziEngine.buildPillars(time)};
  assert.deepEqual({...SolarPillars.buildPillars(time)},expected,JSON.stringify(time));
  assert.deepEqual(explicit.buildPillars(time),expected);
  const year=BaziEngine.getFlowYearNumber(time);
  assert.equal(SolarPillars.getFlowYearNumber(time),year);
  assert.equal(SolarPillars.getFlowYearGZ(year),BaziEngine.getFlowYearGZ(year));
  comparisons++;
}
let terms = 0;
for (let year=1900;year<=2100;year++) {
  const rows=BaziEngine.getFlowMonths(year,'甲');
  assert.deepEqual(explicit.getFlowMonths(year),Array.from(rows,({gz,startAt})=>({gz,startAt})));
  for (const row of rows) {
    const boundary=Math.ceil(Date.parse(row.startAt)/minute)*minute;
    for (const shift of [-1,0,1]) compare(civil(boundary+shift*minute));
    terms++;
  }
  for (let month=1;month<=12;month++) {
    const midnight=Date.UTC(year,month-1,1,-8);
    for (const delta of [-61,-60,-1,0,12*60,22*60+59,23*60,23*60+59,24*60]) compare(civil(midnight+delta*minute));
  }
  if (new Date(Date.UTC(year,1,29)).getUTCDate()===29) {
    const leap=Date.UTC(year,1,29,-8);
    for (const h of [0,12,23,24]) compare(civil(leap+h*60*minute));
  }
}
assert.equal(terms,2412);
for (const [y,m,d,h,min] of [[1900,1,1,23,59],[1992,2,29,0,0],[2026,2,4,4,1],[2026,12,7,23,0],[2100,1,8,12,0]]) {
  const expected=context.paiPan(y,m,d,h,min);
  context.BaziEngine=SolarPillars;
  try { assert.deepEqual(context.paiPan(y,m,d,h,min),expected); }
  finally { context.BaziEngine=BaziEngine; }
}
console.log('PASS SolarPillars matches 2,412 solar-term boundaries and '+comparisons+' civil-minute samples');
