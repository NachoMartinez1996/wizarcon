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
