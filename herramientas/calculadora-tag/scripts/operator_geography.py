"""Descubrimiento de fuentes públicas de mapas de concesionarias (evidencia, no inferencia)."""
import argparse
import hashlib
import json
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlparse
from urllib.request import Request, urlopen

SOURCES = {
    "costanera-norte": "https://web.costaneranorte.cl/autopista/mapa/",
    "vespucio-sur": "https://www.vespuciosur.cl/autopista/mapa/",
    "vespucio-norte": "https://www.vne.cl/Home/Autopista",
}
class Scripts(HTMLParser):
    def __init__(self):
        super().__init__()
        self.src = []
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "script" and a.get("src"):
            self.src.append(a["src"])
def get(url, host):
    req = Request(url, headers={"User-Agent":"JCM-TAG-geodata/1.0 (public map data review)"})
    with urlopen(req, timeout=30) as r:
        p = urlparse(r.geturl())
        if p.scheme != "https" or p.hostname != host:
            raise ValueError("Redirect outside operator source")
        body = r.read(3_000_001)
        if len(body) > 3_000_000:
            raise ValueError("Document too large")
        return body
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--report-dir", type=Path, required=True)
    args = ap.parse_args()
    manifest = {"checkedAtUtc":datetime.now(timezone.utc).isoformat(),"sources":{}}
    for key, url in SOURCES.items():
        host = urlparse(url).hostname
        folder = args.report_dir/key
        folder.mkdir(parents=True,exist_ok=True)
        rec = {"page":url,"scripts":[],"errors":[]}
        manifest["sources"][key]=rec
        try:
            body = get(url,host)
            (folder/"page.html").write_bytes(body)
            rec["sha256"]=hashlib.sha256(body).hexdigest()
            parser=Scripts()
            parser.feed(body.decode("utf-8","replace"))
            for href in parser.src:
                u=urljoin(url,href)
                p=urlparse(u)
                if p.scheme != "https" or p.hostname != host:
                    continue
                if len(rec["scripts"])>=20:
                    break
                # Sólo scripts públicos de la página, sin solicitudes de sesión.
                path=f"script-{len(rec['scripts']):02d}.js"
                try:
                    script=get(u,host)
                    (folder/path).write_bytes(script)
                    rec["scripts"].append({"path":path,"url":u,"sha256":hashlib.sha256(script).hexdigest()})
                except Exception as exc:
                    rec["errors"].append({"url":u,"error":str(exc)})
        except Exception as exc:
            rec["errors"].append({"url":url,"error":str(exc)})
    (args.report_dir/"operator-map-manifest.json").write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print({k:{"scripts":len(v["scripts"]),"errors":len(v["errors"])} for k,v in manifest["sources"].items()})
if __name__=="__main__":
    main()
