/**
 * Adaptador real para conectar el frontend con backend en la nube:
 * - Cloudflare Worker + Durable Object WebSocket + D1 (recomendado Free Tier sin pausa)
 * - Supabase Postgres + Realtime (alternativa visual)
 *
 * SEGURIDAD (ISO/IEC 27001 / LOPDP):
 * - La clave temporal de operador (ADMIN / TREASURER / SELLER) se almacena
 *   ÚNICAMENTE en sessionStorage (se borra al cerrar la pestaña), jamás en código ni localStorage.
 */

const SESSION_KEY_NAME = 'bingo_virtual_cloud_session_key';
let activeSocket = null;

export function getSessionApiKey() {
  try {
    return sessionStorage.getItem(SESSION_KEY_NAME) || '';
  } catch {
    return '';
  }
}

export function setSessionApiKey(key) {
  try {
    const clean = String(key || '').trim();
    if (clean) sessionStorage.setItem(SESSION_KEY_NAME, clean);
    else sessionStorage.removeItem(SESSION_KEY_NAME);
  } catch {
    // noop
  }
}

export function clearSessionApiKey() {
  setSessionApiKey('');
}

function getWorkerBase(cloudConfig) {
  const base = String(cloudConfig?.workerBaseUrl || '').trim().replace(/\/+$/, '');
  if (!/^https:\/\//i.test(base) && !/^http:\/\/localhost/i.test(base)) return '';
  return base;
}

function buildAuthHeaders() {
  const key = getSessionApiKey();
  const headers = { 'Content-Type': 'application/json' };
  if (key) headers.Authorization = `Bearer ${key}`;
  return headers;
}

function isCloudflareReady(cloudConfig) {
  return cloudConfig?.mode === 'cloudflare' && Boolean(getWorkerBase(cloudConfig));
}

export function connectCloudRoom({ cloudConfig, onEvent, onStatus }) {
  disconnectCloudRoom();
  const mode = cloudConfig?.mode || 'local';

  if (mode === 'local') {
    onStatus?.({ connected: false, mode: 'local', message: 'Modo local activo (multi-pestaña instantáneo).' });
    return;
  }

  if (mode === 'cloudflare') {
    const base = getWorkerBase(cloudConfig);
    const room = encodeURIComponent(String(cloudConfig.roomCode || 'LASALLE-01').trim());
    if (!base) {
      onStatus?.({ connected: false, mode: 'cloudflare', message: 'URL del Worker inválida (debe iniciar con https://).' });
      return;
    }
    const wsUrl = base.replace(/^http/i, 'ws') + `/ws/room/${room}`;
    try {
      activeSocket = new WebSocket(wsUrl);
      onStatus?.({ connected: false, mode: 'cloudflare', message: 'Conectando a sala en Cloudflare...' });

      activeSocket.addEventListener('open', () => {
        onStatus?.({ connected: true, mode: 'cloudflare', message: `Conectado en vivo (${cloudConfig.roomCode}).` });
      });
      activeSocket.addEventListener('message', (evt) => {
        try {
          const data = JSON.parse(evt.data);
          onEvent?.(data);
        } catch {
          // Ignorar tramas malformadas
        }
      });
      activeSocket.addEventListener('close', () => {
        onStatus?.({ connected: false, mode: 'cloudflare', message: 'Conexión WebSocket cerrada.' });
      });
      activeSocket.addEventListener('error', () => {
        onStatus?.({ connected: false, mode: 'cloudflare', message: 'No se pudo conectar al Worker (verifique despliegue y CORS).' });
      });
    } catch (err) {
      onStatus?.({ connected: false, mode: 'cloudflare', message: `Error de conexión: ${err.message}` });
    }
    return;
  }

  if (mode === 'supabase') {
    const url = String(cloudConfig.supabaseUrl || '').trim();
    if (!/^https:\/\//i.test(url) || !cloudConfig.supabaseAnonKey) {
      onStatus?.({
        connected: false,
        mode: 'supabase',
        message: 'Complete Supabase URL y clave pública anon en Configuración.',
      });
      return;
    }
    onStatus?.({
      connected: false,
      mode: 'supabase',
      message: 'Credenciales de Supabase guardadas. Consulta backend/supabase/schema.sql para activar Realtime.',
    });
  }
}

export function disconnectCloudRoom() {
  if (activeSocket) {
    try { activeSocket.close(); } catch { /* noop */ }
    activeSocket = null;
  }
}

export async function testCloudHealth(workerBaseUrl) {
  const base = String(workerBaseUrl || '').trim().replace(/\/+$/, '');
  if (!base) return { ok: false, message: 'Ingrese la URL del Worker.' };
  try {
    const resp = await fetch(`${base}/api/health`);
    if (!resp.ok) return { ok: false, message: `Servidor respondió HTTP ${resp.status}.` };
    const data = await resp.json();
    return { ok: true, message: `En línea: ${data.service || 'Bingo API'} v${data.version || ''} (${data.status || 'ok'}).` };
  } catch (err) {
    return { ok: false, message: `Sin respuesta: ${err.message}` };
  }
}

async function postCloudJson(cloudConfig, path, body) {
  if (!isCloudflareReady(cloudConfig) || !getSessionApiKey()) {
    return { ok: false, skipped: true };
  }
  const base = getWorkerBase(cloudConfig);
  try {
    const resp = await fetch(`${base}${path}`, {
      method: 'POST',
      headers: buildAuthHeaders(),
      body: JSON.stringify(body || {}),
    });
    const data = await resp.json().catch(() => ({}));
    return { ok: resp.ok, status: resp.status, data };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export function sendRoomActionToCloud(cloudConfig, action, payload = {}) {
  const room = encodeURIComponent(String(cloudConfig?.roomCode || 'LASALLE-01').trim());
  return postCloudJson(cloudConfig, `/api/rooms/${room}/${action}`, payload);
}

export function syncSellerToCloud(cloudConfig, seller) {
  return postCloudJson(cloudConfig, '/api/sellers', {
    ...seller,
    roomCode: cloudConfig?.roomCode || 'LASALLE-01',
  });
}

export function syncSellerCommissionToCloud(cloudConfig, sellerId, commissionPct) {
  return postCloudJson(cloudConfig, `/api/sellers/${encodeURIComponent(sellerId)}/commission`, {
    commissionPct,
    roomCode: cloudConfig?.roomCode || 'LASALLE-01',
  });
}

export function syncSaleToCloud(cloudConfig, sale) {
  const officialCount = typeof sale.officialQty === 'number'
    ? sale.officialQty
    : (sale.cards || []).filter((c) => c.cardType !== 'bonus').length || 1;
  const bonusCount = typeof sale.bonusQty === 'number'
    ? sale.bonusQty
    : (sale.cards || []).filter((c) => c.cardType === 'bonus').length;
  return postCloudJson(cloudConfig, '/api/sales', {
    id: sale.id,
    roomCode: cloudConfig?.roomCode || 'LASALLE-01',
    buyerName: sale.buyerName,
    buyerPhone: sale.buyerPhone,
    buyerIdHash: sale.buyerIdHash || '',
    buyerIdMasked: sale.buyerIdMasked || '',
    course: sale.course || '',
    sellerId: sale.sellerId || '',
    sellerName: sale.sellerName || 'Venta directa (Comité)',
    channel: sale.channel || 'virtual',
    quantity: officialCount,
    bonusQty: bonusCount,
    amount: sale.amount,
    status: sale.status,
    paymentMethod: sale.paymentMethod,
    externalTxRef: sale.externalTxRef || '',
    cards: (sale.cards || []).map((c) => ({
      code: c.code,
      variant: c.variant,
      seed: c.seed,
      freeCenter: c.freeCenter,
      signature: c.signature,
      cardType: c.cardType === 'bonus' ? 'bonus' : 'oficial',
      mascotId: c.mascot?.id || '',
      mascotName: c.mascot?.name || '',
      mascotEmoji: c.mascot?.emoji || '',
    })),
  });
}

export function syncSaleStatusToCloud(cloudConfig, saleId, status, meta = {}) {
  return postCloudJson(cloudConfig, `/api/sales/${encodeURIComponent(saleId)}/status`, {
    status,
    cancelReason: meta.cancelReason || '',
    cancelledBy: meta.cancelledBy || '',
    roomCode: cloudConfig?.roomCode || 'LASALLE-01',
  });
}

export function syncSettlementToCloud(cloudConfig, entry) {
  return postCloudJson(cloudConfig, '/api/settlements', {
    ...entry,
    roomCode: cloudConfig?.roomCode || 'LASALLE-01',
  });
}

export async function verifyCardInCloud(cloudConfig, cardCode) {
  const base = getWorkerBase(cloudConfig);
  if (!base || cloudConfig?.mode !== 'cloudflare') {
    return { ok: false, skipped: true };
  }
  const room = encodeURIComponent(String(cloudConfig.roomCode || 'LASALLE-01').trim());
  const code = encodeURIComponent(String(cardCode || '').trim().toUpperCase());
  try {
    const resp = await fetch(`${base}/api/rooms/${room}/verify/${code}`);
    const data = await resp.json().catch(() => ({}));
    return { ok: resp.ok, ...data };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}
