# Memoria del Proyecto — Bingo Virtual Pro

## Estado Verificado
- **Fecha de creación:** 2026-12-21
- **Ubicación:** `C:\Users\Ronald\Downloads\proyectos_ia\bingo-virtual`
- **Entorno local detectado:** Windows PowerShell 5.1, `git 2.56.1.windows.1`, **Node.js LTS `v26.15.1`**, **`uv`/`uvx` `0.14.0`**, **Google Chrome** instalado (pruebas reales Playwright QA ejecutadas desde carpeta aislada fuera del repo).
- **Imágenes originales generadas en `assets/images/`:**
  - `hero-bingo.jpg` (632.6 KB)
  - `patrones-bingo.jpg` (414.9 KB)
  - `sala-vivo.jpg` (648.1 KB)
  - `emblema-bingo.jpg` (338.6 KB)
- **Estándares aplicados:** ISO/IEC 25010 (arquitectura modular), ISO/IEC 40500 / WCAG 2.2 AA (HTML5 semántico, `skip-link`, `:focus-visible`, `dialog` nativo, `aria-live`, contraste >= 4.5:1), ISO/IEC 27001 / LOPDP (CSPRNG, cero `innerHTML` con datos externos, cero secretos en frontend, cero cobros simulados).

## Integraciones Pendientes (Requerirán credenciales reales del usuario)
1. **Despliegue en la nube (Frontend):** Repositorio oficial vinculado a `https://github.com/RonaldRuales/bingo_virtual` (rama `main`) con flujo de GitHub Pages (`.github/workflows/pages.yml`) listo para publicar solo archivos públicos en `https://ronaldruales.github.io/bingo_virtual/`.
2. **Despliegue Backend Cloudflare / Supabase:** Listo el código en `backend/cloudflare-worker/` y `backend/supabase/schema.sql`; falta que el usuario cree su cuenta gratuita y configure secretos (`ADMIN_API_KEY`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `RESEND_API_KEY`, `NTFY_TOPIC`).
3. **Pagos Ecuador:** `config/payments.config.js` en estado transparente "Pendiente de activar credenciales" para PayPhone y Nuvei hasta cargar enlaces comerciales o endpoint backend real.
4. **Canal WhatsApp / correo oficial del organizador:** Editable en la pestaña **Configuración**.
5. **Verificación visual en navegador real:** Pendiente abrir en Chrome/Edge local tras ejecutar `iniciar-bingo-local.ps1` (el entorno no cuenta con Node.js para ejecutar axe-core CLI ni Lighthouse CLI).

## Registro de Tareas Completadas
- [x] Investigación verificada de capas gratuitas 2026 (Cloudflare Workers/DO/D1, Supabase, Render, Firebase, Resend, Brevo, Telegram, ntfy.sh, Web Push).
- [x] Generación de 4 imágenes editoriales originales sin texto basura ni degradados morados.
- [x] Motor frontend completo en ES Modules sin build step (6 vistas: Inicio, Ventas, Locutor, Jugador, Pantalla TV, Configuración).
- [x] Backend autoritativo listo para desplegar en Cloudflare Workers + Durable Objects (SQLite) + D1 y alternativa Supabase SQL.
- [x] Servidor local nativo en PowerShell (`iniciar-bingo-local.ps1`).

## Actualización 2026-12-21 (v1.1.0 — Marca Blanca y Ganadores Configurables)
- **Identidad verificada por defecto:** Unidad Educativa Fiscomisional Hermano Miguel "La Salle" — Tulcán, Ecuador (`https://lasalletulcan.edu.ec/`).
- **Organizador configurado:** Comité de Padres de Familia.
- **Escudo oficial incorporado:** `assets/images/logo-lasalle-tulcan.png` (38.5 KB, 270×270 PNG).
- **Tema institucional:** `lasalle-azul-dorado` (azul marino `#1B2A59`, botones azules 2D `#0057B8`, dorado `#B45309`).
- **Arrendamiento / Marca Blanca:** Subida segura de logo principal y secundario (PNG/JPG/WebP), presets rápidos y exportar/importar perfil `.json`.
- **Ganadores y rondas 100% configurables:** Modos `unico`, `empates` (con división automática del premio en USD) y `puestos` (1.º, 2.º, 3.º…), editor de secuencia de rondas y lista completa de ganadores en Locutor, Inicio y Pantalla TV.

## Actualización 2026-12-21 (v1.2.0 — Enlace de Sala, Redes Sociales y QR para WhatsApp)
- Flujo completo **Compartir sala / QR** en Inicio, Locutor y Pantalla TV (WhatsApp, Facebook, X, compartir nativo, QR escaneable, enlace a Grupo/Canal de WhatsApp y enlace opcional a transmisión en vivo).
- Botón **Copiar aviso grupo WA** en Locutor para avisos instantáneos sin depender de Telegram ni pagar Meta Business API.

## Actualización 2026-12-21 (v1.3.0 — Normativa Ecuador, Horario L-V / Viernes 19:00 y WhatsApp Cloud API)
- Documentada la normativa ecuatoriana vigente en `docs/NORMATIVA_ECUADOR_BINGO.md` (Intendencia de Carchi, GAD Tulcán, MINEDUC-2023-00075-A, SRI 15%, LOPDP).
- Agregado control de horario L–V / Sorteo viernes 19:00 (`America/Guayaquil`) y consentimiento LOPDP en Ventas.
- Preparado endpoint seguro `/api/whatsapp/send-template` en Cloudflare Worker para enviar automáticamente tabla, aviso de inicio y premio a WhatsApp (requiere configurar secretos de Meta Business API).

## Actualización 2026-12-21 (v1.4.0 — Cupo 700 Tablas, Calculadora Comercial y Estrategia 26 Cursos)
- Agregado control `maxTotalCards` (700) y `totalCourses` (26), ranking voluntario por curso y columna `Curso` en CSV.
- Configuradas 5 rondas por defecto totalizando \$250 USD (4 quinas + Tabla Completa \$90 mensualidad) y precio recomendado \$3.00 (equilibrio en 84 tablas vs. 125 a \$2.00).
- Creada Calculadora Comercial en Configuración y guía [docs/ESTRATEGIA_COMERCIAL_BINGO.md](../../docs/ESTRATEGIA_COMERCIAL_BINGO.md) con guiones semanales Lunes–Viernes.

## Actualización 2026-12-21 (v1.5.0 — Generador de Tablas Imprimibles / PDF A4)
- Nueva vista **Imprimir PDF** con 1/2/4/6/8 tablas por hoja A4, orientación vertical/horizontal, líneas de corte, datos del comprador y pie de sorteo.
- Lotes 100% únicos verificados contra `existingCodes` y `existingSignatures`, registrables en Ventas para verificación instantánea por código en el Panel de Locutor.

## Actualización 2026-12-21 (v1.6.0 — Control de Vendedores, Arqueo y Auditoría Anti-Fraude)
- Nueva vista **Vendedores** con registro de responsables físicos/virtuales, conciliación automática de caja (`settlements`), alertas de anulaciones y bitácora filtrable exportable a CSV.
- Anulaciones con motivo y autorizador obligatorio; cero borrado físico de ventas o entregas.
- Pendiente para blindaje total multi-usuario en la nube: desplegar backend Cloudflare Workers + D1 con roles autenticados (Administrador / Tesorero / Vendedor) para que la bitácora sea 100% centralizada e inalterable desde el navegador del vendedor.

## Actualización 2026-12-21 (v1.7.0 — Marcado Manual de Bolillas Físicas para TikTok/Facebook Live)
- Tablero 1–75 / 1–90 interactivo en Locutor con ingreso rápido por teclado, deshacer última bolilla y sincronización inmediata hacia Pantalla TV y auditoría.

## Actualización 2026-12-21 (v1.8.0 — Paneles Sencillos para Jugadores y Vendedores)
- Navegación filtrada por rol mediante URL (`jugador`, `vendedor`, `tv`, `admin`), ocultando Configuraciones, Locutor, Vendedores e Imprimir PDF en los enlaces compartidos.
- Pendiente para control de acceso criptográfico real: autenticación con roles en backend (Cloudflare Workers / Supabase Auth).

## Actualización 2026-12-21 (v1.9.0 — Experiencia Multi-Tabla para 4 a 10+ Tablas)
- Enlace único `buildShareableBundleUrl` para enviar múltiples tablas en un solo mensaje de WhatsApp.
- Vista Jugador con orden automático por cercanía a ganar, vista compacta y marcado global de bolillas escuchadas en el Live.

## Actualización 2026-12-21 (v1.10.0 — Tablero y Corrección de Bolillas en Vista Jugador)
- Agregados botones `Ver tablero (1–75/1–90)`, `Actualizar`, `Deshacer última` y chips clicables `×` para quitar bolillas individuales equivocadas sin perder las demás tablas.

## Actualización 2026-12-21 (v1.10.1 — Presentación Comercial $1.00 / 6 Premios)
- Creada la presentación ejecutiva e imprimible en PDF [presentacion-bingo-lasalle.html](../../docs/presentacion-bingo-lasalle.html) (10 diapositivas + simulador interactivo de 50 a 700 tablas) orientada al modelo de **$1.00/tabla**, **6 premios** (colegiatura de **$90** + 5 premios adicionales), combos **$3/$5**, estrategia de 3 anillos (700 estudiantes / 26 cursos + familia + Tulcán) y blindaje con 5 auspiciantes locales.

## Actualización 2026-12-22 (v1.10.2 — Premios $90 vs. $50, Externos en Efectivo y Plan de Trabajo)
- Ampliada [presentacion-bingo-lasalle.html](../../docs/presentacion-bingo-lasalle.html) a **11 diapositivas**: regla de entrega en **efectivo** para ganadores externos, comparativa **Mayor $90 (6 premios)** vs. **Mayor $50 (12 premios desde $3)** en el mismo presupuesto de $200, simulador con 4 escenarios y nueva diapositiva dedicada al manejo cuidadoso de fondos (**Plan de Trabajo del Comité de Padres**, sin sustituir gastos administrativos de la institución fiscomisional).

## Actualización 2026-12-22 (v1.10.3 — Flyers Publicitarios 9:16 y 1:1 + Generador Editable)
- Creados dos flyers PNG finales (`assets/images/flyer-vertical-9x16-lasalle.png` y `assets/images/flyer-cuadrado-1x1-lasalle.png`) con escudo oficial, fondos editoriales propios (`flyer-fondo-vertical.jpg`, `flyer-fondo-cuadrado.jpg`) y contraste revisado visualmente.
- Agregado el estudio editable [flyers-bingo-lasalle.html](../../docs/flyers-bingo-lasalle.html) para insertar el WhatsApp real, cambiar fecha/escenario de premios y exportar PNG (`1080×1920` / `1080×1080`).

## Actualización 2026-12-22 (v1.11.0 — Comisiones Tulcán/Carchi + Backend Nube Completo)
- Agregado soporte completo de **comisiones (%)** y locales aliados/cantones en **Vendedores**, **Punto de Venta** y CSVs (cálculo automático `bruto − comisión = neto a entregar`).
- Actualizado el stack **Cloudflare Workers + Durable Objects + D1** y el esquema alternativo **Supabase SQL** con todas las tablas y columnas (`sellers`, `sales`, `cards`, `settlements`, `draw_history`, `winners`, `audit_logs`), roles criptográficos (`ADMIN_API_KEY`, `TREASURER_API_KEY`, `SELLER_API_KEY`) y sincronización real desde `services/cloud-adapter.service.js` usando `sessionStorage`.
- **Pendiente externo:** desplegar el Worker con cuenta Cloudflare del usuario (`wrangler d1 create`, reemplazar `database_id` en `wrangler.toml`, configurar secretos y `ALLOWED_ORIGINS`, y activar modo `cloudflare` en Configuración).

## Actualización 2026-12-22 (v1.11.1 — Video Promocional Vertical 15s y 30s)
- Creado [video-promo-bingo-lasalle.html](../../docs/video-promo-bingo-lasalle.html): estudio interactivo que reproduce y graba videos verticales `9:16` (`1080×1920`) de **15 segundos** y **30 segundos** con audio opcional (`Web Audio API`) y descarga real `.mp4`/`.webm` vía `MediaRecorder`.
- No se pudo generar un `.mp4` pre-renderizado en este equipo porque `ffmpeg` y `node` no están instalados en el PATH.

## Actualización 2026-12-22 (v1.11.2 — Animación Viva, Confeti y Música Alegre Sin Copyright)
- Renovado [video-promo-bingo-lasalle.html](../../docs/video-promo-bingo-lasalle.html) con bolillas `B-I-N-G-O` animadas al ritmo, rayos dorados giratorios, confeti, destello *shimmer*, ecualizador y pista alegre `Pop/Marimba` (120 BPM) o `Fiesta` (128 BPM), más opción para cargar pista MP3/WAV propia sin copyright.

## Actualización 2026-12-22 (v1.11.3 — Propuesta Ejecutiva 7 Diapositivas y Corrección Institucional)
- **Hecho verificado corregido por el usuario:** La Salle Tulcán es actualmente **institución privada / particular** (`U.E. Particular Hermano Miguel "La Salle"`), **no fiscomisional**; actualizado en `config/app.config.js`, `data/tenant-presets.js` y la presentación.
- Simplificada [presentacion-bingo-lasalle.html](../../docs/presentacion-bingo-lasalle.html) de 11 a **7 diapositivas ejecutivas** (5 min): vigencia **solo período 2026–2027 (1 año)**, premios `$90 + 5` (`$200`), segmentación (Inicial/EGB, Bachillerato, Externos), **convenios formales + recargas prepago** (`0/10/15%`), **cuenta bancaria legal**, **recuperación de tabla perdida**, destino transparente (**uniformes, infraestructura complementaria y Plan de Trabajo**) y **6 mejoras propuestas al sistema** (buscador de tabla, billetera recargas, QR autenticidad, comprobante único, PIN/cierre 18:00 y nube Cloudflare).

## Actualización 2026-12-22 (v1.12.0 — Combos 5+1/10+3/20+7, Mascota Rotativa 5% y Avisos WA LOPDP)
- Implementada escalera real de combos (`$5→5+1`, `$10→10+3`, `$20→20+7`) con tablas **`BONUS — SOLO QUINAS`** bloqueadas en el Premio Mayor (`$90`).
- Creado catálogo rotativo de **20 mascotas (`data/mascots.js`)** asignadas con `índice % 20` (exactamente 5%, imposible repetir 200 caballos) + sorteo CSPRNG en Locutor (reintegro en tabla `BONUS` / crédito `$1`, `$0` salida de efectivo).
- Agregado **Centro de Notificaciones Gratis WhatsApp (`wa.me` + Grupo WA)** cumpliendo **LOPDP Ecuador** (`maskPublicName`: solo primer nombre e inicial en avisos grupales; avisos privados 1 a 1 de premio, reintegro o agradecimiento).
- Alineados `config/app.config.js` (`$1.00`, 6 rondas = `$200`), `presentacion-bingo-lasalle.html`, `flyers-bingo-lasalle.html`, `video-promo-bingo-lasalle.html` y ambos PNG oficiales (`flyer-vertical-9x16-lasalle.png`, `flyer-cuadrado-1x1-lasalle.png`); cachés subidas a `v4`.

## Actualización 2026-12-22 (v1.13.0 — Propuesta 2: 18 Premios = $200 en 2 Tandas)
- Aplicada la secuencia oficial de **18 premios = `$200.00 USD`**: 10 Quinas `$5` (`$50`) + 2×4 Esquinas `$5` (`$10`) + Cruz/X/L/Marco/2 Líneas `$10` c/u (`$50`) + **Premio Mayor Tabla Completa `$90`**.
- `bonusAllowedPatterns` restringido exclusivamente a `['quina-linea', 'linea-90']`. Cachés subidas a `v5` y sincronizados presentación, flyers HTML/PNG y video promo.

## Actualización 2026-12-22 (v1.13.1 — Presentación Completa al Comité de Padres)
- Creada [presentacion-completa-comite-lasalle.html](../../docs/presentacion-completa-comite-lasalle.html) (10 diapositivas, separada del resumen ejecutivo de 7 diapositivas) detallando los 8 módulos reales del sistema, 18 premios, combos `5+1/10+3/20+7`, Mascota rotativa (5%), **tabla completa de referidos/comisiones/beneficios por curso**, simulador de ganancias con `%` de comisión, expansión Tulcán/Carchi, avisos gratis WA (LOPDP) y seguridad actual vs. hoja de ruta nube.

## Actualización 2026-12-22 (v1.14.0 — Auditoría Playwright QA, Hardening ISO/OWASP, Recargas y Recuperación)
- **Pruebas reales Playwright (Chrome headless, datos efímeros solo QA — cero datos falsos en producción):** 8 vendedores/locales de Carchi (`0/10/15%`), **400 tablas oficiales + 115 BONUS = 515 cartones**, 0 errores de consola/HTTP, 0 códigos/firmas duplicados, rotación exacta **20/20 mascotas** (20 tablas c/u), **18 premios = `$200.00`**, bloqueo `BONUS` en Mayor `$90`, avisos WA sin teléfonos (LOPDP), recuperación por últimos 4 dígitos, recarga prepagada y `playerBundleCards = 4`.
- **Prueba real de API Cloudflare Worker (`src/index.js`):** `GET /api/sales` sin llave `401`, precio manipulado (`10 × $0.01`) `422`, venta combo válida `201`, comprobante duplicado `409`, exceso de cupo `max_total_cards` `409`, `seller` intentando `reset` `401`.
- **Vulnerabilidades y fallos corregidos:** CSV Formula Injection (`sanitizeCsvCell`), sanitización URL en `h()`, `cardType`/`mascotId` preservados en enlaces `?tablas=` y `?codigo=`, `scanCardsStatus` y vista Jugador bloqueando `BONUS` fuera de quinas, `syncSaleToCloud` enviando `officialQty`, `externalTxRef` único anti-duplicado, recargas prepagadas opcionales (`+ Recarga`), tope de 3 toasts y corrección CSS `minmax(0, 1fr)` en tarjetas compactas.
- **Pendiente externo:** desplegar Cloudflare Worker + D1 con cuenta del usuario (reemplazar `database_id` en `wrangler.toml`, configurar `ADMIN_API_KEY`, `TREASURER_API_KEY`, `SELLER_API_KEY`, `ALLOWED_ORIGINS`) y activar credenciales reales de PayPhone/Nuvei.

## Actualización 2026-12-22 (v1.15.0 — Login de Vendedores, CRUDs Completos y Auditoría Forense)
- **Implementado sistema completo de acceso por roles (RBAC):** `services/auth.service.js` (`PBKDF2-SHA256` 100k iteraciones, bloqueo al 5.º intento fallido, sesión efímera en `sessionStorage`), pantalla de arranque `Configurar Administrador Inicial` + `Iniciar Sesión` (`js/views/login.view.js`), cero contraseñas maestras o usuarios ficticios en código.
- **CRUDs completos sin borrado físico + diff antes → después:** Usuarios (`js/views/users.view.js`), Ventas (`pos.view.js`), Vendedores y Entregas/Arqueos (`sellers.view.js`).
- **Auditoría forense (hasta 1 000 eventos en local + tabla `audit_logs` ampliada en D1/Supabase):** captura usuario, rol, fecha/hora, menú visitado (`MENU_INGRESO`), `LOGIN_OK/FALLIDO/BLOQUEADO`, `LOGOUT`, dispositivo y cambios antes → después, exportable a CSV.
- **Backend Cloudflare Worker (`src/index.js`):** nuevos endpoints `/api/auth/*`, `/api/users/*`, `/api/sellers/:id/update|delete`, `/api/sales/:id/update`, `/api/settlements/:id/update|void`, `/api/audit/event` con sesiones SHA-256 revocables en D1.
- **Verificación real ejecutada:** `node --check` 8/8 OK; Worker API test (`boot1: 201`, `boot2Blocked: 409`, `badLogin: 401`, `loginOk: 200`, `meOk: 200`, `logoutOk: 200`, `meAfterLogoutBlocked: 401`); Playwright E2E (`qa-auth-crud.mjs`: 0 errores, 0 hallazgos, 13/13 eventos forenses registrados, contraseña ausente en texto plano en `localStorage`, capturas revisadas visualmente).

## Actualización 2026-12-22 (v1.16.0 — Super Admin Ronald Ruales, CRUD de Roles, Informes Sellados SHA-256 y Acumulado Seguro)
- **Super Admin exclusivo (`superadmin`):** acceso total protegido para Ronald Ruales (creado en bootstrap sin clave fija en código). Nadie más puede modificar/archivar esta cuenta ni gestionar roles.
- **CRUD completo de roles:** `Super Admin`, `Presidente`, `Vicepresidente`, `Tesorero/a`, `Vocal`, `Locutor` y `Vendedor / Local` + creación/edición/archivo de roles personalizados.
- **Informes Oficiales Inmodificables (`js/views/reports.view.js`):** 4 tipos de actas imprimibles con logos, folio `INF-XXXXXX`, usuario/rol/fecha/hora, 4 firmas y sello criptográfico `SHA-256` verificable en 1 clic.
- **Semáforo financiero y Acumulado Seguro (`services/finance.service.js`):** avisa antes/después del sorteo en Inicio, Locutor e Informes si se cubren premios y ganancia neta; incluye **Tope Seguro `2×` (`$200 → $400`)**, **reparto `70/30`** si Semana 2 tampoco cubre, y fondo de auspiciantes.
- **Verificación real:** `node --check` `11/11` OK; Playwright E2E (`qa-v116.mjs`: `errors: []`, `findings: []`, Super Admin con 10 pestañas, Tesorero/a sin `Usuarios`/`Configuración`, rol `Secretaria` creado, acumulado `$200 → $400`, informe sellado e integridad `SHA-256` verificada); capturas revisadas visualmente.

## Actualización 2026-12-22 (v1.16.1 — Auditoría LOPDP, Recuperación Exacta por Celular Completo / Cédula SHA-256)
- **Hallazgos LOPDP corregidos:**
  1. Eliminada recuperación por últimos 4 dígitos (riesgo de colisión/IDOR) → ahora exige **código exacto**, **celular completo** (`09...` / `+5939...`) o **cédula ecuatoriana exacta** (validada módulo 10 y almacenada solo como hash `SHA-256` + `******1234`, cero texto plano).
  2. Enmascarados ganadores en `tv.view.js` y `dashboard.view.js` (`maskPublicName`: `"María P."`), y teléfonos/cédulas en tabla de Ventas y `exportSalesCsv`.
  3. Añadido endpoint público minimalista `POST /api/rooms/:roomCode/recover` y columnas `buyer_phone_hash`, `buyer_id_hash`, `buyer_id_masked` en D1/Supabase.
- **Verificación real:** `node --check` `9/9` OK; `test-lopdp.mjs` (cédula válida/inválida, celular completo, rechazo de 4 dígitos, hash con sal de sala); Playwright E2E (`qa-lopdp.mjs`: `noPlainCedula: true`, `countAfter4: 0`, `countAfterFullPhone: 1`, `countAfterCedula: 1`, `tvMasked: true`, `errors: []`).

## Actualización 2026-12-26 (v1.17.0 — Diccionario Jocoso 1–90 Ecuador + CRUD + Voz `es-EC`)
- **Catálogo `data/ecuador-calls.js`:** 90 frases tradicionales ecuatorianas (`1–90`), todas editables/pausables/eliminables (permite adaptar frases en eventos escolares/familiares en 1 clic).
- **Motor de voz `services/voice.service.js`:** prioriza voces gratuitas `es-EC` (`Andrea` / `Luis` en Microsoft Edge), añade selector de voz, `rate: 1.05`, `pitch: 1.1` y modo híbrido opcional para MP3 locales (`./assets/audio/balls/01.mp3..90.mp3`).
- **CRUD completo y auditoría:** nueva sección `js/views/dictionary-section.js` en Configuración (crear, editar, oír, pausar, eliminar, restaurar 90 frases, exportar/importar JSON) + frase destacada en **Locutor** y **Pantalla TV**.
- **Verificación real:** `node --check` `9/9` OK; Playwright QA (`qa-dict.mjs`: `errors: []`, `findings: []`, `initialCount: 90`, `countAfterDelete: 89`, `countAfterReAdd: 90`, `callerHasPhrase: true`, `auditHasDict: true`); capturas `qa-diccionario.png` y `qa-locutor-jocoso.png` revisadas visualmente.

## Actualización 2026-12-26 (v1.17.1 — 90 Audios MP3 Reales `es-EC-AndreaNeural`)
- **Causa corregida:** en navegadores sin voz offline `es-EC`, Web Speech caía al acento `es-ES` de Windows y `getVoices()` llegaba vacío antes de `voiceschanged`.
- **Solución definitiva (`2.51 MB` total):** generados los 90 MP3 neuronales reales con **`edge-tts`** (`es-EC-AndreaNeural`, `rate=+6%`, `pitch=+4Hz`) en `assets/audio/balls/01.mp3..90.mp3` + script reutilizable `scripts/generar-audios-ecuador.py` (soporta cambiar a `es-EC-LuisNeural`).
- `preferMp3Audio: true` por defecto; si se edita una frase en CRUD (`isCustom: true`), canta en vivo con prioridad `es-EC` (`es-ES` bajado a prioridad `20`) y escucha `voiceschanged`. MIME `.mp3` añadido en `iniciar-bingo-local.ps1`.

## Actualización 2026-12-26 (v1.17.2 — Modismos 100% Ecuador y Voz Masculina `es-EC-LuisNeural`)
- Actualizadas frases `46`, `56`, `76` y `86` en `data/ecuador-calls.js` (eliminado *vosotros*: *ya lo ves / no te canses / no me pises / ya verás*).
- Regenerados los 90 audios MP3 en `assets/audio/balls/` con **`es-EC-LuisNeural`** (`2.78 MB` total).

## Actualización 2026-12-26 (v1.17.3 — Migración Automática MP3 `es-EC` y Caché SW `v6`)
- **Confirmado con audio real (`read_file`):** `assets/audio/balls/55.mp3` es **`es-EC-LuisNeural`** 100% ecuatoriano y responde HTTP `200` (`audio/mp3`, `44 208 B`) en GitHub Pages.
- **Causa corregida:** `localStorage` previo conservaba `jocosoEnabled: false` / `preferMp3Audio: false` / `voiceRate: 0.95` y `sw.js` seguía en `v5`.
- Añadida migración única `voiceConfigVersion: 2`, auto-guardado en checkboxes, aviso transparente `onFallback`, URL absoluta de MP3 y `CACHE_NAME = 'bingo-virtual-pro-v6'`.

## Actualización 2026-12-28 (v1.17.4 — Solo Voces de Ecuador `es-EC`, Eliminación Total de `es-ES` y Fix TDZ)
- Eliminadas por completo todas las voces `es-ES` y no-`es-EC` en `services/voice.service.js` (cero respaldo silencioso a acento español).
- Corregido `ReferenceError` TDZ de `mp3Chk` en `js/views/dictionary-section.js`; migración `voiceConfigVersion: 3` y `CACHE_NAME = 'bingo-virtual-pro-v7'`.
- **Verificación real Playwright (`test-solo-ec.mjs`):** `errors: []`, `migrated` OK (`preferMp3Audio: true`, `jocosoEnabled: true`, `voiceRate: 1.05`, `voiceConfigVersion: 3`), `badgeText: "Solo Ecuador: 90 MP3 es-EC Luis Neural"`, `hasSpain: false`, `nonEc: 0`, `spainBlocked: true`, `55.mp3` HTTP `200` `audio/mpeg`.

## Actualización 2026-12-28 (v1.17.5 — Selector Dual Luis y Andrea `es-EC`)
- Generados los 90 MP3 de **`es-EC-AndreaNeural`** (`2.51 MB`) en `assets/audio/balls/andrea/01.mp3..90.mp3` junto a los 90 de **`es-EC-LuisNeural`** (`assets/audio/balls/01.mp3..90.mp3`).
- Selector `Luis (EC)` / `Andrea (EC)` añadido en **Configuración** (con badge `Hablando: ...`) y en **Panel de Locutor**; caché SW `bingo-virtual-pro-v8`.

## Actualización 2026-12-28 (v1.18.0 — Blindaje Cibernético, CSP, Rate Limit, LOPDP y Guía Cloudflare Privado)
- **Auditoría de secretos:** `0` claves, tokens, `.env` ni bases de datos expuestas en el repo.
- **Blindaje añadido:** `_headers` (Cloudflare Pages), `<meta CSP>` en `index.html`, Worker API con `HSTS`/`X-Frame-Options: DENY`/`Cache-Control: no-store`, límite `64 KB` (`413`) y *rate limit* por IP (`429`), `.github/workflows/security-scan.yml`, `.gitignore` ampliado, `pages.yml` minimizado (solo `POLITICA_PRIVACIDAD_LOPDP.md`).
- **Guía anti-robo real (`docs/BLINDAJE_Y_MIGRACION_CLOUDFLARE.md`):** pasar repo GitHub a **`Private`**, conectar **Cloudflare Pages** (gratis, acepta repos privados + WAF + DDoS) y desplegar Worker/D1/DO con secretos cifrados.
- **Política pública LOPDP:** `docs/POLITICA_PRIVACIDAD_LOPDP.md` enlazada en el pie de página.
