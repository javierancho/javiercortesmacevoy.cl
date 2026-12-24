"""Inventario complementario OSM. Los puntos comunitarios no validan tarifas."""
import argparse
import hashlib
import json
import math
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlencode, urlparse
from urllib.request import Request, urlopen
from mop_geography import BBOX

ENDPOINT = "https://overpass.private.coffee/api/interpreter"
SOUTH, WEST, NORTH, EAST = BBOX[1], BBOX[0], BBOX[3], BBOX[2]
QUERY = f'''[out:json][timeout:45];
(
  node["highway"="toll_gantry"]({SOUTH},{WEST},{NORTH},{EAST});
  node["barrier"="toll_booth"]({SOUTH},{WEST},{NORTH},{EAST});
);
out meta;'''

def parse_response(raw, checked):
    data = json.loads(raw)
    if data.get("remark") or not isinstance(data.get("elements"), list):
        raise ValueError("Respuesta incompleta del servicio Overpass")
    points = []
    ids = set()
    for x in data["elements"]:
        tags = x.get("tags", {})
        lat, lon, id_ = x.get("lat"), x.get("lon"), x.get("id")
        if (x.get("type") != "node" or isinstance(id_, bool) or not isinstance(id_, int) or id_ in ids
                or not isinstance(lat, (int, float)) or not math.isfinite(lat)
                or not isinstance(lon, (int, float)) or not math.isfinite(lon)
                or not (SOUTH <= lat <= NORTH and WEST <= lon <= EAST)):
            raise ValueError("Nodo OSM inválido: " + str(id_))
        if tags.get("highway") != "toll_gantry" and tags.get("barrier") != "toll_booth":
            raise ValueError("Nodo sin etiqueta de cobro")
        ids.add(id_)
        # No conservamos nombres de colaboradores ni metadatos de cuenta.
        tags = {k: v for k, v in tags.items() if k in {"name","ref","operator","brand","network","direction","highway","barrier","toll","payment:electronic","payment:tag","description"}}
        points.append({"id": "osm-node-" + str(id_), "nodeId": id_, "lat": lat, "lon": lon,
                       "lastEditedUtc": x.get("timestamp"), "version": x.get("version"), "tags": tags})
    if not points:
        raise ValueError("No se recibieron nodos")
    points.sort(key=lambda p: p["nodeId"])
    return {"schemaVersion": 1, "publicationStatus": "GEOGRAPHIC_CANDIDATES", "source":
            {"endpoint": ENDPOINT, "query": QUERY, "retrievedAtUtc": checked,
             "osmBaseUtc": data.get("osm3s", {}).get("timestamp_osm_base"), "sha256": hashlib.sha256(raw).hexdigest(),
             "attribution": "© OpenStreetMap contributors", "license": "ODbL 1.0",
             "licenseUrl": "https://www.openstreetmap.org/copyright", "crs": "EPSG:4326", "bbox": BBOX},
            "points": points}

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--report-dir", type=Path, required=True)
    args = ap.parse_args()
    req = Request(ENDPOINT + "?" + urlencode({"data": QUERY}), headers={
        "User-Agent": "JCM-TAG-geodata/1.0 (bounded data review)", "Accept": "application/json"})
    with urlopen(req, timeout=80) as response:
        p = urlparse(response.geturl())
        if p.scheme != "https" or p.hostname != "overpass.private.coffee":
            raise ValueError("Redirección fuera del servicio")
        raw = response.read(10_000_001)
        if len(raw) > 10_000_000:
            raise ValueError("Respuesta demasiado grande")
    result = parse_response(raw, datetime.now(timezone.utc).isoformat())
    args.report_dir.mkdir(parents=True, exist_ok=True)
    (args.report_dir / "osm-geo-candidates.json").write_text(
        json.dumps(result, ensure_ascii=False, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    print(f"{len(result['points'])} ubicaciones complementarias OSM.")

if __name__ == "__main__":
    main()
