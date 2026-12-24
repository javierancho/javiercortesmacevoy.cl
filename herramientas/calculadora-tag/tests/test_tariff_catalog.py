"""Catálogo persistente: importes de prueba ficticios; nunca fuentes tarifarias."""
import copy
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/"scripts"))
from tariff_catalog import empty, merge

T1 = "2026-12-24T19:00:00+00:00"
T2 = "2026-12-25T19:00:00+00:00"
T3 = "2026-12-26T19:00:00+00:00"
ID = "autopista-central|NS|SN|PA1"
ID2 = "autopista-central|NS|SN|PA2"
BASIC = "TAG/1/TBFP"
PEAK = "TAG/1/TBP"


def row(code="PA1", base=10000, peak=20000, **extra):
    return {"code": code, "axis": "NS", "direction": "SN", "name": "Prueba",
            "rates": {c: {"TBFP": base, "TBP": peak} for c in "1234"},
            "defaultBand": "TBFP",
            "schedule": [{"days": ["weekday"], "start": "07:00", "end": "09:00", "band": "TBP"}],
            "issues": [], **extra}


def doc(rows=None, year=2026, sha="a"*64):
    return {"concession": "autopista-central", "approvalRequired": True,
            "status": "parsed_pending_review", "source": "https://concesiones.mop.gob.cl/central.pdf",
            "sha256": sha, "structured": {"candidateType": "fixed_pass", "documentYearLabel": year,
                                         "records": rows if rows is not None else [row()]}}


def report(stamp, docs=None):
    return {"publicationStatus": "NOT_APPROVED", "checkedAtUtc":stamp,
            "documents": docs if docs is not None else [doc()], "errors": []}


class CatalogTests(unittest.TestCase):
    def setUp(self):
        self.db = merge(empty(), report(T1, [doc([row(), row("PA2")])]))

    def test_initial_catalog_is_not_approved(self):
        self.assertEqual(self.db["publicationStatus"], "NOT_APPROVED")
        self.assertEqual(self.db["records"][ID]["charges"][BASIC]["amountHundredths"], 10000)
        self.assertEqual(self.db["lastValueChangeAtUtc"], T1)

    def test_individual_refresh_retains_only_missing_cell(self):
        r = row(base=11000, peak=21000)
        del r["rates"]["1"]["TBP"]
        result = merge(self.db, report(T2,[doc([r,row("PA2")], sha="b"*64)]))
        cells = result["records"][ID]["charges"]
        self.assertEqual(cells[BASIC]["amountHundredths"],11000)
        self.assertEqual(cells[BASIC]["lastChangedAtUtc"],T2)
        self.assertEqual(cells[PEAK]["amountHundredths"],20000)
        self.assertEqual(cells[PEAK]["lastConfirmedAtUtc"],T1)
        self.assertEqual(cells[PEAK]["sourceId"],self.db["records"][ID]["charges"][PEAK]["sourceId"])
        self.assertEqual(cells[PEAK]["status"],"retained")
        n = next(n for n in result["notices"] if n.get("recordId")==ID and PEAK in n.get("charges", []))
        self.assertEqual(n["lastConfirmedAtUtc"],T1)
        self.assertIn("24/12/2026",n["message"])
        self.assertEqual(result["summary"]["chargesRetained"],1)

    def test_invalid_never_overwrites_old(self):
        for value in [0,None,-1,"21000",True,100_000_001]:
            with self.subTest(value=value):
                r = row()
                r["rates"]["1"]["TBP"] = value
                result = merge(self.db, report(T2,[doc([r,row("PA2")])]))
                cell = result["records"][ID]["charges"][PEAK]
                self.assertEqual(cell["amountHundredths"],20000)
                self.assertEqual(cell["status"],"retained")

    def test_complete_outage_preserves_every_charge_and_dates(self):
        result = merge(self.db, report(T2, []))
        self.assertEqual(result["lastCheckedAtUtc"],T2)
        self.assertEqual(result["lastSuccessfulExtractionAtUtc"],T1)
        self.assertEqual(result["lastValueChangeAtUtc"],T1)
        self.assertEqual(result["summary"]["chargesRetained"],16)
        for key in (ID,ID2):
            for name, cell in result["records"][key]["charges"].items():
                old = self.db["records"][key]["charges"][name]
                self.assertEqual(cell["amountHundredths"],old["amountHundredths"])
                self.assertEqual(cell["lastConfirmedAtUtc"],T1)
        self.assertEqual(self.db["records"][ID]["status"],"extracted")

    def test_blocked_document_preserves_records(self):
        d=doc(); d.update(status="blocked",reason="Formato nuevo")
        result=merge(self.db,report(T2,[d]))
        self.assertEqual(result["records"][ID]["reason"],"Formato nuevo")
        self.assertEqual(result["summary"]["chargesRetained"],16)

    def test_missing_row_retained_other_row_updated(self):
        result=merge(self.db,report(T2,[doc([row(base=12000)])]))
        self.assertEqual(result["records"][ID2]["status"],"retained")
        self.assertEqual(result["records"][ID]["charges"][BASIC]["amountHundredths"],12000)
        self.assertEqual(result["summary"]["chargesRetained"],8)

    def test_recovery_clears_retention_without_losing_change_date(self):
        outage=merge(self.db,report(T2,[]))
        recovered=merge(outage,report(T3,[doc([row(),row("PA2")])]))
        cell=recovered["records"][ID]["charges"][BASIC]
        self.assertEqual(cell["status"],"extracted")
        self.assertNotIn("reason",cell)
        self.assertEqual(cell["lastConfirmedAtUtc"],T3)
        self.assertEqual(cell["lastChangedAtUtc"],T1)
        self.assertEqual(recovered["summary"]["chargesRetained"],0)
        self.assertEqual(recovered["lastValueChangeAtUtc"],T1)

    def test_no_prior_value_is_unavailable_not_zero(self):
        r=row(); del r["rates"]["1"]["TBP"]
        result=merge(empty(),report(T1,[doc([r])]))
        self.assertNotIn(PEAK,result["records"][ID]["charges"])
        self.assertIn(PEAK,[v["charge"] for v in result["records"][ID]["unavailable"]])

    def test_ambiguous_documents_or_duplicate_identity_do_not_replace(self):
        for docs in ([doc(),doc(sha="b"*64)],[doc([row(),row()])]):
            result=merge(self.db,report(T2,docs))
            self.assertEqual(result["summary"]["chargesRetained"],16)

    def test_older_edition_never_replaces_newer(self):
        result=merge(self.db,report(T2,[doc(year=2025)]))
        self.assertEqual(result["summary"]["chargesRetained"],16)
        self.assertIn("Edición anterior", result["concessions"]["autopista-central"]["reason"])

    def test_unidentified_row_never_inherits_position(self):
        r=row();r["code"]=None
        result=merge(self.db,report(T2,[doc([r,row("PA2",base=12300)])]))
        self.assertEqual(result["records"][ID]["status"],"retained")
        self.assertEqual(result["records"][ID2]["charges"][BASIC]["amountHundredths"],12300)

    def test_stale_report_or_corrupt_catalog_not_written(self):
        with self.assertRaises(ValueError):
            merge(self.db,report("2026-12-23T19:00:00+00:00"))
        broken=copy.deepcopy(self.db)
        broken["records"][ID]["charges"][PEAK]["amountHundredths"]=0
        with self.assertRaises(ValueError):
            merge(broken,report(T2))

if __name__ == "__main__":
    unittest.main()
