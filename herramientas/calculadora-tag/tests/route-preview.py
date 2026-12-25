from playwright.sync_api import sync_playwright
import json
import os
import hashlib
from tempfile import TemporaryDirectory
from urllib.request import urlopen
from urllib.parse import unquote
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
reverse_fixture=None
reverse_failure=False
route_calls=[]
def osrm(route):
    path=unquote(route.request.url.split("/driving/")[1].split("?")[0])
    route_calls.append(path)
    reverse=path.startswith(",".join(str(x) for x in coords[1]))
    if reverse and reverse_failure:
        return route.fulfill(status=503,body="unavailable")
    if reverse and reverse_fixture:
        return route.fulfill(json=reverse_fixture)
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
    page.add_init_script("""Object.defineProperty(navigator,"share",{configurable:true,value:async data=>{if(window.__shareReject)throw new Error("unavailable");window.__shared=data;}});
    Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:async text=>{if(window.__copyReject)throw new Error("unavailable");window.__copied=text;}}});""")
    page.goto(BASE)
    page.wait_for_function("(count)=>Number(document.getElementById('pointCount').textContent)===count",arg=len(catalog["points"]))
    assert page.locator("#shareResult").is_disabled()
    assert page.locator("#copyResult").is_disabled()
    assert page.locator("#departureDate").get_attribute("type")=="date"
    assert page.locator("#departureTime").get_attribute("type")=="time"
    assert page.locator("#arrivalDate").get_attribute("type")=="date"
    assert page.locator("#arrivalTime").get_attribute("type")=="time"
    # Location formats are handled before making a geocoding request.
    page.fill("#originInput","-33.45, -70.66")
    page.click("#originSearch")
    page.wait_for_function("document.querySelector('#originStatus').textContent.includes('Coordenadas GPS')")
    page.fill("#destinationInput","https://www.google.com/maps/place/Foo/@-33.4,-70.6,15z/data=!3d-33.45!4d-70.66")
    page.click("#destinationSearch")
    page.wait_for_function("document.querySelector('#destinationStatus').textContent.includes('-33.45, -70.66')")
    page.fill("#originInput","7500000")
    page.click("#originSearch")
    page.wait_for_function("document.querySelector('#originChoice').options.length===2")
    assert page.locator("#originChoice").input_value()==""
    assert "Providencia" in page.locator("#originChoice option").last.text_content()
    assert "aproximada" in page.locator("#originChoice option").last.text_content()
    page.select_option("#originChoice","0")
    page.fill("#destinationInput","56RM0000+")
    page.click("#destinationSearch")
    page.wait_for_function("document.querySelector('#destinationChoice').options.length===2")
    assert "Plus Code" in page.locator("#destinationChoice option").last.text_content()
    page.fill("#destinationInput","9G8F+6W")
    page.click("#destinationSearch")
    page.wait_for_function("document.querySelector('#destinationStatus').textContent.includes('comuna')")
    page.fill("#destinationInput","https://maps.app.goo.gl/abc")
    page.click("#destinationSearch")
    page.wait_for_function("document.querySelector('#destinationStatus').textContent.includes('abreviado')")
    page.click("#clearRoute")
    page.fill("#originInput","origen ambiguo")
    page.fill("#destinationInput","destino")
    page.click("#simulate")
    page.wait_for_function("document.getElementById('routeStatus').textContent.includes('Confirma')")
    page.select_option("#originChoice","0")
    page.fill("#departureDate","2026-12-24")
    page.fill("#departureTime","12:30")
    page.click("#simulate")
    page.wait_for_function("document.getElementById('routeDistance').textContent.includes('km')")
    assert page.locator("#routeDuration").inner_text()=="6 min"
    assert page.locator("#outboundMetric").is_hidden()
    assert page.locator("#returnMetric").is_hidden()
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
    page.click("#shareResult")
    summary=page.evaluate("window.__shared.text")
    assert "Solo ida" in summary and "Combustible: $299" in summary and "Distancia: 2,3 km" in summary
    assert "Duración estimada: 6 min" in summary
    assert summary.endswith("https://javiercortesmacevoy.cl/herramientas/calculadora-tag/")
    assert "No constituye información oficial" in summary
    page.click("#copyResult")
    assert page.evaluate("window.__copied")==summary
    toast=page.locator("#copyToast")
    page.wait_for_function("document.querySelector('#copyToast').textContent==='Resumen copiado.'")
    assert toast.get_attribute("role")=="status"
    assert toast.evaluate("(el)=>getComputedStyle(el).position==='fixed'")
    assert page.locator("#shareFeedback").inner_text()==""
    page.wait_for_function("document.querySelector('#copyToast').textContent===''",timeout=6500)
    page.set_viewport_size({"width":390,"height":844})
    page.evaluate("window.__shareReject=true")
    page.click("#shareResult")
    page.wait_for_function("document.querySelector('#copyToast').textContent==='Resumen copiado.'")
    box=toast.bounding_box()
    assert box and box["x"]>=0 and box["x"]+box["width"]<=390 and box["y"]>=0 and box["y"]+box["height"]<=844
    page.wait_for_function("parseFloat(getComputedStyle(document.querySelector('#copyToast')).opacity)>.95")
    page.set_viewport_size({"width":1440,"height":900})
    page.evaluate("window.__copyReject=true")
    page.click("#copyResult")
    assert page.locator("#shareManual").is_visible()
    assert page.locator("#shareManual").input_value()==summary
    assert toast.inner_text()==""
    page.evaluate("window.__shareReject=false;window.__copyReject=false")
    page.fill("#fuelEfficiency","12.5")
    assert not page.locator("#shareManual").is_visible()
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
    assert page.locator("#outboundTableBox table tbody tr").count()==2
    assert page.locator("#outboundTableBox th").all_inner_texts()==["N.º mapa","Pórtico / peaje","Paso estimado","Tarifa","Estado","Incluir","Mapa"]
    assert page.locator("#outboundTableBox").evaluate("(box)=>box.scrollHeight<=box.clientHeight+2")
    for width in [320,390,768,1440]:
        page.set_viewport_size({"width":width,"height":900})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"),width
        assert page.locator(".route-detail").evaluate("(el)=>el.getBoundingClientRect().top>=document.querySelector('.tag-layout').getBoundingClientRect().bottom")
        assert page.locator("#outboundTableBox").evaluate("(el)=>el.clientWidth<=el.parentElement.clientWidth")
    assert page.locator("#outboundTableBox").evaluate("(el)=>el.scrollWidth<=el.clientWidth+2")
    page.click("#langEn")
    assert page.locator("#outboundTableBox th").first.inner_text()=="Map no."
    page.click("#langEs")
    # Changing tariff scenario recalculates, no new route requests.
    before=len(route_calls)
    page.click('#tariffModes button[data-mode=high]')
    assert page.locator("#tagCost").inner_text()=="$3.072"
    page.click('#tariffModes button[data-mode=low]')
    assert page.locator("#tagCost").inner_text()=="$1.536"
    assert len(route_calls)==before
    page.click('#tariffModes button[data-mode=auto]')
    checks.first.uncheck()
    assert page.locator("#tagCost").inner_text()=="$267"
    # Independent return geometry: Viaducto to Tobalaba instead of reversing the original AVO charges.
    reverse_fixture=json.loads((Path(__file__).parent/"fixtures/avo-reverse.json").read_text())
    page.locator('label:has(input[name=tripMode][value=round])').click()
    page.wait_for_function("document.getElementById('tagCost').textContent==='$3.703'")
    assert page.locator("#returnFields").is_visible()
    def expected_duration(seconds):
        minutes=int(seconds/60+0.5)
        return f"{minutes//60} h {minutes%60} min" if minutes>=60 else f"{minutes} min"
    outbound_seconds=active_fixture["routes"][0]["duration"]
    return_seconds=reverse_fixture["routes"][0]["duration"]
    assert page.locator("#outboundDuration").inner_text()==expected_duration(outbound_seconds)
    assert page.locator("#returnDuration").inner_text()==expected_duration(return_seconds)
    assert page.locator("#routeDuration").inner_text()==expected_duration(outbound_seconds+return_seconds)
    assert page.locator("#tripDurationHint").is_visible()
    assert page.locator("#returnSelectedRoute tr").count()==1
    assert page.locator("#returnTableBox").is_visible()
    assert page.locator("#returnTableBox th").count()==7
    assert "P202" in page.locator("#returnSelectedRoute").inner_text()
    assert "P211" in page.locator("#returnSelectedRoute").inner_text()
    assert "3/3" in page.locator("#tagCoverage").inner_text()
    assert "Regreso inmediato estimado" in page.locator("#returnTimeHint").inner_text()
    assert "waypoints=" in page.locator("#googleLink").get_attribute("href")
    page.fill("#returnDate","2026-12-26")
    page.fill("#returnTime","18:00")
    assert "2026-12-26" in page.locator("#returnSelectedRoute").inner_text()
    assert page.locator("#tagCost").inner_text()=="$3.703"
    page.fill("#fuelPrice","1300")
    page.fill("#fuelEfficiency","10")
    distance=active_fixture["routes"][0]["distance"]+reverse_fixture["routes"][0]["distance"]
    actual_fuel=round(distance/1000/10*1300)
    assert page.locator("#fuelCost").inner_text()=="$"+f"{actual_fuel:,}".replace(",",".")
    assert page.locator("#legBreakdown").is_visible()
    assert "Ida" in page.locator("#outboundBreakdown").inner_text()
    assert "Vuelta" in page.locator("#returnBreakdown").inner_text()
    page.click("#shareResult")
    summary=page.evaluate("window.__shared.text")
    assert "Ida y vuelta" in summary and "TAG y peajes: $3.703" in summary
    assert page.locator("#totalCost").inner_text() in summary
    assert "Tiempo de ida: "+expected_duration(outbound_seconds) in summary
    assert "Tiempo de regreso: "+expected_duration(return_seconds) in summary
    assert "Tiempo total de viaje: "+expected_duration(outbound_seconds+return_seconds) in summary
    before=len(route_calls)
    page.click('#tariffModes button[data-mode=peak]')
    assert page.locator("#tagCost").inner_text()=="$7.405"
    page.click('#tariffModes button[data-mode=high]')
    assert page.locator("#tagCost").inner_text()=="$7.405"
    assert len(route_calls)==before
    page.click('#tariffModes button[data-mode=auto]')
    # Invalid return date/time is not summed, then recover without new routing.
    page.fill("#returnDate","2026-12-25")
    page.fill("#returnTime","10:00")
    assert page.locator("#tagCost").inner_text()=="$1.536"
    assert "antes" in page.locator("#costStatus").inner_text()
    page.fill("#returnTime","18:00")
    assert page.locator("#tagCost").inner_text()=="$3.703"
    # Responsive controls remain in the viewport in both directions.
    for width in [320,390,768,1440]:
        page.set_viewport_size({"width":width,"height":900})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"),width
        assert page.locator(".choice-buttons").evaluate("""el=>{const b=el.getBoundingClientRect();return [...el.querySelectorAll('span')].every(s=>{const r=s.getBoundingClientRect();return r.left>=b.left&&r.right<=b.right+.5&&r.top>=b.top&&r.bottom<=b.bottom+.5})}"""),width
    # Switch back without refetch: one-way charges and miles only.
    page.locator('label:has(input[name=tripMode][value=one])').click()
    assert page.locator("#tagCost").inner_text()=="$1.536"
    assert not page.locator("#returnFields").is_visible()
    assert not page.locator("#legBreakdown").is_visible()
    assert page.locator("#outboundMetric").is_hidden()
    assert page.locator("#returnMetric").is_hidden()
    assert page.locator("#routeDuration").inner_text()==expected_duration(outbound_seconds)
    # Route API failure on return leaves outbound totals explicitly partial.
    reverse_failure=True
    page.locator('label:has(input[name=tripMode][value=round])').click()
    page.wait_for_function("document.getElementById('costStatus').textContent.includes('Solo se incluye la ida')")
    assert page.locator("#tagCost").inner_text()=="$1.536"
    assert "parcial" in page.locator("#totalLabel").inner_text().lower()
    page.click("#shareResult")
    summary=page.evaluate("window.__shared.text")
    assert "parcial" in summary.lower() and "Solo se incluye la ida" in summary
    assert page.locator("#returnDuration").inner_text()=="—"
    assert page.locator("#routeDuration").inner_text()=="—"
    assert "Tiempo total de viaje: Sin calcular" in summary
    page.click("#langEn")
    for width in [320,390,1440]:
        page.set_viewport_size({"width":width,"height":900})
        assert page.locator(".choice-buttons").evaluate("""el=>{const b=el.getBoundingClientRect();return [...el.querySelectorAll('span')].every(s=>{const r=s.getBoundingClientRect();return r.left>=b.left&&r.right<=b.right+.5&&r.top>=b.top&&r.bottom<=b.bottom+.5})}"""),width
    page.click("#shareResult")
    assert "Round trip" in page.evaluate("window.__shared.text")
    assert "Total travel time: Not calculated" in page.evaluate("window.__shared.text")
    assert page.locator("#routeDurationLabel").inner_text()=="Total travel time"
    assert page.locator("#simulate").inner_text()=="Simulate route"
    page.click("#clearRoute")
    assert page.locator("#routeDistance").inner_text()=="—"
    assert page.locator("#originInput").input_value()==""
    assert page.locator("#shareResult").is_disabled()
    assert not errors,errors
    # Optional real Leaflet integration test, using local pinned assets to avoid network flakiness.
    asset_dir=os.environ.get("LEAFLET_TEST_ASSETS")
    temp_assets=None
    if not asset_dir and os.environ.get("GITHUB_ACTIONS")=="true":
        temp_assets=TemporaryDirectory()
        asset_dir=temp_assets.name
        for filename,digest in {"leaflet.js":"db49d009c841f5ca34a888c96511ae936fd9f5533e90d8b2c4d57596f4e5641a","leaflet.css":"a7837102824184820dfa198d1ebcd109ff6d0ff9a2672a074b9a1b4d147d04c6"}.items():
            for base in ["https://unpkg.com/leaflet@1.9.4/dist/","https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/"]:
                try:
                    with urlopen(base+filename,timeout=20) as response:
                        contents=response.read()
                    assert hashlib.sha256(contents).hexdigest()==digest
                    (Path(asset_dir)/filename).write_bytes(contents)
                    break
                except Exception as exc:
                    print("Leaflet asset download:",exc)
            else:
                raise RuntimeError("Could not retrieve pinned Leaflet asset: "+filename)
    if asset_dir:
        map_page=browser.new_page(viewport={"width":1440,"height":900},reduced_motion="reduce")
        map_page.route("https://unpkg.com/leaflet@1.9.4/dist/*",lambda r:r.fulfill(path=str(Path(asset_dir)/r.request.url.split("/")[-1]),headers={"access-control-allow-origin":"*"}))
        map_page.route("https://tile.openstreetmap.org/**",lambda r:r.abort())
        map_page.route("https://photon.komoot.io/**",geo)
        map_page.route("https://router.project-osrm.org/**",osrm)
        map_page.goto(BASE)
        map_page.wait_for_function("document.querySelector('.leaflet-container') && document.querySelector('#portalRows .locate:not(:disabled)')")
        for width in [1440,390]:
            map_page.set_viewport_size({"width":width,"height":900})
            if map_page.locator(".inventory").get_attribute("open") is None:
                map_page.locator(".inventory > summary").click()
            clicked=map_page.locator("#portalRows tr").nth(0 if width==1440 else 1)
            title=clicked.locator("td strong").inner_text()
            clicked.locator(".locate").click()
            map_page.wait_for_function("(() => {const nodes=document.querySelectorAll('.leaflet-popup-content strong');return nodes.length===1 && nodes[0].textContent==="+json.dumps(title)+";})()")
            map_page.wait_for_function("(() => {const b=document.querySelector('#tagMap').getBoundingClientRect();return b.top>=0 && b.bottom<=innerHeight;})()")
            assert map_page.locator(".leaflet-popup-content strong").inner_text()==title
        # Match individual fixed numbers before and after calculating routes; no cluster counts.
        map_page.set_viewport_size({"width":1440,"height":900})
        map_page.wait_for_function("document.querySelector('[data-portal-key=\\'avo:P101\\']')")
        def marker_numbers():
            return map_page.locator(".portal-number[data-portal-key]").evaluate_all("(nodes)=>Object.fromEntries(nodes.map(n=>[n.dataset.portalKey,n.dataset.portalNumber]))")
        original_numbers=marker_numbers()
        assert len(original_numbers)>150 and len(set(original_numbers.values()))==len(original_numbers)
        def check_route_numbers():
            for row in map_page.locator(".route-pass[data-portal-number]").all():
                number=row.get_attribute("data-portal-number")
                assert row.locator(".route-num").inner_text()==number
                mark=map_page.locator(f'.portal-number[data-portal-number="{number}"]')
                assert mark.count()==1 and mark.inner_text()==number
        active_fixture=None
        reverse_fixture=None
        reverse_failure=False
        map_page.fill("#originInput","origen")
        map_page.fill("#destinationInput","destino")
        map_page.fill("#departureDate","2026-12-24")
        map_page.fill("#departureTime","12:30")
        map_page.click("#simulate")
        map_page.wait_for_function("document.getElementById('tagCost').textContent.includes(String.fromCharCode(36))")
        check_route_numbers()
        assert marker_numbers()==original_numbers
        included=map_page.locator("#selectedRoute .route-pass:has(input:checked)").first
        num=included.get_attribute("data-portal-number")
        marker=map_page.locator(f'.portal-number[data-portal-number="{num}"]')
        assert "chosen" in marker.get_attribute("class")
        included.locator(".route-map-link").click()
        map_page.wait_for_function("(() => {const n=document.querySelector('.leaflet-popup-content .map-popup-number');return n?.textContent==="+json.dumps(num)+";})()")
        map_page.locator(".leaflet-popup-content .route-map-link").click()
        map_page.wait_for_function("document.activeElement?.closest('.route-pass')?.dataset.portalNumber==="+json.dumps(num))
        map_page.locator(f'#selectedRoute .route-pass[data-portal-number="{num}"] input[type=checkbox]').uncheck()
        assert "review-portal" in marker.get_attribute("class")
        assert marker_numbers()==original_numbers
        map_page.locator(f'#selectedRoute .route-pass[data-portal-number="{num}"] input[type=checkbox]').check()
        assert "chosen" in marker.get_attribute("class")
        # AVO uses a stable entrance/fixed-gate number even when the exit changes.
        active_fixture=json.loads((Path(__file__).parent/"fixtures/avo-route.json").read_text())
        reverse_fixture=json.loads((Path(__file__).parent/"fixtures/avo-reverse.json").read_text())
        map_page.click("#clearRoute")
        map_page.fill("#originInput","origen AVO")
        map_page.fill("#destinationInput","destino AVO")
        map_page.fill("#departureDate","2026-12-25")
        map_page.fill("#departureTime","11:28")
        map_page.click("#simulate")
        map_page.wait_for_function("document.getElementById('tagCost').textContent==='$1.536'")
        check_route_numbers()
        outbound_numbers=map_page.locator("#selectedRoute .route-num").all_inner_texts()
        assert marker_numbers()==original_numbers
        map_page.locator('label:has(input[name=tripMode][value=round])').click()
        map_page.wait_for_function("document.getElementById('tagCost').textContent==='$3.703'")
        check_route_numbers()
        assert map_page.locator("#selectedRoute .route-num").all_inner_texts()==outbound_numbers
        assert map_page.locator("#returnSelectedRoute .route-num").count()==1
        assert marker_numbers()==original_numbers
        map_page.set_viewport_size({"width":390,"height":844})
        map_page.locator("#returnSelectedRoute .route-map-link").first.click()
        num=map_page.locator("#returnSelectedRoute .route-num").first.inner_text()
        map_page.wait_for_function("(() => {const n=document.querySelector('.leaflet-popup-content .map-popup-number');return n?.textContent==="+json.dumps(num)+";})()")
        assert map_page.locator(".leaflet-popup-content .map-popup-number").inner_text()==num
        # Distinct route lines, directional arrows and exact endpoint selection by map click.
        map_page.wait_for_function("document.querySelector('.trip-stroke.trip-outbound') && document.querySelector('.trip-stroke.trip-return')")
        assert map_page.locator(".outbound-swatch").is_visible()
        assert map_page.locator(".return-swatch").is_visible()
        assert map_page.locator(".trip-stroke.trip-outbound").get_attribute("stroke")=="#1558bd"
        assert map_page.locator(".trip-stroke.trip-return").get_attribute("stroke")=="#cc6415"
        assert map_page.locator(".trip-direction.outbound").count()>0
        assert map_page.locator(".trip-direction.return").count()>0
        map_page.click("#originPick")
        assert map_page.locator("#mapPickBar").is_visible()
        map_page.click("#cancelPick")
        assert not map_page.locator("#mapPickBar").is_visible()
        map_page.click("#destinationPick")
        # Click a bare part of the map (tiles are disabled in this fixture).
        pos=map_page.locator("#tagMap").evaluate("""el=>{const b=el.getBoundingClientRect();for(let y=85;y<b.height-40;y+=27)for(let x=75;x<b.width-40;x+=27){const hit=document.elementFromPoint(b.left+x,b.top+y);if(hit&&el.contains(hit)&&!hit.closest('.leaflet-marker-icon,.leaflet-popup,.leaflet-control'))return {x,y};}return null;}""")
        assert pos
        map_page.locator("#tagMap").click(position=pos,force=True)
        map_page.wait_for_function("document.querySelector('#destinationStatus').textContent.includes('Punto elegido en mapa')")
        assert not map_page.locator("#mapPickBar").is_visible()
        assert "," in map_page.locator("#destinationInput").input_value()
        map_page.close()
    if temp_assets:temp_assets.cleanup()
    browser.close()
print("UI tests passed: address disambiguation, automatic detection, split date/time, bilingual, responsive.")


