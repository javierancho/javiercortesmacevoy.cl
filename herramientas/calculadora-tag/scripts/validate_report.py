#!/usr/bin/env python3
"""Validación del informe de candidatos. Las comprobaciones de ediciones
conocidas se activan exclusivamente para las huellas oficiales comprobadas.
No constituye aprobación de tarifas de producción."""
import argparse
import json
from pathlib import Path

EXPECTED = {
    "acceso-vial-amb":1, "acceso-nororiente":2, "autopista-central":32,
    "avo-i":40, "costanera-norte":30, "tunel-san-cristobal":2,
    "vespucio-norte":17, "vespucio-sur":15,
}
KNOWN = {
    "acceso-vial-amb":"b18e598ee6d2eeec93e6a493e41732fe3e30cfd7dae01fe862f20a6ebd8999eb",
    "acceso-nororiente":"bc0dbdc4eab1e5d69a5a991f4df88125091604680c0280e3d1677a0e62b94fd8",
    "autopista-central":"5ba54ad1e4b7d3da50d6486bb827dd32067c413d219abd16c888bb4765e736ee",
    "avo-i":"6540ea319dd8be33a5ec78e15f9ff3241b9ac31bb82bacb0418c6945ec2f3533",
    "costanera-norte":"7e5b2269ad355c3ebca607338a5e9f0ffdd81600396339cf4565a75bdc92cf15",
    "tunel-san-cristobal":"356a5b3180af88e46273adb787597b348a8702635e21c8b6d23a15842a03cd6a",
    "vespucio-norte":"ff0f173583bb30bdd14afde0ae70bca1f9b5b72893a1cb721cccf1e21914e35a",
    "vespucio-sur":"e10822d79a0c2faf00744620c51a34b5ad40116e2e9aaa876d95c3cd9107d8d9",
}


def require(condition, label):
    if not condition:
        raise ValueError(label)


def row(rows, **selector):
    found=[r for r in rows if all(r.get(k)==v for k,v in selector.items())]
    require(len(found)==1,"Fila ausente o ambigua: "+str(selector))
    return found[0]


def band(r, category, name, value):
    require(r["rates"].get(category,{}).get(name)==value,
            "Monto de control incorrecto: "+str((r.get("code"),category,name,value)))


def rule(r, day, start, end, name):
    require(any(day in s["days"] and s["start"]==start and s["end"]==end and s["band"]==name
                for s in r["schedule"]), "Horario de control incorrecto: "+str((r.get("code"),day,start,end,name)))


def known_checks(concession,s,rows):
    # Montos expresados en centésimas de CLP, contrastados con los PDF 2026.
    if concession=="acceso-vial-amb":
        band(s,"1","FLAT",88900)
        band(s,"2","FLAT",177800)
        require(s["manualRatesHundredths"]["1"]==180000,"Se confundió peaje manual")
    elif concession=="acceso-nororiente":
        r=row(rows,sector="PONIENTE")
        band(r,"1","NORMAL",411600)
        band(r,"4","PUNTA",185200)
        require(r["schedule"] is None,"Se inventaron horarios de Nororiente")
        band(row(rows,sector="ORIENTE"),"1","PUNTA",411600)
    elif concession=="autopista-central":
        band(row(rows,code="PA2"),"2","TBFP",173674)
        r=row(rows,code="PA3")
        band(r,"1","TS",175528)
        rule(r,"weekday","07:00","07:30","TS")
        rule(r,"sunday","18:00","20:00","TBP")
        require(bool(row(rows,code="PA32")["issues"]),"Solapamiento PA32 no señalado")
        require(bool(row(rows,code="PA37")["issues"]),"Importe faltante PA37 no señalado")
    elif concession=="avo-i":
        r=row(rows,entryCode="P101",exitCode="P103")
        band(r,"1","TBFP",54500)
        band(r,"3","TBP",327100)
        rule(r,"weekday","07:30","09:30","TBP")
        require(s["perKilometerHundredths"]["2"]["1"]["TBFP"]==11600,"Tarifa área 2 incorrecta")
        require(row(rows,entryCode="P110")["model"]=="area_fixed","Área 2 mal clasificada")
    elif concession=="costanera-norte":
        r=row(rows,code="P0",direction="OP",axis="COSTANERA")
        band(r,"1","TBFP",14980)
        band(r,"1","TS",43680)
        rule(r,"weekday","07:30","08:30","TS")
        rule(r,"weekday","19:30","24:00","TBFP")
        require(bool(row(rows,code="P9",direction="OP",axis="COSTANERA")["issues"]),"Importe faltante P9 no señalado")
        r=row(rows,code="P8.1",direction="OP",axis="KENNEDY")
        band(r,"1","TBP",112403)
        rule(r,"weekday","17:30","19:00","TBP")
    elif concession=="tunel-san-cristobal":
        r=row(rows,direction="ES-K")
        band(r,"1","TBFP",56500)
        band(r,"1","TS",113100)
        rule(r,"weekday","15:30","17:30","TBP")
        band(row(rows,direction="K-ES"),"1","TBP",67800)
    elif concession=="vespucio-norte":
        r=row(rows,code="P15")
        band(r,"1","TBFP",14068)
        rule(r,"holiday","13:00","15:00","TBP")
        rule(r,"weekday","18:30","19:00","TS")
        rule(row(rows,code="P1"),"weekday","07:00","10:00","TS")
    elif concession=="vespucio-sur":
        r=row(rows,code="1.3")
        band(r,"1","TBFP",53259)
        rule(r,"holiday","19:00","22:00","TBP")
        r=row(rows,code="4.1")
        require("TS" not in r["rates"]["1"],"Se confundió ausencia con tarifa cero")
        require(r["direction"]=="OP","Sentido mal asociado")


def validate(report):
    require(report.get("publicationStatus")=="NOT_APPROVED","Dato no auditado marcado como aprobado")
    require(not report.get("errors"),"El informe contiene errores")
    docs=report["documents"]
    require(set(d["concession"] for d in docs)==set(EXPECTED),"Cobertura incompleta")
    known_count,total,flagged=0,0,0
    for d in docs:
        c=d["concession"]
        require(d.get("approvalRequired") is True,"Falta revisión obligatoria")
        require(d["status"] in ("parsed_pending_review","partial_pending_review"),"Adaptador bloqueado: "+c)
        s=d["structured"]
        rows=s.get("records",[s])
        require(len(rows)==EXPECTED[c],"Filas inesperadas: "+c)
        for r in rows:
            require(set(r["rates"])==set("1234"),"Categorías faltantes: "+c)
            require(all(type(v)==int and v>0 for rates in r["rates"].values() for v in rates.values()),
                    "Monto no positivo o inválido")
        total+=len(rows)
        flagged+=sum(bool(r.get("issues")) for r in rows)
        if d["sha256"]==KNOWN[c]:
            known_checks(c,s,rows)
            known_count+=1
    return {"concessions":len({d["concession"] for d in docs}),"documents":len(docs),
            "structuredRows":total,"rowsWithIssues":flagged,"verifiedKnownEditions":known_count,
            "published":False}


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("report",type=Path)
    result=validate(json.loads(p.parse_args().report.read_text(encoding="utf-8")))
    print(json.dumps(result,ensure_ascii=False))


if __name__=="__main__":
    main()
