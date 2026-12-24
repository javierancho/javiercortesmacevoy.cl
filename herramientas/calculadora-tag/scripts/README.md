# Monitor de tarifas oficiales MOP

Lee el índice oficial, identifica las ocho concesiones urbanas de Santiago, descarga sus PDF públicos por HTTPS, calcula SHA-256, extrae texto con la disposición de la tabla y genera evidencia y candidatos a revisión. Detecta cambios aun cuando el PDF conserva la misma URL.

## Uso

Python 3.10+ y Poppler (pdftotext); sin dependencias de Python externas.

    python -m unittest discover -s herramientas/calculadora-tag/tests -p 'test_*.py' -v
    python herramientas/calculadora-tag/scripts/mop_tariffs.py

.tag-monitor-report/report.json contiene el informe y la evidencia por concesión/huella. .tag-monitor-state/manifest.json guarda las huellas observadas anteriormente. Los cachés pueden perderse; en tal caso las fuentes se vuelven a marcar como nuevas. No se borran las huellas anteriores si falla una descarga.

## Automatización

El workflow se activa en cambios relevantes de la rama de desarrollo y conserva el informe como artefacto descargable por 30 días. Una vez integrado a la rama por defecto se ejecutará diariamente a las 06:15 UTC y estará disponible para ejecución manual. El trabajo de consulta tiene permiso de sólo lectura. Un segundo trabajo con permiso de escritura consolida exclusivamente el catálogo y hace un commit no forzado en la rama de desarrollo; una vez que se integre el workflow en la rama por defecto, también podrá actualizar allí el archivo de candidatos. No publica tarifas aprobadas. Si falla una concesión, el informe parcial se conserva y se actualizan las otras; una imposibilidad de guardar en Git no se declara exitosa.

## Estado y límites

Se implementaron adaptadores de las ocho concesiones urbanas de Santiago. El informe de la edición 2026 comprobada contiene 139 filas/modelos de cobro: Acceso Vial AMB (1 tabla de tarifa fija), Vespucio Norte (17), Autopista Central (32), Costanera Norte (30), Vespucio Sur (15), Túnel San Cristóbal (2 sentidos), Acceso Nororiente (2 sectores), AVO I (40 combinaciones/áreas). Los valores se conservan en centésimas de pesos. No son 139 pórticos físicos.

- Los formatos de las tablas son específicos; si se cambia la estructura, falta una fila, o un campo deja de ser interpretable, el adaptador bloquea el documento en vez de inventar información.
- Vespucio Sur: la información de identidad se encuentra en trazos gráficos; el mapeo de filas se verificó visualmente para la huella exacta del PDF 2026. Una huella nueva conserva montos/horarios como candidatos sin identidad hasta volver a validar las filas.
- AVO I: incluye tarifas por km, combinaciones de pórtico de entrada/salida y cobro de área 2. Requiere un modelo de cálculo específico para no duplicar el cobro.
- Acceso Nororiente: valores normal/punta por sector; no hay horarios en el documento y la edición MOP 2026 presenta una discrepancia de los sectores Oriente/Poniente con la publicación de la concesionaria. Se conserva la extracción original como candidato con revisión obligatoria, sin corregir por inferencia.
- Autopista Central: PA32 tiene intervalos TBP/TS superpuestos y PA37 presenta horario TBP sin valor de esa franja en la edición 2026. Costanera Norte: P9 sentido OP presenta intervalo de saturación de sábado sin importe TS explícito. Estas filas se marcan sin aplicar precedencias ni estimar valores.
- Túnel San Cristóbal separa columnas de usuarios TAG de las de infractores; Acceso Vial AMB separa cobro TAG y manual.
- La aprobación de todas las tarifas exige verificar vigencia, categorías, mapeo físico y reglas. Una fecha de edición no se presume vigencia anual.
- El validador realiza comprobaciones de importes, horarios y filas para las huellas oficiales conocidas; un PDF nuevo exige una nueva revisión. Las pruebas unitarias offline son sintéticas.
- El monitor sólo accede a HTTPS en concesiones.mop.gob.cl, incluyendo redirecciones válidas. No modifica main durante el desarrollo.

Fuente oficial: https://concesiones.mop.gob.cl/peajes-y-porticos/

## Base persistente y continuidad de servicio

`../data/tariff-candidates.json` es un catálogo JSON versionado en Git, independiente de la caché y de la caducidad de los artefactos. Contiene los importes extraídos y su procedencia, horarios y estado de revisión; **no es aún una lista de tarifas aprobadas para calcular viajes**. No necesita servidor ni base SQL. El historial de Git permite recuperar versiones anteriores.

    python herramientas/calculadora-tag/scripts/tariff_catalog.py --report .tag-monitor-report/report.json --catalog herramientas/calculadora-tag/data/tariff-candidates.json

- La clave se construye con concesión, eje, sentido, código/sector o combinación entrada-salida, más modalidad de cobro, categoría vehicular y franja. No usa el nombre ni el orden de fila. AVO conserva además dos registros independientes de tarifas por km; no representan pórticos adicionales.
- Cada importe positivo tiene fuente con URL, SHA-256 y año del documento, fecha de última confirmación y fecha de último cambio de valor. Los importes mantienen las centésimas de CLP.
- Un importe nuevo recuperado sustituye al anterior; al reconfirmar el mismo valor avanza la fecha de confirmación, no la de cambio. Un dato ausente, n/a, inválido o cero no pisa un importe existente: se marca `retained`, conserva su monto y fecha originales y se genera una nota por registro/franjas y fecha. No equivale a validar que la tarifa antigua sigue vigente, o que una franja eliminada sigue aplicando.
- Si una tarifa requerida nunca se extrajo, queda en `unavailable`, sin importe; nunca se asigna cero. Si un documento completo está bloqueado, es ambiguo, es de una edición inferior o no se puede descargar, se mantienen todos sus registros previos. Una fila sin identidad fiable no puede actualizar otra por posición.
- `lastCheckedAtUtc`, `lastSuccessfulExtractionAtUtc` (al menos un importe), `lastCompleteExtractionAtUtc` (todas las concesiones sin incidencias) y `lastValueChangeAtUtc` se conservan separadamente. `note`, `notices` y `summary` sirven a la futura interfaz; las notas presentan fecha y hora de Chile. Una reconfirmación no equivale a cambio de monto ni aprobación.
- Un fallo de infraestructura que no llegue a generar un informe impide actualizar el catálogo; la última versión queda en Git y GitHub Actions indica el fallo.
- La vigencia efectiva, los conflictos de fuente y los horarios deben conciliarse antes de permitir el cálculo con tarifas retenidas o nuevas. En producción se deberá distinguir expresamente si una estimación emplea un importe anterior y nunca imputar cargos a cero ni asumir una franja eliminada. Mantener el catálogo de candidatos separado del futuro catálogo autorizado.


## Fuentes complementarias de concesionarias

`operator_sources.py` consulta ocho páginas de operadores oficiales por HTTPS con lista de dominios permitidos por concesión (también en redirecciones), descubre documentos del año corriente y siguiente por enlace real, conserva HTML/PDF/texto con SHA-256 como evidencia y genera un catálogo independiente de candidatos. Requiere Python 3.12, Poppler y lxml. No necesita API comercial.

    python -m pip install lxml==6.1.1
    python herramientas/calculadora-tag/scripts/operator_sources.py --report-dir .tag-operator-report --catalog herramientas/calculadora-tag/data/operator-candidates.json
    python herramientas/calculadora-tag/scripts/operator_comparison.py --mop herramientas/calculadora-tag/data/tariff-candidates.json --operator herramientas/calculadora-tag/data/operator-candidates.json --output herramientas/calculadora-tag/data/source-comparison.json

Los candidatos se guardan por versión y vigencia explícita, no se eliminan si una consulta falla. Las tarifas futuras no sustituyen las vigentes. Si sólo se publica el inicio, el fin se mantiene nulo y esa versión no interviene en la comparación hasta verificarlo. Cuando un índice delimita una edición histórica de alcance más restringido que el PDF, se guarda la intersección de ambas vigencias y las dos declaraciones originales. No se infiere una vigencia a partir del año de archivo.

- Tablas HTML: Costanera Norte, Vespucio Sur, Nororiente, AMB y AVO (por km).
- PDF con datos estructurados: Autopista Central (dos períodos 2026), AVO (combinaciones), AMB 2026/2027, Nororiente 2027 y Vespucio Sur 2027. Los horarios no extraídos quedan indeterminados; las tarifas no están aprobadas.
- Vespucio Norte y Túnel San Cristóbal: enlaces y documentos descargados, pero la edición vigente es gráfica, no se publica OCR como tarifa confirmada. El aviso histórico TSC tiene un formato todavía no adaptado. Costanera Norte 2027 también queda para validar identidad de las filas y sentido/eje.
- Comparación indicativa únicamente para la fecha consultada, entre candidatos MOP y documentos de operador de vigencia explícita recuperados en la última consulta. Se excluyen históricos, futuros, retenidos y de vigencia indeterminada. Se detectan coincidencias, diferencias y datos sólo en una fuente, sin sobrescribir MOP. No declara una aprobación de horarios, categorías o vigencia.
- El monitor automatizado conserva el catálogo y el informe de comparación en Git; el documento bruto queda como artefacto de revisión durante 30 días. El catálogo MOP continúa persistiendo si falla la consulta complementaria.
- La página AVO de 2026 tiene una URL específica de año; se deberá verificar su enlace a la nueva publicación cuando el operador cambie esa página. El resto de índices son páginas generales de tarifas.
