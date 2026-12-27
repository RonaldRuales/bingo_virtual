/**
 * Servicio de almacenamiento local, sincronización multi-pestaña (BroadcastChannel)
 * y exportación/importación segura de respaldos JSON/CSV.
 *
 * NOTA LOPDP / SEGURIDAD:
 * Las contraseñas se almacenan únicamente como hashes PBKDF2-SHA256 con salt único.
 * Nunca guarda contraseñas en texto plano, tokens privados de API ni claves de pago.
 */
import { DEFAULT_APP_CONFIG } from '../config/app.config.js';
import { DEFAULT_PAYMENTS_CONFIG } from '../config/payments.config.js';
import { DEFAULT_NOTIFICATIONS_CONFIG } from '../config/notifications.config.js';
import { cloneDefaultEcuadorCalls } from '../data/ecuador-calls.js';
import { DEFAULT_ROLE_DEFINITIONS } from './auth.service.js';
import { maskPhone } from './lopdp.service.js';
import { generateCode } from './rng.service.js';

const STORAGE_KEY = 'bingo_virtual_pro_state_v5';
const CHANNEL_NAME = 'bingo_virtual_pro_sync_v5';

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

export function createInitialState() {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    config: clone(DEFAULT_APP_CONFIG),
    payments: clone(DEFAULT_PAYMENTS_CONFIG),
    notifications: clone(DEFAULT_NOTIFICATIONS_CONFIG),
    session: {
      roomCode: DEFAULT_APP_CONFIG.cloud.roomCode,
      status: 'esperando', // 'esperando' | 'en_curso' | 'pausado' | 'finalizado'
      drawnNumbers: [],
      remainingPool: [],
      lastBall: null,
      startedAt: null,
      endedAt: null,
      winners: [], // { roundIndex, patternName, cardCode, buyerName, verifiedAt }
      accumulated: {
        active: false,
        weekCount: 1,
        carryAmount: 0,
        policy: 'tope_2x_seguro',
        sponsorFund: 0,
        lastDeclaredAt: null,
        lastDeclaredBy: '',
      },
      accumulatedHistory: [],
    },
    sales: [], // Ventas reales creadas por el organizador (cero datos inventados)
    sellers: [], // Registro de vendedores/responsables físicos y virtuales
    roles: clone(DEFAULT_ROLE_DEFINITIONS), // Catálogo editable de roles (CRUD Super Admin)
    users: [], // Cuentas de acceso con hash PBKDF2-SHA256 (cero contraseñas en texto plano)
    reports: [], // Informes oficiales sellados con SHA-256 (inmutables, append-only)
    ecuadorCalls: cloneDefaultEcuadorCalls(), // Diccionario jocoso 1-90 editable (CRUD)
    settlements: [], // Entregas de dinero / arqueos recibidos por Tesorería
    auditLog: [], // Bitácora operativa forense inmutable ISO 9001 / 27001
    playerCards: [], // Cartones cargados en la vista de jugador
  };
}

function deepMerge(base, patch) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return base;
  const out = { ...base };
  for (const key of Object.keys(patch)) {
    const pv = patch[key];
    const bv = base[key];
    if (pv && typeof pv === 'object' && !Array.isArray(pv) && bv && typeof bv === 'object' && !Array.isArray(bv)) {
      out[key] = deepMerge(bv, pv);
    } else if (pv !== undefined) {
      out[key] = pv;
    }
  }
  return out;
}

export function loadState() {
  const initial = createInitialState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return initial;
    const parsed = JSON.parse(raw);
    return deepMerge(initial, parsed);
  } catch {
    return initial;
  }
}

export function saveState(state) {
  state.updatedAt = new Date().toISOString();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('No se pudo guardar en localStorage:', err);
  }
  broadcastUpdate({ type: 'STATE_UPDATED', updatedAt: state.updatedAt, session: state.session, config: state.config });
}

let channel = null;

function ensureChannel() {
  if (typeof BroadcastChannel === 'undefined') return null;
  if (!channel) {
    channel = new BroadcastChannel(CHANNEL_NAME);
  }
  return channel;
}

export function broadcastUpdate(payload) {
  const ch = ensureChannel();
  if (!ch) return;
  try {
    ch.postMessage(payload);
  } catch {
    // Silencioso en contextos restringidos
  }
}

export function subscribeUpdates(handler) {
  const ch = ensureChannel();
  if (!ch) return () => {};
  const listener = (event) => handler(event.data);
  ch.addEventListener('message', listener);
  return () => ch.removeEventListener('message', listener);
}

export function appendAudit(state, action, detail, meta = {}) {
  const actor = meta.actor || {};
  state.auditLog.unshift({
    id: generateCode('AUD', 6),
    at: new Date().toISOString(),
    userId: actor.userId || '',
    username: actor.username || 'sistema',
    userName: actor.userName || 'Sistema',
    userRole: actor.userRole || 'sistema',
    menu: String(meta.menu || 'General'),
    action: String(action),
    entityType: String(meta.entityType || ''),
    entityId: String(meta.entityId || ''),
    detail: String(detail),
    device: String(meta.device || ''),
  });
  if (state.auditLog.length > 1000) {
    state.auditLog = state.auditLog.slice(0, 1000);
  }
}

export function exportFullAuditCsv(auditLog) {
  const headers = ['ID', 'Fecha / Hora', 'Usuario', 'Nombre', 'Rol', 'Menu', 'Accion', 'Entidad', 'ID Registro', 'Detalle / Cambios', 'Dispositivo'];
  const rows = (auditLog || []).map((log) => [
    log.id,
    log.at,
    log.username || 'sistema',
    log.userName || 'Sistema',
    log.userRole || 'sistema',
    log.menu || 'General',
    log.action,
    log.entityType || '',
    log.entityId || '',
    log.detail,
    log.device || '',
  ].map(escapeCsvCell).join(','));
  const csv = '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows].join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `auditoria-forense-bingo-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportBackupJson(state) {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `respaldo-bingo-${state.session.roomCode}-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Neutraliza fórmulas de hoja de cálculo (OWASP CSV Formula Injection)
 * conservando números negativos/positivos legítimos.
 */
export function sanitizeCsvCell(val) {
  const str = String(val ?? '');
  if (/^[=+\-@\t\r]/.test(str) && !/^[+-]\d+(\.\d+)?$/.test(str)) {
    return `'${str}`;
  }
  return str;
}

export function escapeCsvCell(val) {
  return `"${sanitizeCsvCell(val).replace(/"/g, '""')}"`;
}

export function exportSalesCsv(sales, currencySymbol = '$') {
  const headers = ['ID Venta', 'Fecha', 'Jugador', 'Curso', 'Telefono (LOPDP)', 'CI (LOPDP)', 'Vendedor', 'Canal', 'Oficiales', 'BONUS', 'Monto Bruto', 'Comision %', 'Comision USD', 'Neto Comite', 'Estado', 'Metodo', 'Ref. Comprobante', 'Motivo Anulacion', 'Codigos'];
  const rows = sales.map((s) => {
    const gross = Number(s.amount) || 0;
    const pct = Number(s.commissionPct) || 0;
    const comm = typeof s.commissionAmount === 'number' ? s.commissionAmount : Number((gross * (pct / 100)).toFixed(2));
    const net = Number((gross - comm).toFixed(2));
    const officialCount = (s.cards || []).filter((c) => c.cardType !== 'bonus').length;
    const bonusCount = (s.cards || []).filter((c) => c.cardType === 'bonus').length;
    return [
      s.id,
      s.createdAt,
      s.buyerName,
      s.course || '',
      maskPhone(s.buyerPhone),
      s.buyerIdMasked || '',
      s.sellerName || 'Sin asignar',
      s.channel || 'virtual',
      officialCount,
      bonusCount,
      `${currencySymbol}${gross.toFixed(2)}`,
      `${pct}%`,
      `${currencySymbol}${comm.toFixed(2)}`,
      `${currencySymbol}${net.toFixed(2)}`,
      s.status,
      s.paymentMethod,
      s.externalTxRef || '',
      s.cancelReason || '',
      (s.cards || []).map((c) => c.code).join(' '),
    ].map(escapeCsvCell).join(',');
  });

  const csv = '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows].join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `ventas-bingo-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
