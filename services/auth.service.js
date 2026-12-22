/**
 * Servicio de autenticación y control de acceso por roles (RBAC).
 *
 * SEGURIDAD (ISO/IEC 27001 / LOPDP Ecuador):
 * - Hashing real con PBKDF2-SHA256 (100 000 iteraciones + salt aleatorio por usuario).
 * - Comparación en tiempo constante del hash derivado.
 * - Bloqueo temporal tras 5 intentos fallidos (5 minutos).
 * - Sesión efímera guardada únicamente en sessionStorage (se destruye al cerrar pestaña).
 * - Cero contraseñas maestras ni usuarios ficticios incrustados en el código.
 *
 * NOTA: En modo local (sin backend Cloudflare), los hashes viven en el navegador actual.
 * Para blindaje criptográfico multi-equipo en producción, desplegar el Cloudflare Worker + D1.
 */
import { generateCode } from './rng.service.js';

const AUTH_SESSION_KEY = 'bingo_virtual_auth_session_v1';
const PBKDF2_ITERATIONS = 100000;
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 horas
const MAX_FAILED_ATTEMPTS = 5;
const LOCK_DURATION_MS = 5 * 60 * 1000; // 5 minutos

export const USER_ROLES = Object.freeze({
  admin: { label: 'Administrador', badge: 'badge-primary' },
  tesoreria: { label: 'Tesorería', badge: 'badge-blue' },
  locutor: { label: 'Locutor', badge: 'badge-success' },
  vendedor: { label: 'Vendedor / Local', badge: 'badge-warning' },
});

export const MENU_LABELS = Object.freeze({
  acceso: 'Acceso',
  inicio: 'Inicio',
  ventas: 'Ventas',
  vendedores: 'Vendedores',
  usuarios: 'Usuarios',
  imprimir: 'Imprimir PDF',
  locutor: 'Locutor',
  jugador: 'Jugador',
  tv: 'Pantalla TV',
  config: 'Configuración',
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
  for (let i = 0; i < sa.length; i++) {
    diff |= sa.charCodeAt(i) ^ sb.charCodeAt(i);
  }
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
  for (let i = 0; i < length; i++) {
    out += alphabet[arr[i] % alphabet.length];
  }
  return out;
}

export async function hashPasswordPbkdf2(password, saltHex = '') {
  const salt = saltHex || generateSaltHex(16);
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(String(password || '')),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: hexToBytes(salt),
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return {
    hash: bytesToHex(new Uint8Array(bits)),
    salt,
    algo: `PBKDF2-SHA256-${PBKDF2_ITERATIONS}`,
  };
}

export function normalizeUsername(raw) {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '')
    .slice(0, 32);
}

export function getAllowedViewsForUserRole(role) {
  if (role === 'admin') {
    return ['inicio', 'ventas', 'vendedores', 'usuarios', 'imprimir', 'locutor', 'jugador', 'tv', 'config'];
  }
  if (role === 'tesoreria') {
    return ['inicio', 'ventas', 'vendedores', 'imprimir', 'tv'];
  }
  if (role === 'locutor') {
    return ['inicio', 'locutor', 'tv'];
  }
  if (role === 'vendedor') {
    return ['ventas', 'tv'];
  }
  return ['jugador', 'tv'];
}

export function canUserAccessView(user, viewId) {
  if (!user) return false;
  return getAllowedViewsForUserRole(user.role).includes(viewId);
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
    role: user.role,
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
  if (cleanUser.length < 3) {
    throw new Error('El usuario debe tener al menos 3 caracteres (letras, números, punto o guion).');
  }
  const cleanName = String(name || '').trim();
  if (cleanName.length < 2) {
    throw new Error('Ingrese el nombre completo del usuario.');
  }
  const safeRole = Object.prototype.hasOwnProperty.call(USER_ROLES, role) ? role : 'vendedor';
  const pass = String(password || '');
  if (pass.length < 8) {
    throw new Error('La contraseña debe tener al menos 8 caracteres.');
  }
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
    status: 'activo', // 'activo' | 'suspendido' | 'eliminado'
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
  if (!user) {
    return { ok: false, reason: 'not_found', message: 'Usuario o contraseña incorrectos.' };
  }
  if (user.status === 'suspendido') {
    return { ok: false, user, reason: 'suspended', message: 'Esta cuenta está suspendida. Contacta al administrador.' };
  }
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
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /Chrome\//.test(ua)
      ? 'Chrome'
      : /Firefox\//.test(ua)
        ? 'Firefox'
        : /Safari\//.test(ua)
          ? 'Safari'
          : 'Navegador';
  const os = /Android/i.test(ua)
    ? 'Android'
    : /iPhone|iPad/i.test(ua)
      ? 'iOS'
      : /Windows/i.test(ua)
        ? 'Windows'
        : /Mac OS/i.test(ua)
          ? 'macOS'
          : /Linux/i.test(ua)
            ? 'Linux'
            : 'Equipo';
  return `${browser} / ${os}`;
}

export function formatActorForAudit(session) {
  if (!session) {
    return { userId: '', username: 'sistema', userName: 'Sistema', userRole: 'sistema' };
  }
  return {
    userId: session.userId || '',
    username: session.username || 'desconocido',
    userName: session.name || session.username || 'Usuario',
    userRole: session.role || 'desconocido',
  };
}
