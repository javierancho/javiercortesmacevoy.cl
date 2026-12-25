import json, unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
class GeographyTests(unittest.TestCase):
    def test_catalog_conservative(self):
        geo=json.loads((ROOT/"data/portal-geo-catalog.json").read_text())
        tariffs=json.loads((ROOT/"data/tariff-candidates.json").read_text())["records"]
        self.assertEqual(geo["publicationStatus"],"GEOGRAPHIC_CANDIDATES")
        self.assertEqual(geo["summary"]["approved"],0)
        ids=set()
        linked=set()
        for p in geo["points"]:
            self.assertNotIn(p["id"],ids);ids.add(p["id"])
            self.assertIs(p["approvedForCalculation"],False)
            self.assertTrue(-34.05<=p["lat"]<=-32.95 and -71.15<=p["lon"]<=-70.25)
            self.assertIn(p["source"],geo["sources"])
            if p["tariffRecordId"]:
                k=p["tariffRecordId"]
                self.assertNotIn(k,linked);linked.add(k)
                self.assertEqual(tariffs[k]["concession"],p["concession"])
        self.assertEqual(len(ids),geo["summary"]["locations"])
        self.assertEqual(len(linked),geo["summary"]["linkedRecords"])
        self.assertEqual(sum(c["locations"] for c in geo["coverage"]),len(ids))
        self.assertFalse(any(p["concession"]=="avo-i" for p in geo["points"]))
        self.assertFalse(any(p["tariffRecordId"]=="vespucio-norte|OP|P11" for p in geo["points"]))
if __name__=="__main__":unittest.main()
