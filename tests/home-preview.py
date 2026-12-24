from pathlib import Path
import shutil
import os
from urllib.parse import urlparse
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parents[1]
output=root/'home-preview-artifacts'
output.mkdir(exist_ok=True)
server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(root)))
Thread(target=server.serve_forever,daemon=True).start()
port=server.server_address[1]
errors=[]
with sync_playwright() as p:
    executable=shutil.which("google-chrome") or shutil.which("google-chrome-stable")
    browser_name=os.environ.get("BROWSER","chromium")
    browser=p.firefox.launch(headless=True) if browser_name=="firefox" else p.chromium.launch(headless=True,executable_path=executable,args=["--no-sandbox"])
    page=browser.new_page(viewport={"width":1440,"height":1060},device_scale_factor=1)
    # Una URL antigua sin versión podría contener JavaScript o CSS previo.
    resources={"/assets/css/home.css","/assets/js/home.js","/herramientas/tools-data.js","/herramientas/tools-render.js"}
    loaded=set()
    def route_request(route):
        url=urlparse(route.request.url)
        if not route.request.url.startswith(f"http://127.0.0.1:{port}/"):
            route.abort()
        elif url.path in resources and not url.query.startswith("v="):
            route.fulfill(status=410,body="Recurso antiguo sin versión")
        else:
            if url.path in resources:
                loaded.add(url.path)
            route.continue_()
    page.route("**/*",route_request)
    page.on("pageerror",lambda err:errors.append(str(err)))
    page.goto(f"http://127.0.0.1:{port}/")
    page.wait_for_selector(".tool-card")
    cards=page.locator(".tool-card")
    assert cards.count()==11
    assert loaded==resources
    assert page.locator("#toolsGrid").evaluate("(el)=>getComputedStyle(el).gridTemplateColumns.split(' ').length")==3
    assert cards.first.evaluate("(el)=>getComputedStyle(el).display")=="flex"
    assert cards.first.evaluate("(el)=>getComputedStyle(el).backgroundColor")=="rgb(255, 255, 255)"
    assert page.locator(".tool-card .app-icon svg").count()==11
    assert page.locator(".tool-card .app-description").count()==11
    assert not page.locator(".featured-card, #featuredTool, #intereses, a[href='#intereses']").count()
    assert not page.locator(".hero-actions, a[href*='proyectos']").count()
    assert page.locator(".tool-card.mobility").count()==1
    assert page.locator(".tool-card.mobility .app-status").inner_text()=="En desarrollo"
    assert page.locator("#toolFilters button").count()==6
    assert page.locator("#toolFilters button[data-category=all]").get_attribute("aria-pressed")=="true"
    page.locator(".hero-portrait img").evaluate("(img)=>img.decode()")
    assert page.locator(".hero-portrait img").evaluate("(img)=>img.complete && img.naturalWidth>0")
    assert page.evaluate("document.documentElement.scrollWidth === window.innerWidth")
    page.screenshot(path=str(output/"home-desktop.png"),full_page=True)
    # Categorías y búsqueda se intersectan; sin destacados fuera del filtro.
    page.locator("[data-category=cat_finance]").click()
    assert cards.count()==3
    assert page.locator("[data-category=cat_finance]").get_attribute("aria-pressed")=="true"
    page.locator("#toolSearch").fill("peajes")
    assert cards.count()==0 and page.locator("#noTools").is_visible()
    page.locator("[data-category=all]").click()
    assert cards.count()==1
    assert cards.first.get_attribute("data-tool-key")=="tool_tag"
    page.locator("#toolSearch").fill("antenas")
    assert cards.count()==1
    assert cards.first.get_attribute("data-tool-key")=="tool_antennas"
    page.locator("#toolSearch").fill("sinresultado")
    assert page.locator("#noTools").is_visible()
    page.locator("#toolSearch").fill("")
    page.locator("[data-category=cat_mobility]").click()
    page.locator("#langEn").click()
    assert page.locator("html").get_attribute("lang")=="en"
    assert page.locator(".tool-card .app-title").inner_text()=="TAG and Toll Calculator"
    assert page.locator("[data-category=cat_mobility]").inner_text()=="Mobility"
    assert page.locator("[data-category=cat_mobility]").get_attribute("aria-pressed")=="true"
    page.reload()
    page.wait_for_selector(".tool-card")
    assert page.locator("html").get_attribute("lang")=="en"
    assert cards.count()==11
    page.locator("[data-tool-key=tool_tag]").click()
    assert "calculadora-tag" in page.url
    assert page.locator("h1").inner_text()=="TAG and Toll Calculator"
    page.locator("#langEs").click()
    assert page.locator("h1").inner_text()=="Calculadora de TAG y peajes"
    page.locator(".back").click()
    assert page.locator("html").get_attribute("lang")=="es"
    page.wait_for_selector(".tool-card")
    for width in (320,390,768,1440):
        page.set_viewport_size({"width":width,"height":844})
        assert page.evaluate("document.documentElement.scrollWidth === window.innerWidth"),f"overflow en {width}"
    page.set_viewport_size({"width":390,"height":844})
    page.locator(".hero-portrait img").evaluate("(img)=>img.decode()")
    assert page.locator(".hero-portrait img").evaluate("(img)=>img.complete && img.naturalWidth>0")
    page.mouse.move(0,0)
    page.screenshot(path=str(output/"home-mobile.png"),full_page=True)
    page.locator("#herramientas").scroll_into_view_if_needed()
    page.locator("[data-category=cat_radio]").click()
    assert cards.count()==3
    assert page.locator("#toolResults").inner_text()=="3 herramientas encontradas"
    print("Navegador:",browser_name)
    print("Pruebas: 11 tarjetas sin destacados, iconos, filtros, búsqueda combinada, ES/EN, persistencia de idioma, acceso TAG, navegación, imagen y 4 anchos de pantalla. Errores JS:",errors)
    assert not errors
    browser.close()
server.shutdown()
