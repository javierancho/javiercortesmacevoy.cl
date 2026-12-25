# Calculadora de TAG — investigación y desarrollo

Estado: motor, monitor automático de documentos MOP y primer mapa de preparación de recorridos en rama de desarrollo; cálculo no publicado. Ocho adaptadores MOP extraen candidatos estructurados y los conservan en un catálogo persistente versionado; fuentes complementarias de ocho operadores se descargan, se extraen cuando su formato lo permite y se contrastan en un catálogo independiente, pero aún no hay catálogo tarifario aprobado ni geolocalización validada. Ver scripts/README.md.

## Objetivo

Estimar el costo de un viaje con TAG habilitado en Santiago, permitiendo identificar un origen y destino, seleccionar y ordenar gráficamente los pórticos atravesados, indicar fecha, hora y duración del viaje, y comparar distintas horas de salida para la misma ruta. Mostrar el costo por pórtico y concesión, el costo total y los ahorros estimados. La selección manual prevalece sobre cualquier sugerencia automática.

## Arquitectura propuesta

- index.html: interfaz bilingüe ES/EN, adaptada al sitio existente.
- css/styles.css: presentación adaptable a móvil y escritorio.
- js/app.js: orquestación, selección gráfica de ruta y resultado.
- js/engine.mjs: motor puro de cálculo y comparación de horarios; sin dependencias.
- js/map.js: mapa Leaflet/OSM y selección de pórticos, con atribución.
- data/tariff-candidates.json: catálogo de candidatos extraídos, actualizado automáticamente, con fechas, fuentes y avisos de importes retenidos. Separado de los futuros datos aprobados por vigencia, coordenadas verificadas y calendario de feriados.
- data/operator-candidates.json y data/source-comparison.json: versiones de fuentes de concesionarias y comparación indicativa por fecha. No reemplazan el catálogo MOP ni implican aprobación.
- tests/engine.test.mjs: pruebas automáticas independientes de la interfaz.

Fuentes primarias: [MOP — Peajes y Pórticos](https://concesiones.mop.gob.cl/peajes-y-porticos/), publicaciones y avisos tarifarios de las concesionarias. La vigencia se debe comprobar por fecha, incluso si un viaje cruza medianoche o año.

## Modelo de datos del motor

Cada pórtico tiene ID único, nombre, concesión, tipo de cobro y períodos tarifarios. Los pórticos de tarifa fija por pasada tienen:

- id, name, concession, type: fixed_pass.
- tariffPeriods: validFrom y validTo (inclusive), source (fuente verificable), rates por categoría y franja, defaultBand, schedule (días y hora de inicio inclusive y término exclusivo), dayAliases opcional para reglas de feriados.
- Importes: enteros en centésimas de pesos chilenos, de modo que 14980 representa CLP 149,80. Se conserva la precisión hasta el total; la regla de presentación/facturación se validará con las concesionarias.
- Franja: TBFP, TBP, TS o FLAT; días: weekday, saturday, sunday y holiday.
- Los intervalos que cruzan medianoche se dividen explícitamente en reglas del día correspondiente. No se debe inferir el tratamiento de un feriado ni la banda por defecto cuando la fuente no lo especifica.

El calendario de feriados tiene validFrom, validTo y holidays (fechas AAAA-MM-DD). Debe verificarse antes de cargarlo en producción. Los datos de prueba son sintéticos y no constituyen tarifas reales.

La ruta es una lista ordenada de portalId y offsetMinutes desde la salida; un mismo pórtico puede repetirse. Cada pasada se valora a su fecha y hora estimadas. Se rechaza información sin cobertura o contradictoria; no se imputa cero.

Optimización: mismo recorrido, mismos desfases temporales, fecha/hora más temprana y tardía, paso configurable. Reporta empates, resultados y candidatos sin cobertura. Si faltan datos, no se declara un mínimo global. El ahorro se calcula contra la hora ingresada por el usuario, con el mismo supuesto de viaje.

## Límites técnicos pendientes

- Primera cobertura propuesta: autopistas urbanas de Santiago. Ampliación a rutas interurbanas en etapa posterior, previa validación de la fuente y modalidad de cobro.
- No se infiere la posición física del pórtico a partir del nombre del tramo: las coordenadas y el sentido se deben verificar.
- El tiempo por pórtico requiere desfases editables o una estimación de ruta, no distribución equidistante entre todos los pórticos. No se promete tráfico en tiempo real.
- El motor actual opera sobre tiempo civil de Chile continental. Antes de producción debe tratar o bloquear los intervalos que atraviesan cambios de hora oficial.
- Las concesiones con cobros por distancia, áreas, entradas/salidas o reglas especiales requieren adaptadores específicos; no se tratarán como pórticos fijos.
- Sólo viajes con TAG habilitado; sin cargos de arriendo, mora ni recargos por falta de TAG.
- La interfaz y la entrada en el índice del sitio se incorporarán al completar una cobertura tarifaria verificable.

## Pruebas

Desde la raíz del repositorio:

    node --test herramientas/calculadora-tag/tests/engine.test.mjs


## Geolocalización (24/12/2026)
Inventario separado de ubicaciones candidatas: `data/portal-geo-catalog.json`. Incluye 102 ubicaciones; 95 asociaciones candidatas a registros tarifarios, 7 ubicaciones sin enlace y ninguna aprobada para calcular. No se cuentan combinaciones de AVO I como pórticos físicos. Consulta inicial geográfica: MOP (86 puntos en el área de estudio; 39 de las concesiones seleccionadas), mapas oficiales de Costanera Norte (30) y Vespucio Sur (15), OSM (179 nodos en el área, 18 correspondencias inequívocas seleccionadas). Se conserva la evidencia de las fuentes y la fecha por fuente. El mapa MOP de Autopista Central sólo se enlaza por código: el sentido y tramo deben confirmarse. Vespucio Norte P11 tiene dos coincidencias y no se dibuja. AMB y Nororiente se muestran sin asociación a tarifa por pasada. AVO I queda pendiente.
- Geoservicio: https://rest-sit.mop.gob.cl/arcgis/rest/services/CCOP/INFRA_DGC/MapServer/3
- Costanera Norte: https://web.costaneranorte.cl/autopista/mapa/
- Vespucio Sur: https://www.vespuciosur.cl/autopista/mapa/
- OpenStreetMap contributors, ODbL 1.0: https://www.openstreetmap.org/copyright. `data/osm-geo-candidates.json` conserva por separado los datos comunitarios y su procedencia.
- El inventario puede regenerarse mediante `scripts/build_geo_catalog.py` a partir de los informes de `tag-geography.yml` y los candidatos de tarifa. Cambios de formato o identidades ambiguas requieren revisión; no se reemplaza el catálogo por una consulta parcial.
- La interfaz permite marcar A/B en el mapa Leaflet, agregar/ordenar/quitar puntos incluso repetidos, filtrar concesiones, seleccionar desde tabla y registrar fechas/horas. La polilínea es esquemática, no una ruta vial. El botón de calcular permanece desactivado hasta validar reglas, horarios, vigencias e identidades. Si falla el mapa externo, la tabla y edición manual siguen disponibles.
