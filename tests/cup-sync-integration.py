"""Run actual Firebase client against local demo emulator, modeled rules ONLY."""
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.request import Request,urlopen
from playwright.sync_api import sync_playwright,expect
import sys,re,json
MODE=sys.argv[1]; assert MODE in ('legacy','future')
ROOT=Path(__file__).resolve().parents[1]
CONFIG="""const firebaseConfig = {
    apiKey:"demo",appId:"1:123:web:demo",projectId:"demo-wizarcon",
    authDomain:"demo-wizarcon.firebaseapp.com",
    databaseURL:"https://demo-wizarcon-default-rtdb.firebaseio.com"
};"""
app=re.sub(r'const firebaseConfig = \{.*?\};',CONFIG,(ROOT/'script.js').read_text(),flags=re.S)
app=app.replace('runTransaction, get }','runTransaction, get, connectDatabaseEmulator }')
app=app.replace('const cloud=getDatabase(app);','const cloud=getDatabase(app);connectDatabaseEmulator(cloud,"127.0.0.1",9000);')
assert 'connectDatabaseEmulator(cloud' in app and 'copa-wizarcon' not in app
DB='http://127.0.0.1:9000/wizarcon_copa.json?ns=demo-wizarcon-default-rtdb'
def db(method='GET',data=None):
 req=Request(DB,method=method,data=None if data is None else json.dumps(data).encode(),headers={'Authorization':'Bearer owner','Content-Type':'application/json'})
 with urlopen(req,timeout=10) as resp:return json.load(resp)
houses=['Ravenclaw','Gryffindor','Hufflepuff','Slytherin']
initial={'bases':dict.fromkeys(houses,0),'puntosEvento':dict.fromkeys(houses,0),'actividades':['General'],'copas':[{'copa':1,'anio':'2025','ganador':'Ravenclaw'}]}
db('PUT',initial)
server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(ROOT)))
base=f'http://127.0.0.1:{server.server_port}/'
Thread(target=server.serve_forever,daemon=True).start()
try:
 with sync_playwright() as p:
  browser=p.chromium.launch(args=['--no-sandbox'])
  ctx=browser.new_context(service_workers='block',viewport={'width':390,'height':844})
  def route(r):
   url=r.request.url
   if url.startswith(base+'script.js?'):r.fulfill(content_type='text/javascript',body=app)
   elif url.startswith(('http://127.0.0.1:','https://www.gstatic.com/firebasejs/10.7.1/','data:')):r.continue_()
   else:r.abort()
  ctx.route('**/*',route)
  page=ctx.new_page();page.goto(base)
  expect(page.locator('#loading-overlay')).not_to_be_visible(timeout=20000)
  button=page.locator('.btn-rav')
  expect(button).to_be_enabled(timeout=20000)
  assert db()==initial
  button.click()
  if MODE=='legacy':
   page.wait_for_function('!Object.keys(localStorage).some(k=>k.startsWith("wizarcon_copa_draft_v2:"))',timeout=20000)
   assert db()['puntosEvento']['Ravenclaw']==10
  else:
   page.locator('details').first.locator('summary').click()
   expect(page.get_by_role('button',name='Reintentar sincronización')).to_be_enabled(timeout=20000)
   assert db()==initial
   assert page.evaluate('Object.keys(localStorage).some(k=>k.startsWith("wizarcon_copa_draft_v2:"))')
  browser.close()
finally:
 server.shutdown()
print('OK actual SDK, local emulator model:',MODE)
