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
    'Access-Control-Max-Age': '600',
    'Vary': 'Origin',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Strict-Transport-Security': 'max-age=31536000; includeSubDomains; preload',
    'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
  };
}

// Límite de peticiones por IP en memoria del isolate (en producción combinar con regla WAF de Cloudflare)
const rateBuckets = new Map();
const MAX_BODY_BYTES = 64 * 1024;

function checkRateLimit(bucketKey, maxRequests = 15, windowMs = 15 * 60 * 1000) {
  const now = Date.now();
  const prev = rateBuckets.get(bucketKey);
  if (!prev || now > prev.resetAt) {
    rateBuckets.set(bucketKey, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSec: 0 };
  }
  prev.count += 1;
  if (prev.count > maxRequests) {
    return { allowed: false, retryAfterSec: Math.ceil((prev.resetAt - now) / 1000) };
  }
  if (rateBuckets.size > 2000) {
    for (const [k, v] of rateBuckets.entries()) {
      if (now > v.resetAt) rateBuckets.delete(k);
    }
  }
  return { allowed: true, retryAfterSec: 0 };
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

async function sha256Hex(text) {
  const enc = new TextEncoder();
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(String(text || '')));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex) {
  const clean = String(hex || '');
  const out = new Uint8Array(Math.floor(clean.length / 2));
  for (let i = 0; i < out.length; i++) out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  return out;
}

async function hashPasswordWorker(password, saltHex = '') {
  const salt = saltHex || bytesToHex(crypto.getRandomValues(new Uint8Array(16)));
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(String(password || '')), { name: 'PBKDF2' }, false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: hexToBytes(salt), iterations: 100000, hash: 'SHA-256' }, key, 256);
  return { hash: bytesToHex(new Uint8Array(bits)), salt, algo: 'PBKDF2-SHA256-100000' };
}

function getClientMeta(request) {
  return {
    ip: request.headers.get('CF-Connecting-IP') || request.headers.get('X-Forwarded-For') || '',
    ua: String(request.headers.get('User-Agent') || '').slice(0, 180),
  };
}

async function resolveAuthActor(request, env) {
  const auth = request.headers.get('Authorization') || '';
  const match = auth.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  const token = match[1];
  if (env.ADMIN_API_KEY && timingSafeEqual(token, env.ADMIN_API_KEY)) {
    return { role: 'admin', userId: '', username: 'api-admin', userName: 'API Admin', sellerId: '' };
  }
  if (env.TREASURER_API_KEY && timingSafeEqual(token, env.TREASURER_API_KEY)) {
    return { role: 'treasurer', userId: '', username: 'api-tesoreria', userName: 'API Tesorería', sellerId: '' };
  }
  if (env.SELLER_API_KEY && timingSafeEqual(token, env.SELLER_API_KEY)) {
    return { role: 'seller', userId: '', username: 'api-vendedor', userName: 'API Vendedor', sellerId: '' };
  }
  // Sesión real de usuario emitida por /api/auth/login (hash SHA-256 en D1)
  try {
    const tokenHash = await sha256Hex(token);
    const sess = await env.DB.prepare(
      `SELECT user_id, username, full_name, role, seller_id, expires_at, revoked_at
       FROM user_sessions WHERE token_hash = ?1`
    ).bind(tokenHash).first();
    if (!sess || sess.revoked_at) return null;
    if (Date.now() > new Date(sess.expires_at).getTime()) return null;
    const mappedRole =
      sess.role === 'superadmin' || sess.role === 'admin' || sess.role === 'presidente'
        ? 'admin'
        : sess.role === 'tesorero' || sess.role === 'tesoreria' || sess.role === 'vicepresidente'
          ? 'treasurer'
          : sess.role === 'vendedor'
            ? 'seller'
            : 'viewer';
    return {
      role: mappedRole,
      rawRole: sess.role,
      userId: sess.user_id,
      username: sess.username,
      userName: sess.full_name,
      sellerId: sess.seller_id || '',
      tokenHash,
    };
  } catch {
    return null;
  }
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

async function logAudit(env, roomCode, actorOrRole, action, detail, extra = {}) {
  const actor = typeof actorOrRole === 'object' && actorOrRole
    ? actorOrRole
    : { userId: '', username: String(actorOrRole || 'sistema'), userName: String(actorOrRole || 'Sistema'), role: String(actorOrRole || 'system') };
  try {
    await env.DB.prepare(
      `INSERT INTO audit_logs (room_code, user_id, username, user_name, actor_role, menu, action, entity_type, entity_id, detail, ip_address, user_agent, created_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)`
    )
      .bind(
        roomCode || null,
        actor.userId || '',
        actor.username || 'sistema',
        actor.userName || 'Sistema',
        actor.rawRole || actor.role || 'system',
        String(extra.menu || 'API').slice(0, 40),
        String(action).slice(0, 64),
        String(extra.entityType || '').slice(0, 32),
        String(extra.entityId || '').slice(0, 48),
        String(detail).slice(0, 500),
        String(extra.ip || '').slice(0, 64),
        String(extra.ua || '').slice(0, 180),
        new Date().toISOString()
      )
      .run();
  } catch {
    // Fallback compatible con esquema antiguo sin columnas extendidas
    try {
      await env.DB.prepare(
        `INSERT INTO audit_logs (room_code, actor_role, action, detail, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5)`
      ).bind(roomCode || null, actor.role || 'system', String(action).slice(0, 64), String(detail).slice(0, 500), new Date().toISOString()).run();
    } catch { /* noop */ }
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
    const actor = await resolveAuthActor(request, env);
    const role = actor ? actor.role : getAuthRole(request, env);
    const meta = getClientMeta(request);

    if (path === '/api/health') {
      return json({ status: 'ok', service: 'Bingo Virtual Pro API', version: '1.18.0', time: new Date().toISOString() }, 200, cors);
    }

    // Control de tamaño máximo de payload (anti-DoS)
    const contentLength = Number(request.headers.get('Content-Length') || 0);
    if (request.method === 'POST' && contentLength > MAX_BODY_BYTES) {
      return json({ ok: false, error: 'Solicitud demasiado grande (máximo 64 KB).' }, 413, cors);
    }

    // Rate limiting por IP en rutas sensibles (login, bootstrap, recuperación de tablas)
    if (
      request.method === 'POST' &&
      (path === '/api/auth/login' || path === '/api/auth/bootstrap' || /^\/api\/rooms\/[^/]+\/recover$/.test(path))
    ) {
      const ipKey = `${path}:${meta.ip || 'unknown'}`;
      const limit = path === '/api/auth/login' ? 12 : 20;
      const rl = checkRateLimit(ipKey, limit, 15 * 60 * 1000);
      if (!rl.allowed) {
        return json(
          { ok: false, error: `Demasiados intentos desde tu conexión. Espera ${rl.retryAfterSec} s.` },
          429,
          { ...cors, 'Retry-After': String(rl.retryAfterSec) }
        );
      }
    }

    // --- AUTENTICACIÓN DE USUARIOS / VENDEDORES LOCALES (PBKDF2-SHA256 + D1 SESSIONS) ---
    if (path === '/api/auth/bootstrap' && request.method === 'POST') {
      let b;
      try { b = await request.json(); } catch { return json({ ok: false, error: 'JSON inválido.' }, 400, cors); }
      const existing = await env.DB.prepare(`SELECT COUNT(*) AS cnt FROM users WHERE status != 'eliminado'`).first();
      if (Number(existing?.cnt) > 0) {
        return json({ ok: false, error: 'Ya existe un usuario administrador. Inicia sesión.' }, 409, cors);
      }
      const username = String(b.username || '').trim().toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 32);
      const fullName = String(b.name || '').trim().slice(0, 120);
      const password = String(b.password || '');
      const roomCode = String(b.roomCode || 'LASALLE-01').toUpperCase().slice(0, 32);
      if (username.length < 3 || !fullName || password.length < 8) {
        return json({ ok: false, error: 'Usuario (>=3), nombre y contraseña (>=8) obligatorios.' }, 422, cors);
      }
      const { hash, salt, algo } = await hashPasswordWorker(password);
      const id = `USR-${bytesToHex(crypto.getRandomValues(new Uint8Array(3))).toUpperCase()}`;
      const now = new Date().toISOString();
      await env.DB.prepare(
        `INSERT INTO users (id, room_code, username, full_name, role, password_hash, password_salt, password_algo, status, created_by, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, 'superadmin', ?5, ?6, ?7, 'activo', 'bootstrap', ?8, ?8)`
      ).bind(id, roomCode, username, fullName, hash, salt, algo, now).run();
      await logAudit(env, roomCode, { userId: id, username, userName: fullName, role: 'superadmin' }, 'ADMIN_BOOTSTRAP', `Super Admin inicial ${username}`, { menu: 'Acceso', entityType: 'usuario', entityId: id, ...meta });
      return json({ ok: true, id, username }, 201, cors);
    }

    if (path === '/api/auth/login' && request.method === 'POST') {
      let b;
      try { b = await request.json(); } catch { return json({ ok: false, error: 'JSON inválido.' }, 400, cors); }
      const username = String(b.username || '').trim().toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 32);
      const password = String(b.password || '');
      const user = await env.DB.prepare(`SELECT * FROM users WHERE username = ?1 AND status != 'eliminado'`).bind(username).first();
      if (!user) {
        await logAudit(env, null, { username: username || 'desconocido', userName: 'No registrado', role: 'desconocido' }, 'LOGIN_FALLIDO', 'Usuario no encontrado', { menu: 'Acceso', ...meta });
        return json({ ok: false, error: 'Usuario o contraseña incorrectos.' }, 401, cors);
      }
      if (user.status === 'suspendido') {
        await logAudit(env, user.room_code, { userId: user.id, username: user.username, userName: user.full_name, role: user.role }, 'LOGIN_FALLIDO', 'Cuenta suspendida', { menu: 'Acceso', ...meta });
        return json({ ok: false, error: 'Cuenta suspendida.' }, 403, cors);
      }
      if (user.locked_until && Date.now() < new Date(user.locked_until).getTime()) {
        return json({ ok: false, error: 'Cuenta bloqueada temporalmente por intentos fallidos.' }, 423, cors);
      }
      const { hash } = await hashPasswordWorker(password, user.password_salt);
      if (!timingSafeEqual(hash, user.password_hash)) {
        const attempts = Number(user.failed_attempts || 0) + 1;
        const lockUntil = attempts >= 5 ? new Date(Date.now() + 5 * 60 * 1000).toISOString() : '';
        await env.DB.prepare(`UPDATE users SET failed_attempts = ?1, locked_until = ?2, updated_at = ?3 WHERE id = ?4`)
          .bind(attempts, lockUntil, new Date().toISOString(), user.id).run();
        await logAudit(env, user.room_code, { userId: user.id, username: user.username, userName: user.full_name, role: user.role }, lockUntil ? 'LOGIN_BLOQUEADO' : 'LOGIN_FALLIDO', `Intento fallido #${attempts}`, { menu: 'Acceso', ...meta });
        return json({ ok: false, error: lockUntil ? 'Cuenta bloqueada por 5 minutos.' : 'Usuario o contraseña incorrectos.' }, lockUntil ? 423 : 401, cors);
      }

      const rawToken = bytesToHex(crypto.getRandomValues(new Uint8Array(32)));
      const tokenHash = await sha256Hex(rawToken);
      const now = new Date().toISOString();
      const expiresAt = new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString();
      await env.DB.prepare(`UPDATE users SET failed_attempts = 0, locked_until = '', last_login_at = ?1, updated_at = ?1 WHERE id = ?2`).bind(now, user.id).run();
      await env.DB.prepare(
        `INSERT INTO user_sessions (token_hash, user_id, username, full_name, role, seller_id, room_code, ip_address, user_agent, created_at, expires_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)`
      ).bind(tokenHash, user.id, user.username, user.full_name, user.role, user.seller_id || '', user.room_code, meta.ip, meta.ua, now, expiresAt).run();
      await logAudit(env, user.room_code, { userId: user.id, username: user.username, userName: user.full_name, role: user.role }, 'LOGIN_OK', 'Ingreso exitoso', { menu: 'Acceso', entityType: 'usuario', entityId: user.id, ...meta });

      return json({
        ok: true,
        token: rawToken,
        user: { id: user.id, username: user.username, name: user.full_name, role: user.role, sellerId: user.seller_id || '', roomCode: user.room_code, expiresAt },
      }, 200, cors);
    }

    if (path === '/api/auth/logout' && request.method === 'POST') {
      if (actor?.tokenHash) {
        await env.DB.prepare(`UPDATE user_sessions SET revoked_at = ?1 WHERE token_hash = ?2`).bind(new Date().toISOString(), actor.tokenHash).run();
        await logAudit(env, null, actor, 'LOGOUT', 'Cierre de sesión', { menu: 'Acceso', ...meta });
      }
      return json({ ok: true }, 200, cors);
    }

    if (path === '/api/auth/me' && request.method === 'GET') {
      if (!actor) return json({ ok: false, error: 'No autenticado.' }, 401, cors);
      return json({ ok: true, user: actor }, 200, cors);
    }

    // --- CRUD DE USUARIOS (SOLO ADMIN) ---
    if (path === '/api/users' && request.method === 'GET') {
      if (!hasRole(role, ['admin'])) return json({ ok: false, error: 'Solo administrador.' }, 401, cors);
      const { results } = await env.DB.prepare(
        `SELECT id, room_code, username, full_name, role, seller_id, status, delete_reason, last_login_at, created_at FROM users ORDER BY created_at DESC`
      ).all();
      return json({ ok: true, users: results || [] }, 200, cors);
    }

    if (path === '/api/users' && request.method === 'POST') {
      if (!hasRole(role, ['admin'])) return json({ ok: false, error: 'Solo administrador.' }, 401, cors);
      let b;
      try { b = await request.json(); } catch { return json({ ok: false, error: 'JSON inválido.' }, 400, cors); }
      const username = String(b.username || '').trim().toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 32);
      const fullName = String(b.name || '').trim().slice(0, 120);
      const uRole = ['admin', 'tesoreria', 'locutor', 'vendedor'].includes(b.role) ? b.role : 'vendedor';
      const password = String(b.password || '');
      if (username.length < 3 || !fullName || password.length < 8) {
        return json({ ok: false, error: 'Datos de usuario inválidos (clave mín. 8 caracteres).' }, 422, cors);
      }
      const { hash, salt, algo } = await hashPasswordWorker(password);
      const id = `USR-${bytesToHex(crypto.getRandomValues(new Uint8Array(3))).toUpperCase()}`;
      const roomCode = String(b.roomCode || 'LASALLE-01').toUpperCase().slice(0, 32);
      const now = new Date().toISOString();
      await env.DB.prepare(
        `INSERT INTO users (id, room_code, username, full_name, role, seller_id, password_hash, password_salt, password_algo, status, created_by, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, 'activo', ?10, ?11, ?11)`
      ).bind(id, roomCode, username, fullName, uRole, String(b.sellerId || '').slice(0, 32), hash, salt, algo, actor?.username || 'admin', now).run();
      await logAudit(env, roomCode, actor || role, 'USUARIO_CREADO', `${username} (${fullName}) rol=${uRole}`, { menu: 'Usuarios', entityType: 'usuario', entityId: id, ...meta });
      return json({ ok: true, id, username }, 201, cors);
    }

    const userUpdateMatch = path.match(/^\/api\/users\/([A-Za-z0-9_-]{3,32})\/(update|password|delete)$/);
    if (userUpdateMatch && request.method === 'POST') {
      if (!hasRole(role, ['admin'])) return json({ ok: false, error: 'Solo administrador.' }, 401, cors);
      const [, userId, op] = userUpdateMatch;
      let b;
      try { b = await request.json(); } catch { return json({ ok: false, error: 'JSON inválido.' }, 400, cors); }
      const now = new Date().toISOString();
      if (op === 'update') {
        const uRole = ['admin', 'tesoreria', 'locutor', 'vendedor'].includes(b.role) ? b.role : 'vendedor';
        const status = ['activo', 'suspendido'].includes(b.status) ? b.status : 'activo';
        await env.DB.prepare(`UPDATE users SET full_name = ?1, role = ?2, seller_id = ?3, status = ?4, updated_at = ?5 WHERE id = ?6`)
          .bind(String(b.name || '').trim().slice(0, 120), uRole, String(b.sellerId || '').slice(0, 32), status, now, userId).run();
        await logAudit(env, null, actor || role, 'USUARIO_EDITADO', `${userId} rol=${uRole} estado=${status}`, { menu: 'Usuarios', entityType: 'usuario', entityId: userId, ...meta });
      } else if (op === 'password') {
        const pw = String(b.password || '');
        if (pw.length < 8) return json({ ok: false, error: 'Mínimo 8 caracteres.' }, 422, cors);
        const { hash, salt, algo } = await hashPasswordWorker(pw);
        await env.DB.prepare(`UPDATE users SET password_hash = ?1, password_salt = ?2, password_algo = ?3, failed_attempts = 0, locked_until = '', updated_at = ?4 WHERE id = ?5`)
          .bind(hash, salt, algo, now, userId).run();
        await logAudit(env, null, actor || role, 'USUARIO_CLAVE_RESET', `Clave restablecida para ${userId}`, { menu: 'Usuarios', entityType: 'usuario', entityId: userId, ...meta });
      } else if (op === 'delete') {
        const reason = String(b.reason || '').trim().slice(0, 240);
        if (!reason) return json({ ok: false, error: 'Motivo obligatorio.' }, 422, cors);
        await env.DB.prepare(`UPDATE users SET status = 'eliminado', delete_reason = ?1, updated_at = ?2 WHERE id = ?3`).bind(reason, now, userId).run();
        await logAudit(env, null, actor || role, 'USUARIO_ELIMINADO', `${userId} archivado: ${reason}`, { menu: 'Usuarios', entityType: 'usuario', entityId: userId, ...meta });
      }
      return json({ ok: true, id: userId }, 200, cors);
    }

    if (path === '/api/audit/event' && request.method === 'POST') {
      if (!actor) return json({ ok: false, error: 'No autenticado.' }, 401, cors);
      let b;
      try { b = await request.json(); } catch { return json({ ok: false, error: 'JSON inválido.' }, 400, cors); }
      await logAudit(env, String(b.roomCode || '').toUpperCase(), actor, String(b.action || 'MENU_INGRESO').slice(0, 64), String(b.detail || '').slice(0, 400), { menu: b.menu || 'General', entityType: b.entityType || '', entityId: b.entityId || '', ...meta });
      return json({ ok: true }, 201, cors);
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

    // Recuperación pública segura LOPDP (código exacto, celular COMPLETO o cédula de 10 dígitos via hash SHA-256)
    const recoverMatch = path.match(/^\/api\/rooms\/([A-Za-z0-9_-]{2,32})\/recover$/);
    if (recoverMatch && request.method === 'POST') {
      const roomCode = recoverMatch[1].toUpperCase();
      let b;
      try { b = await request.json(); } catch { return json({ ok: false, error: 'JSON inválido.' }, 400, cors); }
      const raw = String(b.query || '').trim();
      const digits = raw.replace(/\D/g, '');
      const upper = raw.toUpperCase();

      let rows = [];
      if (/^[A-Z]{2,5}-[A-Z0-9]{4,}$/.test(upper)) {
        const res = await env.DB.prepare(
          `SELECT c.code, c.variant, c.seed, c.free_center, c.card_type, c.mascot_id, c.mascot_name, c.mascot_emoji
           FROM cards c JOIN sales s ON s.id = c.sale_id
           WHERE c.room_code = ?1 AND s.payment_status != 'anulado' AND c.code = ?2`
        ).bind(roomCode, upper).all();
        rows = res.results || [];
      } else if (digits.length >= 9 && digits.length <= 15) {
        const normPhone = digits.length === 10 && digits.startsWith('0') ? `593${digits.slice(1)}` : digits.length === 9 && digits.startsWith('9') ? `593${digits}` : digits;
        const phoneHash = await sha256Hex(`LOPDP-EC::${roomCode}::${normPhone}`);
        const idHash = digits.length === 10 ? await sha256Hex(`LOPDP-EC::${roomCode}::${digits}`) : '';
        const res = await env.DB.prepare(
          `SELECT c.code, c.variant, c.seed, c.free_center, c.card_type, c.mascot_id, c.mascot_name, c.mascot_emoji
           FROM cards c JOIN sales s ON s.id = c.sale_id
           WHERE c.room_code = ?1 AND s.payment_status != 'anulado'
             AND (s.buyer_phone_hash = ?2 OR (?3 != '' AND s.buyer_id_hash = ?3))`
        ).bind(roomCode, phoneHash, idHash).all();
        rows = res.results || [];
      } else {
        return json({ ok: false, error: 'Ingresa tu código exacto, celular completo (10 dígitos) o cédula (10 dígitos).' }, 422, cors);
      }

      // Nunca devuelve teléfonos, cédulas ni nombres completos (minimización LOPDP)
      return json({
        ok: true,
        cards: rows.map((r) => ({
          code: r.code, variant: r.variant, seed: r.seed, freeCenter: Boolean(r.free_center),
          cardType: r.card_type || 'oficial', mascotId: r.mascot_id || '', mascotName: r.mascot_name || '', mascotEmoji: r.mascot_emoji || '',
        })),
      }, 200, cors);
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

      const phoneDigits = String(b.buyerPhone || '').replace(/\D/g, '');
      const normPhone = phoneDigits.length === 10 && phoneDigits.startsWith('0') ? `593${phoneDigits.slice(1)}` : phoneDigits.length === 9 && phoneDigits.startsWith('9') ? `593${phoneDigits}` : phoneDigits;
      const buyerPhoneHash = normPhone.length >= 9 ? await sha256Hex(`LOPDP-EC::${roomCode}::${normPhone}`) : '';
      const buyerIdHash = String(b.buyerIdHash || '').slice(0, 64);
      const buyerIdMasked = String(b.buyerIdMasked || '').slice(0, 16);

      await env.DB.prepare(
        `INSERT INTO sales (id, room_code, buyer_name, buyer_phone_masked, buyer_phone_hash, buyer_id_hash, buyer_id_masked, course, seller_id, seller_name, channel,
                            quantity, official_qty, bonus_qty, amount, commission_pct, commission_amount, net_amount,
                            payment_method, payment_status, lopdp_consent, external_tx_ref, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, 1, ?21, ?22)`
      )
        .bind(id, roomCode, buyerName, maskPhone(b.buyerPhone), buyerPhoneHash, buyerIdHash, buyerIdMasked, String(b.course || '').slice(0, 60), sellerId, sellerName, channel, quantity, quantity, bonusQty, amount, commPct, commAmount, netAmount, String(b.paymentMethod || 'Transferencia').slice(0, 40), status, externalTxRef, now)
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

    // --- CRUD EXTRA: VENDEDORES (EDIT/DELETE), VENTAS (EDIT), ENTREGAS (EDIT/VOID) ---
    const sellerCrudMatch = path.match(/^\/api\/sellers\/([A-Za-z0-9_-]{3,32})\/(update|delete)$/);
    if (sellerCrudMatch && request.method === 'POST') {
      if (!hasRole(role, ['admin', 'treasurer'])) return json({ ok: false, error: 'No autorizado.' }, 401, cors);
      const [, sellerId, op] = sellerCrudMatch;
      let b;
      try { b = await request.json(); } catch { return json({ ok: false, error: 'JSON inválido.' }, 400, cors); }
      const now = new Date().toISOString();
      if (op === 'update') {
        const commPct = Math.max(0, Math.min(30, Number(b.commissionPct) || 0));
        await env.DB.prepare(
          `UPDATE sellers SET name = ?1, role = ?2, channel = ?3, course_or_sector = ?4, quota = ?5, commission_pct = ?6, updated_at = ?7 WHERE id = ?8`
        ).bind(String(b.name || '').trim().slice(0, 120), String(b.role || '').slice(0, 60), ['fisico', 'virtual', 'ambos'].includes(b.channel) ? b.channel : 'ambos', String(b.course || '').slice(0, 80), Math.max(0, Math.floor(Number(b.quota) || 0)), commPct, now, sellerId).run();
        await logAudit(env, String(b.roomCode || '').toUpperCase(), actor || role, 'VENDEDOR_EDITADO', `${sellerId} actualizado`, { menu: 'Vendedores', entityType: 'vendedor', entityId: sellerId, ...meta });
      } else {
        const reason = String(b.reason || '').trim().slice(0, 240);
        if (!reason) return json({ ok: false, error: 'Motivo obligatorio.' }, 422, cors);
        await env.DB.prepare(`UPDATE sellers SET status = 'eliminado', delete_reason = ?1, deleted_by = ?2, deleted_at = ?3, updated_at = ?3 WHERE id = ?4`)
          .bind(reason, actor?.username || role, now, sellerId).run();
        await logAudit(env, String(b.roomCode || '').toUpperCase(), actor || role, 'VENDEDOR_ELIMINADO', `${sellerId} archivado: ${reason}`, { menu: 'Vendedores', entityType: 'vendedor', entityId: sellerId, ...meta });
      }
      return json({ ok: true, id: sellerId }, 200, cors);
    }

    const saleUpdateMatch = path.match(/^\/api\/sales\/([A-Za-z0-9_-]{3,32})\/update$/);
    if (saleUpdateMatch && request.method === 'POST') {
      if (!hasRole(role, ['admin', 'treasurer'])) return json({ ok: false, error: 'No autorizado.' }, 401, cors);
      const saleId = saleUpdateMatch[1];
      let b;
      try { b = await request.json(); } catch { return json({ ok: false, error: 'JSON inválido.' }, 400, cors); }
      const extRef = String(b.externalTxRef || '').trim().toUpperCase().slice(0, 80);
      if (extRef) {
        const dup = await env.DB.prepare(`SELECT id FROM sales WHERE id != ?1 AND payment_status != 'anulado' AND UPPER(external_tx_ref) = ?2`).bind(saleId, extRef).first();
        if (dup) return json({ ok: false, error: `Comprobante duplicado en ${dup.id}.` }, 409, cors);
      }
      await env.DB.prepare(
        `UPDATE sales SET buyer_name = ?1, course = ?2, buyer_phone_masked = ?3, payment_method = ?4, external_tx_ref = ?5, updated_by = ?6, updated_at = ?7 WHERE id = ?8`
      ).bind(String(b.buyerName || '').trim().slice(0, 120), String(b.course || '').slice(0, 60), maskPhone(b.buyerPhone), String(b.paymentMethod || '').slice(0, 40), extRef, actor?.username || role, new Date().toISOString(), saleId).run();
      await logAudit(env, String(b.roomCode || '').toUpperCase(), actor || role, 'VENTA_EDITADA', `${saleId}: ${String(b.reason || 'editada').slice(0, 180)}`, { menu: 'Ventas', entityType: 'venta', entityId: saleId, ...meta });
      return json({ ok: true, id: saleId }, 200, cors);
    }

    const settleCrudMatch = path.match(/^\/api\/settlements\/([A-Za-z0-9_-]{3,32})\/(update|void)$/);
    if (settleCrudMatch && request.method === 'POST') {
      if (!hasRole(role, ['admin', 'treasurer'])) return json({ ok: false, error: 'No autorizado.' }, 401, cors);
      const [, settleId, op] = settleCrudMatch;
      let b;
      try { b = await request.json(); } catch { return json({ ok: false, error: 'JSON inválido.' }, 400, cors); }
      const now = new Date().toISOString();
      if (op === 'update') {
        const amt = Number(b.amount) || 0;
        if (!(amt > 0)) return json({ ok: false, error: 'Monto inválido.' }, 422, cors);
        await env.DB.prepare(`UPDATE settlements SET amount = ?1, method = ?2, reference = ?3, received_by = ?4, updated_at = ?5 WHERE id = ?6`)
          .bind(amt, String(b.method || 'Efectivo').slice(0, 40), String(b.reference || '').slice(0, 80), String(b.receivedBy || '').slice(0, 80), now, settleId).run();
        await logAudit(env, String(b.roomCode || '').toUpperCase(), actor || role, 'ENTREGA_EDITADA', `${settleId} $${amt.toFixed(2)}: ${String(b.reason || '').slice(0, 120)}`, { menu: 'Vendedores', entityType: 'entrega', entityId: settleId, ...meta });
      } else {
        const reason = String(b.reason || '').trim().slice(0, 240);
        if (!reason) return json({ ok: false, error: 'Motivo obligatorio.' }, 422, cors);
        await env.DB.prepare(`UPDATE settlements SET status = 'anulado', cancel_reason = ?1, cancelled_by = ?2, cancelled_at = ?3 WHERE id = ?4`)
          .bind(reason, actor?.username || role, now, settleId).run();
        await logAudit(env, String(b.roomCode || '').toUpperCase(), actor || role, 'ENTREGA_ANULADA', `${settleId}: ${reason}`, { menu: 'Vendedores', entityType: 'entrega', entityId: settleId, ...meta });
      }
      return json({ ok: true, id: settleId }, 200, cors);
    }

    // --- CRUD DE ROLES (EXCLUSIVO SUPER ADMIN) ---
    if (path === '/api/roles' && request.method === 'GET') {
      if (!actor) return json({ ok: false, error: 'No autenticado.' }, 401, cors);
      const { results } = await env.DB.prepare(`SELECT * FROM roles ORDER BY is_system_protected DESC, label ASC`).all();
      return json({ ok: true, roles: results || [] }, 200, cors);
    }

    if (path === '/api/roles' && request.method === 'POST') {
      if (!hasRole(role, ['admin']) || (actor?.rawRole && actor.rawRole !== 'superadmin')) {
        return json({ ok: false, error: 'Solo el Super Admin puede gestionar roles.' }, 403, cors);
      }
      let b;
      try { b = await request.json(); } catch { return json({ ok: false, error: 'JSON inválido.' }, 400, cors); }
      const id = String(b.id || b.label || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_').slice(0, 32);
      if (!id || id === 'superadmin' || !b.label) return json({ ok: false, error: 'ID/nombre de rol inválido.' }, 422, cors);
      const now = new Date().toISOString();
      await env.DB.prepare(
        `INSERT INTO roles (id, label, description, badge, menus_json, capabilities_json, is_system_protected, status, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, 0, 'activo', ?7, ?7)
         ON CONFLICT(id) DO UPDATE SET label = excluded.label, description = excluded.description, badge = excluded.badge,
           menus_json = excluded.menus_json, capabilities_json = excluded.capabilities_json, updated_at = excluded.updated_at`
      ).bind(id, String(b.label).slice(0, 48), String(b.description || '').slice(0, 200), String(b.badge || 'badge-neutral').slice(0, 24), JSON.stringify(b.menus || []), JSON.stringify(b.capabilities || {}), now).run();
      await logAudit(env, null, actor || role, 'ROL_GUARDADO', `Rol ${id} (${b.label})`, { menu: 'Usuarios y Roles', entityType: 'rol', entityId: id, ...meta });
      return json({ ok: true, id }, 201, cors);
    }

    // --- INFORMES OFICIALES SELLADOS (APPEND-ONLY, SHA-256) ---
    if (path === '/api/reports' && request.method === 'GET') {
      if (!hasRole(role, ['admin', 'treasurer'])) return json({ ok: false, error: 'No autorizado.' }, 401, cors);
      const { results } = await env.DB.prepare(
        `SELECT id, room_code, report_type, note, issued_by_username, issued_by_name, issued_by_role, sha256_seal, issued_at
         FROM official_reports ORDER BY issued_at DESC LIMIT 100`
      ).all();
      return json({ ok: true, reports: results || [] }, 200, cors);
    }

    if (path === '/api/reports' && request.method === 'POST') {
      if (!hasRole(role, ['admin', 'treasurer'])) return json({ ok: false, error: 'No autorizado.' }, 401, cors);
      let b;
      try { b = await request.json(); } catch { return json({ ok: false, error: 'JSON inválido.' }, 400, cors); }
      const snapshotJson = JSON.stringify(b.snapshot || {});
      const seal = await sha256Hex(snapshotJson);
      const id = String(b.id || `INF-${bytesToHex(crypto.getRandomValues(new Uint8Array(3))).toUpperCase()}`).slice(0, 32);
      const roomCode = String(b.roomCode || 'LASALLE-01').toUpperCase().slice(0, 32);
      const now = new Date().toISOString();
      await env.DB.prepare(
        `INSERT INTO official_reports (id, room_code, report_type, note, issued_by_id, issued_by_username, issued_by_name, issued_by_role, sha256_seal, snapshot_json, issued_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)`
      ).bind(id, roomCode, String(b.type || 'pre_sorteo').slice(0, 32), String(b.note || '').slice(0, 240), actor?.userId || '', actor?.username || role, actor?.userName || role, actor?.rawRole || role, seal, snapshotJson, now).run();
      await logAudit(env, roomCode, actor || role, 'INFORME_EMITIDO', `Folio ${id} sellado SHA-256`, { menu: 'Informes', entityType: 'informe', entityId: id, ...meta });
      return json({ ok: true, id, sha256: seal }, 201, cors);
    }

    // --- HISTORIAL DE ACUMULADOS ---
    if (path === '/api/accumulated' && request.method === 'POST') {
      if (!hasRole(role, ['admin', 'treasurer'])) return json({ ok: false, error: 'No autorizado.' }, 401, cors);
      let b;
      try { b = await request.json(); } catch { return json({ ok: false, error: 'JSON inválido.' }, 400, cors); }
      const id = `ACU-${bytesToHex(crypto.getRandomValues(new Uint8Array(3))).toUpperCase()}`;
      const roomCode = String(b.roomCode || 'LASALLE-01').toUpperCase().slice(0, 32);
      await env.DB.prepare(
        `INSERT INTO accumulated_rounds (id, room_code, week_count, mode, prev_pool, new_pool, shortfall, declared_by_username, declared_by_name, declared_by_role, note, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)`
      ).bind(id, roomCode, Number(b.weekCount) || 1, String(b.mode || 'duplicar_con_tope').slice(0, 40), Number(b.prevPool) || 0, Number(b.newPool) || 0, Number(b.shortfall) || 0, actor?.username || role, actor?.userName || role, actor?.rawRole || role, String(b.note || '').slice(0, 240), new Date().toISOString()).run();
      await logAudit(env, roomCode, actor || role, 'ACUMULADO_DECLARADO', `Pozo $${Number(b.prevPool || 0).toFixed(2)} -> $${Number(b.newPool || 0).toFixed(2)}`, { menu: 'Informes', entityType: 'acumulado', entityId: id, ...meta });
      return json({ ok: true, id }, 201, cors);
    }

    // --- BITÁCORA DE AUDITORÍA ---
    if (path === '/api/audit' && request.method === 'GET') {
      if (!hasRole(role, ['admin', 'treasurer'])) return json({ ok: false, error: 'No autorizado.' }, 401, cors);
      const roomCode = String(url.searchParams.get('roomCode') || '').toUpperCase().slice(0, 32);
      const stmt = roomCode
        ? env.DB.prepare(`SELECT id, room_code, user_id, username, user_name, actor_role, menu, action, entity_type, entity_id, detail, ip_address, created_at FROM audit_logs WHERE room_code = ?1 ORDER BY id DESC LIMIT 300`).bind(roomCode)
        : env.DB.prepare(`SELECT id, room_code, user_id, username, user_name, actor_role, menu, action, entity_type, entity_id, detail, ip_address, created_at FROM audit_logs ORDER BY id DESC LIMIT 300`);
      const { results } = await stmt.all();
      return json({ ok: true, logs: results || [] }, 200, cors);
    }

    return json({ ok: false, error: 'Ruta no encontrada.' }, 404, cors);
  },
};
