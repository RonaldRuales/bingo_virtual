# Bingo Virtual Pro

Plataforma web progresiva (**PWA**) y backend autoritativo en la nube (**\$0/mes Free Tier**) para organizar, configurar, vender, notificar y jugar **Bingo Virtual** en español.

## Características principales

- **Modalidades configurables (75 y 90 bolas):** Quina (1 línea), horizontal, vertical, 2 líneas, 4 esquinas, tabla completa (cartón lleno), letra X, cruz, marco externo, cuadro chico 3×3, diamante, letras T/L/H y **editor interactivo 5×5 personalizado**.
- **Sorteo justo y verificable:** Usa `crypto.getRandomValues` (CSPRNG) tanto en el cliente local como en el Durable Object de Cloudflare. Prohibido `Math.random()`.
- **Fácil venta y entrega:** Punto de venta integrado con promociones por paquete (ej. 3 cartones por \$5.00), generación de cartones únicos con semilla verificable, impresión A4 limpia, exportación CSV y envío directo por **WhatsApp (`wa.me`)**.
- **Panel de Locutor y Pantalla TV:** Canto manual o automático configurable, voz en español (`Web Speech API`), efectos de sonido sintetizados, radar automático de cartones a 1 bolilla y verificador manual de ganadores.
- **Vista del Jugador:** Carga automática por enlace único (`?vista=jugador&codigo=...&sem=...`), auto-marcado opcional y botón `¡BINGO!` verificado contra las bolillas oficialmente cantadas.
- **Notificaciones gratuitas:** WhatsApp (`wa.me`), **ntfy.sh**, **Web Notifications / Web Push (VAPID)** y webhook backend seguro hacia **Telegram Bot API** y **Resend / Brevo**.
- **Pagos Ecuador (Botones azules 2D):** Estructura lista y transparente para **PayPhone** y **Nuvei**, sin cobros simulados ni exposición de `App Key`.

## Inicio rápido en Windows (sin instalar Node ni Python)

```powershell
cd C:\Users\Ronald\Downloads\proyectos_ia\bingo-virtual
powershell -ExecutionPolicy Bypass -File .\iniciar-bingo-local.ps1
```

Abre en tu navegador: `http://localhost:8080`

Puedes abrir **Locutor** en una pestaña y **Pantalla TV** en otra: se sincronizan al instante mediante `BroadcastChannel`.

## Estructura del proyecto

```
bingo-virtual/
├── index.html                      # SPA semántica WCAG 2.2 AA
├── manifest.webmanifest            # Configuración PWA instalable
├── sw.js                           # Service Worker (caché + Web Push)
├── iniciar-bingo-local.ps1         # Servidor HTTP local en PowerShell
├── assets/images/                  # 4 ilustraciones originales llamativas (.jpg)
├── config/                         # Configuración base, pagos y notificaciones
├── data/                           # Catálogo de 15 patrones 75/90 y temas
├── services/                       # RNG, cartones, patrones, voz, pagos, nube
├── css/                            # Tokens, base, componentes 2D y layout/print
├── js/                             # main.js, helpers DOM seguros y 6 vistas
├── backend/
│   ├── cloudflare-worker/          # Worker + Durable Object SQLite + D1
│   └── supabase/schema.sql         # Alternativa Postgres + Realtime + RLS
├── docs/
│   ├── INVESTIGACION_FREE_TIER.md  # Comparativa verificada de servicios gratis
│   └── GUIA_DESPLIEGUE_NUBE.md     # Despliegue paso a paso en la nube
└── .agents/memory/                 # Memoria persistente y ADRs
```

## Despliegue en la nube (\$0/mes)

Consulta [docs/GUIA_DESPLIEGUE_NUBE.md](./docs/GUIA_DESPLIEGUE_NUBE.md) y la investigación completa en [docs/INVESTIGACION_FREE_TIER.md](./docs/INVESTIGACION_FREE_TIER.md).
