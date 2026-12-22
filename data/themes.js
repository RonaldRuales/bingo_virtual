/**
 * Temas visuales accesibles (contraste mínimo WCAG 2.2 AA).
 * Ninguno usa degradados morados genéricos.
 */
export const THEMES = Object.freeze([
  {
    id: 'lasalle-azul-dorado',
    name: 'La Salle Azul Marino & Dorado',
    description: 'Azul institucional #1B2A59, blanco limpio, dorado #B45309 y botones azules 2D #0057B8.',
    primary: '#1B2A59',
    accent: '#0057B8',
    surface: '#FFFFFF',
  },
  {
    id: 'carmesi-institucional',
    name: 'Clásico Carmesí & Azul 2D',
    description: 'Blanco limpio, carmesí #B91C1C, tinta #111827 y botones azules 2D #0057B8.',
    primary: '#B91C1C',
    accent: '#0057B8',
    surface: '#FFFFFF',
  },
  {
    id: 'esmeralda-gala',
    name: 'Esmeralda de Gala',
    description: 'Blanco cálido, verde esmeralda #047857 y acentos azul 2D #0057B8.',
    primary: '#047857',
    accent: '#0057B8',
    surface: '#FFFFFF',
  },
  {
    id: 'grafito-nocturno',
    name: 'Sala Nocturna (Alto Contraste)',
    description: 'Pensado para proyección en pantallas TV y entornos con poca luz.',
    primary: '#DC2626',
    accent: '#2563EB',
    surface: '#111827',
  },
]);
