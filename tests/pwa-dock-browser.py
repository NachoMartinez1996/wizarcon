from pathlib import Path
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from functools import partial
from threading import Thread
from playwright.sync_api import sync_playwright,expect
root=Path(__file__).resolve().parents[1]
server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(root)))
Thread(target=server.serve_forever,daemon=True).start()
base=f'http://127.0.0.1:{server.server_port}/'
try:
 with sync_playwright() as p:
  browser=p.chromium.launch(args=['--no-sandbox'])
  ctx=browser.new_context(viewport={'width':390,'height':844},service_workers='block')
  # SDK aislado: el ensayo de interfaz nunca toca la base de datos compartida.
  def route(r):
   url=r.request.url
   if url.endswith('/firebase-app.js'):
    r.fulfill(content_type='text/javascript',body='export const initializeApp=()=>({});')
   elif url.endswith('/firebase-database.js'):
    r.fulfill(content_type='text/javascript',body="export const getDatabase=()=>({});export const ref=(_,path)=>({path});export const onValue=(r,cb)=>{queueMicrotask(()=>cb({exists:()=>false,val:()=>r.path==='.info/connected'?true:null}));return ()=>{}};export const get=async()=>({val:()=>null});export const runTransaction=async()=>{throw Error('unexpected write')};")
   elif url.startswith(base) or url.startswith('data:'):r.continue_()
   else:r.abort()
  ctx.route('**/*',route)
  page=ctx.new_page()
  page.goto(base)
  expect(page.locator('#loading-overlay')).not_to_be_visible(timeout=15000)
  # Controles PWA comunes: pie fijo, menú independiente, foco y ajuste móvil/escritorio.
  for width in (390, 1000):
   page.set_viewport_size({'width':width,'height':844})
   dock=page.locator('#pwa-dock')
   expect(dock).to_be_visible()
   assert dock.evaluate('(e)=>getComputedStyle(e).position') == 'fixed'
   assert dock.evaluate('(e)=>Math.abs(e.getBoundingClientRect().bottom-innerHeight)<2')
   assert dock.evaluate('(e)=>e.scrollWidth<=e.clientWidth+1')
   assert dock.evaluate("(e)=>parseFloat(getComputedStyle(document.body).paddingBottom)>=e.getBoundingClientRect().height")
   expect(dock.locator('#pwa-share-open')).to_be_visible()
   expect(dock.locator('#pwa-update-check')).to_be_visible()
   expect(page.locator('#pwa-settings-menu')).not_to_be_visible()
   page.click('#pwa-settings-open')
   expect(page.locator('#pwa-settings-menu')).to_be_visible()
   expect(page.locator('#pwa-settings-menu [data-pwa-appearance-choice=light]')).to_be_visible()
   expect(page.locator('#pwa-settings-menu #pwa-offline-readiness')).to_be_visible()
   page.click('#pwa-settings-close')
   expect(page.locator('#pwa-settings-open')).to_be_focused()
   page.click('#pwa-share-open')
   expect(page.locator('#pwa-share-dialog')).to_be_visible()
   page.click('#pwa-share-close')
   expect(page.locator('#pwa-share-dialog')).not_to_be_visible()
  page.set_viewport_size({'width':390,'height':844})
  browser.close()
finally:
 server.shutdown()
print('OK: controles PWA de WizarCon.')
