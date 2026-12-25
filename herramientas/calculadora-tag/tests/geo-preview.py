"""Prueba real de navegador, sin consumir teselas públicas durante el CI."""
import json, os, shutil
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[3]
out=root/"tag-geo-preview";out.mkdir(exist_ok=True)
vendor=Path(os.environ["LEAFLET_TEST_DIR"])
server=ThreadingHTTPServer(("127.0.0.1",0),partial(SimpleHTTPRequestHandler,directory=str(root)))
Thread(target=server.serve_forever,daemon=True).start()
base=f"http://127.0.0.1:{server.server_address[1]}"
with sync_playwright() as play:
    name=os.getenv("BROWSER","chromium")
    chrome=shutil.which("google-chrome") or shutil.which("google-chrome-stable")
    browser=play.firefox.launch() if name=="firefox" else play.chromium.launch(executable_path=chrome,args=["--no-sandbox"])
    page=browser.new_page(viewport={"width":1440,"height":950})
    errors=[];page.on("pageerror",lambda e:errors.append(str(e)))
    def serve(route):
        u=route.request.url
        if u.startswith(base+"/"):route.continue_()
        elif u.startswith("https://unpkg.com/leaflet@1.9.4/dist/") and u.endswith(("leaflet.js","leaflet.css")):
            path=vendor/u.rsplit("/",1)[1]
            route.fulfill(path=str(path),content_type="text/javascript" if path.suffix==".js" else "text/css",headers={"Access-Control-Allow-Origin":"*"})
        else:route.abort()
    page.route("**/*",serve)
    page.goto(base+"/herramientas/calculadora-tag/")
    page.wait_for_selector("#portalRows tr")
    page.wait_for_selector(".leaflet-marker-icon")
    assert page.locator("#pointCount").inner_text()=="102"
    assert page.locator("#portalRows tr").count()==102
    assert page.locator("#calcButton").is_disabled()
    page.locator("#concessionFilter").select_option("costanera-norte")
    assert page.locator("#portalRows tr").count()==30
    page.locator("#portalSearch").fill("P2.1")
    assert page.locator("#portalRows tr").count()==2
    page.locator("#portalRows tr").first.locator("button.add").click()
    page.locator("#portalRows tr").last.locator("button.add").click()
    assert page.locator("#selectedCount").inner_text()=="2"
    first=page.locator("#selectedRoute li").first.get_attribute("data-point-id")
    page.locator("#selectedRoute li").first.get_by_role("button",name="Bajar").click()
    assert page.locator("#selectedRoute li").last.get_attribute("data-point-id")==first
    page.locator("#modeOrigin").click()
    page.locator("#tagMap").click(position={"x":80,"y":180})
    assert page.locator("#originValue").inner_text()!="Sin seleccionar"
    page.locator("#modeDestination").click()
    page.locator("#tagMap").click(position={"x":180,"y":260})
    assert page.locator("#destinationValue").inner_text()!="Sin seleccionar"
    page.locator("#langEn").click();assert page.locator("h1").inner_text()=="TAG and Toll Calculator"
    page.locator("#langEs").click()
    page.locator("#clearRoute").click();assert page.locator("#selectedCount").inner_text()=="0"
    page.locator("#portalSearch").fill("");page.locator("#concessionFilter").select_option("all")
    page.screenshot(path=str(out/f"{name}-desktop.png"),full_page=True)
    for w in (390,320,768,1440):
        page.set_viewport_size({"width":w,"height":844})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"),f"overflow {w}"
    page.set_viewport_size({"width":390,"height":844})
    page.screenshot(path=str(out/f"{name}-mobile.png"),full_page=True)
    assert not errors,errors
    print(name,": mapa Leaflet, 102 ubicaciones, filtros, orden, origen/destino, idioma, móvil; sin errores JS.")
    browser.close()
server.shutdown()
