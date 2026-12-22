/**
 * Servicio de notificaciones multicanal gratuitas:
 * 1) Enlaces WhatsApp (wa.me) — 0 costo, sin API ni aprobaciones.
 * 2) ntfy.sh — push instantáneo al móvil del organizador.
 * 3) Web Notifications API — alertas del navegador.
 * 4) Webhook hacia el backend seguro (Cloudflare Worker -> Telegram / Resend / Brevo).
 */

function normalizePhone(phone, defaultCountryCode = '593') {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0') && defaultCountryCode) {
    return `${defaultCountryCode}${digits.slice(1)}`;
  }
  return digits;
}

function interpolateTemplate(template, vars) {
  return String(template || '').replace(/\{(\w+)\}/g, (_, key) =>
    vars[key] !== undefined && vars[key] !== null ? String(vars[key]) : ''
  );
}

/**
 * Construye una URL de compartir cartón que funciona incluso sin backend
 * (reconstruyendo determinísticamente el cartón desde su semilla verificable).
 */
export function buildShareableCardUrl(card, baseUrl = '') {
  const origin = baseUrl || (typeof window !== 'undefined' ? window.location.origin + window.location.pathname : '');
  const params = new URLSearchParams({
    vista: 'jugador',
    codigo: card.code,
    var: card.variant,
    libre: card.freeCenter ? '1' : '0',
    sem: String(card.seed),
  });
  return `${origin}?${params.toString()}`;
}

export function buildWhatsAppSaleUrl({ sale, card, config, notificationsConfig }) {
  const phone = normalizePhone(sale.buyerPhone, notificationsConfig.whatsapp.countryCode);
  const round = config.game.roundSequence[config.game.activeRoundIndex] || { label: 'Partida en vivo' };
  const link = buildShareableCardUrl(card);
  const message = interpolateTemplate(notificationsConfig.whatsapp.saleTemplate, {
    jugador: sale.buyerName,
    marca: config.brand.name,
    codigo: sale.cards.length > 1 ? sale.cards.map((c) => c.code).join(', ') : card.code,
    ronda: round.label,
    estado: sale.status === 'pagado' ? 'Pagado y activo' : 'Reservado (pendiente de pago)',
    monto: `${config.brand.currencySymbol}${Number(sale.amount).toFixed(2)}`,
    enlace: link,
  });
  const encoded = encodeURIComponent(message);
  return phone ? `https://wa.me/${phone}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export function buildWhatsAppWinnerUrl({ winner, config, notificationsConfig, phone = '' }) {
  const normalized = normalizePhone(phone, notificationsConfig.whatsapp.countryCode);
  const message = interpolateTemplate(notificationsConfig.whatsapp.winnerTemplate, {
    jugador: winner.buyerName,
    codigo: winner.cardCode,
    marca: config.brand.name,
    patron: winner.patternName,
  });
  const encoded = encodeURIComponent(message);
  return normalized ? `https://wa.me/${normalized}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export async function requestBrowserNotificationPermission() {
  if (typeof Notification === 'undefined') {
    return { supported: false, permission: 'denied', message: 'Este navegador no soporta notificaciones.' };
  }
  const permission = await Notification.requestPermission();
  return {
    supported: true,
    permission,
    message: permission === 'granted' ? 'Notificaciones activadas en este navegador.' : 'Permiso no concedido.',
  };
}

export function showLocalBrowserNotification(title, body) {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return false;
  try {
    new Notification(title, {
      body,
      icon: './assets/images/emblema-bingo.jpg',
      badge: './assets/images/emblema-bingo.jpg',
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Envía una alerta operativa por los canales remotos habilitados (ntfy.sh y/o webhook propio).
 * Retorna el resultado real de cada canal sin simular envíos exitosos.
 */
export async function dispatchOperationalNotification({ eventType, title, message, notificationsConfig }) {
  const results = [];

  // 1) Notificación local del navegador si está autorizada
  if (notificationsConfig?.browserPush?.enabled) {
    const ok = showLocalBrowserNotification(title, message);
    results.push({ channel: 'Navegador', ok, detail: ok ? 'Mostrada localmente' : 'Sin permiso o no soportada' });
  }

  // 2) ntfy.sh (solo mensajes operativos, sin PII sensible)
  const ntfy = notificationsConfig?.ntfy;
  if (ntfy?.enabled && ntfy.topic) {
    const base = String(ntfy.serverUrl || 'https://ntfy.sh').replace(/\/+$/, '');
    const topic = encodeURIComponent(String(ntfy.topic).trim());
    try {
      const resp = await fetch(`${base}/${topic}`, {
        method: 'POST',
        headers: {
          Title: String(title).slice(0, 80),
          Priority: eventType === 'claim' ? 'urgent' : 'default',
          Tags: eventType === 'claim' ? 'tada,bell' : 'tickets',
        },
        body: String(message),
      });
      results.push({
        channel: 'ntfy.sh',
        ok: resp.ok,
        detail: resp.ok ? `Enviada al tópico (${resp.status})` : `Error HTTP ${resp.status}`,
      });
    } catch (err) {
      results.push({ channel: 'ntfy.sh', ok: false, detail: `Error de red: ${err.message}` });
    }
  }

  // 3) Backend seguro (Cloudflare Worker -> Telegram Bot / Resend / Brevo)
  const hook = notificationsConfig?.backendWebhook;
  if (hook?.enabled && hook.endpointUrl) {
    try {
      const resp = await fetch(hook.endpointUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventType,
          title,
          message,
          channels: {
            telegram: Boolean(hook.notifyTelegramViaBackend),
            email: Boolean(hook.notifyEmailViaBackend),
          },
          sentAt: new Date().toISOString(),
        }),
      });
      results.push({
        channel: 'Backend (Telegram/Correo)',
        ok: resp.ok,
        detail: resp.ok ? `Aceptado por el servidor (${resp.status})` : `Error HTTP ${resp.status}`,
      });
    } catch (err) {
      results.push({ channel: 'Backend (Telegram/Correo)', ok: false, detail: `Error de red: ${err.message}` });
    }
  }

  return results;
}
