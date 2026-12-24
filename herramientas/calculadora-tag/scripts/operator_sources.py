#!/usr/bin/env python3
"""Fuentes oficiales complementarias, independientes del catálogo MOP.
Conserva versiones por documento y vigencia. Nunca aprueba ni elige una tarifa.
"""
import argparse
import hashlib
import json
import re
import subprocess
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timezone
from zoneinfo import ZoneInfo
from pathlib import Path
from urllib.parse import urljoin, urlsplit, urlunsplit
from urllib.request import Request, build_opener, HTTPRedirectHandler

from lxml import html, etree
from tariff_adapters import norm, amount, positional_rates, grouped_rates, MONEY, INTERVAL, make_rule
from mop_tariffs import write_json
from tariff_catalog import key_for, amounts

SOURCES = {
    "autopista-central": ("https://www.autopase.cl/tarifa/listado", {"www.autopase.cl", "autopase.cl", "www.autopistacentral.cl"}),
    "costanera-norte": ("https://web.costaneranorte.cl/tarifas/", {"web.costaneranorte.cl", "www.costaneranorte.cl", "costaneranorte.cl"}),
    "vespucio-norte": ("https://www.avn.cl/Home/Tarifas", {"www.avn.cl", "avn.cl", "vespucionorte.cl", "www.vespucionorte.cl"}),
    "vespucio-sur": ("https://www.vespuciosur.cl/tarifas/", {"www.vespuciosur.cl", "vespuciosur.cl"}),
    "avo-i": ("https://www.avo.cl/contenido/95/tarifas-2026", {"www.avo.cl", "avo.cl", "www.avo1.cl", "avo1.cl"}),
    "tunel-san-cristobal": ("https://www.tunelsancristobal.cl/Home/Tarifas", {"www.tunelsancristobal.cl", "tunelsancristobal.cl"}),
    "acceso-nororiente": ("https://www.autopistanororiente.cl/tarifas/", {"www.autopistanororiente.cl", "autopistanororiente.cl"}),
    "acceso-vial-amb": ("https://www.accesovialamb.cl/tarifas/", {"www.accesovialamb.cl", "accesovialamb.cl"}),
}
MONTHS = {m:i+1 for i,m in enumerate("enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre".split())}
M = "|".join(MONTHS)
LIMIT = 16*1024*1024
BANDS = ("TBFP","TBP","TS")
EXPECTED = {"costanera-norte":30,"vespucio-sur":15}


def trusted(c, url):
    p = urlsplit(url)
    if p.scheme != "https" or p.hostname not in SOURCES[c][1] or p.username or p.password or p.port not in (None,443):
        raise ValueError("URL fuera de fuente autorizada: "+url)
    return urlunsplit((p.scheme,p.netloc,p.path,p.query,""))


def fetch(c,url):
    class Redirect(HTTPRedirectHandler):
        def redirect_request(self,req,fp,code,msg,headers,newurl):
            trusted(c,newurl)
            return super().redirect_request(req,fp,code,msg,headers,newurl)
    req=Request(trusted(c,url),headers={"User-Agent":"JCM-TAG-tariff-monitor/1.0"})
    with build_opener(Redirect()).open(req,timeout=30) as res:
        final=trusted(c,res.geturl())
        data=res.read(LIMIT+1)
        if len(data)>LIMIT: raise ValueError("Documento excede 16 MiB")
        return data,final


def clean(x): return " ".join(x.split())
def node_text(n): return clean(n.text_content())
def sha(data): return hashlib.sha256(data).hexdigest()


def period(text, year=None):
    """Sólo fechas explícitas. El año del archivo no equivale a vigencia."""
    t=clean(text).lower().replace("de de ","de ")
    numeric=re.search(r"(?:desde|entre|partir del)\s+(?:el\s+)?(\d{1,2}[./]\d{1,2}[./]20\d{2})\s+(?:hasta|y|al)\s+(?:el\s+)?(\d{1,2}[./]\d{1,2}[./]20\d{2})",t)
    if numeric:
        vals=[date(int(y),int(m),int(d)).isoformat() for d,m,y in [re.split(r"[./]",v) for v in numeric.groups()]]
        return {"from":vals[0],"to":vals[1],"basis":"explicit"}
    # Aísla la frase de vigencia de las referencias contractuales.
    scoped=re.search(r"(?:tarifas[^.]{0,100}?(?:rigen|vigentes)|rigen)\s+(?:desde|entre|a partir del)\s+(.{1,130}?)20\d{2}(?=[,.]|$)",t)
    if scoped:
        t=scoped.group(0)
    # Fechas en fila de índice o en título; tolera año compartido.
    dates=list(re.finditer(rf"\b(\d{{1,2}})\s+(?:de\s+)?({M})(?:\s+(?:de\s+)?(20\d{{2}}))?",t))
    if len(dates)==2:
        a,b=dates
        yy=b.group(3) or a.group(3) or year
        if yy:
            vals=[date(int(x.group(3) or yy),MONTHS[x.group(2)],int(x.group(1))).isoformat() for x in dates]
            if vals[0]<=vals[1]:return {"from":vals[0],"to":vals[1],"basis":"explicit"}
    future=re.search(rf"partir del\s+(\d{{1,2}})\s+de\s+({M})\s+de\s+(20\d{{2}})",t)
    if future:
        d,m,y=future.groups()
        return {"from":date(int(y),MONTHS[m],int(d)).isoformat(),"to":None,"basis":"explicit_start_only"}
    return None


def rows(t):
    return [[node_text(x) for x in r.xpath("./td|./th")] for r in t.xpath(".//tr")]


def money(v):
    if norm(v) in ("N A","NA",""): return None
    return amount(v.strip().replace("$","").replace(" ",""))


def direction(header):
    n=norm(header)
    if "ORIENTE PONIENTE" in n:return "OP"
    if "PONIENTE ORIENTE" in n:return "PO"
    raise ValueError("Sentido de tabla no reconocido")


def pack(c, model, r):
    k=key_for(c,model,r)
    fees=amounts(r)
    if not fees or any(type(v) is not int or not 0<v<=100_000_000 for v in fees.values()):
        raise ValueError("Importe ausente o inválido")
    return {"id":k,"metadata":{k:v for k,v in r.items() if k!="rates"},"charges":fees}


def parse_html(c, tree):
    body=node_text(tree)
    # Leer fechas sólo de párrafos de vigencia; no del pie ni de publicidad.
    periods=[]
    for p in tree.xpath("//p"):
        t=node_text(p)
        if re.search(r"tarifas.*(?:rigen|vigentes)",t,re.I):
            v=period(t)
            if v and v not in periods: periods.append(v)
    if len(periods)!=1:raise ValueError("Vigencia web ausente o ambigua")
    validity=periods[0]; out=[]
    if c in EXPECTED or c=="acceso-nororiente":
        mapping=({"tab_uno":("4",),"tab_dos":("1",),"tab_tres":("2",),"tab_cuatro":("3",)}
                 if c=="acceso-nororiente" else {"tab_uno":("1","4"),"tab_dos":("2",),"tab_tres":("3",)})
        merged={}
        for tab,cats in mapping.items():
            links=tree.xpath("//a[@href='#"+tab+"']")
            if len(links)!=1: raise ValueError("Categoría no identificada: "+tab)
            label=norm(node_text(links[0]))
            checks={"1":"AUTOS","2":"CAMIONES","3":"CAMIONES","4":"MOTOS"}
            if any(checks[x] not in label for x in cats):raise ValueError("Etiqueta de categoría cambió")
            tables=tree.xpath("//*[@id='"+tab+"']//table")
            if len(tables)!=2:raise ValueError("Cantidad de tablas por categoría cambió")
            for table in tables:
                rr=rows(table); d=direction(rr[0][1]);axis=None
                for line in rr[1:]:
                    if not line:continue
                    if c=="acceso-nororiente":
                        if len(line)!=4:raise ValueError("Fila Nororiente inválida")
                        code,sec=line[0].split(" ",1); sector="PONIENTE" if "PONIENTE" in norm(sec) else ("ORIENTE" if any(x in norm(sec) for x in ("ORIENTE","LATERAL")) else None)
                        if not sector or not re.fullmatch("P\\d+",code):raise ValueError("Sector sin identidad")
                        # Laterales se guardan como evidencia de asignación, no como cobros extra.
                        rec={"sector":sector,"name":sector,"rates":{},"portalCodes":[]}
                        ident=sector
                        values=dict(zip(("NORMAL","PUNTA"),map(money,line[2:])))
                    else:
                        if len(line)==2 and "EJE " in norm(line[1]):
                            axis=norm(line[1]).split()[-1];continue
                        if len(line)!=6:raise ValueError("Fila tarifaria de ancho distinto")
                        code,name,km,*fees=line
                        if not re.fullmatch(r"P\d+(?:\.\d+)?|SB|EP|EV|\d+\.\d+",code):raise ValueError("Código inesperado")
                        rec={"code":code,"name":name,"direction":d,"kmText":km,"rates":{}}
                        if c=="costanera-norte":
                            if axis not in ("COSTANERA","KENNEDY"):raise ValueError("Eje sin confirmar")
                            rec["axis"]=axis
                        ident=key_for(c,"fixed_pass",rec)
                        values={b:v for b,v in zip(BANDS,map(money,fees)) if v is not None}
                    if not all(isinstance(v,int) and v>0 for v in values.values()):raise ValueError("Importe inválido")
                    record=merged.setdefault(ident,rec)
                    if c=="acceso-nororiente" and code not in record["portalCodes"]:record["portalCodes"].append(code)
                    for cat in cats:
                        old=record["rates"].get(cat)
                        if old is not None and (c!="acceso-nororiente" or old!=values):raise ValueError("Código o sector duplicado/conflictivo")
                        record["rates"][cat]=values
        if len(merged)!=(2 if c=="acceso-nororiente" else EXPECTED[c]):raise ValueError("Cantidad de registros inesperada")
        for r in merged.values():
            if set(r["rates"])!=set("1234"):raise ValueError("Categorías incompletas")
            if c=="acceso-nororiente":
                if set(r["portalCodes"])!=({"P62","P63"} if r["sector"]=="PONIENTE" else {"P60","P61","P64","P65"}):raise ValueError("Asignación de pórticos cambió")
                r["scheduleEvidence"]=[m.group(0) for m in re.finditer(r"(?:Lunes a viernes|Sábados|Domingos) de [^.]+\.",body,re.I)][:3]
            else:r["schedule"]=None
            out.append(pack(c,"sector_based" if c=="acceso-nororiente" else "fixed_pass",r))
    elif c=="acceso-vial-amb":
        match=[r for t in tree.xpath("//table") for r in rows(t) if r and "USUARIOS CON TELEVIA TAG HABILITADO" in norm(r[0])]
        if len(match)!=1 or len(match[0])!=4:raise ValueError("Fila TAG AMB ambigua")
        # Confirmar encabezado antes de asignar categorías.
        table=tree.xpath("//table")[0]; header=norm(" ".join(rows(table)[0]))
        if "MOTOS" not in header or "CAMIONES CON REMOLQUE" not in header:raise ValueError("Categorías AMB cambiaron")
        a,b,d=map(money,match[0][1:])
        out=[pack(c,"fixed_pass",{"rates":{x:{"FLAT":v} for x,v in zip("1234",(a,b,d,a))},"defaultBand":"FLAT","schedule":[]})]
    elif c=="avo-i":
        for t in tree.xpath("//table"):
            rr=rows(t)
            if len(rr)<4 or "TARIFAS BASE TAG" not in norm(rr[1][0]):continue
            m=re.search(r"AREA ([12])",norm(rr[1][0]))
            if not m or [norm(x) for x in rr[1][1:]]!=["1 Y 4","2","3"]:raise ValueError("Cabecera AVO ambigua")
            rates={x:{} for x in "1234"}
            for line in rr[2:]:
                band="TBFP" if "TBFP" in norm(line[0]) else ("TBP" if "TBP" in norm(line[0]) else None)
                if not band or len(line)!=4:raise ValueError("Tarifa AVO ambigua")
                a,b,d=map(money,line[1:])
                for cat,v in zip("1234",(a,b,d,a)):rates[cat][band]=v
            out.append(pack(c,"per_km",{"area":m.group(1),"rates":rates,"model":"per_km"}))
        if len(out)!=2:raise ValueError("Áreas AVO incompletas")
    else:raise ValueError("Página índice de PDFs; no contiene tarifas tabulares")
    return validity,out


def discover(c,tree,url,year):
    links={}
    for a in tree.xpath("//a[@href]"):
        href=urljoin(url,a.get("href")); path=urlsplit(href).path
        if not path.lower().endswith(".pdf"):continue
        years=re.findall(r"20\d{2}",Path(path).name)
        if not years or int(years[-1]) not in (year,year+1):continue
        if c!="autopista-central" and "tarifa" not in path.lower():continue
        try: href=trusted(c,href)
        except ValueError:continue
        context=node_text(a.getparent())
        for p in list(a.iterancestors())[:2]:
            text=node_text(p)
            if len(text)<500 and period(text,int(years[-1])):context=text
        links[href]={"year":int(years[-1]),"label":context,"validity":period(context,int(years[-1]))}
    return links


def parse_pdf(c,text,meta):
    year=meta["year"]; index_validity=meta["validity"]; validity=None
    # Avisos anuales: texto de portada prevalece cuando contiene fechas.
    for line in text.splitlines()[:12]:
        v=period(line,year)
        if v:validity=v
    if not validity:
        v=period(" ".join(text.splitlines()[:13]),year)
        if v:validity=v
    if index_validity and validity and index_validity!=validity:
        # Los índices de operadores delimitan ediciones sustituidas durante
        # el año. Guardar ambas declaraciones y sólo el tramo común.
        start=max(index_validity["from"],validity["from"])
        ends=[v["to"] for v in (index_validity,validity) if v.get("to")]
        end=min(ends) if ends else None
        if end and end<start:raise ValueError("Períodos de índice y PDF incompatibles")
        validity={"from":start,"to":end,"basis":"intersection_index_document","index":index_validity,"document":validity}
    elif index_validity:
        validity=index_validity
    if len(text.strip())<400:raise ValueError("PDF gráfico o texto insuficiente; requiere OCR/revisión")
    result=[]
    if c=="acceso-vial-amb":
        # Extraer sólo tres columnas TAG, no tarifas manuales/infractores.
        found=[]
        for l in text.splitlines():
            if re.match(r"\s*\(TAG\) habilitado",l,re.I):
                tokens=MONEY.findall(l[:155])
                if len(tokens)==3:found.append([amount(t) for t in tokens])
        if len(found)!=1:raise ValueError("Fila TAG AMB PDF no reconocida")
        a,b,d=found[0]
        result=[pack(c,"fixed_pass",{"rates":{x:{"FLAT":v} for x,v in zip("1234",(a,b,d,a))},"defaultBand":"FLAT","schedule":[]})]
    elif c=="acceso-nororiente":
        rec={}; sec=None
        for l in text.splitlines():
            n=norm(l)
            if n.startswith("TARIFAS APLICABLES A USUARIOS POCO FRECUENTES"):break
            if n.startswith("SECTOR ORIENTE"):sec="ORIENTE";rec[sec]={x:{} for x in "1234"}
            if n.startswith("SECTOR PONIENTE"):sec="PONIENTE";rec[sec]={x:{} for x in "1234"}
            m=re.match(r"\s*(Normal|Punta)\s+\$",l,re.I)
            if m and sec:
                nums=MONEY.findall(l)
                if len(nums)!=4:raise ValueError("Cuatro valores de sector esperados")
                for cat,v in zip("1234",nums):rec[sec][cat][m.group(1).upper()]=amount(v)
        if set(rec)!={"ORIENTE","PONIENTE"} or any(set(b)!={"NORMAL","PUNTA"} for r in rec.values() for b in r.values()):raise ValueError("Sectores PDF incompletos")
        result=[pack(c,"sector_based",{"sector":sec,"rates":rates,"schedule":None}) for sec,rates in rec.items()]
    elif c=="autopista-central":
        # Columnas explícitas del aviso de concesionaria (no las del PDF MOP).
        centers=[72,84.5,98,110,123.5,137,149,161.5,175]
        # Comprobar los centros de la cabecera de las nueve bandas.
        head=[l for l in text.splitlines() if re.findall(r"\b(?:TBFP|TBP|TS)\b",l)==list(BANDS)*3]
        if not head:raise ValueError("Cabecera tarifaria Central no reconocida")
        actual=[(m.start()+m.end())/2 for m in re.finditer(r"\b(?:TBFP|TBP|TS)\b",head[0])]
        if any(abs(a-b)>4 for a,b in zip(actual,centers)):raise ValueError("Columnas Central desplazadas")
        axis=d=None
        for l in text.splitlines():
            n=norm(l)
            if "EJE NORTE SUR" in n:axis="NS"
            if "EJE GENERAL VELASQUEZ" in n:axis="GV"
            if n.startswith("DIRECCION SUR NORTE"):d="SN"
            if n.startswith("DIRECCION NORTE SUR"):d="NS"
            m=re.match(r"\s*(PA\s*\d+)\s+(.+?)\s+(\d+,\d{2})\s+",l)
            if not m:continue
            if not axis or not d:raise ValueError("Identidad Central no reconocida")
            code,name,km=m.groups()
            rates=positional_rates([l],actual,65,185)
            result.append(pack(c,"fixed_pass",{"code":re.sub(r"\s","",code),"axis":axis,"direction":d,"name":name,"kmText":km,"rates":rates,"schedule":None}))
        if len(result)!=32 or len({r["id"] for r in result})!=32:raise ValueError("Filas Central incompletas")
    elif c=="vespucio-sur":
        d=None
        for l in text.splitlines():
            n=norm(l)
            if n.startswith("SENTIDO PONIENTE ORIENTE"):d="PO"
            if n.startswith("SENTIDO ORIENTE PONIENTE"):d="OP"
            m=re.match(r"\s*(\d+\.\d+)\s+(.+?)\s+(\d+,\d{2})\s+",l)
            if not m:continue
            if not d:raise ValueError("Sentido Sur no reconocido")
            code,name,km=m.groups()
            # Los nueve valores aparecen antes del primer horario.
            tokens=re.findall(r"\d[\d.]*,\d{2}|n/a",l[m.end():].split(":")[0],re.I)
            if len(tokens)!=9:raise ValueError("Nueve columnas de tarifa Sur esperadas")
            rates=grouped_rates([None if v.lower()=="n/a" else amount(v) for v in tokens])
            result.append(pack(c,"fixed_pass",{"code":code,"name":name,"direction":d,"kmText":km,"rates":rates,"schedule":None}))
        if len(result)!=15 or len({r["id"] for r in result})!=15:raise ValueError("Filas Sur incompletas")
    elif c=="avo-i":
        # La publicación de operador tiene la misma tabla de combinaciones;
        # aquí se comprueba el encabezado propio y se leen únicamente esas filas.
        if "TARIFAS APLICABLES POR KILOMETROS RECORRIDOS" not in norm(text) or "CONTRATO TAG HABILITADO" not in norm(text):raise ValueError("Tabla de viaje AVO no identificada")
        area=d=None
        for l in text.splitlines():
            n=norm(l)
            if n.startswith("AREA 1 DIRECCION PRINCIPE DE GALES EL SALTO"):area,d=1,"PG-ES"
            if n.startswith("AREA 1 DIRECCION EL SALTO PRINCIPE DE GALES"):area,d=1,"ES-PG"
            if n.startswith("AREA 2 LA PIRAMIDE"):area,d=2,None
            if not re.match(r"\s*P\d+\s+",l):continue
            codes=re.findall(r"\bP\d+\b",l); fees=MONEY.findall(l)
            if area not in (1,2) or len(codes)!=(2 if area==1 else 1) or len(fees)!=6:raise ValueError("Entrada/salida AVO ambigua")
            rates=grouped_rates([amount(x) for x in fees],("TBFP","TBP"))
            schedule=[make_rule(x,["weekday"],"TBP") for x in INTERVAL.finditer(l)]
            if len(schedule)!=2:raise ValueError("Horarios AVO incompletos")
            result.append(pack(c,"entry_exit_and_area",{"model":"entry_exit" if area==1 else "area_fixed","area":area,"direction":d,"entryCode":codes[0],"exitCode":codes[1] if area==1 else None,"rates":rates,"schedule":schedule}))
        if len(result)!=40 or len({r["id"] for r in result})!=40:raise ValueError("Combinaciones AVO incompletas")
    else:raise ValueError("PDF con formato aún no validado; documento conservado para revisión")
    if not validity:raise ValueError("Fecha de vigencia no confirmada")
    if validity.get("from","")[:4]!=str(year):raise ValueError("Año del documento y fecha de vigencia discrepan")
    return validity,result


def snapshot(c,url,kind,blob,validity,records,status,reason=None,year=None):
    # No deduplicar por URL: una edición puede cambiar bajo el mismo enlace.
    # Para HTML, cambios de cookies/publicidad no crean una nueva edición si
    # no cambian ni la vigencia ni los datos extraídos.
    raw=sha(blob)
    semantic=sha(json.dumps([c,url,kind,validity,records,status,reason,raw if kind=="pdf" or not records else None],sort_keys=True,ensure_ascii=False).encode())
    return {"id":semantic,"concession":c,"url":url,"kind":kind,"sha256":raw,
            "validity":validity,"yearLabel":year,"records":records,
            "status":status,"reason":reason,"approvalRequired":True}


def scan_one(c,year,root,downloader):
    url=SOURCES[c][0]; entries=[]; failures=[]
    dest=root/c;dest.mkdir(parents=True,exist_ok=True)
    try:
        blob,final=downloader(c,url);tree=html.fromstring(blob)
        (dest/"index.html").write_bytes(blob)
        found=discover(c,tree,final,year)
        if c in EXPECTED or c in ("acceso-nororiente","acceso-vial-amb","avo-i"):
            try:
                v,r=parse_html(c,tree);entries.append(snapshot(c,final,"html",blob,v,r,"parsed_pending_review",year=int(v["from"][:4])))
            except (ValueError,TypeError,IndexError,KeyError) as e:
                failures.append({"concession":c,"url":final,"reason":str(e)})
        if not found:failures.append({"concession":c,"url":final,"reason":"No se encontraron PDF del año actual/siguiente"})
        for link,meta in found.items():
            try:
                data,pdfurl=downloader(c,link)
                if not data.startswith(b"%PDF-"):raise ValueError("Respuesta no es PDF")
                name=sha(data); pdf=dest/(name+".pdf");pdf.write_bytes(data)
                proc=subprocess.run(["pdftotext","-layout","-enc","UTF-8",str(pdf),"-"],capture_output=True,check=True,timeout=45)
                txt=proc.stdout.decode("utf-8");(dest/(name+".txt")).write_text(txt,encoding="utf-8")
                try:
                    v,r=parse_pdf(c,txt,meta)
                    entries.append(snapshot(c,pdfurl,"pdf",data,v,r,"parsed_pending_review",year=meta["year"]))
                except (ValueError,TypeError,KeyError,IndexError) as e:
                    validity=meta["validity"] or period(" ".join(txt.splitlines()[:13]),meta["year"])
                    entries.append(snapshot(c,pdfurl,"pdf",data,validity,[],"document_pending_review",str(e),meta["year"]))
            except (ValueError,OSError,subprocess.SubprocessError) as e:
                failures.append({"concession":c,"url":link,"reason":str(e)})
    except (ValueError,OSError,TypeError,IndexError,etree.LxmlError) as e:
        failures.append({"concession":c,"url":url,"reason":str(e)})
    return entries,failures


def scan(root,year,downloader=fetch):
    with ThreadPoolExecutor(max_workers=4) as pool:
        batches=list(pool.map(lambda c:scan_one(c,year,root,downloader),SOURCES))
    return {"checkedAtUtc":datetime.now(timezone.utc).isoformat(),"publicationStatus":"NOT_APPROVED",
            "documents":[d for ds,_ in batches for d in ds],"errors":[e for _,es in batches for e in es]}


def merge(previous,report):
    if report.get("publicationStatus")!="NOT_APPROVED" or previous.get("publicationStatus")!="NOT_APPROVED":raise ValueError("Catálogo no autorizado")
    now=report["checkedAtUtc"]
    if previous.get("lastCheckedAtUtc") and now<previous["lastCheckedAtUtc"]:raise ValueError("Informe anterior al catálogo")
    db=dict(previous.get("versions",{}))
    for d in db.values():d["lastScanStatus"]="retained"
    for doc in report["documents"]:
        i=doc["id"];first=db.get(i,{}).get("firstSeenAtUtc",now)
        db[i]={**doc,"firstSeenAtUtc":first,"lastSeenAtUtc":now,"lastScanStatus":"retrieved"}
    return {"schemaVersion":1,"publicationStatus":"NOT_APPROVED","lastCheckedAtUtc":now,
            "versions":db,"errors":report["errors"],
            "summary":{"documentsRetrieved":len(report["documents"]),"documentsWithRates":sum(bool(d["records"]) for d in report["documents"]),
                       "concessionsReached":len({d["concession"] for d in report["documents"]}),
                       "recordsExtracted":sum(len(d["records"]) for d in report["documents"]),
                       "versionsRetained":sum(d["lastScanStatus"]=="retained" for d in db.values())}}


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--report-dir",type=Path,default=Path(".tag-operator-report"))
    p.add_argument("--catalog",type=Path)
    p.add_argument("--merge-report",type=Path)
    p.add_argument("--year",type=int,default=datetime.now(ZoneInfo("America/Santiago")).year)
    a=p.parse_args()
    if a.merge_report:
        if not a.catalog:p.error("--merge-report requiere --catalog")
        report=json.loads(a.merge_report.read_text(encoding="utf-8"))
    else:
        report=scan(a.report_dir,a.year)
        write_json(a.report_dir/"report.json",report)
    if a.catalog:
        old=json.loads(a.catalog.read_text()) if a.catalog.exists() else {"publicationStatus":"NOT_APPROVED"}
        db=merge(old,report);write_json(a.catalog,db);print(json.dumps(db["summary"],ensure_ascii=False))
    print(json.dumps({"documents":len(report["documents"]),"errors":report["errors"]},ensure_ascii=False))

if __name__=="__main__":main()
