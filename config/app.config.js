/**
 * Configuración base por defecto de Bingo Virtual Pro.
 * Todos estos parámetros son editables desde la pestaña "Configuración"
 * y se persisten en almacenamiento local o sincronización en la nube.
 */
export const DEFAULT_APP_CONFIG = Object.freeze({
  brand: {
    name: 'Bingo Virtual Pro',
    organizer: 'Mi Organización / Evento',
    tagline: 'Plataforma configurable de bingo en vivo, venta de cartones y notificaciones',
    supportPhone: '', // Ej: '593991234567' (solo dígitos con código de país)
    supportEmail: '',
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
    maxCardsPerSale: 12,
    cardPrefix: 'BNG',
    cardPrice: 2.0,
    bundlePromo: {
      enabled: true,
      quantity: 3,
      totalPrice: 5.0,
      label: 'Promoción 3 cartones por $5.00',
    },
    roundSequence: [
      { id: 'ronda-1', label: 'Ronda 1 — Quina / Línea', patternId: 'quina-linea', prizeLabel: 'Definir premio' },
      { id: 'ronda-2', label: 'Ronda 2 — Cuatro Esquinas', patternId: 'cuatro-esquinas', prizeLabel: 'Definir premio' },
      { id: 'ronda-3', label: 'Ronda 3 — Tabla Completa', patternId: 'tabla-completa', prizeLabel: 'Premio mayor' },
    ],
    activeRoundIndex: 0,
  },
  themeId: 'carmesi-institucional',
  cloud: {
    mode: 'local', // 'local' | 'cloudflare' | 'supabase'
    workerBaseUrl: '', // Ej: https://bingo-virtual-api.tu-subdominio.workers.dev
    roomCode: 'SALA-01',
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
