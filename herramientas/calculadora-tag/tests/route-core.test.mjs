import assert from "node:assert/strict";
import {test} from "node:test";
import {parsePlaces,parseRoute,matchCandidates,matchAvoCandidates,civilDuration,returnDeparture,googleMapsUrl} from "../js/route-core.mjs";
test("filters geocoder to Chile, deduplicates and creates a readable label",()=>{
 const feature=(lon,countrycode)=>({geometry:{coordinates:[lon,-33.45]},properties:{name:"Plaza",city:"Santiago",country:"Chile",countrycode}});
 const p=parsePlaces({features:[feature(-70.66,"CL"),feature(-70.66,"CL"),feature(-70.67,"AR")]});
 assert.equal(p.length,1);assert.match(p[0].label,/Plaza, Santiago, Chile/);
});
test("route data rejects errors and wrong geometries",()=>{
 assert.throws(()=>parseRoute({code:"NoRoute"}));
 assert.throws(()=>parseRoute({code:"Ok",routes:[{geometry:{type:"LineString",coordinates:[[500,2],[2,1]]},distance:10,duration:3}]}));
 const v=parseRoute({code:"Ok",routes:[{geometry:{type:"LineString",coordinates:[[-70.7,-33.4],[-70.6,-33.4]]},distance:10000,duration:600}]});
 assert.equal(v.distance,10000);assert.equal(v.coords.length,2);
});
test("candidate proximity is ordered along route and does not confirm a crossing",()=>{
 const out=matchCandidates([[-70.7,-33.4],[-70.6,-33.4]],[{id:"b",lon:-70.62,lat:-33.4001},{id:"a",lon:-70.69,lat:-33.4},{id:"far",lon:-70.65,lat:-33.401}]);
 assert.deepEqual(out.map(c=>c.point.id),["a","b"]);assert.ok(out[1].offsetMeters<45);
});
test("civil date and time inputs handle midnight and incomplete/invalid values",()=>{
 assert.deepEqual(civilDuration("2026-12-24","23:30","2026-12-25","00:15"),{state:"valid",minutes:45});
 assert.equal(civilDuration("2026-12-24","","","").state,"incomplete");
 assert.equal(civilDuration("2026-12-24","23:30","2026-12-24","22:30").state,"invalid");
 assert.equal(civilDuration("2026-12-24","23:30","","").state,"departure");
});
test("Google comparison is only a navigation link with encoded parameters",()=>{
 const u=new URL(googleMapsUrl("Av. A & B","Stgo #100"));
 assert.equal(u.hostname,"www.google.com");assert.equal(u.searchParams.get("origin"),"Av. A & B");assert.equal(u.searchParams.get("destination"),"Stgo #100");
});
test("Lampa geographic direction hint excludes opposite carriageway candidate",()=>{
 const points=[{id:"north",lon:-70.7,lat:-33.3,directionHint:"northbound"},{id:"south",lon:-70.7,lat:-33.3,directionHint:"southbound"}];
 assert.deepEqual(matchCandidates([[-70.7,-33.32],[-70.7,-33.28]],points).map(c=>c.point.id),["north"]);
 assert.deepEqual(matchCandidates([[-70.7,-33.28],[-70.7,-33.32]],points).map(c=>c.point.id),["south"]);
});
test("national catalogue has distinct locations and preserves Lampa links",async()=>{
 const {readFile}=await import('node:fs/promises');
 const c=JSON.parse(await readFile(new URL('../data/portal-geo-catalog.json',import.meta.url),'utf8'));
 assert.ok(c.points.length>=335);
 assert.equal(new Set(c.points.map(p=>p.id)).size,c.points.length);
 const l=c.points.filter(p=>p.concession==="nueva-aconcagua"&&/^INT_33[5-9]|^INT_34[0-4]/.test(p.code));
 assert.equal(l.length,10);
 assert.equal(l.filter(p=>p.directionHint==="northbound").length,5);
 assert.equal(l.filter(p=>p.directionHint==="southbound").length,5);
 assert.ok(l.every(p=>p.kind==="electronic"&&!p.approvedForCalculation&&p.tariffRecordId));
 assert.equal(c.summary.approved,0);
 assert.equal(c.summary.linkedRecords+c.summary.unlinkedLocations,c.points.length);
});

import {readFileSync} from "node:fs";
import {directionHint,quoteCandidate,ambiguousCandidates} from "../js/cost-core.mjs";
const geo=JSON.parse(readFileSync(new URL("../data/portal-geo-catalog.json",import.meta.url))),prices=JSON.parse(readFileSync(new URL("../data/tariff-estimates.json",import.meta.url)));
function actual(name){const r=parseRoute(JSON.parse(readFileSync(new URL("./fixtures/"+name+".json",import.meta.url))));const found=matchCandidates(r.coords,geo.points.map(p=>({...p,directionHint:directionHint(p)})),undefined,r.steps);let amb=ambiguousCandidates(found);return found.map(c=>({code:c.point.code,q:quoteCandidate(prices,c,{date:"2026-12-25",time:"11:28",day:"friday"},"1",amb.has(c.point.id))}));}
test("actual providencia-Lampa route: all eight crossings have rates, correct directions",()=>{const c=actual("providencia-lampa");assert.deepEqual(c.map(x=>x.code),["PC 102","P15","P13","P11","INT_335","INT_337","INT_339","INT_341"]);assert.ok(c.every(x=>x.q.state==="priced"&&x.q.crossing==="probable"));assert.equal(c.find(x=>x.code==="P15").q.amountHundredths,14068);assert.equal(c.find(x=>x.code==="P11").q.amountHundredths,30147);});
test("actual El Salto-Recoleta route: opposite gantry not billed",()=>{assert.deepEqual(actual("el-salto-recoleta").map(x=>x.code),["P15","P13"]);});
test("actual Costanera mainline: P8 alternative and unnecessary lateral ramps excluded, holiday rates priced",()=>{const c=actual("vitacura-pudahuel");assert.equal(c.filter(x=>x.code.startsWith("P8.")).length,1);assert.ok(c.every(x=>!["EP","EV","SB"].includes(x.code)&&x.q.state==="priced"&&x.q.crossing==="probable"));});
test("actual Vespucio Sur route: five correctly oriented gates priced",()=>{const c=actual("la-florida-maipu");assert.equal(c.length,5);assert.ok(c.every(x=>x.q.state==="priced"&&x.q.crossing==="probable"));});

test("actual AVO route resolves entry/exit and La Piramide area 2 separately",()=>{const r=parseRoute(JSON.parse(readFileSync(new URL("./fixtures/avo-route.json",import.meta.url))));const a=matchAvoCandidates(r,prices.matrixRecords["avo-i"]);assert.equal(a.unresolved,false);assert.deepEqual(a.candidates.map(x=>x.point.code),["P101 → P109","P110"]);assert.deepEqual(a.candidates.map(c=>quoteCandidate(prices,c,{date:"2026-12-25",time:"11:28",day:"friday"},"1").amountHundredths),[126900,26700]);});
test("actual reverse AVO route uses Viaducto on-ramp, not the nearby mainline entry",()=>{const r=parseRoute(JSON.parse(readFileSync(new URL("./fixtures/avo-reverse.json",import.meta.url))));const a=matchAvoCandidates(r,prices.matrixRecords["avo-i"]);assert.equal(a.unresolved,false);assert.deepEqual(a.candidates.map(x=>x.point.code),["P202 → P211"]);assert.equal(quoteCandidate(prices,a.candidates[0],{date:"2026-12-25",time:"11:28",day:"friday"},"1").amountHundredths,216700);assert.equal(matchAvoCandidates(r,null).unresolved,true);assert.equal(actual("avo-reverse").length,0);});

test("round trip return time is independent, supports overnight and actual outbound arrival",()=>{
 assert.deepEqual(returnDeparture("2026-12-25","23:50","","",1201,"",""),{state:"valid",date:"2026-12-26",time:"00:11",automatic:true});
 assert.deepEqual(returnDeparture("2026-12-25","11:28","2026-12-25","14:00",600,"",""),{state:"valid",date:"2026-12-25",time:"14:00",automatic:true});
 assert.deepEqual(returnDeparture("2026-12-25","11:28","","",600,"2026-12-26","17:00"),{state:"valid",date:"2026-12-26",time:"17:00",automatic:false});
 assert.equal(returnDeparture("2026-12-25","11:28","","",3600,"2026-12-25","12:00").state,"invalid");
 assert.equal(returnDeparture("2026-12-25","11:28","","",3600,"2026-12-25","").state,"incomplete");
 assert.equal(returnDeparture("2026-12-25","11:28","","",undefined,"","").state,"unavailable");
});
test("Google Maps round trip uses destination as waypoint",()=>{
 const u=new URL(googleMapsUrl("Inicio, Chile","Destino, Chile",true));
 assert.equal(u.searchParams.get("origin"),"Inicio, Chile");
 assert.equal(u.searchParams.get("destination"),"Inicio, Chile");
 assert.equal(u.searchParams.get("waypoints"),"Destino, Chile");
});

