# Hoja de ruta PWA — wizarcon

## 13/12/2026
- [x] Guía común, comprobación estática y versión visible corregida.
- Evidencia de código y alcance: Copia local de estado sincronizado y pendientes, feedback y Firebase existentes; respaldo portable del estado requiere distinguir copia local de publicación remota.
- [ ] Confirmar CI y pruebas reales (offline, actualización pospuesta, accesibilidad móvil, copia/restauración).
- [ ] Revisar continuidad de borradores y feedback de errores según cada flujo; no reemplazar módulos propios sin pruebas.
- [ ] Registrar evidencia antes de marcar tareas verificadas.

## 4.4.13
- Exportación de copia JSON del estado recuperado, sin modificar Firebase.
- Restauración pendiente: la sincronización actual escribe el estado completo y una importación podría sobrescribir cambios de otros usuarios. Diseñar autorización y control de conflictos antes de habilitarla.
- Pendiente comprobar la descarga en navegador.

## 4.5.0

- [x] Lectura pública sin registro y permisos de edición individuales en Firebase. Los cambios pendientes se separan por cuenta y las escrituras comparan los resultados previos. Se conserva el archivo de pendientes sin propietario para revisión manual.
- [x] [Control en GitHub](https://github.com/NachoMartinez1996/wizarcon/actions/runs/52419590419) con Chromium y el SDK web conectado a emuladores de Authentication y Realtime Database. Se comprobó la recuperación de sesión al recargar, el guardado de puntos y la retirada del permiso en vivo. Los controles de tarjetas, edición, conflictos y reglas también pasaron.
- [ ] Activar la cuenta, publicar las reglas revisadas y comprobar el acceso en la instancia real según [ACCESO.md](./ACCESO.md). Confirmar la actualización en el teléfono de la organización antes de difundir la aplicación.
