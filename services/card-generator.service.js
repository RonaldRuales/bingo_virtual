/**
 * Generador y verificador de cartones únicos para:
 * - Bingo 75 bolas (matriz 5x5 columnas B-I-N-G-O, centro libre opcional)
 * - Bingo 90 bolas (matriz 3x9 con 5 números por fila y 15 números por cartón)
 */
import { getMascotById, getMascotByRotation } from '../data/mascots.js';
import { createSeededRng, generateCode, generateSeed32 } from './rng.service.js';

function pickUniqueFromRange(rng, min, max, count) {
  const pool = [];
  for (let n = min; n <= max; n++) pool.push(n);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}

/**
 * Construye un cartón 5x5 de 75 bolas desde una semilla verificable.
 */
export function buildGrid75FromSeed(seed, freeCenter = true) {
  const rng = createSeededRng(seed);
  const ranges = [
    [1, 15],
    [16, 30],
    [31, 45],
    [46, 60],
    [61, 75],
  ];
  const cols = ranges.map(([min, max]) => pickUniqueFromRange(rng, min, max, 5));
  const grid = Array.from({ length: 5 }, (_, r) =>
    Array.from({ length: 5 }, (__, c) => cols[c][r])
  );
  if (freeCenter) {
    grid[2][2] = 'LIBRE';
  }
  return grid;
}

/**
 * Construye un cartón 3x9 clásico de 90 bolas (15 números, exactamente 5 por fila,
 * cada columna con al menos 1 número y ordenada de menor a mayor).
 */
export function buildGrid90FromSeed(seed) {
  const rng = createSeededRng(seed);

  // Distribuir 15 números en 9 columnas (entre 1 y 3 por columna)
  const colCounts = new Array(9).fill(1);
  let remaining = 6;
  while (remaining > 0) {
    const idx = Math.floor(rng() * 9);
    if (colCounts[idx] < 3) {
      colCounts[idx] += 1;
      remaining -= 1;
    }
  }

  // Asignar columnas a 3 filas garantizando exactamente 5 números por fila
  const rowCounts = [0, 0, 0];
  const occupancy = Array.from({ length: 3 }, () => new Array(9).fill(false));

  // Primero columnas de 3 (llenan las 3 filas), luego de 2, luego de 1
  const order = [0, 1, 2, 3, 4, 5, 6, 7, 8].sort((a, b) => colCounts[b] - colCounts[a]);

  for (const col of order) {
    const need = colCounts[col];
    const availableRows = [0, 1, 2]
      .filter((r) => rowCounts[r] < 5)
      .sort((a, b) => {
        if (rowCounts[a] !== rowCounts[b]) return rowCounts[a] - rowCounts[b];
        return rng() - 0.5;
      });
    for (let k = 0; k < need; k++) {
      const r = availableRows[k];
      occupancy[r][col] = true;
      rowCounts[r] += 1;
    }
  }

  // Rango por columna en bingo 90: [1-9], [10-19], ..., [80-90]
  const grid = Array.from({ length: 3 }, () => new Array(9).fill(null));
  for (let col = 0; col < 9; col++) {
    const min = col === 0 ? 1 : col * 10;
    const max = col === 8 ? 90 : col * 10 + 9;
    const chosen = pickUniqueFromRange(rng, min, max, colCounts[col]).sort((a, b) => a - b);
    let ptr = 0;
    for (let r = 0; r < 3; r++) {
      if (occupancy[r][col]) {
        grid[r][col] = chosen[ptr++];
      }
    }
  }
  return grid;
}

export function cardSignature(grid) {
  return grid.flat().map((v) => (v === null ? '.' : String(v))).join('|');
}

export function generateBingoCard({
  variant = '75',
  freeCenter = true,
  prefix = 'BNG',
  existingCodes = new Set(),
  existingSignatures = new Set(),
  seed = null,
  cardType = 'oficial', // 'oficial' | 'bonus'
  mascotRotationIndex = null,
} = {}) {
  const is90 = String(variant) === '90';
  let attempt = 0;
  while (attempt < 50) {
    attempt += 1;
    const cardSeed = seed !== null && attempt === 1 ? seed >>> 0 : generateSeed32();
    const grid = is90 ? buildGrid90FromSeed(cardSeed) : buildGrid75FromSeed(cardSeed, freeCenter);
    const sig = cardSignature(grid);
    if (existingSignatures.has(sig) && seed === null) continue;

    let code = generateCode(prefix, 6);
    while (existingCodes.has(code)) {
      code = generateCode(prefix, 6);
    }
    const isBonus = cardType === 'bonus';
    const mascot = !isBonus && mascotRotationIndex !== null
      ? getMascotByRotation(mascotRotationIndex)
      : null;
    return {
      code,
      variant: is90 ? '90' : '75',
      freeCenter: is90 ? false : Boolean(freeCenter),
      seed: cardSeed,
      grid,
      signature: sig,
      cardType: isBonus ? 'bonus' : 'oficial',
      mascot,
      createdAt: new Date().toISOString(),
    };
  }
  throw new Error('No se pudo generar un cartón único tras varios intentos.');
}

/**
 * Reconstruye un cartón a partir de un enlace compartido (código + variante + semilla).
 * Permite compartir cartones por WhatsApp con URL compacta y verificable.
 */
export function reconstructCardFromParams({ code, variant = '75', freeCenter = true, seed, cardType = 'oficial', mascotId = '' }) {
  const numericSeed = Number(seed);
  if (!Number.isFinite(numericSeed) || numericSeed < 0) return null;
  const is90 = String(variant) === '90';
  const grid = is90 ? buildGrid90FromSeed(numericSeed >>> 0) : buildGrid75FromSeed(numericSeed >>> 0, freeCenter);
  const isBonus = cardType === 'bonus' || cardType === 'b';
  const mascot = !isBonus && mascotId ? getMascotById(String(mascotId).trim()) : null;
  return {
    code: String(code || 'BNG-VERIF').toUpperCase().slice(0, 16),
    variant: is90 ? '90' : '75',
    freeCenter: is90 ? false : Boolean(freeCenter),
    seed: numericSeed >>> 0,
    grid,
    signature: cardSignature(grid),
    cardType: isBonus ? 'bonus' : 'oficial',
    mascot,
  };
}
