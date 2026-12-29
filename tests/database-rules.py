"""Run only against the two local Firebase emulators, using a disposable demo project."""
import json
import secrets
from urllib.request import Request, urlopen
from urllib.error import HTTPError

AUTH = "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo"
DB = "http://127.0.0.1:9000"
CUP = "wizarcon_copa"
ACL = "wizarcon_editores"

def call(url, method, body=None, *, admin=False, denied=False):
    headers = {"Content-Type": "application/json"}
    if admin:
        headers["Authorization"] = "Bearer owner"  # Firebase emulator only
    data = None if method == "GET" else json.dumps(body).encode()
    try:
        with urlopen(Request(url, data=data, method=method, headers=headers), timeout=10) as res:
            assert not denied, f"unexpected permission: {method} {url.split('?')[0]}"
            return json.loads(res.read())
    except HTTPError as error:
        assert denied and error.code in (401, 403), (error.code, error.read())
        assert "permission denied" in error.read().decode().lower()

def user():
    return call(AUTH, "POST", {
        "email": secrets.token_hex(6) + "@example.test",
        "password": secrets.token_urlsafe(24), "returnSecureToken": True
    })

def db(path, method="GET", body=None, account=None, **kwargs):
    url = f"{DB}/{path}.json?ns=demo-wizarcon-default-rtdb"
    if account:
        url += "&auth=" + account["idToken"]
    return call(url, method, body, **kwargs)

def test_rules():
    editor, other = user(), user()
    role = ACL + "/" + editor["localId"]
    other_role = ACL + "/" + other["localId"]
    state = {"bases":{"Ravenclaw":1}, "puntosEvento":{"Ravenclaw":10},
             "actividades":["General"], "copas":[{"copa":1,"anio":"2025","ganador":"Ravenclaw"}]}
    db("", "PUT", {CUP: state, ACL: {editor["localId"]: True}}, admin=True)
    assert db(CUP) == state
    assert db(role, account=editor) is True
    assert db(other_role, account=other) is None
    for visitor in (None, other):
        assert db(CUP, account=visitor) == state
        db(CUP, "PUT", state, visitor, denied=True)
        db(CUP + "/puntosEvento/Ravenclaw", "PUT", 15, visitor, denied=True)
        db(CUP, "DELETE", account=visitor, denied=True)
        db(role, account=visitor, denied=True)
        db("", "PATCH", {other_role: True, CUP: state}, visitor, denied=True)
    for visitor in (None, other, editor):
        db("", account=visitor, denied=True)
        db(ACL, account=visitor, denied=True)
        db(other_role, "PUT", True, visitor, denied=True)
        db(role, "PUT", False, visitor, denied=True)
    db(CUP, "DELETE", account=editor, denied=True)
    db(CUP, "PUT", {"bases": {"Ravenclaw":0}}, editor, denied=True)
    state["puntosEvento"]["Ravenclaw"] = 20
    db(CUP, "PUT", state, editor)
    assert db(CUP) == state
    db(role, "DELETE", admin=True)
    db(CUP, "PUT", state, editor, denied=True)
    assert db(CUP) == state
    print("OK: lectura pública, escritura por UID, revocación, roles privados y bloqueo de autoasignación.")

if __name__ == "__main__":
    test_rules()
