/**
 * Configuración base por defecto de Bingo Virtual Pro (Marca Blanca / Multi-Institución).
 * Perfil inicial: Unidad Educativa Particular (Privada) Hermano Miguel "La Salle" — Tulcán, Ecuador
 * Organizador: Comité de Padres de Familia.
 * Fuente institucional verificada: https://lasalletulcan.edu.ec/
 * Todos estos parámetros son 100% editables desde "Configuración".
 */
export const DEFAULT_APP_CONFIG = Object.freeze({
  brand: {
    name: 'U.E. Particular Hermano Miguel "La Salle"',
    organizer: 'Organiza: Comité de Padres de Familia',
    city: 'Tulcán, Ecuador',
    tagline: 'Gran Bingo Virtual Solidario 2026–2027 — Unidad Educativa Particular Hermano Miguel "La Salle", Tulcán',
    websiteUrl: 'https://lasalletulcan.edu.ec/',
    supportPhone: '', // Ej: '593991234567' (solo dígitos con código de país)
    supportEmail: '',
    logoUrl: './assets/images/logo-lasalle-tulcan.png',
    logoAlt: 'Escudo oficial de la Unidad Educativa Particular Hermano Miguel La Salle Tulcán',
    organizerLogoUrl: '',
    organizerLogoAlt: 'Logo del organizador',
    showLogoOnCards: true,
    showOrganizerOnCards: true,
    currency: 'USD',
    currencySymbol: '$',
  },
  game: {
    variant: '75', // '75' (5x5 B-I-N-G-O) o '90' (3x9 clásico)
    freeCenter: true, // Solo aplica a variante 75 bolas
    activePatternId: 'quina-linea',
    customPatternMatrix: [
      [1, 0, 0, 0, 1],
      [0, 1, 0, 1, 0],
      [0, 0, 1, 0, 0],
      [0, 1, 0, 1, 0],
      [1, 0, 0, 0, 1],
    ],
    autoDrawIntervalSec: 5,
    voiceEnabled: true,
    voiceRate: 0.95,
    soundEffectsEnabled: true,
    allowAutoMarkForPlayer: true,
    requireClaimVerification: true,
    maxCardsPerSale: 50,
    maxTotalCards: 1000, // Cupo total configurable de tablas a emitir (0 = ilimitado)
    totalCourses: 26, // Número de cursos/paralelos para metas comerciales y ranking
    cardPrefix: 'LST',
    cardPrice: 1.0,
    bundlePromo: {
      enabled: false,
      quantity: 5,
      totalPrice: 5.0,
      label: 'Combos con BONUS (solo quinas): $5→5+1 • $10→10+3 • $20→20+7',
    },
    comboTiers: [
      { paidQty: 20, bonusQty: 7, label: 'Combo Súper $20 (20 + 7 BONUS)' },
      { paidQty: 10, bonusQty: 3, label: 'Combo Grande $10 (10 + 3 BONUS)' },
      { paidQty: 5, bonusQty: 1, label: 'Combo Familiar $5 (5 + 1 BONUS)' },
    ],
    bonusAllowedPatterns: ['quina-linea', 'cuatro-esquinas', 'cruz', 'linea-90'],
    reintegroPolicy: {
      enabled: true,
      mascotCount: 20, // 5% exacto mediante rotación determinista
      rewardLabel: '1 tabla BONUS (solo quinas) para el próximo viernes o $1 crédito en nueva compra',
    },
    winnerPolicy: {
      mode: 'empates', // 'unico' | 'empates' | 'puestos'
      maxWinnersPerRound: 3, // Aplicado en modo 'puestos' (1..10)
      splitPrizeOnTie: true, // Divide premio monetario entre empatados en la misma bolilla
      pauseAutoDrawOnWinner: true,
      prizeTiers: [
        { place: 1, label: '1.º Premio', amount: 90 },
        { place: 2, label: '2.º Premio', amount: 35 },
        { place: 3, label: '3.º Premio', amount: 25 },
      ],
    },
    roundSequence: [
      { id: 'ronda-1', label: 'Ronda 1 — Quina 1 (Línea)', patternId: 'quina-linea', prizeLabel: 'Quina 1', prizeAmount: 15, maxWinners: 1 },
      { id: 'ronda-2', label: 'Ronda 2 — Quina 2 (Línea)', patternId: 'quina-linea', prizeLabel: 'Quina 2', prizeAmount: 15, maxWinners: 1 },
      { id: 'ronda-3', label: 'Ronda 3 — Quina 3 (4 Esquinas)', patternId: 'cuatro-esquinas', prizeLabel: '4 Esquinas', prizeAmount: 20, maxWinners: 1 },
      { id: 'ronda-4', label: 'Ronda 4 — Quina 4 (Cruz)', patternId: 'cruz', prizeLabel: 'Cruz', prizeAmount: 25, maxWinners: 1 },
      { id: 'ronda-5', label: 'Ronda 5 — Marco Externo', patternId: 'marco-externo', prizeLabel: 'Marco externo', prizeAmount: 35, maxWinners: 1 },
      { id: 'ronda-6', label: 'Ronda 6 — Tabla Completa (Mayor)', patternId: 'tabla-completa', prizeLabel: '1 colegiatura o efectivo externos', prizeAmount: 90, maxWinners: 1 },
    ],
    activeRoundIndex: 0,
    schedule: {
      enabled: true,
      salesStartDay: 1, // 1 = Lunes
      salesEndDay: 5, // 5 = Viernes
      salesCutoffHour: 18, // Cierre sugerido viernes 18:00 (hora Ecuador)
      drawDay: 5, // 5 = Viernes
      drawHour: 19, // 19:00 (7:00 PM)
      drawMinute: 0,
      timezone: 'America/Guayaquil',
      label: 'Ventas de lunes a viernes • Sorteo: viernes 19:00 (hora Ecuador)',
    },
  },
  themeId: 'lasalle-azul-dorado',
  cloud: {
    mode: 'local', // 'local' | 'cloudflare' | 'supabase'
    workerBaseUrl: '',
    roomCode: 'LASALLE-01',
    supabaseUrl: '',
    supabaseAnonKey: '', // Clave pública anon únicamente; NUNCA service_role
  },
});

export const BINGO_LETTERS_75 = Object.freeze([
  { letter: 'B', min: 1, max: 15 },
  { letter: 'I', min: 16, max: 30 },
  { letter: 'N', min: 31, max: 45 },
  { letter: 'G', min: 46, max: 60 },
  { letter: 'O', min: 61, max: 75 },
]);

export function getBallLetter75(num) {
  const n = Number(num);
  if (n >= 1 && n <= 15) return 'B';
  if (n >= 16 && n <= 30) return 'I';
  if (n >= 31 && n <= 45) return 'N';
  if (n >= 46 && n <= 60) return 'G';
  if (n >= 61 && n <= 75) return 'O';
  return '';
}

export function formatBallLabel(num, variant = '75') {
  if (String(variant) === '90') return String(num);
  const letter = getBallLetter75(num);
  return letter ? `${letter}-${num}` : String(num);
}

export function getActiveRound(gameConfig) {
  const rounds = Array.isArray(gameConfig?.roundSequence) ? gameConfig.roundSequence : [];
  if (rounds.length === 0) {
    return { id: 'ronda-1', label: 'Ronda 1', patternId: gameConfig?.activePatternId || 'quina-linea', prizeLabel: 'Por definir', prizeAmount: 0, maxWinners: 1 };
  }
  const idx = Math.max(0, Math.min(rounds.length - 1, Number(gameConfig?.activeRoundIndex) || 0));
  return rounds[idx];
}

export function getWinnerPolicyLabel(policy) {
  const mode = policy?.mode || 'empates';
  if (mode === 'unico') return 'Solo 1 ganador por ronda';
  if (mode === 'puestos') return `Varios puestos (hasta ${policy?.maxWinnersPerRound || 3})`;
  return 'Permitir empates en la misma bolilla';
}
