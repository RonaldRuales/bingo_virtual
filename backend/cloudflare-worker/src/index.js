/**
 * Cloudflare Worker API + WebSocket para Bingo Virtual Pro.
 *
 * Seguridad:
 * - CORS restringido a orígenes explícitos (ALLOWED_ORIGINS).
 * - Endpoints administrativos protegidos con Authorization: Bearer <ADMIN_API_KEY>.
 * - Secretos de Telegram / Resend / ntfy leídos exclusivamente desde `env` (nunca en código).
 * - Consultas D1 siempre parametrizadas (.bind).
 */
export { BingoRoomDO } from './bingo-room-do.js';

function getCorsHeaders(request, env) {
  const origin = request.headers.get('Origin') || '';
  const allowed = String(env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const allowOrigin = allowed.includes(origin) ? origin : allowed[0] || '';
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
  };
}

function json(data, status = 200, corsHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...corsHeaders },
  });
}

function timingSafeEqual(a, b) {
  const enc = new TextEncoder();
  const ba = enc.encode(String(a || ''));
  const bb = enc.encode(String(b || ''));
  if (ba.length !== bb.length || ba.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < ba.length; i++) diff |= ba[i] ^ bb[i];
  return diff === 0;
}

function isAdminAuthorized(request, env) {
  if (!env.ADMIN_API_KEY) return false;
  const auth = request.headers.get('Authorization') || '';
  const match = auth.match(/^Bearer\s+(.+)$/i);
  return Boolean(match && timingSafeEqual(match[1], env.ADMIN_API_KEY));
}

async function sendTelegramNotification(env, text) {
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID) {
    return { channel: 'telegram', ok: false, detail: 'Secretos no configurados en Worker' };
  }
  const resp = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text: String(text).slice(0, 3500) }),
  });
  return { channel: 'telegram', ok: resp.ok, status: resp.status };
}

async function sendResendEmail(env, { to, subject, text }) {
  if (!env.RESEND_API_KEY || !env.RESEND_FROM_EMAIL || !to) {
    return { channel: 'resend', ok: false, detail: 'Secretos o destinatario no configurados' };
  }
  const resp = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: env.RESEND_FROM_EMAIL,
      to: [String(to).trim()],
      subject: String(subject || 'Notificación Bingo Virtual').slice(0, 140),
      text: String(text || '').slice(0, 5000),
    }),
  });
  return { channel: 'resend', ok: resp.ok, status: resp.status };
}

async function sendNtfyNotification(env, { title, message }) {
  if (!env.NTFY_TOPIC) {
    return { channel: 'ntfy', ok: false, detail: 'NTFY_TOPIC no configurado' };
  }
  const resp = await fetch(`https://ntfy.sh/${encodeURIComponent(env.NTFY_TOPIC)}`, {
    method: 'POST',
    headers: { Title: String(title || 'Bingo Virtual').slice(0, 80) },
    body: String(message || '').slice(0, 1000),
  });
  return { channel: 'ntfy', ok: resp.ok, status: resp.status };
}

/**
 * Envío oficial de plantillas Utility por WhatsApp Cloud API (Meta).
 * Permite notificar aunque el comprador NO esté conectado a la web:
 * - confirmacion_tabla_bingo: [nombre, codigoTabla, enlaceCarton]
 * - inicio_juego_bingo: [nombreEvento, enlaceEnVivo]
 * - ganador_bingo: [nombreGanador, codigoTabla, premioOPatron]
 *
 * Costo oficial Meta para Ecuador (+593): ~$0.0113 USD por mensaje utility entregado.
 * Los secretos WHATSAPP_CLOUD_TOKEN y WHATSAPP_PHONE_NUMBER_ID viven SOLO en el Worker.
 */
async function sendWhatsAppCloudTemplate(env, { toPhone, templateName, params = [] }) {
  if (!env.WHATSAPP_CLOUD_TOKEN || !env.WHATSAPP_PHONE_NUMBER_ID) {
    return { channel: 'whatsapp_cloud', ok: false, detail: 'Secretos de Meta WhatsApp Cloud API no configurados' };
  }
  const allowedTemplates = new Set(['confirmacion_tabla_bingo', 'inicio_juego_bingo', 'ganador_bingo']);
  if (!allowedTemplates.has(templateName)) {
    return { channel: 'whatsapp_cloud', ok: false, detail: 'Plantilla no permitida' };
  }
  const cleanPhone = String(toPhone || '').replace(/\D/g, '');
  if (!cleanPhone || cleanPhone.length < 9) {
    return { channel: 'whatsapp_cloud', ok: false, detail: 'Teléfono inválido' };
  }
  const resp = await fetch(`https://graph.facebook.com/v21.0/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.WHATSAPP_CLOUD_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to: cleanPhone,
      type: 'template',
      template: {
        name: templateName,
        language: { code: env.WHATSAPP_TEMPLATE_LANG || 'es' },
        components: [
          {
            type: 'body',
            parameters: params.map((p) => ({ type: 'text', text: String(p ?? '').slice(0, 200) })),
          },
        ],
      },
    }),
  });
  return { channel: 'whatsapp_cloud', ok: resp.ok, status: resp.status };
}

export default {
  async fetch(request, env) {
    const cors = getCorsHeaders(request, env);
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }

    const url = new URL(request.url);
    const path = url.pathname;

    if (path === '/api/health') {
      return json({ status: 'ok', service: 'Bingo Virtual Pro API', time: new Date().toISOString() }, 200, cors);
    }

    // WebSocket público de sala: /ws/room/:roomCode
    const wsMatch = path.match(/^\/ws\/room\/([A-Za-z0-9_-]{2,32})$/);
    if (wsMatch) {
      const roomCode = wsMatch[1].toUpperCase();
      const id = env.BINGO_ROOMS.idFromName(roomCode);
      const stub = env.BINGO_ROOMS.get(id);
      return stub.fetch(`https://room.internal/ws?room=${encodeURIComponent(roomCode)}`, request);
    }

    // Estado público de sala: GET /api/rooms/:roomCode/state
    const stateMatch = path.match(/^\/api\/rooms\/([A-Za-z0-9_-]{2,32})\/state$/);
    if (stateMatch && request.method === 'GET') {
      const roomCode = stateMatch[1].toUpperCase();
      const stub = env.BINGO_ROOMS.get(env.BINGO_ROOMS.idFromName(roomCode));
      const resp = await stub.fetch(`https://room.internal/state?room=${encodeURIComponent(roomCode)}`);
      return new Response(resp.body, { status: resp.status, headers: { 'Content-Type': 'application/json', ...cors } });
    }

    // Acciones administrativas sobre sala: draw / reset
    const actionMatch = path.match(/^\/api\/rooms\/([A-Za-z0-9_-]{2,32})\/(draw|reset)$/);
    if (actionMatch && request.method === 'POST') {
      if (!isAdminAuthorized(request, env)) {
        return json({ ok: false, error: 'No autorizado.' }, 401, cors);
      }
      const [, rawCode, action] = actionMatch;
      const roomCode = rawCode.toUpperCase();
      const stub = env.BINGO_ROOMS.get(env.BINGO_ROOMS.idFromName(roomCode));
      const resp = await stub.fetch(`https://room.internal/${action}?room=${encodeURIComponent(roomCode)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: request.body,
      });
      return new Response(resp.body, { status: resp.status, headers: { 'Content-Type': 'application/json', ...cors } });
    }

    // Despachador de notificaciones (requiere Bearer ADMIN_API_KEY)
    if (path === '/api/notify' && request.method === 'POST') {
      if (!isAdminAuthorized(request, env)) {
        return json({ ok: false, error: 'No autorizado.' }, 401, cors);
      }
      let body;
      try {
        body = await request.json();
      } catch {
        return json({ ok: false, error: 'JSON inválido.' }, 400, cors);
      }
      const title = String(body.title || 'Bingo Virtual Pro').slice(0, 120);
      const message = String(body.message || '').slice(0, 1500);
      const channels = body.channels || {};
      const results = [];

      if (channels.telegram) results.push(await sendTelegramNotification(env, `${title}\n${message}`));
      if (channels.ntfy) results.push(await sendNtfyNotification(env, { title, message }));
      if (channels.email && body.toEmail) {
        results.push(await sendResendEmail(env, { to: body.toEmail, subject: title, text: message }));
      }
      return json({ ok: true, results }, 200, cors);
    }

    // Envío oficial WhatsApp Cloud API (tabla pagada, inicio viernes 19:00 o ganador)
    if (path === '/api/whatsapp/send-template' && request.method === 'POST') {
      if (!isAdminAuthorized(request, env)) {
        return json({ ok: false, error: 'No autorizado.' }, 401, cors);
      }
      let b;
      try { b = await request.json(); } catch { return json({ ok: false, error: 'JSON inválido.' }, 400, cors); }
      const result = await sendWhatsAppCloudTemplate(env, {
        toPhone: b.toPhone,
        templateName: b.templateName,
        params: Array.isArray(b.params) ? b.params : [],
      });
      return json({ ok: result.ok, result }, result.ok ? 200 : 400, cors);
    }

    // Registrar venta en D1 (parametrizado)
    if (path === '/api/sales' && request.method === 'POST') {
      if (!isAdminAuthorized(request, env)) {
        return json({ ok: false, error: 'No autorizado.' }, 401, cors);
      }
      let b;
      try { b = await request.json(); } catch { return json({ ok: false, error: 'JSON inválido.' }, 400, cors); }
      const id = String(b.id || '').slice(0, 32);
      const roomCode = String(b.roomCode || 'SALA-01').toUpperCase().slice(0, 32);
      const buyerName = String(b.buyerName || '').trim().slice(0, 120);
      const quantity = Math.max(1, Math.min(50, Number(b.quantity) || 1));
      const amount = Math.max(0, Number(b.amount) || 0);
      if (!id || !buyerName) return json({ ok: false, error: 'Datos de venta incompletos.' }, 422, cors);

      const now = new Date().toISOString();
      await env.DB.prepare(
        `INSERT INTO sales (id, room_code, buyer_name, quantity, amount, payment_method, payment_status, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)`
      )
        .bind(id, roomCode, buyerName, quantity, amount, String(b.paymentMethod || 'Otro').slice(0, 40), String(b.status || 'reservado'), now)
        .run();

      return json({ ok: true, id }, 201, cors);
    }

    return json({ ok: false, error: 'Recurso no encontrado.' }, 404, cors);
  },
};
