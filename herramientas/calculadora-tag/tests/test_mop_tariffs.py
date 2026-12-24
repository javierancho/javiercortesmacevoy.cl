"""Pruebas offline. Todos los datos son sintéticos."""
import importlib.util
import json
import tempfile
import sys
from unittest.mock import patch
import unittest
from pathlib import Path

path = Path(__file__).resolve().parents[1] / "scripts" / "mop_tariffs.py"
sys.path.insert(0, str(path.parent))
spec = importlib.util.spec_from_file_location("mop", path)
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)

FIXTURE = """
PEAJES TARIFAS 2026 / Autopistas Urbanas
ACCESO VIAL AMB
                          PÓRTICO           MANUAL
Autos y Camionetas         $100              $200
con o sin remolque
Camiones y Buses           $230              $300
Camiones con remolque      $350              $400
Motos y Motonetas          $100              $200
"""

def index():
    return "".join('<a href="/uploads/2026/' + k + '.pdf">' + v[0] + "</a>" for k, v in m.ALIASES.items()) + '<a href="https://evil.invalid/COSTANERA-NORTE.pdf">COSTANERA NORTE</a>'

class Tests(unittest.TestCase):
    def test_discover(self):
        docs = m.discover(index())
        self.assertEqual(len(docs), 8)
        self.assertEqual({d["concession"] for d in docs}, set(m.ALIASES))
        self.assertTrue(all(d["source"].startswith("https://concesiones.mop.gob.cl/") for d in docs))
        with self.assertRaises(ValueError):
            m.trusted("https://evil.invalid/foo.pdf")

    def test_money(self):
        self.assertEqual(m.amount_hundredths("$1.778"), 177800)
        self.assertEqual(m.amount_hundredths("1.447,04"), 144704)
        with self.assertRaises(ValueError):
            m.amount_hundredths("1,447.04")

    def test_amb(self):
        r = m.extract_amb(FIXTURE)
        self.assertEqual(r["rates"]["2"]["FLAT"], 23000)
        self.assertEqual(r["manualRatesHundredths"]["2"], 30000)
        self.assertIn("verifiedValidity", r["missingBeforeApproval"])

    def test_reject_amb_malformed(self):
        wrong = FIXTURE.replace("PÓRTICO           MANUAL", "MANUAL            PÓRTICO")
        self.assertEqual(m.candidate_for("acceso-vial-amb", wrong)["status"], "blocked")
        self.assertEqual(m.candidate_for("acceso-vial-amb", FIXTURE.replace("$230", "$230 $240"))["status"], "blocked")
        self.assertEqual(m.candidate_for("costanera-norte", FIXTURE)["status"], "blocked")

    def test_same_url_hash(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            rev = [b"first"]
            def fetch(url):
                if url == m.INDEX:
                    return index().encode()
                return b"%PDF-1.7 synthetic " + url.encode() + (rev[0] if "acceso-vial-amb" in url else b"stable")
            for revision, counts in [(b"first", ["new_source"]*8), (b"first", ["unchanged"]*8),
                                     (b"second", ["changed"]+["unchanged"]*7)]:
                rev[0] = revision
                with patch.dict(m.ADAPTERS, {"acceso-vial-amb": m.extract_amb}, clear=True):
                    self.assertEqual(m.scan(root/"state", root/"report", fetch, lambda _: FIXTURE), 0)
                r = json.loads((root/"report/report.json").read_text())
                self.assertEqual(sorted(e["change"] for e in r["documents"]), sorted(counts))
                self.assertEqual(sum(e["status"] == "parsed_pending_review" for e in r["documents"]), 1)
                self.assertEqual(r["publicationStatus"], "NOT_APPROVED")

    def test_failed_download_does_not_set_tariff(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            def fetch(url):
                return b'<a href="/ACCESO-VIAL.pdf">ACCESO VIAL</a>' if url == m.INDEX else b'<html>not PDF</html>'
            self.assertEqual(m.scan(root/"state", root/"report", fetch), 1)
            r = json.loads((root/"report/report.json").read_text())
            self.assertEqual(r["documents"][0]["status"], "download_or_extract_error")
            self.assertEqual(r["publicationStatus"], "NOT_APPROVED")

    def test_real_pdftotext_synthetic_pdf(self):
        # PDF válido de prueba, generado sin dependencias externas.
        lines = [
            "PEAJES TARIFAS 2026 / Autopistas Urbanas", "ACCESO VIAL AMB",
            "                       PORTICO              MANUAL",
            "Autos y Camionetas      $100                 $200",
            "Camiones y Buses        $230                 $300",
            "Camiones con remolque   $350                 $400",
            "Motos y Motonetas       $100                 $200",
        ]
        stream = ("BT /F1 11 Tf 50 750 Td 15 TL " + " ".join("(" + l + ") Tj T*" for l in lines) + " ET").encode()
        objects = [
            b"<< /Type /Catalog /Pages 2 0 R >>",
            b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
            b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
            b"<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>",
            b"<< /Length " + str(len(stream)).encode() + b" >>\nstream\n" + stream + b"\nendstream",
        ]
        pdf = bytearray(b"%PDF-1.4\n")
        offsets = [0]
        for n, obj in enumerate(objects, 1):
            offsets.append(len(pdf))
            pdf += str(n).encode() + b" 0 obj\n" + obj + b"\nendobj\n"
        xref = len(pdf)
        pdf += ("xref\n0 " + str(len(offsets)) + "\n0000000000 65535 f \n" +
                "".join(str(o).zfill(10) + " 00000 n \n" for o in offsets[1:]) +
                "trailer\n<< /Size " + str(len(offsets)) + " /Root 1 0 R >>\nstartxref\n" + str(xref) + "\n%%EOF\n").encode()
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "fixture.pdf"
            p.write_bytes(pdf)
            self.assertEqual(m.extract_amb(m.extract_text(p))["rates"]["3"]["FLAT"], 35000)

if __name__ == "__main__":
    unittest.main()
