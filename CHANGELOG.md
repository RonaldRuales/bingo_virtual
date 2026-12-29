# Historial de Cambios (CHANGELOG)

## [1.0.0] - 2026-12-21
### Agregado
- Investigación técnica verificada de plataformas gratuitas 2026 (`docs/INVESTIGACION_FREE_TIER.md`) y guía de despliegue paso a paso (`docs/GUIA_DESPLIEGUE_NUBE.md`).
- 4 imágenes editoriales originales en `assets/images/` (`hero-bingo.jpg`, `patrones-bingo.jpg`, `sala-vivo.jpg`, `emblema-bingo.jpg`).
- Arquitectura modular ISO/IEC 25010: `config/`, `data/`, `services/`, `css/`, `js/views/`, `backend/` y `.agents/memory/`.
- Motor de bingo de 75 y 90 bolas con CSPRNG (`crypto.getRandomValues`), generación de cartones únicos reproducibles por semilla y verificador de 15+ patrones (quina, líneas, 4 esquinas, cruz, marco, letras, tabla completa y editor personalizado 5×5).
- 6 vistas accesibles WCAG 2.2 AA: Inicio, Ventas (POS), Locutor en vivo, Jugador, Pantalla TV sincronizada por `BroadcastChannel` y Configuración total.
- Integración gratuita de notificaciones (WhatsApp `wa.me`, `ntfy.sh`, Web Notifications/Push y webhook backend para Telegram/Resend) y voz en español (`Web Speech API`) + efectos sintetizados (`Web Audio API`).
- Adaptador transparente para pasarelas Ecuador (**PayPhone** y **Nuvei**) con botones azules 2D sin cobros simulados.
- Backend autoritativo listo para desplegar en **Cloudflare Workers + Durable Objects (SQLite) + D1** y alternativa **Supabase Postgres + Realtime**.
- Servidor HTTP local nativo en Windows PowerShell (`iniciar-bingo-local.ps1`).

## [1.0.1] - 2026-12-21
### Agregado
- Flujo automático de despliegue en GitHub Pages (`.github/workflows/pages.yml`) empaquetando únicamente los archivos públicos del frontend (`_site/`) y archivo `.nojekyll`.
- Vinculación del repositorio oficial `https://github.com/RonaldRuales/bingo_virtual` (rama `main`).

## [1.1.0] - 2026-12-21
### Agregado
- Identidad institucional verificada de **U.E.F. Hermano Miguel "La Salle" — Tulcán, Ecuador** con su escudo oficial (`assets/images/logo-lasalle-tulcan.png`) y organizador **Comité de Padres de Familia**.
- Tema visual **`lasalle-azul-dorado`** (azul marino `#1B2A59`, botones azules 2D `#0057B8`, dorado `#B45309`).
- Soporte **marca blanca / arrendamiento multi-institución**: subida de logo principal y secundario (solo PNG/JPG/WebP, optimización automática en canvas), perfiles rápidos (`data/tenant-presets.js`) y exportación/importación de perfiles `.json`.
- Logos y organizador integrados en cabecera, Inicio, **Pantalla TV** y cada **cartón digital/impreso**.
- **Política configurable de ganadores**: `Solo 1 ganador por ronda`, `Permitir empates en la misma bolilla` (con división automática del premio monetario) y `Varios puestos (1.º, 2.º, 3.º…)`.
- **Editor completo de secuencia de rondas y premios** en Configuración, botón **"Siguiente ronda"** en Locutor, botón **Quitar ganador** y listado completo de ganadores en Pantalla TV e Inicio.
- Actualización de `STORAGE_KEY` y caché del Service Worker a `v2`.

## [1.2.0] - 2026-12-21
### Agregado
- Botón **Compartir sala / QR** en **Inicio**, **Locutor** y **Pantalla TV** con enlace directo de conexión (`?vista=jugador&sala=...`), **WhatsApp**, **Facebook**, **X / Twitter**, compartir nativo del celular (`navigator.share`) y **código QR** escaneable.
- Botón **Copiar aviso grupo WA** en **Locutor** para pegar el estado de la ronda, última bolilla, premio y ganadores en un Grupo o Canal de WhatsApp en 1 segundo.
- Campos configurables de **Enlace de Grupo o Canal de WhatsApp** y **Enlace de transmisión en vivo (Zoom / Meet / Facebook Live / YouTube Live)** en Configuración.

## [1.3.0] - 2026-12-21
### Agregado
- Guía legal y operativa para Ecuador (`docs/NORMATIVA_ECUADOR_BINGO.md`): Ministerio de Gobierno / Intendencia de Policía de Carchi, GAD Municipal de Tulcán, Acuerdo Ministerial MINEDUC-MINEDUC-2023-00075-A (Comités de Padres de Familia), SRI (retención única del 15% sobre premios que superen la fracción básica desgravada), LOPDP y tarifas oficiales de WhatsApp Cloud API (Meta) para Ecuador (+593).
- Calendario operativo configurable (`services/schedule.service.js`): ventas de lunes a viernes (cierre sugerido viernes 18:00) y sorteo viernes 19:00 hora Ecuador (`America/Guayaquil`, UTC-5), con banner de estado y cuenta regresiva en Inicio y Ventas.
- Casilla de participación voluntaria y consentimiento LOPDP Ecuador en el formulario de Ventas.
- Integración segura de **WhatsApp Cloud API (Meta)** en `backend/cloudflare-worker/src/index.js` (`/api/whatsapp/send-template`) con las 3 plantillas utility (`confirmacion_tabla_bingo`, `inicio_juego_bingo`, `ganador_bingo`), sin exponer tokens en el navegador.

## [1.4.0] - 2026-12-21
### Agregado
- Control configurable de **límite total de cartones (`maxTotalCards`, por defecto `700`)** y **número de cursos (`totalCourses`, por defecto `26`)** en **Configuración → Reglas de juego**.
- **Calculadora Comercial y Punto de Equilibrio** en vivo dentro de Configuración (muestra promedio por curso, ingresos brutos, premios totales, costo opcional WhatsApp Cloud API y utilidad neta para 100 / 200 / 350 / 500 / 700 tablas).
- Secuencia de **5 rondas por defecto sumando \$250.00 USD**: 4 quinas (\$30, \$35, \$40, \$55) + Premio Mayor Tabla Completa (\$90 — 1 mensualidad de colegiatura), con precio sugerido **\$3.00** (promo **2 × \$5.00**).
- Campo opcional **Curso / Paralelo** en Ventas, **ranking de participación voluntaria por curso** e inclusión de `Curso` en exportación CSV.
- Guía de estrategia comercial y guiones listos para los 26 grupos de WhatsApp ([ESTRATEGIA_COMERCIAL_BINGO.md](./docs/ESTRATEGIA_COMERCIAL_BINGO.md)).
- Actualización de `STORAGE_KEY` a `v3` para aplicar la nueva configuración comercial al recargar.

## [1.5.0] - 2026-12-21
### Agregado
- Nueva pestaña **Imprimir PDF** (`js/views/print.view.js`) para generar hojas **A4 imprimibles / Guardar como PDF** sin dependencias externas.
- Diseño configurable: **1, 2, 4 (2×2), 6 (2×3) u 8 (2×4) tablas por hoja**, orientación **Vertical u Horizontal**, borde punteado de corte, líneas para anotar comprador/curso y pie con valor y horario del sorteo.
- Garantía de **cero tablas duplicadas** (verificación de código único + firma exacta de sus 25/15 casillas contra las tablas existentes).
- Opción **Registrar lote en Ventas (para verificar)** que permite validar cualquier tabla impresa desde el Panel de Locutor con solo digitar su código `LST-XXXXXX`, y exportación de códigos a CSV.

## [1.6.0] - 2026-12-21
### Agregado
- Nueva pestaña **Vendedores** (`js/views/sellers.view.js`) para control interno y prevención de fraudes:
  - Registro de responsables (delegados de curso, Comité de Padres, vendedores físicos, virtuales y Tesorería) con canal autorizado, cupo de tablas y teléfonos enmascarados (LOPDP).
  - Conciliación automática de caja por vendedor: tablas pagadas, reservadas, anuladas, monto esperado, entregado a Tesorería y saldo pendiente/sobrante con alertas de revisión.
  - Registro de entregas de dinero / arqueos (`settlements`) con medio, comprobante y quién recibe.
  - **Bitácora de Auditoría** con filtro por acción y exportación CSV para rendición de cuentas.
- Selector de **Responsable / Vendedor** y **Canal (`fisico`/`virtual`)** en **Ventas** y en **Imprimir PDF**.
- **Anulación auditable obligatoria**: al anular una venta se exige motivo y quién autoriza; ninguna venta ni entrega se borra del historial.

## [1.7.0] - 2026-12-21
### Agregado
- **Modo Bolillero Físico / Manual** en el **Panel de Locutor** (ideal para **TikTok Live** y **Facebook Live** con tómbola real):
  - Cada número del tablero `1–75` / `1–90` ahora es un botón clicable para **marcar o desmarcar** bolillas físicas al instante, actualizando la **Pantalla TV**, la voz en español y el radar automático de ganadores.
  - Recuadro de **ingreso rápido por teclado** (ej. escribir `52` o `G52` + `Enter`).
  - Botón **Deshacer última** para corregir un clic equivocado en vivo sin reiniciar el tablero.
  - Registro automático en la **Bitácora de Auditoría** (`BOLILLA_FISICA_MARCADA`, `BOLILLA_DESMARCADA`, `BOLILLA_DESHECHA`).

## [1.8.0] - 2026-12-21
### Agregado
- **Paneles sencillos por rol** sin mostrar configuraciones ni herramientas administrativas:
  - **Modo Jugador** (`?vista=jugador&sala=...` o enlace de cartón): solo muestra **Mis cartones** y **Ver en vivo (TV)**.
  - **Modo Vendedor** (`?vista=vendedor&sala=...`): solo muestra **Vender cartones** (sin botones de anular, exportar, cambiar precios ni configuración) y **Ver en vivo (TV)**.
  - **Modo Pantalla TV espectadores** (`?vista=tv&sala=...`): sin botones de locutor ni QR administrativo.
- Enlace discreto **Acceso organizador** en el pie de página para regresar al panel completo (`?modo=admin`).
- Botones **Copiar link Vendedores** y **Copiar link Pantalla TV** dentro de **Compartir sala / QR**.

## [1.9.0] - 2026-12-21
### Agregado
- **Enlace único multi-tabla para WhatsApp (`?vista=jugador&tablas=...`)**: cuando alguien compra 2, 4 o 10 tablas juntas, recibe **un solo enlace** que abre todas sus tablas simultáneamente en su celular (activando automáticamente la vista compacta desde 4 tablas).
- **Ordenamiento inteligente automático ("Mejores arriba")**: en **Jugador**, las tablas con `¡BINGO!` o a 1 bolilla de ganar suben automáticamente al inicio de la pantalla con borde destacado verde/ámbar.
- **Vista compacta (4–10 tablas)** para visualizar varias tablas a la vez sin perder visibilidad.
- **Marcado global para TikTok/Facebook Live**: recuadro **"Marcar en todas"** donde el jugador ingresa una bolilla escuchada en el Live y se tacha al instante en **todas** sus tablas (4, 6 o 10) a la vez.

## [1.10.0] - 2026-12-21
### Agregado
- **Tablero desplegable de bolillas (`1–75` / `1–90`) dentro de la Vista del Jugador**: muestra todos los números que van saliendo y permite **tocar cualquier número para marcarlo o quitarlo** en todas sus tablas a la vez.
- **Corrección rápida si el jugador se equivoca**: cada bolilla anotada ahora es un botón clicable (`×`) para quitar solo ese número, más botón **Deshacer última** y botón **Actualizar** para recargar el estado más reciente de la sala.

## [1.10.1] - 2026-12-21
### Agregado
- **Presentación comercial interactiva e imprimible en PDF** (`docs/presentacion-bingo-lasalle.html`) para el Comité de Padres de Familia de la **U.E.F. Hermano Miguel "La Salle" — Tulcán**:
  - 10 diapositivas con paleta institucional (`#1B2A59`, `#0057B8`, `#B45309`), escudo oficial, navegación por teclado y `@media print` en formato apaisado 16:9.
  - Modelo de **$1.00 USD por tabla** con **6 premios** (Premio Mayor: 1 colegiatura de **$90** + 5 premios adicionales), comparando Escenario A (**$200**, meta neta $500), Escenario B (**$250**, meta neta $450) y Escenario C (**$90** blindado con 5 auspiciantes locales).
  - Simulador financiero interactivo (50 a 700 tablas), embudo de 3 anillos, estrategia de combos ($3 / $5), estructura de 5 roles y calendario semanal lunes–viernes.

## [1.10.2] - 2026-12-22
### Mejorado
- Actualización estratégica de `docs/presentacion-bingo-lasalle.html` (ahora **11 diapositivas**):
  - Regla explícita de **pago en efectivo equivalente** cuando el ganador sea una persona externa al colegio.
  - Comparativa directa entre **Escenario A ($200 · Mayor $90 · 6 premios — recomendado)** vs. **Escenario B ($200 · Mayor $50 · 12 premios desde $3)** con veredicto comercial y simulador actualizado (4 escenarios incluyendo $250 y $90 con auspiciantes).
  - Nueva **Diapositiva 5** sobre comunicación delicada y ética del destino de fondos (institución fiscomisional con aporte familiar): enfocado en el **Plan de Trabajo del Comité de Padres** y proyectos complementarios aprobados en Asamblea, aclarando que no reemplaza obligaciones administrativas del plantel.

## [1.10.3] - 2026-12-22
### Agregado
- **Dos flyers publicitarios oficiales de alta resolución** con escudo real de la U.E.F. Hermano Miguel "La Salle" — Tulcán, fondos editoriales propios sin texto basura, regla de efectivo para externos y mención ética al Plan de Trabajo del Comité de Padres:
  - `assets/images/flyer-vertical-9x16-lasalle.png` (**1080×1920** para Estados de WhatsApp, TikTok e Historias).
  - `assets/images/flyer-cuadrado-1x1-lasalle.png` (**1080×1080** para Feed Facebook, Instagram y grupos de WhatsApp, destacando Combos `$1 / $3 / $5`).
  - Fondos base limpios (`assets/images/flyer-fondo-vertical.jpg` y `assets/images/flyer-fondo-cuadrado.jpg`).
- **Estudio editable de flyers** (`docs/flyers-bingo-lasalle.html`) para personalizar número de WhatsApp, fecha y escenario de premios (`$200 Mayor $90`, `$200 Mayor $50 / 12 premios`, `$250`) y descargar en PNG desde `localhost:8080` o GitHub Pages.

## [1.11.0] - 2026-12-22
### Agregado
- **Comisiones automáticas (%) para puestos de venta en Tulcán y cantones de Carchi**:
  - Módulo **Vendedores** (`js/views/sellers.view.js`) ampliado con tipos de responsable (*Restaurante / Local aliado*, *Papelería / Tienda*, *Promotor cantón Carchi*), campo **% de comisión** con botones rápidos (`0%`, `10%`, `15%`), editor rápido de comisión, cálculo automático en arqueo (**Vendido bruto − Comisión = Neto a entregar a Tesorería**) y exportación CSV completa.
  - **Punto de Venta** (`js/views/pos.view.js` y `services/storage.service.js`) ahora muestra la comisión y el neto del Comité en tiempo real al seleccionar un vendedor comisionista e incluye ambas columnas en el CSV de ventas.
- **Integración completa de backend en la nube (Cloudflare Workers + Durable Objects + D1 + Supabase SQL)**:
  - Esquemas `backend/cloudflare-worker/schema-d1.sql` y `backend/supabase/schema.sql` actualizados con `sellers`, `settlements`, `audit_logs`, comisiones, cursos, canal físico/virtual, anulaciones auditables y bolillas manuales.
  - Durable Object (`bingo-room-do.js`) con acciones `mark`, `unmark`, `undo`, `round`, `draw` y `reset`.
  - Worker API (`index.js`) con autenticación por **3 roles** (`ADMIN_API_KEY`, `TREASURER_API_KEY`, `SELLER_API_KEY`), cálculo autoritativo de comisiones en servidor, verificación pública segura (`/api/rooms/:room/verify/:card`), endpoints `/api/sellers`, `/api/sales`, `/api/sales/:id/status`, `/api/settlements` y `/api/audit`.
  - Cliente real `services/cloud-adapter.service.js` con clave temporal de operador almacenada **solo en `sessionStorage`** (nunca en código ni `localStorage`) y controles completos en **Configuración**.

## [1.11.1] - 2026-12-22
### Agregado
- **Estudio generador de video promocional (15s y 30s)** en formato vertical `9:16` (`1080×1920`, 30 fps): `docs/video-promo-bingo-lasalle.html`.
  - Animaciones *motion graphics* sobre `<canvas>` usando el escudo oficial de La Salle Tulcán, los fondos editoriales del proyecto, contador animado (`$90` o `$50`), barras de premios, combos `$1 / $3 / $5`, regla de efectivo para externos y Plan de Trabajo del Comité de Padres.
  - Música alegre libre de derechos sintetizada con `Web Audio API` (opcional) y grabación/descarga real en `.mp4` / `.webm` mediante `MediaRecorder` desde `localhost:8080` o GitHub Pages.

## [1.11.2] - 2026-12-22
### Mejorado
- Renovación completa de animación y música en `docs/video-promo-bingo-lasalle.html`:
  - Bolillas de bingo `B-7 / I-24 / N-41 / G-56 / O-72` flotando y botando al ritmo musical, rayos dorados giratorios, confeti animado, transiciones elásticas (*easeOutBack*), efecto destello (*shimmer*) en botones/premios y ecualizador reactivo.
  - Nuevo motor musical alegre en Do mayor (bombo suave, shaker, bajo cálido, acordes tipo marimba, melodía feliz, *whoosh* y campanita de premio) con selector: **Pop Alegre (120 BPM)**, **Fiesta Suave (128 BPM)**, **Solo efectos** o **Silencio**, además de carga opcional de audio propio **MP3/WAV sin copyright**.

## [1.11.3] - 2026-12-22
### Cambiado
- **Corrección institucional:** actualizado de *"Fiscomisional"* a **"U.E. Particular (Privada) Hermano Miguel 'La Salle'"** en `config/app.config.js`, `data/tenant-presets.js` y la presentación ejecutiva.
- **Presentación comercial resumida y ejecutiva** (`docs/presentacion-bingo-lasalle.html`, reducida de 11 a **7 diapositivas** entendibles en 5 minutos):
  - Vigencia explícita **solo período lectivo 2026–2027 (1 año)** y destino transparente desde **cuenta bancaria legal** (*apoyo en uniformes, infraestructura complementaria y Plan de Trabajo*).
  - Segmentos diferenciados (**Inicial/EGB**, **Bachillerato** y **externos de Tulcán/Carchi**).
  - **Convenios formales + sistema de "Recargas" prepago** para restaurantes/papelerías/cantones (evitar vendedores desconocidos) con porcentajes claros (`0%`, `10%`, `15%` + bono).
  - **Recuperación fácil de tabla perdida** + **5 candados anti-fraude** + **6 mejoras técnicas propuestas** para el equipo de desarrollo.

## [1.12.0] - 2026-12-22
### Agregado
- **Escalera progresiva transparente de combos** (`$1.00` base oficial, `$5 → 5+1 BONUS`, `$10 → 10+3 BONUS`, `$20 → 20+7 BONUS`):
  - Las tablas **`BONUS`** se etiquetan en grande y en color dorado **`BONUS — SOLO QUINAS (NO PARTICIPA POR $90)`** (`js/ui-helpers.js`) y el **Panel de Locutor / `registerWinner`** bloquean que una tabla `BONUS` pueda ganar el Premio Mayor (`$90`).
  - Botones rápidos de combos y cálculo automático en **Punto de Venta** (`js/views/pos.view.js`, `services/payment.service.js`).
- **Mascota de Reintegro rotativa exacta (5% — \$0 salida de efectivo)** (`data/mascots.js`):
  - 20 animales distintos asignados en ciclo rotativo (`índice % 20`), garantizando distribución exacta (imposible que salgan 200 caballos en 200 tablas).
  - Sorteo CSPRNG (`crypto.getRandomValues`) desde **Panel de Locutor** con premio de **1 tabla BONUS (solo quinas) para el próximo viernes o \$1 crédito en nueva compra**.
- **Centro de Notificaciones Gratuitas WhatsApp (\$0/mes) con cumplimiento LOPDP** (`services/notification.service.js`, `js/views/caller.view.js`):
  - **Aviso de INICIO** para Grupo/Canal WA.
  - **Aviso de RESULTADOS protegido LOPDP** (solo primer nombre + inicial, código y premio/mascota; sin teléfonos ni cédulas).
  - **Cola privada `wa.me` por comprador** para avisar a cada jugador si ganó premio, ganó reintegro por mascota o agradecer su participación.
- **Actualizados** `config/app.config.js` (`$1.00` / 6 rondas = `$200`), `services/storage.service.js` (`v4`), `sw.js` (`v4`), `docs/presentacion-bingo-lasalle.html`, `docs/flyers-bingo-lasalle.html` y `docs/video-promo-bingo-lasalle.html`.
- Regenerados los dos PNG oficiales (`assets/images/flyer-vertical-9x16-lasalle.png` y `assets/images/flyer-cuadrado-1x1-lasalle.png`) con **U.E. Particular “La Salle” (2026–2027)**, combos `5+1 / 10+3 / 20+7 BONUS (solo quinas)`, **Mascota de Reintegro rotativa (5%)** y **avisos gratis WhatsApp**.

## [1.13.0] - 2026-12-22
### Cambiado
- **Propuesta 2 aplicada en todo el sistema (`18 premios = $200.00 USD exactos` en 2 tandas corridas):**
  - **Tanda 1 (9 premios):** 5 Quinas rápidas (`$5` c/u = `$25`) + 4 Esquinas #1 (`$5`) + Cruz Central (`$10`) + Letra X (`$10`) + Letra L (`$10`).
  - **Tanda 2 (9 premios):** 5 Quinas rápidas (`$5` c/u = `$25`) + 4 Esquinas #2 (`$5`) + Marco Externo (`$10`) + Consuelo 2 Líneas (`$10`) + **Premio Mayor Tabla Completa (`$90` colegiatura o efectivo externos)**.
  - Tablas **`BONUS`** ajustadas a `bonusAllowedPatterns: ['quina-linea', 'linea-90']` (únicamente quinas de `$5`).
  - Actualizados `config/app.config.js`, `services/storage.service.js` (`v5`), `sw.js` (`v5`), presentación de 7 diapositivas, flyers HTML/PNG y video promocional.

## [1.13.1] - 2026-12-22
### Agregado
- **Nueva presentación completa para el Comité de Padres de Familia** (`docs/presentacion-completa-comite-lasalle.html`, 10 diapositivas imprimibles en PDF 16:9):
  - Explica los **8 módulos reales del sistema** en lenguaje sencillo (Inicio, Ventas, Vendedores, Imprimir PDF, Locutor, Jugador, Pantalla TV y Configuración + enlaces por rol).
  - Detalla **18 premios (`$200`) en 2 tandas**, **Mascota de Reintegro rotativa (5%)**, **combos `5+1 / 10+3 / 20+7`**, **tabla completa de referidos, comisiones (`0/10/15%`), beneficios por curso (`10%` sobre meta) y bono `$5`**.
  - Incluye **simulador financiero interactivo** (`100–1.500` tablas con `%` de comisión promedio y equilibrio real), plan de expansión (**Tulcán, Carchi, Tierra/Aire/Redes**), avisos gratis WhatsApp (**LOPDP**), estado honesto de seguridad actual vs. siguiente fase nube y checklist de aprobación 2026–2027.

## [1.14.0] - 2026-12-22
### Seguridad y Correcciones (Auditoría Playwright QA + 400 Tablas / 8 Locales Carchi)
- **Prevención de CSV Formula Injection (OWASP):** agregados `sanitizeCsvCell` y `escapeCsvCell` en `services/storage.service.js` y aplicados en `exportSalesCsv`, `exportAuditReportCsv` y `exportPrintBatchCsv` (neutraliza fórmulas `=`, `+`, `-`, `@`, `\t`, `\r` preservando números negativos legítimos).
- **Sanitización de URLs en `h()` (`js/ui-helpers.js`):** bloqueo defensivo de esquemas peligrosos (`javascript:`, `vbscript:`, `data:text/html`) en `href`, `src`, `formaction` y `xlink:href`.
- **Integridad de enlaces compartibles y tablas `BONUS`:**
  - `buildShareableCardUrl`, `buildShareableBundleUrl`, `reconstructCardFromParams` y `hydrateFromUrl` ahora conservan `cardType` (`oficial`/`bonus`) y `mascotId` en el enlace de WhatsApp.
  - `scanCardsStatus` excluye tablas `BONUS` del radar de ganadores de Locutor en rondas no permitidas; `player.view.js` y `claimBingoFromPlayer` deshabilitan y bloquean reclamos de tablas `BONUS` fuera de quinas.
  - Etiqueta de pie de tabla `BONUS` generalizada (`NO PARTICIPA POR PREMIO MAYOR`).
- **Blindaje autoritativo del backend (`backend/cloudflare-worker/src/index.js`, `schema-d1.sql`, `supabase/schema.sql`):**
  - Corregido `syncSaleToCloud` para enviar `officialQty` (sin sumar `BONUS`), `bonusQty`, `externalTxRef` y datos de `cardType`/`mascot`.
  - Validación en servidor de precio mínimo (`amount >= quantity * card_price`, HTTP `422`), cupo máximo `max_total_cards` (HTTP `409`) y comprobante bancario único `external_tx_ref` (HTTP `409`), más tope de cartones por venta.
  - Alineadas columnas `official_qty`, `bonus_qty`, `card_type`, `mascot_id`, `mascot_name`, `mascot_emoji` y `prepaid_balance` en D1 y Supabase; `/api/rooms/:room/verify/:card` retorna `cardType` y mascota.
- **Corrección visual en vista compacta (`css/components.css`, `css/layout.css`):** `minmax(0, 1fr)` en `.bingo-grid-75`, `min-width: 0` en `.bingo-cell` y ajuste de `LIBRE` para evitar recorte de la columna `O` en tarjetas compactas (`scrollW === clientW`).
- **Límite de notificaciones (`showToast`):** máximo 3 avisos simultáneos en pantalla durante ventas rápidas.
- **Cupo de lote impreso (`registerPrintBatchAsSales`):** contabiliza solo tablas oficiales frente a `maxTotalCards`.
### Agregado
- **Comprobante bancario único anti-duplicado (`externalTxRef`)** en Punto de Venta (`js/views/pos.view.js` y `js/main.js`).
- **Recuperación de tablas (`Recuperar tabla`)** en Vista Jugador por código `LST-XXXXXX` o últimos 4 dígitos del teléfono en la sesión local (sin exponer teléfonos).
- **Recargas prepagadas opcionales (`+ Recarga`)** en **Vendedores** con descuento automático del neto tras comisión y registro en la bitácora de auditoría (`RECARGA_VENDEDOR`, `RECARGA_DESCONTADA`).

## [1.15.0] - 2026-12-22
### Agregado (Control de Acceso, Login para Vendedores, CRUDs Completos y Auditoría Forense)
- **Autenticación real con `PBKDF2-SHA256` (`services/auth.service.js`):**
  - Hash criptográfico con salt único (`100 000` iteraciones), comparación en tiempo constante, bloqueo automático tras **5 intentos fallidos** (5 min) y sesión efímera en `sessionStorage` (12 h).
  - Cero contraseñas maestras ni usuarios ficticios precargados: pantalla inicial **Configurar Administrador Inicial** (`js/views/login.view.js`) para crear la primera cuenta real.
  - Acceso público de jugadores (`?vista=jugador`, `?tablas=...`, `?codigo=...`, Pantalla TV pública) intacto sin fricción.
- **Roles y permisos (RBAC):** `admin` (acceso total), `tesoreria` (Inicio, Ventas, Vendedores, Imprimir PDF, TV), `locutor` (Inicio, Locutor, TV) y `vendedor` (solo sus ventas con selector de local bloqueado y Pantalla TV). Indicador de sesión activa y botón **`Salir`** en cabecera.
- **Nueva pestaña `Usuarios` (`js/views/users.view.js`):** CRUD completo (crear, editar, restablecer contraseña con desbloqueo, archivar/eliminar lógico con motivo y reactivar), protección contra eliminar el último `admin` o a sí mismo, y **Historial Forense** filtrable por usuario, menú, tipo de acción y texto con exportación CSV (`exportFullAuditCsv`).
- **CRUDs completos con auditoría antes → después (cero borrado físico):**
  - **Ventas (`js/views/pos.view.js`):** crear, **editar** (nombre, curso, teléfono, medio, comprobante, vendedor), cambiar estado, anular con motivo/autorizador prellenado y reactivar (solo admin).
  - **Vendedores (`js/views/sellers.view.js`):** crear, **editar** todos los campos, recarga prepagada, % comisión, suspender/reactivar, **eliminar lógico (archivar)** con motivo y toggle `Mostrar archivados`.
  - **Entregas / Arqueos (`settlements`):** crear, **editar** y **anular** con motivo (se excluyen del total entregado sin borrarse del historial).
- **Auditoría forense ampliada (`services/storage.service.js`):** cada evento registra `fecha/hora`, `userId`, `username`, `userName`, `userRole`, `menu`, `action`, `entityType`, `entityId`, `detail` (antes → después) y `device`; retención ampliada a **1 000 eventos**. Registra `ADMIN_BOOTSTRAP`, `LOGIN_OK`, `LOGIN_FALLIDO`, `LOGIN_BLOQUEADO`, `LOGOUT`, `MENU_INGRESO` y todas las operaciones CRUD.
- **Backend nube actualizado (`backend/cloudflare-worker/src/index.js`, `schema-d1.sql`, `backend/supabase/schema.sql`):**
  - Tablas `users` y `user_sessions` (tokens SHA-256 revocables en D1), columnas forenses en `audit_logs`, soft-delete en `sellers` y estado/anulación en `settlements`.
  - Endpoints `/api/auth/bootstrap`, `/api/auth/login`, `/api/auth/logout`, `/api/auth/me`, `/api/users` (CRUD), `/api/sellers/:id/update|delete`, `/api/sales/:id/update`, `/api/settlements/:id/update|void` y `/api/audit/event`.
### Corregido
- Deshabilitación preventiva de botones durante el cálculo asíncrono `PBKDF2-SHA256` en `login.view.js` y cierre del modal *después* de guardar en `resetUserPassword` (`users.view.js`) para evitar condiciones de carrera.

## [1.16.0] - 2026-12-22
### Agregado (Super Admin Exclusivo, CRUD de Roles, Informes Sellados SHA-256 y Acumulado Seguro)
- **Super Admin exclusivo (`superadmin` — Ronald Ruales):**
  - Única cuenta con acceso total a toda la plataforma (`Roles CRUD`, `Usuarios CRUD`, `Configuración`, `Informes sellados`, `Acumulado`). Ningún otro rol puede editar, suspender, degradar ni archivar al Super Admin.
  - Pantalla inicial **Configurar Super Admin (Acceso Total)** sin contraseñas maestras ni usuarios ficticios incrustados.
- **Catálogo de Roles con CRUD completo (`services/auth.service.js`, `js/views/users.view.js`):**
  - Roles integrados: **`Super Admin`** (protegido), **`Presidente`**, **`Vicepresidente`**, **`Tesorero/a`**, **`Vocal`**, **`Locutor`** y **`Vendedor / Local`**.
  - Crear, editar (nombre, descripción, color, menús y permisos granulares), archivar con motivo (si no tiene usuarios activos asignados) y reactivar roles adicionales (ej. *Secretaria*, *Auditor externo*). Todo auditado (`ROL_CREADO`, `ROL_EDITADO`, `ROL_ELIMINADO`, `ROL_REACTIVADO`).
- **Informes Oficiales Inmodificables con Logos y Sello `SHA-256` (`js/views/reports.view.js`):**
  - Nueva pestaña **`Informes`**: genera documentos imprimibles/PDF (*Pre-Sorteo*, *Acta de Cierre Final*, *Arqueo y Comisiones*, *Auditoría Forense*) con **escudo institucional**, logo opcional del organizador, folio `INF-XXXXXX`, usuario/rol emisor, fecha/hora exacta, 4 líneas de firmas (**Emitió**, **Presidente**, **Tesorero/a**, **Vocal / Veedor**) y **sello criptográfico `SHA-256`**.
  - Almacenamiento estrictamente *append-only* (no editables ni borrables) con botón **`Verificar SHA-256`** para detectar cualquier alteración.
- **Semáforo de Viabilidad y Regla de Acumulado Seguro (`services/finance.service.js`):**
  - Visible en **Inicio**, **Locutor** (antes de empezar el sorteo) e **Informes**: informa en tiempo real si el ingreso neto (tras comisiones + auspiciantes) cubre los premios y muestra la ganancia neta del Comité o el faltante exacto.
  - **3 políticas de Acumulado** si no alcanza (evita pérdidas en Semana 2):
    1. **Pozo Seguro (`tope_2x_seguro`, recomendada):** duplica en Semana 1 (`$200 → $400`), y congela el tope en `2×` en Semana 2.
    2. **Proporcional `70/30`:** reparte `70%` del neto real en premios y garantiza `30%` de capital positivo al Comité.
    3. **Duplicación sin tope:** solo con fondo de auspiciantes confirmado.
  - Historial inmutable de acumulados declarados (`accumulatedHistory`) y registro forense (`ACUMULADO_DECLARADO`, `ACUMULADO_CONFIG`, `ACUMULADO_REINICIADO`).
- **Backend en la nube alineado (`schema-d1.sql`, `supabase/schema.sql`, `src/index.js`):**
  - Nuevas tablas `roles`, `official_reports` y `accumulated_rounds`; rutas `/api/roles`, `/api/reports` y `/api/accumulated`, y mapeo `superadmin` / `presidente` / `vicepresidente` / `tesorero` / `vocal`.

## [1.16.1] - 2026-12-22
### Seguridad y Privacidad (LOPDP Ecuador — Recuperación Exacta y Cédula Cifrada)
- **Nuevo servicio `services/lopdp.service.js`:** validación oficial de **cédula ecuatoriana** (10 dígitos, algoritmo módulo 10), normalización exacta de **celular completo** (`09xxxxxxxx` ↔ `5939xxxxxxxx`), enmascaramiento (`maskPhone`, `maskCedula`) y hash `SHA-256` con sal por sala (`hashBuyerIdentifier`).
- **Recuperación segura sin colisiones (`js/main.js`, `js/views/player.view.js`):** se **eliminó** la búsqueda por últimos 4 dígitos (riesgo de exponer tablas de otra persona). Ahora exige **código exacto (`LST-XXXXXX`)**, **celular completo** o **cédula exacta de 10 dígitos** (comparada por hash `SHA-256`).
- **Cédula opcional en Ventas (`js/views/pos.view.js`):** se valida módulo 10 al registrar y se guarda **únicamente** `buyerIdHash` + `buyerIdMasked` (`******0014`); **nunca** se guarda en texto plano en `localStorage`, CSV, informes ni base de datos.
- **Enmascaramiento LOPDP corregido en vistas públicas y CSV:**
  - `tv.view.js` (Pantalla TV pública) y `dashboard.view.js` ahora muestran **`maskPublicName`** (`"María P."`) en lugar del nombre completo.
  - Tabla de Ventas en `pos.view.js` muestra teléfonos y cédulas enmascaradas (`******4567`, `CI: ******0014`).
  - `exportSalesCsv` en `services/storage.service.js` exporta teléfono y cédula enmascarados.
- **Backend nube (`schema-d1.sql`, `supabase/schema.sql`, `src/index.js`):** columnas `buyer_phone_hash`, `buyer_id_hash`, `buyer_id_masked` y nuevo endpoint público minimalista `POST /api/rooms/:roomCode/recover` (retorna solo código/semilla/tipo/mascota, cero teléfonos ni cédulas).

## [1.17.0] - 2026-12-26
### Agregado (Diccionario Jocoso 1–90 Ecuador con CRUD Completo y Voz `es-EC`)
- **Catálogo tradicional ecuatoriano (`data/ecuador-calls.js`):** 90 frases jocosas completas del `1` al `90`, editables sin tocar código y listas para personalizar o moderar frases picarescas en eventos escolares/familiares.
- **Motor de voz regional mejorado (`services/voice.service.js`):**
  - Priorización automática de voces **`es-EC`** (`Andrea` / `Luis` neuronales gratuitas en Microsoft Edge), con respaldo inteligente `es-CO` / `es-PE` / `es-*`.
  - Velocidad (`rate: 1.05`) y tono alegre (`pitch: 1.1`) configurables, selector manual de voz y botón **`Probar voz (N.º 55)`**.
  - Soporte híbrido opcional para archivos MP3 pregrabados (`./assets/audio/balls/01.mp3..90.mp3`, p. ej. generados gratis con `edge-tts`) con respaldo automático a voz del navegador.
- **CRUD completo en Configuración (`js/views/dictionary-section.js`, `js/views/settings.view.js`, `js/main.js`):**
  - **Agregar / Actualizar**, **Editar** (modal con prueba de audio), **Pausar / Activar**, **Eliminar**, **Restaurar 90 frases**, **Exportar / Importar JSON** y filtros (`1–90`, `1–75`, activas, pausadas, búsqueda por número o texto).
  - Auditoría forense en todas las acciones (`DICCIONARIO_GUARDADO`, `DICCIONARIO_ESTADO`, `DICCIONARIO_ELIMINADO`, `DICCIONARIO_RESTAURADO`, `DICCIONARIO_IMPORTADO`).
- **Visualización en vivo:** la frase jocosa activa se muestra destacada bajo la bolilla en **Panel de Locutor** (`caller.view.js`) y en **Pantalla TV** (`tv.view.js`).

## [1.17.1] - 2026-12-26
### Agregado / Corregido (90 Audios MP3 Reales de Ecuador — `es-EC-AndreaNeural`)
- **Generados los 90 archivos MP3 reales** con voz neuronal oficial de Ecuador (**`es-EC-AndreaNeural`**, `rate=+6%`, `pitch=+4Hz`) en `assets/audio/balls/01.mp3..90.mp3` (**2.51 MB total**), mediante `scripts/generar-audios-ecuador.py` (`edge-tts`).
- **`preferMp3Audio: true` por defecto (`config/app.config.js`):** ahora suena con **acento ecuatoriano real** en **Chrome, Edge, Firefox, Android, iPhone y Smart TV** (sin caer al acento `es-ES` de Windows).
- **Ediciones en vivo (`services/voice.service.js`, `js/main.js`):** si el usuario edita o pausa una frase, se marca `isCustom: true` y se canta en tiempo real con Web Speech (`es-EC` prioritario, `voiceschanged` reactivo y penalización de `es-ES`).
- **MIME `audio/mpeg` agregado en `iniciar-bingo-local.ps1`** y despliegue automático incluido en GitHub Pages (`cp -r assets _site/`).

## [1.17.2] - 2026-12-26
### Cambiado (Frases 100% Ecuador + Voz Masculina `es-EC-LuisNeural`)
- **Adaptadas 4 frases con *vosotros* a español ecuatoriano natural (`data/ecuador-calls.js`):**
  - `46`: *«Cuarenta y seis, ¡ya lo ves!»*
  - `56`: *«Cincuenta y seis, ¡no te canses!»*
  - `76`: *«Setenta y seis, ¡no me pises!»*
  - `86`: *«Ochenta y seis, ¡ya verás!»*
- **Regenerados los 90 MP3** en `assets/audio/balls/01.mp3..90.mp3` con voz masculina ecuatoriana **`es-EC-LuisNeural`** (`rate=+6%`, `pitch=+4Hz`, **2.78 MB total**).
- Actualizada etiqueta de estado en `js/views/dictionary-section.js`.

## [1.17.3] - 2026-12-26
### Corregido (Activación Automática de los 90 MP3 `es-EC-LuisNeural` y Caché `v6`)
- **Causa exacta detectada en captura del usuario:** el `localStorage` anterior conservaba `voiceRate: 0.95`, `jocosoEnabled: false` y `preferMp3Audio: false`, además de `sw.js` en `v5` cacheando JS previo; al desmarcar *Cantar con frases jocosas* o no pulsar *Guardar voz*, el sistema caía al acento `es-ES` de Windows.
- **Solución definitiva:**
  - **Migración única `voiceConfigVersion: 2` (`js/main.js`, `config/app.config.js`):** actualiza automáticamente navegadores con ajustes antiguos a `preferMp3Audio: true`, `jocosoEnabled: true`, `voiceRate: 1.05`, `voicePitch: 1.1`.
  - **Auto-guardado inmediato** en `js/views/dictionary-section.js` al marcar/desmarcar *Cantar con frases jocosas* o *Preferir MP3 locales*, más aviso visible si se desactiva el modo jocoso y `onFallback` transparente si algún MP3 fallara.
  - **Caché del Service Worker subida a `bingo-virtual-pro-v6`** (`sw.js`) para obligar a recargar los módulos actualizados.
  - URL absoluta resuelta con `new URL('./assets/audio/balls/XX.mp3', window.location.href)` en `services/voice.service.js`.

## [1.17.4] - 2026-12-28
### Corregido (Eliminación Total de Voces `es-ES` — Solo Ecuador `es-EC` + Fix TDZ)
- **Eliminadas al 100% todas las voces de España (`es-ES`) y otros países (`services/voice.service.js`):**
  - `getAvailableEcuadorVoices()` / `getAvailableSpanishVoices()` y `pickBestEcuadorVoice()` devuelven **únicamente voces `es-EC`**.
  - `speakAnnouncement()` y `speakBall()` **jamás** hacen respaldo a voces `es-ES` (si no hay voz `es-EC` en el navegador para frases editadas, avisa sin reproducir acento español).
- **Corregido error TDZ en `js/views/dictionary-section.js`:** `mp3Chk` se declaraba después de `voiceBadge`, provocando un `ReferenceError` en tiempo de ejecución; ahora todos los controles se declaran antes del badge.
- **Migración `voiceConfigVersion: 3` (`config/app.config.js`, `js/main.js`) y caché SW `bingo-virtual-pro-v7` (`sw.js`):** reactiva automáticamente los 90 MP3 `es-EC-LuisNeural`, limpia `voiceURI` previo y fuerza la descarga del JS nuevo.

## [1.17.5] - 2026-12-28
### Agregado (Selector Dual de Locutores de Ecuador: **Luis** y **Andrea**)
- **90 audios MP3 adicionales de `es-EC-AndreaNeural`** (femenina, `2.51 MB` total, 0 vacíos) en `assets/audio/balls/andrea/01.mp3..90.mp3`, coexistiendo con los 90 de **`es-EC-LuisNeural`** (`assets/audio/balls/01.mp3..90.mp3`).
- **Selector directo `Luis (EC)` / `Andrea (EC)`** tanto en **`Configuración → Diccionario Jocoso`** (con badge en vivo **`Hablando: Luis (es-EC)` / `Hablando: Andrea (es-EC)`**) como en el **`Panel de Locutor`**.
- **Parámetro `--out-dir`** agregado a `scripts/generar-audios-ecuador.py` y caché SW subida a `bingo-virtual-pro-v8`.

## [1.18.0] - 2026-12-28
### Seguridad Integral (Blindaje Cibernético, Anti-Robo, CSP, Rate Limit y LOPDP)
- **Cabeceras de seguridad estrictas (`_headers` para Cloudflare Pages y `<meta CSP>` en `index.html`):** `Content-Security-Policy`, `X-Frame-Options: DENY`, `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy` y `Cross-Origin-Opener-Policy`.
- **Cloudflare Worker blindado (`backend/cloudflare-worker/src/index.js`):**
  - Cabeceras estrictas en todas las respuestas API (`CSP: default-src 'none'`, `X-Frame-Options: DENY`, `HSTS`, `Cache-Control: no-store`).
  - Límite de tamaño de payload (`64 KB` → HTTP `413`).
  - **Rate limiting por IP** en `/api/auth/login` (`12 / 15 min`), `/api/auth/bootstrap` y `/api/rooms/:room/recover` (`20 / 15 min`) → HTTP `429` + `Retry-After`.
- **CI automático de seguridad (`.github/workflows/security-scan.yml`):** escanea secretos, `innerHTML`, `eval`, `Math.random` y archivos `.env`/`.db` en cada push.
- **`.gitignore` endurecido:** bloquea `*.sqlite*`, `*.db`, `*.bak`, `*.p12`, `*.pfx`, `respaldo-bingo-*.json`, `ventas-bingo-*.csv`, `auditoria-*.csv` y `_site/`.
- **GitHub Pages minimizado (`.github/workflows/pages.yml`):** copia `_headers` y únicamente `docs/POLITICA_PRIVACIDAD_LOPDP.md` (no publica guías internas).
- **Documentación legal y de migración:** creados `docs/POLITICA_PRIVACIDAD_LOPDP.md` (enlazado en pie de página) y `docs/BLINDAJE_Y_MIGRACION_CLOUDFLARE.md` (paso a paso para pasar el repo a **Private** + **Cloudflare Pages** + **Workers/D1/DO**).
