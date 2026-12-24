"""Consulta oficial de puntos de cobro; no autoriza tarifas ni infiere identidades."""
import argparse
import hashlib
import json
import math
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlencode, urlparse
from urllib.request import Request, urlopen

LAYER = "https://rest-sit.mop.gob.cl/arcgis/rest/services/CCOP/INFRA_DGC/MapServer/3"
# Área de estudio inicial: Gran Santiago y accesos norte/sur/oriente/poniente.
# WGS84, xmin,ymin,xmax,ymax; no representa límites administrativos.
BBOX = (-71.15, -34.05, -70.25, -32.95)
FIELDS = ("OBJECTID", "CONCESION", "PLAZA_PEAJE", "ID_PEAJE", "TIPO_PEAJE",
          "SENTIDO_TRA", "FECHA_ACTUALIZACION", "REGION", "PROVINCIA", "COMUNA",
          "KM", "FUENTE", "LEVANTAMIENTO", "ID_IDE", "GlobalID")

def source_url():
    return LAYER + "/query?" + urlencode({
        "where": "1=1", "geometry": ",".join(map(str, BBOX)),
        "geometryType": "esriGeometryEnvelope", "inSR": 4326,
        "spatialRel": "esriSpatialRelIntersects", "outFields": ",".join(FIELDS),
        "returnGeometry": "true", "outSR": 4326, "f": "json",
    })

def parse_response(raw, query, checked):
    body = json.loads(raw)
    if not isinstance(body, dict) or body.get("error") or body.get("exceededTransferLimit"):
        raise ValueError("Respuesta ArcGIS inválida o incompleta; no actualizar catálogo")
    sr = body.get("spatialReference", {})
    if sr.get("wkid") != 4326 and sr.get("latestWkid") != 4326:
        raise ValueError("El geoservicio no devolvió coordenadas WGS84")
    rows = body.get("features")
    if not isinstance(rows, list) or not rows:
        raise ValueError("Respuesta sin puntos")
    points = []
    seen = set()
    for row in rows:
        a, g = row.get("attributes", {}), row.get("geometry", {})
        x, y = g.get("x"), g.get("y")
        oid = a.get("OBJECTID")
        if (not isinstance(oid, int) or isinstance(oid, bool) or oid in seen
                or not isinstance(x, (float, int)) or isinstance(x, bool)
                or not isinstance(y, (float, int)) or isinstance(y, bool)
                or not math.isfinite(x) or not math.isfinite(y)
                or not (BBOX[0] <= x <= BBOX[2] and BBOX[1] <= y <= BBOX[3])):
            raise ValueError("Registro de ubicación inválido: " + str(oid))
        if not str(a.get("CONCESION") or "").strip():
            raise ValueError("Punto sin concesión: " + str(oid))
        seen.add(oid)
        attrs = {k: a.get(k) for k in FIELDS}
        points.append({"id": "mop-dgc-" + str(oid), "lat": y, "lon": x,
                       "attributes": attrs})
    points.sort(key=lambda p: p["attributes"]["OBJECTID"])
    return {"schemaVersion": 1, "publicationStatus": "GEOGRAPHIC_CANDIDATES",
            "source": {"layer": LAYER, "query": query, "attribution": "Dirección General de Concesiones, MOP",
                       "retrievedAtUtc": checked, "sha256": hashlib.sha256(raw).hexdigest(),
                       "crs": "EPSG:4326", "bbox": BBOX},
            "points": points}

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--report-dir", type=Path, required=True)
    args = ap.parse_args()
    query = source_url()
    req = Request(query, headers={"User-Agent": "JCM-TAG-geodata/1.0 (official data review)", "Accept": "application/json"})
    with urlopen(req, timeout=60) as response:
        p = urlparse(response.geturl())
        if p.scheme != "https" or p.hostname != "rest-sit.mop.gob.cl":
            raise ValueError("Redirección fuera del geoservicio")
        raw = response.read(10_000_001)
        if len(raw) > 10_000_000:
            raise ValueError("Respuesta demasiado grande")
    checked = datetime.now(timezone.utc).isoformat()
    result = parse_response(raw, query, checked)
    args.report_dir.mkdir(parents=True, exist_ok=True)
    (args.report_dir / "raw-response.json").write_bytes(raw)
    (args.report_dir / "mop-geo-candidates.json").write_text(
        json.dumps(result, ensure_ascii=False, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    print(f"{len(result['points'])} puntos oficiales recuperados.")
    from collections import Counter
    print(Counter((p["attributes"]["CONCESION"], p["attributes"]["TIPO_PEAJE"]) for p in result["points"]))

if __name__ == "__main__":
    main()
