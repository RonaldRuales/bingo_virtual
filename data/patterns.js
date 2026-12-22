/**
 * Catálogo de modalidades / patrones ganadores de Bingo.
 * - Variante 75 bolas: matrices 5x5 (el centro [2][2] puede ser libre).
 * - Variante 90 bolas: reglas de 1 línea (quina), 2 líneas y cartón lleno.
 * - Además incluye un modo "personalizado" editable desde Configuración.
 */
export const PATTERNS_75 = Object.freeze([
  {
    id: 'quina-linea',
    name: 'Quina (1 Línea)',
    shortName: 'Quina',
    category: 'Clásico',
    description: 'Cualquier fila horizontal (5), columna vertical (5) o diagonal principal/secundaria (5).',
    type: 'any-line',
    preview: [
      [0, 0, 0, 0, 0],
      [1, 1, 1, 1, 1],
      [0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0],
    ],
  },
  {
    id: 'linea-horizontal',
    name: 'Línea Horizontal',
    shortName: 'Horizontal',
    category: 'Clásico',
    description: 'Completa las 5 casillas de cualquier fila horizontal.',
    type: 'horizontal-line',
    preview: [
      [1, 1, 1, 1, 1],
      [0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0],
    ],
  },
  {
    id: 'linea-vertical',
    name: 'Línea Vertical',
    shortName: 'Vertical',
    category: 'Clásico',
    description: 'Completa las 5 casillas de cualquier columna vertical (B, I, N, G u O).',
    type: 'vertical-line',
    preview: [
      [0, 1, 0, 0, 0],
      [0, 1, 0, 0, 0],
      [0, 1, 0, 0, 0],
      [0, 1, 0, 0, 0],
      [0, 1, 0, 0, 0],
    ],
  },
  {
    id: 'dos-lineas',
    name: 'Dos Líneas',
    shortName: '2 Líneas',
    category: 'Intermedio',
    description: 'Completa al menos dos filas horizontales completas.',
    type: 'two-rows',
    preview: [
      [1, 1, 1, 1, 1],
      [0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0],
      [1, 1, 1, 1, 1],
      [0, 0, 0, 0, 0],
    ],
  },
  {
    id: 'cuatro-esquinas',
    name: 'Cuatro Esquinas',
    shortName: '4 Esquinas',
    category: 'Rápido',
    description: 'Marca las cuatro casillas exteriores de las esquinas del cartón.',
    type: 'matrix',
    matrix: [
      [1, 0, 0, 0, 1],
      [0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0],
      [1, 0, 0, 0, 1],
    ],
  },
  {
    id: 'tabla-completa',
    name: 'Tabla Completa (Cartón Lleno)',
    shortName: 'Tabla Completa',
    category: 'Mayor',
    description: 'Todas las casillas del cartón deben estar marcadas.',
    type: 'matrix',
    matrix: [
      [1, 1, 1, 1, 1],
      [1, 1, 1, 1, 1],
      [1, 1, 1, 1, 1],
      [1, 1, 1, 1, 1],
      [1, 1, 1, 1, 1],
    ],
  },
  {
    id: 'letra-x',
    name: 'Letra X (Dos Diagonales)',
    shortName: 'Letra X',
    category: 'Figura',
    description: 'Completa simultáneamente ambas diagonales del cartón.',
    type: 'matrix',
    matrix: [
      [1, 0, 0, 0, 1],
      [0, 1, 0, 1, 0],
      [0, 0, 1, 0, 0],
      [0, 1, 0, 1, 0],
      [1, 0, 0, 0, 1],
    ],
  },
  {
    id: 'cruz',
    name: 'Cruz Central (+)',
    shortName: 'Cruz',
    category: 'Figura',
    description: 'Completa la fila central y la columna central (N).',
    type: 'matrix',
    matrix: [
      [0, 0, 1, 0, 0],
      [0, 0, 1, 0, 0],
      [1, 1, 1, 1, 1],
      [0, 0, 1, 0, 0],
      [0, 0, 1, 0, 0],
    ],
  },
  {
    id: 'marco-externo',
    name: 'Marco Externo (Caja)',
    shortName: 'Marco',
    category: 'Figura',
    description: 'Completa todo el borde exterior del cartón (16 casillas).',
    type: 'matrix',
    matrix: [
      [1, 1, 1, 1, 1],
      [1, 0, 0, 0, 1],
      [1, 0, 0, 0, 1],
      [1, 0, 0, 0, 1],
      [1, 1, 1, 1, 1],
    ],
  },
  {
    id: 'cuadro-chico',
    name: 'Cuadro Chico (Centro 3x3)',
    shortName: 'Cuadro 3x3',
    category: 'Figura',
    description: 'Completa el bloque interno de 3×3 casillas alrededor del centro.',
    type: 'matrix',
    matrix: [
      [0, 0, 0, 0, 0],
      [0, 1, 1, 1, 0],
      [0, 1, 1, 1, 0],
      [0, 1, 1, 1, 0],
      [0, 0, 0, 0, 0],
    ],
  },
  {
    id: 'diamante',
    name: 'Diamante / Rombo',
    shortName: 'Diamante',
    category: 'Figura',
    description: 'Figura de rombo centrada con 8 casillas en el perímetro medio.',
    type: 'matrix',
    matrix: [
      [0, 0, 1, 0, 0],
      [0, 1, 0, 1, 0],
      [1, 0, 0, 0, 1],
      [0, 1, 0, 1, 0],
      [0, 0, 1, 0, 0],
    ],
  },
  {
    id: 'letra-t',
    name: 'Letra T',
    shortName: 'Letra T',
    category: 'Letra',
    description: 'Fila superior completa y columna central completa.',
    type: 'matrix',
    matrix: [
      [1, 1, 1, 1, 1],
      [0, 0, 1, 0, 0],
      [0, 0, 1, 0, 0],
      [0, 0, 1, 0, 0],
      [0, 0, 1, 0, 0],
    ],
  },
  {
    id: 'letra-l',
    name: 'Letra L',
    shortName: 'Letra L',
    category: 'Letra',
    description: 'Columna B completa y fila inferior completa.',
    type: 'matrix',
    matrix: [
      [1, 0, 0, 0, 0],
      [1, 0, 0, 0, 0],
      [1, 0, 0, 0, 0],
      [1, 0, 0, 0, 0],
      [1, 1, 1, 1, 1],
    ],
  },
  {
    id: 'letra-h',
    name: 'Letra H',
    shortName: 'Letra H',
    category: 'Letra',
    description: 'Columnas B y O completas junto con la fila central.',
    type: 'matrix',
    matrix: [
      [1, 0, 0, 0, 1],
      [1, 0, 0, 0, 1],
      [1, 1, 1, 1, 1],
      [1, 0, 0, 0, 1],
      [1, 0, 0, 0, 1],
    ],
  },
  {
    id: 'personalizado',
    name: 'Patrón Personalizado',
    shortName: 'Personalizado',
    category: 'Editor',
    description: 'Diseña libremente cualquier figura activando casillas en Configuración.',
    type: 'custom',
    matrix: [
      [1, 0, 0, 0, 1],
      [0, 1, 0, 1, 0],
      [0, 0, 1, 0, 0],
      [0, 1, 0, 1, 0],
      [1, 0, 0, 0, 1],
    ],
  },
]);

export const PATTERNS_90 = Object.freeze([
  {
    id: 'linea-90',
    name: '1 Línea (Quina 90)',
    shortName: '1 Línea',
    category: 'Clásico',
    description: 'Completa los 5 números de cualquiera de las 3 filas del cartón.',
    type: 'row-90-1',
    preview90: [
      [1, 1, 1, 1, 1, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0],
    ],
  },
  {
    id: 'dos-lineas-90',
    name: '2 Líneas (90 bolas)',
    shortName: '2 Líneas',
    category: 'Intermedio',
    description: 'Completa dos de las tres filas del cartón (10 números).',
    type: 'row-90-2',
    preview90: [
      [1, 1, 1, 1, 1, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0],
      [1, 1, 1, 1, 1, 0, 0, 0, 0],
    ],
  },
  {
    id: 'tabla-completa-90',
    name: 'Tabla Completa (15 números)',
    shortName: 'Bingo 90',
    category: 'Mayor',
    description: 'Completa los 15 números de todo el cartón de 90 bolas.',
    type: 'full-90',
    preview90: [
      [1, 1, 1, 1, 1, 1, 1, 1, 1],
      [1, 1, 1, 1, 1, 1, 1, 1, 1],
      [1, 1, 1, 1, 1, 1, 1, 1, 1],
    ],
  },
]);

export function getPatternsByVariant(variant = '75') {
  return String(variant) === '90' ? PATTERNS_90 : PATTERNS_75;
}

export function getPatternById(patternId, variant = '75', customMatrix = null) {
  const list = getPatternsByVariant(variant);
  const found = list.find((p) => p.id === patternId) || list[0];
  if (found.type === 'custom' && Array.isArray(customMatrix) && customMatrix.length === 5) {
    return { ...found, matrix: customMatrix };
  }
  return found;
}
