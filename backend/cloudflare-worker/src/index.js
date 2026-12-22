/**
 * Cloudflare Worker API + WebSocket para Bingo Virtual Pro (v1.11.0).
 *
 * Seguridad (ISO/IEC 27001 / LOPDP Ecuador):
 * - CORS restringido a orígenes explícitos (ALLOWED_ORIGINS).
 * - Autenticación por roles con comparación en tiempo constante:
 *   • ADMIN_API_KEY     -> rol 'admin' (acceso total)
 *   • TREASURER_API_KEY -> rol 'treasurer' (ventas, anulaciones, vendedores, arqueos, auditoría)
 *   • SELLER_API_KEY    -> rol 'seller' (solo registrar ventas y listar vendedores activos)
 * - Secretos de Telegram / Resend / ntfy / Meta leídos exclusivamente desde `env`.
 * - Consultas D1 siempre parametrizadas (.bind) y comisiones calculadas en el servidor.
 * - Cero borrado físico de ventas ni arqueos (solo anulaciones auditables).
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

function getAuthRole(request, env) {
  const auth = request.headers.get('Authorization') || '';
  const match = auth.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  const token = match[1];
  if (env.ADMIN_API_KEY && timingSafeEqual(token, env.ADMIN_API_KEY)) return 'admin';
  if (env.TREASURER_API_KEY && timingSafeEqual(token, env.TREASURER_API_KEY)) return 'treasurer';
  if (env.SELLER_API_KEY && timingSafeEqual(token, env.SELLER_API_KEY)) return 'seller';
  return null;
}

function hasRole(role, allowedRoles) {
  return Boolean(role && allowedRoles.includes(role));
}

function maskPhone(phone) {
  const d = String(phone || '').replace(/\D/g, '');
  if (d.length <= 4) return d;
  return `${'*'.repeat(Math.max(0, d.length - 4))}${d.slice(-4)}`;
}

async function logAudit(env, roomCode, actorRole, action, detail) {
  try {
    await env.DB.prepare(
      `INSERT INTO audit_logs (room_code, actor_role, action, detail, created_at)
       VALUES (?1, ?2, ?3, ?4, ?5)`
    )
      .bind(roomCode || null, actorRole || 'system', String(action).slice(0, 64), String(detail).slice(0, 500), new Date().toISOString())
      .run();
  } catch {
    // No interrumpir respuesta si D1 audit aún no existe
  }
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
    const role = getAuthRole(request, env);

    if (path === '/api/health') {
      return json({ status: 'ok', service: 'Bingo Virtual Pro API', version: '1.11.0', time: new Date().toISOString() }, 200, cors);
    }

    // WebSocket público de sala: /ws/room/:roomCode
    const wsMatch = path.match(/^\/ws\/room\/([A-Za-z0-9_-]{2,32})$/);
    if (wsMatch) {
      const roomCode = wsMatch[1].toUpperCase();
      const stub = env.BINGO_ROOMS.get(env.BINGO_ROOMS.idFromName(roomCode));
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

    // Verificación pública segura de tabla (sin exponer teléfonos) para validar premios en el Live
    const verifyMatch = path.match(/^\/api\/rooms\/([A-Za-z0-9_-]{2,32})\/verify\/([A-Za-z0-9_-]{3,24})$/);
    if (verifyMatch && request.method === 'GET') {
      const roomCode = verifyMatch[1].toUpperCase();
      const cardCode = verifyMatch[2].toUpperCase();
      const row = await env.DB.prepare(
        `SELECT c.code, c.variant, c.seed, c.free_center, c.card_type, c.mascot_id, c.mascot_name, c.mascot_emoji,
                s.payment_status, s.seller_name, s.course
         FROM cards c
         JOIN sales s ON s.id = c.sale_id
         WHERE c.room_code = ?1 AND c.code = ?2`
      )
        .bind(roomCode, cardCode)
        .first();
      if (!row) return json({ ok: false, found: false, error: 'Tabla no registrada en esta sala.' }, 404, cors);
      return json({
        ok: true,
        found: true,
        card: {
          code: row.code,
          variant: row.variant,
          seed: row.seed,
          freeCenter: Boolean(row.free_center),
          cardType: row.card_type || 'oficial',
          bonusOnlyQuinas: row.card_type === 'bonus',
          mascotId: row.mascot_id || '',
          mascotName: row.mascot_name || '',
          mascotEmoji: row.mascot_emoji || '',
          status: row.payment_status,
          eligibleToWin: row.payment_status === 'pagado',
          sellerName: row.seller_name,
          course: row.course,
        },
      }, 200, cors);
    }

    // Acciones administrativas de sala: draw / mark / unmark / undo / round / reset
    const actionMatch = path.match(/^\/api\/rooms\/([A-Za-z0-9_-]{2,32})\/(draw|mark|unmark|undo|round|reset)$/);
    if (actionMatch && request.method === 'POST') {
      if (!hasRole(role, ['admin'])) {
        return json({ ok: false, error: 'Solo el administrador/locutor puede modificar el bolillero.' }, 401, cors);
      }
      const [, rawCode, action] = actionMatch;
      const roomCode = rawCode.toUpperCase();
      const bodyText = await request.text();
      const stub = env.BINGO_ROOMS.get(env.BINGO_ROOMS.idFromName(roomCode));
      const resp = await stub.fetch(`https://room.internal/${action}?room=${encodeURIComponent(roomCode)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: bodyText || '{}',
      });
      if (resp.ok) {
        await logAudit(env, roomCode, role, `SALA_${action.toUpperCase()}`, bodyText ? bodyText.slice(0, 120) : 'ok');
      }
      return new Response(resp.body, { status: resp.status, headers: { 'Content-Type': 'application/json', ...cors } });
    }

    // Despachador de notificaciones (admin o tesorería)
    if (path === '/api/notify' && request.method === 'POST') {
      if (!hasRole(role, ['admin', 'treasurer'])) {
        return json({ ok: false, error: 'No autorizado.' }, 401, cors);
      }
      let body;
      try { body = await request.json(); } catch { return json({ ok: false, error: 'JSON inválido.' }, 400, cors); }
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
      if (!hasRole(role, ['admin', 'treasurer'])) {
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

    // --- VENDEDORES / LOCALES ALIADOS ---
    if (path === '/api/sellers' && request.method === 'GET') {
      if (!hasRole(role, ['admin', 'treasurer', 'seller'])) {
        return json({ ok: false, error: 'No autorizado.' }, 401, cors);
      }
      const roomCode = String(url.searchParams.get('roomCode') || 'LASALLE-01').toUpperCase().slice(0, 32);
      const { results } = await env.DB.prepare(
        `SELECT id, room_code, name, role, channel, course_or_sector, phone_masked, quota, commission_pct, status, created_at
         FROM sellers WHERE room_code = ?1 ORDER BY created_at DESC`
      )
        .bind(roomCode)
        .all();
      return json({ ok: true, sellers: results || [] }, 200, cors);
    }

    if (path === '/api/sellers' && request.method === 'POST') {
      if (!hasRole(role, ['admin', 'treasurer'])) {
        return json({ ok: false, error: 'Solo admin o tesorería puede crear vendedores.' }, 401, cors);
      }
      let b;
      try { b = await request.json(); } catch { return json({ ok: false, error: 'JSON inválido.' }, 400, cors); }
      const id = String(b.id || '').trim().slice(0, 32);
      const roomCode = String(b.roomCode || 'LASALLE-01').toUpperCase().slice(0, 32);
      const name = String(b.name || '').trim().slice(0, 120);
      if (!id || !name) return json({ ok: false, error: 'ID y nombre obligatorios.' }, 422, cors);

      const channel = ['fisico', 'virtual', 'ambos'].includes(b.channel) ? b.channel : 'ambos';
      const commPct = Math.max(0, Math.min(30, Number(b.commissionPct) || 0));
      const quota = Math.max(0, Math.min(5000, Math.floor(Number(b.quota) || 0)));
      const now = new Date().toISOString();

      await env.DB.prepare(
        `INSERT INTO sellers (id, room_code, name, role, channel, course_or_sector, phone_masked, quota, commission_pct, status, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, 'activo', ?10, ?10)
         ON CONFLICT(id) DO UPDATE SET
           name = excluded.name,
           role = excluded.role,
           channel = excluded.channel,
           course_or_sector = excluded.course_or_sector,
           quota = excluded.quota,
           commission_pct = excluded.commission_pct,
           updated_at = excluded.updated_at`
      )
        .bind(id, roomCode, name, String(b.role || 'Delegado de curso').slice(0, 60), channel, String(b.course || b.sector || '').slice(0, 80), maskPhone(b.phone), quota, commPct, now)
        .run();

      await logAudit(env, roomCode, role, 'VENDEDOR_GUARDADO', `${id} — ${name} (${channel}, ${commPct}%)`);
      return json({ ok: true, id }, 201, cors);
    }

    const sellerCommMatch = path.match(/^\/api\/sellers\/([A-Za-z0-9_-]{3,32})\/commission$/);
    if (sellerCommMatch && request.method === 'POST') {
      if (!hasRole(role, ['admin', 'treasurer'])) return json({ ok: false, error: 'No autorizado.' }, 401, cors);
      let b;
      try { b = await request.json(); } catch { return json({ ok: false, error: 'JSON inválido.' }, 400, cors); }
      const commPct = Math.max(0, Math.min(30, Number(b.commissionPct) || 0));
      const sellerId = sellerCommMatch[1];
      await env.DB.prepare(`UPDATE sellers SET commission_pct = ?1, updated_at = ?2 WHERE id = ?3`)
        .bind(commPct, new Date().toISOString(), sellerId)
        .run();
      await logAudit(env, String(b.roomCode || '').toUpperCase(), role, 'VENDEDOR_COMISION', `${sellerId} -> ${commPct}%`);
      return json({ ok: true, sellerId, commissionPct: commPct }, 200, cors);
    }

    // --- VENTAS (CON CÁLCULO AUTORITATIVO DE COMISIÓN EN SERVIDOR) ---
    if (path === '/api/sales' && request.method === 'GET') {
      if (!hasRole(role, ['admin', 'treasurer'])) return json({ ok: false, error: 'No autorizado.' }, 401, cors);
      const roomCode = String(url.searchParams.get('roomCode') || 'LASALLE-01').toUpperCase().slice(0, 32);
      const { results } = await env.DB.prepare(
        `SELECT id, room_code, buyer_name, buyer_phone_masked, course, seller_id, seller_name, channel, quantity, amount,
                commission_pct, commission_amount, net_amount, payment_method, payment_status, cancel_reason, cancelled_by, created_at
         FROM sales WHERE room_code = ?1 ORDER BY created_at DESC LIMIT 500`
      )
        .bind(roomCode)
        .all();
      return json({ ok: true, sales: results || [] }, 200, cors);
    }

    if (path === '/api/sales' && request.method === 'POST') {
      if (!hasRole(role, ['admin', 'treasurer', 'seller'])) {
        return json({ ok: false, error: 'No autorizado.' }, 401, cors);
      }
      let b;
      try { b = await request.json(); } catch { return json({ ok: false, error: 'JSON inválido.' }, 400, cors); }

      const id = String(b.id || '').slice(0, 32);
      const roomCode = String(b.roomCode || 'LASALLE-01').toUpperCase().slice(0, 32);
      const buyerName = String(b.buyerName || '').trim().slice(0, 120);
      const quantity = Math.max(1, Math.min(100, Math.floor(Number(b.quantity) || 1)));
      const bonusQty = Math.max(0, Math.min(35, Math.floor(Number(b.bonusQty) || 0)));
      const amount = Math.max(0, Number(b.amount) || 0);
      const channel = b.channel === 'fisico' ? 'fisico' : 'virtual';
      const status = ['reservado', 'pagado'].includes(b.status) ? b.status : 'reservado';
      const externalTxRef = String(b.externalTxRef || '').trim().toUpperCase().slice(0, 80);
      if (!id || !buyerName) return json({ ok: false, error: 'Datos de venta incompletos.' }, 422, cors);

      // Validación autoritativa de precio unitario y cupo máximo de sala en D1
      const roomRow = await env.DB.prepare(
        `SELECT card_price, max_total_cards FROM rooms WHERE code = ?1`
      ).bind(roomCode).first();
      const unitPrice = roomRow && Number(roomRow.card_price) > 0 ? Number(roomRow.card_price) : 1.0;
      const minExpectedAmount = Number((quantity * unitPrice).toFixed(2));
      if (amount + 0.001 < minExpectedAmount) {
        return json({
          ok: false,
          error: `Monto inválido: ${quantity} tabla(s) oficial(es) requieren al menos $${minExpectedAmount.toFixed(2)}.`,
        }, 422, cors);
      }
      if (roomRow && Number(roomRow.max_total_cards) > 0) {
        const capRow = await env.DB.prepare(
          `SELECT COALESCE(SUM(CASE WHEN official_qty > 0 THEN official_qty ELSE quantity END), 0) AS used
           FROM sales WHERE room_code = ?1 AND payment_status != 'anulado'`
        ).bind(roomCode).first();
        const usedCards = Number(capRow?.used) || 0;
        const maxTotal = Number(roomRow.max_total_cards);
        if (usedCards + quantity > maxTotal) {
          return json({
            ok: false,
            error: `Cupo máximo alcanzado: quedan ${Math.max(0, maxTotal - usedCards)} tabla(s) disponible(s) de ${maxTotal}.`,
          }, 409, cors);
        }
      }

      // Control anti-fraude: bloquear comprobante bancario duplicado en la misma sala
      if (externalTxRef) {
        const dupRef = await env.DB.prepare(
          `SELECT id FROM sales WHERE room_code = ?1 AND payment_status != 'anulado' AND UPPER(external_tx_ref) = ?2`
        ).bind(roomCode, externalTxRef).first();
        if (dupRef) {
          return json({
            ok: false,
            error: `Comprobante duplicado: "${externalTxRef}" ya está registrado en la venta ${dupRef.id}.`,
          }, 409, cors);
        }
      }

      // Cálculo autoritativo de comisión desde tabla sellers en servidor
      const sellerId = String(b.sellerId || '').trim().slice(0, 32);
      let sellerName = String(b.sellerName || 'Venta directa (Comité)').slice(0, 120);
      let commPct = 0;
      if (sellerId) {
        const sellerRow = await env.DB.prepare(`SELECT name, commission_pct, status FROM sellers WHERE id = ?1`).bind(sellerId).first();
        if (sellerRow) {
          if (sellerRow.status === 'suspendido') {
            return json({ ok: false, error: 'El vendedor seleccionado se encuentra suspendido.' }, 403, cors);
          }
          sellerName = sellerRow.name;
          commPct = Math.max(0, Math.min(30, Number(sellerRow.commission_pct) || 0));
        }
      }
      const commAmount = Number((amount * (commPct / 100)).toFixed(2));
      const netAmount = Number((amount - commAmount).toFixed(2));
      const now = new Date().toISOString();

      await env.DB.prepare(
        `INSERT INTO sales (id, room_code, buyer_name, buyer_phone_masked, course, seller_id, seller_name, channel,
                            quantity, official_qty, bonus_qty, amount, commission_pct, commission_amount, net_amount,
                            payment_method, payment_status, lopdp_consent, external_tx_ref, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, 1, ?18, ?19)`
      )
        .bind(id, roomCode, buyerName, maskPhone(b.buyerPhone), String(b.course || '').slice(0, 60), sellerId, sellerName, channel, quantity, quantity, bonusQty, amount, commPct, commAmount, netAmount, String(b.paymentMethod || 'Transferencia').slice(0, 40), status, externalTxRef, now)
        .run();

      // Insertar cartones asociados (tope estricto: oficiales + bonus)
      if (Array.isArray(b.cards)) {
        const maxInsert = Math.min(135, quantity + bonusQty);
        for (const c of b.cards.slice(0, maxInsert)) {
          if (!c?.code || !c?.signature) continue;
          const cardType = c.cardType === 'bonus' ? 'bonus' : 'oficial';
          await env.DB.prepare(
            `INSERT OR IGNORE INTO cards (code, sale_id, room_code, variant, seed, free_center, card_type, mascot_id, mascot_name, mascot_emoji, signature, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)`
          )
            .bind(
              String(c.code).toUpperCase().slice(0, 24),
              id,
              roomCode,
              c.variant === '90' ? '90' : '75',
              Number(c.seed) || 0,
              c.freeCenter === false ? 0 : 1,
              cardType,
              cardType === 'bonus' ? '' : String(c.mascotId || '').slice(0, 24),
              cardType === 'bonus' ? '' : String(c.mascotName || '').slice(0, 40),
              cardType === 'bonus' ? '' : String(c.mascotEmoji || '').slice(0, 12),
              String(c.signature).slice(0, 240),
              now
            )
            .run();
        }
      }

      await logAudit(env, roomCode, role, 'VENTA_CREADA', `${id} • ${sellerName} [${channel}] ${quantity} tabla(s) $${amount.toFixed(2)} (com $${commAmount.toFixed(2)})`);
      return json({ ok: true, id, commissionPct: commPct, commissionAmount: commAmount, netAmount }, 201, cors);
    }

    const saleStatusMatch = path.match(/^\/api\/sales\/([A-Za-z0-9_-]{3,32})\/status$/);
    if (saleStatusMatch && request.method === 'POST') {
      if (!hasRole(role, ['admin', 'treasurer'])) {
        return json({ ok: false, error: 'Solo admin o tesorería puede cambiar el estado o anular ventas.' }, 401, cors);
      }
      let b;
      try { b = await request.json(); } catch { return json({ ok: false, error: 'JSON inválido.' }, 400, cors); }
      const saleId = saleStatusMatch[1];
      const status = String(b.status || '');
      if (!['reservado', 'pagado', 'anulado'].includes(status)) {
        return json({ ok: false, error: 'Estado inválido.' }, 422, cors);
      }
      if (status === 'anulado') {
        const reason = String(b.cancelReason || '').trim().slice(0, 240);
        const by = String(b.cancelledBy || '').trim().slice(0, 80);
        if (!reason || !by) return json({ ok: false, error: 'Motivo y autorizador obligatorios para anular.' }, 422, cors);
        await env.DB.prepare(
          `UPDATE sales SET payment_status = 'anulado', cancel_reason = ?1, cancelled_by = ?2, cancelled_at = ?3 WHERE id = ?4`
        )
          .bind(reason, by, new Date().toISOString(), saleId)
          .run();
        await logAudit(env, String(b.roomCode || '').toUpperCase(), role, 'VENTA_ANULADA', `${saleId} — ${reason} (autorizó: ${by})`);
      } else {
        await env.DB.prepare(`UPDATE sales SET payment_status = ?1 WHERE id = ?2`).bind(status, saleId).run();
        await logAudit(env, String(b.roomCode || '').toUpperCase(), role, 'VENTA_ESTADO', `${saleId} -> ${status}`);
      }
      return json({ ok: true, id: saleId, status }, 200, cors);
    }

    // --- ENTREGAS DE CAJA / ARQUEOS ---
    if (path === '/api/settlements' && request.method === 'POST') {
      if (!hasRole(role, ['admin', 'treasurer'])) return json({ ok: false, error: 'No autorizado.' }, 401, cors);
      let b;
      try { b = await request.json(); } catch { return json({ ok: false, error: 'JSON inválido.' }, 400, cors); }
      const id = String(b.id || '').slice(0, 32);
      const roomCode = String(b.roomCode || 'LASALLE-01').toUpperCase().slice(0, 32);
      const sellerId = String(b.sellerId || '').slice(0, 32);
      const sellerName = String(b.sellerName || '').slice(0, 120);
      const amount = Number(b.amount) || 0;
      const receivedBy = String(b.receivedBy || '').trim().slice(0, 80);
      if (!id || !sellerId || !(amount > 0) || !receivedBy) {
        return json({ ok: false, error: 'Datos de entrega incompletos.' }, 422, cors);
      }
      await env.DB.prepare(
        `INSERT INTO settlements (id, room_code, seller_id, seller_name, amount, method, reference, received_by, note, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)`
      )
        .bind(id, roomCode, sellerId, sellerName, amount, String(b.method || 'Efectivo').slice(0, 40), String(b.reference || '').slice(0, 80), receivedBy, String(b.note || '').slice(0, 200), new Date().toISOString())
        .run();
      await logAudit(env, roomCode, role, 'ENTREGA_CAJA', `${id} — ${sellerName} $${amount.toFixed(2)} a ${receivedBy}`);
      return json({ ok: true, id }, 201, cors);
    }

    // --- BITÁCORA DE AUDITORÍA ---
    if (path === '/api/audit' && request.method === 'GET') {
      if (!hasRole(role, ['admin', 'treasurer'])) return json({ ok: false, error: 'No autorizado.' }, 401, cors);
      const roomCode = String(url.searchParams.get('roomCode') || '').toUpperCase().slice(0, 32);
      const stmt = roomCode
        ? env.DB.prepare(`SELECT id, room_code, actor_role, action, detail, created_at FROM audit_logs WHERE room_code = ?1 ORDER BY id DESC LIMIT 150`).bind(roomCode)
        : env.DB.prepare(`SELECT id, room_code, actor_role, action, detail, created_at FROM audit_logs ORDER BY id DESC LIMIT 150`);
      const { results } = await stmt.all();
      return json({ ok: true, logs: results || [] }, 200, cors);
    }

    return json({ ok: false, error: 'Ruta no encontrada.' }, 404, cors);
  },
};
