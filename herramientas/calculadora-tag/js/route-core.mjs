// Geometry only: candidate proximity, never a confirmed toll crossing.
export const MAX_CANDIDATE_DISTANCE = 45;
const R = 6371008.8, rad = Math.PI / 180;
const coordOK = p => Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90;
const xy = (p, ref) => [(p[0]-ref[0])*rad*R*Math.cos(ref[1]*rad),(p[1]-ref[1])*rad*R];
const distance = (a,b) => Math.hypot(...xy(b,a));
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
  return {coords:r.geometry.coordinates.map(c=>c.slice(0,2)),distance:r.distance,duration:r.duration};
}
export function matchCandidates(coords, points, radius=MAX_CANDIDATE_DISTANCE) {
  if (!Array.isArray(coords) || coords.length<2 || coords.some(c=>!coordOK(c))) return [];
  let along=0; const segments=[];
  for(let i=1;i<coords.length;i++){
    const a=coords[i-1], b=coords[i], v=xy(b,a), len=Math.hypot(...v);
    if(len>0){segments.push({a,v,len,along});along+=len;}
  }
  const found=[];
  for(const p of points){
    if(!Number.isFinite(p.lat)||!Number.isFinite(p.lon))continue;
    let best=null;
    for(const s of segments){
      // Direction hints apply only to mapped corridors.
      // Suppress a crossing candidate on an opposite or transverse segment.
      const north=s.v[1]/s.len,east=s.v[0]/s.len;
      if(p.directionHint==="northbound" && north<0.2)continue;
      if(p.directionHint==="southbound" && north>-0.2)continue;
      if(p.directionHint==="eastbound" && east<0.2)continue;
      if(p.directionHint==="westbound" && east>-0.2)continue;
      const u=xy([p.lon,p.lat],s.a), f=Math.max(0,Math.min(1,(u[0]*s.v[0]+u[1]*s.v[1])/(s.len*s.len)));
      const d=Math.hypot(u[0]-f*s.v[0],u[1]-f*s.v[1]);
      if(d<=radius && (!best || d<best.offsetMeters)) best={point:p,offsetMeters:d,alongMeters:s.along+f*s.len,geometryMeters:along};
    }
    if(best)found.push(best);
  }
  return found.sort((a,b)=>a.alongMeters-b.alongMeters || a.point.id.localeCompare(b.point.id));
}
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
