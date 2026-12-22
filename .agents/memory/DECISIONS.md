# Registro de Decisiones Arquitectónicas (ADRs) — Bingo Virtual Pro

## ADR-001: Frontend PWA en HTML5 + CSS3 + ES Modules puro (sin build step obligatorio)
- **Estado:** Aceptada
- **Fecha:** 2026-12-21
- **Contexto:** El equipo local no dispone de Node.js/npm ni Python en el PATH, y se requiere un producto ultrarrápido, accesible y desplegable gratis en Cloudflare Pages o GitHub Pages.
- **Decisión:** Construir el frontend con módulos ES nativos, CSS3 con tokens semánticos y un servidor local en PowerShell (`iniciar-bingo-local.ps1`).
- **Consecuencias:** Funciona de inmediato sin compiladores ni dependencias npm vulnerables; carga instantánea; fácil mantenimiento modular.

## ADR-002: Backend autoritativo en Cloudflare Workers + Durable Objects (SQLite) + D1
- **Estado:** Aceptada
- **Fecha:** 2026-12-21
- **Contexto:** Se evaluaron Render Free (duerme a los 15 min con ~1 min de espera), Firebase Spark RTDB (límite de 100 conexiones), Supabase Free (200 conexiones, pausa a los 7 días sin tráfico) y Cloudflare Workers/DO/D1 (100.000 req/día, 13.000 GB-s/día, 5 GB SQLite, sin pausa).
- **Decisión:** Adoptar Cloudflare Workers + Durable Objects (SQLite) + D1 como backend principal recomendado, y proveer `backend/supabase/schema.sql` como alternativa visual de fácil activación.
- **Consecuencias:** Cero arranques en frío, validación anti-trampa en servidor y costo \$0/mes para eventos pequeños y medianos.

## ADR-003: Aleatoriedad criptográfica (CSPRNG) y cartones reproducibles por semilla
- **Estado:** Aceptada
- **Fecha:** 2026-12-21
- **Contexto:** Un juego de bingo con venta de cartones exige imparcialidad verificable y facilidad para compartir cartones por WhatsApp incluso antes de activar el backend.
- **Decisión:** Usar `crypto.getRandomValues` con *rejection sampling* para sortear bolillas, y una semilla entera de 32 bits (Mulberry32) únicamente para reconstruir de forma determinista el cartón compartido en la URL (`?vista=jugador&codigo=...&sem=...`).
- **Consecuencias:** Cero sesgo en el bolillero, imposible predecir futuras bolillas y enlaces compactos listos para WhatsApp.

## ADR-004: Notificaciones gratuitas multicanal sin exponer secretos
- **Estado:** Aceptada
- **Fecha:** 2026-12-21
- **Contexto:** El usuario necesita notificar ventas, premios e inicios de partida sin pagar licencias de WhatsApp Business API.
- **Decisión:** Combinar `wa.me` directo (0 costo) + `ntfy.sh` + Web Notifications/Push (`sw.js`) en cliente, dejando Telegram Bot API y Resend/Brevo estrictamente detrás de secretos en Cloudflare Worker.
- **Consecuencias:** Operación \$0 y cumplimiento ISO/IEC 27001 / LOPDP.

## ADR-005: Pasarelas Ecuador (PayPhone y Nuvei) con botones azules 2D y cero simulaciones
- **Estado:** Aceptada
- **Fecha:** 2026-12-21
- **Contexto:** Las reglas globales exigen botones azules 2D (`#0057B8` / `#004494`), transparencia de estado y prohibición total de simular cobros exitosos.
- **Decisión:** Implementar `config/payments.config.js` y `services/payment.service.js` para enlaces comerciales o SDK con firma backend, mostrando "Pendiente de activar credenciales" cuando no están configuradas.
- **Consecuencias:** Cumplimiento estricto de seguridad y cero confusión operativa.

## ADR-006: Arquitectura Marca Blanca (Multi-Institución / Arrendable) y Política Configurable de Ganadores
- **Estado:** Aceptada
- **Fecha:** 2026-12-21
- **Contexto:** El usuario necesita que el juego sirva inicialmente para la **Unidad Educativa Fiscomisional Hermano Miguel "La Salle" — Tulcán, Ecuador** (organizado por el **Comité de Padres de Familia**), pero además pueda arrendarse fácilmente a otras instituciones cambiando logos, nombres, colores, rondas y reglas de ganadores.
- **Decisión:**
  1. Usar el escudo oficial descargado directamente del portal institucional verificado `https://lasalletulcan.edu.ec/` (`assets/images/logo-lasalle-tulcan.png`) en lugar de fabricar un logo falso.
  2. Crear `data/tenant-presets.js` y `services/media.service.js` (subida segura solo PNG/JPG/WebP redimensionada en canvas a máx. 320px + exportación/importación de perfil `.json` de marca blanca).
  3. Implementar `winnerPolicy` editable (`unico`, `empates` con división automática de premio monetario, `puestos` 1.º/2.º/3.º…) y editor completo de `roundSequence` con botón **"Siguiente ronda"**.
  4. Incrementar `STORAGE_KEY` a `v2` y `CACHE_NAME` del Service Worker a `v2` para aplicar la nueva identidad inmediatamente en navegadores existentes.
- **Consecuencias:** La aplicación queda lista para uso institucional inmediato y arrendamiento rápido a terceros sin tocar código.

## ADR-007: Comisiones en Vendedores, Roles en Cloudflare Worker y Clave de Operador en `sessionStorage`
- **Estado:** Aceptada
- **Fecha:** 2026-12-22
- **Contexto:** Para expandir la venta a restaurantes, papelerías y promotores en cantones de Carchi (con premios por transferencia bancaria), se requiere controlar comisiones por vendedor (`0%`, `10%`, `15%`, `20%`) y sincronizar ventas, arqueos y bolillas manuales en la nube sin exponer secretos privados en el navegador.
- **Decisión:**
  1. Calcular `commission_amount` y `net_amount` tanto en cliente (previsualización) como de forma **autoritativa en el Worker** leyendo `commission_pct` desde la tabla `sellers` en D1.
  2. Separar permisos del Worker con 3 llaves configuradas como *Secrets* (`ADMIN_API_KEY`, `TREASURER_API_KEY`, `SELLER_API_KEY`) comparadas con `timingSafeEqual`.
  3. Guardar la clave temporal de sesión únicamente en `sessionStorage` (nunca en `localStorage`, `.env` versionado ni código frontend).
  4. Mantener la regla anti-fraude de cero borrado físico (`DELETE` prohibido; solo `anulado` con motivo y autorizador).
- **Consecuencias:** Seguridad ISO/IEC 27001 / LOPDP preservada, arqueos exactos por local/cantón y backend listo para despliegue gratuito en Cloudflare.

## ADR-008: Combos `BONUS` Solo Quinas, Mascota Rotativa (5%) y Avisos Gratuitos WhatsApp con LOPDP
- **Estado:** Aceptada
- **Fecha:** 2026-12-22
- **Contexto:** Se requerían combos progresivos reales sobre boleto de `$1.00` sin sacrificar el Premio Mayor de `$90`, un mecanismo de reintegro inspirado en el Pozo Millonario de Ecuador sin riesgo de emitir 200 reintegros de la misma figura, y notificaciones gratuitas de WhatsApp para que ningún jugador pierda información de su tabla cumpliendo LOPDP.
- **Decisión:**
  1. Implementar **combos progresivos transparentes** (`5→5+1`, `10→10+3`, `20→20+7`) donde toda tabla regalada lleva etiqueta visible **`BONUS — SOLO QUINAS`** y está bloqueada en código para rondas no autorizadas (incl. Tabla Completa `$90`).
  2. Asignar las **20 mascotas de reintegro** mediante rotación determinista (`índice % 20`) — nunca azar ciego — y otorgar el reintegro como tabla `BONUS` del próximo viernes o crédito `$1` (`$0` salida de efectivo).
  3. Enmascarar nombres (`maskPublicName`: `"María P."`) en todos los avisos grupales de WhatsApp y enviar notificaciones individuales privadas vía `wa.me` (`$0/mes`).
- **Consecuencias:** Cero publicidad engañosa, riesgo financiero de reintegro controlado al 5% sin efectivo, cumplimiento LOPDP Ecuador y mayor retención semanal.
