# GEMINI.md — Bingo Virtual Pro

## Propósito del Proyecto
Plataforma web progresiva (PWA) y backend autoritativo en la nube (Free Tier) para organizar, vender, notificar y jugar **Bingo Virtual configurable** (75 y 90 bolas, quina, tabla completa y más de 14 patrones editables).

## Stack y Reglas Arquitectónicas
- **Frontend:** HTML5 semántico + CSS3 + JavaScript ES Modules puro (sin build step obligatorio).
- **Separación estricta (ISO/IEC 25010):** `config/`, `data/`, `services/`, `css/`, `js/views/`, `backend/`, `docs/`.
- **Seguridad (ISO/IEC 27001 / LOPDP):**
  - RNG criptográfico (`crypto.getRandomValues`), nunca `Math.random()`.
  - Cero secretos privados (`App Key`, `TELEGRAM_BOT_TOKEN`, `RESEND_API_KEY`, `service_role`) en el navegador.
  - Cero `innerHTML` con datos de usuario (usar `textContent` y helpers seguros de `js/ui-helpers.js`).
  - Cero cobros simulados: los botones azules 2D de PayPhone/Nuvei muestran estado real de configuración.
- **Accesibilidad (WCAG 2.2 AA):** Skip link, landmarks, jerarquía `h1/h2/h3`, `dialog` nativo con `Escape`, `:focus-visible`, `aria-live`, contraste >= 4.5:1, `prefers-reduced-motion`.
- **Idioma:** 100% español en interfaz, documentación, memoria y commits.

## Ritual de Memoria
Antes de modificar arquitectura o reglas:
1. Leer `.agents/memory/PROJECT_MEMORY.md` y `.agents/memory/DECISIONS.md`.
2. Registrar cambios nuevos en `CHANGELOG.md` (sin borrar entradas previas).
3. Actualizar hechos verificados y pendientes en `.agents/memory/PROJECT_MEMORY.md`.

## Ejecución Local
En Windows (sin necesidad de Node ni Python):
```powershell
powershell -ExecutionPolicy Bypass -File .\iniciar-bingo-local.ps1
```
Luego abrir `http://localhost:8080`.
