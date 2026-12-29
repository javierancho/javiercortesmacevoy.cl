#!/usr/bin/env python3
"""Verify site-wide tracking and sitemap coverage without network access."""
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path
import re
import sys
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
BASE_URL = "https://javiercortesmacevoy.cl/"
LOADER = "assets/js/tracking.js"
REDIRECT = "herramientas/index.html"
SITEMAP_NS = {"sm": "http://www.sitemaps.org/schemas/sitemap/0.9"}
LEGACY = re.compile(
    r"googletagmanager\.com/gtag|clarity\.ms/tag/|cloudflareinsights\.com/beacon\.min\.js|data-cf-beacon|G-1M1TVZT13N|y1c670qxg2|debug_mode",
    re.I,
)


class Page(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.in_head = False
        self.in_script = False
        self.scripts = []
        self.script_text = []
        self.noindex = False
        self.redirects = []
        self.canonical = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "head":
            self.in_head = True
        if tag == "script":
            self.in_script = True
            self.scripts.append((attrs.get("src") or "", self.in_head))
        if tag == "meta":
            if (attrs.get("name") or "").lower() in {"robots", "googlebot"}:
                self.noindex |= bool(re.search(r"\bnoindex\b", attrs.get("content") or "", re.I))
            if (attrs.get("http-equiv") or "").lower() == "refresh":
                self.redirects.append(attrs.get("content") or "")
        if tag == "link" and "canonical" in (attrs.get("rel") or "").lower().split():
            self.canonical.append(attrs.get("href") or "")

    def handle_endtag(self, tag):
        if tag == "head":
            self.in_head = False
        if tag == "script":
            self.in_script = False

    def handle_data(self, data):
        if self.in_script:
            self.script_text.append(data)


def page_url(path):
    if path.name == "index.html":
        return BASE_URL + ("" if path.parent == Path(".") else path.parent.as_posix() + "/")
    return BASE_URL + path.as_posix()


def main():
    errors = []
    pages = sorted(
        path for path in ROOT.rglob("*")
        if path.is_file()
        and path.suffix.lower() in {".html", ".htm"}
        and not any(part.startswith(".") for part in path.relative_to(ROOT).parts)
    )
    seen_redirect = False
    indexable = set()
    tracked = 0

    for path in pages:
        relative = path.relative_to(ROOT)
        name = relative.as_posix()
        page = Page()
        page.feed(path.read_text(encoding="utf-8"))
        page.close()

        if any(LEGACY.search(src) for src, _ in page.scripts) or any(
            LEGACY.search(script) for script in page.script_text
        ):
            errors.append(f"{name}: etiqueta de seguimiento duplicada o debug_mode fuera del archivo central")

        expected = "../" * len(relative.parent.parts) + LOADER
        references = [
            (src, in_head) for src, in_head in page.scripts
            if src.split("?", 1)[0].endswith("/tracking.js")
            or src.split("?", 1)[0] == "tracking.js"
        ]

        if name == REDIRECT:
            seen_redirect = True
            if references or not page.noindex or page.redirects != ["0; url=../#herramientas"]:
                errors.append(f"{name}: la redirección debe ser inmediata, noindex y sin tracking duplicado")
            if page.canonical != [BASE_URL]:
                errors.append(f"{name}: canonical debe apuntar al inicio")
            continue

        if len(references) != 1 or references[0] != (expected, True):
            errors.append(f"{name}: se requiere exactamente una etiqueta en head con src={expected!r}")
        elif not (path.parent / expected).resolve().is_file():
            errors.append(f"{name}: no se encuentra el script compartido")
        else:
            tracked += 1

        if not page.noindex:
            indexable.add(page_url(relative))

    if not seen_redirect:
        errors.append(f"No existe la redirección esperada: {REDIRECT}")
    if not pages:
        errors.append("No se encontraron páginas HTML")

    try:
        root = ET.parse(ROOT / "sitemap.xml").getroot()
        locations = [
            (node.text or "").strip()
            for node in root.findall("sm:url/sm:loc", SITEMAP_NS)
        ]
        for url, count in Counter(locations).items():
            if count > 1:
                errors.append(f"Sitemap: URL duplicada {url}")
        for url in sorted(indexable - set(locations)):
            errors.append(f"Sitemap: falta {url}")
        for url in sorted(set(locations) - indexable):
            errors.append(f"Sitemap: URL no indexable o inexistente {url}")
    except (OSError, ET.ParseError) as exc:
        errors.append(f"Sitemap inválido: {exc}")

    if errors:
        print("\n".join(errors), file=sys.stderr)
        return 1

    print(f"Tracking: {tracked}/{len(pages) - 1} páginas funcionales; "
          f"1 redirección sin doble conteo; sitemap: {len(indexable)} URLs indexables.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
