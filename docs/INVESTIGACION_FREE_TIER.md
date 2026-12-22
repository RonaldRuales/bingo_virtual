# Investigación Técnica: Herramientas Gratuitas (Free Tier) para Bingo Virtual en la Nube (2026)

> **Rol:** Arquitecto de Software Backend / Full Stack Senior  
> **Criterio de selección:** Costo inicial \$0, sin tarjeta obligatoria para prototipo/evento, baja latencia en tiempo real, seguridad autoritativa en servidor, facilidad de venta/distribución y notificaciones confiables.  
> **Fuentes verificadas:** Documentación oficial de precios/límites de Cloudflare, Supabase, Render, Firebase, Resend, Brevo, Telegram Bot API y ntfy.sh (consultadas el 21 de diciembre de 2026).

---

## 1. Comparativa de Infraestructura y Tiempo Real (Backend + BD)

| Plataforma | Capa Gratuita Verificada | Tiempo Real / WebSockets | Pausa / Arranque en Frío | Veredicto para Bingo |
|---|---|---|---|---|
| **Cloudflare Workers + Durable Objects (SQLite)** | 100.000 req/día, 13.000 GB-s/día de duración, 5 GB almacenamiento SQLite, 100 clases DO, 10 ms CPU/req | WebSockets nativos en Durable Object (1 sala = 1 instancia autoritativa), máx. 32 MiB/mensaje | **Sin pausa ni arranque en frío** (0 cold start) | **RECOMENDADO #1** para producción escalable, salas simultáneas y juego anti-trampa |
| **Cloudflare D1 (SQLite Global)** | 5 millones de filas leídas/día, 100.000 filas escritas/día, 5 GB totales, hasta 10 BD, 7 días backups Time Travel | Complementa a Durable Objects para histórico, ventas, catálogo y auditoría | Sin pausa | **RECOMENDADO #1** como BD relacional de ventas y auditoría |
| **Cloudflare Pages** | 500 builds/mes, 1 concurrente, CDN global y HTTPS gratis | Hosting estático del frontend + Functions | Sin pausa | **RECOMENDADO #1** para alojar la web/PWA |
| **Supabase (Postgres + Realtime)** | 500 MB BD, 5 GB egress + 5 GB caché/mes, 200 conexiones Realtime simultáneas, 2 millones de mensajes/mes (100 msg/s), 2 proyectos activos | Broadcast, Presence y Postgres Changes (1 MB máx.) | **Pausa automática tras 7 días sin actividad** | **ALTERNATIVA #1** (más rápido de configurar con panel visual SQL y Auth listo) |
| **Firebase Spark (Realtime DB)** | 1 GB almacenado, 10 GB descarga/mes, 1 BD por proyecto | Sync JSON en vivo | Sin pausa, pero **tope de 100 conexiones simultáneas** | Viable solo para salas pequeñas (< 90 jugadores) |
| **Render Free Web Service** | 750 h/mes compartidas, 512 MB RAM, sin disco persistente | WebSockets en Node/Python | **Se duerme a los 15 min** (~1 min de espera al despertar) | **NO recomendado** para sorteos en vivo (afecta UX de cobro y canto) |

### Arquitectura Recomendada de Costo \$0

1. **Frontend + PWA:** Cloudflare Pages (o GitHub Pages) con HTML5 + CSS3 + ES Modules nativos (cero build step obligatorio, LCP < 1s).
2. **Motor en vivo autoritativo:** Cloudflare Worker + Durable Object (SQLite) por cada sala (`sala-001`), que genera las bolillas con `crypto.getRandomValues`, guarda cada canto de forma duradera y verifica reclamos de `¡BINGO!` en el servidor (imposible hacer trampa desde el navegador).
3. **Persistencia de ventas y auditoría:** Cloudflare D1 (incluido en `backend/cloudflare-worker/schema-d1.sql`) **o** Supabase Postgres (incluido en `backend/supabase/schema.sql`).
4. **Respaldo / Uso inmediato local sin nube:** Modo local con `localStorage` + `BroadcastChannel`, permitiendo abrir simultáneamente **Panel de Locutor**, **Punto de Venta** y **Pantalla TV** en tiempo real en la misma PC/navegador sin pagar ni configurar nada.

---

## 2. Comparativa de Canales de Notificación Gratuitos

| Canal | Límite Gratuito Verificado | Mejor Caso de Uso en Bingo | Configuración |
|---|---|---|---|
| **WhatsApp (`wa.me` enlace directo)** | **Ilimitado / \$0** (no requiere API ni aprobación de Meta) | **Entrega rápida de cartones vendidos**, recordatorio de pago y enlace del jugador | Inmediata (ya funcional en la app) |
| **Telegram Bot API** | **100% gratis** (~1 msg/s por chat, 20 msg/min en grupos, ~30 msg/s global) | Alertas al organizador: nueva venta, pago pendiente, `¡BINGO!` cantado y ganador | Crear bot en `@BotFather` + obtener `chat_id` |
| **ntfy.sh** | Gratis bajo uso justo en servidor público (o **ilimitado autoalojado**) | Push instantáneo al celular del anfitrión mediante un simple HTTP `POST` | Elegir un tópico privado aleatorio y suscribirse en la app `ntfy` |
| **Resend (Correo API)** | **3.000 correos/mes** (100/día, hasta 3 dominios verificados) | Comprobantes de compra y enlaces únicos de cartón por email | Cuenta gratis + API key en secreto del backend |
| **Brevo (Correo API/SMTP)** | **300 correos/día** (sin acumulación), hasta 100.000 contactos | Convocatorias masivas a clientes habituales (incluye pie "Sent with Brevo") | Cuenta gratis + API key en secreto del backend |
| **Web Push API (VAPID)** | **\$0 / estándar W3C** (sin cuotas de plataforma) | Avisar al jugador en su navegador/móvil que falta poco para iniciar o salió su premio | Claves VAPID + Service Worker (`sw.js` ya incluido) |

---

## 3. Estrategia de Seguridad Anti-Trampa y Pagos Ecuador

1. **RNG Criptográfico:** Nunca usar `Math.random()`. El proyecto utiliza `crypto.getRandomValues` (CSPRNG) tanto en el cliente local como en el Durable Object del servidor.
2. **Validación Server-Side:** Al presionar `¡BINGO!`, el servidor verifica el `cardId` contra el patrón activo y las bolillas oficialmente cantadas (`drawnBalls`) antes de aprobar un ganador.
3. **Privacidad y Secretos (ISO/IEC 27001 / LOPDP Ecuador):**
   - Prohibido guardar tokens de Telegram, `Resend API Key`, `Nuvei App Key` o `service_role` de Supabase en el navegador.
   - Todas las credenciales privadas se configuran como **Secrets** en Cloudflare Worker o Supabase Edge Functions.
4. **Pagos Ecuador (Botones Azules 2D):**
   - **PayPhone:** Enlace comercial (`paymentLink`) o Cajita de Pagos (solo `StoreID` y `Token` público de aplicación web).
   - **Nuvei (antes Paymentez Ecuador):** `Link to Pay` o Checkout SDK con generación de `auth_token` exclusivamente en backend.
   - Sin credenciales activas, el sistema muestra estado transparente **"Pendiente de activar credenciales"** y nunca simula aprobaciones falsas.

---

## 4. Capacidad Estimada del Stack Gratuito

Con **Cloudflare Free Tier**:
- Una sala de bingo de **200 jugadores** durante 2 horas generando 75 bolillas y actualizaciones por WebSocket consume una fracción mínima de los **100.000 requests/día** y **13.000 GB-s/día**.
- Las ventas, cartones y logs de auditoría en D1 soportan **miles de cartones vendidos por día** muy por debajo del tope de **100.000 escrituras/día**.
- **Costo total de operación para eventos comunitarios, emprendimientos o fundaciones:** **\$0/mes** (escalable a Cloudflare Workers Paid por \$5/mes si crece a miles de jugadores diarios).
