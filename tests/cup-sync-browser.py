"""Exercise the real UI with a fake Firebase server, never production."""
from pathlib import Path
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from functools import partial
from threading import Thread
from playwright.sync_api import sync_playwright,expect
import json,os
root=Path(__file__).resolve().parents[1]
server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(root)))
Thread(target=server.serve_forever,daemon=True).start()
base=f'http://127.0.0.1:{server.server_port}/'
houses=['Gryffindor','Hufflepuff','Ravenclaw','Slytherin']
state={"bases":dict.fromkeys(houses,0),"puntosEvento":dict.fromkeys(houses,0),"actividades":["General"],"copas":[{"copa":1,"anio":"2025","ganador":"Ravenclaw","nota":"archivo intacto"}],"metadata":{"legacy":True}}
sdk="""
const copy=x=>JSON.parse(JSON.stringify(x));
const snapshot=x=>({val:()=>copy(x)});
const server=window.fakeServer;
export const getDatabase=()=>({});
export const ref=(_,path)=>({path});
export const get=async(r)=>{if(r.path!=="wizarcon_copa")throw Error("wrong path");server.reads++;return snapshot(server.remote)};
export const onValue=(r,cb)=>{server.callbacks[r.path]=cb;queueMicrotask(()=>cb(snapshot(r.path==='.info/connected'?server.connected:server.remote)));return ()=>{}};
export const runTransaction=async(r,update,options)=>{
 if(r.path!=="wizarcon_copa"||options.applyLocally!==false)throw Error("invalid path or local apply");
 server.attempts++;
 if(server.delay)await new Promise(resolve=>server.resume=resolve);
 if(server.denied)throw Error("PERMISSION_DENIED");
 const next=update(copy(server.remote));
 if(next===undefined)return {committed:false,snapshot:snapshot(server.remote)};
 server.remote=copy(next);server.writes++;
 if(server.loseAck){server.loseAck=false;throw Error("ack lost")}
 server.callbacks.wizarcon_copa?.(snapshot(server.remote));
 return {committed:true,snapshot:snapshot(server.remote)};
};
"""
try:
 with sync_playwright() as p:
  browser=p.chromium.launch(args=['--no-sandbox'],executable_path=os.environ.get('PLAYWRIGHT_CHROMIUM_EXECUTABLE'))
  ctx=browser.new_context(viewport={'width':390,'height':844},service_workers='block',accept_downloads=True)
  ctx.add_init_script(f"""
    window.fakeServer={{remote:{json.dumps(state)},reads:0,attempts:0,writes:0,connected:true,delay:false,callbacks:{{}}}};
    if(!localStorage.getItem("legacy-seeded")){{
      localStorage.setItem("legacy-seeded","1");
      localStorage.setItem("wizarcon_copa_pending_state",JSON.stringify({{state:{{...fakeServer.remote,puntosEvento:{{...fakeServer.remote.puntosEvento,Ravenclaw:999}}}}}}));
    }}
  """)
  def route(r):
   url=r.request.url
   if url.endswith('/firebase-app.js'):r.fulfill(content_type='text/javascript',body='export const initializeApp=()=>({});')
   elif url.endswith('/firebase-database.js'):r.fulfill(content_type='text/javascript',body=sdk)
   elif url.startswith(base) or url.startswith('data:'):r.continue_()
   else:r.abort()
  ctx.route('**/*',route)
  page=ctx.new_page();page.goto(base)
  expect(page.locator('#loading-overlay')).not_to_be_visible(timeout=15000)
  page.wait_for_function('fakeServer.reads>0')
  assert page.evaluate('fakeServer.writes')==0
  assert page.evaluate('JSON.parse(localStorage.getItem("wizarcon_copa_pending_state")).state.puntosEvento.Ravenclaw')==999
  assert '999' not in page.locator('#tabla-posiciones').inner_text()
  # Two edits while first transaction is waiting: each confirmed exactly once.
  page.evaluate('fakeServer.delay=true')
  page.locator('button[onclick="registrarPuntos(\'Ravenclaw\')"]').click()
  page.wait_for_function('!!fakeServer.resume')
  page.locator('button[onclick="registrarPuntos(\'Gryffindor\')"]').click()
  page.evaluate('fakeServer.delay=false;fakeServer.resume()')
  page.wait_for_function('fakeServer.writes===2')
  page.wait_for_function('!localStorage.getItem("wizarcon_copa_draft_v2:"+sessionStorage.getItem("wizarcon_copa_draft_session_v2"))')
  assert page.evaluate('fakeServer.remote.puntosEvento.Ravenclaw')==10
  assert page.evaluate('fakeServer.remote.puntosEvento.Gryffindor')==10
  assert page.evaluate('fakeServer.remote.copas[0].nota')=='archivo intacto'
  assert page.evaluate('fakeServer.remote.metadata.legacy')
  # Server commits but response is lost; explicit retry must not add again.
  page.evaluate('fakeServer.loseAck=true')
  page.locator('button[onclick="registrarPuntos(\'Hufflepuff\')"]').click()
  page.wait_for_function('fakeServer.writes===3')
  page.locator('details').first.locator('summary').click()
  retry=page.get_by_role('button',name='Reintentar sincronización')
  expect(retry).to_be_enabled()
  retry.click()
  page.wait_for_function('!localStorage.getItem("wizarcon_copa_draft_v2:"+sessionStorage.getItem("wizarcon_copa_draft_session_v2"))')
  assert page.evaluate('fakeServer.writes')==3
  assert page.evaluate('fakeServer.remote.puntosEvento.Hufflepuff')==10
  # A simultaneous remote edit must not be overwritten.
  page.evaluate('fakeServer.remote.puntosEvento.Slytherin=47')
  page.locator('button[onclick="registrarPuntos(\'Ravenclaw\')"]').click()
  expect(page.locator('#status-banner')).to_contain_text('Conflicto')
  assert page.evaluate('fakeServer.remote.puntosEvento.Slytherin')==47
  assert page.evaluate('fakeServer.remote.puntosEvento.Ravenclaw')==10
  with page.expect_download() as event:
   page.get_by_role('button',name='Exportar borrador de esta sesión').click()
  assert event.value.suggested_filename.startswith('WizarCon-copa-pending')
  # Reopening a DIFFERENT browser tab does not auto-send a session's pending state.
  other=ctx.new_page();other.goto(base)
  expect(other.locator('#loading-overlay')).not_to_be_visible(timeout=15000)
  assert other.evaluate('fakeServer.writes')==0
  assert other.evaluate('sessionStorage.getItem("wizarcon_copa_draft_session_v2")')!=page.evaluate('sessionStorage.getItem("wizarcon_copa_draft_session_v2")')
  other.locator('details').first.locator('summary').click()
  expect(other.get_by_text('Borrador de otra sesión local',exact=False)).to_be_visible()
  # Model tighter future rules: a denied write remains a local pending draft.
  other.evaluate('fakeServer.denied=true')
  other.locator('button[onclick="registrarPuntos(\'Gryffindor\')"]').click()
  other.wait_for_function('fakeServer.attempts===1')
  expect(other.get_by_role('button',name='Reintentar sincronización')).to_be_enabled()
  assert other.evaluate('fakeServer.writes')==0
  expect(other.locator('#status-banner')).to_contain_text('Firebase rechazó')
  assert other.evaluate('JSON.parse(localStorage.getItem("wizarcon_copa_draft_v2:"+sessionStorage.getItem("wizarcon_copa_draft_session_v2"))).state.puntosEvento.Gryffindor')==10
  # A remote empty snapshot after confirmed data must not initialize over it.
  third=ctx.new_page();third.goto(base)
  expect(third.locator('#loading-overlay')).not_to_be_visible(timeout=15000)
  third.evaluate('fakeServer.remote=null;fakeServer.callbacks.wizarcon_copa({val:()=>null})')
  expect(third.locator('#status-banner')).to_contain_text('No se confirmó una Copa válida')
  expect(third.locator('.btn-rav')).to_be_disabled()
  assert third.evaluate('fakeServer.writes')==0
  browser.close()
finally:
 server.shutdown()
print('OK: sesión local, pendientes, reintentos, edición simultánea, confirmación perdida, conflicto, recuperación y rechazo sin escritura.')
