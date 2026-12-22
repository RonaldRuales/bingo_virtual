/**
 * Adaptador transparente para pasarelas de pago Ecuador (PayPhone y Nuvei).
 *
 * REGLA ESTRICTA (ISO/IEC 27001 + Regla 03):
 * - Prohibido simular pagos exitosos en pantalla.
 * - Prohibido exponer App Key en el navegador.
 * - Si no existe enlace o credencial real configurada, se devuelve estado
 *   "pendiente_configuracion" con guía clara y canales oficiales de contacto.
 */

export function getPayphoneStatus(paymentsConfig) {
  const cfg = paymentsConfig?.payphone;
  if (!cfg || !cfg.enabled) {
    return {
      ready: false,
      status: 'pendiente_configuracion',
      reason: 'PayPhone está pendiente de activar credenciales en Configuración o config/payments.config.js.',
    };
  }
  if (cfg.mode === 'link' && /^https:\/\//i.test(cfg.paymentLink || '')) {
    return { ready: true, status: 'activo_enlace', url: cfg.paymentLink };
  }
  if (cfg.mode === 'box' && cfg.storeId && cfg.publicToken) {
    return { ready: true, status: 'activo_cajita', storeId: cfg.storeId };
  }
  return {
    ready: false,
    status: 'pendiente_configuracion',
    reason: 'Falta definir el enlace comercial HTTPS de PayPhone o el StoreID + Token público.',
  };
}

export function getNuveiStatus(paymentsConfig) {
  const cfg = paymentsConfig?.nuvei;
  if (!cfg || !cfg.enabled) {
    return {
      ready: false,
      status: 'pendiente_configuracion',
      reason: 'Nuvei está pendiente de activar credenciales en Configuración o config/payments.config.js.',
    };
  }
  if (cfg.mode === 'link' && /^https:\/\//i.test(cfg.linkToPayUrl || '')) {
    return { ready: true, status: 'activo_enlace', url: cfg.linkToPayUrl };
  }
  if (cfg.mode === 'checkout' && cfg.clientAppCode && /^https:\/\//i.test(cfg.checkoutBackendUrl || '')) {
    return { ready: true, status: 'activo_checkout', backendUrl: cfg.checkoutBackendUrl };
  }
  return {
    ready: false,
    status: 'pendiente_configuracion',
    reason: 'Falta definir el enlace Link to Pay HTTPS de Nuvei o el endpoint backend seguro.',
  };
}

export function calculateSaleTotal(quantity, gameConfig) {
  const qty = Math.max(1, Math.min(Number(gameConfig.maxCardsPerSale) || 12, Math.floor(Number(quantity) || 1)));
  const unitPrice = Math.max(0, Number(gameConfig.cardPrice) || 0);
  const promo = gameConfig.bundlePromo;

  if (promo?.enabled && Number(promo.quantity) >= 2 && Number(promo.totalPrice) >= 0) {
    const pq = Math.floor(Number(promo.quantity));
    const bundles = Math.floor(qty / pq);
    const remainder = qty % pq;
    const total = bundles * Number(promo.totalPrice) + remainder * unitPrice;
    const savings = Math.max(0, qty * unitPrice - total);
    return { quantity: qty, unitPrice, total: Number(total.toFixed(2)), savings: Number(savings.toFixed(2)), bundles };
  }
  return { quantity: qty, unitPrice, total: Number((qty * unitPrice).toFixed(2)), savings: 0, bundles: 0 };
}
