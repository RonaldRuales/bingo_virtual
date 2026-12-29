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

## ADR-009: Hardening OWASP/ISO 27001, Recargas Prepagadas y Recuperación de Tablas
- **Estado:** Aceptada
- **Fecha:** 2026-12-22
- **Contexto:** La auditoría de seguridad con Playwright (400 tablas oficiales + 8 locales QA de Carchi) y la revisión del backend detectaron riesgos de *CSV Formula Injection*, falta de validación autoritativa de precio/cupo/comprobante único en `POST /api/sales`, pérdida de metadatos `BONUS`/mascota en enlaces `?tablas=` y necesidad de recargas prepagadas y recuperación rápida de tabla.
- **Decisión:**
  1. Neutralizar fórmulas de hoja de cálculo (`sanitizeCsvCell` / `escapeCsvCell`) en todas las exportaciones CSV y bloquear esquemas peligrosos (`javascript:`, `vbscript:`, `data:text/html`) en `h()`.
  2. Validar en `POST /api/sales` precio unitario mínimo (`422`), cupo `max_total_cards` (`409`) y unicidad de comprobante bancario `external_tx_ref` (`409`), además de alinear D1 y Supabase con `official_qty`, `bonus_qty`, `card_type`, `mascot_*` y `prepaid_balance`.
  3. Preservar `cardType` y `mascotId` en URLs compartibles (`buildShareableBundleUrl` / `buildShareableCardUrl`) y bloquear `BONUS` fuera de quinas tanto en radar de Locutor como en vista Jugador.
  4. Mantener los datos de prueba (8 vendedores Carchi, 400 ventas) estrictamente aislados en pruebas Playwright efímeras, respetando la Regla 01 (cero datos ficticios en producción).
- **Consecuencias:** Sistema validado con Playwright (0 errores, 0 hallazgos), resistente a manipulación de precios/comprobantes/CSV/XSS y listo para despliegue real en Cloudflare en cuanto el usuario cargue su cuenta y secretos.

## ADR-010: Autenticación por Roles (`PBKDF2-SHA256`), CRUDs con Soft-Delete y Auditoría Forense
- **Estado:** Aceptada
- **Fecha:** 2026-12-22
- **Contexto:** Se requiere dar acceso seguro al sistema completo con login individual para vendedores locales, registrar en auditoría qué usuario (fecha/hora, menú y acción) realizó cada operación y contar con CRUDs completos (agregar, editar, actualizar, eliminar lógico) para identificar al responsable de cualquier anomalía.
- **Decisión:**
  1. Implementar `PBKDF2-SHA256` (100 000 iteraciones + salt aleatorio) con bloqueo tras 5 intentos fallidos y sesiones efímeras (`sessionStorage` en frontend; hash SHA-256 revocable en `user_sessions` en D1). Sin contraseñas maestras incrustadas: primera ejecución solicita crear el Administrador inicial (`bootstrap`).
  2. Mantener **cero borrado físico** en ventas, arqueos, vendedores, usuarios y auditoría; todo "Eliminar" opera como archivo lógico (`eliminado`/`anulado`) con motivo obligatorio y registro antes → después.
  3. Mantener libres sin login las vistas públicas de jugador (`?vista=jugador`, `?tablas=`, `?codigo=`, Pantalla TV pública) para no afectar la experiencia de compra por WhatsApp.
  4. Registrar automáticamente `LOGIN_OK`, `LOGIN_FALLIDO`, `LOGIN_BLOQUEADO`, `LOGOUT`, `MENU_INGRESO` y cada acción CRUD con usuario, rol, menú, fecha/hora y dispositivo (hasta 1 000 eventos locales y sin límite en D1/Supabase).
- **Consecuencias:** Trazabilidad total ante anomalías y cumplimiento ISO/IEC 27001 / LOPDP. En modo local la persistencia se limita al navegador actual; para enforcement multi-equipo centralizado es indispensable desplegar el Cloudflare Worker + D1.

## ADR-011: Super Admin Exclusivo, CRUD de Roles Directivos, Informes Sellados SHA-256 y Acumulado Seguro
- **Estado:** Aceptada
- **Fecha:** 2026-12-22
- **Contexto:** Se requería estructurar roles institucionales (`Presidente`, `Vicepresidente`, `Tesorero/a`, `Vocal`, etc.) con CRUD completo, reservar acceso total exclusivamente al Super Admin (Ronald Ruales), emitir informes no modificables con logos/usuario/fecha/hora y contar con alerta financiera automática más regla segura de Acumulado si no alcanza para premios (incluso si en Semana 2 tampoco se logra el doble).
- **Decisión:**
  1. Crear rol protegido `superadmin` (único con `manageRoles`, `manageUsers`, `manageConfig`) y catálogo editable `state.roles` / tabla `roles` con menús y capacidades granulares.
  2. Implementar informes *append-only* (`state.reports` / `official_reports`) sellados con **SHA-256** (`crypto.subtle.digest`) verificables en 1 clic, incluyendo logos, folio, usuario emisor, fecha/hora y 4 líneas de firma.
  3. Definir `computeLiveViability` en Inicio, Locutor e Informes con **Pozo Seguro (tope `2×` = `$400`)** y respaldo **proporcional `70/30`** para impedir pérdidas si en la 2.ª semana tampoco se cubre el doble.
- **Consecuencias:** Transparencia verificable para toda la Directiva del Comité, cero riesgo de pérdida patrimonial por acumulación infinita y trazabilidad lista para nube Cloudflare D1 / Supabase.

## ADR-012: Recuperación Exacta (Celular Completo / Cédula SHA-256) y Auditoría LOPDP Integral
- **Estado:** Aceptada
- **Fecha:** 2026-12-22
- **Contexto:** Buscar tablas por últimos 4 dígitos del teléfono podía generar colisiones y exponer cartones de otra persona; además, Pantalla TV pública y la tabla de ventas necesitaban enmascaramiento estricto bajo LOPDP Ecuador.
- **Decisión:**
  1. Sustituir búsqueda por 4 dígitos por coincidencia exacta con **código `LST-XXXXXX`**, **celular completo normalizado** (`09...`/`+593...`) o **cédula ecuatoriana** (módulo 10).
  2. Nunca almacenar cédulas en texto plano: guardar solo hash `SHA-256` con sal por sala (`LOPDP-EC::<room>::<id>`) + `******1234`.
  3. Aplicar `maskPublicName` en Pantalla TV y resumen de Inicio, y `maskPhone`/`maskCedula` en tabla de Ventas y exportaciones CSV.
- **Consecuencias:** Cero colisiones entre compradores, cero cédulas expuestas en `localStorage`/D1/CSV y cumplimiento reforzado de LOPDP Ecuador.

## ADR-013: Diccionario Jocoso 1–90 (Ecuador), Voz `es-EC` y Modo Híbrido MP3 Opcional
- **Estado:** Aceptada
- **Fecha:** 2026-12-26
- **Contexto:** Se requería incorporar un diccionario jocoso tradicional ecuatoriano del `1` al `90` con CRUD completo y definir la mejor estrategia gratuita para que suene con acento ecuatoriano natural en el bingo.
- **Decisión:**
  1. Adoptar **enfoque híbrido**: por defecto **Web Speech API** con priorización de voces `es-EC` (`Andrea` / `Luis` neuronales gratuitas en Microsoft Edge, `rate: 1.05`, `pitch: 1.1`), cero peso ni APIs pagadas.
  2. Incluir soporte opcional **`preferMp3Audio`** (`false` por defecto para evitar errores 404) que reproduce `./assets/audio/balls/01.mp3..90.mp3` (por ejemplo generados gratis con `edge-tts`) y cae automáticamente a Web Speech si falta un archivo.
  3. Mantener el diccionario editable por CRUD completo (`state.ecuadorCalls`) con respaldo/importación JSON, auditoría forense y pausa individual para adaptar fácilmente frases en eventos escolares/familiares.
- **Consecuencias:** Cero costo recurrente, mejor experiencia en Microsoft Edge en Windows, flexibilidad total para moderar frases en vivo y compatibilidad con audio pregrabado en parlantes.

## ADR-014: Blindaje Anti-Robo (Repo Privado + Cloudflare Pages) y Defensa en Profundidad
- **Estado:** Aceptada
- **Fecha:** 2026-12-28
- **Contexto:** Mantener el repositorio público en GitHub permite clonar el código completo (`backend/`, SQL, guías internas, audios). Se solicitó blindar el sistema contra ataques cibernéticos, fraude y copia no autorizada.
- **Decisión:**
  1. Recomendar pasar el repositorio GitHub a **`Private`** (gratis) y migrar la publicación estática a **Cloudflare Pages** (gratis, compatible con repos privados, DDoS/WAF y `_headers`).
  2. Aplicar CSP estricta, `X-Frame-Options: DENY`, `HSTS`, `Permissions-Policy`, `Cache-Control: no-store` en API, límite de cuerpo `64 KB` (`413`) y *rate limiting* por IP (`429`) en login/bootstrap/recover.
  3. Automatizar escaneo de secretos y patrones inseguros en `.github/workflows/security-scan.yml` y excluir respaldos/CSV/SQLite en `.gitignore`.
  4. Publicar `docs/POLITICA_PRIVACIDAD_LOPDP.md` y minimizar `pages.yml` para no exponer documentos internos.
- **Consecuencias:** Defensa real en profundidad alineada con OWASP e ISO/IEC 27001 / LOPDP sin falsas promesas de seguridad en cliente.
