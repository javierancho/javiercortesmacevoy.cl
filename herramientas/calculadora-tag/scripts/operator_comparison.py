#!/usr/bin/env python3
"""Comparación informativa; no modifica ni aprueba ningún importe MOP."""
import argparse
import json
from collections import defaultdict, Counter
from datetime import date, datetime
from pathlib import Path
from zoneinfo import ZoneInfo
from mop_tariffs import write_json


def applicable(v, day):
    validity=v.get("validity")
    if not validity or not validity.get("from"):return False
    # Un fin no publicado no se inventa: la comparación sólo usa intervalos
    # explícitos (inclusive). El documento sigue disponible para revisión.
    return bool(validity.get("to") and validity["from"]<=day<=validity["to"])


def compare(mop,operator,day):
    if mop.get("publicationStatus")!="NOT_APPROVED" or operator.get("publicationStatus")!="NOT_APPROVED":
        raise ValueError("Se esperaba catálogos de candidatos")
    date.fromisoformat(day)
    pool=defaultdict(list)
    for v in operator["versions"].values():
        if v["lastScanStatus"]!="retrieved" or not applicable(v,day):continue
        for row in v["records"]:
            for code,value in row["charges"].items():
                if code.startswith("TAG/"):
                    pool[(row["id"],code)].append({"amountHundredths":value,"url":v["url"],"version":v["id"]})
    counter=Counter(); differences=[]
    for key,row in mop["records"].items():
        for code,cell in row["charges"].items():
            if not code.startswith("TAG/"):continue
            src=mop["sources"][cell["sourceId"]]
            if cell["status"]!="extracted" or str(src["documentYearLabel"])!=day[:4]:continue
            valid=src.get("explicitValidity")
            if valid and not valid["validFrom"]<=day<=valid["validTo"]:continue
            obs=pool.pop((key,code),[])
            values={x["amountHundredths"] for x in obs}
            if not obs:status="mop_only"
            elif len(values)>1:status="operator_conflict"
            elif cell["amountHundredths"] not in values:status="difference"
            else:status="match"
            counter[status]+=1
            if status in ("difference","operator_conflict"):
                differences.append({"recordId":key,"charge":code,"status":status,
                                    "mopAmountHundredths":cell["amountHundredths"],"mopSource":src["url"],
                                    "mopValidityConfirmed":bool(valid),"operatorObservations":obs})
    counter["operator_only"]=len(pool)
    additions=[{"recordId":key,"charge":charge,"operatorObservations":obs,
                "status":"operator_only_pending_review"} for (key,charge),obs in sorted(pool.items())]
    return {"schemaVersion":1,"publicationStatus":"NOT_APPROVED","comparisonDate":day,
            "mopCheckedAtUtc":mop["lastCheckedAtUtc"],"operatorCheckedAtUtc":operator["lastCheckedAtUtc"],
            "summary":dict(counter),"differences":differences,"operatorOnly":additions,
            "note":"Comparación indicativa, no aprobación: se contrasta la edición MOP del año con documentos de operador de vigencia explícita. Las tarifas futuras, retenidas y de vigencia indeterminada quedan fuera."}


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--mop",type=Path,required=True);p.add_argument("--operator",type=Path,required=True)
    p.add_argument("--output",type=Path,required=True)
    p.add_argument("--date",default=datetime.now(ZoneInfo("America/Santiago")).date().isoformat())
    a=p.parse_args()
    report=compare(json.loads(a.mop.read_text()),json.loads(a.operator.read_text()),a.date)
    write_json(a.output,report);print(json.dumps(report["summary"],ensure_ascii=False))

if __name__=="__main__":main()
