# Activación del acceso del staff

Esta rama no publica reglas automáticamente. No fusionar hasta coordinar la migración.

1. En Firebase Console, exportar una copia JSON de Realtime Database y comprobar que no existan cambios pendientes en dispositivos antiguos. La cola anónima anterior se conserva en localStorage, pero no se importa automáticamente.
2. Authentication > Sign-in method: habilitar Google. Settings > Authorized domains: agregar nachomartinez1996.github.io. Usar una cuenta de Google de prueba.
3. Publicar database.rules.json desde Realtime Database > Rules. Esto bloquea las escrituras de la versión antigua. La lectura de /wizarcon_copa sigue pública; otras rutas quedan cerradas. No publicar un permiso global de escritura temporal.
4. Fusionar esta rama y comprobar GitHub Pages. Iniciar sesión con Google. En Authentication > Users copiar el UID. En Realtime Database > Data crear /staff/<UID> con valor booleano true (no texto). Solo la consola o un servidor administrador puede editar esa lista. Repetir por cada miembro. Para revocar acceso, eliminar el UID o cambiarlo a false.
5. Probar usuario sin sesión, usuario no autorizado, usuario autorizado y revocación; verificar puntuaciones, historial, cerrar sesión, reconexión y modo offline en una sesión previamente autorizada. El primer arranque offline es de consulta hasta validar el permiso y recibir el estado remoto. Los cambios pendientes nuevos se separan por UID. No se modifican los datos existentes al instalar.

Limitación preexistente: la aplicación guarda el estado completo con set(), por lo que dos miembros editando simultáneamente pueden sobrescribir cambios. Una futura migración a operaciones atómicas/registro de movimientos es recomendable. No se garantiza resolución de conflictos offline. No se ha ejecutado el emulador ni probado OAuth real en esta rama.
