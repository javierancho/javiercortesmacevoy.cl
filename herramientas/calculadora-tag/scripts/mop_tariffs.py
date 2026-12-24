#!/usr/bin/env python3
"""Monitor de tarifarios oficiales. Genera candidatos, nunca publica tarifas."""
import argparse
import hashlib
import json
import re
import subprocess
import sys
import unicodedata
from datetime import datetime, timezone
from decimal import Decimal
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit, urlunsplit, unquote
from urllib.request import Request, build_opener, HTTPRedirectHandler

INDEX = "https://concesiones.mop.gob.cl/peajes-y-porticos/"
HOST = "concesiones.mop.gob.cl"
MAX_BYTES = 12 * 1024 * 1024
ALIASES = {
    "autopista-central": ("AUTOPISTA CENTRAL",),
    "vespucio-norte": ("VESPUCIO NORTE", "AUTOPISTA VESPUCIO NORTE"),
    "vespucio-sur": ("VESPUCIO SUR", "AUTOPISTA VESPUCIO SUR"),
    "avo-i": ("AVO I", "AVO 1", "AMERICO VESPUCIO ORIENTE"),
    "tunel-san-cristobal": ("TUNEL SAN CRISTOBAL",),
    "acceso-nororiente": ("ACCESO NORORIENTE",),
    "acceso-vial-amb": ("ACCESO VIAL",),
    "costanera-norte": ("COSTANERA NORTE",),
}


def norm(value):
    s = unicodedata.normalize("NFKD", value)
    s = "".join(c for c in s if not unicodedata.combining(c))
    return re.sub(r"[^A-Z0-9]+", " ", s.upper()).strip()


def trusted(url):
    p = urlsplit(url)
    if p.scheme != "https" or p.hostname != HOST or p.username or p.password or p.port not in (None, 443):
        raise ValueError("URL fuera del dominio MOP autorizado: " + url)
    return urlunsplit((p.scheme, p.netloc, p.path, p.query, ""))


class OfficialRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        trusted(newurl)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def fetch(url):
    req = Request(trusted(url), headers={"User-Agent": "JCM-TAG-tariff-monitor/1.0"})
    with build_opener(OfficialRedirect()).open(req, timeout=35) as res:
        trusted(res.geturl())
        blob = res.read(MAX_BYTES + 1)
        if len(blob) > MAX_BYTES:
            raise ValueError("Documento supera tamaño máximo")
        return blob


class Anchors(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.href = None
        self.label = []
        self.links = []

    def handle_starttag(self, tag, attrs):
        if tag == "a":
            self.href = dict(attrs).get("href")
            self.label = []

    def handle_data(self, data):
        if self.href is not None:
            self.label.append(data)

    def handle_endtag(self, tag):
        if tag == "a" and self.href is not None:
            self.links.append((self.href, " ".join(self.label)))
            self.href = None


def discover(html):
    parser = Anchors()
    parser.feed(html)
    result = {}
    for href, label in parser.links:
        url = urljoin(INDEX, href)
        if not urlsplit(url).path.lower().endswith(".pdf"):
            continue
        texts = [norm(label), norm(Path(unquote(urlsplit(url).path)).stem)]
        concession = next((k for k, aliases in ALIASES.items()
                           if any(v == a or v.startswith(a + " ") for v in texts for a in aliases)), None)
        if not concession:
            continue
        try:
            url = trusted(url)
        except ValueError:
            continue
        key = concession + "|" + url
        result[key] = {"key": key, "concession": concession, "source": url}
    return sorted(result.values(), key=lambda row: row["key"])


def digest(blob):
    return hashlib.sha256(blob).hexdigest()


def write_json(path, obj):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(obj, ensure_ascii=False, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    tmp.replace(path)


def read_json(path, default):
    return json.loads(path.read_text(encoding="utf-8")) if path.is_file() else default


def extract_text(pdf):
    run = subprocess.run(["pdftotext", "-layout", "-enc", "UTF-8", str(pdf), "-"],
                         capture_output=True, check=True, timeout=40)
    text = run.stdout.decode("utf-8", errors="strict")
    if len(text.strip()) < 50 or len(text) > MAX_BYTES:
        raise ValueError("Texto insuficiente o excesivo: revisar PDF/OCR")
    return text


def amount_hundredths(token):
    raw = token.strip().replace("$", "").replace(" ", "")
    if not re.fullmatch(r"(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?", raw):
        raise ValueError("Importe CLP no reconocido: " + token)
    value = Decimal(raw.replace(".", "").replace(",", ".")) * 100
    if value != value.to_integral_value() or not 0 <= value <= 100_000_000:
        raise ValueError("Importe fuera de validación")
    return int(value)


MONEY = re.compile(r"\$\s*(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{1,2})?(?![\d.,])")
YEAR = re.compile(r"PEAJES\s+TARIFAS\s+(20\d{2})", re.IGNORECASE)
AMB_ROWS = {
    "AUTOS Y CAMIONETAS": "1",
    "CAMIONES Y BUSES": "2",
    "CAMIONES CON REMOLQUE": "3",
    "MOTOS Y MOTONETAS": "4",
}


def extract_amb(text):
    """Piloto de tarifa fija AMB. No confundir PÓRTICO con MANUAL."""
    years = set(YEAR.findall(text))
    if len(years) != 1 or "ACCESO VIAL AMB" not in norm(text):
        raise ValueError("Título o año de AMB no reconocido")
    lines = text.splitlines()
    headers = [i for i, line in enumerate(lines) if re.search(r"\bPORTICO\s+MANUAL\b", norm(line))]
    if len(headers) != 1:
        raise ValueError("No se reconoce el orden PÓRTICO / MANUAL")
    starts = []
    for i, line in enumerate(lines):
        if i <= headers[0]:
            continue
        for label, category in AMB_ROWS.items():
            if norm(line).startswith(label):
                starts.append((i, category))
    if [cat for _, cat in starts] != ["1", "2", "3", "4"]:
        raise ValueError("Filas de categoría faltantes, duplicadas o reordenadas")
    rates, manual, evidence = {}, {}, []
    for ix, (start, cat) in enumerate(starts):
        end = starts[ix + 1][0] if ix + 1 < len(starts) else len(lines)
        rows = [(line, MONEY.findall(line)) for line in lines[start:end] if MONEY.search(line)]
        if len(rows) != 1 or len(rows[0][1]) != 2:
            raise ValueError("Se requieren dos importes en una fila para categoría " + cat)
        line, amounts = rows[0]
        toll, cash = map(amount_hundredths, amounts)
        if toll <= 0 or cash < toll:
            raise ValueError("Importe TAG/manual no plausible: " + cat)
        rates[cat] = {"FLAT": toll}
        manual[cat] = cash
        evidence.append({"category": cat, "text": line.strip()})
    return {
        "documentYearLabel": int(next(iter(years))),
        "candidateType": "fixed_pass", "defaultBand": "FLAT",
        "rates": rates, "manualRatesHundredths": manual, "schedule": [],
        "evidence": evidence,
        "missingBeforeApproval": ["verifiedPortalId", "verifiedValidity", "vehicleCategoryMapping", "verifiedDayRules"],
    }


from tariff_adapters import ADAPTERS as COMPLEX_ADAPTERS

ADAPTERS = {"acceso-vial-amb": extract_amb, **COMPLEX_ADAPTERS}


def candidate_for(concession, text, source_sha=None):
    if concession not in ADAPTERS:
        return {"status": "needs_adapter", "reason": "Formato de tabla aún no implementado", "structured": None}
    try:
        structured = ADAPTERS[concession](text) if concession == "acceso-vial-amb" else ADAPTERS[concession](text, source_sha)
        issues = [issue for record in structured.get("records", []) for issue in record.get("issues", [])]
        return {"status": "partial_pending_review" if issues else "parsed_pending_review", "structured": structured, "reviewIssueCount": len(issues)}
    except (ValueError, TypeError) as error:
        return {"status": "blocked", "reason": str(error), "structured": None}


def scan(state, report, downloader=fetch, extractor=extract_text):
    from collections import Counter
    state.mkdir(parents=True, exist_ok=True)
    report.mkdir(parents=True, exist_ok=True)
    manifest = state / "manifest.json"
    old = read_json(manifest, {}).get("documents", {})
    updated = dict(old)
    now = datetime.now(timezone.utc).isoformat()
    entries, errors = [], []
    try:
        docs = discover(downloader(INDEX).decode("utf-8", errors="strict"))
        missing = sorted(set(ALIASES) - {d["concession"] for d in docs})
        if missing:
            errors.append("Concesiones ausentes del índice: " + ", ".join(missing))
    except Exception as error:
        docs = []
        errors.append("No se pudo leer índice: " + str(error))

    for doc in docs:
        item = dict(doc)
        try:
            blob = downloader(doc["source"])
            if not blob.startswith(b"%PDF-"):
                raise ValueError("Respuesta no es PDF")
            sha = digest(blob)
            item["sha256"] = sha
            arch = state / "archive" / sha
            arch.mkdir(parents=True, exist_ok=True)
            pdf, txt = arch / "source.pdf", arch / "layout.txt"
            if not pdf.is_file() or digest(pdf.read_bytes()) != sha:
                pdf.write_bytes(blob)
                txt.unlink(missing_ok=True)
            if not txt.is_file():
                txt.write_text(extractor(pdf), encoding="utf-8")
            layout = txt.read_text(encoding="utf-8")
            previous = old.get(doc["key"])
            item["change"] = "new_source" if not previous else ("changed" if previous["sha256"] != sha else "unchanged")
            item["previousSha256"] = previous["sha256"] if previous else None
            item.update(candidate_for(doc["concession"], layout, sha))
            item["approvalRequired"] = True
            proof = report / "evidence" / doc["concession"] / sha
            proof.mkdir(parents=True, exist_ok=True)
            (proof / "source.pdf").write_bytes(blob)
            (proof / "layout.txt").write_text(layout, encoding="utf-8")
            write_json(proof / "candidate.json", item)
            updated[doc["key"]] = {"sha256": sha, "concession": doc["concession"], "source": doc["source"]}
            if item["status"] == "blocked":
                errors.append(doc["concession"] + ": " + item["reason"])
        except Exception as error:
            item.update(status="download_or_extract_error", reason=str(error), approvalRequired=True)
            errors.append(doc["concession"] + ": " + str(error))
        entries.append(item)

    counts = Counter(d["concession"] for d in docs)
    summary = {
        "checkedAtUtc": now, "index": INDEX, "documents": entries,
        "multipleSourceConcessions": sorted(k for k, v in counts.items() if v > 1),
        "previousSourcesNotInCurrentIndex": sorted(set(old) - {d["key"] for d in docs}),
        "errors": errors, "publicationStatus": "NOT_APPROVED",
        "note": "No cargar estos candidatos en la calculadora sin revisión.",
    }
    write_json(report / "report.json", summary)
    # Una descarga fallida no borra las huellas anteriores.
    write_json(manifest, {"documents": updated, "checkedAtUtc": now})
    print(json.dumps({
        "documents": len(entries),
        "newOrChanged": sum(e.get("change") in ("new_source", "changed") for e in entries),
        "parsedPendingReview": sum(e.get("status") == "parsed_pending_review" for e in entries),
        "partialPendingReview": sum(e.get("status") == "partial_pending_review" for e in entries),
        "needsAdapter": sum(e.get("status") == "needs_adapter" for e in entries),
        "structuredRows": sum(len(e["structured"].get("records", [e["structured"]])) for e in entries if e.get("structured")),
        "reviewIssues": sum(e.get("reviewIssueCount", 0) for e in entries),
        "errors": errors
    }, ensure_ascii=False))
    return 1 if errors else 0


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--state-dir", type=Path, default=Path(".tag-monitor-state"))
    p.add_argument("--report-dir", type=Path, default=Path(".tag-monitor-report"))
    args = p.parse_args()
    return scan(args.state_dir, args.report_dir)


if __name__ == "__main__":
    sys.exit(main())
