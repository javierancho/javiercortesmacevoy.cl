from pathlib import Path
import shutil, os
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
 browser=p.chromium.launch(headless=True,executable_path=executable,args=["--no-sandbox"])
 page=browser.new_page(viewport={"width":1440,"height":1060},device_scale_factor=1)
 page.route("**/*",lambda route:route.continue_() if route.request.url.startswith(f"http://127.0.0.1:{port}/") else route.abort())
 page.on("pageerror",lambda err:errors.append(str(err)))
 page.goto(f"http://127.0.0.1:{port}/")
 page.wait_for_selector(".featured-card")
 assert page.locator(".tool-link").count()==10
 assert page.locator(".featured-card").count()==1
 assert not page.locator("#intereses, a[href='#intereses']").count()
 assert page.locator(".hero-portrait img").evaluate("(img)=>img.complete && img.naturalWidth>0")
 page.screenshot(path=str(output/"home-desktop.png"),full_page=True)
 page.locator("#toolSearch").fill("peajes")
 assert page.locator(".tool-link").count()==0
 assert page.locator(".featured-card").count()==1
 page.locator("#toolSearch").fill("antenas")
 assert page.locator(".tool-link").count()==1
 assert page.locator(".featured-card").count()==0
 page.locator("#toolSearch").fill("sinresultado")
 assert page.locator("#noTools").is_visible()
 page.locator("#toolSearch").fill("")
 page.locator("#langEn").click()
 assert page.locator("html").get_attribute("lang")=="en"
 assert page.locator(".featured-card h3").inner_text()=="TAG and Toll Calculator"
 page.reload();page.wait_for_selector(".featured-card")
 assert page.locator("html").get_attribute("lang")=="en"
 page.locator(".feature-action").click()
 assert "calculadora-tag" in page.url
 assert page.locator("h1").inner_text()=="TAG and Toll Calculator"
 page.locator("#langEs").click()
 assert page.locator("h1").inner_text()=="Calculadora de TAG y peajes"
 page.locator(".back").click()
 assert page.locator("html").get_attribute("lang")=="es"
 page.set_viewport_size({"width":390,"height":844})
 page.wait_for_selector(".featured-card")
 page.locator(".hero-portrait img").evaluate("(img)=>img.decode()")
 assert page.locator(".hero-portrait img").evaluate("(img)=>img.complete && img.naturalWidth>0")
 assert page.evaluate("document.documentElement.scrollWidth === window.innerWidth"), "overflow mobile"
 page.screenshot(path=str(output/"home-mobile.png"),full_page=True)
 print("Pruebas: 11 accesos, búsqueda, ES/EN, persistencia, página TAG, retorno, imagen y overflow móvil OK. Errores JS:",errors)
 assert not errors
 browser.close()
server.shutdown()
