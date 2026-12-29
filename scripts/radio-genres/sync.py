#!/usr/bin/env python3
"""Build compact, metadata-only genre indexes from Radio Browser. No audio requests."""
from collections import Counter, defaultdict
from datetime import datetime, timezone
import gzip
import json
from pathlib import Path
import re
import shutil
import tempfile
from urllib.parse import urlencode
from urllib.request import Request, urlopen
import uuid

ROOT = Path(__file__).resolve().parents[2]
OUTPUT = ROOT / "herramientas/radio-global/data/genres"
PRIMARY = "https://de1.api.radio-browser.info/json"
DISCOVERY = "https://all.api.radio-browser.info/json/servers"
PAGE_SIZE = 10000
USER_AGENT = "RadioGlobal-javiercortesmacevoy.cl/genre-index"


def fetch_json(url):
    request = Request(url, headers={
        "User-Agent": USER_AGENT, "Accept": "application/json", "Accept-Encoding": "gzip"
    })
    with urlopen(request, timeout=120) as response:
        content = response.read()
        if response.headers.get("Content-Encoding", "").lower() == "gzip":
            content = gzip.decompress(content)
        return json.loads(content.decode("utf-8"))


def mirrors():
    try:
        servers = fetch_json(DISCOVERY)
        return list(dict.fromkeys(
            "https://" + item["name"] + "/json"
            for item in servers if isinstance(item, dict)
            and re.fullmatch(r"[a-z0-9-]+\.api\.radio-browser\.info", str(item.get("name", "")), re.I)
        ))
    except Exception as error:
        print("No fue posible descubrir servidores alternativos:", type(error).__name__)
        return []


def download_stations(base):
    stats = fetch_json(base + "/stats")
    expected = int(stats.get("stations", 0))
    if expected < 1:
        raise ValueError("El directorio no informó un total válido")
    by_id = {}
    offset = 0
    # Paged metadata requests; fetch one server only for a consistent snapshot.
    while True:
        query = urlencode({"hidebroken": "false", "order": "name", "reverse": "false",
                           "offset": offset, "limit": PAGE_SIZE})
        data = fetch_json(base + "/stations/search?" + query)
        if not isinstance(data, list):
            raise ValueError("Respuesta de emisoras no válida")
        for station in data:
            if not isinstance(station, dict):
                continue
            station_id = station.get("stationuuid")
            try:
                uuid.UUID(str(station_id))
            except (ValueError, TypeError, AttributeError):
                continue
            by_id[station_id] = station
        print(f"{base}: offset {offset}, recibidas {len(data)}, únicas {len(by_id)}")
        offset += len(data)
        if len(data) < PAGE_SIZE:
            break
        if offset > expected + PAGE_SIZE * 3:
            raise ValueError("Paginación sin fin o directorio inconsistente")
    # A small difference is normal in a live catalog. Never replace an index
    # with an empty or materially incomplete snapshot.
    if len(by_id) < max(1, expected * 0.98):
        raise ValueError(f"Catálogo incompleto: {len(by_id)} de aproximadamente {expected}")
    return list(by_id.values())


def tags_of(station):
    tags = station.get("tags")
    if not isinstance(tags, str):
        return []
    return sorted({part.strip().lower() for part in tags.split(",") if part.strip()})


def country_of(station):
    code = str(station.get("countrycode") or "").upper().strip()
    return code if re.fullmatch(r"[A-Z]{2}", code) else ""


def int_or_zero(value):
    try:
        return max(0, int(value or 0))
    except (ValueError, TypeError, OverflowError):
        return 0


def build_indexes(stations):
    groups = defaultdict(lambda: {"tags": Counter(), "generic": [], "count": 0})
    for station in stations:
        code = country_of(station)
        tags = tags_of(station)
        scopes = ["ALL"] + ([code] if code else [])
        for scope in scopes:
            group = groups[scope]
            group["count"] += 1
            group["tags"].update(tags)
            if not tags:
                group["generic"].append([
                    station["stationuuid"], str(station.get("name") or ""),
                    int_or_zero(station.get("bitrate")), code,
                    int_or_zero(station.get("votes"))
                ])
    return groups


def dump(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")


def publish(stations, output=OUTPUT):
    groups = build_indexes(stations)
    if not groups["ALL"]["count"]:
        raise ValueError("No publicar un catálogo sin emisoras")
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="radio-genres-", dir=output.parent) as temp:
        staged = Path(temp) / "index"
        manifest = {
            "updatedAt": datetime.now(timezone.utc).replace(microsecond=0).isoformat(),
            "stationCount": groups["ALL"]["count"],
            "genericCount": len(groups["ALL"]["generic"]),
            "countries": sorted(scope for scope in groups if scope != "ALL"),
            "tagCount": len(groups["ALL"]["tags"])
        }
        for scope, group in sorted(groups.items()):
            rows = sorted(group["generic"], key=lambda row: (-row[4], row[0]))
            dump(staged / (scope + ".json"), {
                "tags": sorted(group["tags"]),
                "genericCount": len(rows),
                "stationCount": group["count"]
            })
            dump(staged / "generic" / (scope + ".json"), {"rows": rows})
        dump(staged / "manifest.json", manifest)
        # Write an entirely valid index before replacing any existing files.
        if output.exists():
            shutil.rmtree(output)
        shutil.move(staged, output)
    print(json.dumps(manifest, ensure_ascii=False))


def main():
    errors = []
    for base in [PRIMARY] + [b for b in mirrors() if b != PRIMARY][:3]:
        try:
            publish(download_stations(base))
            return
        except Exception as error:
            errors.append(str(error))
            print(f"Error consultando {base}: {error}")
    raise SystemExit("No se publicó un índice nuevo: " + "; ".join(errors))


if __name__ == "__main__":
    main()
