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
export function directionHint(point){
 const id=point.tariffRecordId??"";
 if(point.directionHint)return point.directionHint;
 if(point.concession==="autopista-central"){const dir=id.split("|")[2];return dir==="NS"?"southbound":dir==="SN"?"northbound":undefined;}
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
export function quotePass(data,point,pass,category){
 if(!data)return {state:"noData"};
 const entry=data.points[point.id];
 if(!entry)return {state:"unlinked"};
 if(!pass)return {state:"noDate"};
 const period=entry.periods.find(p=>p.from<=pass.date&&pass.date<=p.to);
 if(!period){
  const prior=entry.periods.filter(p=>p.to<pass.date).sort((a,b)=>b.to.localeCompare(a.to))[0];
  return {state:"expired",reference:prior?range(prior,category,data.lastCheckedAtUtc):null,referenceDate:prior?.to,source:prior?.source};
 }
 const result={source:period.source};
 const year=pass.date.slice(0,4),holidays=data.holidays[year];
 const isHoliday=holidays?.includes(pass.date),day=isHoliday?"holiday":pass.day;
 const tags=[day,...(!isHoliday&&!["saturday","sunday"].includes(day)?["weekday"]:[])];
 const applicable=period.schedule.filter(w=>w.days.some(d=>tags.includes(d))&&minutes(w.start)<=minutes(pass.time)&&minutes(pass.time)<minutes(w.end));
 if(period.schedule.length&&!holidays)return {...result,state:"uncertain",reference:range(period,category,data.lastCheckedAtUtc)};
 if(period.mode==="weekday_only"&&!tags.includes("weekday")||new Set(applicable.map(w=>w.band)).size>1)return {...result,state:"uncertain",reference:range(period,category,data.lastCheckedAtUtc)};
 const band=applicable[0]?.band??period.defaultBand;
 const charge=value(period.charges["TAG/"+category+"/"+band],data.lastCheckedAtUtc);
 if(!charge)return {...result,state:"missingBand",band};
 return {...result,...charge,state:"priced",band};
}
// Same nearby opposite-direction (or same record) candidates cannot both be billed.
export function ambiguousCandidates(candidates){
 const ids=new Set();
 for(let i=0;i<candidates.length;i++)for(let j=i+1;j<candidates.length;j++){
  const a=candidates[i],b=candidates[j];if(b.alongMeters-a.alongMeters>95)break;
  if(a.point.concession!==b.point.concession)continue;
  const p=a.point,q=b.point,dist=Math.hypot((p.lat-q.lat)*111195,(p.lon-q.lon)*111195*Math.cos(p.lat*Math.PI/180));
  if(dist>95)continue;
  const da=p.tariffRecordId?.split("|").find(x=>["NS","SN","OP","PO","ES-K","K-ES"].includes(x)),db=q.tariffRecordId?.split("|").find(x=>["NS","SN","OP","PO","ES-K","K-ES"].includes(x));
  // Record direction is the penultimate component for regular gantries; prefer it to axis.
  const dira=p.tariffRecordId?.split("|").at(-2)??da,dirb=q.tariffRecordId?.split("|").at(-2)??db;
  if(p.tariffRecordId&&p.tariffRecordId===q.tariffRecordId||dira&&dirb&&dira!==dirb&&!p.directionHint&&!q.directionHint||p.direction&&q.direction&&p.direction!==q.direction&&!p.directionHint&&!q.directionHint){ids.add(p.id);ids.add(q.id);}
 }
 return ids;
}

// A weak geographic match can indicate a neighbouring road. Keep its tariff
// visible as a reference, but do not add it to the trip subtotal.
export const MAX_PRICED_OFFSET = 25;
export function quoteCandidate(data,candidate,pass,category,isAmbiguous=false){
 if(isAmbiguous)return {state:"ambiguous"};
 const q=quotePass(data,candidate.point,pass,category);
 if(q.state==="priced"&&(!Number.isFinite(candidate.offsetMeters)||candidate.offsetMeters>MAX_PRICED_OFFSET)){
  return {...q,state:"uncertainLocation",reference:{min:q.amountHundredths,max:q.amountHundredths}};
 }
 return q;
}
