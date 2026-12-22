# Guía de Despliegue Gratuito en la Nube y Activación de Notificaciones

Esta guía explica cómo publicar **Bingo Virtual Pro** en la nube con costo **\$0**, conectar sincronización en tiempo real y activar notificaciones reales.

---

## Opción 1: Despliegue Rápido Solo Frontend (2 minutos — Gratis)

Si solo necesitas publicar la interfaz web para jugar en una pantalla compartida (Zoom/Meet/YouTube Live) y vender cartones vía WhatsApp:

### A. Cloudflare Pages (Recomendado)
1. Sube esta carpeta a un repositorio nuevo en tu GitHub (por ejemplo `bingo-virtual`).
2. Entra a [dash.cloudflare.com](https://dash.cloudflare.com) -> **Workers & Pages** -> **Create** -> **Pages** -> **Connect to Git**.
3. Selecciona el repositorio `bingo-virtual`:
   - **Framework preset:** `None`
   - **Build command:** *(dejar vacío)*
   - **Build output directory:** `/`
4. Haz clic en **Save and Deploy**. Obtendrás una URL HTTPS gratuita `https://bingo-virtual.pages.dev`.

### B. GitHub Pages
1. En tu repositorio de GitHub: **Settings** -> **Pages** -> **Source: Deploy from a branch** -> `main` / `/ (root)`.
2. Guarda y espera 1 minuto para acceder a `https://<tu-usuario>.github.io/bingo-virtual/`.

---

## Opción 2: Backend Autoritativo en Tiempo Real (Cloudflare Workers + Durable Objects + D1)

Incluye el código listo en `backend/cloudflare-worker/`:
- Requiere instalar **Node.js LTS** en tu equipo (o usar GitHub Actions).
- Pasos:
  ```bash
  cd backend/cloudflare-worker
  npm install -g wrangler
  wrangler login
  wrangler d1 create bingo_virtual_db
  # Copia el database_id generado dentro de wrangler.toml
  wrangler d1 execute bingo_virtual_db --remote --file=./schema-d1.sql
  # Configura secretos (NUNCA en el código fuente):
  wrangler secret put ADMIN_API_KEY
  wrangler secret put TELEGRAM_BOT_TOKEN
  wrangler secret put TELEGRAM_CHAT_ID
  wrangler secret put RESEND_API_KEY
  wrangler secret put NTFY_TOPIC
  wrangler deploy
  ```
- Luego, en la app web -> pestaña **Configuración** -> sección **Conexión a la Nube**, pega la URL de tu Worker (`https://bingo-virtual-api.<tu-subdominio>.workers.dev`).

---

## Opción 3: Backend Visual con Supabase (Sin Wrangler)

1. Crea una cuenta gratuita en [supabase.com](https://supabase.com) y un nuevo proyecto.
2. Ve a **SQL Editor** y ejecuta el contenido completo de `backend/supabase/schema.sql`.
3. Copia tu `Project URL` y tu clave pública `anon key` (nunca uses `service_role` en el navegador).
4. En la app web -> **Configuración** -> **Conexión a la Nube**, ingresa ambos valores.
5. **Nota importante Free Tier:** Supabase pausa proyectos tras 7 días sin actividad. Reactívalo en el panel antes de tu evento.

---

## Activación de Notificaciones Gratuitas

### 1. WhatsApp (Listo inmediatamente)
No requiere tokens. En **Configuración** define tu número con código de país (ej. `593991234567`). Cada venta genera un botón **Enviar cartón por WhatsApp** con el código verificable, enlace directo del jugador y detalle de pago.

### 2. ntfy.sh (Push instantáneo al celular en 1 minuto)
1. Instala la app gratuita **ntfy** (Android/iOS) o abre [ntfy.sh](https://ntfy.sh).
2. Suscríbete a un nombre de tópico único y difícil de adivinar (ej. `mi-bingo-sala-8f42a9c`).
3. En el Worker (secreto `NTFY_TOPIC`) o en la configuración de tu sesión local, guarda ese tópico.
4. *Seguridad:* Nunca uses el tópico para enviar datos personales sensibles (cédulas o correos), solo alertas operativas como `"Nueva venta #BNG-1042 ($2.00)"` o `"BINGO cantado en cartón BNG-1042"`.

### 3. Telegram Bot API (100% gratis)
1. Habla con `@BotFather` en Telegram y ejecuta `/newbot`.
2. Guarda el `TELEGRAM_BOT_TOKEN` **únicamente en el backend** (Cloudflare Secret o Edge Function).
3. Escribe un mensaje a tu bot (o agrégalo a un grupo) y obtén tu `TELEGRAM_CHAT_ID`.
4. Configura ambos valores como secretos en el Worker.

### 4. Resend o Brevo (Correo electrónico)
- **Resend:** 3.000 correos/mes (100/día). Verifica tu dominio y guarda `RESEND_API_KEY` en el servidor.
- **Brevo:** 300 correos/día. Útil para envíos de convocatoria más amplios.

---

## Activación de Pagos Ecuador (PayPhone / Nuvei)

Edita `config/payments.config.js` **solo con credenciales públicas o enlaces de cobro**:
- **PayPhone:** Pega tu `paymentLink` oficial de comercio o `storeId` + `publicToken` de aplicación web.
- **Nuvei:** Pega tu `linkToPayUrl` oficial o apunta `checkoutBackendUrl` a tu endpoint seguro en backend que genere el `auth_token` con `App Key` privada.
- **Advertencia:** Jamás coloques `App Key`, `Secret Key` ni contraseñas en archivos del navegador.
