#!/usr/bin/env python3
"""Catálogo persistente de importes extraídos (NO APROBADOS).
Actualizar por identidad y categoría/franja; conservar el último importe si
la fuente no permite actualizarlo. Nunca inferir cero, vigencia ni aprobación.
"""
import argparse
import copy
import hashlib
import json
import re
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

from mop_tariffs import ALIASES, trusted
from validate_report import EXPECTED, KNOWN, known_checks

SCHEMA = 1
CATEGORIES = {"1", "2", "3", "4"}
BANDS = {"FLAT", "TBFP", "TBP", "TS", "NORMAL", "PUNTA"}
STATUS = "NOT_APPROVED"


def date(value):
    t = datetime.fromisoformat(value)
    if t.tzinfo is None:
        raise ValueError("Fecha sin zona horaria")
    return t


def chile(value):
    return date(value).astimezone(ZoneInfo("America/Santiago")).strftime("%d/%m/%Y %H:%M")


def key_for(c, model, row):
    """Identidades estables, nunca nombre, posición de fila ni año."""
    def part(field):
        v = row.get(field)
        if not isinstance(v, (str, int)) or not str(v).strip() or "|" in str(v):
            raise ValueError("Identidad ausente: " + field)
        return str(v)
    if c == "acceso-vial-amb":
        fields = ["TAG"]
    elif model == "per_km" and c == "avo-i":
        fields = ["KM", part("area")]
    elif c == "acceso-nororiente":
        fields = [part("sector")]
    elif c == "tunel-san-cristobal":
        fields = [part("direction")]
    elif c == "avo-i":
        fields = [part("area"), part("model"), part("entryCode")]
        if row["model"] == "entry_exit":
            fields += [part("direction"), part("exitCode")]
        elif row["model"] != "area_fixed":
            raise ValueError("Modelo AVO desconocido")
    elif c in ("costanera-norte", "autopista-central"):
        fields = [part("axis"), part("direction"), part("code")]
    else:
        fields = [part("direction"), part("code")]
    return "|".join([c] + fields)


def source_for(doc, structured):
    sha = doc.get("sha256", "")
    if not re.fullmatch("[a-f0-9]{64}", sha):
        raise ValueError("Huella ausente o inválida")
    year = structured["documentYearLabel"]
    if type(year) is not int or not 2000 <= year <= 2099:
        raise ValueError("Año de edición inválido")
    source = {"url": trusted(doc["source"]), "sha256": sha, "documentYearLabel": year,
              "explicitValidity": structured.get("explicitValidity")}
    source_id = hashlib.sha256(json.dumps(source, sort_keys=True).encode()).hexdigest()
    return source_id, source


def amounts(row):
    """Incluye tarifas TAG y, por separado, otros cobros extraídos."""
    result = {}
    for cat, bands in row["rates"].items():
        if cat not in CATEGORIES or not isinstance(bands, dict):
            raise ValueError("Categoría no reconocida")
        for band, value in bands.items():
            if band not in BANDS:
                raise ValueError("Franja no reconocida")
            result[f"TAG/{cat}/{band}"] = value
    for cat, value in row.get("manualRatesHundredths", {}).items():
        if cat not in CATEGORIES:
            raise ValueError("Categoría manual desconocida")
        result[f"MANUAL/{cat}/FLAT"] = value
    return result


def extract_document(doc):
    c = doc["concession"]
    if doc.get("approvalRequired") is not True or doc.get("status") not in (
            "parsed_pending_review", "partial_pending_review"):
        raise ValueError(doc.get("reason") or "Documento sin extracción utilizable")
    s = doc["structured"]
    model = s["candidateType"]
    sid, source = source_for(doc, s)
    rows = s.get("records", [s])
    if not rows:
        raise ValueError("Sin filas en la fuente")
    if doc["sha256"] == KNOWN[c]:
        if len(rows) != EXPECTED[c]:
            raise ValueError("Cantidad de filas de la edición conocida alterada")
        known_checks(c, s, rows)
    candidates, unresolved = {}, []
    indexed = [(model, row) for row in rows]
    for area, rates in s.get("perKilometerHundredths", {}).items():
        indexed.append(("per_km", {"area": area, "rates": rates,
                        "reviewNotes": ["Tarifa por kilómetro; no sumar como pasada fija."]}))
    for m, row in indexed:
        try:
            key = key_for(c, m, row)
        except ValueError as exc:
            unresolved.append(f"Fila {row.get('sourceRow', '?')}: {exc}")
            continue
        if key in candidates:
            raise ValueError("Identidades duplicadas: " + key)
        cells = amounts(row)
        meta = {k: copy.deepcopy(v) for k, v in row.items()
                if k not in ("rates", "manualRatesHundredths", "evidence", "records",
                             "missingBeforeApproval", "candidateType", "documentYearLabel")}
        meta["model"] = row.get("model", m)
        if c == "acceso-nororiente" and doc["sha256"] == KNOWN[c]:
            meta.setdefault("issues", []).append(
                "Edición MOP 2026: asignación Oriente/Poniente en discrepancia con la publicación de la concesionaria; no usar sin conciliación.")
        candidates[key] = (meta, cells)
    return sid, source, candidates, unresolved


def empty():
    return {"schemaVersion": SCHEMA, "publicationStatus": STATUS, "sources": {},
            "records": {}, "lastCheckedAtUtc": None, "lastSuccessfulExtractionAtUtc": None,
            "lastCompleteExtractionAtUtc": None, "lastValueChangeAtUtc": None}


def validate_previous(previous):
    if previous.get("schemaVersion") != SCHEMA or previous.get("publicationStatus") != STATUS:
        raise ValueError("Catálogo anterior incompatible; no sobrescribir")
    sources = previous["sources"]
    for key, row in previous["records"].items():
        if key.split("|")[0] not in ALIASES or row["sourceId"] not in sources:
            raise ValueError("Catálogo anterior contiene referencia inválida")
        for cell in row["charges"].values():
            if (type(cell["amountHundredths"]) is not int or cell["amountHundredths"] <= 0
                    or cell["sourceId"] not in sources):
                raise ValueError("Catálogo anterior contiene importe inválido")
            date(cell["lastConfirmedAtUtc"])
            date(cell["lastChangedAtUtc"])


def merge(previous, report):
    validate_previous(previous)
    if report.get("publicationStatus") != STATUS:
        raise ValueError("Informe no autorizado o incompatible")
    now = report["checkedAtUtc"]
    date(now)
    if previous.get("lastCheckedAtUtc") and date(now) < date(previous["lastCheckedAtUtc"]):
        raise ValueError("Informe anterior al último intento; no sobrescribir")
    db = copy.deepcopy(previous)
    db["lastCheckedAtUtc"] = now
    sources, records = db["sources"], db["records"]
    docs = defaultdict(list)
    for doc in report["documents"]:
        if doc["concession"] not in ALIASES:
            raise ValueError("Concesión desconocida en informe")
        docs[doc["concession"]].append(doc)
    notices, seen, concession_results = [], set(), {}
    refreshed, changed = 0, 0

    def retain(cell, reason):
        cell["status"] = "retained"
        cell["reason"] = reason

    def retain_row(key, reason):
        row = records[key]
        row["status"] = "retained"
        row["reason"] = reason
        for cell in row["charges"].values():
            retain(cell, reason)

    for c in sorted(ALIASES):
        old_keys = {k for k in records if k.startswith(c + "|")}
        try:
            if len(docs[c]) != 1:
                raise ValueError("Fuente ausente del índice" if not docs[c] else
                                 "Múltiples documentos; edición aplicable ambigua")
            sid, source, candidates, unresolved = extract_document(docs[c][0])
            prior_years = [sources[records[k]["sourceId"]]["documentYearLabel"] for k in old_keys]
            if prior_years and source["documentYearLabel"] < max(prior_years):
                raise ValueError("Edición anterior a la última extraída")
            if not candidates:
                raise ValueError("No se pudieron identificar filas: " + "; ".join(unresolved))
            sources[sid] = source
        except (ValueError, KeyError, TypeError, AttributeError) as exc:
            reason = str(exc)
            concession_results[c] = {"status": "retained" if old_keys else "unavailable",
                                      "reason": reason}
            notices.append({"concession": c, "reason": reason})
            for k in old_keys:
                retain_row(k, reason)
            continue

        missing_keys = old_keys - set(candidates)
        for k in missing_keys:
            retain_row(k, "Registro no identificado en la nueva extracción")
        for msg in unresolved:
            notices.append({"concession": c, "reason": msg})

        partial = bool(missing_keys or unresolved)
        for key, (meta, values) in candidates.items():
            old = records.get(key, {})
            charges = copy.deepcopy(old.get("charges", {}))
            unavailable = []
            # Si una franja requerida no aparece, no inventar un importe ni silencio.
            expected = {f"TAG/{cat}/{rule['band']}" for rule in (meta.get("schedule") or [])
                        for cat in CATEGORIES}
            if meta.get("defaultBand"):
                expected |= {f"TAG/{cat}/{meta['defaultBand']}" for cat in CATEGORIES}
            for charge in sorted(set(values) | set(charges) | expected):
                value = values.get(charge)
                if type(value) is int and 0 < value <= 100_000_000:
                    prior = charges.get(charge)
                    modified = prior is None or prior["amountHundredths"] != value
                    charges[charge] = {"amountHundredths": value, "sourceId": sid,
                                       "lastConfirmedAtUtc": now,
                                       "lastChangedAtUtc": now if modified else prior["lastChangedAtUtc"],
                                       "status": "extracted"}
                    refreshed += 1
                    changed += int(modified)
                else:
                    reason = "Importe ausente, no aplicable o inválido en la nueva extracción; requiere revisión"
                    if charge in charges:
                        retain(charges[charge], reason)
                    else:
                        unavailable.append({"charge": charge, "reason": reason})
            stale = sum(v["status"] == "retained" for v in charges.values())
            partial |= bool(stale or unavailable or meta.get("issues"))
            records[key] = {"concession": c, "metadata": meta, "sourceId": sid,
                            "lastIdentifiedAtUtc": now, "charges": charges,
                            "unavailable": unavailable,
                            "status": "partial" if stale or unavailable or meta.get("issues") else "extracted"}
            seen.add(key)
        concession_results[c] = {"status": "partial" if partial else "extracted",
                                  "identifiedRecords": len(candidates), "sourceId": sid}
    if refreshed:
        db["lastSuccessfulExtractionAtUtc"] = now
    if changed:
        db["lastValueChangeAtUtc"] = now
    if all(v["status"] == "extracted" for v in concession_results.values()) and not report.get("errors"):
        db["lastCompleteExtractionAtUtc"] = now

    # Una nota por registro y fecha; todos los importes retenidos siguen
    # identificados individualmente en charges, incluso con varias fechas.
    retained, unavailable, flagged = 0, 0, 0
    for key, row in sorted(records.items()):
        grouped = defaultdict(list)
        for charge, cell in row["charges"].items():
            if cell["status"] == "retained":
                retained += 1
                grouped[(cell["lastConfirmedAtUtc"], cell["reason"])].append(charge)
        for (stamp, reason), charges in sorted(grouped.items()):
            notices.append({"recordId": key, "concession": row["concession"],
                            "charges": sorted(charges), "lastConfirmedAtUtc": stamp,
                            "reason": reason,
                            "message": f"{key}: no se actualizaron {', '.join(sorted(charges))}. "
                                       f"Se conserva el último importe extraído el {chile(stamp)} (hora de Chile)."})
        if row["unavailable"]:
            unavailable += len(row["unavailable"])
            notices.append({"recordId": key, "concession": row["concession"],
                            "charges": [v["charge"] for v in row["unavailable"]],
                            "reason": "No existe importe previo; sin valor, nunca cero"})
        if row["metadata"].get("issues"):
            flagged += 1
            notices.append({"recordId": key, "concession": row["concession"],
                            "reason": "; ".join(row["metadata"]["issues"])})

    db["concessions"] = concession_results
    db["summary"] = {"records": len(records), "identifiedThisRun": len(seen),
                     "chargesRefreshed": refreshed, "chargesChanged": changed,
                     "chargesRetained": retained, "chargesUnavailable": unavailable,
                     "recordsWithReviewIssues": flagged}
    db["notices"] = notices
    db["scanErrors"] = report.get("errors", [])
    last = db["lastSuccessfulExtractionAtUtc"]
    db["note"] = (f"Última consulta: {chile(now)} (hora de Chile). " +
                  (f"Última extracción exitosa: {chile(last)}. " if last else
                   "Sin extracción exitosa. ") +
                  (f"Último cambio de importe: {chile(db['lastValueChangeAtUtc'])}. " if db["lastValueChangeAtUtc"] else "") +
                  f"{retained} importes retenidos; {unavailable} sin valor disponible. "
                  "Importes extraídos pendientes de aprobación; no son tarifas publicadas.")
    return db


def write_catalog(path, data):
    """Una línea por registro para limitar tamaño y facilitar diferencias en Git."""
    def compact(obj):
        return json.dumps(obj, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    parts = []
    for key, value in sorted(data.items()):
        if key in ("records", "sources"):
            body = ",\n".join("    " + compact(k) + ": " + compact(v) for k, v in sorted(value.items()))
            parts.append("  " + compact(key) + ": {\n" + body + "\n  }")
        else:
            parts.append("  " + compact(key) + ": " + compact(value))
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text("{\n" + ",\n".join(parts) + "\n}\n", encoding="utf-8")
    tmp.replace(path)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--report", type=Path, required=True)
    parser.add_argument("--catalog", type=Path, required=True)
    args = parser.parse_args()
    previous = json.loads(args.catalog.read_text(encoding="utf-8")) if args.catalog.exists() else empty()
    report = json.loads(args.report.read_text(encoding="utf-8"))
    catalog = merge(previous, report)
    # Formato JSON legible, versionado en Git; reemplazo atómico.
    write_catalog(args.catalog, catalog)
    print(json.dumps(catalog["summary"], ensure_ascii=False))
    print(catalog["note"])


if __name__ == "__main__":
    main()
