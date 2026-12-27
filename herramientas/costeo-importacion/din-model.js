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
function dinFreight(s){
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
 const factorText=factor>1?" Ajuste dimensional: "+factor.toFixed(3)+" × el costo por kg bruto.":"";
 const note="Aduanas Chile · "+q[0]+" declaraciones comparables, "+period+" ("+q[4]+" meses con registros). "+d.description+". P25 / mediana / P75 empíricos." +factorText+" "+notes.join(" ")+" Flete declarado hasta ingreso a Chile; puede incorporar manipulación. Los gastos terminales estimados por separado pueden solaparse y el total es conservador. País de origen de la mercancía, no puerto de embarque.";
 return marketResult(q.slice(1,4).map(x=>x*qty*factor),dinSourceIds(),note+(reasons.length?" "+reasons.join(" "):""),reasons.length?"Orientativa · evidencia DIN":"Histórico DIN · muestra "+(q[0]>=30?"suficiente":"limitada"),"historical",d.basis,qty,{route:s.originCountry+" → CL · "+d.description,method:"P25 / mediana / P75 declarados",rangeType:"Distribución empírica "+(recent?"últimos 3 meses disponibles":"últimos 12 meses disponibles"),sample:q[0],partial:reasons.length>0,partialReason:reasons.join(" "),evidence:[{title:"P25 · Bajo",value:"USD "+q[1].toFixed(2),detail:d.unit},{title:"P50 · Base",value:"USD "+q[2].toFixed(2),detail:d.unit},{title:"P75 · Alto",value:"USD "+q[3].toFixed(2),detail:d.unit},{title:"Muestra",value:q[0].toLocaleString("es-CL"),detail:period}]});
}
function dinInsurance(s,preCif,scenario){
 if(typeof DIN_DATA==="undefined"||s.destinationCountry!=="CL"||!(preCif>0))return null;
 const mode={air:"4",courier:"11",fcl:"1",lcl:"1",road:"7"}[s.mode],seg=s.load==="temp"?"pharma":"general";
 if(!mode)return null;
 const route=DIN_DATA.insurance[[s.originCountry,mode,seg].join("|")],national=!route||route[0]<30;
 const q=national?DIN_DATA.insurance[["CL-all",mode,seg].join("|")]:route;
 if(!q)return null;
 const pct=q[scenario+1],amt=preCif*pct/100,limited=s.load==="temp",scope=national?"Chile · todos los orígenes":"Origen seleccionado → Chile";
 const note="Prima efectiva declarada positiva (COD_SEG=0) / (FOB + flete). "+scope+"; "+q[0]+" declaraciones, "+DIN_DATA.meta.start+" a "+DIN_DATA.meta.end+". "+pct.toFixed(4)+"% de la base previa al seguro. Excluye seguros teóricos y sin seguro."+(limited?" No acredita cobertura por desviaciones térmicas.":"");
 return marketResult([amt,amt,amt],dinSourceIds(),note,national?"Histórico DIN · comparador nacional":"Histórico DIN · país de origen","historical","fixed",1,{sample:q[0],method:"Percentiles de seguro efectivo / CFR",partial:limited,partialReason:limited?"No confirma cobertura por desviaciones térmicas.":"",calculation:{criterion:"Prima histórica × base antes de seguro",formula:"USD "+fmt(preCif,2)+"\n× "+fmt(pct,4)+"%\n("+q[0]+" declaraciones)"}});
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
