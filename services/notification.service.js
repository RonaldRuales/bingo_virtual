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
  if (card.cardType === 'bonus') params.set('tipo', 'b');
  if (card.mascot?.id) params.set('masc', card.mascot.id);
  return `${origin}?${params.toString()}`;
}

/**
 * Construye UN SOLO enlace mágico que abre todas las tablas de una compra
 * (ej. 4 o 10 cartones simultáneos en el celular del jugador).
 * Formato compacto: codigo~variante~libre~semilla~tipo~mascota separados por coma.
 */
export function buildShareableBundleUrl(cards = [], baseUrl = '') {
  if (!Array.isArray(cards) || cards.length === 0) return '';
  if (cards.length === 1) return buildShareableCardUrl(cards[0], baseUrl);
  const origin = baseUrl || (typeof window !== 'undefined' ? window.location.origin + window.location.pathname : '');
  const packed = cards
    .map((c) => {
      const t = c.cardType === 'bonus' ? 'b' : 'o';
      const m = c.cardType === 'bonus' ? '' : (c.mascot?.id || '');
      return `${c.code}~${c.variant}~${c.freeCenter ? '1' : '0'}~${c.seed}~${t}~${m}`;
    })
    .join(',');
  const params = new URLSearchParams({
    vista: 'jugador',
    tablas: packed,
  });
  return `${origin}?${params.toString()}`;
}

/**
 * Construye el enlace público de conexión a la sala para compartir en redes y WhatsApp.
 */
export function buildRoomInviteUrl({ roomCode = 'LASALLE-01', view = 'jugador', baseUrl = '' } = {}) {
  const origin = baseUrl || (typeof window !== 'undefined' ? window.location.origin + window.location.pathname : '');
  const params = new URLSearchParams({
    vista: view,
    sala: String(roomCode || 'LASALLE-01').toUpperCase(),
  });
  return `${origin}?${params.toString()}`;
}

/**
 * Construye enlaces de invitación para redes sociales (0 costo, sin APIs ni tokens).
 */
export function buildSocialShareData({ config, session, notificationsConfig, view = 'jugador' }) {
  const roomCode = session?.roomCode || config?.cloud?.roomCode || 'LASALLE-01';
  const url = buildRoomInviteUrl({ roomCode, view });
  const sellerUrl = buildRoomInviteUrl({ roomCode, view: 'vendedor' });
  const tvUrl = buildRoomInviteUrl({ roomCode, view: 'tv' });
  const tpl =
    notificationsConfig?.whatsapp?.inviteTemplate ||
    '¡Participa en {marca}! {organizador}\nSala: {sala}\nConéctate aquí: {enlace}';
  const text = interpolateTemplate(tpl, {
    marca: config?.brand?.name || 'Bingo Virtual Pro',
    organizador: config?.brand?.organizer || '',
    sala: roomCode,
    precio: `${config?.brand?.currencySymbol || '$'}${Number(config?.game?.cardPrice || 0).toFixed(2)}`,
    enlace: url,
  });
  const encodedText = encodeURIComponent(text);
  const encodedUrl = encodeURIComponent(url);
  const liveUrl = String(notificationsConfig?.whatsapp?.liveStreamUrl || '').trim();
  const groupUrl = String(notificationsConfig?.whatsapp?.groupInviteUrl || '').trim();

  return {
    url,
    sellerUrl,
    tvUrl,
    text,
    whatsappUrl: `https://wa.me/?text=${encodedText}`,
    facebookUrl: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`,
    xUrl: `https://twitter.com/intent/tweet?text=${encodedText}`,
    qrImageUrl: `https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=8&data=${encodedUrl}`,
    liveUrl: /^https:\/\//i.test(liveUrl) ? liveUrl : '',
    groupUrl: /^https:\/\//i.test(groupUrl) ? groupUrl : '',
  };
}

/**
 * Enmascara el nombre para avisos públicos/grupales (LOPDP Ecuador):
 * Ej: "María Pérez Gómez" -> "María P." (sin publicar teléfonos ni cédulas).
 */
export function maskPublicName(fullName) {
  const parts = String(fullName || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'Participante';
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[1][0].toUpperCase()}.`;
}

/**
 * Aviso gratuito de INICIO del juego para pegar en Grupos o Canal de WhatsApp ($0).
 */
export function buildGroupStartText({ config, session, activeRound, liveUrl = '' }) {
  const url = buildRoomInviteUrl({ roomCode: session.roomCode, view: 'jugador' });
  const lines = [
    `🔔 ¡YA EMPEZAMOS! — ${config.brand.name}`,
    config.brand.organizer || '',
    `• Ronda inicial: ${activeRound?.label || 'Ronda 1'}`,
    `• Tenga lista su tabla digital o impresa (código LST-...).`,
  ];
  if (liveUrl) lines.push(`📺 Transmisión en vivo: ${liveUrl}`);
  lines.push(`📲 Ver sala y tablero: ${url}`);
  lines.push('🍀 ¡Éxito a todas las familias y participantes!');
  return lines.filter(Boolean).join('\n');
}

/**
 * Resumen público de GANADORES y MASCOTA DE REINTEGRO cumpliendo LOPDP:
 * Solo publica primer nombre + inicial + código de cartón + premio (sin teléfonos ni cédulas).
 */
export function buildGroupResultsText({ config, session, mascot = null }) {
  const lines = [
    `🏁 RESULTADOS OFICIALES — ${config.brand.name}`,
    config.brand.organizer || '',
  ];
  if (session.winners?.length > 0) {
    lines.push(`🏆 Ganadores (${session.winners.length}):`);
    for (const w of session.winners) {
      const safeName = maskPublicName(w.buyerName);
      const prize = Number(w.prizeShare) > 0 ? ` — ${config.brand.currencySymbol}${Number(w.prizeShare).toFixed(2)}` : '';
      lines.push(`  • ${w.roundLabel || w.patternName}: ${safeName} (${w.cardCode})${prize}`);
    }
  } else {
    lines.push('• Aún no se han registrado ganadores en esta sesión.');
  }
  if (mascot) {
    lines.push(`🎟️ Mascota de Reintegro: ${mascot.emoji} ${mascot.name.toUpperCase()}`);
    lines.push('  (Quien tenga esta figura recibe 1 tabla BONUS solo quinas para el próximo viernes o $1 crédito en nueva compra).');
  }
  lines.push('🔒 Por protección de datos (LOPDP), no se publican teléfonos ni cédulas. A cada ganador se le notifica en privado.');
  return lines.filter(Boolean).join('\n');
}

/**
 * Genera el enlace wa.me individual para que NINGÚN jugador se quede sin saber qué pasó con su tabla.
 */
export function buildWhatsAppResultUrl({ sale, isWinner = false, prizeText = '', hasReintegro = false, mascot = null, config, notificationsConfig }) {
  const phone = normalizePhone(sale.buyerPhone, notificationsConfig.whatsapp.countryCode);
  const officialCount = (sale.cards || []).filter((c) => c.cardType !== 'bonus').length;
  const bonusCount = (sale.cards || []).filter((c) => c.cardType === 'bonus').length;
  const codes = (sale.cards || []).map((c) => c.code).join(', ');
  const lines = [
    `Hola ${sale.buyerName}, resultado de tu participación en ${config.brand.name}:`,
    `• Tabla(s): ${officialCount} oficial(es)${bonusCount > 0 ? ` + ${bonusCount} BONUS` : ''} (${codes})`,
  ];
  if (isWinner) {
    lines.push(`🏆 ¡FELICIDADES! Resultaste ganador(a): ${prizeText}. Tesorería se comunicará para coordinar la entrega por cuenta legal.`);
  }
  if (hasReintegro && mascot) {
    lines.push(`🎟️ ¡GANASTE REINTEGRO! Tu tabla tiene la mascota ${mascot.emoji} ${mascot.name}. Tienes 1 tabla BONUS (solo quinas) para el próximo viernes o $1 crédito en una nueva compra.`);
  }
  if (!isWinner && !hasReintegro) {
    lines.push('🙏 Gracias por apoyar voluntariamente nuestro Plan de Trabajo 2026–2027. En esta edición no hubo premio en tu tabla; ¡te esperamos el próximo viernes 19:00!');
  }
  const encoded = encodeURIComponent(lines.join('\n'));
  return phone ? `https://wa.me/${phone}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

/**
 * Genera el texto listo para copiar y pegar en un Grupo o Canal de WhatsApp del evento.
 */
export function buildGroupAnnouncementText({ config, session, activeRound, activePattern }) {
  const url = buildRoomInviteUrl({ roomCode: session.roomCode, view: 'jugador' });
  const lines = [
    `🔔 ${config.brand.name}`,
    config.brand.organizer || '',
    `• ${activeRound?.label || 'Partida en vivo'} — Patrón: ${activePattern?.name || ''}`,
    `• Bolillas cantadas: ${session.drawnNumbers.length}`,
  ];
  if (session.lastBall !== null) {
    lines.push(`• Última bolilla: ${session.lastBall}`);
  }
  if (activeRound?.prizeLabel) {
    lines.push(`• Premio: ${activeRound.prizeLabel}`);
  }
  if (session.winners?.length > 0) {
    lines.push(`🏆 Ganadores registrados (${session.winners.length}):`);
    for (const w of session.winners.slice(0, 5)) {
      lines.push(`  - ${w.placeLabel ? `${w.placeLabel}: ` : ''}${maskPublicName(w.buyerName)} (${w.cardCode})`);
    }
  }
  lines.push(`👉 Conéctate aquí: ${url}`);
  return lines.filter(Boolean).join('\n');
}

export function buildWhatsAppSaleUrl({ sale, card, config, notificationsConfig }) {
  const phone = normalizePhone(sale.buyerPhone, notificationsConfig.whatsapp.countryCode);
  const round = config.game.roundSequence[config.game.activeRoundIndex] || { label: 'Partida en vivo' };
  const link = sale.cards?.length > 1
    ? buildShareableBundleUrl(sale.cards)
    : buildShareableCardUrl(card || sale.cards?.[0]);
  const mascotsList = (sale.cards || [])
    .filter((c) => c.mascot && c.cardType !== 'bonus')
    .map((c) => `${c.mascot.emoji} ${c.mascot.name}`)
    .slice(0, 5)
    .join(', ');
  const bonusCount = (sale.cards || []).filter((c) => c.cardType === 'bonus').length;
  const codeDetail = sale.cards.length > 1
    ? `${sale.cards.map((c) => c.code).join(', ')}${bonusCount > 0 ? ` (incluye ${bonusCount} BONUS solo quinas)` : ''}`
    : (card?.code || '');
  const baseMessage = interpolateTemplate(notificationsConfig.whatsapp.saleTemplate, {
    jugador: sale.buyerName,
    marca: config.brand.name,
    codigo: codeDetail,
    ronda: round.label,
    estado: sale.status === 'pagado' ? 'Pagado y activo' : 'Reservado (pendiente de pago)',
    monto: `${config.brand.currencySymbol}${Number(sale.amount).toFixed(2)}`,
    enlace: link,
  });
  const mascotLine = mascotsList ? `\n• Mascota(s) de reintegro: ${mascotsList}` : '';
  const encoded = encodeURIComponent(`${baseMessage}${mascotLine}`);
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
