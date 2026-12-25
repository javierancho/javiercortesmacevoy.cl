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
    const label = [...new Set([p.name,street,p.district,p.city,p.county,p.state,p.country].filter(Boolean))].join(', ');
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
      if(len>0){ss.push({a,v,len,along,roadName:step.name,stepStart:start});along+=len;}
    }
    for(const seg of ss)segments.push({...seg,stepEnd:along});
  }
  const found=[];
  for(const p of points){
    if(!Number.isFinite(p.lat)||!Number.isFinite(p.lon))continue;
    let best=null;const hint=bearingVector(p.directionHint);
    for(const s of segments){
      const alignment=hint?(s.v[0]*hint[0]+s.v[1]*hint[1])/s.len:null;
      if(alignment!==null&&alignment<0.30)continue;
      const u=xy([p.lon,p.lat],s.a), f=Math.max(0,Math.min(1,(u[0]*s.v[0]+u[1]*s.v[1])/(s.len*s.len)));
      const d=Math.hypot(u[0]-f*s.v[0],u[1]-f*s.v[1]),at=s.along+f*s.len;
      if(d<=radius && (!best || d<best.offsetMeters)) best={point:p,offsetMeters:d,alongMeters:at,geometryMeters:along,alignment,roadName:s.roadName,stepStart:s.stepStart,stepEnd:s.stepEnd};
    }
    // The three Costanera lateral gantries charge entry/exit, not the mainline.
    if(best&&p.concession==="costanera-norte"&&["EP","EV","SB"].includes(p.code)&&/autopista costanera norte/i.test(best.roadName)&&Math.min(best.alongMeters-best.stepStart,best.stepEnd-best.alongMeters)>150)continue;
    if(best)found.push(best);
  }
  // P8 gantries are alternative locations for the same priced sector. Choose
  // the nearest actual trajectory for each passage, never sum adjacent aliases.
  const filtered=[];
  for(const c of found.sort((a,b)=>a.alongMeters-b.alongMeters)){
    if(c.point.concession==="costanera-norte"&&/^P8\./.test(c.point.code)){
      const idx=filtered.findIndex(x=>x.point.concession==="costanera-norte"&&/^P8\./.test(x.point.code)&&x.point.direction===c.point.direction&&Math.abs(x.alongMeters-c.alongMeters)<500);
      if(idx>=0){if(c.offsetMeters<filtered[idx].offsetMeters)filtered[idx]=c;continue;}
    }
    filtered.push(c);
  }
  return filtered.sort((a,b)=>a.alongMeters-b.alongMeters || a.point.id.localeCompare(b.point.id));
}
export const isAvoRoad=name=>/autopista (am[eé]rico )?vespucio oriente|\bAVO(?: I| 1)?\b/i.test(name??"");
export function civilDuration(departDate,departTime,arriveDate,arriveTime) {
  if(!departDate && !departTime && !arriveDate && !arriveTime)return {state:'empty'};
  if(!!departDate!==!!departTime || !!arriveDate!==!!arriveTime || (!departDate&&arriveDate))return {state:'incomplete'};
  if(!arriveDate)return {state:'departure'};
  const a=Date.parse(departDate+'T'+departTime+'Z'), b=Date.parse(arriveDate+'T'+arriveTime+'Z');
  return Number.isFinite(a)&&Number.isFinite(b)&&b>a ? {state:'valid',minutes:(b-a)/60000} : {state:'invalid'};
}
export function googleMapsUrl(from,to) {
  const params=new URLSearchParams({api:'1',origin:from,destination:to,travelmode:'driving'});
  return 'https://www.google.com/maps/dir/?'+params;
}
