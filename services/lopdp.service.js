/**
 * Utilidades de protección de datos personales — LOPDP Ecuador (Ley Orgánica de Protección de Datos Personales).
 *
 * Principios aplicados:
 * - Minimización: la cédula es opcional y NUNCA se almacena en texto plano; solo su hash SHA-256 con sal de sala + últimos 4 dígitos enmascarados.
 * - Prevención de colisiones / IDOR: la recuperación de tablas exige código único exacto, número de celular COMPLETO normalizado o cédula exacta de 10 dígitos (nunca últimos 4 dígitos).
 * - Enmascaramiento público: teléfonos y cédulas se muestran enmascarados (`******4567`); Pantalla TV y avisos grupales usan primer nombre + inicial (`María P.`).
 */

/**
 * Valida una cédula ecuatoriana de 10 dígitos mediante algoritmo oficial módulo 10.
 */
export function isValidEcuadorCedula(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length !== 10) return false;
  const province = Number(digits.slice(0, 2));
  if (!((province >= 1 && province <= 24) || province === 30)) return false;
  const third = Number(digits[2]);
  if (third >= 6) return false;

  const coeffs = [2, 1, 2, 1, 2, 1, 2, 1, 2];
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    let prod = Number(digits[i]) * coeffs[i];
    if (prod >= 10) prod -= 9;
    sum += prod;
  }
  const verifier = (10 - (sum % 10)) % 10;
  return verifier === Number(digits[9]);
}

/**
 * Normaliza un número de celular completo de Ecuador (ej. 0991234567 o +593991234567 -> 593991234567).
 * Devuelve cadena vacía si no es un número completo válido (mínimo 9 dígitos).
 */
export function normalizeEcuadorPhoneFull(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10 && digits.startsWith('0')) {
    return `593${digits.slice(1)}`;
  }
  if (digits.length === 9 && digits.startsWith('9')) {
    return `593${digits}`;
  }
  if (digits.length >= 11 && digits.length <= 15) {
    return digits;
  }
  return '';
}

export function maskPhone(phone) {
  const d = String(phone || '').replace(/\D/g, '');
  if (!d) return '—';
  if (d.length <= 4) return '****';
  return `${'*'.repeat(Math.max(4, d.length - 4))}${d.slice(-4)}`;
}

export function maskCedula(cedula) {
  const d = String(cedula || '').replace(/\D/g, '');
  if (d.length !== 10) return '';
  return `******${d.slice(-4)}`;
}

/**
 * Genera un hash SHA-256 con separación de dominio por sala para cédula o identificador sensible.
 * Así se permite recuperar la tabla sin almacenar jamás la cédula en texto plano.
 */
export async function hashBuyerIdentifier(rawValue, roomCode = 'LASALLE-01') {
  const clean = String(rawValue || '').replace(/\D/g, '');
  if (!clean) return '';
  const salted = `LOPDP-EC::${String(roomCode || 'LASALLE-01').toUpperCase()}::${clean}`;
  const enc = new TextEncoder();
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(salted));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}
