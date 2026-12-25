// Stable visual identifiers: these numbers are not official toll codes.
// Preserve this ordered registry when adding locations. Never reorder or recycle existing IDs.
const registry=["mop-dgc-5","mop-dgc-6","mop-dgc-3","mop-dgc-4","mop-dgc-1","mop-dgc-2","mop-dgc-10","mop-dgc-271","mop-dgc-272","mop-dgc-273","mop-dgc-274","mop-dgc-275","mop-dgc-276","mop-dgc-277","mop-dgc-278","mop-dgc-279","mop-dgc-280","mop-dgc-281","mop-dgc-282","mop-dgc-283","mop-dgc-284","mop-dgc-285","mop-dgc-286","mop-dgc-287","mop-dgc-288","mop-dgc-289","mop-dgc-290","mop-dgc-291","mop-dgc-292","mop-dgc-300","mop-dgc-301","mop-dgc-302","mop-dgc-293","mop-dgc-294","mop-dgc-295","mop-dgc-296","mop-dgc-297","mop-dgc-298","mop-dgc-299","operator-costanera-norte-EP-OP","operator-costanera-norte-EV-OP","operator-costanera-norte-P0-OP","operator-costanera-norte-P0-PO","operator-costanera-norte-P1-OP","operator-costanera-norte-P1-PO","operator-costanera-norte-P2.1-OP","operator-costanera-norte-P2.1-PO","operator-costanera-norte-P2.2-OP","operator-costanera-norte-P2.2-PO","operator-costanera-norte-P3-OP","operator-costanera-norte-P3-PO","operator-costanera-norte-P4-PO","operator-costanera-norte-P5-OP","operator-costanera-norte-P5-PO","operator-costanera-norte-P6.1-OP","operator-costanera-norte-P6.1-PO","operator-costanera-norte-P6.2-OP","operator-costanera-norte-P6.2-PO","operator-costanera-norte-P7-OP","operator-costanera-norte-P7-PO","operator-costanera-norte-P8.0-OP","operator-costanera-norte-P8.0-PO","operator-costanera-norte-P8.1-OP","operator-costanera-norte-P8.1-PO","operator-costanera-norte-P8.2-PO","operator-costanera-norte-P8.3-PO","operator-costanera-norte-P9-OP","operator-costanera-norte-P9-PO","operator-costanera-norte-SB-OP","mop-dgc-47","mop-dgc-49","mop-dgc-50","mop-dgc-48","mop-dgc-51","mop-dgc-185","mop-dgc-187","mop-dgc-188","mop-dgc-189","mop-dgc-190","mop-dgc-191","mop-dgc-192","mop-dgc-193","mop-dgc-194","mop-dgc-186","mop-dgc-82","mop-dgc-13","mop-dgc-14","mop-dgc-25","mop-dgc-26","mop-dgc-19","mop-dgc-20","mop-dgc-17","mop-dgc-18","mop-dgc-27","mop-dgc-28","mop-dgc-15","mop-dgc-16","mop-dgc-218","mop-dgc-219","osm-node-6114221889","osm-node-636752664","osm-node-4455202302","osm-node-6117130672","osm-node-6117130669","osm-node-6117130670","osm-node-13881069","osm-node-6117130668","osm-node-9611695678","osm-node-5521500757","osm-node-9611695677","osm-node-13877100","osm-node-6116371482","osm-node-6116371481","osm-node-6116371480","osm-node-6117130675","osm-node-6117130674","osm-node-6117130673","operator-vespucio-sur-1.1-OP","operator-vespucio-sur-1.3-PO","operator-vespucio-sur-2.1-OP","operator-vespucio-sur-2.2-PO","operator-vespucio-sur-3.1-OP","operator-vespucio-sur-3.2-PO","operator-vespucio-sur-3.3-OP","operator-vespucio-sur-3.4-PO","operator-vespucio-sur-4.1-OP","operator-vespucio-sur-4.2-PO","operator-vespucio-sur-4.3-PO","operator-vespucio-sur-5.1-OP","operator-vespucio-sur-5.2-PO","operator-vespucio-sur-5.3-OP","operator-vespucio-sur-5.4-PO","mop-dgc-21","mop-dgc-22","mop-dgc-23","mop-dgc-24","mop-dgc-181","mop-dgc-184","mop-dgc-305","mop-dgc-306","mop-dgc-102","mop-dgc-98","mop-dgc-71","mop-dgc-74","mop-dgc-78","mop-dgc-85","mop-dgc-86","mop-dgc-92","mop-dgc-94","osm-node-6117130671","avo:P101","avo:P102","avo:P103","avo:P104","avo:P105","avo:P106","avo:P107","avo:P108","avo:P109","avo:P110","avo:P111","avo:P201","avo:P202","avo:P203","avo:P204","avo:P205","avo:P206","avo:P209","avo:P210","avo:P211","avo:P212"];

export const mapPointKey=p=>p.matrixRecordId?"avo:"+String(p.code).split(" → ")[0]:p.id;
export function portalNumbering(points=[],matrix){
 const result=new Map(registry.map((key,i)=>[key,i+1]));
 const extra=[...points.map(p=>p.id),...Object.keys(matrix?.locations??{}).map(k=>"avo:"+k)].filter(key=>!result.has(key));
 for(const key of [...new Set(extra)].sort())result.set(key,result.size+1);
 return result;
}
export function avoMapPoints(matrix){
 const codes=new Set();
 for(const record of Object.values(matrix?.records??{})){
  const m=record.metadata;
  if(m?.model==="entry_exit"&&m.entryCode)codes.add(m.entryCode);
  if(m?.model==="area_fixed")codes.add(m.entryCode??"P110");
 }
 return [...codes].sort().filter(code=>matrix.locations?.[code]).map(code=>({...matrix.locations[code],id:"avo:"+code,concession:"avo-i",source:"operator",direction:"—"}));
}
export function mapState(passages,quotes){
 if(!passages?.length)return "other-portal";
 return passages.every(c=>quotes.get(c.key)?.include===true)?"chosen":"review-portal";
}
