"""Exercise the reader and editor flows using isolated Firebase modules and no external requests."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright, expect
import json
import os
import secrets

ROOT = Path(__file__).resolve().parents[1]
SERVER = ThreadingHTTPServer(("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory=str(ROOT)))
Thread(target=SERVER.serve_forever, daemon=True).start()
BASE = f"http://127.0.0.1:{SERVER.server_port}/"
PENDING = "wizarcon_copa_pending_state"
HOUSES = ("Gryffindor", "Hufflepuff", "Ravenclaw", "Slytherin")
STATE = {
    "actividades": ["General", "Trivia"], "bases": dict.fromkeys(HOUSES, 0),
    "puntosEvento": dict(zip(HOUSES, [0, 0, 12, 0])),
    "historial": [{"casa":"Ravenclaw", "puntos":12, "actividad":"Trivia"}],
}
SECRET = secrets.token_urlsafe(16)
AUTH = """
const auth = {currentUser:null, authStateReady:async()=>{}};
export const getAuth = () => auth;
export const browserSessionPersistence = "session", browserLocalPersistence = "local";
export const setPersistence = async (_,p) => window.persistence = p;
export function onAuthStateChanged(_, notify) {
    window.account = uid => {
        auth.currentUser = uid ? {uid} : null;
        notify(auth.currentUser);
    };
    window.account(null);
}
export async function signInWithEmailAndPassword(_, email, secret) {
    if (secret !== window.fakePassword) throw {code:'auth/invalid-credential'};
    window.account(email.split('@')[0]);
}
export async function signOut() { window.account(null); }
"""
DB = """
const listeners = new Map();
window.writes = [];
window.emit = (path, value) => listeners.get(path)?.({val:()=>structuredClone(value)});
window.remote = state => { window.cup=state; window.emit("wizarcon_copa",state); };
window.connection = value => window.emit(".info/connected",value);
export const getDatabase = () => ({});
export const get=async()=>({val:()=>structuredClone(window.cup)});
export const ref = (_,path)=>({path});
export const onValue = ({path},cb) => {
    listeners.set(path,cb);
    const value = path === "wizarcon_copa" ? window.cup :
        path === ".info/connected" || path === "wizarcon_editores/keeper";
    queueMicrotask(()=>window.emit(path,value));
    return ()=>listeners.delete(path);
};
export const set = () => {throw new Error("Unexpected unconditional write");};
export const runTransaction = async ({path},fn,opts) => {
    if(path !== "wizarcon_copa" || opts.applyLocally !== false) throw Error("Wrong transaction");
    if(window.deny) throw {code:"PERMISSION_DENIED"};
    const next = fn(structuredClone(window.cup));
    if(next !== undefined) {
        window.writes.push(next);
        if (window.pause) await new Promise(resolve=>window.ack=resolve);
        window.remote(structuredClone(next));
    }
    return {committed: next !== undefined, snapshot:{val:()=>structuredClone(window.cup)}};
};
"""

def route(req):
    url = req.request.url
    modules = {
        "firebase-auth.js": AUTH, "firebase-app.js": "export const initializeApp=()=>({});",
        "firebase-database.js": DB,
    }
    name = url.split("/")[-1]
    if name in modules:
        req.fulfill(content_type="text/javascript", body=modules[name])
    elif url.startswith(BASE) or url.startswith("data:"):
        req.continue_()
    else:
        req.abort()

def attempt(page, name="keeper", secret=SECRET, remember=False):
    if not page.locator("#editor-dialog").is_visible():
        page.click("#open-editor")
    page.fill("#editor-email", name+"@example.test")
    page.fill("#editor-password", secret)
    page.locator("#remember-editor").set_checked(remember)
    page.click("#editor-submit")

def reader(page):
    expect(page.locator("#access-label")).to_have_text("Solo lectura")
    expect(page.locator("[data-editor-only]:visible, .btn-undo, .btn-del")).to_have_count(0)
    expect(page.locator("#open-editor")).to_be_visible()
    expect(page.locator("#filtro-historial")).to_be_visible()

def score(page, expected):
    expect(page.locator("#tabla-posiciones tr").filter(has_text="Ravenclaw").locator(".total-pts")).to_have_text(str(expected))

def test(browser):
    ctx = browser.new_context(viewport={"width":360,"height":800}, service_workers="block")
    old = dict(STATE, puntosEvento=dict.fromkeys(HOUSES, 999))
    ctx.add_init_script(f"""
        window.cup={json.dumps(STATE)};
        window.fakePassword={json.dumps(SECRET)};
        localStorage.setItem("wizarcon_copa_draft_v2:test-session",JSON.stringify({{format:2,base:{json.dumps(STATE)},state:{json.dumps(old)}}}));
        localStorage.setItem("{PENDING}",JSON.stringify({{state:{json.dumps(old)}}}));
    """)
    ctx.route("**/*", route)
    page = ctx.new_page()
    errors = []
    page.on("pageerror",lambda error:errors.append(str(error)))
    page.set_default_timeout(6000)
    page.goto(BASE)
    page.wait_for_function("typeof window.account === 'function'")
    reader(page)
    score(page,12)
    page.select_option("#filtro-historial", "General")
    expect(page.locator("#lista-historial")).to_contain_text("No hay movimientos para esta actividad")
    page.select_option("#filtro-historial","Trivia")
    page.evaluate("""async () => {
        document.getElementById('nueva-act-nombre').value='Otra';
        document.getElementById('base-Ravenclaw').value=100;
        await registrarPuntos("Ravenclaw"); await deshacerMovimiento(0);
        await actualizarBases(); await crearActividad(); await borrarActividad(0);
        await finalizarCopa(); await resetearTodo(); connection(false); connection(true);
    }""")
    score(page,12)
    assert page.evaluate("writes.length") == 0
    attempt(page,secret="x")
    expect(page.locator("#editor-feedback")).to_contain_text("contraseña")
    attempt(page,"visitor")
    expect(page.locator("#editor-feedback")).to_contain_text("no tiene permiso")
    page.click("#editor-cancel")
    reader(page)
    attempt(page,remember=True)
    expect(page.locator("#access-label")).to_have_text("Modo edición")
    assert page.evaluate("window.persistence")=="local"
    assert page.evaluate("writes.length")==0
    score(page,12)
    page.locator(".cup-backup summary").click()
    expect(page.locator("#export-legacy")).to_be_visible()
    with page.expect_download() as download:
        page.click("#export-legacy")
    assert json.loads(download.value.path().read_text())["state"]["puntosEvento"]["Ravenclaw"]==999
    with page.expect_download() as download:
        page.get_by_role("button",name="Descargar borrador conservado").click()
    assert json.loads(download.value.path().read_text())["state"]["puntosEvento"]["Ravenclaw"]==999
    page.click(".btn-rav")
    score(page,22)
    assert page.evaluate("writes.at(-1).puntosEvento.Ravenclaw")==22
    # A delayed acknowledgement must not erase a more recent score.
    page.evaluate("window.pause=true")
    page.click(".btn-rav")
    page.click(".btn-rav")
    page.evaluate("window.pause=false; window.ack()")
    page.wait_for_function("writes.at(-1).puntosEvento.Ravenclaw===42")
    score(page,42)
    page.evaluate("connection(false)")
    page.click(".btn-rav")
    score(page,52)
    page.click("#editor-signout")
    reader(page)
    score(page,42)
    page.evaluate("connection(true)")
    assert page.evaluate("writes.length")==3
    assert page.evaluate("!JSON.stringify(localStorage).includes(window.fakePassword)")
    attempt(page)
    page.wait_for_function("writes.length===4")
    score(page,52)
    assert page.evaluate("window.persistence")=="session"
    # Revoking access while a confirmation is open must cancel the mutation.
    page.click(".btn-undo")
    page.evaluate("emit('wizarcon_editores/keeper',false)")
    page.click("#pwa-dialog-accept")
    reader(page)
    score(page,52)
    assert page.evaluate("writes.length")==4
    attempt(page)
    page.evaluate("connection(false)")
    page.click(".btn-rav")
    page.evaluate("remote({...cup,puntosEvento:{...cup.puntosEvento,Ravenclaw:72}}); connection(true)")
    expect(page.locator("#draft-warning")).to_be_visible()
    score(page,72)
    assert page.evaluate("writes.length")==4
    page.click("#discard-draft")
    page.click("#pwa-dialog-accept")
    expect(page.locator("#draft-warning")).to_be_hidden()
    page.evaluate("window.deny=true")
    page.click(".btn-rav")
    reader(page)
    score(page,72)
    assert page.evaluate("writes.length")==4
    page.evaluate("window.confirmed = window.cup; remote(null)")
    assert page.evaluate("writes.length")==4
    page.evaluate("remote(window.confirmed)")
    # No login is needed when reopening the previously confirmed copy offline.
    page.route("**/firebase-*.js", lambda r: r.abort())
    page.reload()
    expect(page.locator("#loading-overlay")).to_be_hidden()
    reader(page)
    score(page,72)
    assert page.evaluate("typeof window.account === 'undefined'")
    # With no local or remote results, don't offer a fabricated zero-score card.
    page.evaluate("localStorage.removeItem('wizarcon_copa_last_synced_state')")
    page.reload()
    expect(page.locator("#loading-overlay")).to_be_hidden()
    expect(page.locator("#vista-copa")).to_be_hidden()
    expect(page.locator("#status-banner")).to_contain_text("Firebase")
    assert not errors,errors
    ctx.close()

try:
    with sync_playwright() as p:
        browser = p.chromium.launch(args=["--no-sandbox"], executable_path=os.environ.get("PLAYWRIGHT_CHROMIUM_EXECUTABLE"))
        test(browser)
        browser.close()
finally:
    SERVER.shutdown()
print("OK: lector, cuenta sin permiso, edición, cierre, pendientes, conflictos y revocación.")
