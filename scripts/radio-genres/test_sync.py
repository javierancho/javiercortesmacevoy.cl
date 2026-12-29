import json
from pathlib import Path
import tempfile
import unittest
import sync


class GenreTests(unittest.TestCase):
    def test_country_and_global_tags_and_generic(self):
        stations = [
            {"stationuuid": "a", "name": "Jazz CL", "countrycode": "CL", "tags": " Jazz, noticias, jazz ", "bitrate": 32},
            {"stationuuid": "b", "name": "Sin género", "countrycode": "CL", "tags": "", "bitrate": 64, "votes": 9},
            {"stationuuid": "c", "name": "Rock US", "countrycode": "US", "tags": "rock"},
            {"stationuuid": "d", "name": "Sin género US", "countrycode": "US", "tags": " , , "},
            {"stationuuid": "e", "name": "Sin país", "countrycode": "", "tags": None}
        ]
        with tempfile.TemporaryDirectory() as temp:
            out = Path(temp) / "data"
            sync.publish(stations, out)
            read = lambda p: json.loads((out / p).read_text())
            self.assertEqual(read("CL.json")["tags"], ["jazz", "noticias"])
            self.assertEqual(read("US.json")["tags"], ["rock"])
            self.assertEqual(read("ALL.json")["tags"], ["jazz", "noticias", "rock"])
            self.assertEqual(read("CL.json")["genericCount"], 1)
            self.assertEqual(read("ALL.json")["genericCount"], 3)
            self.assertEqual(read("generic/CL.json")["rows"][0][:4], ["b", "Sin género", 64, "CL"])
            self.assertEqual({row[0] for row in read("generic/ALL.json")["rows"]}, {"b", "d", "e"})
            self.assertEqual(read("manifest.json")["stationCount"], 5)
            with self.assertRaises(ValueError):
                sync.publish([], out)
            self.assertEqual(read("manifest.json")["stationCount"], 5)


if __name__ == "__main__":
    unittest.main()
