/* Instantánea de referencia; nunca realiza cotizaciones ni consultas de tarifas en vivo. */
// Prima mínima: supuesto del simulador, no una tarifa publicada.
const MIN_INSURANCE_USD=25;
const MARKET_DATE="2026-12-27";
const AEROSAN_VALID_TO="2026-12-31";
const MARKET_SOURCES={
 dinOfficial:["Servicio Nacional de Aduanas · registros de importaciones","Ventana móvil según última publicación","https://datos.gob.cl/organization/servicio_nacional_de_aduanas?tags=IMPORTACION","Agregados estadísticos, actualización mensual según publicación de archivos DIN; no datos en tiempo real."],
 oneReefer:["Ocean Network Express (ONE) · tarifa Europa–Latinoamérica","Publicada desde 01/01/2026; hasta nuevo aviso","https://eua.one-line.com/sites/g/files/lnzjqr1581/files/tariff/2026-01/Europe%20to%20Latin%20America%20FAK%20Tariff%20template%20%28ONE%20Publication%29%20.pdf","40 HC reefer norte de Europa–San Antonio USD 6.000 base; Mediterráneo (Algeciras) USD 7.000. Solo alimentos congelados; combustible, emisiones y demás recargos aparte. No tarifa farmacéutica."],
 din2025:["Servicio Nacional de Aduanas · DIN 2025","Ene–dic 2025","https://datos.gob.cl/dataset/registro-de-importacion-2025","Registro de importaciones. Agregación de declaraciones, sin microdatos en el simulador."],
 din2026:["Servicio Nacional de Aduanas · DIN 2026","Ene–oct 2026","https://datos.gob.cl/dataset/registro-de-importacion-2026","Registro de importaciones. Último archivo disponible aportado: octubre 2026."],
 subrei:["SUBREI · acuerdos comerciales vigentes","Consulta 27/12/2026","https://www.subrei.gob.cl/acuerdos-comerciales/acuerdos-comerciales-vigentes","Identificación de acuerdos de comercio de bienes con Chile. La existencia del acuerdo no acredita origen ni tasa preferencial para una mercancía."],
 preferential:["Aduanas · prueba de origen","Resolución Exenta 2004/2021","https://www.aduana.cl/aduana/site/docs/20210104/20210104143625/resolucion_exenta_2004_de_25_08_2021__modifica_anexo_18_cna.pdf","Documentación de prueba de origen para tratamientos arancelarios preferenciales."],
 ivaCredit:["SII · requisitos de crédito fiscal IVA","Actualización 09/06/2025","https://www.sii.cl/preguntas_frecuentes/impuestos_mensuales/001_130_0622.htm","IVA de importación y de compras/servicios ligados al giro puede dar derecho a crédito fiscal si cumple los requisitos legales."],
 hlReefer:["Hapag-Lloyd · Norte de Europa–costa oeste Sudamérica","01/04/2024 · histórico","https://www.hapag-lloyd.com/de/services-information/news/2024/02/shipping-from-north-europe-to-latin-america--a-price-announcemen.html","Tarifas base históricas: 20 dry EUR 1.120 / reefer 2.670; 40 dry EUR 1.520 / reefer 3.030. Diferencias EUR 1.550 y 1.510, sin constancia de vigencia actual; recargos aparte."],
 interwf:["Interworld Freight · contenedores a Chile","Consulta 27/12/2026","https://interwf.com/services/shipping-container/chile/","Rangos orientativos FCL: USD 2.000–2.500 por 20 pies y 3.000–3.500 por 40 pies, origen y terminal no especificados."],
 moverBR:["MoverDB · Santos–San Antonio","Publicación 15/05/2026","https://moverdb.com/container-shipping/brazil/","Estimaciones por contenedor: USD 1.589 (20 pies), USD 1.864 (40 pies). No corresponde a cotización vigente ni se distingue HC."],
 flexBR:["Flexport · Río de Janeiro–Chile","Vigencia histórica hasta 01/09/2026","https://www.flexport.com/rates/rio_de_janeiro-brazil/pudahuel-santiago_metropolitan_region-chile","Flete base LCL sin descuento USD 1.296 por 5 m³ / 750 kg; normalización W/M ilustrativa."],
 chamana:["Chamana Cargo · Perú–Chile","Consulta 27/12/2026 · tarifario sin fecha de vigencia","https://www.chamanacargo.com.pe/?page_id=154","LCL exportación a San Antonio: USD 100/W/M (mín. 100), Iquique: 180/W/M (mín. 250), 0–15 m³; ASF USD 15 publicado. Se asume un ASF por operación."],
 delpaReefer:["Delpa Group · China–Chile","Guía de 2026","https://www.delpagroup.com/es/guias/costo-flete-maritimo-china-chile","Rango orientativo para FCL 40 pies reefer: USD 4.500–7.500. No identifica High Cube ni terminal."] ,
 iataPharma:["IATA Economics · CEIV Pharma (copia de presentación)","Datos de 2017; presentación publicada posteriormente","https://www.slideshare.net/slideshow/iataceivpharmahow20to20become20ceiv20pharma20certifiedpdf/253305737","Prima media histórica de 25–60% sobre carga aérea general del mismo par de países para CRT, COL o ACT. No es tarifa actual ni exclusiva de CRT."],
 xenetaGlobal:["Xeneta · mercado aéreo mundial (Supply Chain Dive)","Noviembre 2026","https://www.supplychaindive.com/news/air-cargo-spot-rates-spike-32-yoy-in-november/885939/","Tarifa spot mundial media de noviembre: USD 3,50/kg. Comparador global de última instancia, no tarifa del corredor."],
 flexDE:["Flexport · Hamburgo–Valparaíso","Válidas hasta 16/09/2026 (históricas)","https://www.flexport.com/rates/deham/clvap","Dos referencias base sin descuento: USD 958–1.097 por 5 m³ / 750 kg."],
 abUS:["AB Group Shipping · EEUU–Chile LCL","Septiembre 2026","https://www.abgroupshipping.com/blogs/en/lcl-calculator-chile","Ejemplos puerto a puerto, 2 m³ / 500 kg: Miami USD 625, Los Angeles 665, Houston 806. No equivale a tarifa lineal garantizada."] ,
 zoll24:["Zoll-24 · Alemania","Consulta 2026-12-27","https://www.zoll-24.de/preise","Declaración de exportación básica (una posición arancelaria), EUR 40 netos por documento."],
 zollflix:["Zollflix · Alemania","Consulta 2026-12-27","https://zollflix.de/ausfuhranmeldung/","Declaración individual de exportación (una posición), EUR 45 netos; extras según presentación."],
 lhf:["Lufthansa Cargo · Frankfurt","Noviembre 2026 (V113)","https://www.lufthansa-cargo.com/documents/d/guest/lufthansa-cargo-charges--fees","THC por kg, mínimo y máximo; tarifas publicadas de manipulación y armado ULD en Pharma Hub."],
 obs:["Observatorio Logístico · Conecta Logística","Año 2025; actualización 08/11/2026","https://www.observatoriologistico.cl/datos/indice-de-costo-logistico-ad-valorem-de-comercio-exterior","Canasta de importación sin combustibles: flete internacional 5,44% del CIF, seguro 0,27%, documentación 0,12%; indicador nacional ponderado. No es una tarifa por ruta, kg ni contenedor."],
 navoIN:["Navo Rates · India–Chile","Actualizado 26/12/2026","https://www.navo24.com/freight-rates/lanes/from-india-to-chile/","Chennai–Valparaíso 20GP USD 7.288; Chennai–San Antonio 40GP USD 4.790. Referencias publicadas, no ofertas."],
 jhzSA:["JHZ · San Antonio","2026-12-01","https://www.jhz56.com/en/ports/clsai.html","Flete puerto a puerto, 33 observaciones; mediana por equipo y rango publicado para 40HQ."],
 jhzVA:["JHZ · Valparaíso","2026-12-01","https://www.jhz56.com/en/ports/clvap.html","Flete puerto a puerto, 13 observaciones."],
 jhzIQ:["JHZ · Iquique","2026-12-01","https://www.jhz56.com/en/ports/cliqq.html","Flete puerto a puerto, 18 observaciones."],
 waymore:["Waymore Shipping","Planificación 2026-11; artículo 2026-09-28","https://waymoreshipping.com/how-much-does-it-cost-to-ship-a-container-from-china-to-chile.html","Rangos de planificación marítima por terminal y equipo, incluido LCL. No incluye gastos locales; no es un conjunto de transacciones verificadas."],
 linfon:["Linfon Sourcing","2026-10","https://linfonsourcing.com/routes/chile/","Rangos base LCL y aéreo por kg facturable a Chile."],
 suaid:["Suaid Global","2026-11-03","https://suaidglobal.com/insights/china-to-chile-shipping-cost/","Referencias LCL Sudamérica y aéreo China–Chile; variación según ruta."],
 sino:["SINO Shipping","2026","https://www.sino-shipping.com/sea-freight-from-china/costs/port-handling-fees-in-china/","THC por equipo; despacho y documentos por operación; CFS por m³."],
 maersk:["Maersk · Chile","2026-10-15","https://www.maersk.com/es-mx/news/articles/2026/09/16/terminal-handling-charge-revision-chile-bolivia-arica","Cargo de terminal por contenedor, publicación 16/09/2026."],
 oocl:["OOCL · Chile","2026-04-01","https://www.oocl.com/chile/eng/localinformation/localsurcharges/Pages/default.aspx?lang=eng&site=chile","Tarifas por terminal, equipo y documentación; restricciones de tráfico."],
 hen:["Hen Cargo Chile","2026-12","https://hencargochile.com/desconsolidacion-carga-lcl-chile/","Desconsolidación, manifestación y transferencia portuaria; excluye almacenaje variable."],
 aero:["Aerosan Chile · tarifa 2026","2026-01-01","https://www.aerosan.com/wp-content/uploads/2026/01/tarifario-cl-2026-v2-1.pdf","Recepción y entrega AMB, una guía, 0–3 días. Recargo 15–25 °C: USD 0,037/kg/día más 16% del almacenaje, mínimo USD 39 por guía. Tarifario 2026."],
 broker:["SICE Chile","2026-10","https://sicechile.cl/blog-cuanto-cobra-agente-de-aduana","Honorario estándar USD 100–400 o 0,5–1,5% CIF con mínimo; no tarifa oficial."],
 insurance:["Cargo Partner Chile","Consulta 2026-12-26","https://www.cargopartner.cl/servicios/seguro-carga","Prima ICC A 0,4–1% del valor asegurable (CIF × 110%)."],
 ice:["I.C.E. Transport","2024-11-26","https://www.icetransport.com/blog/marine-cargo-insurance-qa","Orden de magnitud de prima para carga general, no tarifa garantizada."],
 miami:["Freight Calculator · Miami","2026-12","https://www.freight-calculator.net/rates/container-shipping-rates-from-miami.html","Flete base por puerto, 20/40 pies; BAF, documentos y declaración exportación separados."],
 warp:["Warp · Los Angeles","2026-12-16","https://www.wearewarp.com/shipping-from-the-us-to-chile","Flete marítimo 40HC USD 1.824 separado de la recogida y los cargos locales; observación única."],
 cma1:["CMA CGM · FAK julio","2026-07-01","https://www.cma-cgm.com/news/5481/fak-rates-from-the-indian-subcontinent-to-latin-america","Anuncio histórico; no tarifa spot actual."],
 cma2:["CMA CGM · FAK agosto","2026-08-15","https://www.cma-cgm.com/news/5536/fak-rates-from-the-indian-subcontinent-to-latin-america?cat=air-freight","Flete + bunker desde subcontinente indio; THC y otros recargos aparte."],
 fw:["FW Freight · Alemania","Consulta 2026-12-26","https://fwfreight.com/freight-shipping/from-germany-to-chile/","Referencia por país/equipo; precio variable y fecha de tarifa no informada."],
 br:["BR Logistics · Europa–Chile","Consulta 2026-12-26","https://www.brlogistics.net/us/ship-a-container/to-chile/","Referencias en EUR para 20/40 pies por país. No distingue High Cube."],
 acgc:["Air CGC · AMS–SCL","Consulta 2026-12-26","https://aircgc.com/shipping-directions/air-freight-to-chile/","Tramos de kg cobrable 100/300/500/1.000; referencia AMS–SCL."],
 cargonaija:["Cargonaija · EE.UU.–Chile","Consulta 2026-12-26","https://cargonaija.com/cargo-from-usa-to-chile/","Ejemplos de flete aéreo por peso, recargos ilustrativos USD 1/kg y documentación USD 50."],
 fxecb:["Banco Central Europeo","2026-12-24","https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.es.html","Paridades informativas contra EUR; conversiones cruzadas a USD."],
 fxcl:["Banco Central de Chile","2026-12-24","https://si3.bcentral.cl/Bdemovil/BDE/Series/MOV_ID_TC1","Dólar observado CLP 1.017,05 por USD; no es dólar aduanero."],
 din:["Portal de Datos Abiertos · DIN 2026","Actualización 2026-11-30","https://datos.gob.cl/organization/servicio_nacional_de_aduanas","Fuente potencial de transacciones reales para validar el modelo; aún no integrada ni procesada."],
 valuation:["Servicio Nacional de Aduanas · Valoración","Resolución 212/2020","https://www.aduana.cl/aduana/site/docs/20200123/20200123113633/res__212_2020.pdf","Base de valoración hasta el lugar de ingreso; exige gastos objetivos y cuantificables."],
 sii:["SII · Impuestos indirectos","Consulta 2026-12-26","https://www.sii.cl/aprenda_sobre_impuestos/impuestos/impuestos_indirectos.htm","Régimen general Chile: 6% sobre CIF y 19% sobre CIF + arancel; preferencias y excepciones se validan aparte."]
};
const MARKET_FX={USD:1,EUR:1.0695,CLP:1/1017.05,...Object.fromEntries(Object.entries({JPY:173.21,GBP:.83718,CHF:.9249,AUD:1.6412,BRL:6.0418,CAD:1.5362,CNY:7.1433,INR:99.3505,MXN:21.322}).map(([c,x])=>[c,1.0695/x]))};
const MARKET_SCENARIOS=["Bajo","Base","Alto"];
const cnChilePorts={
 CLSAI:{label:"San Antonio",source:"jhzSA",med:[5900,6300,6300],range:[5500,12632],origin:{"SHANGHAI":6125,"CNSHA":6125,"SHENZHEN":6515,"CNSZX":6515,"GUANGZHOU":9271,"CNCAN":9271,"QINGDAO":8762,"CNQDG":8762,"NINGBO":12200,"CNNGB":12200,"TIANJIN":5730,"CNTSN":5730,"ZHANJIANG":9556,"DALIAN":6040,"CNDLC":6040}},
 CLVAP:{label:"Valparaíso",source:"jhzVA",med:[5750,6100,6100],range:[5665,6515],origin:{"SHANGHAI":6015,"CNSHA":6015,"SHENZHEN":6100,"CNSZX":6100,"QINGDAO":5858,"CNQDG":5858,"ZHANJIANG":6480,"GUANGZHOU":6260,"CNCAN":6260}},
 CLIQQ:{label:"Iquique",source:"jhzIQ",med:[6000,6350,6350],range:[5665,6715],origin:{"SHENZHEN":5915,"CNSZX":5915,"SHANGHAI":6158,"CNSHA":6158,"GUANGZHOU":6489,"CNCAN":6489,"ZHANJIANG":6657,"FUZHOU":6496,"QINGDAO":5958,"CNQDG":5958}}
};
const portAliases={"SAN ANTONIO":"CLSAI","VALPARAISO":"CLVAP","IQUIQUE":"CLIQQ","CLIQU":"CLIQQ","ARICA":"CLARI","ANTOFAGASTA":"CLANF","MEJILLONES":"CLMJS","SAN VICENTE":"CLSVE","COQUIMBO":"CLCQQ","PUNTA ARENAS":"CLPUQ","SANTIAGO":"SCL","ARTURO MERINO BENITEZ":"SCL","SANTIAGO DE CHILE":"SCL","MIAMI":"MIA","USMIA":"MIA","LOS ANGELES":"USLAX","LAX":"USLAX","AMSTERDAM":"AMS","NLAMS":"AMS","HAMBURG":"DEHAM","HAMBURGO":"DEHAM","CALLAO":"PECLL","BUENAVENTURA":"COBUN","GUAYAQUIL":"ECGYE","CARTAGENA":"COCTG","SANTOS":"BRSSZ","BUENOS AIRES":"ARBUE","MONTEVIDEO":"UYMVD","VERACRUZ":"MXVER","MANZANILLO":"MXZLO","COLON":"PACOZ"};
function marketPort(x){
 let v=normalize(x);if(portAliases[v])return portAliases[v];
 if(/\b(FRA|FRANKFURT)\b/.test(v))return "FRA";
 if(/\b(SCL|ARTURO MERINO BENITEZ|SANTIAGO(?: DE CHILE)?)\b/.test(v))return "SCL";
 if(/\b(AMS|AMSTERDAM|SCHIPHOL)\b/.test(v))return "AMS";
 for(const [name,code] of Object.entries(portAliases))if(name.length>4&&v.includes(name))return code;
 return v;
}
const EUROPE=new Set("AT BE BG CH CY CZ DE DK EE ES FI FR GB GR HR HU IE IS IT LT LU LV MT NL NO PL PT RO SE SI SK UA".split(" "));
const ASIA=new Set("CN HK IN ID JP KR MY PH PK SG TH TW VN BD LK KH".split(" "));
const NORTH_AMERICA=new Set(["US","CA","MX"]);
const LATAM=new Set("AR BO BR CO CR CU DO EC GT HN HT JM NI PA PE PR PY SV UY VE".split(" "));
// Una observación no permite inferir dispersión: queda constante en los tres escenarios.
const pointRange=x=>[x,x,x];
const midpointRange=(a,b)=>[a,(a+b)/2,b];
function marketResult(values,ids,note,confidence="Orientativa",kind="market",basis="fixed",quantity=1,meta={}){return{values,ids,note,confidence,kind,basis,quantity,...meta}}
const gatewayCounts={CLSAI:{SHANGHAI:10,SHENZHEN:5,GUANGZHOU:4,QINGDAO:4,NINGBO:3,TIANJIN:2,ZHANJIANG:2,DALIAN:1},CLVAP:{SHANGHAI:6,SHENZHEN:3,QINGDAO:2,ZHANJIANG:1,GUANGZHOU:1},CLIQQ:{SHENZHEN:5,SHANGHAI:4,GUANGZHOU:3,ZHANJIANG:2,FUZHOU:2,QINGDAO:2}};
const gatewayAliases={CNSHA:"SHANGHAI",CNSZX:"SHENZHEN",CNCAN:"GUANGZHOU",CNQDG:"QINGDAO",CNNGB:"NINGBO",CNTSN:"TIANJIN",CNDLC:"DALIAN"};
const waymoreRoutes={CLSAI:{SHANGHAI:[[2300,3200],[3300,4300],[3400,4600]],NINGBO:[[2300,3100],[3250,4250],[3350,4500]],SHENZHEN:[[2200,3000],[3150,4150],[3300,4400]],QINGDAO:[[2400,3300],[3400,4400],[3500,4700]]},CLVAP:{SHANGHAI:[[2400,3300],[3400,4400],[3500,4700]]},CLIQQ:{SHANGHAI:[[2500,3400],[3500,4500],[3600,4800]]}};
function ownFreightHistory(s,ds){
 const op=marketPort(s.originTerminal),dp=marketPort(s.destinationTerminal),qty=units(s,defaultBasis(s.mode));
 // A historical dataset is not a quote: at least five unique comparable operations over three complete months.
 if(!s.demo&&Array.isArray(ds)&&qty!==null&&qty>0){
   const h=historyFilter({...s,historyWindow:3,historyBasis:"auto",demo:false},ds);
   if(h.summary.n>=5)return marketResult([h.summary.p25,h.summary.median,h.summary.p75].map(v=>v*qty),[],"P25 / mediana / P75 de "+h.summary.n+" observaciones aportadas, "+h.start+" a "+h.end+". Misma ruta, base, equipo y condición.","Histórico comparable","historical",h.basis,qty,{route:op+" → "+dp,method:"P25 / mediana / P75",rangeType:"Distribución de registros aportados",sample:h.summary.n});
 }
 return null;
}
function estimateFreight(s,ds){
 const own=ownFreightHistory(s,ds);if(own)return own;
 const din=reeferBudget(s,dinFreight(s));if(din)return din;
 const exact=freightReference(s,ds);if(exact)return exact;
 const from=s.shipCountry||s.originCountry,to=s.destinationCountry,qty=units(s,defaultBasis(s.mode));
 if(!Number.isFinite(qty)||qty<=0)return null;
 const provisional=(r,reason)=>r?{...r,partial:true,partialReason:reason,confidence:"Baja · referencia comparativa",note:r.note+" "+reason}:null;
 // Refrigerated equipment is treated independently of the commodity flag.
 // An unpowered dry container price is NOT an estimate of an active cold chain.
 if(to==="CL"&&s.mode==="fcl"&&!dryEquipment(s)){
   if(s.containerType==="40RH"&&ASIA.has(from)){
     return provisional(marketResult([4500,6000,7500].map(v=>v*qty),["delpaReefer"],"Rango publicado 40 pies reefer China–Chile; punto medio del intervalo.","Comparador asiático","market","container",qty,{route:"China → Chile · 40 pies reefer",method:"Rango de equipo comparable"}),"Equipo reefer comparable; no confirma puerto, High Cube ni temperatura de servicio.");
   }
   const dryType=s.containerType==="20R"?"20":"40HC";
   const general=estimateFreight({...s,load:"general",containerType:dryType,demo:true},[]);
   if(general){
     const premium=(dryType==="20"?1550:1510)*MARKET_FX.EUR;
     const reason="Modelo: flete seco de referencia + diferencia histórica reefer/dry Hapag-Lloyd (N. Europa–costa oeste de Sudamérica, abril 2024), EUR "+(dryType==="20"?"1.550":"1.510")+" por unidad. "+(EUROPE.has(from)?"Comparador del mismo corredor regional.":"Comparador de otro corredor; incertidumbre muy alta.")+" No es tarifa reefer vigente ni incluye conexión y monitoreo extraordinarios.";
     return {...general,values:general.values.map(v=>v+premium*qty),ids:[...new Set([...general.ids,"hlReefer","fxecb"])],partial:true,partialReason:reason,confidence:"Muy baja · modelo histórico de reefer",note:general.note+" "+reason,method:"Flete dry + diferencia histórica reefer",rangeType:"Sensibilidad de la base dry",evidence:[]};
   }
 }
 if(to==="CL"&&s.load==="temp"&&["fcl","lcl"].includes(s.mode)){
   const general=estimateFreight({...s,load:"general",demo:true},[]);
   return provisional(general,s.mode==="fcl"?"Flete del contenedor seco seleccionado; no incluye acondicionamiento térmico. Para control activo selecciona equipo reefer. Se requiere validación de embalaje y ruta.":"Referencia de carga consolidada general: no incluye acondicionamiento térmico ni acredita disponibilidad de LCL especializado. El presupuesto no cubre ese servicio adicional.");
 }

 if(s.mode==="air"){
   let r=null;
   if(to==="CL"){
     const proxy=EUROPE.has(from)?"NL":ASIA.has(from)?"CN":NORTH_AMERICA.has(from)?"US":null;
     if(proxy)r=freightReference({...s,originCountry:proxy,shipCountry:proxy,originTerminal:"",destinationTerminal:"SCL",load:"general",demo:true},[]);
     if(!r&&EUROPE.has(from)){
       const q=Math.max(100,qty),band=q>=1000?1.95:q>=500?2.5:q>=300?2.9:3.8;
       r=marketResult(pointRange(band*q),["acgc"],"Mínimo de simulación: 100 kg a partir del primer tramo publicado AMS–SCL.","Comparador regional","market","chargeKg",q);
     }
   }
   if(!r)r=marketResult(pointRange(3.5*qty),["xenetaGlobal"],"Tarifa spot media mundial de noviembre 2026 × peso facturable. Sin rango publicado.","Comparador mundial","market","chargeKg",qty);
   return provisional(r,"No se dispone de una tarifa de la ruta elegida. Se aplica un comparador "+(r.ids.includes("xenetaGlobal")?"mundial":"del corredor regional hacia Santiago")+" para presupuesto preliminar.");
 }
 if(to==="CL"&&s.load==="general"&&s.mode==="lcl"){
   const q=Math.max(1,qty);
   if(EUROPE.has(from))return provisional(marketResult(midpointRange(958/5,1097/5).map(v=>v*q),["flexDE"],"Referencias de 5 W/M Hamburgo–Valparaíso; normalizadas por W/M y mínimo supuesto 1. Vigencia vencida, sin descuento comercial.","Comparador","market","wm",q,{route:"Hamburgo → Valparaíso (comparador)"}),"Referencia europea histórica, no tarifa de la ruta ni del volumen exactos.");
   if(NORTH_AMERICA.has(from))return provisional(marketResult([625,665,806].map(v=>v/2*q),["abUS"],"Normalización por W/M de tres ejemplos de 2 m³. Base Los Angeles; mínimos y escala suponen 1 W/M.","Comparador","market","wm",q,{route:"Miami / Los Angeles / Houston → Santiago vía puerto"}),"Comparación por gateways de Estados Unidos; no garantiza cobertura de terminales ni tarifa lineal.");
   if(ASIA.has(from))return provisional(freightReference({...s,originCountry:"CN",shipCountry:"CN",originTerminal:"",destinationTerminal:"CLSAI",demo:true},[]),"Se usa el corredor China–Chile como referencia regional de Asia, no cotización del país elegido.");
   if(from==="PE"&&q<=15){
     const port=marketPort(s.destinationTerminal),rate=port==="CLIQQ"?180:100,min=port==="CLIQQ"?250:100;
     return provisional(marketResult(pointRange(Math.max(min,q*rate)+15),["chamana"],"Tarifario LCL Perú–"+(port==="CLIQQ"?"Iquique":"San Antonio")+"; USD "+rate+"/W/M, mínimo USD "+min+", ASF USD 15 supuesto por operación.","Comparador","market","wm",q,{route:"Perú → "+(port==="CLIQQ"?"Iquique":"San Antonio")}),"Tarifa publicada sin vigencia confirmada; máximo 15 W/M en el tarifario.");
   }
   if(LATAM.has(from))return provisional(marketResult(pointRange(1296/5*q),["flexBR"],"Ejemplo histórico LCL Río de Janeiro a Chile: USD 1.296 por 5 W/M; supuesta normalización lineal con mínimo 1 W/M.","Comparador regional","market","wm",q,{route:"Río de Janeiro → Chile (comparador)"}),"Referencia sudamericana histórica; el puerto y volumen pueden diferir.");
   // No worldwide LCL rate is claimed: use disparate public Chile-bound examples only
   // when no origin-region comparator exists; base is the European normalized point.
   return provisional(marketResult([60,205.5,403].map(v=>v*q),["waymore","flexDE","abUS"],"Comparadores LCL hacia Chile: USD 60/W/M extremo publicado Asia, USD 205,5/W/M promedio de dos referencias europeas, USD 403/W/M Houston (USD 806 / 2). Mínimo supuesto 1 W/M.","Comparador multirregional","market","wm",q,{route:"Asia / Europa / Estados Unidos → Chile",method:"Comparación de referencias dispares",rangeType:"Rango de referencias, no percentiles"}),"Sin referencia de la región seleccionada. Presupuesto preliminar con comparadores multirregionales; incertidumbre muy alta.");
 }
 if(to==="CL"&&s.load==="general"&&s.mode==="fcl"&&dryEquipment(s)){
   const proxy=EUROPE.has(from)?"DE":ASIA.has(from)?"CN":NORTH_AMERICA.has(from)?"US":null;
   if(proxy){
     const origin=proxy==="US"?(s.containerType==="40HC"?"USLAX":"MIA"):"";
     const r=freightReference({...s,originCountry:proxy,shipCountry:proxy,originTerminal:origin,destinationTerminal:"CLSAI",demo:true},[]);
     if(r)return provisional(r,"Referencia del corredor "+(proxy==="DE"?"Alemania":proxy==="CN"?"China":"Estados Unidos")+"–San Antonio para el mismo equipo; no tarifa del puerto seleccionado.");
   }
   if(LATAM.has(from)){
     return provisional(marketResult(pointRange((s.containerType==="20"?1589:1864)*qty),["moverBR"],"Estimación Santos–San Antonio para contenedor de "+(s.containerType==="20"?"20":"40")+" pies.","Comparador sudamericano","market","container",qty,{route:"Santos → San Antonio (comparador)"}),"Referencia sudamericana de mayo; si el origen no es Brasil, se utiliza únicamente como aproximación regional. No distingue 40HC.");
   }
   const [low,high]=s.containerType==="20"?[2000,2500]:[3000,3500];
   return provisional(marketResult(midpointRange(low,high).map(v=>v*qty),["interwf"],"Rango de planificación publicado para FCL a Chile; base punto medio, tamaño de equipo "+(s.containerType==="20"?"20":"40")+" pies.","Comparador general","market","container",qty,{route:"Importación FCL a Chile (origen no especificado)",method:"Rango comercial genérico",rangeType:"Rango publicado"}),"Sin referencia por región: estimación amplia a Chile, no tarifa de la ruta. No distingue 40HC.");
 }
 return null;
}
function dryEquipment(s){return ["20","40","40HC"].includes(s.containerType)}
function freightReference(s,ds){
 const from=s.shipCountry||s.originCountry,to=s.destinationCountry,op=marketPort(s.originTerminal),dp=marketPort(s.destinationTerminal);
 const qty=units(s,defaultBasis(s.mode));
 if(qty===null||qty<=0)return null;
 // Apply the historical IATA Economics 25–60% premium as an explicit model,
 // not as a quoted rate or a current route-specific surcharge.
 if(s.load==="temp"&&s.mode==="air"){
   const general=estimateFreight({...s,load:"general",demo:true},[]);
   if(general)return {...general,values:general.values.map((v,k)=>v*[1.25,1.425,1.60][k]),ids:[...general.ids,"iataPharma"],partial:true,partialReason:"Recargo histórico medio IATA (2017) para CRT/COL/ACT; el punto medio de 42,5% es un supuesto de simulación. "+(general.partialReason||"No es tarifa térmica cotizada."),confidence:"Baja · modelo de carga térmica",note:general.note+" Prima térmica: +25% / +42,5% / +60% sobre el flete de referencia. No incluye embalaje calificado, registradores ni contenedores activos.",method:"Flete base × prima histórica",rangeType:"Sensibilidad con rango histórico"};
 }
 if(s.mode==="fcl"&&s.containerType==="40RH"&&from==="CN"&&to==="CL"){
   return marketResult([4500,6000,7500].map(v=>v*qty),["delpaReefer"],"Rango publicado 40 reefer China–Chile; punto medio USD 6.000. Se asume comparabilidad con 40 RH; no confirma High Cube, temperatura ni puerto.","Baja · equipo aproximado","market","container",qty,{route:"China → Chile (40 pies reefer)",partial:true,partialReason:"Referencia indicativa para reefer de 40 pies; no cotiza equipo HC ni régimen térmico específico."});
 }
 if(s.load!=="general")return null;
 if(s.mode==="fcl"){
   const eq=["20","40","40HC"].indexOf(s.containerType);if(eq<0)return null;
   const multiply=(v,ids,note,confidence="Orientativa",meta={})=>marketResult(v.map(x=>x*qty),ids,note,confidence,"market","container",qty,meta);
   if(from==="CN"&&to==="CL"&&(!dp||cnChilePorts[dp])){
      const portKey=dp||"CLSAI",port=cnChilePorts[portKey],gw=gatewayAliases[op]||op;
      const earlier=waymoreRoutes[portKey]?.[gw]?.[eq],later=eq===2?port.origin[gw]:null,n=gatewayCounts[portKey]?.[gw];
      const route=gw?gw+" → "+port.label:"China (varios puertos) → "+port.label;
      const assumed=dp?"":" Puerto de destino de referencia: "+port.label+".";
      if(op&&!earlier&&!later)return null;
      if(later&&earlier){
        // No promediar observaciones de fechas y metodología diferentes.
        const values=[Math.min(earlier[0],later),later,Math.max(earlier[1],later)];
        const evidence=[{title:"Waymore · rango de planificación noviembre 2026",value:"USD "+fmt(earlier[0],0)+"–"+fmt(earlier[1],0)+" / contenedor",detail:"Rango comercial; muestra de operaciones no publicada."},{title:"JHZ · mediana 01/12/2026",value:"USD "+fmt(later,0)+" / contenedor",detail:n+" cotizaciones publicadas para "+route+" (no transacciones realizadas)."}];
        return multiply(values,["waymore",port.source],"Referencia base: mediana más reciente de la misma ruta/equipo; los extremos comparan ambas publicaciones sin promediarlas. Alto igual a base si no hay otro valor mayor comparable. No es un intervalo predictivo."+assumed,"Ruta y equipo identificados · discrepancia entre fuentes",{route,evidence,method:"Mediana publicada más reciente",rangeType:"Comparación entre publicaciones",sample:n});
      }
      if(later)return multiply(pointRange(later),[port.source],"Mediana específica 40HQ de "+route+" ("+n+" cotizaciones). La fuente no publica extremos para este puerto de embarque: se repite el valor, no se usa el máximo de otros puertos."+assumed,"Ruta y equipo identificados",{route,method:"Mediana publicada; sin rango específico",sample:n,rangeType:"Punto único",evidence:[{title:"JHZ · 01/12/2026",value:"USD "+fmt(later,0)+" / contenedor",detail:n+" cotizaciones para la ruta; no pagos realizados."}]});
      if(earlier)return multiply(midpointRange(...earlier),["waymore"],"Rango de planificación de noviembre para "+route+"; base = punto medio (no mediana)."+assumed,"Ruta y equipo identificados · rango comercial",{route,method:"Punto medio de rango publicado",rangeType:"Rango de planificación",evidence:[{title:"Waymore · noviembre 2026",value:"USD "+fmt(earlier[0],0)+"–"+fmt(earlier[1],0)+" / contenedor",detail:"No informa número de operaciones."}]});
      const base=port.med[eq],range=eq===2?port.range:null,values=range?[Math.min(range[0],base),base,Math.max(range[1],base)]:pointRange(base);
      return multiply(values,[port.source],"Mediana de varios puertos chinos; no representa una salida específica. "+(range?"Extremos publicados de 40HQ para la muestra conjunta, no percentiles.":"Sin rango por equipo publicado; valor fijo.")+assumed,"Referencia agregada · origen no especificado",{route,method:"Mediana agregada",rangeType:range?"Extremos agregados":"Punto único",evidence:[{title:"JHZ · 01/12/2026",value:"USD "+fmt(base,0)+" / contenedor",detail:"Muestra por equipo de todos los gateways del catálogo; no equivale a una ruta exacta."}]});

   }
   if(from==="US"&&(!op||op==="MIA")&&eq<2){
      const lanes={CL:{CLSAI:[1660,2050],CLVAP:[1660,2050],CLSVE:[1800,2050],CLARI:[1700,1950],CLIQQ:[2100,2350],CLANF:[2857,3994]},PE:{PECLL:[1570,2050]},CO:{COBUN:[1820,2305],COCTG:[1175,1475]},EC:{ECGYE:[1480,2185]},BR:{BRSSZ:[1250,1500]},AR:{ARBUE:[1275,1525]},UY:{UYMVD:[1307,1800]},MX:{MXVER:[1989,2773],MXZLO:[3205,5900]},PA:{PACOZ:[1502,1815]}};
      const lane=lanes[to],port=dp||Object.keys(lane||{})[0],r=lane?.[port];
      if(r)return multiply(pointRange(r[eq===0?0:1]+(eq===0?285:380)),["miami"],"Miami → "+port+", flete base + BAF. Sin rango publicado; valor fijo. No cotización actual."+(!op?" Se asume Miami.":"")+(!dp?" Puerto de llegada de referencia.":""));
   }
   if(from==="US"&&op==="USLAX"&&to==="CL"&&(!dp||dp==="CLSAI")&&eq===2)return multiply(pointRange(1824),["warp"],"Los Angeles–San Antonio, flete y recargo combustible separado de otros cargos; Una sola observación; valor fijo.");
   if(from==="IN"&&to==="CL"&&["","CHENNAI","INMAA"].includes(op)&&((dp==="CLVAP"&&eq===0)||((!dp||dp==="CLSAI")&&eq===1))){
      const amt=eq===0?7288:4790,port=eq===0?"Valparaíso":"San Antonio";
      return multiply(pointRange(amt),["navoIN"],"Referencia publicada Chennai → "+port+"; valor puntual, sin recargos locales ni oferta firme."+(!op?" Se usa Chennai como terminal de referencia.":"")+(!dp?" Se usa San Antonio.":""),"Ruta y equipo referenciales",{route:"Chennai → "+port,method:"Referencia comercial puntual",rangeType:"Punto único"});
   }
   if(from==="IN"&&to==="CL"&&(!dp||dp==="CLSAI")&&eq<2){
      let low=eq===0?4300:4250,high=8500;
      return multiply(midpointRange(low,high),["cma1","cma2"],"San Antonio: tarifas FAK de julio/agosto de 2026, punto medio no es tarifa spot actual. Recargos distintos de bunker no incluidos.","Baja · histórica");
   }
   if(from==="IN"&&["PE","CO","EC","DO","JM","PA"].includes(to)&&eq<2){
      const list={PE:["PECLL",8500,8500],CO:["COBUN",8500,8500],EC:["ECGYE",8500,8500],DO:["Caucedo",9250,9050],JM:["Kingston",9350,9450],PA:["Manzanillo",8950,8900]},r=list[to];
      if(!dp||dp===marketPort(r[0]))return multiply(pointRange(r[eq===0?1:2]),["cma2"],"FAK agosto 2026, destino "+r[0]+". Sin rango publicado; valor fijo. Cargos de terminal y otros recargos aparte.","Baja · histórica");
   }
   if(to==="CL"&&from==="DE"&&(!dp||dp==="CLSAI")&&(!op||op==="DEHAM")){
      return multiply(pointRange([1394,1673,1802][eq]),["fw"],"Referencia país Alemania–Chile, no puerto exacto ni vigencia contractual. Sin rango publicado; valor fijo.","Baja · fecha de tarifa no publicada");
   }
   if(to==="CL"&&["BE","ES","FR","PT","IT","DE"].includes(from)&&eq<2){
      const amounts={BE:[2500,3500],ES:[2500,3500],FR:[2500,3500],PT:[2500,3500],IT:[3250,4500],CH:[4000,4500],DE:[2500,3500],GB:[null,null]};
      const a=amounts[from][eq===0?0:1];if(a!==null)return multiply(pointRange(a*MARKET_FX.EUR),["br","fxecb"],"Referencia por país a Chile, convertida EUR→USD, sin confirmar puerto/equipo exacto. Sin rango publicado; valor fijo.","Baja · indicativa");
   }
 }
 if(from==="CN"&&to==="CL"&&s.mode==="lcl"&&(!dp||["CLSAI","CLVAP","CLIQQ"].includes(dp))){
   return marketResult([60,127.5,190].map(v=>v*Math.max(1,qty)),["waymore","linfon","suaid"],"Base marítima por W/M, mínimo supuesto 1 W/M. Extremos de distintas referencias (Chile/Sudamérica) y punto medio de Linfon; no percentiles.","Orientativa","market","wm",Math.max(1,qty));
 }
 if(s.mode==="air"&&to==="CL"&&(!dp||dp==="SCL")){
   if(from==="CN")return marketResult([5.5,7.25,12].map(v=>v*qty),["linfon","suaid"],"Referencias China–Santiago por kg cobrable; base punto medio de Linfon. No estima mínimo ni recargos no publicados.","Orientativa","market","chargeKg",qty);
   if(from==="US"){
      const band=qty>=1000?3.25:qty>=500?3.55:qty>=300?3.85:qty>=100?4.3:4.8;
      if(qty<45)return null;
      return marketResult(pointRange((band+1)*qty),["cargonaija"],"EE.UU.–Chile: ejemplo por tramo de peso más combustible y seguridad ilustrativos USD 1/kg; sin rango publicado; valor fijo. No confirma aeropuerto de salida.","Baja · orientativa","market","chargeKg",qty);
   }
   if(from==="DE"&&(!op||["FRA","FRANKFURT","FRANKFURT AM MAIN"].includes(op))&&qty>=100){
     const band=qty>=1000?1.95:qty>=500?2.5:qty>=300?2.9:3.8;
     return marketResult(pointRange(band*qty),["acgc"],"Referencia AMS→SCL (Países Bajos), por tramo de kg cobrables. No hay tarifa publicada FRA→SCL en esta base; AMS se muestra solo como comparador regional y no confirma el aeropuerto de salida.","Provisional · corredor europeo","market","chargeKg",qty,{route:"Amsterdam (AMS) → Santiago (SCL), comparador de Frankfurt",method:"Referencia regional por peso cobrable",rangeType:"Punto único",partial:true,partialReason:"Es una aproximación regional AMS–SCL a la ruta Alemania–Chile, no una tarifa FRA–SCL."});
   }
   if(from==="NL"&&(!op||op==="AMS")&&qty>=100){
     const band=qty>=1000?1.95:qty>=500?2.5:qty>=300?2.9:3.8;
     return marketResult(pointRange(band*qty),["acgc"],"AMS→SCL, por tramo de kg; referencia sin fecha de tarifa ni rango publicado; valor fijo.","Baja · orientativa","market","chargeKg",qty);
   }
 }
 return null;
}
function marketLocal(s,id,preCif,scenario){
 if(id==="insurance"){const din=dinInsurance(s,preCif,scenario);if(din)return din;}
 const exact=localReference(s,id,preCif,scenario);if(exact)return exact;
 const from=s.shipCountry||s.originCountry,to=s.destinationCountry;
 const ref=(r,reason)=>r?{...r,partial:true,partialReason:reason,confidence:"Baja · referencia de servicio comparable",note:r.note+" "+reason}:null;
 if(id==="export"&&["air","fcl","lcl"].includes(s.mode)){
   let proxy=ASIA.has(from)?"CN":NORTH_AMERICA.has(from)?"US":"DE";
   const mode=proxy==="CN"?"fcl":proxy==="US"?"fcl":s.mode;
   const p={...s,shipCountry:proxy,originCountry:proxy,originTerminal:"",mode,load:"general"};
   const base=localReference(p,id,null,scenario)||localReference({...p,shipCountry:"DE",originCountry:"DE"},id,null,scenario);
   return ref(base,"Referencia publicada de un servicio de declaración básica en otro mercado; costo real según país, agente y documentos.");
 }
 if(id==="originTerminal"){
   if(s.mode==="air"){
     const r=localReference({...s,shipCountry:"DE",originCountry:"DE",originTerminal:"FRA"},id,null,scenario);
     return ref(r,"Tarifario Lufthansa Frankfurt usado como comparador de manipulación, no como tarifa del terminal real.");
   }
   if(["fcl","lcl"].includes(s.mode)){
     const proxy=s.mode==="fcl"&&!dryEquipment(s)?(s.containerType==="20R"?"20":"40HC"):s.containerType;
     const r=localReference({...s,shipCountry:"CN",originCountry:"CN",originTerminal:"",containerType:proxy,load:"general"},id,null,scenario);
     return ref(r,"Tarifas portuarias chinas de equipo seco usadas como comparador de servicios; no son precios del puerto seleccionado ni incluyen recargos de reefer.");
   }
 }
 if(id==="destTerminal"&&to==="CL"){
   if(s.mode==="lcl"&&s.load==="temp"){
     return ref(localReference({...s,load:"general"},id,null,scenario),"Desconsolidación estándar, no incluye almacenamiento ni servicios térmicos especializados.");
   }
   const r=localReference({...s,destinationTerminal:s.mode==="air"?"SCL":"CLSAI"},id,null,scenario);
   return ref(r,"Terminal chileno de referencia; no confirma el cargo del terminal seleccionado.");
 }
 return null;
}
function localReference(s,id,preCif,scenario){
 const from=s.shipCountry||s.originCountry,to=s.destinationCountry,op=marketPort(s.originTerminal),dp=marketPort(s.destinationTerminal),qty=Number(s.containers),dry=["20","40","40HC"].includes(s.containerType),vol=Number(s.volume),w=units(s,"wm"),kg=units(s,"grossKg");
 const make=(values,ids,note,confidence="Orientativa",kind="market")=>marketResult(values,ids,note,confidence,kind);
 // Compact audit metadata; actual arithmetic stays in the existing estimation branches.
 const audit=(est,criterion,formula)=>({...est,calculation:{criterion,formula}});
 const f=(v,d=2)=>fmt(v,d),usdN=v=>"USD "+f(v),eurN=v=>"EUR "+f(v);
 if(id==="export"){
   if(from==="DE"&&["air","fcl","lcl","road","courier"].includes(s.mode)){
      const values=[40,45,45].map(v=>v*MARKET_FX.EUR);
      return audit(make(values,["zoll24","zollflix","fxecb"],"Una declaración de exportación con una posición arancelaria; referencia neta de EUR 40/45 por operación, base EUR 45 de servicio individual. Sin inspecciones ni posiciones extra.","Tarifas de servicio publicadas"),"Declaración por operación",eurN([40,45,45][scenario])+" × "+f(MARKET_FX.EUR,6)+" USD/EUR");
   }
   if(from==="CN"&&["fcl","lcl"].includes(s.mode)&&s.load==="general")return audit(make([50,100,150],["sino"],"Despacho de exportación por operación."),"Declaración por operación",usdN([50,100,150][scenario])+" × 1 operación");
   if(from==="US"&&s.mode==="fcl"&&(!op||op==="MIA")&&invoice(s)>2500)return audit(make(pointRange(50),["miami"],"Declaración de exportación publicada para valor > USD 2.500; sin rango publicado; valor fijo."),"Declaración por operación","USD 50 × 1 operación");
 }
 if(id==="originTerminal"){
   if(from==="DE"&&s.mode==="air"&&kg!==null&&kg>0&&(!op||["FRA","FRANKFURT","FRANKFURT AM MAIN"].includes(op))){
     const thc=Math.min(150,Math.max(20,.04*kg));
     if(s.load==="temp"){
       const pallet=.06*kg,loose=Math.max(50,.15*kg);
       return audit(make([thc+pallet,thc+(pallet+loose)/2,thc+loose].map(x=>x*MARKET_FX.EUR),["lhf","fxecb"],"Frankfurt: THC EUR 0,04/kg real, mínimo 20 y máximo 150. Armado ULD cuando aplica: pallet EUR 0,06/kg o suelto EUR 0,15/kg (mín. 50); base punto medio de ambas alternativas. No incluye preacondicionamiento de contenedor activo ni servicios térmicos adicionales.","Tarifa de operador · supuestos de manipulación","official"),"THC + armado ULD (EUR)","THC "+f(thc)+" (0,04 × "+f(kg)+" kg; mín. 20, máx. 150)\n+ ULD "+["0,06 × "+f(kg)+" kg","("+f(pallet)+" + "+f(loose)+") / 2","máx.(50; 0,15 × "+f(kg)+" kg)"][scenario]+"\nTotal × "+f(MARKET_FX.EUR,6)+" USD/EUR");
     }
     return audit(make(pointRange(thc*MARKET_FX.EUR),["lhf","fxecb"],"Frankfurt: THC EUR 0,04/kg real; mínimo EUR 20 contado y máximo 150. No agrega retiro terrestre ni servicios adicionales.","Tarifa de operador · alcance limitado","official"),"THC por kg (EUR)","0,04 × "+f(kg)+" kg\nMín. 20 / máx. 150\n"+eurN(thc)+" × "+f(MARKET_FX.EUR,6)+" USD/EUR");
   }
   if(from==="CN"&&s.mode==="fcl"&&dry&&s.load==="general"&&qty>0){
      const thc=s.containerType==="20"?[120,185,250]:[180,265,350];
      return audit(make(thc.map((v,k)=>v*qty+[30,52.5,75][k]),["sino"],"THC por equipo + documentación una vez por operación; no incluye despacho de exportación."),"THC + documentos",usdN(thc[scenario])+" × "+f(qty)+" cont.\n+ "+usdN([30,52.5,75][scenario])+" documentos");
   }
   if(from==="CN"&&s.mode==="lcl"&&nonneg(s.volume)&&vol>0&&s.load==="general")return audit(make([65,87.5,110].map((v,k)=>v*vol+[30,52.5,75][k]),["sino"],"THC + consolidación por m³ + documentación por operación; se excluye recogida."),"THC + consolidación + documentos",usdN([65,87.5,110][scenario])+" × "+f(vol)+" m³\n+ "+usdN([30,52.5,75][scenario])+" documentos");
   if(from==="US"&&s.mode==="fcl"&&(!op||op==="MIA")&&qty>0)return audit(make(pointRange(50+10*qty),["miami"],"Documentación BL + wharfage (supuesto por contenedor); otros servicios no estimados.","Baja · alcance limitado"),"Documentación + manipulación","USD 50 BL\n+ USD 10 × "+f(qty)+" cont.");
   if(from==="US"&&s.mode==="air"&&s.load==="general")return audit(make(pointRange(50),["cargonaija"],"Ejemplo handling / documentación, sin rango publicado; valor fijo.","Baja · orientativa"),"Manipulación + documentos","USD 50 × 1 operación");
 }
 if(id==="insurance"&&preCif!==null&&["general","temp"].includes(s.load)&&["air","fcl","lcl"].includes(s.mode)){
   // Premium r * 110% * (value pre-insurance + premium): solve without double counting.
   const r=[.004,.007,.01][scenario]*1.1,prima=preCif*r/(1-r),amt=Math.max(prima,MIN_INSURANCE_USD);
   const est=audit(make([amt,amt,amt],["insurance"],"Prima referencial ICC A "+f([.4,.7,1][scenario],1)+"% sobre 110% de la base CIF estimada (cálculo algebraico); no certifica cobertura."+(prima<MIN_INSURANCE_USD?" Se aplica prima mínima de USD "+f(MIN_INSURANCE_USD,0)+" (supuesto del simulador).":"")),"Prima ICC A con mínimo","Máx. (USD "+f(MIN_INSURANCE_USD,0)+"; "+usdN(preCif)+" × "+f(r,5)+" / (1 − "+f(r,5)+"))"+(prima<MIN_INSURANCE_USD?"\nMínimo aplicado":""));
   if(s.load==="temp")return {...est,partial:true,partialReason:"Seguro estándar de carga como base; no se ha valorado una cobertura específica por desviaciones de temperatura.",confidence:"Provisional · seguro estándar",note:est.note+" No confirma cobertura térmica."};
   return est;
 }
 if(id==="destTerminal"&&to==="CL"){
   if(s.mode==="fcl"&&qty>0){
     const port=dp||"CLSAI",reefer=!dry;
     const base=({CLSAI:reefer?300:175,CLVAP:reefer?300:175,CLSVE:reefer?300:175,CLCQQ:reefer?300:175,CLPUQ:reefer?300:175,CLARI:reefer?300:260,CLIQQ:reefer?300:270,CLMJS:395,CLANF:435})[port];
     if(base!==undefined){
       const special=["CLARI","CLIQQ"].includes(port),small=["CLSAI","CLVAP","CLSVE","CLCQQ","CLPUQ"].includes(port);
       const oocl=special?(s.containerType==="20"||s.containerType==="20R"?160:230):small?(reefer?(s.containerType==="20R"?100:150):s.containerType==="20"?90:100):null;
       // OOCL excludes some US-related services; omit as comparison there.
       const low=oocl===null||from==="US"?base:Math.min(oocl,base);
       return audit(make([low*qty,base*qty,base*qty],oocl!==null&&from!=="US"?["maersk","oocl"]:["maersk"],"THD/DHC de naviera por contenedor. "+(!dp?"Se asume San Antonio. ":"")+"Base Maersk; bajo OOCL cuando comparable. No se multiplica por un margen artificial. No incluye almacenaje, inspecciones ni gastos extraordinarios.","Tarifa de operador · alcance limitado","official"),"THD/DHC por equipo",usdN([low,base,base][scenario])+" × "+f(qty)+" cont.");
     }
   }
   if(s.mode==="lcl"&&w!==null&&w>0&&s.load==="general")return audit(make([70*Math.max(1,w)+65,110*Math.max(1.5,w)+92.5,150*Math.max(2,w)+120],["hen"],"Handling LCL + transferencia portuaria + documentos; mínimos W/M asumidos según rango publicado. No incluye almacenaje extraportuario variable."),"Handling + documentos",usdN([70,110,150][scenario])+" × "+f(Math.max([1,1.5,2][scenario],w))+" W/M\n(mín. "+f([1,1.5,2][scenario])+")\n+ "+usdN([65,92.5,120][scenario])+" documentos");
   if(s.mode==="air"&&kg!==null&&kg>0&&s.load==="temp"&&(!dp||dp==="SCL")){
      const amount=39.42+(kg<=25?20.62:kg<=125?27.32:Math.ceil(kg/125)*16.38);
      // The published tariff shows zero ordinary storage for days 0–3; the
      // temperature surcharge uses assumed one/two/three days, not a price sensitivity.
      return {...audit(make([1,2,3].map(days=>(amount+Math.max(39,.037*kg*days))*1.19),["aero"],"Aerosan 2026: USD 39,42 documentación + movilización por tramo de peso. Bodega 15–25 °C: USD 0,037/kg/día + 16% del almacenaje (USD 0 en primeros 3 días), mínimo USD 39 por guía. Bajo/base/alto = 1/2/3 días de manejo ordinario; una guía. No incluye inspecciones, demoras ni retiro terrestre. IVA 19% incluido en el importe bruto.","Tarifa de operador · supuestos 1–3 días","official"),"Documentos + manipulación + térmico (neto)","USD 39,42 doc.\n+ "+usdN(amount-39.42)+" movilización\n+ máx.(39; 0,037 × "+f(kg)+" kg × "+(scenario+1)+" d)"),localVatRate:19};
   }
   if(s.mode==="air"&&kg!==null&&kg>0&&s.load==="general"&&(!dp||dp==="SCL")){
      const amount=39.42+(kg<=25?20.62:kg<=125?27.32:Math.ceil(kg/125)*16.38);
      return {...audit(make(pointRange(amount*1.19),["aero"],"Tarifa 2026, una guía y recepción/retiro en 0–3 días. Fórmula por peso; sin rango publicado; valor fijo. Sin almacenaje adicional; vigencia no renovada. IVA 19% incluido en el importe bruto.","Tarifa de operador · alcance limitado","official"),"Documentos + movilización (neto)","USD 39,42 doc.\n+ "+(kg>125?"USD 16,38 × "+Math.ceil(kg/125)+" tramos":usdN(amount-39.42)+" tramo peso")),localVatRate:19};
   }
 }
 if(id==="broker"&&to==="CL"&&preCif!==null){
   const fee=Math.max([100,250,400][scenario],preCif*[.005,.01,.015][scenario]);
   return {...make([fee*1.19,fee*1.19,fee*1.19],["broker","sii"],"Mayor entre mínimo supuesto USD "+[100,250,400][scenario]+" y "+f([.5,1,1.5][scenario],1)+"% CIF; IVA 19% incluido como supuesto de honorario gravado."),localVatRate:19};
 }
 return null;
}

/* Historical benchmarks are observations, never synthetic tariff estimates.
   The WCI observation is the last published weekly reading of each month;
   Xeneta observations are the worldwide monthly spot values at publication. */
const HIST_WCI_URL="https://importpanel.pl/en/freight-rates-from-china/";
const HIST_WCI_PRIMARY="https://www.drewry.co.uk/supply-chain-expertise/world-container-index-assessed-by-drewry";
const HIST_AIR=[
 ["2025-12",2.83,"https://www.supplychaindive.com/news/air-cargo-contract-behavior-shifts-rates-ecommerce-xeneta/809284/",null],
 ["2026-01",2.56,"https://www.xeneta.com/news/early-lunar-new-year-flatters-to-deceive-as-global-air-cargo-volumes-rise-7-in-january-but-chinas-e-commerce-exports-down-for-first-time-since-2022",null],
 ["2026-02",2.58,"https://www.xeneta.com/news/middle-east-conflict-is-the-latest-macro-event-testing-the-global-air-logistics-market",62],
 ["2026-03",2.86,"https://www.xeneta.com/news/supply-will-recover-but-air-freights-resilience-will-be-tested-if-middle-east-conflict-endures",null],
 ["2026-04",3.34,"https://www.xeneta.com/news/global-air-cargo-spot-rates-hit-a-three-year-high-in-april-but-market-fundamentals-will-calm-costs-for-shippers",null],
 ["2026-05",3.40,"https://www.xeneta.com/news/global-air-cargo-spot-rates-jump-41-in-may-but-some-relief-may-be-on-the-way-for-shippers",null],
 ["2026-06",3.40,"https://www.stattimes.com/air-cargo/ai-chip-shipments-lift-global-air-cargo-demand-by-7-in-june-1359705",null],
 ["2026-07",3.12,"https://www.xeneta.com/news/little-appetite-for-peak-season-charters-signals-a-weaker-air-cargo-market-over-rest-of-2026",61],
 ["2026-08",3.13,"https://www.xeneta.com/news/cut-out-the-noise-and-appreciate-air-cargo-s-stability-as-demand-grows-6-year-on-year-in-august",61],
 ["2026-09",3.10,"https://www.xeneta.com/news/shippers-seek-airfreight-rates-floating-mechanisms-before-committing-to-long-term-capacity-as-demand-grows-6-year-on-year-in-september",62],
 ["2026-10",3.11,"https://www.xeneta.com/downloads/db318cbc49c555f6809ea8faf42da0892d45f53d.pdf",63],
 ["2026-11",3.50,"https://www.xeneta.com/news/is-lower-global-airfreight-growth-in-november-the-first-sign-of-a-weakening-market",63]
].map(([month,value,url,load])=>({month,value,url,load}));
const HIST_WCI=[
 ["2025-12-25",2213],["2026-01-29",2107],["2026-02-26",1899],["2026-03-26",2279],
 ["2026-04-30",2216],["2026-05-28",2800],["2026-06-25",4166],["2026-07-30",4255],
 ["2026-08-27",4473],["2026-09-24",4468],["2026-10-29",4429],["2026-11-26",4032]
].map(([date,value])=>({month:date.slice(0,7),date,value,url:HIST_WCI_URL}));
const CAPACITY_OCEAN={from:"2026-12-21",to:"2027-01-24",issued:"2026-12-18",value:7,url:"https://www.drewry.co.uk/supply-chain-advisors/cancelled-sailings-tracker"};
const CAPACITY_BOOKING={air:"https://www.lufthansa-cargo.com/en/ebooking-info",sea:"https://www.maersk.com/support/faqs/how-can-i-check-if-a-vessel-has-space"};
