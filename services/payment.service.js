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

export function calculateComboBreakdown(paidQuantity, gameConfig) {
  const maxQty = Number(gameConfig?.maxCardsPerSale) || 50;
  const qty = Math.max(1, Math.min(maxQty, Math.floor(Number(paidQuantity) || 1)));
  const unitPrice = Math.max(0, Number(gameConfig?.cardPrice) || 1);
  const tiers = Array.isArray(gameConfig?.comboTiers)
    ? [...gameConfig.comboTiers].sort((a, b) => Number(b.paidQty) - Number(a.paidQty))
    : [];

  let bonusQty = 0;
  let tierLabel = '';
  for (const tier of tiers) {
    const pq = Math.floor(Number(tier.paidQty) || 0);
    const bq = Math.floor(Number(tier.bonusQty) || 0);
    if (pq >= 2 && bq > 0 && qty >= pq) {
      bonusQty = bq;
      tierLabel = tier.label || `Combo ${pq}+${bq} BONUS`;
      // Si compra múltiplos exactos mayores (ej. 40 = 2 × 20), escalar proporcionalmente
      if (qty > pq) {
        const mult = Math.floor(qty / pq);
        bonusQty = mult * bq;
        if (mult > 1) tierLabel = `${mult}× ${tier.label}`;
      }
      break;
    }
  }
  return {
    officialQty: qty,
    bonusQty,
    totalCards: qty + bonusQty,
    unitPrice,
    totalPrice: Number((qty * unitPrice).toFixed(2)),
    tierLabel,
  };
}

export function calculateSaleTotal(quantity, gameConfig) {
  const combo = calculateComboBreakdown(quantity, gameConfig);
  const promo = gameConfig.bundlePromo;

  if (promo?.enabled && Number(promo.quantity) >= 2 && Number(promo.totalPrice) >= 0) {
    const pq = Math.floor(Number(promo.quantity));
    const bundles = Math.floor(combo.officialQty / pq);
    const remainder = combo.officialQty % pq;
    const total = bundles * Number(promo.totalPrice) + remainder * combo.unitPrice;
    const savings = Math.max(0, combo.officialQty * combo.unitPrice - total);
    return { ...combo, quantity: combo.officialQty, total: Number(total.toFixed(2)), savings: Number(savings.toFixed(2)), bundles };
  }
  return { ...combo, quantity: combo.officialQty, total: combo.totalPrice, savings: 0, bundles: 0 };
}
