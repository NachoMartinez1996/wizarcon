# wizarcon
Contador de puntos para la Copa de las Casas

## Acceso a la Copa

La consulta de resultados, el historial y las tarjetas son públicos. Para editar, usá una cuenta de Firebase Authentication con permiso individual en Realtime Database. Seguí la [guía de activación y administración de permisos](./ACCESO.md) antes de compartir el enlace.

## Verificación

El control de GitHub ejecuta las pruebas de interfaz en Chromium y las de permisos en los emuladores de Authentication y Realtime Database con el proyecto de prueba `demo-wizarcon`. Para reproducirlas con Python, Playwright, Node 22 y Java 21 instalados, ejecutá en la raíz del repositorio

```sh
python3 tools/check_pwa.py
python3 -m playwright install chromium
python3 tests/pwa-dock-browser.py
python3 tests/cup-cards-browser.py
python3 tests/editor-access-browser.py
npx --yes firebase-tools@14 emulators:exec --only auth,database --project demo-wizarcon "python3 tests/database-rules.py && python3 tests/editor-integration.py"
```
