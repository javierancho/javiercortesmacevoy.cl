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

- Ocho fuentes urbanas de Santiago; si falta alguna, el informe indica error.
- Adaptador piloto Acceso Vial AMB: identifica cobros de pórtico de TAG habilitado, separándolos de los manuales. Las fechas de vigencia y el ID físico del pórtico no se deducen del título anual.
- Las otras siete fuentes se descargan y extraen como texto con estado needs_adapter. No se les imputa ningún monto.
- Todo candidato requiere validación contra PDF y reglas originales antes de transformarse al esquema del motor.
- Redirecciones fuera del dominio MOP se rechazan. Las pruebas offline emplean exclusivamente datos de prueba sintéticos.
- Validar el funcionamiento con una ejecución real de GitHub Actions: la prueba offline comprueba el código, no certifica la interpretación del documento real.

Fuente oficial: https://concesiones.mop.gob.cl/peajes-y-porticos/
