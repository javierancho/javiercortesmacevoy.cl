import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {quotePass,quoteCandidate} from '../js/cost-core.mjs';
import {matchCandidates} from '../js/route-core.mjs';
const read=n=>JSON.parse(readFileSync(new URL('../data/'+n,import.meta.url)));
const geo=read('portal-geo-catalog.json'),data=read('tariff-estimates.json'),audit=read('national-coverage-audit.json');
const point=id=>geo.points.find(p=>p.id===id);
const pass={date:'2026-12-25',day:'friday',time:'12:00'};
test('all official records explicitly reviewed, only known locations can be linked',()=>{
 assert.equal(audit.dgcRecords.length,307);assert.equal(audit.vialidadRecords.length,212);assert.equal(Object.keys(audit.tariffDocuments).length,37);
 assert.equal(new Set(audit.dgcRecords.map(r=>r.id)).size,307);
 assert.equal(new Set(geo.points.map(p=>p.id)).size,geo.points.length);
 for(const row of audit.dgcRecords)for(const id of row.pointIds??[])assert.ok(point(id),id);
 for(const id of Object.keys(data.points))assert.ok(point(id),id);
 assert.equal(geo.nationalAudit.certifiedComplete,false);
});
test('actual published regional auto charges, including separate categories and verified zero',()=>{
 for(const [id,car] of [['mop-dgc-11',1550],['mop-dgc-31',2850],['mop-dgc-266',1750],['mop-dgc-147',4250],['mop-dgc-249',3300],['mop-dgc-128',3400],['mop-dgc-137',3600],['mop-dgc-259',3600],['mop-dgc-61',3100],['osm-13073491026',772],['osm-12159040363',1300],['osm-13056902351',0]]){
  const q=quotePass(data,point(id),pass,'1');assert.equal(q.state,'priced',id);assert.equal(q.amountHundredths,car*100,id);
 }
 assert.equal(quotePass(data,point('osm-12159040363'),pass,'5').amountHundredths,130000);
 assert.equal(quotePass(data,point('osm-12159040363'),pass,'2').amountHundredths,390000);
 assert.equal(quotePass(data,point('mop-dgc-259'),{...pass,date:'2027-01-01'},'1').amountHundredths,380000);
 assert.equal(quotePass(data,point('mop-dgc-31'),{...pass,date:'2027-01-01'},'1').historical,true);
});
test('alternative booths charged once and uncertain cases are not invented',()=>{
 const ps=['osm-12159040363','osm-12159040364'].map(point);
 const coords=[[ps[0].lon,ps[0].lat-.002],[ps[0].lon,ps[0].lat+.002]];
 assert.equal(matchCandidates(coords,ps).length,1);
 assert.equal(quotePass(data,point('mop-dgc-268'),pass,'1','peak').state,'uncertain');
 assert.equal(quotePass(data,point('mop-dv-155'),pass,'1').amountHundredths,80000);
 assert.equal(quoteCandidate(data,{point:point('mop-dgc-70'),offsetMeters:0},pass,'1').crossing,'uncertainLocation');
});

test("lateral booth on a mainline step requires review even at low offset",()=>{const p=point("mop-dgc-209");assert.equal(quoteCandidate(data,{point:p,offsetMeters:2,roadName:"Ruta 5 Sur",stepType:"fork"},pass,"1").crossing,"uncertainLocation");assert.equal(quoteCandidate(data,{point:p,offsetMeters:2,roadName:"Paine",stepType:"off ramp"},pass,"1").crossing,"probable");});

test("fiscal rates retained transparently and temporary 2026 suspension is not permanent",()=>{
 const las=quotePass(data,point("mop-dv-175"),pass,"1");assert.equal(las.amountHundredths,40000);assert.equal(las.historical,true);assert.equal(las.referenceDate,"2025-10");
 assert.equal(quotePass(data,point("mop-dv-174"),{date:"2026-01-20",day:"tuesday",time:"12:00"},"1").amountHundredths,0);
 assert.equal(quotePass(data,point("mop-dv-174"),pass,"1").amountHundredths,110000);
 assert.equal(quotePass(data,point("mop-dv-176"),pass,"1").amountHundredths,330000);
 assert.equal(quotePass(data,point("mop-dv-210"),pass,"1").amountHundredths,110000);
});
