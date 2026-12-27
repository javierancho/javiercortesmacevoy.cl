/* Statistical comparators from aggregated public Chilean DIN declarations. */
function dinSelection(s,forChart=false){
 if(typeof DIN_DATA==="undefined"||s.destinationCountry!=="CL"||!s.originCountry||(s.shipCountry&&s.shipCountry!==s.originCountry))return null;
 const from=s.originCountry,mode=s.mode,seg=s.load==="temp"?"pharma":"general";
 if(mode==="fcl"){
   const eq=s.containerType==="40HC"?"40":s.containerType;
   const cold=["20R","40RH"].includes(eq),name=eq==="40RH"?"40 pies reefer":eq==="20R"?"20 pies reefer":eq+" pies dry";
   const valid=r=>r&&r[0][0]>=5&&r[0][4]>=3;
   if(cold){
     const specific=DIN_DATA.freight[[from,"reefer",eq,seg].join("|")],all=DIN_DATA.freight[[from,"reefer",eq,"all"].join("|")];
     const record=valid(specific)?specific:valid(all)?all:null;
     if(!record)return null;
     return {record,unit:"USD/contenedor declarado",basis:"container",description:name+" · carga declarada frigorificada"+(record===specific?(seg==="pharma"?" · capítulo 30":" · sin capítulo 30"):" · todos los productos (muestra ampliada)"),proxy:true,kind:"container",cold:true};
   }
   const record=DIN_DATA.freight[[from,"fcl",eq].join("|")];
   if(!valid(record))return null;
   return {record,unit:"USD/contenedor declarado",basis:"container",description:name,proxy:true,kind:"container"};
 }
 if(!["air","courier"].includes(mode))return null;
 const kg=units(s,"grossKg");if(!(kg>0))return null;
 const cuts=[45,100,300,500,1000,3000,6000,12000,Infinity],bands=["0-45","45-100","100-300","300-500","500-1000","1000-3000","3000-6000","6000-12000","12000+"];
 const broadCuts=[100,1000,3000,12000,Infinity],broad=["0-100","100-1000","1000-3000","3000-12000","12000+"];
 const exact=bands[cuts.findIndex(x=>kg<x)],wide=broad[broadCuts.findIndex(x=>kg<x)],prefix=[from,mode==="air"?"4":"11",seg].join("|")+"|";
 let choices=[{record:DIN_DATA.freight[prefix+exact],band:exact,wide:false},{record:DIN_DATA.freight[prefix+"b:"+wide],band:wide,wide:true}].filter(x=>x.record);
 if(forChart&&kg>=1000&&kg<12000){const r=DIN_DATA.freight[prefix+"h:1000-12000"];if(r)choices.push({record:r,band:"1000-12000",wide:true,chartOnly:true});}
 const usable=x=>x.record[0][0]>=10&&x.record[0][4]>=3;
 const sel=forChart?(choices.find(x=>x.record[1].filter(m=>m[1]!==null).length>=4)||choices.find(x=>x.record[1].some(m=>m[1]!==null))||choices[0]):(choices.find(usable)||choices.find(x=>x.record[0][0]>=5&&x.record[0][4]>=3));
 if(!sel)return null;
 const segment=seg==="pharma"?"productos capítulo 30 (farmacéuticos)":"carga general sin partidas del capítulo 30";
 return {...sel,unit:"USD/kg bruto",basis:"grossKg",description:segment+" · "+sel.band.replace("-","–")+" kg brutos",proxy:seg==="pharma",kind:"air"};
}

// PAVA: pool adjacent increasing blocks, weighting by their declaration counts.
function dinDecreasing(rates,weights){
 const blocks=[];
 rates.forEach((rate,i)=>{
   blocks.push({start:i,end:i,weight:weights[i],sum:rate*weights[i]});
   while(blocks.length>1){
     const b=blocks.at(-1),a=blocks.at(-2);
     if(a.sum/a.weight>=b.sum/b.weight)break;
     blocks.splice(-2,2,{start:a.start,end:b.end,weight:a.weight+b.weight,sum:a.sum+b.sum});
   }
 });
 const fitted=[];
 for(const b of blocks)for(let i=b.start;i<=b.end;i++)fitted[i]=b.sum/b.weight;
 return fitted;
}
const dinAirCurves=new WeakMap();
function dinAirCurve(s){
 if(typeof DIN_DATA==="undefined"||s.destinationCountry!=="CL"||!s.originCountry||(s.shipCountry&&s.shipCountry!==s.originCountry)||!["air","courier"].includes(s.mode))return null;
 const prefix=[s.originCountry,s.mode==="air"?"4":"11",s.load==="temp"?"pharma":"general"].join("|")+"|";
 let cache=dinAirCurves.get(DIN_DATA);if(!cache){cache=new Map();dinAirCurves.set(DIN_DATA,cache)}
 if(cache.has(prefix))return cache.get(prefix);
 const bands=["0-45","45-100","100-300","300-500","500-1000","1000-3000","3000-6000","6000-12000","12000+"],limits=[0,45,100,300,500,1000,3000,6000,12000];
 const entries=bands.flatMap((band,i)=>{
   const record=DIN_DATA.freight[prefix+band];
   if(!record||record[0][0]<10||record[0][4]<3)return [];
   const recent=!!record[2]&&record[2][0]>=100&&record[2][4]>=3;
   return [{band,limit:limits[i],q:recent?record[2]:record[0],recent}];
 });
 if(!entries.length){cache.set(prefix,null);return null}
 const rates=[1,2,3].map(k=>dinDecreasing(entries.map(e=>e.q[k]),entries.map(e=>e.q[0])));
 const sample=entries.reduce((sum,e)=>sum+e.q[0],0);
 const curve={entries,rates,sample};cache.set(prefix,curve);return curve;
}
function dinAirCost(curve,quantity){
 const {entries,rates}=curve;
 let c=0;
 for(let i=1;i<entries.length&&entries[i].limit<=quantity;i++)c=i;
 return rates.map(rate=>Math.min(rate[c]*quantity,...entries.slice(c+1).map((e,i)=>rate[c+1+i]*e.limit)));
}
function dinAirFreight(s){
 const curve=dinAirCurve(s),qty=units(s,"chargeKg");
 if(!curve||!(qty>0))return null;
 const values=dinAirCost(curve,qty),{entries,sample}=curve;
 const segment=s.load==="temp"?"productos capítulo 30 (farmacéuticos)":"carga general sin partidas del capítulo 30";
 const windows=entries.map(e=>e.band+" kg: "+(e.recent?"3":"12")+" meses, n="+fmt(e.q[0],0)).join("; ");
 const reasons=["Flete declarado hasta ingreso a Chile; puede incorporar manipulación. Los gastos terminales estimados por separado pueden solaparse. País de origen de mercancía, no puerto de embarque."];
 if(s.load==="temp")reasons.push("Partidas farmacéuticas del capítulo 30 como comparador; la DIN no identifica transporte 15–25 °C ni acredita acondicionamiento térmico.");
 if(qty>units(s,"grossKg"))reasons.push("El peso volumétrico supera al bruto: se aplica una tarifa por kg bruto declarado al peso facturable.");
 if(entries.length<9)reasons.push("Algunos tramos no tienen muestra suficiente; solo se usan los tramos exactos válidos.");
 const note="Aduanas Chile · "+segment+". "+fmt(sample,0)+" declaraciones en ventanas seleccionadas. Regresión isotónica decreciente ponderada por declaraciones sobre P25, P50 y P75 de tramos exactos; se aplica al peso facturable el menor costo entre su tramo y los mínimos de tramos superiores. Los resultados suavizados no son percentiles observados puros. Ventanas: "+windows+". "+reasons.join(" ");
 return marketResult(values,dinSourceIds(),note,"Orientativa · evidencia DIN suavizada","historical","chargeKg",qty,{route:s.originCountry+" → CL · "+segment,method:"Regresión isotónica ponderada y mínimo por tramo",rangeType:"Escenarios suavizados a partir de P25 / P50 / P75 observados",sample,partial:true,partialReason:reasons.join(" "),evidence:[...values.map((v,i)=>({title:["Bajo · P25 suavizado","Base · P50 suavizado","Alto · P75 suavizado"][i],value:"USD "+fmt(v/qty,4)+"/kg facturable",detail:"Tarifa efectiva; no percentil observado puro"})),{title:"Muestra y ventanas por tramo",value:fmt(sample,0)+" declaraciones",detail:DIN_DATA.meta.start+" a "+DIN_DATA.meta.end+" · "+windows}]});
}
function dinFreight(s){
 const smoothed=dinAirFreight(s);if(smoothed)return smoothed;
 const d=dinSelection(s);if(!d)return null;
 const q=d.record[2]||d.record[0],recent=!!d.record[2],period=(recent?DIN_DATA.meta.months.at(-3):DIN_DATA.meta.start)+" a "+DIN_DATA.meta.end;
 let qty=units(s,d.basis),factor=1;if(!(qty>0))return null;
 const notes=[],reasons=[];
 if(d.kind==="air"){
   const charge=units(s,"chargeKg");if(charge>qty){factor=charge/qty;reasons.push("El peso volumétrico supera al bruto: se aplica un ajuste dimensional proporcional, no una tarifa observada por kg cobrable.");}
   if(d.proxy)reasons.push("Partidas farmacéuticas del capítulo 30 como comparador; la DIN no identifica transporte 15–25 °C ni acredita acondicionamiento térmico.");
   if(d.wide)notes.push("Tramo de peso ampliado por escasez de observaciones.");
 }else{
   reasons.push("Contenedores declarados de un único tipo, sin parcialidad y asociados a documento de transporte no repetido; no se confirma contratación FCL, puerto ni High Cube.");
   if(d.cold)reasons.push("Solo declaraciones de carga frigorificada; no constan ajuste de temperatura, operación continua del equipo ni recargos específicos.");
   if(s.load==="temp")reasons.push("No se identifica el servicio a 15–25 °C ni su costo adicional.");
 }
 if(q[0]<30||q[4]<4&&!recent)reasons.push("Muestra limitada; percentiles de carácter orientativo.");
 const factorText=factor>1?" Ajuste dimensional: "+fmt(factor,3)+" × el costo por kg bruto.":"";
 const note="Aduanas Chile · "+q[0]+" declaraciones comparables, "+period+" ("+q[4]+" meses con registros). "+d.description+". P25 / mediana / P75 empíricos." +factorText+" "+notes.join(" ")+" Flete declarado hasta ingreso a Chile; puede incorporar manipulación. Los gastos terminales estimados por separado pueden solaparse y el total es conservador. País de origen de la mercancía, no puerto de embarque.";
 return marketResult(q.slice(1,4).map(x=>x*qty*factor),dinSourceIds(),note+(reasons.length?" "+reasons.join(" "):""),reasons.length?"Orientativa · evidencia DIN":"Histórico DIN · muestra "+(q[0]>=30?"suficiente":"limitada"),"historical",d.basis,qty,{route:s.originCountry+" → CL · "+d.description,method:"P25 / mediana / P75 declarados",rangeType:"Distribución empírica "+(recent?"últimos 3 meses disponibles":"últimos 12 meses disponibles"),sample:q[0],partial:reasons.length>0,partialReason:reasons.join(" "),evidence:[{title:"P25 · Bajo",value:"USD "+fmt(q[1],2),detail:d.unit},{title:"P50 · Base",value:"USD "+fmt(q[2],2),detail:d.unit},{title:"P75 · Alto",value:"USD "+fmt(q[3],2),detail:d.unit},{title:"Muestra",value:q[0].toLocaleString("es-CL"),detail:period}]});
}
function dinInsurance(s,preCif,scenario){
 if(typeof DIN_DATA==="undefined"||s.destinationCountry!=="CL"||!(preCif>0))return null;
 const mode={air:"4",courier:"11",fcl:"1",lcl:"1",road:"7"}[s.mode],seg=s.load==="temp"?"pharma":"general";
 if(!mode)return null;
 const route=DIN_DATA.insurance[[s.originCountry,mode,seg].join("|")],national=!route||route[0]<30;
 const q=national?DIN_DATA.insurance[["CL-all",mode,seg].join("|")]:route;
 if(!q)return null;
 const pct=q[scenario+1],prima=preCif*pct/100,amt=Math.max(prima,MIN_INSURANCE_USD),limited=s.load==="temp",scope=national?"Chile · todos los orígenes":"Origen seleccionado → Chile";
 const note="Prima efectiva declarada positiva (COD_SEG=0) / (FOB + flete). "+scope+"; "+q[0]+" declaraciones, "+DIN_DATA.meta.start+" a "+DIN_DATA.meta.end+". "+fmt(pct,4)+"% de la base previa al seguro. Excluye seguros teóricos y sin seguro."+(limited?" No acredita cobertura por desviaciones térmicas.":"")+(prima<MIN_INSURANCE_USD?" Se aplica prima mínima de USD "+fmt(MIN_INSURANCE_USD,0)+" (supuesto del simulador).":"");
 return marketResult([amt,amt,amt],dinSourceIds(),note,national?"Histórico DIN · comparador nacional":"Histórico DIN · país de origen","historical","fixed",1,{sample:q[0],method:"Percentiles de seguro efectivo / CFR",partial:limited,partialReason:limited?"No confirma cobertura por desviaciones térmicas.":"",calculation:{criterion:"Prima histórica con mínimo",formula:"Máx. (USD "+fmt(MIN_INSURANCE_USD,0)+"; USD "+fmt(preCif,2)+"\n× "+fmt(pct,4)+"%)\n("+fmt(q[0],0)+" declaraciones)"+(prima<MIN_INSURANCE_USD?"\nMínimo aplicado":"")}});
}


// Public carrier tariff used as an independent budgeting cross-check, not an observed floor or pharma quote.
function reeferBudget(s,din){
 if(s.mode!=="fcl"||!["20R","40RH"].includes(s.containerType)||s.destinationCountry!=="CL")return din;
 const from=s.shipCountry||s.originCountry,op=marketPort(s.originTerminal),dp=marketPort(s.destinationTerminal);
 const north=["DE","BE","FR","GB"].includes(from),med=op==="ESALG"||op==="ALGECIRAS";
 if(!north&&!med)return din;
 const qty=units(s,"container");if(!(qty>0))return din;
 const ref=s.containerType==="20R"?(med?6000:5000):(med?7000:6000);
 const label=(med?"Algeciras":"Norte de Europa (incluye Hamburgo)")+" → San Antonio";
 const scope="ONE: tarifa base CY/CY publicada desde enero 2026 para alimentos congelados (no farmacéuticos), antes de combustible, emisiones, terminales y otros recargos. "+((dp&&dp!=="CLSAI")?"Puerto de destino seleccionado distinto del publicado; comparador regional. ":"")+"No es una tarifa mínima de contratación ni confirma precio actual de 15–25 °C.";
 const marketEvidence={title:"Referencia de naviera",value:"USD "+fmt(ref,0)+"/contenedor",detail:label+" · tarifa base congelados"};
 if(!din){
   return marketResult([ref,ref,ref].map(x=>x*qty),["oneReefer"],scope,"Baja · referencia naviera, sin muestra DIN compatible","market","container",qty,{route:label,method:"Tarifa base publicada; sin dispersión verificable",rangeType:"Referencia puntual",partial:true,partialReason:scope,evidence:[marketEvidence]});
 }
 const median=din.values[1]/qty;
 if(!(median>0)||median>=ref)return {...din,ids:[...din.ids,"oneReefer"],note:din.note+" Contraste independiente: "+scope,evidence:[...(din.evidence||[]),marketEvidence]};
 const factor=ref/median;
 return {...din,kind:"market",values:din.values.map(x=>x*factor),ids:[...din.ids,"oneReefer"],confidence:"Baja · presupuesto contrastado con naviera",method:"Base naviera × dispersión relativa DIN",rangeType:"Sensibilidad de presupuesto; no percentiles observados",partial:true,partialReason:"Mediana DIN inferior a la tarifa base publicada; se utiliza la referencia naviera como ancla prudencial. Diferencia de productos y condiciones: no es validación de tarifa farmacéutica. "+scope,note:din.note+" "+scope+" Presupuesto: la mediana se sustituye por la referencia publicada (USD "+fmt(ref,0)+"); los extremos conservan la relación P25/P50 y P75/P50 de la muestra DIN. No se agregan recargos no verificables.",evidence:[...(din.evidence||[]).map(e=>({...e,title:e.title.replace("P25 · Bajo","P25 observado DIN").replace("P50 · Base","P50 observado DIN").replace("P75 · Alto","P75 observado DIN")})),marketEvidence,{title:"Base presupuestaria utilizada",value:"USD "+fmt(ref,0)+"/contenedor",detail:"Factor "+fmt(factor,2)+" sobre percentiles DIN; sensibilidad, no costo observado"}]};
}
function dinSourceIds(){return ["dinOfficial"];}
