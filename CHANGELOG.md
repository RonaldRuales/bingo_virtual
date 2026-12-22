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
