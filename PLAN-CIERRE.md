# Hoja de ruta PWA — wizarcon

## Revisión PWA del 13/12/2026 · 4.4.15

- [x] Se importa el JSON validado como una Copa independiente en ?copia=local. Los cambios normales usan transacciones y comparan la base confirmada. Si hay conflicto, se conserva el pendiente para exportarlo. Se recupera el nombre de actividad y se corrigió la instalación sin conexión.
- [x] Pruebas locales con datos ficticios. Firebase simulado en navegador, dos ediciones durante un envío, conflicto al reconectar, descarga, archivo inválido, cancelación y aislamiento de la copia después de recargar.
- [x] Guía común v1.1, versión visible, caché y novedades comprobadas. En Chromium se probaron los tres temas, la copia de enlace e invitación, los enlaces de contacto sin envío, teclado y foco del diálogo, reapertura sin red y actualización fallida y pospuesta.
- [ ] Instalar en Android e iOS y validar orientación, zoom, lector de pantalla, compartir y apertura de canales externos. Falta definir quién puede publicar una restauración compartida y cómo validar su identidad y permisos en el servidor. La importación permanece local.

Los resultados corresponden a la rama de trabajo. La revisión no modifica las reglas ni los datos de producción.

## Antecedentes del 13/12/2026
- [x] Guía común, comprobación estática y versión visible corregida.
- Evidencia de código y alcance: Copia local de estado sincronizado y pendientes, feedback y Firebase existentes; respaldo portable del estado requiere distinguir copia local de publicación remota.

## 4.4.13
- Exportación de copia JSON del estado recuperado, sin modificar Firebase.
- La versión 4.4.13 solo permitía exportar, por el riesgo de sobrescribir cambios de otros usuarios.
- Descarga comprobada en la revisión 4.4.15.
