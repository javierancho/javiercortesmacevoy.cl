"""Pruebas sintéticas de vigencia, fuentes y no publicación."""
import sys
from pathlib import Path
import unittest
from lxml import html
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
from operator_sources import period, trusted, discover, parse_html, merge, snapshot, parse_pdf
from operator_comparison import applicable, compare

class Tests(unittest.TestCase):
    def test_period_distinguishes_future(self):
        self.assertEqual(period("Se aplican a partir del 1 de enero de 2027 para el período 2027"),{"from":"2027-01-01","to":None,"basis":"explicit_start_only"})
        self.assertFalse(applicable({"validity":{"from":"2027-01-01","to":None}},"2026-12-24"))
        self.assertFalse(applicable({"validity":{"from":"2027-01-01","to":None}},"2027-01-01"))
    def test_period_index(self):
        self.assertEqual(period("01 de enero 2026 16 de marzo 2026")["to"],"2026-03-16")
        self.assertEqual(period("tarifas vigentes desde el 01 de febrero al 31 de diciembre de 2026")["from"],"2026-02-01")
    def test_no_inferred_validity(self):
        self.assertIsNone(period("Cuadro de tarifas 2027",2027))
    def test_links_only_trusted_tariffs_current_and_future(self):
        t=html.fromstring("""<div><a href='/resources/descargas/2026.pdf'>2026</a><a href='https://evil.test/2027.pdf'>2027</a><a href='/resources/descargas/2024.pdf'>2024</a></div>""")
        self.assertEqual(len(discover("autopista-central",t,"https://www.autopase.cl/tarifa/listado",2026)),1)
        with self.assertRaises(ValueError):trusted("autopista-central","https://www.autopase.cl.evil.test/t.pdf")
    def test_amb_tag_not_manual(self):
        t=html.fromstring("""<html><p>Tarifas que rigen entre el 01/01/2026 y el 31/12/2026</p><table><tr><th></th><th>Motos autos</th><th>Buses camiones</th><th>Camiones con remolque</th></tr><tr><td>Tarifas aplicables a usuarios con Televía (TAG) habilitado</td><td>$100</td><td>$200</td><td>$300</td></tr><tr><td>Sin TAG</td><td>$999</td><td>$999</td><td>$999</td></tr></table></html>""")
        _,r=parse_html("acceso-vial-amb",t)
        self.assertEqual(r[0]["charges"]["TAG/1/FLAT"],10000)
    def test_raster_is_not_zero(self):
        with self.assertRaises(ValueError):parse_pdf("vespucio-norte","\f",{"year":2026,"validity":None})
    def test_distinct_years_and_failed_scan_retain_documents(self):
        doc=snapshot("acceso-vial-amb","https://www.accesovialamb.cl/tarifas/","html",b"2026",{"from":"2026-01-01","to":"2026-12-31"},[{"id":"x","charges":{"TAG/1/FLAT":100}}],"parsed_pending_review",year=2026)
        newer=snapshot("acceso-vial-amb",doc["url"],"html",b"2027",{"from":"2027-01-01","to":"2027-12-31"},[{"id":"x","charges":{"TAG/1/FLAT":200}}],"parsed_pending_review",year=2027)
        def report(docs,day):return {"checkedAtUtc":day,"publicationStatus":"NOT_APPROVED","documents":docs,"errors":[]}
        db=merge({"publicationStatus":"NOT_APPROVED"},report([doc],"2026-12-24T00:00:00Z"))
        db=merge(db,report([newer],"2026-12-25T00:00:00Z"))
        self.assertEqual(len(db["versions"]),2)
        self.assertEqual(db["versions"][doc["id"]]["lastScanStatus"],"retained")
        self.assertEqual(db["versions"][doc["id"]]["records"][0]["charges"]["TAG/1/FLAT"],100)
        self.assertEqual(db["publicationStatus"],"NOT_APPROVED")
    def test_comparison_never_uses_future_or_retained(self):
        day="2026-12-24";code="TAG/1/FLAT";key="acceso-vial-amb|TAG"
        m={"publicationStatus":"NOT_APPROVED","lastCheckedAtUtc":"x","sources":{"s":{"documentYearLabel":2026,"url":"https://mop.cl/t.pdf"}},"records":{key:{"charges":{code:{"status":"extracted","sourceId":"s","amountHundredths":100}}}}}
        base={"id":"v","url":"https://source.test","kind":"pdf","lastScanStatus":"retrieved","records":[{"id":key,"charges":{code:200}}]}
        o={"publicationStatus":"NOT_APPROVED","lastCheckedAtUtc":"x","versions":{"v":{**base,"validity":{"from":"2027-01-01","to":"2027-12-31"}}}}
        self.assertEqual(compare(m,o,day)["summary"]["mop_only"],1)
        o["versions"]["v"]={**base,"validity":{"from":"2026-01-01","to":"2026-12-31"}}
        self.assertEqual(compare(m,o,day)["summary"]["difference"],1)
        self.assertEqual(m["records"][key]["charges"][code]["amountHundredths"],100)

if __name__=="__main__":unittest.main()
