# Monitor de tarifas oficiales MOP

Lee el índice oficial, identifica las ocho concesiones urbanas de Santiago, descarga sus PDF públicos por HTTPS, calcula SHA-256, extrae texto con la disposición de la tabla y genera evidencia y candidatos a revisión. Detecta cambios aun cuando el PDF conserva la misma URL.

## Uso

Python 3.10+ y Poppler (pdftotext); sin dependencias de Python externas.

    python -m unittest discover -s herramientas/calculadora-tag/tests -p 'test_*.py' -v
    python herramientas/calculadora-tag/scripts/mop_tariffs.py

.tag-monitor-report/report.json contiene el informe y la evidencia por concesión/huella. .tag-monitor-state/manifest.json guarda las huellas observadas anteriormente. Los cachés pueden perderse; en tal caso las fuentes se vuelven a marcar como nuevas. No se borran las huellas anteriores si falla una descarga.

## Automatización

El workflow se activa en cambios relevantes de la rama de desarrollo y conserva el informe como artefacto descargable por 30 días. Una vez integrado a la rama por defecto se ejecutará diariamente a las 06:15 UTC y estará disponible para ejecución manual. No escribe en main, ni tiene permiso de escritura, ni publica tarifas.

## Estado y límites

Se implementaron adaptadores de las ocho concesiones urbanas de Santiago. El informe de la edición 2026 comprobada contiene 139 filas/modelos de cobro: Acceso Vial AMB (1 tabla de tarifa fija), Vespucio Norte (17), Autopista Central (32), Costanera Norte (30), Vespucio Sur (15), Túnel San Cristóbal (2 sentidos), Acceso Nororiente (2 sectores), AVO I (40 combinaciones/áreas). Los valores se conservan en centésimas de pesos. No son 139 pórticos físicos.

- Los formatos de las tablas son específicos; si se cambia la estructura, falta una fila, o un campo deja de ser interpretable, el adaptador bloquea el documento en vez de inventar información.
- Vespucio Sur: la información de identidad se encuentra en trazos gráficos; el mapeo de filas se verificó visualmente para la huella exacta del PDF 2026. Una huella nueva conserva montos/horarios como candidatos sin identidad hasta volver a validar las filas.
- AVO I: incluye tarifas por km, combinaciones de pórtico de entrada/salida y cobro de área 2. Requiere un modelo de cálculo específico para no duplicar el cobro.
- Acceso Nororiente: valores normal/punta por sector; no hay horarios en el documento, por lo que quedan como parciales hasta conseguir fuente oficial adicional.
- Autopista Central: PA32 tiene intervalos TBP/TS superpuestos y PA37 presenta horario TBP sin valor de esa franja en la edición 2026. Costanera Norte: P9 sentido OP presenta intervalo de saturación de sábado sin importe TS explícito. Estas filas se marcan sin aplicar precedencias ni estimar valores.
- Túnel San Cristóbal separa columnas de usuarios TAG de las de infractores; Acceso Vial AMB separa cobro TAG y manual.
- La aprobación de todas las tarifas exige verificar vigencia, categorías, mapeo físico y reglas. Una fecha de edición no se presume vigencia anual.
- El validador realiza comprobaciones de importes, horarios y filas para las huellas oficiales conocidas; un PDF nuevo exige una nueva revisión. Las pruebas unitarias offline son sintéticas.
- El monitor sólo accede a HTTPS en concesiones.mop.gob.cl, incluyendo redirecciones válidas. No realiza escritura en main.

Fuente oficial: https://concesiones.mop.gob.cl/peajes-y-porticos/
