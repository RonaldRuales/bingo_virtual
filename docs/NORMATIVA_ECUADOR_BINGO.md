# Normativa, Permisos y Flujo Operativo en Ecuador — Bingo Virtual Solidario

> **Aviso importante:** Este documento es una **guía técnica y normativa orientativa** basada en fuentes oficiales públicas consultadas en diciembre de 2026. Antes de iniciar la venta de tablas al público, el Comité de Padres de Familia o la institución arrendataria debe validar los requisitos exactos en la **Intendencia General de Policía de Carchi**, el **GAD Municipal de Tulcán** y con su asesor contable/legal.

---

## 1. Normativa y Permisos en Ecuador

### A. Autorización de rifas, sorteos y bingos (Ministerio de Gobierno / Intendencia)
- Regido por la **Ley de Ventas por Sorteo**, su reglamento y los acuerdos ministeriales del **Ministerio de Gobierno**.
- En la provincia de Carchi, la gestión y verificación local se realiza ante la **Gobernación / Intendencia General de Policía de Carchi** (en Tulcán), con al menos **15 a 30 días de anticipación** para trámites presenciales o eventos públicos.
- Requisitos habituales:
  - Solicitud formal dirigida a la Gobernadora/Gobernador o Intendente General de Policía.
  - Cédula y papeleta de votación del representante u organizador (si es persona jurídica, nombramiento y estatutos).
  - **Reglamento del bingo / sorteo**: fecha y hora (ej. viernes 19:00), valor de la tabla, mecánica (quina, tabla completa, política de empates/puestos) y lista de premios.
  - **Respaldo de los premios**: facturas de compra o cartas notariadas de donación que acrediten origen lícito y que los bienes son nuevos.
  - Muestra/modelo de la tabla/boleto digital o impreso (con código único verificable, p. ej. `LST-XXXXXX`).
  - *Nota:* En Ecuador los juegos de azar privados que entreguen dinero en efectivo puro están fuertemente restringidos; verifique si los premios deben ser en especie (bienes/canastas/electrodomésticos) o si aplica una excepción benéfica.

### B. Permiso municipal (GAD Municipal de Tulcán)
- Si el sorteo o la entrega presencial se realiza en un local, coliseo o espacio público, el **GAD Municipal de Tulcán** regula uso de suelo, tasas municipales y ocupación de espacios públicos.
- Para eventos presenciales con concentración de personas también suele exigirse **Plan de Contingencia** (Gestión de Riesgos) y visto bueno del **Cuerpo de Bomberos**.

### C. Normativa educativa para Comités de Padres de Familia (Ministerio de Educación)
- Regido por el **Acuerdo Ministerial Nro. MINEDUC-MINEDUC-2023-00075-A** (y su antecedente `MINEDUC-ME-2016-00077-A`):
  - Las contribuciones y la participación en bingos, rifas o kermeses **son estrictamente voluntarias**.
  - **Prohibido** exigir cuotas obligatorias, condicionar matrícula, entrega de notas o participación estudiantil a la compra de tablas.
  - **Prohibido** aplicar sanciones o discriminación a familias que no participen.
  - **Rendición de cuentas obligatoria** ante la Asamblea de Padres de Familia y las autoridades del plantel sobre todo lo recaudado y gastado.

### D. Impuestos y SRI (Ley de Régimen Tributario Interno — LRTI)
- **Impuesto único del 15% sobre premios:** Aplica a los beneficiarios de premios de rifas, sorteos y similares cuando el valor del premio **sobrepase una fracción básica desgravada** de Impuesto a la Renta de personas naturales (los premios menores a ese umbral no pagan el 15%).
- Cuando supera el umbral, el organizador actúa como **agente de retención** (declara y paga ese 15% al SRI).
- Se recomienda mantener registro claro de ventas (CSV exportable de la app), comprobantes y acta de entrega de premios firmada por los ganadores.

### E. Protección de Datos Personales (LOPDP Ecuador)
- Al recopilar nombre y número de WhatsApp del comprador:
  - Solicitar **consentimiento explícito** (casilla incluida en el formulario de **Ventas**).
  - Usar el número **exclusivamente** para entregar la tabla/código, avisar el inicio del juego y notificar si ganó.
  - No publicar números de teléfono ni cédulas completas en pantallas públicas ni en la Pantalla TV.
  - Eliminar o anonimizar los datos de contacto una vez concluido el evento y la rendición de cuentas.

---

## 2. Horario Operativo Solicitado

- **Ventas:** **Lunes a Viernes** (cierre sugerido viernes 18:00, hora `America/Guayaquil` UTC-5).
- **Sorteo en vivo:** **Viernes 19:00 (7:00 PM, hora Ecuador)**.
- Este calendario ya está integrado en `config/app.config.js` y `services/schedule.service.js`, con indicador de estado (**Ventas abiertas / cerradas**) y cuenta regresiva en vivo en **Inicio** y **Ventas**.

---

## 3. Cómo lograr que le llegue la tabla, el inicio del juego y si ganó a **WhatsApp** (incluso si NO está conectado)

Existen **2 rutas oficiales** (no se recomiendan bots no oficiales porque bloquean el número):

### Ruta A — 100% Automática a WhatsApp (WhatsApp Cloud API oficial de Meta)
El código seguro **ya quedó preparado** en `backend/cloudflare-worker/src/index.js` (`sendWhatsAppCloudTemplate`).
- **Costo oficial de Meta para Ecuador (`+593`, nivel *Rest of Latin America*):**
  - Plantilla **Utility** (confirmación de pago + tabla, aviso de inicio y aviso de ganador): **\$0.0113 USD por mensaje entregado**.
  - Ejemplo real para **100 compradores** (3 mensajes cada uno: tabla + inicio + resultado): `300 × $0.0113 ≈ $3.39 USD` por evento.
  - Además, Meta otorga **1.000 mensajes de servicio gratis/mes** para responder dentro de la ventana de 24 h cuando el comprador te escribe primero.
- **Requisitos para activarla:**
  1. Cuenta en **Meta Business Suite / developers.facebook.com** con un número dedicado para WhatsApp Cloud API.
  2. Crear y aprobar 3 plantillas *Utility* en español:
     - `confirmacion_tabla_bingo` — variables: `{{1}}` nombre, `{{2}}` código(s) de tabla, `{{3}}` enlace único.
     - `inicio_juego_bingo` — variables: `{{1}}` evento/sala, `{{2}}` hora/enlace en vivo.
     - `ganador_bingo` — variables: `{{1}}` nombre, `{{2}}` código ganador, `{{3}}` premio/patrón.
  3. Guardar `WHATSAPP_CLOUD_TOKEN` y `WHATSAPP_PHONE_NUMBER_ID` como **secretos en Cloudflare Worker** (nunca en el frontend).

### Ruta B — \$0/mes (sin Meta Business API)
- **Al confirmar cada pago (lunes a viernes):** clic en **WhatsApp** en **Ventas** → envía al instante su tabla y código (`LST-XXXXXX`) con su enlace único.
- **Aviso de inicio viernes 19:00 y ganadores (aunque no estén en la web):**
  1. **Grupo o Canal de WhatsApp** del Comité de Padres usando el botón **"Copiar aviso grupo WA"** en **Locutor**.
  2. **Notificaciones Web Push (PWA instalada)** o **Correo (Resend: 3.000/mes gratis / Brevo: 300/día gratis)**.
  3. **Alertas al organizador:** `ntfy.sh` (app gratuita).
