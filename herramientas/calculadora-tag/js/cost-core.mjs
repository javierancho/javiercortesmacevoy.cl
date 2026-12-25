// Estimates in integer hundredths of CLP; never substitute zero for missing data.
const dayNames=["sunday","monday","tuesday","wednesday","thursday","friday","saturday"];
const minutes=v=>Number(v.slice(0,2))*60+Number(v.slice(3,5));
export function fuelCost(distanceMeters,pricePerLitre,kmPerLitre){
 if(!Number.isFinite(distanceMeters)||distanceMeters<0||!Number.isFinite(pricePerLitre)||pricePerLitre<=0||!Number.isFinite(kmPerLitre)||kmPerLitre<=0)return null;
 const litres=distanceMeters/1000/kmPerLitre,cost=litres*pricePerLitre;
 return Number.isFinite(cost)?{litres,cost}:null;
}
export function passTime(date,time,durationSeconds,alongMeters,geometryMeters){
 if(!date||!time||!Number.isFinite(durationSeconds)||durationSeconds<0||!Number.isFinite(alongMeters)||!Number.isFinite(geometryMeters)||geometryMeters<=0)return null;
 const start=Date.parse(date+"T"+time+"Z");
 if(!Number.isFinite(start))return null;
 const d=new Date(start+1000*durationSeconds*Math.max(0,Math.min(1,alongMeters/geometryMeters)));
 if(!Number.isFinite(d.getTime()))return null;
 const iso=d.toISOString();
 return {date:iso.slice(0,10),time:iso.slice(11,16),day:dayNames[d.getUTCDay()]};
}
// OP/PO are concession directions, NOT compass directions around a ring road.
// These local corridor headings follow the named tariff sections and the
// order of the operator / OSM toll locations. Opposite lanes get inverse vectors.
const vnHeadings={P1:345,P17:165,P16:335,P2:155,P3:345,P4:165,P5:25,P6:205,P7:55,P8:250,P9:70,P10:80,P12:115,P13:295,P14:145,P15:325};
const vsHeadings={"1.1":300,"1.3":120,"2.1":290,"2.2":110,"3.1":270,"3.2":90,"3.3":290,"3.4":110,"4.1":235,"4.2":35,"4.3":65,"5.1":190,"5.2":10,"5.3":195,"5.4":15};
export function directionHint(point){
 const id=point.tariffRecordId??"";
 if(point.directionHint!==undefined)return point.directionHint;
 if(point.concession==="autopista-central"){const dir=id.split("|")[2];return dir==="NS"?"southbound":dir==="SN"?"northbound":undefined;}
 if(point.concession==="vespucio-norte"&&Number.isFinite(vnHeadings[point.code]))return vnHeadings[point.code];
 if(point.concession==="vespucio-sur"&&Number.isFinite(vsHeadings[point.code]))return vsHeadings[point.code];
 if(point.concession==="tunel-san-cristobal")return point.direction==="ES-K"?165:point.direction==="K-ES"?345:undefined;
 if(point.concession==="acceso-nororiente"){
  if(["INT_327","INT_329"].includes(point.code))return 300;
  if(["INT_328","INT_330"].includes(point.code))return 120;
  if(point.code==="INT_331")return 135;
  if(point.code==="INT_332")return 315;
 }
 if(point.concession==="ruta-78")return point.direction==="ascendente"?240:point.direction==="descendente"?60:undefined;
 if(point.concession==="ruta-maipo")return point.code==="INT_345"?"southbound":point.code==="INT_346"?"northbound":undefined;
 if(point.concession==="costanera-norte"){const dir=id.split("|")[2];return dir==="OP"?"westbound":dir==="PO"?"eastbound":undefined;}
}
function value(c,defaultDate){
 if(Number.isInteger(c)&&c>=0)return {amountHundredths:c,status:"extracted",lastConfirmedAtUtc:defaultDate};
 if(c&&Number.isInteger(c.amountHundredths)&&c.amountHundredths>=0)return c;
 return null;
}
function range(record,category,updated){
 const values=Object.entries(record.charges).filter(([k])=>k.startsWith("TAG/"+category+"/")).map(([,v])=>value(v,updated)?.amountHundredths).filter(Number.isInteger);
 return values.length?{min:Math.min(...values),max:Math.max(...values)}:null;
}
const oneDay=86400000;
const dayStamp=date=>Date.parse(date+"T00:00:00Z");
function longWeekends(holidays){
 const spans=[];
 for(const h of holidays){
  const d=dayStamp(h),w=new Date(d).getUTCDay();
  if(w===4||w===5)spans.push([d,d+(7-w)*oneDay]);
  if(w===1||w===2)spans.push([d-(w+1)*oneDay,d]);
 }
 spans.sort((a,b)=>a[0]-b[0]);
 const merged=[];
 for(const [a,b] of spans){
  const last=merged.at(-1);
  if(last&&a<=last[1]+oneDay)last[1]=Math.max(last[1],b);
  else merged.push([a,b]);
 }
 return merged;
}
function interurbanBand(period,pass,holidays){
 const m=minutes(pass.time),d=dayStamp(pass.date),day=pass.day,spans=longWeekends(holidays);
 if(period.mode==="route68"){
  if(day==="saturday"||day==="sunday"||day==="friday"&&m>=1020||spans.some(([a,b])=>d===a-oneDay&&m>=1020||d>=a&&d<=b))return "PUNTA";
  return "NORMAL";
 }
 const outbound=period.travelDirection==="san-antonio",highSeason=pass.date.slice(5)>="12-20"||pass.date.slice(5)<="03-10";
 const evening=m>=1080&&m<1320,morning=m>=600&&m<780;
 if(highSeason&&(outbound&&(day==="friday"&&evening||day==="saturday"&&morning)||!outbound&&day==="sunday"&&evening))return "PUNTA";
 if(spans.some(([a,b])=>outbound&&(d===a-oneDay&&evening||d===a&&morning)||!outbound&&d===b&&evening))return "PUNTA";
 return "NORMAL";
}
function nationalBand(period,pass,holidays,bearing){
 const m=minutes(pass.time),d=dayStamp(pass.date),day=pass.day;
 const spans=longWeekends(holidays);
 if(period.mode==="nogales"){
  const h=new Set(holidays);
  const next=new Date(d+oneDay).toISOString().slice(0,10);
  const extension=day==="thursday"&&h.has(next)&&m>=1020||day==="friday"&&h.has(pass.date)&&m>600&&m<1080||day==="sunday"&&h.has(next)&&m>600&&m<1080||day==="monday"&&h.has(pass.date)&&m>=780;
  return extension||day==="friday"&&m>=1020||day==="saturday"&&m>600&&m<1080||day==="sunday"&&m>=780?"PUNTA":"NORMAL";
 }
 if(period.mode==="coastal_seasonal"){
  if(!Number.isFinite(bearing)||Math.abs(Math.sin(bearing*Math.PI/180))<.45)return null;
  const west=Math.sin(bearing*Math.PI/180)<0,summer=pass.date.slice(5)>="12-20"||pass.date.slice(5)<="03-05";
  const long=spans.find(([a,b])=>d>=a-oneDay&&d<=b);
  if(long){const [a,b]=long;return west&&(d===a-oneDay&&m>=1080&&m<1320||d===a&&m>=660&&m<840)||!west&&d===b&&m>=1020&&m<1260?"PUNTA":"NORMAL";}
  if(summer&&(west&&(day==="friday"&&m>=1080&&m<1320||day==="saturday"&&m>=660&&m<840)||!west&&day==="sunday"&&m>=1020&&m<1260))return "PUNTA";
  if(!summer&&!west&&day==="sunday"&&m>=1020&&m<1140)return "PUNTA";
  return "NORMAL";
 }
 return null;
}
// Manual scenarios use published bands only. "peak" means the ordinary peak
// rate, "high" saturation if available, otherwise the highest published rate.
export function scenarioBand(period,category,scenario){
 const bands=Object.entries(period.charges).filter(([key,v])=>key.startsWith("TAG/"+category+"/")&&value(v,period.lastConfirmedAtUtc)).map(([key,v])=>({band:key.split("/").at(-1),amount:value(v,period.lastConfirmedAtUtc).amountHundredths})).sort((a,b)=>a.amount-b.amount);
 if(!bands.length)return null;
 if(scenario==="low")return bands.find(x=>["TBFP","NORMAL","FLAT"].includes(x.band))?.band??bands[0].band;
 if(scenario==="peak")return bands.find(x=>["TBP","PUNTA"].includes(x.band))?.band??bands.at(-1).band;
 if(scenario==="high")return bands.find(x=>x.band==="TS")?.band??bands.at(-1).band;
 return null;
}
export function quotePass(data,point,pass,category,scenario="auto",bearing){
 if(!data)return {state:"noData"};
 const entry=data.points[point.id]??data.matrixRecords?.["avo-i"]?.records?.[point.matrixRecordId];
 if(!entry)return {state:"unlinked"};
 if(!pass)return {state:"noDate"};
 let period=entry.periods.find(p=>p.from<=pass.date&&pass.date<=p.to);
 let historical=false;
 if(!period){
  const prior=entry.periods.filter(p=>p.to<pass.date).sort((a,b)=>b.to.localeCompare(a.to))[0];
  if(prior&&pass.date.slice(0,4)==="2027"){period=prior;historical=true;}
  else return {state:"expired",reference:prior?range(prior,category,prior.lastConfirmedAtUtc):null,referenceDate:prior?.to,source:prior?.source};
 }
 if(period.categorySchema!=="national-7"){category=category==="5"?"2":category==="6"?"3":category;}
 historical=historical||!!period.retainedHistorical;
 const result={source:period.source,historical,referenceDate:period.retainedHistorical?period.referenceDate:historical?period.to:undefined,lastConfirmedAtUtc:period.lastConfirmedAtUtc,note:period.note};
 const updated=period.lastConfirmedAtUtc??data.lastCheckedAtUtc;
 if(period.suspensionStartTime&&pass.date==="2026-01-18"&&minutes(pass.time)>=minutes(period.suspensionStartTime))return {...result,source:"https://www.bcn.cl/leychile/Navegar?idNorma=1225733",historical:false,referenceDate:undefined,state:"priced",band:"FLAT",amountHundredths:0,status:"extracted"};
 if(period.mode==="uncertain_matrix"||period.mode==="uncertain_schedule"&&scenario==="auto")return {...result,state:"uncertain",reference:range(period,category,updated)};
 if(scenario!=="auto"){
  const band=scenarioBand(period,category,scenario),charge=band?value(period.charges["TAG/"+category+"/"+band],updated):null;
  return charge?{...result,...charge,state:"priced",band,scenario}: {...result,state:"missingBand",reference:range(period,category,updated)};
 }
 const year=pass.date.slice(0,4),holidays=data.holidays[year];
 const isHoliday=period.holidayMode!=="weekday_literal"&&holidays?.includes(pass.date),day=isHoliday?"holiday":pass.day;
 const tags=[day,...(!isHoliday&&!["saturday","sunday"].includes(day)?["weekday"]:[])];
 const fiscal=period.mode==="fiscal_weekend",special=["route78","route68"].includes(period.mode),nationalSpecial=["nogales","coastal_seasonal"].includes(period.mode);
 const applicable=period.schedule.filter(w=>w.days.some(d=>tags.includes(d))&&minutes(w.start)<=minutes(pass.time)&&minutes(pass.time)<minutes(w.end));
 if((special||nationalSpecial||fiscal||period.schedule.length&&period.holidayMode!=="weekday_literal")&&!holidays)return {...result,state:"uncertain",reference:range(period,category,updated)};
 if(period.mode==="weekday_only"&&!tags.includes("weekday")||new Set(applicable.map(w=>w.band)).size>1)return {...result,state:"uncertain",reference:range(period,category,updated)};
 let fiscalBand;
 if(fiscal){
  const light=["1","4","7"].includes(category),d=dayStamp(pass.date),m=minutes(pass.time),hs=new Set(holidays),day=pass.day;
  const dateOf=offset=>new Date(d+offset*oneDay).toISOString().slice(0,10);
  const friHoliday=day==="friday"&&hs.has(pass.date);
  const prior=day==="thursday"&&light&&hs.has(dateOf(1))&&m>=1020;
  const holidayEnd=day==="monday"&&hs.has(pass.date)||day==="tuesday"&&hs.has(pass.date)&&hs.has(dateOf(-1));
  fiscalBand=day==="saturday"||day==="sunday"||friHoliday||prior||holidayEnd||light&&day==="friday"&&m>=1020?"PUNTA":"NORMAL";
 }
 const band=fiscal?fiscalBand:nationalSpecial?nationalBand(period,pass,[...(data.holidays[String(Number(year)-1)]??[]),...holidays,...(data.holidays[String(Number(year)+1)]??[])],bearing):special?interurbanBand(period,pass,[...(data.holidays[String(Number(year)-1)]??[]),...holidays,...(data.holidays[String(Number(year)+1)]??[])]):applicable[0]?.band??period.defaultBand;
 if(!band)return {...result,state:"uncertain",reference:range(period,category,updated)};
 const charge=value(period.charges["TAG/"+category+"/"+band],updated);
 if(!charge)return {...result,state:"missingBand",band,reference:range(period,category,updated)};
 return {...result,...charge,state:"priced",band};
}
// Same nearby opposite-direction (or same record) candidates cannot both be billed.
export function ambiguousCandidates(candidates){
 const ids=new Set();
 for(let i=0;i<candidates.length;i++)for(let j=i+1;j<candidates.length;j++){
  const a=candidates[i],b=candidates[j];if(b.alongMeters-a.alongMeters>95)break;
  if(a.point.concession!==b.point.concession)continue;
  const p=a.point,q=b.point;if((p.national||q.national)&&p.chargeGroup!==q.chargeGroup)continue;
  if((p.national||q.national)&&!p.chargeGroup&&p.name!==q.name)continue;
  const dist=Math.hypot((p.lat-q.lat)*111195,(p.lon-q.lon)*111195*Math.cos(p.lat*Math.PI/180));
  if(dist>95)continue;
  const da=p.tariffRecordId?.split("|").find(x=>["NS","SN","OP","PO","ES-K","K-ES"].includes(x)),db=q.tariffRecordId?.split("|").find(x=>["NS","SN","OP","PO","ES-K","K-ES"].includes(x));
  // Record direction is the penultimate component for regular gantries; prefer it to axis.
  const dira=p.tariffRecordId?.split("|").at(-2)??da,dirb=q.tariffRecordId?.split("|").at(-2)??db;
  if(p.tariffRecordId&&p.tariffRecordId===q.tariffRecordId||dira&&dirb&&dira!==dirb&&p.directionHint===undefined&&q.directionHint===undefined||p.direction&&q.direction&&p.direction!==q.direction&&p.directionHint===undefined&&q.directionHint===undefined){ids.add(p.id);ids.add(q.id);}
 }
 return ids;
}

// A tariff and a crossing are distinct evidence. Never discard or hide a
// published value merely because the route is not sufficiently close.
export const MAX_PRICED_OFFSET = 25;
export function quoteCandidate(data,candidate,pass,category,isAmbiguous=false,scenario="auto"){
 const q=quotePass(data,candidate.point,pass,category,scenario,candidate.travelBearing);
 const p=candidate.point, lateral=p.national&&/lateral/i.test(p.tollType??""), ramp=/ramp|exit/i.test(candidate.stepType??"");
 const mainline=/ruta\s*5(?:\s*(?:sur|norte))?|panamericana|autopista/i.test(candidate.roadName??"");
 const maxOffset=p.national&&!lateral&&/troncal/i.test(p.tollType??"")?45:MAX_PRICED_OFFSET;
 const crossing=p.referenceOnly||lateral&&!ramp&&(mainline||candidate.offsetMeters>12)?"uncertainLocation":isAmbiguous?"ambiguous":candidate.crossingEvidence==="avo_operator_access"?"probable":(!Number.isFinite(candidate.offsetMeters)||candidate.offsetMeters>maxOffset)?"uncertainLocation":"probable";
 return {...q,crossing};
}

