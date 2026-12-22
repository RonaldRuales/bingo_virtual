/**
 * Servicio de autenticación y control de acceso por roles (RBAC) con CRUD completo de roles.
 *
 * SEGURIDAD (ISO/IEC 27001 / LOPDP Ecuador):
 * - Hashing real con PBKDF2-SHA256 (100 000 iteraciones + salt aleatorio por usuario).
 * - Comparación en tiempo constante del hash derivado.
 * - Bloqueo temporal tras 5 intentos fallidos (5 minutos).
 * - Sesión efímera en sessionStorage (12 h).
 * - Únicamente el Super Admin (Ronald Ruales) tiene acceso total a toda la plataforma,
 *   incluyendo CRUD de Roles, Usuarios, Configuración maestra e Informes sellados.
 * - Cero contraseñas maestras ni usuarios ficticios incrustados en el código.
 */
import { generateCode } from './rng.service.js';

const AUTH_SESSION_KEY = 'bingo_virtual_auth_session_v1';
const PBKDF2_ITERATIONS = 100000;
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const MAX_FAILED_ATTEMPTS = 5;
const LOCK_DURATION_MS = 5 * 60 * 1000;

export const ALL_MENU_IDS = Object.freeze([
  'inicio',
  'ventas',
  'vendedores',
  'usuarios',
  'informes',
  'imprimir',
  'locutor',
  'jugador',
  'tv',
  'config',
]);

export const MENU_LABELS = Object.freeze({
  acceso: 'Acceso',
  inicio: 'Inicio',
  ventas: 'Ventas',
  vendedores: 'Vendedores',
  usuarios: 'Usuarios y Roles',
  informes: 'Informes',
  imprimir: 'Imprimir PDF',
  locutor: 'Locutor',
  jugador: 'Jugador',
  tv: 'Pantalla TV',
  config: 'Configuración',
});

export const CAPABILITY_LABELS = Object.freeze({
  manageRoles: 'CRUD de Roles',
  manageUsers: 'CRUD de Usuarios',
  editSales: 'Editar ventas',
  voidSales: 'Anular ventas',
  manageSellers: 'CRUD de Vendedores',
  manageSettlements: 'CRUD de Arqueos',
  issueReports: 'Emitir informes sellados',
  manageAccumulated: 'Declarar acumulado',
  viewAudit: 'Ver auditoría forense',
  manageConfig: 'Configuración maestra',
});

export const DEFAULT_ROLE_DEFINITIONS = Object.freeze([
  {
    id: 'superadmin',
    label: 'Super Admin',
    description: 'Acceso total exclusivo (Ronald Ruales). Controla roles, usuarios, informes, acumulado y configuración.',
    badge: 'badge-danger',
    menus: ['inicio', 'ventas', 'vendedores', 'usuarios', 'informes', 'imprimir', 'locutor', 'jugador', 'tv', 'config'],
    capabilities: {
      manageRoles: true, manageUsers: true, editSales: true, voidSales: true,
      manageSellers: true, manageSettlements: true, issueReports: true,
      manageAccumulated: true, viewAudit: true, manageConfig: true,
    },
    isSystemProtected: true,
    status: 'activo',
  },
  {
    id: 'presidente',
    label: 'Presidente',
    description: 'Presidencia del Comité: supervisión total operativa, informes sellados, acumulado y auditoría.',
    badge: 'badge-primary',
    menus: ['inicio', 'ventas', 'vendedores', 'informes', 'imprimir', 'locutor', 'tv'],
    capabilities: {
      manageRoles: false, manageUsers: false, editSales: true, voidSales: true,
      manageSellers: true, manageSettlements: true, issueReports: true,
      manageAccumulated: true, viewAudit: true, manageConfig: false,
    },
    isSystemProtected: false,
    status: 'activo',
  },
  {
    id: 'vicepresidente',
    label: 'Vicepresidente',
    description: 'Vicepresidencia del Comité: apoyo operativo en ventas, vendedores, informes y transmisión.',
    badge: 'badge-primary',
    menus: ['inicio', 'ventas', 'vendedores', 'informes', 'imprimir', 'locutor', 'tv'],
    capabilities: {
      manageRoles: false, manageUsers: false, editSales: true, voidSales: false,
      manageSellers: true, manageSettlements: true, issueReports: true,
      manageAccumulated: false, viewAudit: true, manageConfig: false,
    },
    isSystemProtected: false,
    status: 'activo',
  },
  {
    id: 'tesorero',
    label: 'Tesorero/a',
    description: 'Tesorería: control de ventas, anulaciones auditables, comisiones, arqueos e informes financieros.',
    badge: 'badge-blue',
    menus: ['inicio', 'ventas', 'vendedores', 'informes', 'imprimir', 'tv'],
    capabilities: {
      manageRoles: false, manageUsers: false, editSales: true, voidSales: true,
      manageSellers: true, manageSettlements: true, issueReports: true,
      manageAccumulated: true, viewAudit: true, manageConfig: false,
    },
    isSystemProtected: false,
    status: 'activo',
  },
  {
    id: 'vocal',
    label: 'Vocal',
    description: 'Vocal del Comité: veeduría transparente de ventas, cuadres, informes y transmisión.',
    badge: 'badge-neutral',
    menus: ['inicio', 'ventas', 'vendedores', 'informes', 'tv'],
    capabilities: {
      manageRoles: false, manageUsers: false, editSales: false, voidSales: false,
      manageSellers: false, manageSettlements: false, issueReports: true,
      manageAccumulated: false, viewAudit: true, manageConfig: false,
    },
    isSystemProtected: false,
    status: 'activo',
  },
  {
    id: 'locutor',
    label: 'Locutor',
    description: 'Animador del sorteo: bolillero en vivo, verificación de ganadores y Pantalla TV.',
    badge: 'badge-success',
    menus: ['inicio', 'locutor', 'informes', 'tv'],
    capabilities: {
      manageRoles: false, manageUsers: false, editSales: false, voidSales: false,
      manageSellers: false, manageSettlements: false, issueReports: false,
      manageAccumulated: false, viewAudit: false, manageConfig: false,
    },
    isSystemProtected: false,
    status: 'activo',
  },
  {
    id: 'vendedor',
    label: 'Vendedor / Local',
    description: 'Punto de venta externo o delegado: únicamente registra y consulta sus propias ventas.',
    badge: 'badge-warning',
    menus: ['ventas', 'tv'],
    capabilities: {
      manageRoles: false, manageUsers: false, editSales: false, voidSales: false,
      manageSellers: false, manageSettlements: false, issueReports: false,
      manageAccumulated: false, viewAudit: false, manageConfig: false,
    },
    isSystemProtected: false,
    status: 'activo',
  },
]);

// Alias de compatibilidad para instalaciones previas v1.15.0
const LEGACY_ROLE_MAP = {
  admin: 'superadmin',
  tesoreria: 'tesorero',
};

export function resolveRoleId(roleId) {
  const clean = String(roleId || '').trim().toLowerCase();
  return LEGACY_ROLE_MAP[clean] || clean;
}

export function getRoleDefinitions(stateRoles = null) {
  if (Array.isArray(stateRoles) && stateRoles.length > 0) return stateRoles;
  return JSON.parse(JSON.stringify(DEFAULT_ROLE_DEFINITIONS));
}

export function getRoleDefinition(roleId, stateRoles = null) {
  const target = resolveRoleId(roleId);
  const all = getRoleDefinitions(stateRoles);
  return all.find((r) => r.id === target) || DEFAULT_ROLE_DEFINITIONS.find((r) => r.id === target) || DEFAULT_ROLE_DEFINITIONS[DEFAULT_ROLE_DEFINITIONS.length - 1];
}

export function buildRolesMap(stateRoles = null) {
  const map = {};
  for (const r of getRoleDefinitions(stateRoles)) {
    map[r.id] = r;
  }
  return map;
}

// Retrocompatibilidad con importaciones USER_ROLES
export const USER_ROLES = Object.freeze({
  superadmin: { label: 'Super Admin', badge: 'badge-danger' },
  presidente: { label: 'Presidente', badge: 'badge-primary' },
  vicepresidente: { label: 'Vicepresidente', badge: 'badge-primary' },
  tesorero: { label: 'Tesorero/a', badge: 'badge-blue' },
  vocal: { label: 'Vocal', badge: 'badge-neutral' },
  locutor: { label: 'Locutor', badge: 'badge-success' },
  vendedor: { label: 'Vendedor / Local', badge: 'badge-warning' },
});

function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex) {
  const clean = String(hex || '');
  const out = new Uint8Array(Math.floor(clean.length / 2));
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function timingSafeHexEqual(a, b) {
  const sa = String(a || '').toLowerCase();
  const sb = String(b || '').toLowerCase();
  if (!sa || sa.length !== sb.length) return false;
  let diff = 0;
  for (let i = 0; i < sa.length; i++) diff |= sa.charCodeAt(i) ^ sb.charCodeAt(i);
  return diff === 0;
}

export function generateSaltHex(byteLen = 16) {
  const arr = new Uint8Array(byteLen);
  crypto.getRandomValues(arr);
  return bytesToHex(arr);
}

export function generateSessionTokenHex(byteLen = 32) {
  const arr = new Uint8Array(byteLen);
  crypto.getRandomValues(arr);
  return bytesToHex(arr);
}

export function generateStrongPassword(length = 12) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*';
  const arr = new Uint32Array(length);
  crypto.getRandomValues(arr);
  let out = '';
  for (let i = 0; i < length; i++) out += alphabet[arr[i] % alphabet.length];
  return out;
}

export async function hashPasswordPbkdf2(password, saltHex = '') {
  const salt = saltHex || generateSaltHex(16);
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey('raw', enc.encode(String(password || '')), { name: 'PBKDF2' }, false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: hexToBytes(salt), iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    keyMaterial,
    256
  );
  return { hash: bytesToHex(new Uint8Array(bits)), salt, algo: `PBKDF2-SHA256-${PBKDF2_ITERATIONS}` };
}

export function normalizeUsername(raw) {
  return String(raw || '').trim().toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 32);
}

export function normalizeRoleId(raw) {
  return String(raw || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 32);
}

export function isSuperAdmin(user) {
  return Boolean(user && resolveRoleId(user.role) === 'superadmin');
}

export function getAllowedViewsForUserRole(role, stateRoles = null) {
  const def = getRoleDefinition(role, stateRoles);
  if (def && def.id === 'superadmin') return [...ALL_MENU_IDS];
  return Array.isArray(def?.menus) && def.menus.length > 0 ? def.menus : ['tv'];
}

export function hasCapability(user, capability, stateRoles = null) {
  if (!user) return false;
  if (isSuperAdmin(user)) return true;
  const def = getRoleDefinition(user.role, stateRoles);
  return Boolean(def?.capabilities?.[capability]);
}

export function canUserAccessView(user, viewId, stateRoles = null) {
  if (!user) return false;
  return getAllowedViewsForUserRole(user.role, stateRoles).includes(viewId);
}

export function getActiveAuthSession() {
  try {
    const raw = sessionStorage.getItem(AUTH_SESSION_KEY);
    if (!raw) return null;
    const sess = JSON.parse(raw);
    if (!sess || !sess.userId || !sess.expiresAt) return null;
    if (Date.now() > new Date(sess.expiresAt).getTime()) {
      sessionStorage.removeItem(AUTH_SESSION_KEY);
      return null;
    }
    sess.role = resolveRoleId(sess.role);
    return sess;
  } catch {
    return null;
  }
}

export function saveAuthSession(user) {
  const now = Date.now();
  const sess = {
    token: generateSessionTokenHex(24),
    userId: user.id,
    username: user.username,
    name: user.name,
    role: resolveRoleId(user.role),
    sellerId: user.sellerId || '',
    sellerName: user.sellerName || '',
    loginAt: new Date(now).toISOString(),
    expiresAt: new Date(now + SESSION_TTL_MS).toISOString(),
  };
  try {
    sessionStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(sess));
  } catch {
    // noop
  }
  return sess;
}

export function clearAuthSession() {
  try {
    sessionStorage.removeItem(AUTH_SESSION_KEY);
  } catch {
    // noop
  }
}

export async function createUserRecord({ username, name, role, password, sellerId = '', sellerName = '', createdBy = 'Sistema' }) {
  const cleanUser = normalizeUsername(username);
  if (cleanUser.length < 3) throw new Error('El usuario debe tener al menos 3 caracteres.');
  const cleanName = String(name || '').trim();
  if (cleanName.length < 2) throw new Error('Ingrese el nombre completo del usuario.');
  const safeRole = resolveRoleId(role) || 'vendedor';
  const pass = String(password || '');
  if (pass.length < 8) throw new Error('La contraseña debe tener al menos 8 caracteres.');
  const { hash, salt, algo } = await hashPasswordPbkdf2(pass);
  const now = new Date().toISOString();
  return {
    id: generateCode('USR', 5),
    username: cleanUser,
    name: cleanName.slice(0, 120),
    role: safeRole,
    sellerId: String(sellerId || '').trim(),
    sellerName: String(sellerName || '').trim(),
    passwordHash: hash,
    passwordSalt: salt,
    passwordAlgo: algo,
    status: 'activo',
    deleteReason: '',
    failedAttempts: 0,
    lockedUntil: null,
    lastLoginAt: null,
    createdBy,
    createdAt: now,
    updatedAt: now,
  };
}

export async function verifyUserCredentials(users, rawUsername, rawPassword) {
  const username = normalizeUsername(rawUsername);
  const user = (users || []).find((u) => u.username === username && u.status !== 'eliminado');
  if (!user) return { ok: false, reason: 'not_found', message: 'Usuario o contraseña incorrectos.' };
  if (user.status === 'suspendido') return { ok: false, user, reason: 'suspended', message: 'Esta cuenta está suspendida. Contacta al Super Admin.' };
  if (user.lockedUntil && Date.now() < new Date(user.lockedUntil).getTime()) {
    const mins = Math.ceil((new Date(user.lockedUntil).getTime() - Date.now()) / 60000);
    return { ok: false, user, reason: 'locked', message: `Cuenta bloqueada temporalmente por intentos fallidos. Intenta en ${mins} min.` };
  }

  const { hash } = await hashPasswordPbkdf2(rawPassword, user.passwordSalt);
  if (!timingSafeHexEqual(hash, user.passwordHash)) {
    user.failedAttempts = (Number(user.failedAttempts) || 0) + 1;
    user.updatedAt = new Date().toISOString();
    if (user.failedAttempts >= MAX_FAILED_ATTEMPTS) {
      user.lockedUntil = new Date(Date.now() + LOCK_DURATION_MS).toISOString();
      return { ok: false, user, reason: 'locked_now', message: 'Demasiados intentos fallidos. Cuenta bloqueada por 5 minutos.' };
    }
    const left = MAX_FAILED_ATTEMPTS - user.failedAttempts;
    return { ok: false, user, reason: 'bad_password', message: `Usuario o contraseña incorrectos. Intentos restantes: ${left}.` };
  }

  user.failedAttempts = 0;
  user.lockedUntil = null;
  user.lastLoginAt = new Date().toISOString();
  user.updatedAt = user.lastLoginAt;
  return { ok: true, user };
}

export function getCompactDeviceLabel() {
  if (typeof navigator === 'undefined') return 'local';
  const ua = navigator.userAgent || '';
  const browser = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Navegador';
  const os = /Android/i.test(ua) ? 'Android' : /iPhone|iPad/i.test(ua) ? 'iOS' : /Windows/i.test(ua) ? 'Windows' : /Mac OS/i.test(ua) ? 'macOS' : /Linux/i.test(ua) ? 'Linux' : 'Equipo';
  return `${browser} / ${os}`;
}

export function formatActorForAudit(session) {
  if (!session) return { userId: '', username: 'sistema', userName: 'Sistema', userRole: 'sistema' };
  return {
    userId: session.userId || '',
    username: session.username || 'desconocido',
    userName: session.name || session.username || 'Usuario',
    userRole: resolveRoleId(session.role) || 'desconocido',
  };
}
