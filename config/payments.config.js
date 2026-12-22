/**
 * Configuración pública de pasarelas de pago Ecuador (PayPhone y Nuvei).
 *
 * REGLA DE SEGURIDAD (ISO/IEC 27001 / LOPDP):
 * - NUNCA coloque App Key, Secret Key ni tokens privados de servidor en este archivo.
 * - Solo se admiten enlaces comerciales oficiales (paymentLink / linkToPayUrl),
 *   StoreID/Token público de Cajita PayPhone o la URL de un endpoint backend seguro.
 * - Si los campos están vacíos, la interfaz mostrará "Pendiente de activar credenciales"
 *   y jamás simulará un cobro aprobado.
 */
export const DEFAULT_PAYMENTS_CONFIG = Object.freeze({
  currency: 'USD',
  taxNote: 'Configure el régimen tributario aplicable (exoneración sin fines de lucro o tarifa vigente).',
  payphone: {
    enabled: false,
    mode: 'link', // 'link' | 'box'
    paymentLink: '', // Enlace oficial de pago PayPhone
    storeId: '', // Solo StoreID público para Cajita de Pagos
    publicToken: '', // Solo Token público web (no secretos de servidor)
    buttonLabel: 'Pagar con PayPhone',
  },
  nuvei: {
    enabled: false,
    mode: 'link', // 'link' | 'checkout'
    linkToPayUrl: '', // Enlace oficial Nuvei Link to Pay
    clientAppCode: '', // App Code público (nunca App Key)
    checkoutBackendUrl: '', // Endpoint backend que firma auth_token de forma segura
    buttonLabel: 'Pagar con Nuvei',
  },
  directTransfer: {
    enabled: false,
    bankName: '',
    accountType: '', // Ej: Ahorros / Corriente
    accountNumberMasked: '', // Mostrar solo dígitos enmascarados en vistas públicas si aplica
    accountHolder: '',
    instructions: 'Envíe su comprobante por WhatsApp para validar y activar su cartón.',
  },
});
