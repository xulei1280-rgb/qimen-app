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
