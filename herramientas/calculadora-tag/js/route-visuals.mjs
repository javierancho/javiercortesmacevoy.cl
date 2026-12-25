// Screen-space geometry only. Never used for distance, toll detection or routing.
const length=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
export function offsetRoutePixels(points,offset=0){
 if(points.length<2||!offset)return points.map(p=>p.slice());
 const clean=[points[0]];for(const p of points.slice(1))if(length(clean.at(-1),p)>.35)clean.push(p);
 if(clean.length<2)return points.map(p=>p.slice());
 const right=(a,b)=>{const n=length(a,b);return [-(b[1]-a[1])/n,(b[0]-a[0])/n];};
 return clean.map((p,i)=>{
  const before=i>0?right(clean[i-1],p):null,after=i<clean.length-1?right(p,clean[i+1]):null;
  let n=after??before,scale=offset;
  if(before&&after){const v=[before[0]+after[0],before[1]+after[1]],l=Math.hypot(...v);if(l>.3){n=v.map(x=>x/l);scale=offset/Math.max(.60,n[0]*after[0]+n[1]*after[1]);}}
  return [p[0]+n[0]*scale,p[1]+n[1]*scale];
 });
}
export function routeArrows(points,spacing=105,max=28){
 const segments=[];let total=0;
 for(let i=1;i<points.length;i++){const n=length(points[i-1],points[i]);if(n>.1){segments.push({a:points[i-1],b:points[i],start:total,end:total+n,n});total+=n;}}
 if(total<42||!segments.length)return [];
 const step=Math.max(spacing,total/(max+1)),arrows=[];
 let at=total<step?total/2:step/2,index=0;
 for(;at<total-12&&arrows.length<max;at+=step){while(index<segments.length-1&&segments[index].end<at)index++;
  const s=segments[index],f=(at-s.start)/s.n,dx=s.b[0]-s.a[0],dy=s.b[1]-s.a[1];
  arrows.push({point:[s.a[0]+dx*f,s.a[1]+dy*f],angle:Math.atan2(dy,dx)*180/Math.PI});
 }return arrows;
}
