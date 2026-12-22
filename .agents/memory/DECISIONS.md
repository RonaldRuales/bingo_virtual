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
