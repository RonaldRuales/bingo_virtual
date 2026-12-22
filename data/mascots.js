/**
 * Catálogo oficial de 20 Mascotas / Animales para el Reintegro (5% exacto).
 *
 * REGLA ANTI-RIESGO:
 * Se asignan en CICLO ROTATIVO EXACTO (índice % 20), NO por azar ciego.
 * Así, en 200 tablas emitidas habrá exactamente 10 tablas de cada animal
 * (es matemáticamente imposible que salgan 200 caballos en un solo sorteo).
 * El reintegro otorga 1 tabla BONUS (solo quinas) para el próximo viernes
 * o $1.00 de crédito en una nueva compra (salida de efectivo: $0.00).
 */
export const REINTEGRO_MASCOTS = Object.freeze([
  { id: 'condor', name: 'Cóndor', emoji: '🦅' },
  { id: 'caballo', name: 'Caballo', emoji: '🐎' },
  { id: 'leon', name: 'León', emoji: '🦁' },
  { id: 'oso', name: 'Oso de Anteojos', emoji: '🐻' },
  { id: 'delfin', name: 'Delfín', emoji: '🐬' },
  { id: 'colibri', name: 'Colibrí', emoji: '🐦' },
  { id: 'tortuga', name: 'Tortuga', emoji: '🐢' },
  { id: 'jaguar', name: 'Jaguar', emoji: '🐆' },
  { id: 'flamenco', name: 'Flamenco', emoji: '🦩' },
  { id: 'buho', name: 'Búho', emoji: '🦉' },
  { id: 'tucan', name: 'Tucán', emoji: '🦜' },
  { id: 'venado', name: 'Venado', emoji: '🦌' },
  { id: 'conejo', name: 'Conejo', emoji: '🐇' },
  { id: 'perro', name: 'Perro', emoji: '🐕' },
  { id: 'gato', name: 'Gato', emoji: '🐈' },
  { id: 'abeja', name: 'Abeja', emoji: '🐝' },
  { id: 'mariposa', name: 'Mariposa', emoji: '🦋' },
  { id: 'estrella', name: 'Estrella', emoji: '⭐' },
  { id: 'llama', name: 'Llama', emoji: '🦙' },
  { id: 'zorro', name: 'Zorro', emoji: '🦊' },
]);

export function getMascotByRotation(index = 0) {
  const safe = Math.abs(Math.floor(Number(index) || 0)) % REINTEGRO_MASCOTS.length;
  return REINTEGRO_MASCOTS[safe];
}

export function getMascotById(id) {
  return REINTEGRO_MASCOTS.find((m) => m.id === id) || null;
}
