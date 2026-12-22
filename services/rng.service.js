/**
 * Generador de aleatoriedad criptográficamente segura (CSPRNG).
 * Cumple ISO/IEC 27001 y requisitos de transparencia de sorteos:
 * nunca utiliza Math.random().
 */

function getCrypto() {
  if (typeof globalThis !== 'undefined' && globalThis.crypto && globalThis.crypto.getRandomValues) {
    return globalThis.crypto;
  }
  throw new Error('Este entorno no dispone de crypto.getRandomValues para sorteos seguros.');
}

/**
 * Devuelve un entero uniforme en [0, maxExclusive).
 * Usa rejection sampling para eliminar sesgo de módulo.
 */
export function secureRandomInt(maxExclusive) {
  if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) {
    throw new Error('maxExclusive debe ser un entero positivo.');
  }
  const cryptoApi = getCrypto();
  const maxUint32 = 0xffffffff;
  const limit = maxUint32 - ((maxUint32 + 1) % maxExclusive);
  const buf = new Uint32Array(1);
  let value;
  do {
    cryptoApi.getRandomValues(buf);
    value = buf[0];
  } while (value > limit);
  return value % maxExclusive;
}

/**
 * Baraja Fisher-Yates sin mutar el arreglo original.
 */
export function secureShuffle(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = secureRandomInt(i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

/**
 * Genera una semilla entera de 32 bits (útil para trazabilidad de cartones).
 */
export function generateSeed32() {
  const buf = new Uint32Array(1);
  getCrypto().getRandomValues(buf);
  return buf[0] >>> 0;
}

/**
 * PRNG determinista Mulberry32 SOLO para reconstruir cartones a partir de una semilla
 * verificable (no para el sorteo de bolillas, que usa siempre secureShuffle).
 */
export function createSeededRng(seed) {
  let state = seed >>> 0;
  return function nextFloat() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateCode(prefix = 'BNG', length = 6) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < length; i++) {
    out += alphabet[secureRandomInt(alphabet.length)];
  }
  const cleanPrefix = String(prefix || 'BNG').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  return `${cleanPrefix}-${out}`;
}
