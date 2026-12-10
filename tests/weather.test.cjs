const { test } = require('node:test');
const assert = require('node:assert/strict');
const ts = require('typescript');
const fs = require('node:fs');
class Clock extends Date { constructor(...args) { super(...(args.length ? args : ['2026-12-10T18:00:00Z'])); } static now() { return new Date('2026-12-10T18:00:00Z').getTime(); } }
function load(fetch) {
 const exports = {};
 const code = ts.transpileModule(fs.readFileSync(require('node:path').resolve(__dirname,'../lib/weather.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
 new Function('exports','fetch','Date',code)(exports,fetch,Clock); return exports;
}
const geo = { results: [{ name:'Cabo San Lucas',country:'Mexico',country_code:'MX',latitude:22.89,longitude:-109.91,timezone:'America/Mazatlan' }] };
const dates = (start,end) => { const result=[];for(let d=new Date(start+'T00:00:00Z');d.toISOString().slice(0,10)<=end;d.setUTCDate(d.getUTCDate()+1))result.push(d.toISOString().slice(0,10));return result; };
function daily(time, temp=80) { return { time,temperature_2m_max:time.map(()=>temp),temperature_2m_min:time.map(()=>65),precipitation_probability_max:time.map(()=>15),precipitation_sum:time.map(()=>0.02),wind_speed_10m_max:time.map(()=>12),weathercode:time.map(()=>1) }; }
function provider({ forecastEnd='2026-12-25', failArchive=false, failForecast=false, nullTemperature=false, missingProbability=false }={}) {
 const calls=[];return { calls, fetch:async (url,options)=>{
  const u=new URL(url);calls.push({url:u,options});
  if(u.hostname==='geocoding-api.open-meteo.com')return {ok:true,json:async()=>geo};
  assert.equal(u.searchParams.get('latitude'),'22.89');
  if(u.hostname==='api.open-meteo.com'){
   assert.equal(u.searchParams.get('forecast_days'),'16');assert.equal(u.searchParams.get('timezone'),'America/Mazatlan');assert.equal(u.searchParams.has('end_date'),false);
   const d=daily(dates('2026-12-10',forecastEnd));
   if(nullTemperature)d.temperature_2m_max[d.time.indexOf('2026-12-19')]=null;
   if(missingProbability)d.precipitation_probability_max=d.time.map(()=>null);
   return {ok:!failForecast,json:async()=>({daily:d})};
  }
  assert.equal(u.hostname,'archive-api.open-meteo.com');
  return {ok:!failArchive,json:async()=>({daily:daily(dates(u.searchParams.get('start_date'),u.searchParams.get('end_date')),75)})};
 }};
}
test('Los Cabos resolves in Mexico and keeps forecasts when only the trip end is out of range',async()=>{
 const p=provider();const w=await load(p.fetch).getWeatherForTrip('Los Cabos','2026-12-19','2026-12-26');
 assert.equal(p.calls[0].url.searchParams.get('name'),'Cabo San Lucas');assert.equal(p.calls[0].url.searchParams.get('countryCode'),'MX');
 assert.equal(w.latitude,22.89);assert.equal(w.source,'mixed');assert.equal(w.days.length,8);
 assert.equal(w.days.filter(d=>d.source==='forecast').length,7);assert.equal(w.days[7].source,'historical_avg');assert.equal(w.days[0].highTemp,80);assert.equal(w.days[7].highTemp,75);
 assert.ok(p.calls.filter(c=>c.url.hostname==='archive-api.open-meteo.com').every(c=>c.url.searchParams.get('start_date').endsWith('-12-26')));
});
test('fully covered trip uses only forecasts and refreshes hourly',async()=>{
 const p=provider({forecastEnd:'2026-12-26'});const w=await load(p.fetch).getWeatherForTrip('Los Cabos','2026-12-19','2026-12-26');
 assert.equal(w.source,'forecast');assert.equal(w.days.length,8);assert.equal(p.calls.length,2);assert.equal(p.calls[1].options.next.revalidate,3600);
});
test('archive outage does not discard usable forecast dates',async()=>{
 const p=provider({failArchive:true});const w=await load(p.fetch).getWeatherForTrip('Los Cabos','2026-12-19','2026-12-26');
 assert.equal(w.days.length,7);assert.deepEqual(w.missingDates,['2026-12-26']);
});
test('missing forecast temperatures are not zero and missing rain probability is not 0%',async()=>{
 const p=provider({nullTemperature:true,missingProbability:true});const w=await load(p.fetch).getWeatherForTrip('Los Cabos','2026-12-19','2026-12-26');
 assert.equal(w.days[0].source,'historical_avg');assert.equal(w.days[1].precipProbability,null);assert.equal(w.days[1].source,'forecast');
});
test('forecast failure is explicitly labeled historical rather than forecast',async()=>{
 const p=provider({failForecast:true});const w=await load(p.fetch).getWeatherForTrip('Los Cabos','2026-12-19','2026-12-26');assert.equal(w.source,'historical_avg');assert.ok(w.days.every(d=>d.source==='historical_avg'));
});
test('past trips retain actual archive weather',async()=>{
 const p=provider();const w=await load(p.fetch).getWeatherForTrip('Los Cabos','2025-12-19','2025-12-20');assert.equal(w.source,'historical_actual');assert.equal(w.days.length,2);assert.equal(p.calls.length,2);
});
