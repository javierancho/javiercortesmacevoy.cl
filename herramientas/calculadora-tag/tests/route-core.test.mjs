import assert from "node:assert/strict";
import {test} from "node:test";
import {parsePlaces,parseRoute,matchCandidates,civilDuration,googleMapsUrl} from "../js/route-core.mjs";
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
test("extended catalogue preserves 102 original locations and adds 30 more",async()=>{
 const {readFile}=await import('node:fs/promises');
 const c=JSON.parse(await readFile(new URL('../data/portal-geo-catalog.json',import.meta.url),'utf8'));
 assert.equal(c.points.length,132);
 assert.equal(new Set(c.points.map(p=>p.id)).size,132);
 const l=c.points.filter(p=>p.concession==="nueva-aconcagua");
 assert.equal(l.length,10);
 assert.equal(l.filter(p=>p.directionHint==="northbound").length,5);
 assert.equal(l.filter(p=>p.directionHint==="southbound").length,5);
 assert.ok(l.every(p=>p.kind==="electronic"&&!p.approvedForCalculation&&!p.tariffRecordId));
 assert.equal(c.summary.approved,0);
 assert.equal(c.summary.linkedRecords,95);
});
