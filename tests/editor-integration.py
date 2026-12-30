"""Test the actual browser SDK against the same demo emulators as the rules tests."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from runpy import run_path
from threading import Thread
from playwright.sync_api import sync_playwright, expect
import re
import secrets

ROOT = Path(__file__).resolve().parents[1]
api = run_path(str(ROOT / "tests/database-rules.py"))
db = api["db"]
config = """const firebaseConfig = {
    apiKey: "demo", appId: "1:123:web:demo", projectId: "demo-wizarcon",
    authDomain: "demo-wizarcon.firebaseapp.com",
    databaseURL: "https://demo-wizarcon-default-rtdb.firebaseio.com"
};"""
app = re.sub(r'const firebaseConfig = \{.*?\};', config, (ROOT/"script.js").read_text(), flags=re.S)
app = app.replace("const cloud = getDatabase(app);",
    'const cloud = getDatabase(app); database.connectDatabaseEmulator(cloud, "127.0.0.1", 9000);')
access = (ROOT/"editor-access.js").read_text().replace("auth = sdk.getAuth(app);",
    'auth = sdk.getAuth(app); sdk.connectAuthEmulator(auth, "http://127.0.0.1:9099");')
assert "connectDatabaseEmulator" in app and "connectAuthEmulator" in access
assert "copa-wizarcon" not in app and "demo-wizarcon-default-rtdb" in app
server = ThreadingHTTPServer(("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory=str(ROOT)))
base = f"http://127.0.0.1:{server.server_port}/"

def route(r):
    url = r.request.url
    if url.startswith(base+"script.js?"):
        r.fulfill(content_type="text/javascript",body=app)
    elif url.startswith(base+"editor-access.js?"):
        r.fulfill(content_type="text/javascript",body=access)
    elif url.startswith(("http://127.0.0.1:", "https://www.gstatic.com/firebasejs/10.7.1/", "data:")):
        r.continue_()
    else:
        r.abort()

def test(browser):
    email = secrets.token_hex(5) + "@example.test"
    password = secrets.token_urlsafe(20)
    uid = api["call"](api["AUTH"], "POST", {
        "email": email, "password": password, "returnSecureToken": True
    })["localId"]
    role = "wizarcon_editores/" + uid
    db(role, "PUT", True, admin=True)
    db("wizarcon_copa", "PUT", {"puntosEvento":{"Ravenclaw": 23}}, admin=True)
    ctx = browser.new_context(service_workers="block",viewport={"width":375,"height":810})
    ctx.route("**/*",route)
    page = ctx.new_page()
    page.on("pageerror",lambda error:print("Browser error:",str(error)[:160]))
    page.set_default_timeout(12000)
    page.goto(base)
    label = page.locator("#access-label")
    points = page.locator("#tabla-posiciones tr").filter(has_text="Ravenclaw").locator(".total-pts")
    expect(points).to_have_text("23",timeout=12000)
    expect(label).to_have_text("Solo lectura")
    page.click("#open-editor")
    page.fill("#editor-email", email)
    page.fill("#editor-password",password)
    page.check("#remember-editor")
    page.click("#editor-submit")
    try:
        expect(label).to_have_text("Modo edición",timeout=12000)
    except AssertionError:
        print(page.locator("#editor-feedback").text_content())
        raise
    page.click(".btn-rav")
    expect(points).to_have_text("33")
    page.wait_for_function("!Object.keys(localStorage).some(k => k.startsWith('wizarcon_copa_pending_state:'))")
    assert db("wizarcon_copa/puntosEvento/Ravenclaw")==33
    page.reload()
    try:
        expect(label).to_have_text("Modo edición", timeout=12000)
    except AssertionError:
        print("Status:", page.locator("#status-banner").text_content(), page.locator("#editor-feedback").text_content())
        print("Login form available:", page.locator("#open-editor").is_visible())
        raise
    expect(points).to_have_text("33")
    db(role, "DELETE", admin=True)
    expect(label).to_have_text("Solo lectura")
    expect(page.locator("#open-editor")).to_be_visible()
    expect(page.locator(".btn-rav")).to_be_hidden()
    page.evaluate("registrarPuntos('Ravenclaw')")
    assert db("wizarcon_copa/puntosEvento/Ravenclaw")==33
    ctx.close()

Thread(target=server.serve_forever,daemon=True).start()
try:
    with sync_playwright() as p:
        browser = p.chromium.launch(args=["--no-sandbox"])
        test(browser)
        browser.close()
finally:
    server.shutdown()
print("OK: sesión real en emuladores, persistencia, escritura confirmada y revocación en vivo.")
