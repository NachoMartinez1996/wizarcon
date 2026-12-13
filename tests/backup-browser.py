"""Prueba de recuperación y concurrencia. Firebase simulado, sin conexiones externas."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial
from pathlib import Path
from threading import Thread
import json
from playwright.sync_api import sync_playwright, expect

sdk = """
export const getDatabase=()=>({});
export const ref=(_,path)=>path;
export function onValue(path,callback){
    if(path==='.info/connected')window.connection=callback;
    else window.remote=callback;
}
export async function runTransaction(ref,update){
    const next=update(window.server);
    if(next===undefined)return {committed:false};
    window.writes++;
    if(window.delay)await new Promise(resolve=>window.release=resolve);
    window.server=JSON.parse(JSON.stringify(next));
    return {committed:true};
}
"""
root = Path(__file__).resolve().parents[1]
server = ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(root)))
Thread(target=server.serve_forever,daemon=True).start()
base = f'http://127.0.0.1:{server.server_port}/'
calls = []
def route(r):
    url = r.request.url
    if url.startswith(base):
        return r.continue_()
    if url.startswith('https://www.gstatic.com/firebasejs/'):
        calls.append(url)
        code = sdk if url.endswith('firebase-database.js') else 'export const initializeApp=()=>({});'
        return r.fulfill(body=code,content_type='application/javascript',headers={'Access-Control-Allow-Origin':'*'})
    return r.abort()

try:
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        context = browser.new_context(service_workers='block', accept_downloads=True)
        context.route('**/*',route)
        page = context.new_page()
        page.set_default_timeout(7000)
        page.goto(base)
        page.wait_for_function('!!window.remote')
        page.evaluate("""() => {
            window.server={actividades:['General']}; window.writes=0;
            window.remote({val:()=>window.server}); window.connection({val:()=>true});
            window.delay=true;
        }""")
        page.evaluate("void window.registrarPuntos('Gryffindor')")
        page.wait_for_function('!!window.release')
        page.evaluate("window.registrarPuntos('Ravenclaw')")
        page.evaluate("window.delay=false;window.release()")
        page.wait_for_function("window.writes===2 && !localStorage.getItem('wizarcon_copa_pending_state')")
        assert page.evaluate("window.server.historial.length")==2
        page.evaluate("window.connection({val:()=>false})")
        page.evaluate("window.registrarPuntos('Hufflepuff')")
        page.evaluate("""() => {
            window.server.bases.Slytherin=777;
            window.remote({val:()=>window.server}); window.connection({val:()=>true});
        }""")
        expect(page.locator('#status-banner')).to_contain_text('cambió')
        assert page.evaluate('window.writes===2 && window.server.bases.Slytherin===777')
        pending = page.evaluate("localStorage.getItem('wizarcon_copa_pending_state')")
        assert len(json.loads(pending)['state']['historial'])==3
        page.locator('details').filter(has=page.locator('#import-cup')).locator('summary').click()
        with page.expect_download() as info:
            page.locator('#export-cup-backup').click()
        backup = json.loads(info.value.path().read_text())
        assert backup['syncStatus']=='pending' and len(backup['state']['historial'])==3
        def upload(data):
            page.locator('#import-cup').set_input_files({
                'name':'demo.json','mimeType':'application/json','buffer':json.dumps(data).encode()})
        upload({**backup,'state':{**backup['state'],'historial':[None]}})
        expect(page.locator('#cup-backup-feedback')).to_contain_text('inválida')
        upload(backup)
        page.locator('#pwa-dialog-cancel').click()
        assert not page.evaluate("localStorage.getItem('wizarcon_local_copy_v1')")
        count = len(calls)
        upload(backup)
        page.locator('#pwa-dialog-accept').click()
        expect(page.locator('#local-mode')).to_be_visible()
        page.evaluate("window.registrarPuntos('Ravenclaw')")
        page.locator('#nueva-act-nombre').fill('Actividad ficticia')
        page.reload()
        expect(page.locator('#nueva-act-nombre')).to_have_value('Actividad ficticia')
        assert len(calls)==count
        assert page.evaluate("JSON.parse(localStorage.getItem('wizarcon_local_copy_v1')).state.historial.length")==4
        assert pending==page.evaluate("localStorage.getItem('wizarcon_copa_pending_state')")
        browser.close()
finally:
    server.shutdown()
print('OK Copa, descarga, conflicto, dos envíos, copia local aislada y recarga')
