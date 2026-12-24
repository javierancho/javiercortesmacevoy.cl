"""Adaptadores de documentos MOP. Sólo candidatos; nunca tarifas aprobadas."""
import re
import unicodedata
from decimal import Decimal

BANDS = ("TBFP", "TBP", "TS")
CATS = ("1", "2", "3")
AMOUNT = r"(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{1,2})?"
MONEY = re.compile(r"\$\s*(" + AMOUNT + r")(?![\d.,])")
NUMBER = re.compile(r"(?<![\d.,])\d[\d.]*,\d{1,2}(?![\d.,])|n/a", re.I)
INTERVAL = re.compile(r"(?<!\d)(\d{1,2}:\d{2})\s*(?:-|–|a)\s*(\d{1,2}:\d{2})(?!\d)")
YEAR = re.compile(r"PEAJES\s+TARIFAS\s+(20\d{2})", re.I)
MISSING = ("verifiedValidity", "verifiedPortalMapping", "verifiedVehicleCategories", "verifiedRules")


def norm(s):
    return re.sub(r"[^A-Z0-9]+", " ", "".join(c for c in unicodedata.normalize("NFKD", s.upper()) if not unicodedata.combining(c))).strip()


def amount(s):
    if not re.fullmatch(AMOUNT, s.strip()):
        raise ValueError("Importe CLP inválido: " + s)
    n = Decimal(s.replace(".", "").replace(",", ".")) * 100
    if not 0 < n <= 100_000_000 or n != n.to_integral_value():
        raise ValueError("Importe fuera de rango")
    return int(n)


def doc_year(text, title):
    years = set(YEAR.findall(text))
    if len(years) != 1 or title not in norm(text):
        raise ValueError("Título/año no reconocido: " + title)
    return int(next(iter(years)))


def annual_validity(text, year):
    # Sólo cuando el documento explicita ambos extremos.
    if re.search(r"Tarifas\s+entre\s+el\s+0?1\s+de\s+enero\s+y\s+el\s+31\s+de\s+diciembre\s+de\s+" + str(year), text, re.I):
        return {"validFrom": f"{year}-01-01", "validTo": f"{year}-12-31"}
    return None


def grouped_rates(values, bands=BANDS):
    if len(values) != 3 * len(bands):
        raise ValueError("Número de columnas tarifarias inesperado")
    result = {}
    for i, cat in enumerate(CATS):
        pairs = dict(zip(bands, values[i*len(bands):(i+1)*len(bands)]))
        pairs = {b: v for b, v in pairs.items() if v is not None}
        if bands[0] not in pairs:
            raise ValueError("Tarifa base ausente: categoría " + cat)
        if list(pairs.values()) != sorted(pairs.values()):
            raise ValueError("Tarifas en orden no plausible")
        result[cat] = pairs
    result["4"] = dict(result["1"])
    return result


def hhmm(value, end=False):
    h, m = map(int, value.split(":"))
    if end and h == 0 and m == 0:
        return "24:00"
    if h not in range(24) or m not in range(60):
        raise ValueError("Hora de intervalo inválida: " + value)
    return f"{h:02d}:{m:02d}"


def make_rule(match, days, band):
    start, end = hhmm(match.group(1)), hhmm(match.group(2), True)
    if end <= start:
        raise ValueError("Intervalo cruza medianoche o está invertido")
    return {"days": list(days), "start": start, "end": end, "band": band}


def assign_hours(lines, groups):
    """Utiliza columnas de pdftotext -layout, nunca orden comprimido."""
    out = []
    for line in lines:
        for m in INTERVAL.finditer(line):
            matching = [(days, band) for lo, hi, days, band in groups if lo <= m.start() < hi]
            if len(matching) != 1:
                raise ValueError(f"Intervalo horario fuera de columnas reconocidas: {m.group()}")
            out.append(make_rule(m, *matching[0]))
    return out


def row_issues(rates, schedule):
    issues = []
    for s in schedule:
        if any(s["band"] not in rates.get(c, {}) for c in ("1","2","3","4")):
            issue = "Horario " + s["band"] + " sin valor tarifario en la tabla"
            if issue not in issues:
                issues.append(issue)
    for day in ("weekday","saturday","sunday","holiday"):
        rules = sorted((s for s in schedule if day in s["days"]), key=lambda s:s["start"])
        if any(a["end"] > b["start"] for a,b in zip(rules,rules[1:])):
            issues.append("Intervalos superpuestos: " + day)
    return sorted(set(issues))


def positional_rates(lines, centers, lo, hi, require_all=False):
    """Calcula la columna más cercana. Las celdas vacías no se convierten en cero."""
    slots = [None] * len(centers)
    seen = set()
    for line in lines:
        for m in NUMBER.finditer(line):
            mid = (m.start()+m.end())/2
            if mid < lo or mid >= hi:
                continue
            idx = min(range(len(centers)), key=lambda i:abs(centers[i]-mid))
            if abs(centers[idx]-mid) > (7 if m.group().lower()=="n/a" else 5.5) or idx in seen:
                raise ValueError("Columna de importe ambigua: " + m.group())
            seen.add(idx)
            slots[idx] = None if m.group().lower() == "n/a" else amount(m.group())
    if require_all and len(seen) != len(centers):
        raise ValueError("Faltan columnas de importe explícitas")
    return grouped_rates(slots)


def header_check(text, expected_centers, tolerance=1):
    pattern = re.compile(r"\b(?:TBFP|TBP|TS)\b")
    matches = []
    for line in text.splitlines():
        m = list(pattern.finditer(line))
        if len(m) >= 9 and [x.group() for x in m[:9]] == list(BANDS)*3:
            centers = [(x.start()+x.end())/2 for x in m[:9]]
            if all(abs(a-b)<=tolerance for a,b in zip(centers,expected_centers)):
                matches.append(line)
    if not matches:
        raise ValueError("Estructura/posición de columnas tarifarias cambió; revisar adaptador")


def record(code, direction, name, rates, schedule, evidence, **extra):
    return {"code": code, "direction": direction, "name": name, "rates": rates,
            "defaultBand": "TBFP", "schedule": schedule,
            "issues": row_issues(rates,schedule), "evidence": evidence, **extra}


def result(text, year, model, records, expected_count, **extra):
    if not records:
        raise ValueError("No se encontró ninguna fila")
    if len(records) != expected_count:
        raise ValueError(f"Cantidad de filas cambió: {len(records)} vs {expected_count}; revisar tabla")
    return {"candidateType": model, "documentYearLabel": year,
            "explicitValidity": annual_validity(text, year), "records": records,
            "missingBeforeApproval": list(MISSING), **extra}


def extract_vespucio_norte(text, source_sha=None):
    year = doc_year(text,"AUTOPISTA VESPUCIO NORTE")
    header_check(text,[70,79.5,93,104,114.5,122,130,137.5,146])
    if "SABADOS Y FESTIVOS" not in norm(text):
        raise ValueError("No se reconoce tratamiento de días")
    direction, records = None, []
    row = re.compile(r"^\s*\d+\s+(.+?)\s+(P\d+)\s+(\d+,\d+)\s+(.+)$")
    slots = re.compile(r"\d{1,2}:\d{2}\s*(?:-|–|a)\s*\d{1,2}:\d{2}|-")
    for line in text.splitlines():
        n = norm(line)
        if n.startswith("SENTIDO ORIENTE PONIENTE"):
            direction = "OP"
        elif n.startswith("SENTIDO PONIENTE ORIENTE"):
            direction = "PO"
        m = row.match(line)
        if not m:
            continue
        if direction is None:
            raise ValueError("Pórtico sin sentido")
        name, code, km, rest = m.groups()
        first = re.match(r"^((?:(?:\d[\d.]*,\d{2}|-)\s+){9})(.+)$",rest)
        if not first:
            raise ValueError("Nueve tarifas no reconocidas en " + code)
        values = [None if s == "-" else amount(s) for s in first.group(1).split()]
        tail = first.group(2)
        cells = slots.findall(tail)
        expected = 8 if direction=="OP" else 7
        if len(cells) != expected or slots.sub("",tail).strip():
            raise ValueError("Celdas de horario no reconocidas en " + code)
        defs = [(["weekday"],"TBP")]*3 + [(["saturday","holiday"],"TBP")]*2 + [(["sunday"],"TBP")] + [(["weekday"],"TS")]*(expected-6)
        schedule = [make_rule(INTERVAL.fullmatch(c), *d) for c,d in zip(cells,defs) if c != "-"]
        records.append(record(code,direction,name,grouped_rates(values),schedule,line.strip(),kmText=km))
    if len({r["code"] for r in records}) != len(records):
        raise ValueError("Pórtico duplicado")
    return result(text,year,"fixed_pass",records,17)


def extract_central(text, source_sha=None):
    year = doc_year(text,"AUTOPISTA CENTRAL")
    centers = [91,113.5,124,135,148.5,160,171,184.5,196]
    header_check(text,centers)
    if "TBP SABADO Y FESTIVOS" not in norm(text.replace("\n"," ")):
        # En layout la cabecera de sábado queda repartida en dos líneas.
        if "TBP SABADO" not in norm(text) or "Y FESTIVOS" not in norm(text):
            raise ValueError("No se reconoce tratamiento de días")
    axis, direction, records = None,None,[]
    for line in text.splitlines():
        n = norm(line)
        if n.startswith("EJE NORTE SUR"):
            axis = "NS"
        elif n.startswith("EJE GENERAL VELASQUEZ"):
            axis = "GV"
        elif n.startswith("DIRECCION SUR NORTE"):
            direction = "SN"
        elif n.startswith("DIRECCION NORTE SUR"):
            direction = "NS"
        m = re.match(r"^\s*(PA\s*\d+)\s+(.+?)\s+(\d+,\d{2})\s+",line)
        if not m:
            continue
        if not axis or not direction:
            raise ValueError("Pórtico sin eje/sentido")
        code,name,km = m.groups()
        code=re.sub(r"\s+", "", code)
        rates=positional_rates([line],centers,83,202)
        if axis=="NS":
            groups=[(202,255,["weekday"],"TS"),(255,340,["weekday"],"TBP"),(340,355,["saturday","holiday"],"TBP"),(355,500,["sunday"],"TBP")]
        else:
            groups=[(202,222,["weekday"],"TS"),(222,282,["weekday"],"TBP"),(282,299,["saturday","holiday"],"TBP"),(299,500,["sunday"],"TBP")]
        schedule=assign_hours([line],groups)
        records.append(record(code,direction,name,rates,schedule,line.strip(),axis=axis,kmText=km))
    if len({(r["code"],r["axis"],r["direction"]) for r in records})!=len(records):
        raise ValueError("Pórtico duplicado")
    return result(text,year,"fixed_pass",records,32)


def extract_costanera(text, source_sha=None):
    year=doc_year(text,"COSTANERA NORTE")
    centers=[65,75.5,87,99,109.5,122,132,142.5,154]
    header_check(text,centers)
    if "HORARIO FUERA PUNTA TBFP" not in norm(text):
        raise ValueError("No se reconoce cabecera TBFP")
    direction,axis="OP",None
    blocks=[]
    for line in text.splitlines():
        n=norm(line)
        if n=="SENTIDO PONIENTE ORIENTE":
            direction="PO"; axis=None
        elif n.startswith("EJE COSTANERA"):
            axis="COSTANERA"
        elif n.startswith("EJE KENNEDY"):
            axis="KENNEDY"
        elif re.match(r"^\s*(?:P\d+(?:\.\d+)?|SB|EP|EV)\s+",line):
            if not axis:
                raise ValueError("Pórtico sin eje")
            blocks.append((axis,direction,[line]))
        elif blocks and (re.search(r"\d[\d.]*,\d+",line) or INTERVAL.search(line)) and line[:50].strip()=="":
            blocks[-1][2].append(line)
    groups=[(162,247,["weekday"],"TBP"),(247,289,["weekday"],"TS"),
            (289,334,["saturday"],"TBP"),(334,405,["weekday"],"TBFP"),(405,500,["saturday"],"TS")]
    records=[]
    for axis,direction,lines in blocks:
        head=lines[0]
        m=re.match(r"^\s*(P\d+(?:\.\d+)?|SB|EP|EV)\s+(.+)",head[:51])
        if not m:
            raise ValueError("No se reconoce referencia del pórtico")
        code,name=m.groups()
        tokens=[m.group() for line in lines for m in NUMBER.finditer(line) if m.start()>=61]
        if len(tokens)!=9:
            raise ValueError("Nueve columnas tarifarias explícitas esperadas: "+code+"/"+direction)
        rate=grouped_rates([None if t.lower()=="n/a" else amount(t) for t in tokens])
        kms=[m.group() for line in lines for m in re.finditer(r"\d+,\d{2,4}",line[50:61])]
        if len(kms)!=1:
            raise ValueError("Longitud ausente o ambigua: "+code+"/"+direction)
        schedule=assign_hours(lines,groups)
        records.append(record(code,direction,name.strip(),rate,schedule,"\n".join(lines).strip(),axis=axis,kmText=kms[0]))
    if len({(r["axis"],r["direction"],r["code"]) for r in records})!=len(records):
        raise ValueError("Pórtico compuesto duplicado")
    return result(text,year,"fixed_pass",records,30,reviewNotes=["Verificar tratamiento de domingo, feriados y vigencia; el documento contiene franjas de TBFP laboral explícitas."])


# Identificadores de Vespucio Sur comprobados visualmente sólo para la huella
# de la edición MOP 2026 (las tres primeras columnas son trazos vectoriales).
SUR_SHA="e10822d79a0c2faf00744620c51a34b5ad40116e2e9aaa876d95c3cd9107d8d9"
SUR_ROWS=[
    ("1.3","PO","2ª Transversal - Camino a Melipilla","5,30"),
    ("2.2","PO","Gral. Velásquez - Ruta 5","2,50"),
    ("3.4","PO","Ruta 5 - Gran Avenida","1,20"),
    ("3.2","PO","Gran Avenida - Santa Rosa","4,70"),
    ("4.3","PO","Coronel - Santa Julia","0,45"),
    ("4.2","PO","Gnmo. de Alderete - V. Mackenna","2,65"),
    ("5.4","PO","Las Torres - Quilín","3,81"),
    ("5.2","PO","Quilín - Grecia","2,89"),
    ("5.1","OP","Grecia - Quilín","1,21"),
    ("5.3","OP","Quilín - Las Torres","5,49"),
    ("4.1","OP","Gnmo. de Alderete - Santa Julia","3,10"),
    ("3.1","OP","Santa Rosa - Gran Avenida","3,31"),
    ("3.3","OP","Gran Avenida - Ruta 5","2,59"),
    ("2.1","OP","Ruta 5 - General Velásquez","2,50"),
    ("1.1","OP","General Velásquez - Ruta 78","5,30"),
]


def extract_vespucio_sur(text, source_sha=None):
    year=doc_year(text,"AUTOPISTA VESPUCIO SUR")
    header_check(text,[57,69.5,83,95,108.5,121,131,142.5,156])
    if "DOMINGO" not in norm(text) or "O FESTIVO" not in norm(text):
        raise ValueError("No se reconoce tratamiento de días")
    groups=[(160,201,["weekday"],"TBP"),(201,229,["saturday"],"TBP"),(229,242,["sunday","holiday"],"TBP"),(242,500,["weekday"],"TS")]
    records=[]
    for line in text.splitlines():
        if not re.match(r"^\s*\$",line):
            continue
        # Valores tienen signo $ o guiones explícitos; no usar OCR de importes.
        tokens=re.findall(r"\$\s*("+AMOUNT+r")|(-{2,})",line[:162])
        if len(tokens)!=9:
            raise ValueError("Número inesperado de importes en Vespucio Sur")
        rates=grouped_rates([amount(a) if a else None for a,_ in tokens])
        schedule=assign_hours([line],groups)
        index=len(records)
        if source_sha==SUR_SHA and index<len(SUR_ROWS):
            code,direction,name,km=SUR_ROWS[index]
        else:
            code=direction=km=None;name="Fila "+str(index+1)
        row=record(code,direction,name,rates,schedule,line.strip(),kmText=km,sourceRow=index+1)
        if code is None:
            row["issues"].append("Identificador y sentido no extraíbles; verificar visualmente PDF")
        records.append(row)
    return result(text,year,"fixed_pass",records,15,reviewNotes=["Las columnas de identidad del PDF son gráficas. El mapa manual sólo aplica a la huella exacta verificada. Una nueva huella exige revisar la correspondencia de filas."])


def extract_tunnel(text, source_sha=None):
    year=doc_year(text,"TUNEL SAN CRISTOBAL")
    directions={"EL SALTO KENNEDY":"ES-K","KENNEDY EL SALTO":"K-ES"}
    days={"LABORAL":"weekday","SABADO":"saturday","DOMINGO":"sunday","FESTIVO":"holiday"}
    rows={}
    dpat=r"(El Salto\s*[-–]\s*Kennedy|Kennedy\s*[-–]\s*El Salto)"
    for line in text.splitlines():
        m=re.match(r"^\s*"+dpat+r"\s+",line,re.I)
        if not m:
            continue
        label=m.group(1)
        direction=directions[norm(label)]
        tail=line[m.end():]
        money=list(MONEY.finditer(tail))
        if len(money)!=6:
            raise ValueError("Se esperaban tres importes TAG y tres infractores separados")
        amounts=[amount(x.group(1)) for x in money[:3]]
        penalty=[amount(x.group(1)) for x in money[3:]]
        # Las columnas de infractores están a la derecha; jamás usarlas como TAG.
        if not all(a<b for a,b in zip(amounts,penalty)):
            raise ValueError("Columnas TAG/infractores no distinguibles")
        a=rows.setdefault(direction,{"name":label,"rates":{},"schedule":[],"evidence":[]})
        prefix=tail[:money[0].start()]
        if prefix.strip()=="TBFP":
            band="TBFP"
        else:
            rule=re.fullmatch(r"\s*(Laboral|Sábado|Domingo|Festivo)\s+(\d{1,2}:\d{2}\s*a\s*\d{1,2}:\d{2})\s+(TBP|TS)\s*",prefix,re.I)
            if not rule:
                raise ValueError("Fila horaria no reconocida")
            band=rule.group(3).upper()
            a["schedule"].append(make_rule(INTERVAL.fullmatch(rule.group(2)),[days[norm(rule.group(1))]],band))
        for cat,v in zip(CATS,amounts):
            values=a["rates"].setdefault(cat,{})
            if band in values and values[band]!=v:
                raise ValueError("Valor distinto para la misma franja y sentido")
            values[band]=v
        a["evidence"].append(line.strip())
    records=[]
    for d,a in rows.items():
        if "TBFP" not in a["rates"].get("1",{}):
            raise ValueError("Tarifa fuera de punta ausente")
        a["rates"]["4"]=dict(a["rates"]["1"])
        records.append(record(None,d,a["name"],a["rates"],a["schedule"],a["evidence"]))
    if sum(len(r["schedule"]) for r in records)!=12:
        raise ValueError("Cantidad inesperada de horarios")
    return result(text,year,"directional_fixed_charge",records,2)


def extract_nororiente(text, source_sha=None):
    year=doc_year(text,"ACCESO NORORIENTE")
    n=norm(text)
    if "SECTOR PONIENTE SECTOR ORIENTE" not in n or "NORMAL PUNTA NORMAL PUNTA" not in n:
        raise ValueError("No se reconoce encabezado de sectores")
    lines=text.splitlines()
    starts=[]
    for i,line in enumerate(lines):
        label=norm(line)
        if label.startswith("AUTOS Y CAMIONETAS"): starts.append((i,"1"))
        if label.startswith("CAMIONES Y BUSES DE"): starts.append((i,"2" if not any(c=="2" for _,c in starts) else "3"))
        if label.startswith("MOTOS"): starts.append((i,"4"))
    if [c for _,c in starts]!=["1","2","3","4"]:
        raise ValueError("Categorías de Nororiente no reconocidas")
    sectors=[{},{}]; evidence=[]
    for i,(start,cat) in enumerate(starts):
        end=starts[i+1][0] if i+1<len(starts) else len(lines)
        chunk="\n".join(lines[start:end])
        if cat=="2" and "DOS EJES" not in norm(chunk):
            raise ValueError("No se confirma categoría de dos ejes")
        if cat=="3" and "MAS DE DOS EJES" not in norm(chunk):
            raise ValueError("No se confirma categoría de más de dos ejes")
        values=[amount(m.group(1)) for m in MONEY.finditer(chunk)]
        if len(values)!=4:
            raise ValueError("Cuatro importes esperados por categoría")
        for j,sector in enumerate(sectors):
            normal,punta=values[j*2:j*2+2]
            if normal>punta: raise ValueError("Punta inferior a normal")
            sector[cat]={"NORMAL":normal,"PUNTA":punta}
        evidence.append(chunk.strip())
    rows=[{"sector":name,"rates":rates,"schedule":None,"evidence":evidence,
           "issues":["El documento no especifica las franjas NORMAL/PUNTA; buscar fuente oficial adicional."]}
          for name,rates in zip(("PONIENTE","ORIENTE"),sectors)]
    return result(text,year,"sector_based",rows,2)


def extract_avo(text, source_sha=None):
    year=doc_year(text,"CONCESION AMERICO VESPUCIO ORIENTE")
    if "PARA EL RESTO DE LOS HORARIOS LABORALES SABADO Y DOMINGO APLICA TBFP" not in norm(text) or "EXCEPTO DIAS FESTIVOS" not in norm(text):
        raise ValueError("No se reconocen reglas diarias AVO")
    if "AREA 1" not in norm(text) or "AREA 2" not in norm(text):
        raise ValueError("No se reconocen áreas")
    lines=text.splitlines()
    base_header=[i for i,l in enumerate(lines) if "TARIFAS APLICABLES POR KILOMETROS" in norm(l)]
    if len(base_header)!=1:
        raise ValueError("No se reconoce inicio de tabla por viaje")
    starts=[(i,m.group(1)) for i,l in enumerate(lines[:base_header[0]]) if (m:=re.match(r"\s*CATEGOR[IÍ]A\s+([1-4])\b",l,re.I))]
    if [c for _,c in starts]!=["1","2","3","4"]:
        raise ValueError("Filas por kilómetro no reconocidas")
    area_rates={"1":{},"2":{}}
    for ix,(start,cat) in enumerate(starts):
        end=starts[ix+1][0] if ix+1<len(starts) else base_header[0]
        values=[amount(m.group(1)) for m in MONEY.finditer("\n".join(lines[start:end]))]
        if len(values)!=4:
            raise ValueError("Tarifas por kilómetro incompletas")
        for area,pair in zip(("1","2"),(values[:2],values[2:])):
            area_rates[area][cat]=dict(zip(("TBFP","TBP"),pair))
    area,direction,records=None,None,[]
    for line in lines[base_header[0]:]:
        n=norm(line)
        if n.startswith("AREA 1 DIRECCION PRINCIPE DE GALES EL SALTO"):
            area,direction=1,"PG-ES"
        elif n.startswith("AREA 1 DIRECCION EL SALTO PRINCIPE DE GALES"):
            area,direction=1,"ES-PG"
        elif n.startswith("AREA 2 LA PIRAMIDE"):
            area,direction=2,None
        elif re.match(r"^\s*P\d+\s+",line):
            codes=list(re.finditer(r"\bP\d+\b",line))
            if area not in (1,2) or len(codes)!=(2 if area==1 else 1):
                raise ValueError("Entrada/salida o área ambiguas")
            money=list(MONEY.finditer(line))
            if len(money)!=6:
                raise ValueError("Seis importes por combinación esperados")
            before=line[:money[0].start()]
            km_match=re.search(r"(\d+,\d{2,3})\s*$",before)
            if not km_match:
                raise ValueError("Distancia del recorrido no reconocida")
            name1=line[codes[0].end():codes[1].start() if area==1 else km_match.start()].strip()
            name2=line[codes[1].end():km_match.start()].strip() if area==1 else None
            schedule=[make_rule(m,["weekday"],"TBP") for m in INTERVAL.finditer(line)]
            if len(schedule)!=2:
                raise ValueError("Franjas punta no reconocidas")
            rates=grouped_rates([amount(m.group(1)) for m in money],("TBFP","TBP"))
            records.append({"model":"entry_exit" if area==1 else "area_fixed","area":area,
                            "direction":direction,"entryCode":codes[0].group(),"entryName":name1,
                            "exitCode":codes[1].group() if area==1 else None,"exitName":name2,
                            "kmText":km_match.group(1),"rates":rates,"defaultBand":"TBFP","schedule":schedule,
                            "issues":row_issues(rates,schedule),"evidence":line.strip()})
    return result(text,year,"entry_exit_and_area",records,40,perKilometerHundredths=area_rates,
                  reviewNotes=["Requiere motor por combinación entrada/salida y reglas de área; no sumar como pórticos independientes."])


ADAPTERS = {
    "vespucio-norte": extract_vespucio_norte,
    "autopista-central": extract_central,
    "costanera-norte": extract_costanera,
    "vespucio-sur": extract_vespucio_sur,
    "tunel-san-cristobal": extract_tunnel,
    "acceso-nororiente": extract_nororiente,
    "avo-i": extract_avo,
}
