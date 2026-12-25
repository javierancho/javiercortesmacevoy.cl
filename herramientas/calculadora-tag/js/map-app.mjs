import {parsePlaces,parseRoute,matchCandidates,matchAvoCandidates,civilDuration,returnDeparture,googleMapsUrl} from "./route-core.mjs?v=20261225-10";
import {fuelCost,passTime,quoteCandidate,directionHint,ambiguousCandidates} from "./cost-core.mjs?v=20261225-10";
import {mapPointKey,portalNumbering,avoMapPoints,mapState} from "./portal-labels.mjs?v=20261225-10";
import {interpretLocation,searchQueries,recoverPlusCode,postalArea} from "./location-core.mjs?v=20261225-08";
import {offsetRoutePixels,routeArrows} from "./route-visuals.mjs?v=20261225-08";
const $=id=>document.getElementById(id);
const messages={
es:{
back:"← Volver a herramientas",status:"Versión beta",title:"Calculadora de TAG y peajes",intro:"Ingresa el origen y destino para simular tu recorrido.",locations:"ubicaciones disponibles",plan:"Planifica tu viaje",planHint:"Escribe la calle, número y comuna, o un lugar conocido de Chile.",clear:"Limpiar",origin:"Dirección de inicio",destination:"Dirección de destino",originPlaceholder:"Ej.: Plaza de Armas, Santiago",destinationPlaceholder:"Ej.: Aeropuerto de Santiago, Pudahuel",searchAddress:"Buscar",departure:"Salida",arrival:"Llegada (opcional)",date:"Fecha",time:"Hora",simulate:"Simular ruta",openGoogle:"Comparar en Google Maps",privacy:"Prueba de uso ocasional: al buscar, las direcciones se envían a Photon; al simular, las coordenadas se envían a OSRM. No se guardan en este sitio. No hay tráfico en tiempo real.",map:"Mapa del recorrido",mapHint:"La ruta vial se dibujará automáticamente al simular.",fit:"Centrar mapa",loading:"Cargando mapa…",selected:"Punto de cobro cercano a la ruta",other:"Otros puntos de cobro",fixMap:"Corregir mapa",route:"Resultados de la simulación",distance:"Distancia",duration:"Duración estimada",originShort:"Origen",destinationShort:"Destino",notSelected:"Sin definir",emptyRoute:"Simula una ruta para identificar pórticos cercanos.",noCandidates:"No se encontraron coincidencias en el catálogo actual. Esto no significa que el viaje esté libre de peajes.",crossings:"coincidencias geográficas",routeNote:"Los pórticos a 45 m o menos del trayecto son candidatos, no cruces confirmados. Pueden existir coincidencias en vías paralelas, duplicados por sentido o pórticos faltantes.",pending:"Calcular costo (pendiente)",costNote:"Las tarifas y los sentidos de circulación aún requieren validación.",inventory:"Catálogo y cobertura de pórticos",search:"Buscar pórtico",placeholder:"Código, autopista o tramo",concession:"Concesión",all:"Todas",loadingData:"Cargando datos geográficos…",point:"Punto / tramo",direction:"Sentido",match:"Vínculo tarifario",actions:"Acciones",coverageTitle:"Cobertura por concesión y datos pendientes",coverageNote:"Las asociaciones no constituyen una validación del cobro.",unlinked:"ubicaciones sin tarifa vinculada",pendingIntegration:"integración tarifaria pendiente",notes:"Observaciones de cobertura",candidate:"Candidato",unmatched:"Pendiente",locate:"Ver",mapUnavailable:"No se pudo cargar el mapa; puedes consultar el resultado y catálogo.",tileUnavailable:"El mapa base no se pudo cargar; el recorrido puede seguir disponible.",mapReady:"Mapa de ubicaciones preliminares.",mapRoute:"Ruta vial sugerida por OSRM (sin tráfico actual).",dataError:"No se pudo cargar el catálogo; no se identificarán pórticos.",noResults:"No se encontraron puntos con los filtros.",dateWarning:"La llegada debe ser posterior a la salida.",dateIncomplete:"Completa tanto la fecha como la hora de cada momento que ingreses.",dateOptional:"Fecha y hora local de Chile; no modifican la ruta en esta versión.",timeMinutes:"Duración ingresada: ",timeUnit:" min",sourceMop:"MOP",sourceOsm:"OSM (comunitario)",sourceOperator:"Mapa de concesionaria",estimatedDirection:"según registro tarifario",lastCheck:"Consulta geográfica",records:"registros vinculados",locationsLabel:"ubicaciones",coveragePending:"registros sin vínculo",approved:"aprobados",searching:"Buscando dirección…",choose:"Selecciona la dirección correcta",none:"No encontramos esa dirección en Chile. Agrega la comuna o prueba con un lugar conocido.",addressError:"El buscador no está disponible. Intenta más tarde.",addressRequired:"Ingresa una dirección o lugar con al menos 3 caracteres.",chooseBoth:"Confirma las dos direcciones y vuelve a simular.",lookupFailed:"No se pudieron resolver ambas direcciones. Revisa los mensajes junto a cada campo.",routing:"Calculando la ruta vial…",routeError:"No se pudo obtener una ruta vial. Revisa las direcciones o intenta más tarde.",routeDone:"Ruta calculada. Distancia y tiempo aproximados, sin tráfico en vivo.",routeNoCatalog:"Ruta calculada, pero el catálogo de pórticos no está disponible.",busy:"Consultando…",offset:"a",meters:"m de la ruta",fromMatches:"direcciones encontradas",hour:"h",minutes:"min",dateDeparture:"Salida indicada; la duración de arriba se calcula sin tráfico."},
en:{
back:"← Back to tools",status:"Beta version",title:"TAG and Toll Calculator",intro:"Enter an origin and destination to simulate your trip.",locations:"available locations",plan:"Plan your trip",planHint:"Enter a street, number and municipality, or a known place in Chile.",clear:"Clear",origin:"Starting address",destination:"Destination address",originPlaceholder:"E.g. Plaza de Armas, Santiago",destinationPlaceholder:"E.g. Santiago Airport, Pudahuel",searchAddress:"Search",departure:"Departure",arrival:"Arrival (optional)",date:"Date",time:"Time",simulate:"Simulate route",openGoogle:"Compare in Google Maps",privacy:"Occasional-use trial: searches send addresses to Photon; simulation sends coordinates to OSRM. This site does not store them. No live traffic.",map:"Route map",mapHint:"The road route is drawn automatically on simulation.",fit:"Center map",loading:"Loading map…",selected:"Toll point near route",other:"Other toll points",fixMap:"Fix the map",route:"Simulation results",distance:"Distance",duration:"Estimated duration",originShort:"Origin",destinationShort:"Destination",notSelected:"Not set",emptyRoute:"Simulate a route to identify nearby toll points.",noCandidates:"No candidates found in the current catalogue. This does not mean the trip is toll-free.",crossings:"geographic candidates",routeNote:"Toll points within 45 m of the route are candidates, not confirmed crossings. Parallel roads, opposite-direction duplicates and missing gantries are possible.",pending:"Calculate cost (pending)",costNote:"Rates and travel directions still require validation.",inventory:"Toll point catalogue and coverage",search:"Search toll point",placeholder:"Code, motorway or section",concession:"Concession",all:"All",loadingData:"Loading geographic data…",point:"Point / section",direction:"Direction",match:"Tariff link",actions:"Actions",coverageTitle:"Coverage by concession and pending data",coverageNote:"Links do not constitute validation of the charge.",unlinked:"locations without linked rate",pendingIntegration:"rate integration pending",notes:"Coverage notes",candidate:"Candidate",unmatched:"Pending",locate:"View",mapUnavailable:"The map could not be loaded; results and catalogue are still available.",tileUnavailable:"The basemap could not be loaded; route may still be available.",mapReady:"Map of preliminary locations.",mapRoute:"Road route suggested by OSRM (no live traffic).",dataError:"The catalogue could not be loaded; toll points cannot be identified.",noResults:"No matching points.",dateWarning:"Arrival must be after departure.",dateIncomplete:"Enter both date and time for each moment you specify.",dateOptional:"Chile local date and time; these do not affect the route in this version.",timeMinutes:"Entered duration: ",timeUnit:" min",sourceMop:"MOP",sourceOsm:"OSM (community)",sourceOperator:"Operator map",estimatedDirection:"from tariff record",lastCheck:"Geographic query",records:"linked records",locationsLabel:"locations",coveragePending:"unlinked records",approved:"approved",searching:"Searching for address…",choose:"Select the correct address",none:"No address found in Chile. Add a municipality or try a known place.",addressError:"Address search unavailable. Try again later.",addressRequired:"Enter an address or place of at least 3 characters.",chooseBoth:"Confirm both addresses and simulate again.",lookupFailed:"Both addresses could not be resolved. Check the messages beside each field.",routing:"Computing the road route…",routeError:"Unable to find a road route. Check the addresses or try later.",routeDone:"Route calculated. Approximate distance and time, no live traffic.",routeNoCatalog:"Route calculated, but toll point catalogue unavailable.",busy:"Searching…",offset:"within",meters:"m of the route",fromMatches:"addresses found",hour:"h",minutes:"min",dateDeparture:"Departure entered; the estimate above excludes traffic."}
};
Object.assign(messages.es,{
 vehicle:"Vehículo y combustible",category:"Categoría TAG",cat1:"Auto, camioneta y similar",cat2:"Bus / camión (2 ejes)",cat3:"Camión / bus de mayor categoría",cat4:"Motocicleta",fuelPrice:"Precio combustible (CLP/litro)",fuelEfficiency:"Rendimiento (km/litro)",priceExample:"Ej.: 1300",efficiencyExample:"Ej.: 10",fuelHint:"Ingresa el precio y rendimiento de tu vehículo para incluir combustible. La categoría aplicable puede variar según la concesión.",costHeading:"Estimación de costos",tagCost:"TAG y peajes identificados",fuelCost:"Combustible",totalCost:"Costo estimado del viaje",partialCost:"Subtotal conocido (parcial)",passAt:"Paso estimado",priced:"con valor",pendingRates:"sin valor confirmado",fuelMissing:"Ingresa precio y rendimiento",fuelInvalid:"Precio y rendimiento deben ser positivos",litres:"litros estimados",costComplete:"Suma de tarifas estimadas y combustible",costPartial:"No incluye valores pendientes",costReady:"Simula el recorrido para estimar los costos.",costNoDate:"Ingresa fecha y hora de salida para aplicar las tarifas.",costNoData:"Los datos de tarifas no están disponibles.",costNoGeography:"Catálogo geográfico no disponible.",costNoCrossings:"Sin coincidencias: no se puede concluir que no haya peajes.",tariffCheck:"Última consulta tarifaria",sourceRate:"Fuente",noLinkedRate:"Sin tarifa vinculada",expired:"Sin tarifa vigente para esta fecha",uncertain:"Horario no confirmado",missingBand:"Valor de franja no disponible",ambiguous:"Sentido o coincidencia sin confirmar",uncertainLocation:"Coincidencia geográfica débil",noDate:"Completa fecha y hora",noData:"Tarifas no disponibles",retained:"Valor anterior conservado",reference:"Referencia, no sumada",lastValid:"Vigente hasta",costNote:"Estimación con TAG habilitado, sin descuentos ni recargos. Pórticos a más de 25 m se muestran como referencia sin sumarse. La cobertura sigue siendo parcial.",dateOptional:"Hora local de Chile. El paso por pórticos se estima proporcionalmente al recorrido.",dateDeparture:"La hora de paso se aproxima con la duración de la ruta, sin tráfico en vivo."
});
Object.assign(messages.en,{
 vehicle:"Vehicle and fuel",category:"TAG category",cat1:"Car, pickup and similar",cat2:"Bus / truck (2 axles)",cat3:"Higher category truck / bus",cat4:"Motorcycle",fuelPrice:"Fuel price (CLP/litre)",fuelEfficiency:"Fuel economy (km/litre)",priceExample:"E.g. 1300",efficiencyExample:"E.g. 10",fuelHint:"Enter your vehicle fuel price and economy to include fuel. The applicable vehicle category may vary by operator.",costHeading:"Cost estimate",tagCost:"Identified tolls and TAG",fuelCost:"Fuel",totalCost:"Estimated trip cost",partialCost:"Known subtotal (partial)",passAt:"Estimated crossing",priced:"priced",pendingRates:"with no confirmed value",fuelMissing:"Enter price and fuel economy",fuelInvalid:"Price and economy must be positive",litres:"estimated litres",costComplete:"Estimated tolls and fuel",costPartial:"Excludes pending costs",costReady:"Simulate a route to estimate costs.",costNoDate:"Enter departure date and time to apply rates.",costNoData:"Tariff data unavailable.",costNoGeography:"Geographic catalogue unavailable.",costNoCrossings:"No matches: this does not establish a toll-free trip.",tariffCheck:"Last tariff check",sourceRate:"Source",noLinkedRate:"No linked tariff",expired:"No valid tariff for this date",uncertain:"Unconfirmed band schedule",missingBand:"Band price unavailable",ambiguous:"Unconfirmed direction or match",uncertainLocation:"Weak geographic match",noDate:"Enter date and time",noData:"Tariffs unavailable",retained:"Previous value retained",reference:"Reference, not included",lastValid:"Valid until",costNote:"Estimate for a trip with enabled TAG, excluding discounts or surcharges. Points over 25 m away are shown as references, not included. Coverage remains partial.",dateOptional:"Chile local time. Toll crossing times are estimated proportionally along the route.",dateDeparture:"Crossing time is approximated using route duration, without live traffic."
});
Object.assign(messages.es,{historical:"Tarifa histórica (2027 sin confirmar)",historicalTotal:"Estimación con valores históricos",historicPartial:"Subtotal parcial con valores históricos",historicalShort:"históricos",confirmed:"vigentes",historyNote:"Incluye tarifas anteriores sin confirmación para 2027. Revisa las fechas de vigencia por pórtico.",annual:"tarifas anuales 2027",january:"vigentes al 1 de enero",tariffLinked:"Tarifa en base",tariffAnnual:"vigente hasta diciembre 2027",tariffJanuary:"vigente solo hasta enero 2027",tariffPending:"2027 pendiente",tariffFile:"Descargar base tarifaria (JSON)",geographyWarning:"Los importes no acreditan que se haya cruzado el pórtico.",previousVerified:"Última comprobación",conditionalDiscount:"Puede aplicar gratuidad de un peaje lateral dentro de 12 h del troncal; no descontada."});
Object.assign(messages.en,{historical:"Historical tariff (2027 unconfirmed)",historicalTotal:"Estimate with historical rates",historicPartial:"Partial subtotal with historical rates",historicalShort:"historical",confirmed:"valid",historyNote:"Includes earlier tariffs not confirmed for 2027. Check validity dates for each toll point.",annual:"2027 annual tariffs",january:"valid on January 1",tariffLinked:"Rate in database",tariffAnnual:"valid through December 2027",tariffJanuary:"valid through January 2027 only",tariffPending:"2027 pending",tariffFile:"Download tariff database (JSON)",geographyWarning:"Tariffs do not establish that a toll point was crossed.",previousVerified:"Last verification",conditionalDiscount:"One lateral toll may be free within 12 hours of the main toll; not deducted."});
Object.assign(messages.es,{avoMatrix:"39 pares entrada/salida, 1 cobro fijo y 2 tarifas por km (2026)",avoUnresolved:"AVO I: no fue posible identificar inequívocamente una combinación de entrada/salida; ese tramo no se incluye. Consulta su tarifario oficial.",rateAvailable:"con tarifa disponible",rateMissing:"sin tarifa",crossingReview:"cruces por revisar",includedCount:"sumados",crossingIncluded:"Incluido en la estimación",crossingExcluded:"No incluido en la estimación",includeToll:"Incluir en el viaje",excludeToll:"Excluir del viaje",reviewHint:"Verifica solo los cruces señalados para revisión. Puedes corregir la selección; las tarifas siempre se muestran.",costPartial:"Excluye cruces no confirmados o datos faltantes",routeNote:"Los sentidos se estiman según el trazado y la dirección local de la autopista. Los cobros próximos pero dudosos quedan visibles para revisión; puedes incluirlos o excluirlos.",costNote:"Estimación con TAG habilitado, sin descuentos ni recargos. La tarifa y la detección del cruce se evalúan por separado.",allExcluded:"No hay cruces incluidos: revisa los pórticos detectados.",historicalAvailable:"sin confirmación anual",crossingProbable:"Cruce probable por el trazado",crossingManual:"Selección manual",routeEstimate:"Total de cruces incluidos y combustible"});
Object.assign(messages.en,{avoMatrix:"39 entry/exit pairs, 1 fixed toll and 2 per-km rates (2026)",avoUnresolved:"AVO I: an entry/exit pair could not be uniquely identified; that section is not included. Consult the official rates.",rateAvailable:"with a rate available",rateMissing:"without rate",crossingReview:"crossings to review",includedCount:"included",crossingIncluded:"Included in the estimate",crossingExcluded:"Not included in the estimate",includeToll:"Include in trip",excludeToll:"Exclude from trip",reviewHint:"Review only flagged crossings. You can correct the selection; tariffs are always displayed.",costPartial:"Excludes unconfirmed crossings or missing data",routeNote:"Travel direction is estimated from the route and local motorway bearing. Nearby uncertain toll points remain visible for review; you can include or exclude them.",costNote:"Estimate with enabled TAG, without discounts or surcharges. Rates and crossing detection are evaluated separately.",allExcluded:"No crossings included: review the detected toll points.",historicalAvailable:"annual tariff unconfirmed",crossingProbable:"Probable crossing along route",crossingManual:"Manual selection",routeEstimate:"Included crossings and fuel"});
Object.assign(messages.es,{tripType:"Tipo de viaje",oneWay:"Solo ida",roundTrip:"Ida y vuelta",outboundLeg:"Ida",returnLeg:"Vuelta",returnDestination:"Regreso al origen",returnDeparture:"Salida de regreso (opcional)",returnDefault:"Si no indicas fecha y hora, se considera regreso inmediato al llegar al destino.",returnEstimated:"Regreso inmediato estimado: ",returnIncomplete:"Completa fecha y hora de regreso o deja ambos campos vacíos.",returnInvalid:"El regreso no puede comenzar antes de la llegada al destino.",returnRouteError:"No se pudo calcular la ruta de regreso. Solo se incluye la ida.",returnNoCrossings:"Sin coincidencias en la vuelta; no implica que esté libre de peajes.",outboundNoCrossings:"Sin coincidencias en la ida; no implica que esté libre de peajes.",tariffScenario:"Escenario de tarifas TAG",tariffAuto:"Automática",tariffLow:"Baja",tariffPeak:"Media / punta",tariffHigh:"Alta / saturación",tariffAutoHint:"Aplica la tarifa según fecha, hora y sentido de cada cruce.",tariffScenarioHint:"Simulación hipotética, no necesariamente aplicable a la hora indicada. Si no existe esa franja, se usa la tarifa publicada equivalente (o la máxima en alta).",tariffModeLabel:"Escenario",legPartial:"parcial",legNoRoute:"Sin ruta calculada",legDriveTime:"tiempo de conducción",legNoRate:"sin valor de TAG",legTotal:"Subtotal",returnTimeRequired:"El regreso aún no tiene una fecha y hora válidas."});
Object.assign(messages.en,{tripType:"Trip type",oneWay:"One way",roundTrip:"Round trip",outboundLeg:"Outbound",returnLeg:"Return",returnDestination:"Back to origin",returnDeparture:"Return departure (optional)",returnDefault:"If left blank, the return is assumed to start immediately on arrival.",returnEstimated:"Estimated immediate return: ",returnIncomplete:"Enter both return date and time or leave both blank.",returnInvalid:"Return departure cannot be before arrival at the destination.",returnRouteError:"Return routing failed. Only the outbound leg is included.",returnNoCrossings:"No return matches; this does not establish a toll-free trip.",outboundNoCrossings:"No outbound matches; this does not establish a toll-free trip.",tariffScenario:"TAG tariff scenario",tariffAuto:"Automatic",tariffLow:"Low",tariffPeak:"Medium / peak",tariffHigh:"High / saturation",tariffAutoHint:"Uses the rate for each crossing date, time and direction.",tariffScenarioHint:"Hypothetical scenario, not necessarily applicable at the entered time. If that band is unavailable, the equivalent published rate (or highest rate in high mode) is used.",tariffModeLabel:"Scenario",legPartial:"partial",legNoRoute:"Route unavailable",legDriveTime:"driving time",legNoRate:"no TAG amount",legTotal:"Subtotal",returnTimeRequired:"Return departure date/time is not valid yet."});
Object.assign(messages.es,{experimentalHeading:"Uso exclusivamente experimental y educativo",experimentalText:"Esta herramienta es un desarrollo independiente y no constituye una fuente oficial de información. Las rutas, tarifas y costos calculados son estimaciones orientativas y pueden diferir de los cobros reales. Para confirmar los valores vigentes, consulta los tarifarios del MOP y de las respectivas concesionarias.",officialTariffs:"Ver tarifarios oficiales del MOP"});
Object.assign(messages.en,{experimentalHeading:"For experimental and educational purposes only",experimentalText:"This independent tool is not an official source of information. Routes, toll rates and calculated costs are indicative estimates and may differ from actual charges. Confirm current rates with the Ministry of Public Works (MOP) and the respective toll road operators.",officialTariffs:"View official MOP rates"});
Object.assign(messages.es,{shareResult:"Compartir resultado",copyResult:"Copiar resumen",shareTitle:"Estimación de viaje",shareCopied:"Resumen copiado.",shareManual:"Copia el resumen manualmente.",shareDisclaimer:"Estimación experimental y educativa. No constituye información oficial.",shareTag:"TAG y peajes",shareDistance:"Distancia",shareHypothetical:"Escenario hipotético"});
Object.assign(messages.en,{shareResult:"Share result",copyResult:"Copy summary",shareTitle:"Trip estimate",shareCopied:"Summary copied.",shareManual:"Copy the summary manually.",shareDisclaimer:"Experimental and educational estimate. Not official information.",shareTag:"TAG and tolls",shareDistance:"Distance",shareHypothetical:"Hypothetical scenario"});
Object.assign(messages.es,{mapIncluded:"Incluidos en la estimación",mapReview:"Cruces detectados no incluidos",mapNumberHint:"Los números identifican ubicaciones, no el orden de paso. Acerca el mapa o usa «Ver en mapa» en el listado. Las líneas finas conectan las etiquetas desplazadas con su ubicación real.",viewOnMap:"Ver en mapa",viewInList:"Ver en listado",mapPointNumber:"Punto del mapa",mapNotOnRoute:"No detectado en esta ruta",mapPassIncluded:"Incluido",mapPassExcluded:"No incluido"});
Object.assign(messages.en,{mapIncluded:"Included in the estimate",mapReview:"Detected crossings not included",mapNumberHint:"Numbers identify locations, not traversal order. Zoom in or use “View on map” in the list. Thin lines connect displaced labels to their real locations.",viewOnMap:"View on map",viewInList:"View in list",mapPointNumber:"Map point",mapNotOnRoute:"Not detected on this route",mapPassIncluded:"Included",mapPassExcluded:"Not included"});
Object.assign(messages.es,{planHint:"Escribe una dirección, lugar, código postal, Plus Code o coordenadas GPS. También puedes elegir un punto en el mapa.",locationFormats:"Formatos: dirección o lugar, 7500000, -33.45, -70.66, Plus Code completo o corto + comuna, enlace largo de Google Maps. El código postal puede indicar solo un área aproximada.",originPlaceholder:"Dirección, código o coordenadas",destinationPlaceholder:"Dirección, código o coordenadas",privacy:"Prueba de uso ocasional: las búsquedas de texto y códigos postales se consultan en Photon; la base comunal aproximada es de GeoNames. Las coordenadas y Plus Codes completos se interpretan localmente; al simular, se envían las coordenadas a OSRM. No se guardan en este sitio ni se utiliza tráfico en vivo.",none:"No encontramos esa ubicación. Prueba sin el código postal de la dirección, con la comuna, coordenadas, Plus Code o elige un punto en el mapa.",invalidCoordinates:"Coordenadas no válidas. Usa latitud, longitud; por ejemplo -33.45, -70.66.",invalidPlus:"El Plus Code no es válido. Revisa sus caracteres.",shortPlusNeedsLocality:"El Plus Code es corto. Agrega la comuna o ciudad de referencia (ej.: H8XX+XX, Providencia) o usa el código completo.",shortLink:"El enlace es abreviado. Ábrelo en Google Maps y copia las coordenadas, el Plus Code o el enlace largo de un lugar.",unsupportedLink:"No se pudo identificar una ubicación en ese enlace. Copia las coordenadas o el Plus Code del lugar.",coordinatesLabel:"Coordenadas GPS",approxMapCenter:"Centro aproximado del mapa: confirma la ubicación",plusLabel:"Plus Code",postalExact:"Área del código postal (aproximada)",postalApprox:"Referencia comunal aproximada — no corresponde a un domicilio exacto",postalNotFound:"Código postal no encontrado. Usa la comuna, dirección, Plus Code o coordenadas.",pickOnMap:"Elegir en mapa",cancel:"Cancelar",pickOrigin:"Haz clic en el mapa para fijar el origen.",pickDestination:"Haz clic en el mapa para fijar el destino.",pickedLocation:"Punto elegido en mapa",routeOverlapHint:"Las líneas se separan visualmente cuando hay dos trayectos; las flechas indican el sentido. El cálculo utiliza la geometría original.",mapHint:"Cada trayecto muestra su color y sentido."});
Object.assign(messages.en,{planHint:"Enter an address, place, postal code, Plus Code or GPS coordinates. You can also choose a point on the map.",locationFormats:"Formats: address or place, 7500000, -33.45, -70.66, full Plus Code or short code + municipality, long Google Maps place link. Postal codes may identify only an approximate area.",originPlaceholder:"Address, code or coordinates",destinationPlaceholder:"Address, code or coordinates",privacy:"Occasional-use trial: text and postal searches use Photon; approximate municipal data is from GeoNames. GPS coordinates and full Plus Codes are interpreted locally; simulation sends coordinates to OSRM. This site stores no locations and uses no live traffic.",none:"Location not found. Try the address without its postal code, municipality, coordinates, Plus Code or select a point on the map.",invalidCoordinates:"Invalid coordinates. Use latitude, longitude; for example -33.45, -70.66.",invalidPlus:"Invalid Plus Code. Check its characters.",shortPlusNeedsLocality:"A short Plus Code requires a reference municipality or city (e.g. H8XX+XX, Providencia), or use the full code.",shortLink:"This is a shortened link. Open it in Google Maps and copy the coordinates, Plus Code or long place link.",unsupportedLink:"No location could be identified in that link. Copy the place coordinates or Plus Code.",coordinatesLabel:"GPS coordinates",approxMapCenter:"Approximate map center: confirm the location",plusLabel:"Plus Code",postalExact:"Postal code area (approximate)",postalApprox:"Approximate municipal reference — not an exact address",postalNotFound:"Postal code not found. Use the municipality, address, Plus Code or coordinates.",pickOnMap:"Choose on map",cancel:"Cancel",pickOrigin:"Click the map to set the origin.",pickDestination:"Click the map to set the destination.",pickedLocation:"Point selected on map",routeOverlapHint:"Lines are visually separated when two journeys are shown; arrows indicate direction. Calculations use the original geometry.",mapHint:"Each journey shows its color and direction."});
Object.assign(messages.es,{outboundDuration:"Tiempo de ida",returnDuration:"Tiempo de regreso",totalDuration:"Tiempo total de viaje",durationHint:"Tiempo estimado de conducción, sin incluir paradas ni estadía en el destino.",durationUnavailable:"Sin calcular",totalDurationUnavailable:"Pendiente: falta la ruta de regreso."});
Object.assign(messages.en,{outboundDuration:"Outbound time",returnDuration:"Return time",totalDuration:"Total travel time",durationHint:"Estimated driving time, excluding stops and time spent at the destination.",durationUnavailable:"Not calculated",totalDurationUnavailable:"Pending: return route unavailable."});
Object.assign(messages.es,{cat2:"Camión (2 ejes)",cat3:"Camión (más de 2 ejes)",cat5:"Bus (2 ejes)",cat6:"Bus (más de 2 ejes)",cat7:"Auto con remolque",nationalAudit:"Descargar auditoría nacional (JSON)",historical:"Tarifa anterior (vigencia sin confirmar)",historyNote:"Incluye tarifas anteriores sin confirmación para la fecha del viaje. Revisa la vigencia y fuente por pórtico.",nationalCaution:"Cobertura nacional en revisión: no se garantiza la detección de todos los peajes ni se descuentan beneficios de integración.",routeNote:"Las coincidencias geográficas son candidatas, no cruces confirmados. Revisa los puntos cercanos, especialmente en enlaces, vías paralelas y plazas de peaje.",conditionalDiscount:"Puede aplicar un beneficio de integración troncal/lateral; no descontado. Consulta la fuente."});
Object.assign(messages.en,{cat2:"Truck (2 axles)",cat3:"Truck (over 2 axles)",cat5:"Bus (2 axles)",cat6:"Bus (over 2 axles)",cat7:"Car with trailer",nationalAudit:"Download national audit (JSON)",historical:"Previous rate (validity unconfirmed)",historyNote:"Includes previous rates not confirmed for the trip date. Check validity and source for each toll.",nationalCaution:"National coverage is under review: toll detection is not guaranteed and integration discounts are not deducted.",routeNote:"Geographic matches are candidates, not confirmed crossings. Check nearby sites, especially at ramps, parallel roads and toll plazas.",conditionalDiscount:"A mainline/access integration discount may apply; not deducted. See tariff source."});
Object.assign(messages.es,{routeDetail:"Detalle del trayecto",routeMapNumber:"N.º mapa",routeToll:"Pórtico / peaje",routePassTime:"Paso estimado",routeRate:"Tarifa",routeStatus:"Estado",routeInclude:"Incluir",routeMap:"Mapa",routeScrollHint:"Desliza la tabla para ver todas las columnas.",routeOutboundTable:"Detalle de ida",routeReturnTable:"Detalle de vuelta"});
Object.assign(messages.en,{routeDetail:"Trip details",routeMapNumber:"Map no.",routeToll:"Toll point",routePassTime:"Estimated passage",routeRate:"Rate",routeStatus:"Status",routeInclude:"Include",routeMap:"Map",routeScrollHint:"Swipe the table to see all columns.",routeOutboundTable:"Outbound details",routeReturnTable:"Return details"});
let language="es";try{language=localStorage.getItem("siteLanguage")==="en"?"en":"es"}catch{}
const t=k=>messages[language][k]??k;
const el=(name,cls,txt)=>{const e=document.createElement(name);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e;};
const address={origin:{query:"",results:[],choice:null,status:""},destination:{query:"",results:[],choice:null,status:""}};
let pickMode=null,postalDataPromise=null;
let tariffs=null,tariffFailed=false;
let catalog=null,points=[],names=new Map(),route=null,returnRoute=null,returnRouteFailed=false,candidates=[],legMatches={},avoUnresolved=false,tariffMode="auto",map=null,markers=null,lines=null,tileError=false,loadFailed=false,busy=false,statusKey="",lastCall=0,markIndex=new Map();
const cache=new Map(),crossingOverrides=new Map();
let pointNumbers=portalNumbering(),currentQuotes=new Map();
const portalNumber=p=>pointNumbers.get(mapPointKey(p))??"—";
const fmt=(n,d=0)=>n.toLocaleString(language==="es"?"es-CL":"en-US",{maximumFractionDigits:d,minimumFractionDigits:d});
const money=n=>"$"+fmt(Math.round(n));
const moneyRate=n=>"$"+fmt(n/100,n%100?2:0);
const localDateTime=()=>Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:"America/Santiago",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(new Date()).map(p=>[p.type,p.value]));
function defaultDeparture(){const n=localDateTime();$("departureDate").value=n.year+"-"+n.month+"-"+n.day;$("departureTime").value=n.hour+":"+n.minute;}
function duration(seconds){const m=Math.round(seconds/60),h=Math.floor(m/60);return h?h+" "+t("hour")+" "+(m%60)+" "+t("minutes"):m+" "+t("minutes");}
function title(p){return [p.code,p.name].filter(Boolean).join(" · ");}
function sourceName(p){return p.source==="mop"?t("sourceMop"):p.source==="osm"?t("sourceOsm"):t("sourceOperator");}
function direction(p){return (p.direction||"—")+(p.matchMethod==="osm_code_and_name_direction_from_tariff"?" · "+t("estimatedDirection"):"");}
function normalize(v){return String(v).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();}
function visible(){const q=normalize($("portalSearch").value).trim().split(/\s+/).filter(Boolean),c=$("concessionFilter").value;return points.filter(p=>(c==="all"||p.concession===c)&&q.every(x=>normalize(title(p)+" "+names.get(p.concession)+" "+direction(p)).includes(x)));}
const isRound=()=>document.querySelector('input[name="tripMode"]:checked')?.value==="round";
function updateStatus(k){statusKey=k;$("routeStatus").textContent=k?t(k):"";$("routeStatus").classList.toggle("error",["routeError","chooseBoth","lookupFailed","dateWarning","dateIncomplete","returnIncomplete","returnInvalid","returnRouteError"].includes(k));}
function setBusy(v){busy=v;for(const id of ["simulate","originInput","destinationInput","originSearch","destinationSearch","originChoice","destinationChoice","clearRoute"])$(id).disabled=v;document.querySelectorAll('input[name="tripMode"]').forEach(e=>e.disabled=v);$("simulate").textContent=t(v?"busy":"simulate");updateShareAvailability();updatePickControls();}
function updateGoogle(){const googleValue=key=>{const p=chosen(key);return p?p.coordinates.slice().reverse().join(",") : $(key+"Input").value.trim();};const o=googleValue("origin"),d=googleValue("destination"),a=$("googleLink");a.hidden=!(o&&d);if(!a.hidden)a.href=googleMapsUrl(o,d,isRound());}
function setLanguage(v){language=v==="en"?"en":"es";document.documentElement.lang=language;try{localStorage.setItem("siteLanguage",language)}catch{}document.querySelectorAll("[data-l]").forEach(e=>e.textContent=t(e.dataset.l));document.querySelectorAll("[data-lp]").forEach(e=>e.placeholder=t(e.dataset.lp));$("langEs").setAttribute("aria-pressed",String(language==="es"));$("langEn").setAttribute("aria-pressed",String(language==="en"));for(const key of Object.keys(address))renderAddress(key);setBusy(busy);updateStatus(statusKey);render();}
function renderAddress(key){
 const a=address[key],s=$(key+"Choice");s.replaceChildren();s.hidden=!a.results.length;
 if(a.results.length){const placeholder=el("option","",t("choose"));placeholder.value="";s.append(placeholder);a.results.forEach((p,i)=>{const o=el("option","",p.label);o.value=String(i);s.append(o)});s.value=a.choice===null?"":String(a.choice);}
 $(key+"Status").textContent=a.status?t(a.status):a.choice!==null?a.results[a.choice]?.label??"":a.results.length?fmt(a.results.length)+" "+t("fromMatches"):"";
}
function chosen(key){const a=address[key];return a.choice===null?null:a.results[a.choice]??null;}
function invalidate(){route=null;returnRoute=null;returnRouteFailed=false;candidates=[];legMatches={};avoUnresolved=false;crossingOverrides.clear();updateStatus("");render();}
function edit(key){cancelMapPick();const a=address[key];a.query="";a.results=[];a.choice=null;a.status="";renderAddress(key);updateGoogle();invalidate();}
async function request(url){
 // Explicit requests only; at most one every 1.1 sec per browser tab.
 const delay=Math.max(0,1100-(Date.now()-lastCall));if(delay)await new Promise(r=>setTimeout(r,delay));lastCall=Date.now();
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),15000);
 try{const r=await fetch(url,{signal:controller.signal,credentials:"omit",referrerPolicy:"strict-origin-when-cross-origin"});if(!r.ok)throw Error("HTTP "+r.status);return await r.json();}finally{clearTimeout(timeout);}
}
function coordinatesText(c){return c.slice().reverse().map(v=>Number(v.toFixed(6))).join(", ");}
async function photonSearch(q){
 for(const query of searchQueries(q).slice(0,2)){
  const url=new URL("https://photon.komoot.io/api/");
  url.search=new URLSearchParams({q:query+", Chile",limit:"8",countrycode:"CL",lat:"-33.45",lon:"-70.65",lang:"default"});
  const results=parsePlaces(await request(url));if(results.length)return results;
 }
 return [];
}
async function localPostal(code){
 if(!postalDataPromise)postalDataPromise=fetch("data/chile-postal-areas.json?v=20261225-08").then(r=>{if(!r.ok)throw Error("postal data");return r.json()}).catch(()=>{postalDataPromise=null;return null});
 return postalArea(await postalDataPromise,code);
}
async function resolvePostal(spec){
 let exact=[];
 // A code ending in 0000 identifies a municipality; use its local approximate reference first.
 const local=await localPostal(spec.code);
 if(!local||!spec.code.endsWith("0000")){
  try{
   const url=new URL("https://photon.komoot.io/structured");
   url.search=new URLSearchParams({postcode:spec.code,countrycode:"CL",limit:"8"});
   const d=await request(url);
   exact=parsePlaces({features:(d.features??[]).filter(f=>String(f.properties?.postcode??f.properties?.name??"")===spec.code)});
  }catch(e){if(!local)throw e;}
 }
 if(exact.length)return exact.map(p=>({...p,label:spec.code+" · "+p.label+" · "+t("postalExact"),requiresConfirmation:true}));
 return local?[{coordinates:local.coordinates,label:spec.code+" · "+local.name+", "+local.region+" · "+t("postalApprox"),requiresConfirmation:true}]:[];
}
async function resolveLocation(spec){
 if(spec.kind==="coordinates")return [{coordinates:spec.coordinates,label:t(spec.approximate?"approxMapCenter":"coordinatesLabel")+" · "+coordinatesText(spec.coordinates),requiresConfirmation:!!spec.approximate}];
 if(spec.kind==="plusFull")return [{coordinates:spec.coordinates,label:t("plusLabel")+" "+spec.code+" · "+coordinatesText(spec.coordinates),requiresConfirmation:!!spec.approximate}];
 if(spec.kind==="postal")return resolvePostal(spec);
 if(spec.kind==="plusShort"){
  const places=await photonSearch(spec.locality),seen=new Set(),out=[];
  for(const p of places){const recovered=recoverPlusCode(spec.code,p.coordinates[1],p.coordinates[0]);if(!recovered)continue;const key=coordinatesText(recovered.coordinates);if(seen.has(key))continue;seen.add(key);out.push({coordinates:recovered.coordinates,label:t("plusLabel")+" "+spec.code+" · "+p.label+" · "+key,requiresConfirmation:true});}
  return out;
 }
 if(spec.kind==="text")return photonSearch(spec.query.slice(0,220));
 return [];
}
async function lookup(key){
 const a=address[key],q=$(key+"Input").value.trim();
 if(q.length<3){a.status="addressRequired";renderAddress(key);return false;}
 if(a.query===q&&a.results.length){return true;}
 a.query=q;a.results=[];a.choice=null;a.status="searching";renderAddress(key);
 const spec=interpretLocation(q);
 if(["invalidCoordinates","invalidPlus","shortPlusNeedsLocality","shortLink","unsupportedLink"].includes(spec.kind)){a.status=spec.kind;renderAddress(key);return false;}
 try{
  const cacheKey=language+"|"+q;let results=cache.get(cacheKey);
  if(!results){results=await resolveLocation(spec);if(cache.size>=20)cache.delete(cache.keys().next().value);if(results.length)cache.set(cacheKey,results);}
  a.results=results;a.choice=results.length===1&&!results[0].requiresConfirmation?0:null;a.status=results.length===0?(spec.kind==="postal"?"postalNotFound":"none"):a.choice===null?"choose":"";renderAddress(key);updateGoogle();render();return results.length>0;
 }catch(e){a.status="addressError";renderAddress(key);return false;}
}
function updatePickControls(){
 for(const key of ["origin","destination"])$(key+"Pick").disabled=busy||!map;
 $("mapPickBar").hidden=!pickMode;
 $("mapPickStatus").textContent=pickMode?t(pickMode==="origin"?"pickOrigin":"pickDestination"):"";
 $("tagMap").classList.toggle("picking-location",!!pickMode);
}
function cancelMapPick(){pickMode=null;updatePickControls();}
function startMapPick(key){
 if(!map||busy)return;pickMode=key;map.closePopup();updatePickControls();
 $("tagMap").scrollIntoView({block:"center",behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
}
function selectMapPoint(event){
 if(!pickMode||busy)return;
 const key=pickMode,c=[Number(event.latlng.lng.toFixed(6)),Number(event.latlng.lat.toFixed(6))],q=coordinatesText(c);
 cancelMapPick();$(key+"Input").value=q;
 Object.assign(address[key],{query:q,results:[{coordinates:c,label:t("pickedLocation")+" · "+q}],choice:0,status:""});
 renderAddress(key);updateGoogle();invalidate();fit();$(key+"Input").focus({preventScroll:true});$(key+"Input").scrollIntoView({block:"center",behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
}
async function explicitLookup(key){if(busy)return;cancelMapPick();setBusy(true);try{invalidate();await lookup(key);}finally{setBusy(false);}}
function readTime(){return civilDuration($("departureDate").value,$("departureTime").value,$("arrivalDate").value,$("arrivalTime").value);}
function readReturnTime(){return returnDeparture($("departureDate").value,$("departureTime").value,$("arrivalDate").value,$("arrivalTime").value,route?.duration,$("returnDate").value,$("returnTime").value);}
function updateTime(){
 const d=readTime();$("timeHint").textContent=d.state==="invalid"?t("dateWarning"):d.state==="incomplete"?t("dateIncomplete"):d.state==="valid"?t("timeMinutes")+fmt(d.minutes)+t("timeUnit")+" · "+t("dateOptional"):d.state==="departure"?t("dateDeparture"):t("dateOptional");
 $("returnFields").hidden=!isRound();$("routeLegend").hidden=!route;$("returnLegend").hidden=!isRound()||!returnRoute;$("routeOverlapHint").hidden=!isRound()||!returnRoute;
 const back=readReturnTime();$("returnTimeHint").textContent=back.state==="incomplete"?t("returnIncomplete"):back.state==="invalid"?t("returnInvalid"):back.state==="valid"&&back.automatic?t("returnEstimated")+back.date+" "+back.time:t("returnDefault");
}
async function getRoute(a,b){
 const path=[a.coordinates,b.coordinates].map(c=>c.join(",")).join(";");
 return parseRoute(await request("https://router.project-osrm.org/route/v1/driving/"+path+"?overview=full&geometries=geojson&steps=true&alternatives=false"));
}
async function simulate(event){
 event.preventDefault();if(busy)return;cancelMapPick();
 const time=readTime();if(["invalid","incomplete"].includes(time.state)){updateStatus(time.state==="invalid"?"dateWarning":"dateIncomplete");return;}
 if(isRound()){
  const back=readReturnTime();if(["invalid","incomplete"].includes(back.state)){updateStatus(back.state==="invalid"?"returnInvalid":"returnIncomplete");return;}
 }
 setBusy(true);invalidate();
 try{
  for(const key of ["origin","destination"])if(!chosen(key))await lookup(key);
  const o=chosen("origin"),d=chosen("destination");
  if(!o||!d){updateStatus(Object.values(address).some(a=>["none","addressError","addressRequired","invalidCoordinates","invalidPlus","shortPlusNeedsLocality","shortLink","unsupportedLink","postalNotFound"].includes(a.status))?"lookupFailed":"chooseBoth");return;}
  updateStatus("routing");
  route=await getRoute(o,d);
  if(isRound()){
   try{returnRoute=await getRoute(d,o);}
   catch(e){returnRouteFailed=true;}
  }
  recomputeCandidates();render();fit();updateStatus(returnRouteFailed?"returnRouteError":loadFailed?"routeNoCatalog":"routeDone");
 }catch(e){route=null;returnRoute=null;candidates=[];legMatches={};render();updateStatus("routeError");}finally{setBusy(false);}
}
function recomputeCandidates(){
 candidates=[];legMatches={};avoUnresolved=false;
 for(const [leg,r] of [["outbound",route],["return",isRound()?returnRoute:null]]){
  if(!r)continue;
  const fixed=matchCandidates(r.coords,points,undefined,r.steps),avo=matchAvoCandidates(r,tariffs?.matrixRecords?.["avo-i"]);
  const found=[...fixed,...avo.candidates].sort((a,b)=>a.alongMeters-b.alongMeters).map((c,i)=>({...c,leg,key:leg+":"+c.point.id+":"+i}));
  legMatches[leg]={route:r,candidates:found,avoUnresolved:avo.unresolved};
  avoUnresolved||=avo.unresolved;candidates.push(...found);
 }
}
function setTariffMode(mode){
 if(!["auto","low","peak","high"].includes(mode))return;
 tariffMode=mode;renderRoute();
}
const shareUrl="https://javiercortesmacevoy.cl/herramientas/calculadora-tag/";
function updateShareAvailability(){
 const disabled=busy||!route||$("totalCost").textContent==="—";
 $("shareResult").disabled=disabled;$("copyResult").disabled=disabled;
}
let copyToastTimeout;
function hideCopyToast(){
 clearTimeout(copyToastTimeout);$("copyToast").textContent="";
}
function showCopyToast(){
 hideCopyToast();
 $("copyToast").textContent=t("shareCopied");
 copyToastTimeout=setTimeout(hideCopyToast,4000);
}
function clearShareFeedback(){
 hideCopyToast();
 $("shareFeedback").textContent="";$("shareManual").hidden=true;$("shareManual").value="";
}
function resultSummary(){
 if(busy||!route||$("totalCost").textContent==="—")return "";
 const shortLabel=key=>chosen(key)?.label.split(",").slice(0,2).join(",").trim()||t("notSelected");
 const scenario=t({auto:"tariffAuto",low:"tariffLow",peak:"tariffPeak",high:"tariffHigh"}[tariffMode]);
 const label=$("totalLabel").textContent;
 const warnings=[];
 if(label===t("partialCost")||label===t("historicPartial"))warnings.push(t("costPartial")+".");
 if(label===t("historicalTotal")||label===t("historicPartial"))warnings.push(t("historyNote"));
 if(isRound()&&!returnRoute)warnings.push(t("returnRouteError"));
 return [
  t("shareTitle"),
  shortLabel("origin")+" → "+shortLabel("destination")+" · "+t(isRound()?"roundTrip":"oneWay"),
  t("shareDistance")+": "+$("routeDistance").textContent,
  ...(isRound()?[
   t("outboundDuration")+": "+$("outboundDuration").textContent,
   t("returnDuration")+": "+(returnRoute?$("returnDuration").textContent:t("durationUnavailable")),
   t("totalDuration")+": "+(returnRoute?$("routeDuration").textContent:t("durationUnavailable")),
   t("durationHint")
  ]:[t("duration")+": "+$("routeDuration").textContent]),
  t("tariffModeLabel")+": "+scenario+(tariffMode!=="auto"?" ("+t("shareHypothetical")+")":""),
  t("shareTag")+": "+$("tagCost").textContent,
  t("fuelCost")+": "+$("fuelCost").textContent,
  label+": "+$("totalCost").textContent,
  ...warnings,"",t("shareDisclaimer"),shareUrl
 ].join("\n");
}
async function copyResult(summary){
 try{
  if(!navigator.clipboard?.writeText)throw Error("clipboard unavailable");
  await navigator.clipboard.writeText(summary);
  if(resultSummary()===summary)showCopyToast();
 }catch{
  if(resultSummary()!==summary)return;
  const field=$("shareManual");$("shareFeedback").textContent=t("shareManual");field.hidden=false;field.value=summary;field.focus();field.select();
 }
}
async function shareResult(){
 const summary=resultSummary();if(!summary)return;clearShareFeedback();
 if(typeof navigator.share==="function"){
  try{await navigator.share({title:t("shareTitle"),text:summary});return;}
  catch(e){if(e?.name==="AbortError")return;}
 }
 if(resultSummary()===summary)await copyResult(summary);
}
function renderCosts(){
 const dt=readTime(),validDate=["valid","departure"].includes(dt.state),back=readReturnTime(),category=$("vehicleCategory").value;
 const price=$("fuelPrice").valueAsNumber,eff=$("fuelEfficiency").valueAsNumber, totalDistance=(route?.distance??0)+(isRound()?(returnRoute?.distance??0):0),fuel=route?fuelCost(totalDistance,price,eff):null;
 const quotes=new Map(),summaries={};
 let totalCents=0,priced=0,historical=0,available=0,historicalAvailable=0,review=0,selected=0;
 for(const leg of ["outbound","return"]){
  const match=legMatches[leg];if(!match)continue;
  const amb=ambiguousCandidates(match.candidates),r=match.route;
  const timing=leg==="outbound"?{valid:validDate,date:$("departureDate").value,time:$("departureTime").value,seconds:dt.state==="valid"?dt.minutes*60:r.duration}:{valid:back.state==="valid",date:back.date,time:back.time,seconds:r.duration};
  const info={r,selected:0,priced:0,review:0,historical:0,available:0,cents:0,fuel:fuelCost(r.distance,price,eff),complete:false};
  for(const c of match.candidates){
   const pass=timing.valid?passTime(timing.date,timing.time,timing.seconds,c.alongMeters,c.geometryMeters):null;
   const q=quoteCandidate(tariffs,c,pass,category,amb.has(c.point.id),tariffMode);
   const manual=crossingOverrides.has(c.key),include=manual?crossingOverrides.get(c.key):q.crossing==="probable";
   if(!manual&&q.crossing!=="probable"){review++;info.review++;}
   if(q.state==="priced"){available++;info.available++;if(q.historical)historicalAvailable++;}
   if(include){selected++;info.selected++;if(q.state==="priced"){priced++;info.priced++;if(q.historical){historical++;info.historical++;}totalCents+=q.amountHundredths;info.cents+=q.amountHundredths;}}
   quotes.set(c.key,{pass,q,include,manual,id:c.key,leg});
  }
  info.complete=!!catalog&&!!tariffs&&timing.valid&&!match.avoUnresolved&&info.selected>0&&info.priced===info.selected&&info.review===0;summaries[leg]=info;
 }
 const allPriced=!!summaries.outbound?.complete&&(!isRound()||!!summaries.return?.complete);
 const anyKnown=priced>0||!!fuel;
 $("tagCost").textContent=priced?money(totalCents/100):"—";
 $("tagCoverage").textContent=route&&catalog?available+"/"+candidates.length+" "+t("rateAvailable")+(historicalAvailable?" · "+historicalAvailable+" "+t("historicalAvailable"):"")+(candidates.length>available?" · "+(candidates.length-available)+" "+t("rateMissing"):"")+" · "+priced+" "+t("includedCount")+(review?" · "+review+" "+t("crossingReview"):""):"";
 $("fuelCost").textContent=fuel?money(fuel.cost):"—";
 $("fuelLitres").textContent=fuel?fmt(fuel.litres,2)+" "+t("litres"):route?t("fuelMissing"):"";
 $("totalLabel").textContent=t(historical?(allPriced&&fuel?"historicalTotal":"historicPartial"):(allPriced&&fuel?"totalCost":"partialCost"));
 $("totalCost").textContent=anyKnown?money(Math.round(totalCents/100)+Math.round(fuel?.cost??0)):"—";
 $("totalStatus").textContent=anyKnown?[tariffMode!=="auto"?t("tariffModeLabel")+": "+t({low:"tariffLow",peak:"tariffPeak",high:"tariffHigh"}[tariffMode]):"",t(historical?"historyNote":allPriced&&fuel?"routeEstimate":"costPartial")].filter(Boolean).join(" · "):"";
 $("tariffModeHint").textContent=t(tariffMode==="auto"?"tariffAutoHint":"tariffScenarioHint");
 document.querySelectorAll("#tariffModes button").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.mode===tariffMode)));
 const breakdown=$("legBreakdown");breakdown.hidden=!isRound()||!route;breakdown.replaceChildren();
 if(isRound()&&route)for(const leg of ["outbound","return"]){
  const info=summaries[leg],row=el("div","leg-breakdown-row");row.id=leg+"Breakdown";
  row.append(el("strong","",t(leg==="outbound"?"outboundLeg":"returnLeg")));
  if(!info){row.append(el("strong","","—"),el("small","",t("legNoRoute")));breakdown.append(row);continue;}
  const tag=info.priced?money(info.cents/100):"—",fuelLeg=info.fuel?money(info.fuel.cost):"—";
  const subtotal=info.priced||info.fuel?money(Math.round(info.cents/100)+Math.round(info.fuel?.cost??0)):"—";
  row.append(el("strong","",subtotal),el("small","",fmt(info.r.distance/1000,1)+" km · "+duration(info.r.duration)+" · TAG "+tag+" · "+t("fuelCost")+" "+fuelLeg+(!info.complete||!info.fuel?" · "+t("legPartial"):"")));
  breakdown.append(row);
 }
 const warnings=[];
 if(!route)warnings.push(t("costReady"));
 else{
  if(catalog?.nationalAudit&&!catalog.nationalAudit.certifiedComplete)warnings.push(t("nationalCaution"));
  if(!validDate)warnings.push(t("costNoDate"));
  if(!catalog)warnings.push(t("costNoGeography"));
  else if(!candidates.length)warnings.push(t("costNoCrossings"));
  else if(isRound()){if(!legMatches.outbound?.candidates.length)warnings.push(t("outboundNoCrossings"));if(returnRoute&&!legMatches.return?.candidates.length)warnings.push(t("returnNoCrossings"));}
  if(tariffFailed)warnings.push(t("costNoData"));if(review)warnings.push(t("reviewHint"));if(avoUnresolved)warnings.push(t("avoUnresolved"));if(candidates.length&&!selected)warnings.push(t("allExcluded"));
  if(isRound()){if(returnRouteFailed)warnings.push(t("returnRouteError"));if(back.state!=="valid")warnings.push(t(back.state==="invalid"?"returnInvalid":back.state==="incomplete"?"returnIncomplete":"returnTimeRequired"));}
 }
 $("costStatus").textContent=warnings.join(" ");
 $("tariffCheck").textContent=tariffs?t("tariffCheck")+": "+formatCheck(tariffs.lastCheckedAtUtc):"";
 return quotes;
}
function formatCheck(date){return date?new Date(date).toLocaleString(language==="es"?"es-CL":"en-US",{timeZone:"America/Santiago",dateStyle:"medium",timeStyle:"short"}):"—";}
function passCostCells(entry){
 const {pass,q,include,manual,id}=entry,when=el("td","route-time"),rate=el("td","route-rate"),state=el("td","route-state"),selection=el("td","route-selection");
 if(pass)when.append(el("strong","",pass.time),el("small","",pass.date));else when.textContent="—";
 if(q.state==="priced"){
  rate.append(el("strong","route-amount",moneyRate(q.amountHundredths)),el("small","",q.band));
  if(q.historical)rate.append(el("small","pass-pending",t("historical")+" · "+t("lastValid")+" "+q.referenceDate+" · "+t("previousVerified")+" "+formatCheck(q.lastConfirmedAtUtc)));
  if(q.note?.includes("gratuidad"))rate.append(el("small","",t("conditionalDiscount")));
  if(q.status==="retained")rate.append(el("small","pass-pending",t("retained")+" · "+formatCheck(q.lastConfirmedAtUtc)));
 }else{
  rate.append(el("small","pass-pending",t(q.state==="unlinked"?"noLinkedRate":q.state)));
  if(q.reference){const r=q.reference;rate.append(el("small","pass-pending",t("reference")+": "+moneyRate(r.min)+(r.min!==r.max?" – "+moneyRate(r.max):"")+(q.referenceDate?" · "+t("lastValid")+" "+q.referenceDate:"")));}
 }
 if(q.source){const a=el("a","route-source",t("sourceRate"));a.href=q.source;a.target="_blank";a.rel="noopener noreferrer";rate.append(a);}
 const status=manual?t("crossingManual"):q.crossing==="probable"?t("crossingProbable"):t(q.crossing);
 state.append(el("span","route-status "+(include?"route-included":"route-excluded"),t(include?"crossingIncluded":"crossingExcluded")),el("small","",status));
 const label=el("label","crossing-toggle"),checkbox=el("input");checkbox.type="checkbox";checkbox.checked=include;checkbox.setAttribute("aria-label",t("includeToll")+" "+id);checkbox.addEventListener("change",()=>{crossingOverrides.set(id,checkbox.checked);renderRoute();const row=[...document.querySelectorAll(".route-pass[data-crossing-key]")].find(r=>r.dataset.crossingKey===id);row?.querySelector("input")?.focus({preventScroll:true});});
 label.append(checkbox);selection.append(label);
 return [when,rate,state,selection];
}
function renderRoute(){
 clearShareFeedback();const quotes=renderCosts();currentQuotes=quotes;updateShareAvailability();
 const o=chosen("origin"),d=chosen("destination");$("originValue").textContent=o?.label??t("notSelected");$("destinationValue").textContent=d?.label??t("notSelected");$("returnOriginValue").textContent=o?.label??t("notSelected");
 const round=isRound(),distance=(route?.distance??0)+(round?(returnRoute?.distance??0):0),seconds=(route?.duration??0)+(round?(returnRoute?.duration??0):0);
 $("outboundMetric").hidden=!round;$("returnMetric").hidden=!round;
 $("outboundDuration").textContent=route?duration(route.duration):"—";
 $("returnDuration").textContent=round&&returnRoute?duration(returnRoute.duration):"—";
 $("routeDistance").textContent=route?fmt(distance/1000,1)+" km":"—";
 $("routeDurationLabel").textContent=t(round?"totalDuration":"duration");
 $("totalTimeMetric").classList.toggle("total-time-metric",round);
 $("routeDuration").textContent=route&&(!round||returnRoute)?duration(seconds):"—";
 $("tripDurationHint").hidden=!round||!route;
 $("tripDurationHint").textContent=round&&route&&!returnRoute?t("totalDurationUnavailable"):t("durationHint");
 $("selectedCount").textContent=route&&catalog?fmt(candidates.length):"—";
 $("outboundHeading").hidden=!round;$("returnListBox").hidden=!round;
 for(const [leg,listId,emptyId] of [["outbound","selectedRoute","routeEmpty"],["return","returnSelectedRoute","returnEmpty"]]){
  const found=legMatches[leg]?.candidates??[],list=$(listId);list.replaceChildren();
  const tableBox=$(leg+"TableBox");tableBox.hidden=!found.length;tableBox.setAttribute("aria-label",t(leg==="return"?"routeReturnTable":"routeOutboundTable"));
  $(leg+"ScrollHint").hidden=!found.length;
  $(emptyId).hidden=!!found.length;$(emptyId).textContent=leg==="return"&&returnRouteFailed?t("returnRouteError"):legMatches[leg]&&catalog?t("noCandidates"):route&&loadFailed?t("dataError"):t("emptyRoute");
  for(const c of found){
   const p=c.point,li=el("tr","route-pass"+(leg==="return"?" return-pass":"")),info=el("td","route-info"),numberCell=el("td","route-number-cell"),mapCell=el("td","route-map-cell");
   const number=String(portalNumber(p));li.dataset.portalNumber=number;li.dataset.crossingKey=c.key;
   info.append(el("strong","",title(p)),el("small","",(names.get(p.concession)??"")+" · "+direction(p)),el("small","",t("offset")+" "+fmt(c.offsetMeters)+" "+t("meters")));
   const mapButton=el("button","route-map-link",t("viewOnMap"));mapButton.type="button";mapButton.disabled=!map;mapButton.setAttribute("aria-label",t("viewOnMap")+" "+number+" · "+title(p));mapButton.onclick=()=>locate(p,c.key);
   numberCell.append(el("b","route-num",number));mapCell.append(mapButton);li.append(numberCell,info,...passCostCells(quotes.get(c.key)),mapCell);list.append(li);
  }
 }
 renderMarkers();
}
function renderRows(){
 const list=$("portalRows");list.replaceChildren();const shown=visible(),selected=new Set(candidates.map(c=>c.point.id));
 $("dataStatus").textContent=loadFailed?t("dataError"):!catalog?t("loadingData"):shown.length?shown.length+" "+t("locationsLabel"):t("noResults");
 for(const p of shown){const tr=el("tr",selected.has(p.id)?"selected-row":"");const a=el("td");a.append(el("strong","",title(p)),el("small","",sourceName(p)));
 const status=el("td"),linked=!!tariffs?.points[p.id];status.append(el("span","match"+(linked?" linked":""),t(linked?"tariffLinked":"unmatched")));const ops=el("td"),b=el("button","locate",t("locate"));b.type="button";b.disabled=!map;b.onclick=()=>locate(p);ops.append(b);tr.append(a,el("td","",names.get(p.concession)),el("td","",direction(p)),status,ops);list.append(tr);}
 if(catalog){$("pointCount").textContent=points.length;const summary=tariffs?.coverageSummary;$("coverage").textContent=summary?summary.current2026+"/"+summary.locations+" "+t("tariffLinked")+" · "+summary.validDec2027+" "+t("annual")+" · "+summary.validJan2027+" "+t("january"):catalog.summary.linkedRecords+" "+t("records");const dates=Object.values(catalog.sources).map(s=>s.retrievedAtUtc).filter(Boolean).sort();$("lastCheck").textContent=t("lastCheck")+": "+(dates.at(-1)?new Date(dates.at(-1)).toLocaleString(language==="es"?"es-CL":"en-US",{timeZone:"America/Santiago",dateStyle:"short",timeStyle:"short"}):"—");$("coverageList").replaceChildren(...(tariffs?.coverageByConcession?tariffs.coverageByConcession.map(c=>el("li","",c.concession==="avo-i"&&tariffs.matrixRecords?.["avo-i"]?c.name+": "+t("avoMatrix")+" · "+t("tariffPending"):c.name+": "+c.tariff2026+"/"+c.locations+" "+t("tariffLinked")+" · "+(c.status==="published_2027"?t("tariffAnnual"):c.status==="valid_through_january"?t("tariffJanuary"):t("tariffPending")))):catalog.coverage.map(c=>el("li","",c.name+": "+c.locations+" "+t("locationsLabel")))));$("coverageNotices").replaceChildren(...catalog.notices.map(n=>el("li","",n)));}
}
function markerIcon(type,text,size=24){return L.divIcon({className:"marker "+type,html:text,iconSize:[size,size],iconAnchor:[size/2,size/2]});}
function passagesByLocation(){
 const grouped=new Map();
 for(const c of candidates){const key=mapPointKey(c.point);if(!grouped.has(key))grouped.set(key,[]);grouped.get(key).push(c);}
 return grouped;
}
function focusCrossing(key){
 const row=[...document.querySelectorAll(".route-pass[data-crossing-key]")].find(li=>li.dataset.crossingKey===key);
 if(!row)return;
 map?.closePopup();
 const input=row.querySelector("input[type=checkbox]");input?.focus({preventScroll:true});
 row.scrollIntoView({block:"center",behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
}
function popup(p,preferredKey){
 const box=el("div","map-popup"),header=el("div","map-popup-heading");
 header.append(el("span","map-popup-number",String(portalNumber(p))),el("strong","",title(p)));
 box.append(header,el("p","",((names.get(p.concession)??p.concession)+" · "+direction(p)+" · "+sourceName(p))));
 const found=passagesByLocation().get(mapPointKey(p))??[];
 if(!found.length){if(route)box.append(el("p","",t("mapNotOnRoute")));return box;}
 for(const c of [...found].sort((a,b)=>Number(b.key===preferredKey)-Number(a.key===preferredKey))){
  const row=el("div","map-passage"),quote=currentQuotes.get(c.key);
  if(c.point.matrixRecordId)row.append(el("p","",title(c.point)));
  row.append(el("p","map-passage-status",t(c.leg==="return"?"returnLeg":"outboundLeg")+" · "+t(quote?.include?"mapPassIncluded":"mapPassExcluded")));
  const button=el("button","route-map-link",t("viewInList"));button.type="button";button.onclick=()=>focusCrossing(c.key);row.append(button);box.append(row);
 }
 return box;
}
// Spread close labels deterministically at the current zoom. A thin connector
// preserves the exact position under each displaced label; no cluster counts.
const markerOffsets=[[0,0]];
for(let ring=1;ring<=3;ring++)for(let i=0;i<ring*8;i++){
 const a=i*Math.PI*2/(ring*8);markerOffsets.push([Math.cos(a)*34*ring,Math.sin(a)*34*ring]);
}
function renderMarkers(){
 if(!map||!markers)return;
 map.closePopup();markers.clearLayers();markIndex.clear();
 const grouped=passagesByLocation(),locations=new Map();
 for(const p of [...points,...avoMapPoints(tariffs?.matrixRecords?.["avo-i"])])locations.set(mapPointKey(p),p);
 for(const c of candidates){const key=mapPointKey(c.point);if(!locations.has(key))locations.set(key,c.point);}
 const occupied=[];
 for(const p of [...locations.values()].sort((a,b)=>Number(portalNumber(a))-Number(portalNumber(b)))){
  const key=mapPointKey(p),state=mapState(grouped.get(key),currentQuotes),number=String(portalNumber(p)),origin=[p.lat,p.lon],xy=map.latLngToLayerPoint(origin);
  let offset=markerOffsets.find(([dx,dy])=>occupied.every(q=>Math.hypot(xy.x+dx-q.x,xy.y+dy-q.y)>=32))??markerOffsets[0];
  const placed=L.point(xy.x+offset[0],xy.y+offset[1]);occupied.push(placed);
  const position=map.layerPointToLatLng(placed),displaced=offset[0]!==0||offset[1]!==0;
  if(displaced){
   const color=state==="chosen"?"#087a66":state==="review-portal"?"#a15f13":"#62778b";
   L.polyline([origin,position],{color,weight:1.4,opacity:.8,interactive:false}).addTo(markers);
   L.circleMarker(origin,{radius:2.5,color,weight:1,fillColor:color,fillOpacity:1,interactive:false}).addTo(markers);
  }
  const marker=L.marker(position,{icon:markerIcon(state+" portal-number",number,30),title:t("mapPointNumber")+" "+number+" · "+title(p),zIndexOffset:state==="other-portal"?0:400}).addTo(markers);
  const node=marker.getElement();if(node){node.dataset.portalNumber=number;node.dataset.portalKey=key;node.setAttribute("aria-label",t("mapPointNumber")+" "+number+" · "+title(p));}
  marker.bindPopup(()=>popup(p));markIndex.set(key,{marker,p});
 }
}
function renderLine(){
 if(!map||!lines)return;lines.clearLayers();
 const hasReturn=!!(isRound()&&returnRoute),zoom=map.getZoom(),journeys=[];
 for(const [leg,r,color] of [["outbound",route,"#1558bd"],["return",hasReturn?returnRoute:null,"#cc6415"]]){
  if(!r)continue;
  const projected=r.coords.map(c=>{const p=map.project([c[1],c[0]],zoom);return [p.x,p.y]});
  // Each leg is offset to its right in screen space, separating opposite directions.
  const shifted=offsetRoutePixels(projected,hasReturn?6:0);
  const ll=shifted.map(p=>map.unproject(L.point(...p),zoom));
  journeys.push({leg,color,ll,shifted});
 }
 for(const j of journeys)L.polyline(j.ll,{pane:"travelRoutes",className:"trip-halo",color:"#fff",weight:10,opacity:.95,interactive:false,lineCap:"round",lineJoin:"round"}).addTo(lines);
 for(const j of journeys)L.polyline(j.ll,{pane:"travelRoutes",className:"trip-stroke trip-"+j.leg,color:j.color,weight:6,opacity:1,interactive:false,lineCap:"round",lineJoin:"round",...(j.leg==="return"?{dashArray:"12 8"}:{})}).addTo(lines);
 for(const j of journeys)for(const arrow of routeArrows(j.shifted)){
  const glyph=el("span","trip-direction "+j.leg);glyph.style.transform="rotate("+arrow.angle+"deg)";
  const icon=L.divIcon({className:"trip-arrow-icon",html:glyph,iconSize:[17,17],iconAnchor:[8.5,8.5]});
  L.marker(map.unproject(L.point(...arrow.point),zoom),{pane:"travelDirections",icon,interactive:false,keyboard:false}).addTo(lines);
 }
 for(const [key,type,label] of [["origin","endpoint-a","A"],["destination","endpoint-b","B"]]){const p=chosen(key);if(p)L.marker([p.coordinates[1],p.coordinates[0]],{icon:markerIcon(type,label,29),interactive:false,zIndexOffset:500}).addTo(lines);}
}
function locate(p,preferredKey){
 if(!map)return;
 map.setView([p.lat,p.lon],16,{animate:false});
 renderMarkers();
 const target=markIndex.get(mapPointKey(p));
 L.popup({maxWidth:280}).setLatLng(target?.marker.getLatLng()??[p.lat,p.lon]).setContent(popup(target?.p??p,preferredKey)).openOn(map);
 $("tagMap").scrollIntoView({block:"center",behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
}
function fit(){if(!map)return;const v=route?[...route.coords,...(isRound()&&returnRoute?returnRoute.coords:[])].map(c=>[c[1],c[0]]):[chosen("origin"),chosen("destination")].filter(Boolean).map(p=>[p.coordinates[1],p.coordinates[0]]);const b=v.length?v:points.map(p=>[p.lat,p.lon]);if(b.length)map.fitBounds(b,{padding:[30,30],maxZoom:15});}
function renderMapStatus(){$("mapStatus").textContent=!map?t("mapUnavailable"):tileError?t("tileUnavailable"):t(route?"mapRoute":"mapReady");}
function render(){renderRoute();renderRows();renderLine();renderMapStatus();updateTime();}
function initMap(){
 if(!window.L){$("mapFallback").textContent=t("mapUnavailable");$("fitMap").disabled=true;render();return;}
 $("mapFallback").remove();map=L.map("tagMap",{scrollWheelZoom:false}).setView([-33.45,-70.65],11);
 map.createPane("travelRoutes").style.zIndex="390";map.createPane("travelDirections").style.zIndex="430";map.on("click",selectMapPoint);
 L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'}).on("tileerror",()=>{tileError=true;renderMapStatus()}).on("load",()=>renderMapStatus()).addTo(map);
 markers=L.layerGroup().addTo(map);lines=L.layerGroup().addTo(map);map.on("zoomend",()=>{renderMarkers();renderLine();});updatePickControls();render();fit();
}
async function loadData(){try{const r=await fetch("data/portal-geo-catalog.json?v=20261225-10");if(!r.ok)throw Error("HTTP "+r.status);const d=await r.json();if(d.publicationStatus!=="GEOGRAPHIC_CANDIDATES"||!Array.isArray(d.points)||d.points.some(p=>!Number.isFinite(p.lat)||!Number.isFinite(p.lon)||p.approvedForCalculation!==false)||new Set(d.points.map(p=>p.id)).size!==d.points.length)throw Error("invalid data");catalog=d;points=d.points.map(p=>({...p,directionHint:directionHint(p)}));pointNumbers=portalNumbering(points,tariffs?.matrixRecords?.["avo-i"]);names=new Map(d.coverage.map(c=>[c.id,c.name]));for(const c of d.coverage){const option=el("option","",c.name);option.value=c.id;$("concessionFilter").append(option)}if(route)recomputeCandidates();render();fit()}catch(e){loadFailed=true;render();console.warn("Geographic catalogue unavailable",e);}}
async function loadTariffs(){try{const r=await fetch("data/tariff-estimates.json?v=20261225-10");if(!r.ok)throw Error("HTTP "+r.status);const d=await r.json();if(d.schemaVersion!==1||!d.points||!d.holidays||!d.lastCheckedAtUtc)throw Error("invalid tariffs");tariffs=d;pointNumbers=portalNumbering(points,tariffs?.matrixRecords?.["avo-i"]);if(route)recomputeCandidates();render();}catch(e){tariffFailed=true;renderRoute();console.warn("Tariff snapshot unavailable",e);}}
for(const key of ["origin","destination"]){$(key+"Input").addEventListener("input",()=>edit(key));$(key+"Search").onclick=()=>explicitLookup(key);$(key+"Pick").onclick=()=>startMapPick(key);$(key+"Choice").onchange=()=>{const a=address[key],v=$(key+"Choice").value;a.choice=v===""?null:Number(v);a.status="";renderAddress(key);updateGoogle();invalidate();fit();};}
$("tripForm").addEventListener("submit",simulate);$("cancelPick").onclick=cancelMapPick;
$("shareResult").onclick=shareResult;$("copyResult").onclick=()=>{const summary=resultSummary();if(summary){clearShareFeedback();copyResult(summary);}};
$("clearRoute").onclick=()=>{if(busy)return;for(const key of ["origin","destination"]){$(key+"Input").value="";edit(key);}for(const id of ["arrivalDate","arrivalTime","returnDate","returnTime","fuelPrice","fuelEfficiency"])$(id).value="";$("vehicleCategory").value="1";document.querySelector('input[name="tripMode"][value="one"]').checked=true;tariffMode="auto";defaultDeparture();cache.clear();invalidate();fit();};
$("langEs").onclick=()=>setLanguage("es");$("langEn").onclick=()=>setLanguage("en");$("fitMap").onclick=fit;$("portalSearch").addEventListener("input",renderRows);$("concessionFilter").addEventListener("change",renderRows);for(const id of ["departureDate","departureTime","arrivalDate","arrivalTime","returnDate","returnTime"])$(id).addEventListener("input",()=>{updateTime();renderRoute();});
for(const id of ["fuelPrice","fuelEfficiency","vehicleCategory"])$(id).addEventListener("input",renderRoute);
document.querySelectorAll('input[name="tripMode"]').forEach(b=>b.addEventListener("change",()=>{
 updateGoogle();updateTime();
 if(!isRound()){returnRoute=null;returnRouteFailed=false;for(const key of crossingOverrides.keys())if(key.startsWith("return:"))crossingOverrides.delete(key);recomputeCandidates();render();fit();if(route)updateStatus(loadFailed?"routeNoCatalog":"routeDone");}
 else if(route){$("tripForm").requestSubmit();}
 else render();
}));
document.querySelectorAll("#tariffModes button").forEach(b=>b.onclick=()=>setTariffMode(b.dataset.mode));
defaultDeparture();setLanguage(language);loadData();loadTariffs();if(document.readyState==="complete")initMap();else window.addEventListener("load",initMap,{once:true});


