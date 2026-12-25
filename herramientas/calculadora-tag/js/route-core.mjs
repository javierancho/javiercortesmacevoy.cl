// Geometry only: candidate proximity, never a confirmed toll crossing.
export const MAX_CANDIDATE_DISTANCE = 45;
const R = 6371008.8, rad = Math.PI / 180;
const coordOK = p => Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90;
const xy = (p, ref) => [(p[0]-ref[0])*rad*R*Math.cos(ref[1]*rad),(p[1]-ref[1])*rad*R];
const distance = (a,b) => Math.hypot(...xy(b,a));
const compass={northbound:0,eastbound:90,southbound:180,westbound:270};
function bearingVector(hint){
 const angle=typeof hint==="number"?hint:compass[hint];
 return Number.isFinite(angle)?[Math.sin(rad*angle),Math.cos(rad*angle)]:null;
}
export function parsePlaces(data) {
  const seen = new Set, out = [];
  for (const f of data?.features ?? []) {
    const p = f.properties ?? {}, c = f.geometry?.coordinates;
    if (!coordOK(c) || String(p.countrycode ?? '').toUpperCase() !== 'CL') continue;
    const street = [p.street,p.housenumber].filter(Boolean).join(' ');
    const label = [...new Set([p.name,street,p.district,p.city,p.county,p.state,p.postcode,p.country].filter(Boolean))].join(', ');
    const key = c.slice(0,2).map(n=>n.toFixed(5)).join(',');
    if (!label || seen.has(key)) continue;
    seen.add(key); out.push({label, coordinates:c.slice(0,2)});
  }
  return out;
}
export function parseRoute(data) {
  const r = data?.routes?.[0];
  if (data?.code !== 'Ok' || !r || r.geometry?.type !== 'LineString' ||
    !Array.isArray(r.geometry.coordinates) || r.geometry.coordinates.length < 2 ||
    r.geometry.coordinates.some(c=>!coordOK(c)) || !Number.isFinite(r.distance) ||
    !Number.isFinite(r.duration) || r.distance < 0 || r.duration < 0) throw Error('NO_ROUTE');
  const steps=(r.legs??[]).flatMap(l=>l.steps??[]).filter(s=>s.geometry?.type==="LineString"&&s.geometry.coordinates?.length>=2&&s.geometry.coordinates.every(coordOK)).map(s=>({coords:s.geometry.coordinates,name:s.name??"",type:s.maneuver?.type??""}));
  return {coords:r.geometry.coordinates.map(c=>c.slice(0,2)),distance:r.distance,duration:r.duration,steps};
}
export function matchCandidates(coords, points, radius=MAX_CANDIDATE_DISTANCE, steps=[]) {
  if (!Array.isArray(coords) || coords.length<2 || coords.some(c=>!coordOK(c))) return [];
  let along=0; const segments=[];
  const paths=steps.length?steps:[{coords,name:""}];
  for(const step of paths){
    const start=along, ss=[];
    for(let i=1;i<step.coords.length;i++){
      const a=step.coords[i-1], b=step.coords[i], v=xy(b,a), len=Math.hypot(...v);
      if(len>0){ss.push({a,b,v,len,along,roadName:step.name,stepType:step.type,stepStart:start});along+=len;}
    }
    for(const seg of ss)segments.push({...seg,stepEnd:along});
  }
  const found=[];
  for(const p of points){
    if(!Number.isFinite(p.lat)||!Number.isFinite(p.lon))continue;
    let best=null;const hint=bearingVector(p.directionHint),pointRadius=p.national?Math.max(radius,/troncal/i.test(p.tollType??"")?130:65):radius;
    const latPad=pointRadius/110000,lonPad=latPad/Math.cos(p.lat*rad);
    for(const s of segments){
      if(p.lat<Math.min(s.a[1],s.b[1])-latPad||p.lat>Math.max(s.a[1],s.b[1])+latPad||p.lon<Math.min(s.a[0],s.b[0])-lonPad||p.lon>Math.max(s.a[0],s.b[0])+lonPad)continue;
      const alignment=hint?(s.v[0]*hint[0]+s.v[1]*hint[1])/s.len:null;
      if(alignment!==null&&alignment<0.30)continue;
      const u=xy([p.lon,p.lat],s.a), f=Math.max(0,Math.min(1,(u[0]*s.v[0]+u[1]*s.v[1])/(s.len*s.len)));
      const d=Math.hypot(u[0]-f*s.v[0],u[1]-f*s.v[1]),at=s.along+f*s.len;
      if(d<=pointRadius && (!best || d<best.offsetMeters)) best={point:p,offsetMeters:d,alongMeters:at,geometryMeters:along,alignment,travelBearing:(Math.atan2(s.v[0],s.v[1])/rad+360)%360,roadName:s.roadName,stepType:s.stepType,stepStart:s.stepStart,stepEnd:s.stepEnd};
    }
    // The three Costanera lateral gantries charge entry/exit, not the mainline.
    if(best&&p.concession==="costanera-norte"&&["EP","EV","SB"].includes(p.code)&&/autopista costanera norte/i.test(best.roadName)&&Math.min(best.alongMeters-best.stepStart,best.stepEnd-best.alongMeters)>150)continue;
    if(best&&isAvoRoad(best.roadName)&&p.concession&&p.concession!=="avo-i")continue;
    if(best)found.push(best);
  }
  // P8 gantries are alternative locations for the same priced sector. Choose
  // the nearest actual trajectory for each passage, never sum adjacent aliases.
  const filtered=[];
  for(const c of found.sort((a,b)=>a.alongMeters-b.alongMeters)){
    if(c.point.chargeGroup){
      const idx=filtered.findIndex(x=>x.point.chargeGroup===c.point.chargeGroup&&Math.abs(x.alongMeters-c.alongMeters)<600);
      if(idx>=0){if(c.offsetMeters<filtered[idx].offsetMeters)filtered[idx]=c;continue;}
    }
    if(c.point.concession==="costanera-norte"&&/^P8\./.test(c.point.code)){
      const idx=filtered.findIndex(x=>x.point.concession==="costanera-norte"&&/^P8\./.test(x.point.code)&&x.point.direction===c.point.direction&&Math.abs(x.alongMeters-c.alongMeters)<500);
      if(idx>=0){if(c.offsetMeters<filtered[idx].offsetMeters)filtered[idx]=c;continue;}
    }
    filtered.push(c);
  }
  return filtered.sort((a,b)=>a.alongMeters-b.alongMeters || a.point.id.localeCompare(b.point.id));
}
export const isAvoRoad=name=>/autopista (am[eé]rico )?vespucio oriente|\bAVO(?: I| 1)?\b/i.test(name??"");
// AVO area 1 charges a published entry/exit pair, not every nearby marker.
// Use the named motorway step and the adjacent on/off-ramp. Only a unique
// physically plausible pair is priced; the area 2 fixed toll is independent.
export function matchAvoCandidates(route,matrix){
 const steps=route?.steps??[],runs=[];let along=0,active=null;
 for(const step of steps){
  const start=along;for(let i=1;i<step.coords.length;i++)along+=distance(step.coords[i-1],step.coords[i]);
  if(isAvoRoad(step.name)){if(!active){active={start,end:along};runs.push(active);}else active.end=along;}else active=null;
 }
 if(!runs.length)return {candidates:[],unresolved:false};
 if(!matrix?.locations||!matrix?.records)return {candidates:[],unresolved:true};
 const locations=Object.values(matrix.locations).map(p=>({...p,id:p.code}));
 const hits=matchCandidates(route.coords,locations,45,steps);
 const matches=[];let unresolved=false;
 const make=(hit,key,record,name,code,offset=hit.offsetMeters)=>({...hit,offsetMeters:offset,crossingEvidence:"avo_operator_access",point:{...hit.point,id:key+"@"+Math.round(hit.alongMeters),code,name,direction:record.metadata.direction??"—",concession:"avo-i",source:"operator",matrixRecordId:key}});
 for(const run of runs){
  const entries=hits.filter(h=>h.alongMeters>=run.start-600&&h.alongMeters<=run.start+180);
  const exits=hits.filter(h=>h.alongMeters>=run.end-180&&h.alongMeters<=run.end+600);
  let pairs=[];
  for(const [key,record] of Object.entries(matrix.records)){
   const m=record.metadata;
   if(m.model!=="entry_exit")continue;
   const a=entries.find(h=>h.point.code===m.entryCode),b=exits.find(h=>h.point.code===m.exitCode);
   if(a&&b&&b.alongMeters>a.alongMeters+100)pairs.push({key,record,a,b});
  }
  if(pairs.some(x=>x.a.stepType==="on ramp"))pairs=pairs.filter(x=>x.a.stepType==="on ramp");
  if(pairs.some(x=>x.b.stepType==="off ramp"))pairs=pairs.filter(x=>x.b.stepType==="off ramp");
  if(pairs.length===1){
   const {key,record,a,b}=pairs[0],m=record.metadata;
   matches.push(make(a,key,record,m.entryName+" → "+m.exitName,m.entryCode+" → "+m.exitCode,Math.max(a.offsetMeters,b.offsetMeters)));
  }else unresolved=true;
  const p110=hits.find(h=>h.point.code==="P110"&&h.alongMeters>=run.start&&h.alongMeters<=run.end&&isAvoRoad(h.roadName)&&h.offsetMeters<=25);
  const key="avo-i|2|area_fixed|P110",fixed=matrix.records[key];
  if(p110&&fixed)matches.push(make(p110,key,fixed,"La Pirámide","P110"));
 }
 return {candidates:matches,unresolved};
}
export function civilDuration(departDate,departTime,arriveDate,arriveTime) {
  if(!departDate && !departTime && !arriveDate && !arriveTime)return {state:'empty'};
  if(!!departDate!==!!departTime || !!arriveDate!==!!arriveTime || (!departDate&&arriveDate))return {state:'incomplete'};
  if(!arriveDate)return {state:'departure'};
  const a=Date.parse(departDate+'T'+departTime+'Z'), b=Date.parse(arriveDate+'T'+arriveTime+'Z');
  return Number.isFinite(a)&&Number.isFinite(b)&&b>a ? {state:'valid',minutes:(b-a)/60000} : {state:'invalid'};
}
// Civil Chilean date/time fields, consistent with civilDuration/passTime.
// Round up to the next minute so the derived return is not before arrival.
export function returnDeparture(departDate,departTime,arrivalDate,arrivalTime,outboundSeconds,returnDate,returnTime){
 const dt=civilDuration(departDate,departTime,arrivalDate,arrivalTime);
 if(!!returnDate!==!!returnTime)return {state:"incomplete"};
 if(!["valid","departure"].includes(dt.state))return {state:dt.state==="invalid"?"invalid":"unavailable"};
 const departure=Date.parse(departDate+"T"+departTime+"Z");
 if(!Number.isFinite(departure))return {state:"invalid"};
 const arrival=dt.state==="valid"?Date.parse(arrivalDate+"T"+arrivalTime+"Z"):Number.isFinite(outboundSeconds)&&outboundSeconds>=0?Math.ceil((departure+outboundSeconds*1000)/60000)*60000:null;
 if(returnDate&&returnTime){
  const back=Date.parse(returnDate+"T"+returnTime+"Z");
  if(!Number.isFinite(back)||back<departure||(arrival!==null&&back<arrival))return {state:"invalid"};
  return {state:"valid",date:returnDate,time:returnTime,automatic:false};
 }
 if(arrival===null)return {state:"unavailable"};
 const iso=new Date(arrival).toISOString();
 return {state:"valid",date:iso.slice(0,10),time:iso.slice(11,16),automatic:true};
}
export function googleMapsUrl(from,to,roundTrip=false) {
  const params=new URLSearchParams({api:'1',origin:from,destination:to,travelmode:'driving'});
  if(roundTrip){params.set("destination",from);params.set("waypoints",to);}
  return 'https://www.google.com/maps/dir/?'+params;
}

