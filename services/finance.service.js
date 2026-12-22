/**
 * Motor financiero de viabilidad, punto de equilibrio y reglas de Acumulado Seguro.
 *
 * Responde en tiempo real antes de empezar y al finalizar el bingo:
 * - ¿Alcanza lo vendido (neto tras comisiones) para cubrir los premios?
 * - ¿Cuál es la ganancia neta real para el Comité?
 * - Si NO alcanza: declara Acumulado (duplica pozo 1× → 2×) con protección
 *   para que el Comité JAMÁS pierda dinero si la 2.ª semana tampoco cubre el doble.
 */

export const ACCUMULATED_POLICIES = Object.freeze({
  tope_2x_seguro: {
    id: 'tope_2x_seguro',
    label: 'Pozo Seguro (duplica 1 vez hasta tope 2× — recomendado)',
    description: 'Semana 1 sin cubrir: duplica ($200 → $400). Si Semana 2 tampoco cubre $400, congela el tope en $400 (no sube a $600) y el dinero acumulado de ambas semanas se suma o activa la regla 70/30.',
  },
  proporcional_70_30: {
    id: 'proporcional_70_30',
    label: 'Proporcional 70/30 (cero pérdida garantizada)',
    description: 'Si tras acumular tampoco se alcanza el pozo completo, reparte el 70% del ingreso neto real en premios y asegura el 30% de capital neto para el Comité.',
  },
  duplicar_sin_tope: {
    id: 'duplicar_sin_tope',
    label: 'Duplicación sin tope (+$200 cada semana)',
    description: 'Solo usar si existe fondo de respaldo o auspiciantes confirmados que garanticen cubrir el pozo acumulado.',
  },
});

export function computeLiveViability(state) {
  const { config, sales = [], sellers = [], session = {} } = state || {};
  const rounds = Array.isArray(config?.game?.roundSequence) ? config.game.roundSequence : [];
  const basePrizePool = Number(rounds.reduce((sum, r) => sum + (Number(r.prizeAmount) || 0), 0).toFixed(2));

  const acc = session.accumulated || {
    active: false,
    weekCount: 1,
    carryAmount: 0,
    policy: 'tope_2x_seguro',
    sponsorFund: 0,
  };
  const carryAmount = Number(acc.carryAmount) || 0;
  const sponsorFund = Number(acc.sponsorFund) || 0;
  const weekCount = Math.max(1, Number(acc.weekCount) || 1);
  const policyId = acc.policy || 'tope_2x_seguro';
  const effectivePrizePool = Number((basePrizePool + carryAmount).toFixed(2));

  let grossPaid = 0;
  let commissionsPaid = 0;
  let paidOfficialCards = 0;
  let paidBonusCards = 0;
  let reservedGross = 0;
  let reservedOfficialCards = 0;
  let cancelledCount = 0;

  for (const s of sales) {
    const cards = s.cards || [];
    const offCount = cards.filter((c) => c.cardType !== 'bonus').length;
    const bonCount = cards.filter((c) => c.cardType === 'bonus').length;
    if (s.status === 'anulado') {
      cancelledCount += 1;
      continue;
    }
    const amt = Number(s.amount) || 0;
    if (s.status === 'pagado') {
      grossPaid += amt;
      paidOfficialCards += offCount;
      paidBonusCards += bonCount;
      if (typeof s.commissionAmount === 'number') {
        commissionsPaid += s.commissionAmount;
      } else if (s.sellerId) {
        const sl = sellers.find((x) => x.id === s.sellerId);
        const pct = Math.max(0, Math.min(30, Number(sl?.commissionPct) || 0));
        commissionsPaid += Number((amt * (pct / 100)).toFixed(2));
      }
    } else if (s.status === 'reservado') {
      reservedGross += amt;
      reservedOfficialCards += offCount;
    }
  }

  grossPaid = Number(grossPaid.toFixed(2));
  commissionsPaid = Number(commissionsPaid.toFixed(2));
  reservedGross = Number(reservedGross.toFixed(2));

  const netSalesIncome = Number((grossPaid - commissionsPaid).toFixed(2));
  const totalAvailableFunds = Number((netSalesIncome + sponsorFund).toFixed(2));
  const netProfit = Number((totalAvailableFunds - effectivePrizePool).toFixed(2));
  const shortfall = netProfit < 0 ? Number(Math.abs(netProfit).toFixed(2)) : 0;
  const wouldCoverWithReserved = totalAvailableFunds + reservedGross >= effectivePrizePool;
  const coveragePct = effectivePrizePool > 0
    ? Math.min(999, Number(((totalAvailableFunds / effectivePrizePool) * 100).toFixed(1)))
    : 100;

  // Regla de respaldo proporcional 70/30 si en semana >= 2 tampoco alcanza
  const proportionalPrizePool = Number((totalAvailableFunds * 0.7).toFixed(2));
  const proportionalCommitteeNet = Number((totalAvailableFunds * 0.3).toFixed(2));

  // Siguiente monto acumulado propuesto según política
  let nextCarryIfAccumulated = Number((carryAmount + basePrizePool).toFixed(2));
  let hitCap2x = false;
  if (policyId === 'tope_2x_seguro' && nextCarryIfAccumulated > basePrizePool) {
    // Tope 2× el premio base (ej. $200 base + $200 carry = $400 máximo)
    nextCarryIfAccumulated = basePrizePool;
    hitCap2x = true;
  }

  let status = 'viable'; // 'viable' | 'parcial_reservas' | 'acumulado_recomendado'
  let headline = '';
  let recommendation = '';
  if (netProfit >= 0) {
    status = 'viable';
    headline = `META CUBIERTA — Ganancia neta para el Comité: $${netProfit.toFixed(2)}`;
    recommendation = weekCount > 1
      ? `¡Sí alcanza para pagar el pozo acumulado ($${effectivePrizePool.toFixed(2)}) y queda utilidad neta positiva!`
      : `Sí alcanza para pagar los ${rounds.length} premios ($${effectivePrizePool.toFixed(2)}) y queda utilidad neta positiva.`;
  } else if (wouldCoverWithReserved && reservedGross > 0) {
    status = 'parcial_reservas';
    headline = `FALTAN COBRAR RESERVAS ($${reservedGross.toFixed(2)}) para cubrir $${effectivePrizePool.toFixed(2)}`;
    recommendation = `Si se confirman las ${reservedOfficialCards} tabla(s) reservada(s), se cubren los premios. De lo contrario, declarar ACUMULADO.`;
  } else {
    status = 'acumulado_recomendado';
    headline = `NO ALCANZA PARA PREMIOS — Faltan $${shortfall.toFixed(2)} (Cobertura ${coveragePct}%)`;
    if (weekCount >= 2 && policyId !== 'duplicar_sin_tope') {
      recommendation = `Semana ${weekCount} con acumulado: para no arriesgar capital del Comité, elige (1) congelar el tope en $${(basePrizePool * 2).toFixed(2)} sumando lo recaudado, o (2) aplicar reparto seguro 70/30 ($${proportionalPrizePool.toFixed(2)} en premios y $${proportionalCommitteeNet.toFixed(2)} netos al Comité).`;
    } else {
      recommendation = `Se recomienda declarar ACUMULADO: los premios pasarían de $${effectivePrizePool.toFixed(2)} a $${(basePrizePool + nextCarryIfAccumulated).toFixed(2)} para la siguiente fecha (sin pérdida para el Comité).`;
    }
  }

  return {
    basePrizePool,
    carryAmount,
    sponsorFund,
    effectivePrizePool,
    weekCount,
    policyId,
    grossPaid,
    commissionsPaid,
    netSalesIncome,
    totalAvailableFunds,
    reservedGross,
    paidOfficialCards,
    paidBonusCards,
    reservedOfficialCards,
    cancelledCount,
    netProfit,
    shortfall,
    coveragePct,
    wouldCoverWithReserved,
    proportionalPrizePool,
    proportionalCommitteeNet,
    nextCarryIfAccumulated,
    hitCap2x,
    status,
    headline,
    recommendation,
  };
}

/**
 * Calcula el hash SHA-256 canónico para sellar un informe oficial e impedir alteraciones.
 */
export async function computeReportSealSha256(snapshotObject) {
  const canonical = JSON.stringify(snapshotObject);
  const enc = new TextEncoder();
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(canonical));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}
