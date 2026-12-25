"""Cruce conservador de identidades; ningún enlace autoriza un importe.
Los datos OSM se mantienen atribuidos y diferenciados de las fuentes oficiales."""
import argparse, json, re, unicodedata, html
from collections import Counter
from pathlib import Path
from datetime import datetime, timezone

CONCESSIONS = {
 "autopista-central":"Autopista Central", "costanera-norte":"Costanera Norte",
 "vespucio-norte":"Vespucio Norte", "vespucio-sur":"Vespucio Sur",
 "tunel-san-cristobal":"Túnel San Cristóbal", "acceso-nororiente":"Acceso Nororiente",
 "acceso-vial-amb":"Acceso Vial AMB", "avo-i":"AVO I",
}
MOP_CONCESSIONS = {"Sistema Norte-Sur":"autopista-central",
 "Acceso Nor-Oriente a Santiago":"acceso-nororiente",
 "Acceso Vial Aeropuerto Arturo Merino Benítez":"acceso-vial-amb"}

def norm(text):
    t=unicodedata.normalize("NFKD",str(text or "")).encode("ascii","ignore").decode().lower()
    return " ".join(re.findall(r"[a-z0-9]+",t))
def point(id_,concession,code,name,direction,lat,lon,source,match=None,method=None,updated=None):
    if not (-34.05 <= lat <= -32.95 and -71.15 <= lon <= -70.25):
        raise ValueError("Ubicación fuera del área: "+id_)
    return {"id":id_,"concession":concession,"code":code,"name":name,"direction":direction,
       "lat":lat,"lon":lon,"source":source,"sourceUpdated":updated,
       "tariffRecordId":match,"matchMethod":method,"status":"candidate" if match else "unmatched",
       "approvedForCalculation":False}

def build(tariffs,mop,osm,folder):
    records=tariffs.get("records",tariffs); points=[]; notes=[]; sources={}
    def matches(concession,code,direction=None):
        return [k for k,r in records.items() if r["concession"]==concession
                and str(r["metadata"].get("code") or "").upper()==code.upper()
                and (direction is None or r["metadata"].get("direction")==direction)]
    def one(seq): return seq[0] if len(seq)==1 else None
    sources["mop"] = mop["source"]
    for p in mop["points"]:
        a=p["attributes"]; c=MOP_CONCESSIONS.get(a["CONCESION"])
        if not c: continue
        name=a["PLAZA_PEAJE"]; code=a["ID_PEAJE"]; record=None; method=None
        if c=="autopista-central":
            m=re.match(r"PA\s*(\d+)\b",name or "",re.I)
            if m:
                code="PA"+m[1]; record=one(matches(c,code))
                if record: method="mop_code_only_direction_review"
        # AMB y Nororiente no se enlazan a tarifa por pasada sin confirmar modalidad/sector.
        stamp=a.get("FECHA_ACTUALIZACION")
        updated=datetime.fromtimestamp(stamp/1000,timezone.utc).date().isoformat() if isinstance(stamp,(int,float)) else None
        points.append(point(p["id"],c,code,name or code,a.get("SENTIDO_TRA"),p["lat"],p["lon"],"mop",record,method,updated))
    manifest=json.loads((folder/"operator-map-manifest.json").read_text())
    for c, expected_count in [("costanera-norte",30),("vespucio-sur",15)]:
        source=next((s for s in manifest["sources"][c]["scripts"] if s["url"].endswith("_map_alt.js")),None)
        if not source:
            notes.append(c+": mapa no recuperado"); continue
        raw=(folder/c/source["path"]).read_text()
        start=raw.find("function toll_markers"); end=raw.find("function ",start+10)
        if start<0 or end<0: raise ValueError("No se encontró tabla de marcadores "+c)
        rows=re.findall(r'latLng\s*:\s*\[\s*(-[\d.]+)\s*,\s*(-[\d.]+)\s*\]\s*,\s*data\s*:\s*"([^"]*)"',raw[start:end])
        if len(rows)!=expected_count: raise ValueError("Cambió el formato del mapa "+c)
        sources[c]={"page":manifest["sources"][c]["page"],"url":source["url"],"sha256":source["sha256"],"retrievedAtUtc":manifest["checkedAtUtc"],"attribution":CONCESSIONS[c]}
        seen=set()
        for lat,lon,label in rows:
            title=html.unescape(re.search(r"<h3>(.*?)</h3>",label,re.S).group(1))
            title=re.sub(r"\s*\(Longitud[^)]*\)","",title,flags=re.I).strip()
            direction_text=html.unescape(re.search(r"Sentido\s+([^<]+)",label,re.I).group(1))
            direction={"oriente poniente":"OP","poniente oriente":"PO"}.get(norm(direction_text))
            code,_,name=title.partition(" ")
            if c=="vespucio-sur": code=code.removeprefix("P")
            if direction is None or (code,direction) in seen: raise ValueError("Identidad ambigua "+title)
            seen.add((code,direction))
            record=one(matches(c,code,direction))
            points.append(point("operator-"+c+"-"+code+"-"+direction,c,code,name,direction_text,float(lat),float(lon),c,record,"operator_code_and_direction" if record else None))
    sources["osm"]=osm["source"]
    # Únicamente coincidencias inequívocas de código Y tramo exactos para Vespucio Norte.
    osm_rows=[p for p in osm["points"] if p["tags"].get("highway")=="toll_gantry"]
    for k,r in records.items():
        if r["concession"]!="vespucio-norte": continue
        m=r["metadata"]; code=m["code"]; name=m["name"]
        possible=[]
        for p in osm_rows:
            tag=p["tags"]
            ref=tag.get("ref","")
            label=tag.get("name","")
            label=re.sub(r"^"+re.escape(code)+r"\s*[-:]?\s+","",label,flags=re.I)
            if norm(ref)==norm(code) and norm(label)==norm(name):
                possible.append(p)
        if len(possible)!=1:
            notes.append(f"{k}: {len(possible)} coincidencias OSM; sin marcador asociado")
            continue
        p=possible[0]
        points.append(point(p["id"],"vespucio-norte",code,name,m["direction"],p["lat"],p["lon"],"osm",k,"osm_code_and_name_direction_from_tariff",p.get("lastEditedUtc")))
    # Túnel: los nombres explícitos distinguen los dos sentidos; no confundir con P101 de AVO.
    for code,words,record_key in [("PC 101","p101 salto kennedy","tunel-san-cristobal|ES-K"),("PC 102","p102 kennedy el salto","tunel-san-cristobal|K-ES")]:
        cand=[p for p in osm_rows if norm(p["tags"].get("ref"))==norm(code) and norm(p["tags"].get("name"))==words]
        if len(cand)==1 and record_key in records:
            p=cand[0];m=records[record_key]["metadata"]
            points.append(point(p["id"],"tunel-san-cristobal",code,m["name"],m["direction"],p["lat"],p["lon"],"osm",record_key,"osm_explicit_tunnel_direction",p.get("lastEditedUtc")))
        else: notes.append(record_key+": ubicación OSM sin identificación inequívoca")
    points.sort(key=lambda p:(p["concession"],p["code"] or "",p["direction"] or "",p["id"]))
    if len({p["id"] for p in points})!=len(points): raise ValueError("Identificadores duplicados")
    linked={p["tariffRecordId"] for p in points if p["tariffRecordId"]}
    coverage=[]
    for c,name in CONCESSIONS.items():
        items=[p for p in points if p["concession"]==c]
        ids=[k for k,r in records.items() if r["concession"]==c]
        coverage.append({"id":c,"name":name,"locations":len(items),"tariffRecords":len(ids),"linkedRecords":len(set(ids)&linked),"pendingRecords":len(set(ids)-linked)})
    notes.extend(["Las ubicaciones MOP de Autopista Central sólo coinciden por código; el sentido y tramo deben revisarse.",
        "Las ubicaciones OSM son colaboración comunitaria, no una aprobación oficial.",
        "AVO I requiere identificar entradas/salidas y áreas: no se infieren coordenadas de referencias sin concesión.",
        "Los registros de cobro por sector y plaza no son necesariamente un pórtico de tarifa fija."])
    return {"schemaVersion":1,"publicationStatus":"GEOGRAPHIC_CANDIDATES","sources":sources,"points":points,"coverage":coverage,"notices":notes,
       "summary":{"locations":len(points),"linkedRecords":len(linked),"unlinkedLocations":sum(not p["tariffRecordId"] for p in points),"bySource":dict(Counter(p["source"] for p in points)),"approved":0}}

def main():
    ap=argparse.ArgumentParser();ap.add_argument("--tariffs",type=Path,required=True);ap.add_argument("--mop",type=Path,required=True);ap.add_argument("--osm",type=Path,required=True);ap.add_argument("--operator-dir",type=Path,required=True);ap.add_argument("--output",type=Path,required=True)
    a=ap.parse_args();load=lambda p:json.loads(p.read_text())
    d=build(load(a.tariffs),load(a.mop),load(a.osm),a.operator_dir);a.output.write_text(json.dumps(d,ensure_ascii=False,indent=2,sort_keys=True)+"\n");print(d["summary"]);print(d["coverage"]);print(d["notices"])
if __name__=="__main__": main()
