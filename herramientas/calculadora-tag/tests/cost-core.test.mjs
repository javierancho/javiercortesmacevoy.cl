import assert from "node:assert/strict";
import {test} from "node:test";
import {readFileSync} from "node:fs";
import {fuelCost,passTime,quotePass,quoteCandidate,directionHint,ambiguousCandidates} from "../js/cost-core.mjs";
import {matchCandidates} from "../js/route-core.mjs";
const data=JSON.parse(readFileSync(new URL("../data/tariff-estimates.json",import.meta.url)));
const geo=JSON.parse(readFileSync(new URL("../data/portal-geo-catalog.json",import.meta.url)));
const north=geo.points.filter(p=>p.concession==="nueva-aconcagua"&&p.directionHint==="northbound").sort((a,b)=>a.code.localeCompare(b.code));
const pass=(date,time)=>({date,time,day:["sunday","monday","tuesday","wednesday","thursday","friday","saturday"][new Date(date+"T12:00Z").getUTCDay()]});
test("fuel is independent of TAG, supports decimal efficiency and rejects missing/zero inputs",()=>{
 assert.deepEqual(fuelCost(100000,1300,10),{litres:10,cost:13000});
 assert.deepEqual(fuelCost(25500,1300,12.5),{litres:2.04,cost:2652});
 for(const args of [[1000,0,10],[1000,1000,0],[1000,NaN,10],[-1,1000,10]])assert.equal(fuelCost(...args),null);
});
test("Lampa 2026 five northbound points, normal and peak; public tariff source",()=>{
 const q=(date,time,cat="1")=>north.map(p=>quotePass(data,p,pass(date,time),cat));
 assert.equal(north.length,5);
 assert.deepEqual(q("2026-12-24","12:00").map(x=>x.amountHundredths),[18100,21800,39700,48600,90000]);
 assert.equal(q("2026-12-24","12:00").reduce((s,x)=>s+x.amountHundredths,0),218200);
 assert.deepEqual(q("2026-12-24","18:00").map(x=>x.amountHundredths),[36200,43600,79400,97200,90000]);
 assert.equal(q("2026-12-25","10:00")[0].amountHundredths,36200);
 assert.equal(q("2026-12-25","07:30")[0].amountHundredths,18100);
 assert.equal(q("2026-12-27","19:00")[0].amountHundredths,36200);
 assert.equal(q("2026-12-21","09:30")[0].amountHundredths,36200);
 assert.equal(q("2026-12-22","09:30")[0].amountHundredths,18100);
 assert.equal(q("2026-12-24","12:00","2")[0].amountHundredths,32580);
 assert.ok(q("2026-12-24","12:00").every(x=>x.state==="priced"&&x.source.includes("nuevaaconcagua.cl")));
});
test("missing/expired rate not priced; preserved rate shown as previous reference",()=>{
 const old=geo.points.find(p=>p.concession==="autopista-central"),q=quotePass(data,old,pass("2027-01-04","12:00"),"1");
 assert.equal(q.state,"priced");assert.equal(q.historical,true);assert.equal(q.referenceDate,"2026-12-31");
 assert.equal(quotePass(data,north[0],pass("2028-01-01","12:00"),"1").state,"expired");
 assert.equal(quotePass(data,north[0],pass("2027-01-01","12:00"),"1").amountHundredths,38000);
 assert.equal(quotePass(data,{id:"unknown"},pass("2026-12-24","12:00"),"1").state,"unlinked");
 assert.equal(quotePass(data,north[0],null,"1").state,"noDate");
 let own=structuredClone(data);own.points[north[0].id].periods[0].charges["TAG/1/NORMAL"]={amountHundredths:18100,status:"retained",lastConfirmedAtUtc:"2026-12-01T00:00:00Z"};
 assert.equal(quotePass(own,north[0],pass("2026-12-24","12:00"),"1").status,"retained");
 delete own.points[north[0].id].periods[0].charges["TAG/1/NORMAL"];
 assert.equal(quotePass(own,north[0],pass("2026-12-24","12:00"),"1").state,"missingBand");
});
test("time calculation crosses midnight and scales to route duration",()=>{
 assert.deepEqual(passTime("2026-12-24","23:45",3600,500,1000),{date:"2026-12-25",time:"00:15",day:"friday"});
 assert.equal(passTime("","",3600,500,1000),null);
});
test("direction and ambiguous pairs do not add both directions",()=>{
 const p={id:"a",concession:"autopista-central",tariffRecordId:"autopista-central|NS|NS|PA17",lon:-70.7,lat:-33.4};
 const q={...p,id:"b",tariffRecordId:"autopista-central|NS|SN|PA18"};
 const ps=[p,q].map(x=>({...x,directionHint:directionHint(x)}));
 assert.deepEqual(matchCandidates([[-70.7,-33.5],[-70.7,-33.3]],ps).map(x=>x.point.id),["b"]);
 const a={id:"c",concession:"vespucio-sur",tariffRecordId:"vespucio-sur|OP|1.1",lat:-33.4,lon:-70.7};
 const b={...a,id:"d",tariffRecordId:"vespucio-sur|PO|1.1"};
 assert.equal(ambiguousCandidates([{point:a,alongMeters:3},{point:b,alongMeters:9}]).size,2);
});
test("national snapshot has all linked locations and finite amounts",()=>{
 assert.equal(Object.keys(data.points).length,geo.summary.linkedRecords); assert.ok(geo.points.length>=335);
 for(const v of Object.values(data.points))for(const p of v.periods)for(const c of Object.values(p.charges))assert.ok(Number.isInteger(typeof c==="number"?c:c.amountHundredths));
});

test("weak geographic matches retain prices and report crossing separately",()=>{
 const time=pass("2026-12-24","12:00");
 assert.equal(quoteCandidate(data,{point:north[0],offsetMeters:5},time,"1").state,"priced");
 const q=quoteCandidate(data,{point:north[0],offsetMeters:36},time,"1");
 assert.equal(q.state,"priced");assert.equal(q.crossing,"uncertainLocation");assert.equal(q.amountHundredths,18100);
 assert.equal(quoteCandidate(data,{point:north[0],offsetMeters:5},time,"1",true).crossing,"ambiguous");
});

test("2027 Lampa all five northbound rates and historical date distinctions",()=>{
 const q=(date,time)=>north.map(p=>quotePass(data,p,pass(date,time),"1"));
 assert.deepEqual(q("2027-01-04","12:00").map(x=>x.amountHundredths),[19000,22900,41600,51000,90000]);
 assert.deepEqual(q("2027-01-04","18:00").map(x=>x.amountHundredths),[38000,45800,83200,102000,90000]);
 assert.ok(q("2027-01-04","12:00").every(x=>x.historical===false));
 assert.ok(data.coverageSummary.validDec2027>=82);
 assert.ok(data.coverageSummary.validJan2027>=87);
 assert.equal(Object.keys(data.unmappedRecords).length,0);
 const ll=geo.points.find(p=>p.concession==="los-libertadores");
 assert.equal(quotePass(data,ll,pass("2027-01-31","12:00"),"1").historical,false);
 assert.equal(quotePass(data,ll,pass("2027-02-01","12:00"),"1").historical,true);
});
test("Ruta 78 seasonal and weekend rates respect direction; Ruta 68 historical rates",()=>{
 const p=geo.points.find(p=>p.code==="INT_446"),q=geo.points.find(p=>p.code==="INT_447"),r=geo.points.find(p=>p.concession==="ruta-68");
 const rate=(p,date,time)=>quotePass(data,p,pass(date,time),"1");
 assert.equal(rate(p,"2027-01-08","19:00").amountHundredths,114000);
 assert.equal(rate(q,"2027-01-08","19:00").amountHundredths,76000);
 assert.equal(rate(q,"2027-01-10","19:00").amountHundredths,114000);
 assert.equal(rate(p,"2027-04-09","19:00").amountHundredths,76000);
 assert.equal(rate(p,"2027-03-25","19:00").amountHundredths,114000);
 assert.equal(rate(q,"2027-03-28","19:00").amountHundredths,114000);
 assert.equal(rate(r,"2026-12-25","18:00").amountHundredths,400000);
 assert.equal(rate(r,"2027-01-04","12:00").historical,true);
 assert.equal(rate(r,"2027-01-04","12:00").amountHundredths,270000);
});

test("legacy fixed tariffs stay priced for all covered dates, four vehicle classes and quarter-hours",()=>{
 const dates=["2026-12-01","2026-12-16","2026-12-21","2026-12-22","2026-12-23","2026-12-24","2026-12-25","2026-12-26","2026-12-27","2027-01-01","2027-01-04","2027-01-09","2027-01-10","2027-03-25","2027-03-26","2027-07-16","2027-12-31"];
 let count=0;
 const legacy=geo.points.filter(p=>!p.national);
 for(const p of legacy)for(const date of dates)for(let slot=0;slot<96;slot++)for(const cat of ["1","2","3","4"]){
 const time=String(Math.floor(slot/4)).padStart(2,"0")+":"+String(slot%4*15).padStart(2,"0");
 const q=quotePass(data,p,pass(date,time),cat);assert.equal(q.state,"priced",p.id+" "+date+" "+time+" "+cat);assert.ok(Number.isInteger(q.amountHundredths)&&q.amountHundredths>=0);count++;
 }
 assert.equal(count,legacy.length*17*96*4);
});
test("published AVO matrix has 39 route pairs, one fixed charge and two per-km records",()=>{
 const records=Object.values(data.matrixRecords["avo-i"].records);assert.equal(records.length,42);
 assert.equal(records.filter(r=>r.metadata.model==="entry_exit").length,39);assert.equal(records.filter(r=>r.metadata.model==="area_fixed").length,1);
 for(const r of records)for(const period of r.periods)assert.equal(Object.keys(period.charges).length,8);
});

test("manual scenarios use only published bands and keep real tariff provenance",()=>{
 const p15=geo.points.find(p=>p.concession==="vespucio-norte"&&p.code==="P15"),p14=geo.points.find(p=>p.concession==="vespucio-norte"&&p.code==="P14");
 const q=(p,mode,date="2026-12-25")=>quotePass(data,p,pass(date,"11:28"),"1",mode);
 assert.deepEqual(["low","peak","high"].map(m=>q(p15,m).amountHundredths),[14068,28137,42205]);
 assert.deepEqual(["low","peak","high"].map(m=>q(p15,m).band),["TBFP","TBP","TS"]);
 assert.deepEqual(["low","peak","high"].map(m=>q(p14,m).amountHundredths),[48335,96670,96670]);
 assert.equal(q(p14,"high").band,"TBP");
 assert.deepEqual(["low","peak","high"].map(m=>q(north[0],m,"2027-01-04").amountHundredths),[19000,38000,38000]);
 const flat=geo.points.find(p=>Object.values(data.points[p.id]?.periods[0]?.charges??{}).length===4&&data.points[p.id].periods[0].charges["TAG/1/FLAT"]);
 assert.ok(flat);assert.ok(["low","peak","high"].every(m=>q(flat,m).band==="FLAT"));
 assert.equal(q(p15,"high","2027-01-04").historical,true);
 assert.equal(q(p15,"high","2028-01-04").state,"expired");
 assert.equal(q(p15,"auto").amountHundredths,14068);
});

