# javiercortesmacevoy.cl
Sitio web personal y portafolio profesional de Javier Cortés Mac Evoy

## Seguimiento y sitemap

Todas las páginas HTML funcionales cargan `assets/js/tracking.js` una sola vez
dentro de `<head>`, con la ruta relativa correspondiente a su profundidad.
Este archivo centraliza Google Analytics, Microsoft Clarity y Cloudflare Web Analytics.
Cloudflare se instala manualmente porque el dominio utiliza DNS only.
No duplicar sus etiquetas ni activar `debug_mode` en las páginas. `assets/js/analytics.js`
es un registro propio independiente y no reemplaza el seguimiento compartido.

Al crear una página, agregar su URL a `sitemap.xml` si es indexable; las páginas
con `noindex` y la redirección `herramientas/index.html` quedan fuera del sitemap.
La redirección no carga seguimiento para evitar contar dos vistas.

Verificación local (también se ejecuta en GitHub Actions):

```sh
python3 scripts/check_tracking.py
node --test scripts/tests/tracking.test.cjs
```
