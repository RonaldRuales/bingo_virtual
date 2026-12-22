import { getPatternsByVariant } from '../../data/patterns.js';
import { THEMES } from '../../data/themes.js';
import { testCloudHealth } from '../../services/cloud-adapter.service.js';
import { dispatchOperationalNotification, requestBrowserNotificationPermission } from '../../services/notification.service.js';
import { exportBackupJson } from '../../services/storage.service.js';
import { h, renderPatternMini, showToast } from '../ui-helpers.js';

export function renderSettingsView({ state, actions }) {
  const { config, payments, notifications } = state;
  const patterns = getPatternsByVariant(config.game.variant);

  // --- 1. Marca, Reglas y Precios ---
  const brandName = h('input', { id: 'cfg-brand-name', className: 'input', value: config.brand.name });
  const organizer = h('input', { id: 'cfg-organizer', className: 'input', value: config.brand.organizer });
  const supportPhone = h('input', { id: 'cfg-phone', className: 'input', value: config.brand.supportPhone, placeholder: '593991234567' });
  const supportEmail = h('input', { id: 'cfg-email', className: 'input', type: 'email', value: config.brand.supportEmail });
  const variantSelect = h(
    'select',
    { id: 'cfg-variant', className: 'select' },
    h('option', { value: '75', selected: config.game.variant === '75' }, '75 bolas (5×5 B-I-N-G-O)'),
    h('option', { value: '90', selected: config.game.variant === '90' }, '90 bolas (3×9 clásico)')
  );
  const cardPrice = h('input', { id: 'cfg-price', className: 'input', type: 'number', step: '0.25', min: '0', value: String(config.game.cardPrice) });
  const cardPrefix = h('input', { id: 'cfg-prefix', className: 'input', maxLength: '6', value: config.game.cardPrefix });
  const autoSec = h('input', { id: 'cfg-autosec', className: 'input', type: 'number', min: '2', max: '30', value: String(config.game.autoDrawIntervalSec) });
  const promoEnabled = h('input', { type: 'checkbox', checked: Boolean(config.game.bundlePromo?.enabled) });
  const promoQty = h('input', { id: 'cfg-promo-qty', className: 'input', type: 'number', min: '2', max: '20', value: String(config.game.bundlePromo?.quantity || 3) });
  const promoTotal = h('input', { id: 'cfg-promo-total', className: 'input', type: 'number', step: '0.25', min: '0', value: String(config.game.bundlePromo?.totalPrice || 5) });
  const freeCenter = h('input', { type: 'checkbox', checked: Boolean(config.game.freeCenter) });
  const themeSelect = h(
    'select',
    { id: 'cfg-theme', className: 'select' },
    THEMES.map((t) => h('option', { value: t.id, selected: config.themeId === t.id }, t.name))
  );

  const saveGeneral = (evt) => {
    evt.preventDefault();
    const nextVariant = variantSelect.value;
    const prevVariant = config.game.variant;
    const nextPromoQty = Math.max(2, Number(promoQty.value) || 3);
    const nextPromoPrice = Math.max(0, Number(promoTotal.value) || 0);
    actions.updateConfigPatch(
      {
        brand: {
          name: brandName.value.trim() || 'Bingo Virtual Pro',
          organizer: organizer.value.trim(),
          supportPhone: supportPhone.value.trim(),
          supportEmail: supportEmail.value.trim(),
        },
        game: {
          variant: nextVariant,
          freeCenter: freeCenter.checked,
          cardPrice: Math.max(0, Number(cardPrice.value) || 0),
          cardPrefix: cardPrefix.value.trim().toUpperCase() || 'BNG',
          autoDrawIntervalSec: Math.min(30, Math.max(2, Number(autoSec.value) || 5)),
          activePatternId: nextVariant !== prevVariant ? (nextVariant === '90' ? 'linea-90' : 'quina-linea') : config.game.activePatternId,
          bundlePromo: {
            enabled: promoEnabled.checked,
            quantity: nextPromoQty,
            totalPrice: nextPromoPrice,
            label: `Promoción ${nextPromoQty} cartones por ${config.brand.currencySymbol}${nextPromoPrice.toFixed(2)}`,
          },
        },
        themeId: themeSelect.value,
      },
      nextVariant !== prevVariant
    );
    showToast('Configuración general guardada.', 'success');
  };

  const generalCard = h(
    'section',
    { className: 'card' },
    h('div', { className: 'card-header' }, h('h1', { style: 'font-size:1.35rem;' }, 'Configuración del Bingo'), h('span', { className: 'badge badge-blue' }, '100% personalizable')),
    h(
      'form',
      { onSubmit: saveGeneral, style: 'display:flex;flex-direction:column;gap:1rem;' },
      h(
        'div',
        { className: 'form-grid' },
        h('div', { className: 'field' }, h('label', { for: 'cfg-brand-name' }, 'Nombre del evento / marca'), brandName),
        h('div', { className: 'field' }, h('label', { for: 'cfg-organizer' }, 'Organizador'), organizer),
        h('div', { className: 'field' }, h('label', { for: 'cfg-phone' }, 'WhatsApp oficial'), supportPhone),
        h('div', { className: 'field' }, h('label', { for: 'cfg-email' }, 'Correo oficial'), supportEmail),
        h('div', { className: 'field' }, h('label', { for: 'cfg-variant' }, 'Variante de bingo'), variantSelect, h('small', {}, 'Cambiar entre 75 y 90 bolas reinicia el bolillero.')),
        h('div', { className: 'field' }, h('label', { for: 'cfg-price' }, 'Precio por cartón (USD)'), cardPrice),
        h('div', { className: 'field' }, h('label', { for: 'cfg-prefix' }, 'Prefijo de códigos'), cardPrefix),
        h('div', { className: 'field' }, h('label', { for: 'cfg-autosec' }, 'Intervalo auto-canto (seg)'), autoSec),
        h('div', { className: 'field' }, h('label', { for: 'cfg-theme' }, 'Tema visual'), themeSelect),
        h('div', { className: 'field' }, h('label', { for: 'cfg-promo-qty' }, 'Cant. promoción'), promoQty),
        h('div', { className: 'field' }, h('label', { for: 'cfg-promo-total' }, 'Precio paquete (USD)'), promoTotal)
      ),
      h(
        'div',
        { style: 'display:flex;gap:1.25rem;flex-wrap:wrap;' },
        h('label', { className: 'checkbox-row' }, freeCenter, 'Casilla central LIBRE (solo 75 bolas)'),
        h('label', { className: 'checkbox-row' }, promoEnabled, 'Activar promoción por paquete')
      ),
      h('div', {}, h('button', { type: 'submit', className: 'btn btn-blue-2d' }, 'Guardar configuración general'))
    )
  );

  // --- 2. Selector y Editor de Patrones ---
  const patternSection = h(
    'section',
    { className: 'card' },
    h('div', { className: 'card-header' }, h('h2', {}, 'Modalidades y editor de figura personalizada')),
    h(
      'div',
      { className: 'patterns-grid' },
      patterns.map((p) =>
        h(
          'button',
          {
            type: 'button',
            className: `pattern-option ${p.id === config.game.activePatternId ? 'is-active' : ''}`,
            onClick: () => actions.setActivePattern(p.id),
          },
          renderPatternMini(p, config.game.customPatternMatrix),
          h('strong', { style: 'font-size:0.9rem;' }, p.name),
          h('span', { style: 'font-size:0.78rem;color:var(--color-text-muted);' }, p.description)
        )
      )
    ),
    config.game.variant === '75'
      ? h(
          'div',
          { style: 'margin-top:1.25rem;padding-top:1rem;border-top:1px solid var(--color-border);display:flex;flex-wrap:wrap;gap:1.5rem;align-items:center;' },
          h(
            'div',
            {},
            h('h3', {}, 'Editor de patrón personalizado (5×5)'),
            h('p', { style: 'color:var(--color-text-muted);font-size:0.88rem;margin:0.25rem 0 0.75rem;' }, 'Toca las casillas para dibujar tu figura propia (ej: inicial, corazón, cruz doble).'),
            h(
              'button',
              { type: 'button', className: 'btn btn-sm btn-primary', onClick: () => actions.setActivePattern('personalizado') },
              'Usar este patrón personalizado'
            )
          ),
          h(
            'div',
            { className: 'pattern-editor', 'aria-label': 'Editor de matriz 5 por 5' },
            config.game.customPatternMatrix.flatMap((row, r) =>
              row.map((val, c) =>
                h(
                  'button',
                  {
                    type: 'button',
                    className: `pattern-editor-btn ${val ? 'is-on' : ''}`,
                    'aria-pressed': val ? 'true' : 'false',
                    'aria-label': `Fila ${r + 1} columna ${c + 1}`,
                    onClick: () => actions.toggleCustomPatternCell(r, c),
                  },
                  val ? '✓' : '·'
                )
              )
            )
          )
        )
      : null
  );

  // --- 3. Notificaciones gratuitas ---
  const ntfyEnabled = h('input', { type: 'checkbox', checked: Boolean(notifications.ntfy.enabled) });
  const ntfyTopic = h('input', { id: 'cfg-ntfy-topic', className: 'input', value: notifications.ntfy.topic, placeholder: 'mi-bingo-privado-a9f3c2' });
  const hookEnabled = h('input', { type: 'checkbox', checked: Boolean(notifications.backendWebhook.enabled) });
  const hookUrl = h('input', { id: 'cfg-hook-url', className: 'input', value: notifications.backendWebhook.endpointUrl, placeholder: 'https://tu-worker.workers.dev/api/notify' });
  const tgViaBackend = h('input', { type: 'checkbox', checked: Boolean(notifications.backendWebhook.notifyTelegramViaBackend) });
  const emailViaBackend = h('input', { type: 'checkbox', checked: Boolean(notifications.backendWebhook.notifyEmailViaBackend) });
  const waTemplate = h('textarea', { id: 'cfg-wa-tpl', className: 'textarea' }, notifications.whatsapp.saleTemplate);

  const notifTestResult = h('div', { role: 'status', 'aria-live': 'polite' });

  const saveNotif = (evt) => {
    evt.preventDefault();
    actions.updateNotificationsPatch({
      whatsapp: { saleTemplate: waTemplate.value },
      ntfy: { enabled: ntfyEnabled.checked, topic: ntfyTopic.value.trim() },
      backendWebhook: {
        enabled: hookEnabled.checked,
        endpointUrl: hookUrl.value.trim(),
        notifyTelegramViaBackend: tgViaBackend.checked,
        notifyEmailViaBackend: emailViaBackend.checked,
      },
    });
    showToast('Configuración de notificaciones guardada.', 'success');
  };

  const notifCard = h(
    'section',
    { className: 'card' },
    h('div', { className: 'card-header' }, h('h2', {}, 'Notificaciones gratuitas multicanal'), h('span', { className: 'badge badge-success' }, 'Cero secretos en navegador')),
    h(
      'form',
      { onSubmit: saveNotif, style: 'display:flex;flex-direction:column;gap:1rem;' },
      h(
        'div',
        { className: 'form-grid' },
        h('div', { className: 'field' }, h('label', { for: 'cfg-ntfy-topic' }, 'Tópico ntfy.sh (Push gratis al celular)'), ntfyTopic, h('label', { className: 'checkbox-row' }, ntfyEnabled, 'Activar ntfy.sh')),
        h('div', { className: 'field' }, h('label', { for: 'cfg-hook-url' }, 'Webhook Backend (Telegram / Resend)'), hookUrl, h('label', { className: 'checkbox-row' }, hookEnabled, 'Activar webhook'))
      ),
      h(
        'div',
        { style: 'display:flex;gap:1.25rem;flex-wrap:wrap;' },
        h('label', { className: 'checkbox-row' }, tgViaBackend, 'Avisar por Telegram vía backend'),
        h('label', { className: 'checkbox-row' }, emailViaBackend, 'Enviar correo (Resend/Brevo) vía backend')
      ),
      h('div', { className: 'field' }, h('label', { for: 'cfg-wa-tpl' }, 'Plantilla de mensaje WhatsApp'), waTemplate, h('small', {}, 'Variables: {jugador}, {marca}, {codigo}, {ronda}, {estado}, {monto}, {enlace}')),
      h(
        'div',
        { style: 'display:flex;gap:0.5rem;flex-wrap:wrap;' },
        h('button', { type: 'submit', className: 'btn btn-blue-2d' }, 'Guardar notificaciones'),
        h(
          'button',
          {
            type: 'button',
            className: 'btn',
            onClick: async () => {
              const res = await requestBrowserNotificationPermission();
              actions.updateNotificationsPatch({ browserPush: { enabled: res.permission === 'granted' } });
              showToast(res.message, res.permission === 'granted' ? 'success' : 'warning');
            },
          },
          'Activar alertas del navegador'
        ),
        h(
          'button',
          {
            type: 'button',
            className: 'btn',
            onClick: async () => {
              const results = await dispatchOperationalNotification({
                eventType: 'test',
                title: `Prueba ${config.brand.name}`,
                message: `Notificación operativa de prueba desde la sala ${state.session.roomCode}.`,
                notificationsConfig: state.notifications,
              });
              notifTestResult.className = 'notice';
              notifTestResult.textContent =
                results.length === 0
                  ? 'No hay ningún canal remoto ni permiso local activado.'
                  : results.map((r) => `${r.channel}: ${r.ok ? 'OK' : 'Error'} (${r.detail})`).join(' | ');
            },
          },
          'Probar envío'
        )
      ),
      notifTestResult
    )
  );

  // --- 4. Pasarelas Ecuador (solo enlaces y campos públicos) ---
  const ppEnabled = h('input', { type: 'checkbox', checked: Boolean(payments.payphone.enabled) });
  const ppLink = h('input', { id: 'cfg-pp-link', className: 'input', value: payments.payphone.paymentLink, placeholder: 'https://pay.payphonetodoesposible.com/...' });
  const nvEnabled = h('input', { type: 'checkbox', checked: Boolean(payments.nuvei.enabled) });
  const nvLink = h('input', { id: 'cfg-nv-link', className: 'input', value: payments.nuvei.linkToPayUrl, placeholder: 'https://...' });

  const paymentsCard = h(
    'section',
    { className: 'card' },
    h('div', { className: 'card-header' }, h('h2', {}, 'Pasarelas Ecuador (solo enlaces o claves públicas)'), h('span', { className: 'badge badge-warning' }, 'Nunca ingresar App Key')),
    h(
      'form',
      {
        onSubmit: (evt) => {
          evt.preventDefault();
          actions.updatePaymentsPatch({
            payphone: { enabled: ppEnabled.checked, paymentLink: ppLink.value.trim() },
            nuvei: { enabled: nvEnabled.checked, linkToPayUrl: nvLink.value.trim() },
          });
          showToast('Configuración de pasarelas guardada.', 'success');
        },
        style: 'display:flex;flex-direction:column;gap:1rem;',
      },
      h(
        'div',
        { className: 'form-grid' },
        h('div', { className: 'field' }, h('label', { for: 'cfg-pp-link' }, 'PayPhone — Enlace comercial HTTPS'), ppLink, h('label', { className: 'checkbox-row' }, ppEnabled, 'Activar PayPhone')),
        h('div', { className: 'field' }, h('label', { for: 'cfg-nv-link' }, 'Nuvei — Link to Pay HTTPS'), nvLink, h('label', { className: 'checkbox-row' }, nvEnabled, 'Activar Nuvei'))
      ),
      h('div', {}, h('button', { type: 'submit', className: 'btn btn-blue-2d' }, 'Guardar pasarelas'))
    )
  );

  // --- 5. Conexión en la Nube y Respaldos ---
  const cloudMode = h(
    'select',
    { id: 'cfg-cloud-mode', className: 'select' },
    h('option', { value: 'local', selected: config.cloud.mode === 'local' }, 'Local (navegador + BroadcastChannel)'),
    h('option', { value: 'cloudflare', selected: config.cloud.mode === 'cloudflare' }, 'Cloudflare Workers + Durable Objects'),
    h('option', { value: 'supabase', selected: config.cloud.mode === 'supabase' }, 'Supabase Postgres + Realtime')
  );
  const workerUrl = h('input', { id: 'cfg-worker-url', className: 'input', value: config.cloud.workerBaseUrl, placeholder: 'https://bingo-virtual-api.tu-subdominio.workers.dev' });
  const roomCode = h('input', { id: 'cfg-room-code', className: 'input', value: config.cloud.roomCode });
  const healthStatus = h('div', { role: 'status', 'aria-live': 'polite' });

  const cloudCard = h(
    'section',
    { className: 'card' },
    h('div', { className: 'card-header' }, h('h2', {}, 'Nube en tiempo real y respaldos JSON')),
    h(
      'div',
      { className: 'form-grid', style: 'margin-bottom:1rem;' },
      h('div', { className: 'field' }, h('label', { for: 'cfg-cloud-mode' }, 'Modo de sincronización'), cloudMode),
      h('div', { className: 'field' }, h('label', { for: 'cfg-room-code' }, 'Código de sala'), roomCode),
      h('div', { className: 'field' }, h('label', { for: 'cfg-worker-url' }, 'URL del Worker (Cloudflare)'), workerUrl)
    ),
    h(
      'div',
      { style: 'display:flex;gap:0.5rem;flex-wrap:wrap;margin-bottom:0.75rem;' },
      h(
        'button',
        {
          type: 'button',
          className: 'btn btn-blue-2d',
          onClick: () => {
            actions.updateConfigPatch({
              cloud: {
                mode: cloudMode.value,
                roomCode: roomCode.value.trim().toUpperCase() || 'SALA-01',
                workerBaseUrl: workerUrl.value.trim(),
              },
            });
            showToast('Configuración de nube guardada.', 'success');
          },
        },
        'Guardar conexión'
      ),
      h(
        'button',
        {
          type: 'button',
          className: 'btn',
          onClick: async () => {
            const res = await testCloudHealth(workerUrl.value);
            healthStatus.className = `notice ${res.ok ? 'is-success' : 'is-warning'}`;
            healthStatus.textContent = res.message;
          },
        },
        'Probar Worker'
      ),
      h('button', { type: 'button', className: 'btn', onClick: () => exportBackupJson(state) }, 'Descargar respaldo JSON')
    ),
    healthStatus
  );

  return h('div', { className: 'view-stack' }, generalCard, patternSection, notifCard, paymentsCard, cloudCard);
}
