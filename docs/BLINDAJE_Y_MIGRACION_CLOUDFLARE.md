# Guía de Blindaje Cibernético, Propiedad Intelectual y Migración a Cloudflare (Gratis)

## 1. Diagnóstico honesto: ¿Qué se puede y qué NO se puede ocultar?
- **Repositorio público en GitHub (RIESGO REAL):** mientras el repositorio `RonaldRuales/bingo_virtual` esté **Público**, cualquiera puede descargar el **código completo**, el **backend Worker**, los **esquemas SQL**, las **presentaciones internas** y los **180 MP3** con un clic (`Download ZIP` / `git clone`).
- **Frontend en el navegador:** todo sitio web (HTML/CSS/JS) se descarga al navegador del usuario para ejecutarse; bloquear el clic derecho **no** es seguridad real.
- **Cómo se blinda de verdad un sistema profesional:**
  1. **Poner el repositorio de GitHub en `Private`** (gratis, ilimitado).
  2. **Publicar el frontend en Cloudflare Pages** (gratis, se conecta a repos **privados**, incluye HTTPS, DDoS, WAF y cabeceras `_headers`).
  3. **Mover toda la lógica crítica a Cloudflare Workers + D1 + Durable Objects** (el bolillero `crypto.getRandomValues`, las ventas, precios, comisiones, login y auditoría corren en el servidor con secretos cifrados).

## 2. Paso 1 — Bloquear el código en GitHub (2 minutos, \$0)
1. Abre `https://github.com/RonaldRuales/bingo_virtual/settings`
2. Baja hasta **Danger Zone → Change repository visibility → Change to private**.
3. Confirma escribiendo el nombre del repositorio.
   - **Resultado:** nadie podrá ver ni descargar tu código fuente, `backend/`, `docs/` ni `scripts/`.
   - *Nota:* GitHub Pages gratuito deja de publicar cuando el repo pasa a privado; por eso el Paso 2 usa **Cloudflare Pages** (gratis y mejor protegido).

## 3. Paso 2 — Publicar el frontend blindado en Cloudflare Pages (\$0/mes)
1. Crea cuenta gratuita en https://dash.cloudflare.com/
2. Ve a **Workers & Pages → Create → Pages → Connect to Git**.
3. Autoriza tu cuenta de GitHub y elige el repositorio privado **`bingo_virtual`**, rama **`main`**.
4. Configuración de compilación:
   - Framework preset: **`None`**
   - Build command: *(vacío)*
   - Build output directory: **`/`** (o crea un paso que publique solo archivos públicos; nunca incluyas `backend/` ni `docs/` internos como rutas vinculadas).
5. Cloudflare Pages aplicará automáticamente el archivo **`_headers`** ya incluido en el proyecto:
   - `Content-Security-Policy` estricto (anti-XSS)
   - `X-Frame-Options: DENY` (anti-clickjacking)
   - `Strict-Transport-Security` (HTTPS obligatorio)
   - `X-Content-Type-Options: nosniff`
   - `Permissions-Policy` (bloquea cámara, micrófono, geolocalización, USB)
6. *(Opcional recomendado)* Activa **Security → Bots → Bot Fight Mode** y una regla **WAF Rate Limiting** (máx. 20 req/min en `/api/auth/*` y `/api/rooms/*/recover`).

## 4. Paso 3 — Desplegar el Backend Seguro (Cloudflare Workers + D1 + Durable Objects)
Desde PowerShell dentro de `backend/cloudflare-worker/`:
```powershell
npx.cmd wrangler login
npx.cmd wrangler d1 create bingo_virtual_db
# Copia el database_id que devuelva y pégalo en wrangler.toml
npx.cmd wrangler d1 execute bingo_virtual_db --remote --file=./schema-d1.sql

# Secretos CIFRADOS en la nube (JAMÁS en GitHub ni en el frontend):
npx.cmd wrangler secret put ADMIN_API_KEY
npx.cmd wrangler secret put TREASURER_API_KEY
npx.cmd wrangler secret put SELLER_API_KEY
# Opcionales para notificaciones:
npx.cmd wrangler secret put TELEGRAM_BOT_TOKEN
npx.cmd wrangler secret put TELEGRAM_CHAT_ID
npx.cmd wrangler secret put RESEND_API_KEY

# Actualiza ALLOWED_ORIGINS en wrangler.toml con tu dominio real de Cloudflare Pages
npx.cmd wrangler deploy
```

## 5. Checklist anti-fraude antes de cada bingo
- [ ] Repositorio GitHub en **`Private`**.
- [ ] Autenticación en dos pasos (**2FA**) activada en GitHub y Cloudflare.
- [ ] Cuentas individuales creadas (Super Admin Ronald Ruales + Presidente, Vicepresidente, Tesorero/a, Vocal, Vendedores).
- [ ] Prohibido compartir contraseñas o usar la cuenta Super Admin para vender en locales.
- [ ] Verificar **`ALLOWED_ORIGINS`** restringido únicamente a tu dominio exacto (nunca `*`).
- [ ] Emitir **Informe Pre-Sorteo sellado SHA-256** antes de iniciar y **Acta de Cierre Final** al terminar.
- [ ] Respaldar la base D1 y guardar los CSV/JSON fuera de Git (ya bloqueados en `.gitignore`).
