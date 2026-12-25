from playwright.sync_api import sync_playwright
import json
import os
from pathlib import Path
BASE = "http://127.0.0.1:8753/herramientas/calculadora-tag/"
catalog=json.loads((Path(__file__).parent.parent/"data/portal-geo-catalog.json").read_text())
p=next(p for p in catalog["points"] if p["code"]=="INT_335")
coords=[[p["lon"],p["lat"]-.002],[p["lon"],p["lat"]+.002]]
def geo(route):
    q=route.request.url
    c=coords[0] if "origen" in q.lower() else coords[1]
    features=[{"type":"Feature","geometry":{"type":"Point","coordinates":c},"properties":{"name":"Resultado","city":"Santiago","country":"Chile","countrycode":"CL"}}]
    if "ambiguo" in q: features.append({"type":"Feature","geometry":{"type":"Point","coordinates":[c[0]-.001,c[1]-.001]},"properties":{"name":"Otra dirección","country":"Chile","countrycode":"CL"}})
    route.fulfill(json={"features":features})
active_fixture=None
def osrm(route):
    if active_fixture:
        return route.fulfill(json=active_fixture)
    route.fulfill(json={"code":"Ok","routes":[{"geometry":{"type":"LineString","coordinates":coords},"distance":2300,"duration":360}]})
with sync_playwright() as pw:
    browser=getattr(pw,os.environ.get("BROWSER","chromium")).launch(**({"executable_path":os.environ["BROWSER_EXECUTABLE"]} if os.environ.get("BROWSER_EXECUTABLE") else {}))
    page=browser.new_page(viewport={"width":1440,"height":900})
    errors=[]
    page.on("pageerror",lambda error:errors.append(str(error)))
    page.route("https://unpkg.com/**",lambda r:r.abort())
    page.route("https://photon.komoot.io/**",geo)
    page.route("https://router.project-osrm.org/**",osrm)
    page.goto(BASE)
    page.wait_for_function("document.getElementById('pointCount').textContent==='150'")
    assert page.locator("#departureDate").get_attribute("type")=="date"
    assert page.locator("#departureTime").get_attribute("type")=="time"
    assert page.locator("#arrivalDate").get_attribute("type")=="date"
    assert page.locator("#arrivalTime").get_attribute("type")=="time"
    page.fill("#originInput","origen ambiguo")
    page.fill("#destinationInput","destino")
    page.click("#simulate")
    page.wait_for_function("document.getElementById('routeStatus').textContent.includes('Confirma')")
    page.select_option("#originChoice","0")
    page.fill("#departureDate","2026-12-24")
    page.fill("#departureTime","12:30")
    page.click("#simulate")
    page.wait_for_function("document.getElementById('routeDistance').textContent.includes('km')")
    assert int(page.locator("#selectedCount").inner_text())>0
    page.wait_for_function("document.getElementById('tagCost').textContent.includes('$')")
    page.fill("#departureDate","2027-01-04")
    page.wait_for_function("document.getElementById('tagCost').textContent.includes('$190')")
    assert "con tarifa disponible" in page.locator("#tagCoverage").inner_text()
    assert page.locator('a[download="tariff-estimates.json"]').count()==1
    page.fill("#fuelPrice","1300")
    page.fill("#fuelEfficiency","10")
    assert page.locator("#fuelCost").inner_text()=="$299"
    assert "0,23" in page.locator("#fuelLitres").inner_text()
    assert page.locator("#totalCost").inner_text().startswith("$")
    page.fill("#fuelEfficiency","12.5")
    assert page.locator("#fuelCost").inner_text()=="$239"
    page.fill("#fuelEfficiency","0")
    assert page.locator("#fuelCost").inner_text()=="—"
    page.fill("#fuelEfficiency","10")
    assert page.locator("#googleLink").get_attribute("href").startswith("https://www.google.com/maps/dir/")
    assert page.get_by_role("button",name="Añadir",exact=True).count()==0
    for width in [320,390,768,1440]:
        page.set_viewport_size({"width":width,"height":900})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"),width
    # AVO I: exercise real OSRM geometry and its official pair and area 2.
    active_fixture=json.loads((Path(__file__).parent/"fixtures/avo-route.json").read_text())
    page.click("#clearRoute")
    page.fill("#originInput","origen AVO")
    page.fill("#destinationInput","destino AVO")
    page.fill("#departureDate","2026-12-25")
    page.fill("#departureTime","11:28")
    page.click("#simulate")
    page.wait_for_function("document.getElementById('tagCost').textContent==='$1.536'")
    assert "2/2" in page.locator("#tagCoverage").inner_text()
    checks=page.locator("#selectedRoute input[type=checkbox]")
    assert checks.count()==2
    checks.first.uncheck()
    assert page.locator("#tagCost").inner_text()=="$267"
    page.click("#langEn")
    assert page.locator("#simulate").inner_text()=="Simulate route"
    page.click("#clearRoute")
    assert page.locator("#routeDistance").inner_text()=="—"
    assert page.locator("#originInput").input_value()==""
    assert not errors,errors
    browser.close()
print("UI tests passed: address disambiguation, automatic detection, split date/time, bilingual, responsive.")
