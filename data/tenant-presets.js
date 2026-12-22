/**
 * Perfiles preconfigurados de marca blanca (multi-institución / arrendable).
 * Permite iniciar con la identidad oficial de U.E.F. Hermano Miguel "La Salle" — Tulcán
 * (fuente verificada: https://lasalletulcan.edu.ec/) o cambiar en un clic a otra institución.
 */
export const TENANT_PRESETS = Object.freeze([
  {
    id: 'lasalle-tulcan',
    label: 'La Salle Tulcán — Comité de Padres de Familia',
    brand: {
      name: 'U.E. Particular Hermano Miguel "La Salle"',
      organizer: 'Organiza: Comité de Padres de Familia',
      city: 'Tulcán, Ecuador',
      tagline: 'Gran Bingo Virtual Solidario 2026–2027 — Unidad Educativa Particular Hermano Miguel "La Salle", Tulcán',
      websiteUrl: 'https://lasalletulcan.edu.ec/',
      supportPhone: '',
      supportEmail: '',
      logoUrl: './assets/images/logo-lasalle-tulcan.png',
      logoAlt: 'Escudo oficial de la Unidad Educativa Particular Hermano Miguel La Salle Tulcán',
      organizerLogoUrl: '',
      organizerLogoAlt: 'Logo del Comité de Padres de Familia',
      showLogoOnCards: true,
      showOrganizerOnCards: true,
      currency: 'USD',
      currencySymbol: '$',
    },
    themeId: 'lasalle-azul-dorado',
    cardPrefix: 'LST',
    roomCode: 'LASALLE-01',
  },
  {
    id: 'generico-arriendo',
    label: 'Plantilla Genérica (Marca Blanca para Arrendar)',
    brand: {
      name: 'Bingo Virtual Pro',
      organizer: 'Organiza: Mi Institución / Organización',
      city: 'Ecuador',
      tagline: 'Plataforma configurable de bingo en vivo, venta de cartones y notificaciones',
      websiteUrl: '',
      supportPhone: '',
      supportEmail: '',
      logoUrl: './assets/images/emblema-bingo.jpg',
      logoAlt: 'Emblema de Bingo Virtual Pro',
      organizerLogoUrl: '',
      organizerLogoAlt: 'Logo del organizador',
      showLogoOnCards: true,
      showOrganizerOnCards: true,
      currency: 'USD',
      currencySymbol: '$',
    },
    themeId: 'carmesi-institucional',
    cardPrefix: 'BNG',
    roomCode: 'SALA-01',
  },
]);
