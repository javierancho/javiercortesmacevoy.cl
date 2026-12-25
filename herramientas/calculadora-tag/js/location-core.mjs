// Input recognition is local. Full Plus Codes follow the public Open Location Code specification:
// https://github.com/google/open-location-code/blob/main/Documentation/Specification/specification.md
const alphabet="23456789CFGHJMPQRVWX",pairSteps=[20,1,.05,.0025,.000125];
const finiteCoord=(lat,lon)=>Number.isFinite(lat)&&Number.isFinite(lon)&&Math.abs(lat)<=90&&Math.abs(lon)<=180;
const num=s=>Number(String(s).replace(",","."));
const dec="[+-]?(?:\\d+(?:[.,]\\d+)?|[.,]\\d+)";
const dot="[+-]?(?:\\d+(?:\\.\\d+)?|\\.\\d+)";
export function parseCoordinates(value){
 const s=String(value).trim().replace(/^geo:/i,"").replace(/^[([]|[)\]]$/g,"").trim();
 let m=s.match(new RegExp("^("+dot+")\\s*,\\s*("+dot+")$"))??s.match(new RegExp("^("+dec+")\\s*(?:;|\\s+)\\s*("+dec+")$"));
 if(m){const lat=num(m[1]),lon=num(m[2]);return finiteCoord(lat,lon)?{coordinates:[lon,lat]}:{invalid:true};}
 const dms=/(\d{1,3})\s*[°º]\s*(?:(\d+(?:[.,]\d+)?)\s*['′’]\s*)?(?:(\d+(?:[.,]\d+)?)\s*["″”]\s*)?([NSEWO])/gi;
 const hits=[...s.matchAll(dms)];
 if(hits.length!==2||s.replace(dms,"").replace(/[\s,;]+/g,"")!=="")return null;
 const v={};
 for(const h of hits){const mins=Number(h[2]?.replace(",",".")??0),secs=Number(h[3]?.replace(",",".")??0),hem=h[4].toUpperCase();if(mins>=60||secs>=60)return {invalid:true};const axis=/[NS]/.test(hem)?"lat":"lon";if(axis in v)return {invalid:true};v[axis]=(Number(h[1])+mins/60+secs/3600)*(/[SWO]/.test(hem)?-1:1);}
 return finiteCoord(v.lat,v.lon)?{coordinates:[v.lon,v.lat]}:{invalid:true};
}
function codeInfo(code){
 code=String(code).toUpperCase();
 const sep=code.indexOf("+");if(sep<2||sep>8||sep%2!==0||code.lastIndexOf("+")!==sep)return null;
 const left=code.slice(0,sep),right=code.slice(sep+1);
 if(right.length===1||right.length>7||[...right].some(c=>!alphabet.includes(c)))return null;
 if(left.includes("0")){
  if(sep!==8||right.length||!/^[23456789CFGHJMPQRVWX]{2,6}0{2,6}$/.test(left)||left.indexOf("0")%2)return null;
 }else if([...left].some(c=>!alphabet.includes(c))||(!right.length&&sep<8))return null;
 if(sep===8&&(alphabet.indexOf(left[0])>=9||alphabet.indexOf(left[1])>=18))return null;
 return {code,sep,short:sep<8};
}
export function decodePlusCode(code){
 const info=codeInfo(code);if(!info||info.short)return null;
 const digits=info.code.replace("+","").replace(/0+$/,"");
 const pairLen=Math.min(digits.length,10);if(pairLen%2||pairLen<2)return null;
 let lat=-90,lon=-180,latSize=20,lonSize=20;
 for(let i=0;i<pairLen;i+=2){latSize=lonSize=pairSteps[i/2];lat+=alphabet.indexOf(digits[i])*latSize;lon+=alphabet.indexOf(digits[i+1])*lonSize;}
 for(let i=10;i<digits.length;i++){const n=alphabet.indexOf(digits[i]);latSize/=5;lonSize/=4;lat+=Math.floor(n/4)*latSize;lon+=(n%4)*lonSize;}
 return {coordinates:[lon+lonSize/2,lat+latSize/2],approximate:digits.length<10};
}
function prefixFrom(lat,lon,n){
 lat=Math.min(90-1e-10,Math.max(-90,lat))+90;lon=((lon+180)%360+360)%360;
 let result="";
 for(let i=0;i<n/2;i++){const step=pairSteps[i],a=Math.min(19,Math.floor(lat/step)),b=Math.min(19,Math.floor(lon/step));result+=alphabet[a]+alphabet[b];lat-=a*step;lon-=b*step;}
 return result;
}
export function recoverPlusCode(code,lat,lon){
 const info=codeInfo(code);if(!info||!info.short||!finiteCoord(lat,lon))return null;
 const missing=8-info.sep,res=20**(2-missing/2),full=prefixFrom(lat,lon,missing)+info.code,area=decodePlusCode(full);
 if(!area)return null;
 let [x,y]=area.coordinates;
 if(y-lat>res/2&&y-res>=-90)y-=res;else if(lat-y>res/2&&y+res<=90)y+=res;
 const delta=((x-lon+540)%360)-180;
 if(delta>res/2)x-=res;else if(delta< -res/2)x+=res;
 x=((x+540)%360)-180;
 return {coordinates:[x,y],approximate:area.approximate};
}
const readable=s=>{try{return decodeURIComponent(s.replace(/\+/g," "));}catch{return s;}};
function mapLink(raw){
 if(!/^https?:\/\/|^www\./i.test(raw))return null;
 let url;try{url=new URL(/^www\./i.test(raw)?"https://"+raw:raw);}catch{return {kind:"unsupportedLink"};}
 const host=url.hostname.toLowerCase(),path=url.pathname;
 if(host==="maps.app.goo.gl"||host==="goo.gl"||host==="g.co")return {kind:"shortLink"};
 if(/(^|\.)google\.(?:com|cl|com\.[a-z]{2})$/.test(host)){
  if(/\/maps\/dir(?:\/|$)/.test(path)||url.searchParams.get("origin")||url.searchParams.get("destination"))return {kind:"unsupportedLink"};
  const place=path.match(/\/maps\/place\/([^/]+)/),search=path.match(/\/maps\/search\/([^/]+)/);
  const data=(url.pathname+url.search+url.hash).match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
  if(data){const p=parseCoordinates(data[1]+","+data[2]);if(p&&!p.invalid)return {kind:"coordinates",...p};}
  const query=url.searchParams.get("query")??url.searchParams.get("q")??(place?readable(place[1]):search?readable(search[1]):null);
  if(query)return interpretLocation(query,false);
  const center=path.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  if(center){const p=parseCoordinates(center[1]+","+center[2]);if(p&&!p.invalid)return {kind:"coordinates",...p,approximate:true};}
  return {kind:"unsupportedLink"};
 }
 if(host==="maps.apple.com"){
  const coordinate=url.searchParams.get("coordinate")??url.searchParams.get("ll");
  const p=coordinate?parseCoordinates(coordinate):null;
  if(p&&!p.invalid)return {kind:"coordinates",...p,approximate:!url.searchParams.get("coordinate")};
  const q=url.searchParams.get("q")??url.searchParams.get("address");return q?interpretLocation(q,false):{kind:"unsupportedLink"};
 }
 if(host==="www.openstreetmap.org"||host==="openstreetmap.org"){
  const a=url.searchParams.get("mlat"),b=url.searchParams.get("mlon");
  if(a&&b){const p=parseCoordinates(a+","+b);if(p&&!p.invalid)return {kind:"coordinates",...p};}
  const center=url.hash.match(/#map=\d+\/(-?\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)/);
  if(center){const p=parseCoordinates(center[1]+","+center[2]);if(p&&!p.invalid)return {kind:"coordinates",...p,approximate:true};}
 }
 return {kind:"unsupportedLink"};
}
export function interpretLocation(raw,allowLink=true){
 const input=String(raw).trim();
 if(allowLink){const link=mapLink(input);if(link)return link;}
 const gps=parseCoordinates(input);
 if(gps)return gps.invalid?{kind:"invalidCoordinates"}:{kind:"coordinates",...gps};
 const m=input.match(/^([A-Z0-9]{2,8}\+[A-Z0-9]{0,7})(?:(?:\s*,\s*|\s+)(.+))?$/i);
 if(m){const info=codeInfo(m[1]);if(!info)return {kind:"invalidPlus"};if(info.short)return m[2]?{kind:"plusShort",code:info.code,locality:m[2]}:{kind:"shortPlusNeedsLocality"};
  const area=decodePlusCode(info.code);return area?{kind:"plusFull",code:info.code,...area}:{kind:"invalidPlus"};
 }
 const postal=input.match(/^(?:(?:c[oó]digo\s+postal|postal|c\.?\s*p\.?)\s*:?\s*)?(\d{7})(?:[\s,]+(.+))?$/i);
 if(postal)return {kind:"postal",code:postal[1],locality:postal[2]??""};
 return {kind:"text",query:input};
}
export function searchQueries(q){
 const basic=String(q).trim().replace(/\s+/g," ").replace(/(?:[\s,]+Chile)+\s*$/i,"").replace(/\s*[,;]\s*$/,"");
 const simplified=basic.replace(/\b\d{7}\b/g," ").replace(/,?\s*Regi[oó]n Metropolitana(?: de Santiago)?\b/gi,"").replace(/\bAv\.\s*/gi,"Avenida ").replace(/\b(?:N[°º]|Nro\.?|Núm\.?)\s*/gi,"").replace(/#\s*(?=\d)/g,"").replace(/\s*,\s*,/g,",").replace(/\s+/g," ").replace(/^[,\s]+|[,\s]+$/g,"");
 return [...new Set([basic,simplified].filter(Boolean))];
}
export function postalArea(data,code){
 const row=data?.locations?.find(r=>r[0]===String(code).slice(0,3)+"0000");
 return row&&finiteCoord(row[3],row[4])?{code:row[0],name:row[1],region:row[2],coordinates:[row[4],row[3]]}:null;
}
