"""Exercise current, individual, and complete history PNGs with isolated Firebase."""
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial
from threading import Thread
from tempfile import TemporaryDirectory
import struct, json, os
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
SERVER = ThreadingHTTPServer(("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory=str(ROOT)))
Thread(target=SERVER.serve_forever, daemon=True).start()
BASE = f"http://127.0.0.1:{SERVER.server_port}/"
HOUSES = ["Gryffindor", "Hufflepuff", "Ravenclaw", "Slytherin"]
WINNERS = ["Slytherin", "Gryffindor", "Gryffindor", "Ravenclaw", "Slytherin", "Ravenclaw", "Ravenclaw", "Gryffindor", "Gryffindor", "Gryffindor", "Gryffindor", "Ravenclaw", "Ravenclaw"]
SCORES = dict(zip(HOUSES, [50, -5, 50, 12]))
CUPS = [{"copa": i+1, "anio": "2023-2024" if i == 11 else str(2012+i if i < 12 else 2025), "ganador": w} for i, w in enumerate(WINNERS)]
CUPS.append({"copa":14,"anio":"2026","ganador":"Hufflepuff","puntajesFinales":dict(zip(HOUSES,[10,40,20,5]))})
STATE = {"bases": dict.fromkeys(HOUSES,0), "puntosEvento": SCORES, "actividades":["General"],"historial":[],"copas":CUPS}

def png_size(path):
    with open(path,"rb") as f:
        h = f.read(24)
    assert h[:8] == b"\x89PNG\r\n\x1a\n", h
    return struct.unpack(">II", h[16:24])

try:
  with sync_playwright() as p, TemporaryDirectory() as tmp:
    browser = p.chromium.launch(args=["--no-sandbox"], executable_path=os.environ.get("PLAYWRIGHT_CHROMIUM_EXECUTABLE"))
    ctx = browser.new_context(viewport={"width":390,"height":844}, accept_downloads=True, service_workers="block")
    ctx.add_init_script("""
        window.cardText = [];
        window.cardWrites = 0;
        const original = CanvasRenderingContext2D.prototype.fillText;
        CanvasRenderingContext2D.prototype.fillText = function(text,...args) {
            window.cardText.push(String(text));
            return original.call(this,text,...args);
        };
        window.shareMode = "unsupported";
        window.sharedFiles=[];
        Object.defineProperty(navigator,"canShare",{configurable:true,value:()=>window.shareMode!=="unsupported"});
        Object.defineProperty(navigator,"share",{configurable:true,value:async (data)=>{
            if(window.shareMode==="cancel") throw new DOMException("Cancelled","AbortError");
            if(window.shareMode==="denied") throw new DOMException("Denied","NotAllowedError");
            const file=data.files[0];
            window.sharedFiles.push({name:file.name,type:file.type,size:file.size,title:data.title,active:navigator.userActivation.isActive});
        }});
    """)
    def route(r):
        url = r.request.url
        if url.endswith("/firebase-app.js"):
            r.fulfill(content_type="text/javascript",body="export const initializeApp=()=>({});")
        elif url.endswith("/firebase-database.js"):
            body = f"""const state={json.dumps(STATE)};export const getDatabase=()=>({{}});
            export const ref=(_,path)=>({{path}});
            export const onValue=(r,cb)=>{{queueMicrotask(()=>cb({{exists:()=>true,val:()=>r.path==='.info/connected'?true:state}}));return ()=>{{}}}};
            export const get=async()=>({{val:()=>state}}); export const runTransaction=async()=>{{window.cardWrites++;throw Error("unexpected write")}};"""
            r.fulfill(content_type="text/javascript",body=body)
        elif url.startswith(BASE) or url.startswith("data:"):
            r.continue_()
        else:
            r.abort()
    ctx.route("**/*",route)
    page=ctx.new_page()
    page.goto(BASE)
    expect(page.locator("#loading-overlay")).not_to_be_visible(timeout=15000)
    expect(page.locator("#tabla-posiciones")).to_contain_text("50")
    def capture(selector,filename,dimensions=None):
        page.evaluate("window.cardText=[]")
        with page.expect_download() as event:
            page.locator(selector).click()
        dl=event.value
        assert dl.suggested_filename.startswith(filename),dl.suggested_filename
        path=Path(tmp)/dl.suggested_filename
        dl.save_as(path)
        w,h=png_size(path)
        if dimensions: assert (w,h)==dimensions,(w,h)
        return page.evaluate("window.cardText"),path
    current,path=capture('button[onclick="descargarTarjetaActual()"]',"wizarcon-copa-15-resultados-parciales",(1080,1350))
    assert "Resultados parciales" in current and "Empate en el primer puesto" in current
    assert current.count("#1")==2 and "-5 pts" in current and "50 pts" in current
    page.evaluate("window.shareMode='supported'")
    page.locator('button[onclick="compartirTarjetaActual()"]').click()
    expect(page.locator("#status-banner")).to_contain_text("lista para compartir")
    share=page.evaluate("window.sharedFiles.at(-1)")
    assert share["type"]=="image/png" and share["size"]>0 and share["active"],share
    page.get_by_role("button",name="Ver Historial de Copas").click()
    expect(page.locator("#vista-historial-copas")).to_be_visible()
    expect(page.get_by_role("button",name="Compartir historial completo")).to_be_visible()
    page.evaluate("window.shareMode='unsupported'")
    history,path=capture('button[onclick="descargarTarjetaHistorial()"]',"wizarcon-historial-de-copas",(1080,696+14*76))
    assert all(f"#{i}" in history for i in range(1,15)),history
    assert "2023-2024" in history
    assert "14 copas • 2012 – 2026" in history
    assert "Mejor racha: Gryffindor · 4 copas" in history
    assert "Racha vigente: Hufflepuff · 1 copa" in history
    assert "Historial archivado · La Copa actual no se incluye" in history
    if __import__("os").environ.get("WIZARCON_CARD_PREVIEW"):
        import shutil
        shutil.copy(path,__import__("os").environ["WIZARCON_CARD_PREVIEW"])
    # Legacy archived winner card remains available and does not invent points.
    page.locator("#tabla-copas tr.cup-row").first.click()
    legacy,_=capture('#detalle-copa button.btn-download-card',"wizarcon-copa-1-2012",(1080,1350))
    assert "Ganador" in legacy and "Ganó Slytherin" in legacy
    page.locator("#tabla-copas tr.cup-row").last.click()
    archived,_=capture('#detalle-copa button.btn-download-card',"wizarcon-copa-14-2026",(1080,1350))
    assert "40 pts" in archived and "Ganó Hufflepuff" in archived
    page.evaluate("window.shareMode='supported';window.cardText=[]")
    page.get_by_role("button",name="Compartir historial completo").click()
    expect(page.locator("#status-banner")).to_contain_text("lista para compartir")
    share=page.evaluate("window.sharedFiles.at(-1)")
    assert share["name"]=="wizarcon-historial-de-copas.png" and share["active"]
    page.evaluate("window.shareMode='denied'")
    with page.expect_download() as event:
        page.get_by_role("button",name="Compartir historial completo").click()
    assert event.value.suggested_filename=="wizarcon-historial-de-copas.png"
    page.evaluate("window.shareMode='cancel'")
    downloaded=[]
    page.on("download", lambda dl: downloaded.append(dl))
    page.get_by_role("button",name="Compartir historial completo").click()
    page.wait_for_timeout(500)
    assert not downloaded, "Canceling share should not download a file"
    assert page.evaluate("window.cardWrites")==0, "Card actions must not write to Firebase"
    # Browser download is local even without a network connection.
    ctx.set_offline(True)
    page.evaluate("window.shareMode='unsupported'")
    capture('button[onclick="compartirTarjetaHistorial()"]',"wizarcon-historial-de-copas")
    assert page.evaluate("window.cardWrites")==0
    browser.close()
finally:
    SERVER.shutdown()
print("OK: tarjetas parciales, individuales e historial completo (PNG, compartir, cancelación, sin conexión y sin escrituras).")
