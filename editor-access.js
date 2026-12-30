// La identidad proviene de Authentication. El permiso se consulta por separado
// y Realtime Database vuelve a comprobarlo en cada escritura.
const dialog = document.getElementById("editor-dialog");
const form = document.getElementById("editor-form");
const email = document.getElementById("editor-email");
const password = document.getElementById("editor-password");
const remember = document.getElementById("remember-editor");
const feedback = document.getElementById("editor-feedback");
const enter = document.getElementById("open-editor");
const leave = document.getElementById("editor-signout");
const submit = document.getElementById("editor-submit");
const cancel = document.getElementById("editor-cancel");

function explainError(code) {
    switch (code) {
        case "auth/too-many-requests":
            return "Hubo varios intentos. Esperá unos minutos antes de volver a entrar.";
        case "auth/network-request-failed":
            return "Revisá tu conexión e intentá de nuevo.";
        case "auth/operation-not-allowed":
        case "auth/configuration-not-found":
            return "Todavía falta habilitar el acceso de edición en Firebase.";
        default:
            return "No pudimos iniciar sesión. Verificá el correo y la contraseña.";
    }
}

function setBusy(busy, message) {
    submit.disabled = busy;
    email.disabled = busy;
    password.disabled = busy;
    remember.disabled = busy;
    feedback.textContent = message;
}

enter.addEventListener("click", () => {
    dialog.showModal();
});
dialog.addEventListener("close", () => {
    form.reset();
    if (!submit.disabled) feedback.textContent = "";
});

cancel.addEventListener("click", () => {
    dialog.dispatchEvent(new Event("cancel"));
    dialog.close();
});

// El cliente de la base debe recibir la identidad restaurada desde su
// primera conexión. Si falla el módulo, los resultados siguen siendo públicos.
export async function initializeEditor(app) {
    try {
        const sdk = await import("https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js");
        const auth = sdk.getAuth(app);
        await auth.authStateReady();
        return { sdk, auth };
    } catch {
        setBusy(true, "No se pudo cargar el acceso de edición. Volvé a abrir la aplicación con internet.");
        return null;
    }
}

export function setupEditor({ sdk, auth }, watchPermission, onChange, notify) {
    let stopWatching;
    let generation = 0;
    let signingIn = false;
    let cancelled = false;

    function lock() {
        generation++;
        stopWatching?.();
        stopWatching = null;
        onChange(null);
    }

    async function signOut(message = "") {
        lock();
        leave.disabled = true;
        try {
            await sdk.signOut(auth);
            enter.hidden = false;
            leave.hidden = true;
            if (message) {
                if (dialog.open) setBusy(false, message);
                else notify(message, "warning");
            }
        } catch {
            leave.hidden = false;
            enter.hidden = true;
            const error = "No se pudo cerrar la sesión. Volvé a intentarlo en este dispositivo.";
            if (dialog.open) setBusy(false, error);
            else notify(error, "error");
        } finally {
            leave.disabled = false;
        }
    }

    function observeUser(user) {
        lock();
        enter.hidden = Boolean(user);
        leave.hidden = !user;
        if (!user) return;
        if (cancelled) {
            void signOut();
            return;
        }
        const active = generation;
        const isCurrent = () => active === generation && user.uid === auth.currentUser?.uid;
        const deny = (message) => {
            if (isCurrent()) void signOut(message);
        };
        stopWatching = watchPermission(user.uid, (snapshot) => {
            if (!isCurrent()) return;
            if (snapshot.val() !== true) {
                deny("Esta cuenta no tiene permiso para editar la Copa.");
                return;
            }
            onChange(user.uid, isCurrent);
            setBusy(false, "");
            if (dialog.open) dialog.close();
        }, () => deny("No se pudo verificar tu permiso. La Copa sigue en modo de lectura."));
    }

    leave.addEventListener("click", () => void signOut());
    dialog.addEventListener("cancel", () => {
        if (!auth || !submit.disabled) return;
        cancelled = true;
        if (!signingIn) {
            setBusy(false, "");
            if (auth.currentUser) void signOut();
        }
    });
    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (signingIn || submit.disabled) return;
        if (!navigator.onLine || !auth) {
            setBusy(false, "Para editar necesitás conexión con Firebase. Probá de nuevo en un momento.");
            return;
        }
        cancelled = false;
        signingIn = true;
        setBusy(true, "Verificando el acceso…");
        try {
            await sdk.setPersistence(auth, remember.checked ? sdk.browserLocalPersistence : sdk.browserSessionPersistence);
            if (!cancelled) await sdk.signInWithEmailAndPassword(auth, email.value.trim(), password.value);
        } catch (error) {
            if (!cancelled) setBusy(false, explainError(error.code));
        } finally {
            signingIn = false;
            password.value = "";
            if (cancelled) {
                if (auth.currentUser) await signOut();
                setBusy(false, "");
            }
        }
    });

    setBusy(false, "");
    sdk.onAuthStateChanged(auth, observeUser, () => {
        lock();
        setBusy(false, "No se pudo verificar la sesión. Volvé a abrir la aplicación.");
    });
    return signOut;
}
