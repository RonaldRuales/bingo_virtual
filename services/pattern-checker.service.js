/**
 * Motor verificador de patrones ganadores de Bingo (75 y 90 bolas).
 * Evalúa siempre contra las bolillas oficialmente cantadas para impedir trampas.
 */
import { getPatternById } from '../data/patterns.js';

function isCellHit(value, drawnSet) {
  if (value === 'LIBRE') return true;
  if (value === null || value === undefined || value === '') return false;
  return drawnSet.has(Number(value));
}

function checkMatrix75(grid, matrix, drawnSet) {
  const winningCells = [];
  let required = 0;
  let matched = 0;

  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      if (matrix[r][c] === 1) {
        required += 1;
        if (isCellHit(grid[r][c], drawnSet)) {
          matched += 1;
          winningCells.push(`${r}-${c}`);
        }
      }
    }
  }
  return {
    isWinner: required > 0 && matched === required,
    matched,
    required,
    missing: Math.max(0, required - matched),
    winningCells: matched === required ? winningCells : [],
  };
}

function getAllLines75() {
  const lines = [];
  // 5 horizontales
  for (let r = 0; r < 5; r++) {
    lines.push({ label: `Fila ${r + 1}`, cells: [0, 1, 2, 3, 4].map((c) => [r, c]) });
  }
  // 5 verticales
  const letters = ['B', 'I', 'N', 'G', 'O'];
  for (let c = 0; c < 5; c++) {
    lines.push({ label: `Columna ${letters[c]}`, cells: [0, 1, 2, 3, 4].map((r) => [r, c]) });
  }
  // 2 diagonales
  lines.push({ label: 'Diagonal principal', cells: [0, 1, 2, 3, 4].map((i) => [i, i]) });
  lines.push({ label: 'Diagonal secundaria', cells: [0, 1, 2, 3, 4].map((i) => [i, 4 - i]) });
  return lines;
}

function evaluate75(grid, pattern, drawnSet) {
  if (pattern.type === 'any-line' || pattern.type === 'horizontal-line' || pattern.type === 'vertical-line') {
    let candidates = getAllLines75();
    if (pattern.type === 'horizontal-line') candidates = candidates.slice(0, 5);
    if (pattern.type === 'vertical-line') candidates = candidates.slice(5, 10);

    let best = { matched: 0, required: 5, missing: 5, winningCells: [], detail: '' };
    for (const line of candidates) {
      const hits = [];
      for (const [r, c] of line.cells) {
        if (isCellHit(grid[r][c], drawnSet)) hits.push(`${r}-${c}`);
      }
      if (hits.length > best.matched) {
        best = {
          matched: hits.length,
          required: 5,
          missing: 5 - hits.length,
          winningCells: hits.length === 5 ? hits : [],
          detail: line.label,
        };
      }
      if (hits.length === 5) {
        return { isWinner: true, ...best };
      }
    }
    return { isWinner: false, ...best };
  }

  if (pattern.type === 'two-rows') {
    const completedRows = [];
    const hitRowsCounts = [];
    for (let r = 0; r < 5; r++) {
      const hits = [];
      for (let c = 0; c < 5; c++) {
        if (isCellHit(grid[r][c], drawnSet)) hits.push(`${r}-${c}`);
      }
      hitRowsCounts.push(hits.length);
      if (hits.length === 5) completedRows.push({ r, hits });
    }
    if (completedRows.length >= 2) {
      const cells = [...completedRows[0].hits, ...completedRows[1].hits];
      return {
        isWinner: true,
        matched: 10,
        required: 10,
        missing: 0,
        winningCells: cells,
        detail: `Filas ${completedRows[0].r + 1} y ${completedRows[1].r + 1}`,
      };
    }
    const sorted = hitRowsCounts.sort((a, b) => b - a);
    const matched = (sorted[0] || 0) + (sorted[1] || 0);
    return {
      isWinner: false,
      matched,
      required: 10,
      missing: 10 - matched,
      winningCells: [],
      detail: 'Dos filas horizontales',
    };
  }

  return {
    ...checkMatrix75(grid, pattern.matrix || pattern.preview, drawnSet),
    detail: pattern.name,
  };
}

function evaluate90(grid, pattern, drawnSet) {
  const rowResults = grid.map((row, r) => {
    const cells = [];
    let req = 0;
    for (let c = 0; c < 9; c++) {
      if (row[c] !== null && row[c] !== undefined) {
        req += 1;
        if (drawnSet.has(Number(row[c]))) {
          cells.push(`${r}-${c}`);
        }
      }
    }
    return { r, matched: cells.length, required: req, cells, complete: req > 0 && cells.length === req };
  });

  if (pattern.type === 'row-90-1') {
    const done = rowResults.find((x) => x.complete);
    if (done) {
      return { isWinner: true, matched: 5, required: 5, missing: 0, winningCells: done.cells, detail: `Fila ${done.r + 1}` };
    }
    const best = rowResults.reduce((a, b) => (b.matched > a.matched ? b : a));
    return { isWinner: false, matched: best.matched, required: 5, missing: 5 - best.matched, winningCells: [], detail: '1 línea' };
  }

  if (pattern.type === 'row-90-2') {
    const completed = rowResults.filter((x) => x.complete);
    if (completed.length >= 2) {
      return {
        isWinner: true,
        matched: 10,
        required: 10,
        missing: 0,
        winningCells: [...completed[0].cells, ...completed[1].cells],
        detail: `Filas ${completed[0].r + 1} y ${completed[1].r + 1}`,
      };
    }
    const sorted = [...rowResults].sort((a, b) => b.matched - a.matched);
    const matched = sorted[0].matched + sorted[1].matched;
    return { isWinner: false, matched, required: 10, missing: 10 - matched, winningCells: [], detail: '2 líneas' };
  }

  // full-90
  const allCells = rowResults.flatMap((x) => x.cells);
  const totalMatched = rowResults.reduce((s, x) => s + x.matched, 0);
  return {
    isWinner: totalMatched === 15,
    matched: totalMatched,
    required: 15,
    missing: Math.max(0, 15 - totalMatched),
    winningCells: totalMatched === 15 ? allCells : [],
    detail: 'Tabla completa (15 números)',
  };
}

/**
 * Evalúa si un cartón cumple el patrón activo frente al conjunto de bolillas cantadas.
 */
export function evaluateCardPattern(card, drawnNumbers, patternId, customMatrix = null) {
  if (!card || !Array.isArray(card.grid)) {
    return { isWinner: false, matched: 0, required: 0, missing: 0, winningCells: [], detail: 'Cartón inválido' };
  }
  const drawnSet = drawnNumbers instanceof Set ? drawnNumbers : new Set(drawnNumbers.map(Number));
  const pattern = getPatternById(patternId, card.variant, customMatrix);

  const result = String(card.variant) === '90'
    ? evaluate90(card.grid, pattern, drawnSet)
    : evaluate75(card.grid, pattern, drawnSet);

  return {
    ...result,
    patternId: pattern.id,
    patternName: pattern.name,
  };
}

/**
 * Busca todos los cartones pagados/activos que ya completaron el patrón o están a 1 número.
 */
export function scanCardsStatus(sales, drawnNumbers, patternId, customMatrix = null, bonusAllowedPatterns = null) {
  const winners = [];
  const nearWinners = [];
  const allowBonus = !Array.isArray(bonusAllowedPatterns) || bonusAllowedPatterns.includes(patternId);
  for (const sale of sales) {
    if (sale.status === 'anulado') continue;
    for (const card of sale.cards || []) {
      if (card.cardType === 'bonus' && !allowBonus) continue;
      const check = evaluateCardPattern(card, drawnNumbers, patternId, customMatrix);
      const entry = {
        saleId: sale.id,
        buyerName: sale.buyerName,
        paymentStatus: sale.status,
        cardCode: card.code,
        cardType: card.cardType || 'oficial',
        ...check,
      };
      if (check.isWinner) winners.push(entry);
      else if (check.missing === 1) nearWinners.push(entry);
    }
  }
  return { winners, nearWinners };
}
