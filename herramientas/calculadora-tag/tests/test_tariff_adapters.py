"""Pruebas de seguridad y estructura de los adaptadores (datos sintéticos)."""
import re
import sys
from pathlib import Path
import unittest
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
import tariff_adapters as a
import mop_tariffs as monitor
import validate_report as validation


class AdapterTests(unittest.TestCase):
    def test_all_eight_adapters_registered(self):
        self.assertEqual(set(monitor.ADAPTERS),set(monitor.ALIASES))
        for concession in a.ADAPTERS:
            self.assertEqual(monitor.candidate_for(concession,"documento inválido")["status"],"blocked")

    def test_missing_band_not_zero(self):
        rates=a.grouped_rates([100,200,None, 200,400,None, 300,600,None])
        self.assertNotIn("TS",rates["1"])
        self.assertEqual(rates["4"],rates["1"])
        with self.assertRaises(ValueError):
            a.grouped_rates([100,50,None,200,400,None,300,600,None])

    def test_invalid_empty_or_ambiguous_columns(self):
        with self.assertRaises(ValueError):
            a.positional_rates(["       100,00  200,00"],[8,18,28,38,48,58,68,78,88],0,99)
        with self.assertRaises(ValueError):
            a.header_check("TBFP TBP TS",[91,113.5,124,135,148.5,160,171,184.5,196])

    def test_interval_end_midnight_and_missing_rate(self):
        rule=a.make_rule(a.INTERVAL.fullmatch("21:00 - 00:00"),["weekday"],"TS")
        self.assertEqual(rule["end"],"24:00")
        with self.assertRaises(ValueError):
            a.make_rule(a.INTERVAL.fullmatch("22:00-02:00"),["weekday"],"TBP")
        rates=a.grouped_rates([100,200,None,200,400,None,300,600,None])
        issues=a.row_issues(rates,[rule])
        self.assertTrue(any("sin valor" in x for x in issues))

    def test_overlap_flagged_instead_of_choosing_band(self):
        rates=a.grouped_rates([100,200,300,200,400,600,300,600,900])
        s=[a.make_rule(a.INTERVAL.fullmatch(x),["weekday"],b) for x,b in [("07:00-08:30","TS"),("08:00-09:00","TBP")]]
        self.assertIn("Intervalos superpuestos: weekday",a.row_issues(rates,s))

    def test_new_sur_fingerprint_cannot_reuse_verified_codes(self):
        header=list(" "*164)
        for start,token in zip([55,68,82,93,107,120,129,141,155],list(a.BANDS)*3):
            header[start:start+len(token)]=token
        lines=["PEAJES TARIFAS 2026","AUTOPISTA VESPUCIO SUR","DOMINGO O FESTIVO","".join(header)]
        values=["10,00","20,00","30,00","20,00","40,00","60,00","30,00","60,00","90,00"]
        lines += [" "*53+" ".join("$"+v for v in values) for _ in range(15)]
        result=a.extract_vespucio_sur("\n".join(lines),"unknown")
        self.assertEqual(len(result["records"]),15)
        self.assertTrue(all(r["code"] is None and r["issues"] for r in result["records"]))

    def test_no_publication_or_missing_concessions(self):
        for report in [{"publicationStatus":"APPROVED","documents":[]},
                       {"publicationStatus":"NOT_APPROVED","documents":[],"errors":[]}]:
            with self.assertRaises(ValueError):
                validation.validate(report)

if __name__=="__main__":
    unittest.main()
