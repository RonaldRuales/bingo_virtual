import { formatBallLabel, getActiveRound } from '../config/app.config.js';
import { REINTEGRO_MASCOTS } from '../data/mascots.js';
import { generateBingoCard, reconstructCardFromParams } from '../services/card-generator.service.js';
import {
  connectCloudRoom,
  sendRoomActionToCloud,
  syncSaleStatusToCloud,
  syncSaleToCloud,
  syncSellerCommissionToCloud,
  syncSellerToCloud,
  syncSettlementToCloud,
} from '../services/cloud-adapter.service.js';
import { dispatchOperationalNotification } from '../services/notification.service.js';
import { evaluateCardPattern } from '../services/pattern-checker.service.js';
import { generateCode, secureShuffle } from '../services/rng.service.js';
import { appendAudit, escapeCsvCell, loadState, saveState, subscribeUpdates } from '../services/storage.service.js';
import { playBingoFanfare, playDrawSound, speakAnnouncement, speakBall } from '../services/voice.service.js';
import { clearEl, h, showToast } from './ui-helpers.js';
import { renderCallerView } from './views/caller.view.js';
import { renderDashboardView } from './views/dashboard.view.js';
import { renderPlayerView } from './views/player.view.js';
import { renderPosView } from './views/pos.view.js';
import { renderPrintView } from './views/print.view.js';
import { computeSellerSummary, renderSellersView } from './views/sellers.view.js';
import { renderSettingsView } from './views/settings.view.js';
import { renderTvView } from './views/tv.view.js';

const ALL_NAV_ITEMS = [
  { id: 'inicio', label: 'Inicio' },
  { id: 'ventas', label: 'Ventas' },
  { id: 'vendedores', label: 'Vendedores' },
  { id: 'imprimir', label: 'Imprimir PDF' },
  { id: 'locutor', label: 'Locutor' },
  { id: 'jugador', label: 'Jugador' },
  { id: 'tv', label: 'Pantalla TV' },
  { id: 'config', label: 'Configuración' },
];

function getVisibleNavItems(roleMode) {
  if (roleMode === 'jugador') {
    return [
      { id: 'jugador', label: 'Mis cartones' },
      { id: 'tv', label: 'Ver en vivo' },
    ];
  }
  if (roleMode === 'vendedor') {
    return [
      { id: 'ventas', label: 'Vender cartones' },
      { id: 'tv', label: 'Ver en vivo' },
    ];
  }
  return ALL_NAV_ITEMS;
}

const state = loadState();

const runtime = {
  roleMode: 'admin', // 'admin' | 'jugador' | 'vendedor'
  activeView: 'inicio',
  autoDrawActive: false,
  autoDrawTimer: null,
  playerAutoMark: true,
  playerSortByBest: true,
  playerCompactMode: false,
  playerShowBoard: false,
  playerLocalBalls: [],
  manualMarksByCard: new Map(),
  cloudStatus: { connected: false, mode: 'local', message: 'Modo local activo' },
  auditFilter: 'todas',
  printBatch: [],
  printConfig: {
    source: 'batch',
    perPage: 4,
    orientation: 'portrait',
    quantity: 8,
    courseTag: '',
    sellerId: '',
    showBuyerLines: true,
    showCutLines: true,
    showEventFooter: true,
  },
};

function buildPool(variant) {
  const max = String(variant) === '90' ? 90 : 75;
  const nums = [];
  for (let i = 1; i <= max; i++) nums.push(i);
  return secureShuffle(nums);
}

function ensurePoolInitialized() {
  const max = String(state.config.game.variant) === '90' ? 90 : 75;
  const drawnSet = new Set(state.session.drawnNumbers.map(Number));
  if (!Array.isArray(state.session.remainingPool) || state.session.remainingPool.length === 0) {
    if (drawnSet.size < max) {
      const remaining = [];
      for (let i = 1; i <= max; i++) {
        if (!drawnSet.has(i)) remaining.push(i);
      }
      state.session.remainingPool = secureShuffle(remaining);
    }
  }
}

function stopAutoDraw() {
  runtime.autoDrawActive = false;
  if (runtime.autoDrawTimer) {
    clearInterval(runtime.autoDrawTimer);
    runtime.autoDrawTimer = null;
  }
}

function applyTheme() {
  document.documentElement.setAttribute('data-theme', state.config.themeId || 'lasalle-azul-dorado');
  document.title = state.config.brand.name
    ? `Bingo Virtual — ${state.config.brand.name}`
    : 'Bingo Virtual Pro';
}

function deepAssign(target, patch) {
  for (const [k, v] of Object.entries(patch || {})) {
    if (v && typeof v === 'object' && !Array.isArray(v) && target[k] && typeof target[k] === 'object') {
      deepAssign(target[k], v);
    } else {
      target[k] = v;
    }
  }
}

function recalculateRoundPrizeShares(roundIndex) {
  const policy = state.config.game.winnerPolicy || {};
  const round = state.config.game.roundSequence?.[roundIndex];
  const baseAmount = Number(round?.prizeAmount) || 0;
  if (baseAmount <= 0 || !policy.splitPrizeOnTie) return;

  const sameRound = state.session.winners.filter((w) => Number(w.roundIndex) === Number(roundIndex));
  if (policy.mode === 'empates') {
    const share = Number((baseAmount / Math.max(1, sameRound.length)).toFixed(2));
    for (const w of sameRound) w.prizeShare = share;
  } else if (policy.mode === 'unico' && sameRound.length > 0) {
    sameRound[0].prizeShare = baseAmount;
  }
}

function persistAndRender() {
  saveState(state);
  render();
}

const actions = {
  navigate(viewId) {
    const allowed = getVisibleNavItems(runtime.roleMode);
    if (!allowed.some((i) => i.id === viewId)) {
      viewId = allowed[0].id;
    }
    runtime.activeView = viewId;
    if (viewId !== 'locutor' && viewId !== 'tv' && runtime.autoDrawActive) {
      stopAutoDraw();
    }
    const url = new URL(window.location.href);
    url.searchParams.set('vista', viewId);
    window.history.replaceState({}, '', url.toString());
    render();
    document.getElementById('main-content')?.focus({ preventScroll: true });
  },

  createSale({ buyerName, buyerPhone, course = '', sellerId = '', sellerName = 'Venta directa (Comité)', channel = 'virtual', quantity, bonusQty = 0, amount, commissionPct = 0, commissionAmount, status, paymentMethod, externalTxRef = '' }) {
    const cleanRef = String(externalTxRef || '').trim().toUpperCase();
    if (cleanRef) {
      const dupRefSale = state.sales.find(
        (s) => s.status !== 'anulado' && s.externalTxRef && String(s.externalTxRef).trim().toUpperCase() === cleanRef
      );
      if (dupRefSale) {
        showToast(`Alerta anti-fraude: el comprobante "${cleanRef}" ya fue registrado en la venta ${dupRefSale.id}.`, 'danger');
        return;
      }
    }
    const existingCodes = new Set();
    const existingSigs = new Set();
    let totalActiveCards = 0;
    let totalOfficialIssued = 0;
    for (const s of state.sales) {
      if (s.status !== 'anulado') totalActiveCards += (s.cards || []).filter((c) => c.cardType !== 'bonus').length;
      for (const c of s.cards || []) {
        existingCodes.add(c.code);
        if (c.signature) existingSigs.add(c.signature);
        if (c.cardType !== 'bonus') totalOfficialIssued += 1;
      }
    }
    const maxTotal = Number(state.config.game.maxTotalCards) || 0;
    if (maxTotal > 0 && totalActiveCards + quantity > maxTotal) {
      const remaining = Math.max(0, maxTotal - totalActiveCards);
      showToast(`Cupo insuficiente: quedan ${remaining} tabla(s) disponibles de ${maxTotal}. Ajusta el límite en Configuración.`, 'warning');
      return;
    }
    const cards = [];
    for (let i = 0; i < quantity; i++) {
      const card = generateBingoCard({
        variant: state.config.game.variant,
        freeCenter: state.config.game.freeCenter,
        prefix: state.config.game.cardPrefix,
        existingCodes,
        existingSignatures: existingSigs,
        cardType: 'oficial',
        mascotRotationIndex: totalOfficialIssued + i,
      });
      existingCodes.add(card.code);
      existingSigs.add(card.signature);
      cards.push(card);
    }
    const safeBonus = Math.max(0, Math.min(30, Math.floor(Number(bonusQty) || 0)));
    for (let b = 0; b < safeBonus; b++) {
      const bonusCard = generateBingoCard({
        variant: state.config.game.variant,
        freeCenter: state.config.game.freeCenter,
        prefix: `${state.config.game.cardPrefix}B`,
        existingCodes,
        existingSignatures: existingSigs,
        cardType: 'bonus',
      });
      existingCodes.add(bonusCard.code);
      existingSigs.add(bonusCard.signature);
      cards.push(bonusCard);
    }

    const gross = Number(amount) || 0;
    const pct = Math.max(0, Math.min(30, Number(commissionPct) || 0));
    const commAmt = typeof commissionAmount === 'number'
      ? Number(commissionAmount.toFixed(2))
      : Number((gross * (pct / 100)).toFixed(2));
    const netAmt = Number((gross - commAmt).toFixed(2));

    const sale = {
      id: generateCode('VTA', 5),
      createdAt: new Date().toISOString(),
      buyerName,
      buyerPhone,
      course: String(course || '').trim(),
      sellerId: sellerId || '',
      sellerName: sellerName || 'Venta directa (Comité)',
      channel: channel === 'fisico' ? 'fisico' : 'virtual',
      officialQty: quantity,
      bonusQty: safeBonus,
      amount: gross,
      commissionPct: pct,
      commissionAmount: commAmt,
      netAmount: netAmt,
      status,
      paymentMethod,
      externalTxRef: cleanRef,
      cards,
    };

    // Si el vendedor tiene saldo prepagado ("Recargas") activo, descontar el neto tras comisión
    if (sellerId) {
      const sellerObj = (state.sellers || []).find((x) => x.id === sellerId);
      if (sellerObj && typeof sellerObj.prepaidBalance === 'number' && sellerObj.prepaidBalance > 0) {
        sellerObj.prepaidBalance = Number(Math.max(0, sellerObj.prepaidBalance - netAmt).toFixed(2));
        appendAudit(state, 'RECARGA_DESCONTADA', `${sellerObj.id} — ${sellerObj.name}: -${state.config.brand.currencySymbol}${netAmt.toFixed(2)} (saldo ${state.config.brand.currencySymbol}${sellerObj.prepaidBalance.toFixed(2)})`);
      }
    }

    state.sales.unshift(sale);
    const commLog = pct > 0 ? `, com ${pct}% ${state.config.brand.currencySymbol}${commAmt.toFixed(2)}` : '';
    const bonusLog = safeBonus > 0 ? ` + ${safeBonus} BONUS` : '';
    appendAudit(state, 'VENTA_CREADA', `${sale.id} • ${sale.sellerName} [${sale.channel}] (${quantity} of.${bonusLog}, ${status}, ${state.config.brand.currencySymbol}${sale.amount.toFixed(2)}${commLog})`);
    persistAndRender();
    syncSaleToCloud(state.config.cloud, sale).catch(() => {});
    showToast(`Venta ${sale.id} creada: ${quantity} oficial(es)${bonusLog}.`, 'success');

    if (state.notifications.ntfy?.notifyOnSale) {
      dispatchOperationalNotification({
        eventType: 'sale',
        title: `Nueva venta ${sale.id}`,
        message: `${cards.length} cartón(es) • ${status.toUpperCase()} • ${state.config.brand.currencySymbol}${sale.amount.toFixed(2)}`,
        notificationsConfig: state.notifications,
      }).catch(() => {});
    }
  },

  updateSaleStatus(saleId, newStatus, meta = {}) {
    const sale = state.sales.find((s) => s.id === saleId);
    if (!sale) return;
    sale.status = newStatus;
    if (newStatus === 'anulado') {
      sale.cancelReason = String(meta.cancelReason || 'Sin motivo').trim();
      sale.cancelledBy = String(meta.cancelledBy || 'Admin').trim();
      sale.cancelledAt = new Date().toISOString();
      appendAudit(state, 'VENTA_ANULADA', `${sale.id} (${sale.sellerName || 'Sin asignar'}) — Motivo: ${sale.cancelReason} • Autorizó: ${sale.cancelledBy}`);
    } else {
      appendAudit(state, 'VENTA_ESTADO', `${sale.id} -> ${newStatus}`);
    }
    persistAndRender();
    syncSaleStatusToCloud(state.config.cloud, sale.id, newStatus, meta).catch(() => {});
    showToast(`Venta ${sale.id} actualizada a "${newStatus}".`, 'success');
  },

  createSeller({ name, role, channel, course, phone, quota, commissionPct = 0 }) {
    if (!Array.isArray(state.sellers)) state.sellers = [];
    const comm = Math.max(0, Math.min(30, Number(commissionPct) || 0));
    const seller = {
      id: generateCode('VND', 4),
      name,
      role,
      channel,
      course,
      phone,
      quota,
      commissionPct: comm,
      status: 'activo',
      createdAt: new Date().toISOString(),
    };
    state.sellers.unshift(seller);
    appendAudit(state, 'VENDEDOR_CREADO', `${seller.id} — ${seller.name} (${seller.role}, ${seller.channel}, cupo ${seller.quota}, com. ${comm}%)`);
    persistAndRender();
    syncSellerToCloud(state.config.cloud, seller).catch(() => {});
    showToast(`Responsable ${seller.name} (${seller.id}) registrado (${comm}% comisión).`, 'success');
  },

  updateSellerCommission(sellerId, commissionPct) {
    const seller = (state.sellers || []).find((s) => s.id === sellerId);
    if (!seller) return;
    const comm = Math.max(0, Math.min(30, Number(commissionPct) || 0));
    seller.commissionPct = comm;
    appendAudit(state, 'VENDEDOR_COMISION', `${seller.id} — ${seller.name}: comisión ajustada a ${comm}%`);
    persistAndRender();
    syncSellerCommissionToCloud(state.config.cloud, seller.id, comm).catch(() => {});
    showToast(`Comisión de ${seller.name} actualizada a ${comm}%.`, 'success');
  },

  creditSellerPrepaid(sellerId, amount, reference = '') {
    const seller = (state.sellers || []).find((s) => s.id === sellerId);
    const val = Number(amount) || 0;
    if (!seller || val <= 0) return;
    seller.prepaidBalance = Number(((Number(seller.prepaidBalance) || 0) + val).toFixed(2));
    appendAudit(state, 'RECARGA_VENDEDOR', `${seller.id} — ${seller.name}: +${state.config.brand.currencySymbol}${val.toFixed(2)}${reference ? ` (ref: ${reference})` : ''} • saldo ${state.config.brand.currencySymbol}${seller.prepaidBalance.toFixed(2)}`);
    persistAndRender();
    showToast(`Recarga acreditada a ${seller.name}. Saldo: ${state.config.brand.currencySymbol}${seller.prepaidBalance.toFixed(2)}.`, 'success');
  },

  toggleSellerStatus(sellerId) {
    const seller = (state.sellers || []).find((s) => s.id === sellerId);
    if (!seller) return;
    seller.status = seller.status === 'activo' ? 'suspendido' : 'activo';
    appendAudit(state, seller.status === 'activo' ? 'VENDEDOR_REACTIVADO' : 'VENDEDOR_SUSPENDIDO', `${seller.id} — ${seller.name}`);
    persistAndRender();
    showToast(`Estado de ${seller.name}: ${seller.status}.`, 'info');
  },

  createSettlement({ sellerId, amount, method, reference, receivedBy }) {
    if (!Array.isArray(state.settlements)) state.settlements = [];
    const seller = (state.sellers || []).find((s) => s.id === sellerId);
    if (!seller) return;
    const entry = {
      id: generateCode('ARQ', 5),
      sellerId: seller.id,
      sellerName: seller.name,
      amount: Number(amount),
      method,
      reference,
      receivedBy,
      createdAt: new Date().toISOString(),
    };
    state.settlements.unshift(entry);
    appendAudit(state, 'ENTREGA_CAJA', `${entry.id} — ${seller.name} entregó ${state.config.brand.currencySymbol}${entry.amount.toFixed(2)} (${method}${reference ? `, ref: ${reference}` : ''}) a ${receivedBy}`);
    persistAndRender();
    syncSettlementToCloud(state.config.cloud, entry).catch(() => {});
    showToast(`Entrega ${entry.id} registrada correctamente.`, 'success');
  },

  setAuditFilter(filter) {
    runtime.auditFilter = filter || 'todas';
    render();
  },

  exportAuditReportCsv() {
    const sym = state.config.brand.currencySymbol || '$';
    const headers = ['ID Vendedor', 'Nombre', 'Rol', 'Canal', 'Curso / Sector', 'Cupo', 'Comision %', 'Prepago USD', 'Pagadas', 'Reservadas', 'Anuladas', 'Bruto Vendido', 'Comision USD', 'Neto Esperado', 'Entregado', 'Saldo'];
    const rows = (state.sellers || []).map((s) => {
      const sum = computeSellerSummary(s, state.sales, state.settlements || []);
      return [
        s.id, s.name, s.role, s.channel, s.course, s.quota, `${sum.commissionPct}%`,
        `${sym}${(Number(s.prepaidBalance) || 0).toFixed(2)}`,
        sum.paidCards, sum.reservedCards, sum.cancelledCards,
        `${sym}${sum.grossAmount.toFixed(2)}`, `${sym}${sum.commissionAmount.toFixed(2)}`,
        `${sym}${sum.expectedAmount.toFixed(2)}`, `${sym}${sum.deliveredAmount.toFixed(2)}`,
        `${sym}${sum.balance.toFixed(2)}`,
      ].map(escapeCsvCell).join(',');
    });
    const csv = '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `auditoria-vendedores-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  },

  drawNextBall() {
    ensurePoolInitialized();
    if (state.session.remainingPool.length === 0) {
      stopAutoDraw();
      showToast('Todas las bolillas del tablero ya fueron cantadas.', 'info');
      render();
      return;
    }
    const next = state.session.remainingPool.pop();
    state.session.drawnNumbers.push(next);
    state.session.lastBall = next;
    state.session.status = 'en_curso';
    if (!state.session.startedAt) state.session.startedAt = new Date().toISOString();

    if (state.config.game.soundEffectsEnabled) playDrawSound();
    if (state.config.game.voiceEnabled) {
      speakBall(next, state.config.game.variant, state.config.game.voiceRate);
    }

    appendAudit(state, 'BOLILLA_CANTADA', formatBallLabel(next, state.config.game.variant));
    persistAndRender();
    sendRoomActionToCloud(state.config.cloud, 'mark', { ball: next }).catch(() => {});
  },

  /**
   * Permite marcar o desmarcar manualmente bolillas físicas durante transmisiones
   * en TikTok Live / Facebook Live con tómbola real.
   */
  toggleManualBall(num, onlyMark = false) {
    const n = Number(num);
    const max = String(state.config.game.variant) === '90' ? 90 : 75;
    if (!Number.isInteger(n) || n < 1 || n > max) return;

    ensurePoolInitialized();
    const idx = state.session.drawnNumbers.indexOf(n);

    if (idx !== -1) {
      if (onlyMark) {
        showToast(`La bolilla ${formatBallLabel(n, state.config.game.variant)} ya estaba marcada.`, 'info');
        return;
      }
      state.session.drawnNumbers.splice(idx, 1);
      if (!state.session.remainingPool.includes(n)) {
        state.session.remainingPool.push(n);
      }
      state.session.lastBall = state.session.drawnNumbers.length > 0
        ? state.session.drawnNumbers[state.session.drawnNumbers.length - 1]
        : null;
      appendAudit(state, 'BOLILLA_DESMARCADA', `${formatBallLabel(n, state.config.game.variant)} (corrección manual)`);
      persistAndRender();
      sendRoomActionToCloud(state.config.cloud, 'unmark', { ball: n }).catch(() => {});
      showToast(`Bolilla ${formatBallLabel(n, state.config.game.variant)} desmarcada.`, 'info');
      return;
    }

    state.session.drawnNumbers.push(n);
    state.session.remainingPool = state.session.remainingPool.filter((x) => x !== n);
    state.session.lastBall = n;
    state.session.status = 'en_curso';
    if (!state.session.startedAt) state.session.startedAt = new Date().toISOString();

    if (state.config.game.soundEffectsEnabled) playDrawSound();
    if (state.config.game.voiceEnabled) {
      speakBall(n, state.config.game.variant, state.config.game.voiceRate);
    }

    appendAudit(state, 'BOLILLA_FISICA_MARCADA', formatBallLabel(n, state.config.game.variant));
    persistAndRender();
    sendRoomActionToCloud(state.config.cloud, 'mark', { ball: n }).catch(() => {});
  },

  undoLastBall() {
    if (state.session.drawnNumbers.length === 0) return;
    const removed = state.session.drawnNumbers.pop();
    if (!state.session.remainingPool.includes(removed)) {
      state.session.remainingPool.push(removed);
    }
    state.session.lastBall = state.session.drawnNumbers.length > 0
      ? state.session.drawnNumbers[state.session.drawnNumbers.length - 1]
      : null;
    appendAudit(state, 'BOLILLA_DESHECHA', formatBallLabel(removed, state.config.game.variant));
    persistAndRender();
    sendRoomActionToCloud(state.config.cloud, 'undo', {}).catch(() => {});
    showToast(`Se deshizo la última bolilla (${formatBallLabel(removed, state.config.game.variant)}).`, 'info');
  },

  toggleAutoDraw() {
    if (runtime.autoDrawActive) {
      stopAutoDraw();
      render();
      return;
    }
    runtime.autoDrawActive = true;
    const ms = Math.max(2000, (Number(state.config.game.autoDrawIntervalSec) || 5) * 1000);
    actions.drawNextBall();
    runtime.autoDrawTimer = setInterval(() => {
      actions.drawNextBall();
    }, ms);
    render();
  },

  resetBoard() {
    stopAutoDraw();
    state.session.drawnNumbers = [];
    state.session.remainingPool = buildPool(state.config.game.variant);
    state.session.lastBall = null;
    state.session.status = 'esperando';
    state.session.startedAt = null;
    state.session.endedAt = null;
    appendAudit(state, 'BOLILLERO_REINICIADO', `Variante ${state.config.game.variant}`);
    persistAndRender();
    sendRoomActionToCloud(state.config.cloud, 'reset', { variant: state.config.game.variant }).catch(() => {});
    showToast('Bolillero reiniciado con nuevo orden criptográfico.', 'success');
  },

  setActivePattern(patternId) {
    state.config.game.activePatternId = patternId;
    appendAudit(state, 'PATRON_CAMBIADO', patternId);
    persistAndRender();
    showToast('Modalidad ganadora actualizada.', 'info');
  },

  toggleCustomPatternCell(r, c) {
    const mat = state.config.game.customPatternMatrix.map((row) => [...row]);
    mat[r][c] = mat[r][c] ? 0 : 1;
    state.config.game.customPatternMatrix = mat;
    persistAndRender();
  },

  selectRound(index) {
    const rounds = state.config.game.roundSequence || [];
    if (index < 0 || index >= rounds.length) return;
    state.config.game.activeRoundIndex = index;
    state.config.game.activePatternId = rounds[index].patternId || state.config.game.activePatternId;
    appendAudit(state, 'RONDA_ACTIVADA', rounds[index].label);
    persistAndRender();
    sendRoomActionToCloud(state.config.cloud, 'round', {
      activeRoundIndex: index,
      activePatternId: state.config.game.activePatternId,
    }).catch(() => {});
    showToast(`Ronda activa: ${rounds[index].label}`, 'info');
  },

  advanceRound(resetBolillero = false) {
    const rounds = state.config.game.roundSequence || [];
    const nextIdx = Math.min(rounds.length - 1, (Number(state.config.game.activeRoundIndex) || 0) + 1);
    state.config.game.activeRoundIndex = nextIdx;
    state.config.game.activePatternId = rounds[nextIdx].patternId;
    if (resetBolillero) {
      stopAutoDraw();
      state.session.drawnNumbers = [];
      state.session.remainingPool = buildPool(state.config.game.variant);
      state.session.lastBall = null;
      sendRoomActionToCloud(state.config.cloud, 'reset', { variant: state.config.game.variant }).catch(() => {});
    }
    sendRoomActionToCloud(state.config.cloud, 'round', {
      activeRoundIndex: nextIdx,
      activePatternId: state.config.game.activePatternId,
    }).catch(() => {});
    appendAudit(state, 'RONDA_AVANZADA', `${rounds[nextIdx].label} (reinicio=${resetBolillero})`);
    persistAndRender();
    showToast(`Avanzaste a ${rounds[nextIdx].label}.`, 'success');
  },

  addRound() {
    const nextNum = (state.config.game.roundSequence?.length || 0) + 1;
    const defaultPat = state.config.game.variant === '90' ? 'linea-90' : 'quina-linea';
    state.config.game.roundSequence.push({
      id: `ronda-${Date.now()}`,
      label: `Ronda ${nextNum}`,
      patternId: defaultPat,
      prizeLabel: 'Por definir',
      prizeAmount: 0,
      maxWinners: 1,
    });
    persistAndRender();
    showToast(`Ronda ${nextNum} agregada.`, 'success');
  },

  updateRound(index, patch) {
    const round = state.config.game.roundSequence?.[index];
    if (!round) return;
    Object.assign(round, patch);
    if (index === state.config.game.activeRoundIndex && patch.patternId) {
      state.config.game.activePatternId = patch.patternId;
    }
    persistAndRender();
  },

  deleteRound(index) {
    if ((state.config.game.roundSequence?.length || 0) <= 1) return;
    state.config.game.roundSequence.splice(index, 1);
    if (state.config.game.activeRoundIndex >= state.config.game.roundSequence.length) {
      state.config.game.activeRoundIndex = state.config.game.roundSequence.length - 1;
    }
    persistAndRender();
    showToast('Ronda eliminada.', 'info');
  },

  registerWinner({ buyerName, buyerPhone = '', cardCode, patternName }) {
    const policy = state.config.game.winnerPolicy || { mode: 'empates', maxWinnersPerRound: 3, splitPrizeOnTie: true, pauseAutoDrawOnWinner: true };
    const roundIndex = Math.max(0, Number(state.config.game.activeRoundIndex) || 0);
    const activeRound = getActiveRound(state.config.game);
    const bonusAllowed = Array.isArray(state.config.game.bonusAllowedPatterns)
      ? state.config.game.bonusAllowedPatterns
      : ['quina-linea', 'cuatro-esquinas', 'cruz', 'linea-90'];

    // Validar que una tabla BONUS jamás gane el Premio Mayor / rondas no permitidas
    for (const s of state.sales) {
      const c = (s.cards || []).find((x) => x.code === cardCode);
      if (c && c.cardType === 'bonus' && !bonusAllowed.includes(state.config.game.activePatternId)) {
        showToast(`La tabla ${cardCode} es BONUS (SOLO QUINAS) y no participa en "${activeRound.label}".`, 'warning');
        return;
      }
    }
    const roundWinners = state.session.winners.filter((w) => Number(w.roundIndex) === roundIndex);

    if (policy.mode === 'unico' && roundWinners.length >= 1) {
      showToast('Modo ganador único activo: esta ronda ya tiene ganador. Avanza a la siguiente ronda o cambia la regla.', 'warning');
      return;
    }
    if (policy.mode === 'puestos' && roundWinners.length >= (Number(policy.maxWinnersPerRound) || 3)) {
      showToast(`Se alcanzó el máximo de ${policy.maxWinnersPerRound} puesto(s) para esta ronda.`, 'warning');
      return;
    }
    const exists = state.session.winners.some((w) => w.cardCode === cardCode && Number(w.roundIndex) === roundIndex && w.patternName === patternName);
    if (exists) {
      showToast('Este cartón ya está registrado como ganador en esta ronda.', 'warning');
      return;
    }

    if (policy.pauseAutoDrawOnWinner !== false) stopAutoDraw();

    const placeNum = roundWinners.length + 1;
    const placeLabel =
      policy.mode === 'puestos'
        ? `${placeNum}.º Premio`
        : policy.mode === 'empates' && roundWinners.length > 0
          ? 'Empate'
          : 'Ganador';

    const winner = {
      id: generateCode('WIN', 5),
      roundIndex,
      roundLabel: activeRound.label,
      patternName,
      cardCode,
      buyerName,
      buyerPhone,
      placeLabel,
      winningBallLabel: state.session.lastBall !== null ? formatBallLabel(state.session.lastBall, state.config.game.variant) : '—',
      prizeShare: Number(activeRound.prizeAmount) || 0,
      verifiedAt: new Date().toISOString(),
    };
    state.session.winners.unshift(winner);
    recalculateRoundPrizeShares(roundIndex);

    playBingoFanfare();
    if (state.config.game.voiceEnabled) {
      speakAnnouncement(`¡Bingo verificado! ${placeLabel}: felicitaciones a ${buyerName}, cartón ${cardCode}.`);
    }
    appendAudit(state, 'GANADOR_VERIFICADO', `${cardCode} (${buyerName}) — ${activeRound.label} [${placeLabel}]`);
    persistAndRender();
    showToast(`¡${placeLabel} registrado: ${buyerName} (${cardCode})!`, 'success');

    if (state.notifications.ntfy?.notifyOnClaim) {
      dispatchOperationalNotification({
        eventType: 'claim',
        title: `¡BINGO! ${placeLabel} — ${cardCode}`,
        message: `${activeRound.label} • ${patternName}.`,
        notificationsConfig: state.notifications,
      }).catch(() => {});
    }
  },

  removeWinner(idOrCode, patternName) {
    const idx = state.session.winners.findIndex((w) => w.id === idOrCode || (w.cardCode === idOrCode && w.patternName === patternName));
    if (idx === -1) return;
    const [removed] = state.session.winners.splice(idx, 1);
    recalculateRoundPrizeShares(removed.roundIndex);
    appendAudit(state, 'GANADOR_QUITADO', `${removed.cardCode} (${removed.buyerName})`);
    persistAndRender();
    showToast(`Se quitó el registro de ${removed.cardCode}.`, 'info');
  },

  drawReintegroMascot() {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    const mascot = REINTEGRO_MASCOTS[arr[0] % REINTEGRO_MASCOTS.length];
    state.session.reintegroMascot = { ...mascot, drawnAt: new Date().toISOString() };
    appendAudit(state, 'REINTEGRO_SORTEADO', `Mascota de reintegro: ${mascot.emoji} ${mascot.name} (sin salida de efectivo)`);
    playBingoFanfare();
    if (state.config.game.voiceEnabled) {
      speakAnnouncement(`Mascota de reintegro de hoy: ${mascot.name}. Quien tenga esta figura recibe una tabla bonus para el próximo viernes.`);
    }
    persistAndRender();
    showToast(`Mascota de reintegro: ${mascot.emoji} ${mascot.name}`, 'success');
  },

  applyTenantPreset(preset) {
    if (!preset) return;
    state.config.brand = { ...state.config.brand, ...preset.brand };
    state.config.themeId = preset.themeId || state.config.themeId;
    if (preset.cardPrefix) state.config.game.cardPrefix = preset.cardPrefix;
    if (preset.roomCode) {
      state.config.cloud.roomCode = preset.roomCode;
      state.session.roomCode = preset.roomCode;
    }
    appendAudit(state, 'PERFIL_MARCA_APLICADO', preset.label);
    persistAndRender();
    showToast(`Perfil aplicado: ${preset.label}`, 'success');
  },

  applyImportedBrandProfile(profile) {
    if (profile.brand) state.config.brand = { ...state.config.brand, ...profile.brand };
    if (profile.themeId) state.config.themeId = profile.themeId;
    if (profile.cardPrefix) state.config.game.cardPrefix = profile.cardPrefix;
    if (typeof profile.cardPrice === 'number') state.config.game.cardPrice = profile.cardPrice;
    if (profile.bundlePromo) state.config.game.bundlePromo = profile.bundlePromo;
    if (profile.winnerPolicy) state.config.game.winnerPolicy = { ...state.config.game.winnerPolicy, ...profile.winnerPolicy };
    if (Array.isArray(profile.roundSequence) && profile.roundSequence.length > 0) {
      state.config.game.roundSequence = profile.roundSequence;
      state.config.game.activeRoundIndex = 0;
    }
    if (profile.roomCode) {
      state.config.cloud.roomCode = profile.roomCode;
      state.session.roomCode = profile.roomCode;
    }
    appendAudit(state, 'PERFIL_IMPORTADO', state.config.brand.name);
    persistAndRender();
    showToast(`Perfil importado: ${state.config.brand.name}`, 'success');
  },

  loadPlayerCardByCode(code) {
    const clean = code.toUpperCase();
    for (const s of state.sales) {
      if (s.status === 'anulado') continue;
      const found = (s.cards || []).find((c) => c.code.toUpperCase() === clean);
      if (found) {
        if (!state.playerCards.some((x) => x.code === found.code)) {
          state.playerCards.unshift(found);
          persistAndRender();
        }
        showToast(`Cartón ${found.code} cargado.`, 'success');
        return;
      }
    }
    showToast(`No se encontró el cartón ${clean} en esta sesión local. Usa el enlace completo recibido por WhatsApp.`, 'warning');
  },

  recoverPlayerCards(query) {
    const raw = String(query || '').trim();
    if (raw.length < 3) {
      showToast('Escribe tu código LST-XXXXXX o los últimos 4 dígitos de tu celular.', 'warning');
      return;
    }
    const qUpper = raw.toUpperCase();
    const digits = raw.replace(/\D/g, '');
    const isPhoneSuffix = digits.length >= 4 && digits.length === raw.replace(/[\s\-()]/g, '').length;
    let recovered = 0;

    for (const s of state.sales) {
      if (s.status === 'anulado') continue;
      const phoneDigits = String(s.buyerPhone || '').replace(/\D/g, '');
      const matchPhone = isPhoneSuffix && phoneDigits.length >= 4 && phoneDigits.endsWith(digits.slice(-4));
      const matchCode = (s.cards || []).some((c) => c.code.toUpperCase() === qUpper);
      if (matchCode || matchPhone) {
        for (const c of s.cards || []) {
          if (!state.playerCards.some((x) => x.code === c.code)) {
            state.playerCards.push(c);
            recovered += 1;
          }
        }
      }
    }
    if (recovered > 0) {
      if (state.playerCards.length >= 4) runtime.playerCompactMode = true;
      persistAndRender();
      showToast(`Se recuperaron ${recovered} tabla(s) activa(s) en tu pantalla.`, 'success');
    } else {
      showToast('No encontramos tablas activas con ese dato en esta sesión local. Solicita tu enlace de respaldo al Comité o tu vendedor.', 'warning');
    }
  },

  addDemoPracticeCard() {
    const card = generateBingoCard({
      variant: state.config.game.variant,
      freeCenter: state.config.game.freeCenter,
      prefix: 'PRAC',
    });
    state.playerCards.unshift(card);
    persistAndRender();
    showToast(`Cartón de práctica ${card.code} generado.`, 'success');
  },

  removePlayerCard(code) {
    state.playerCards = state.playerCards.filter((c) => c.code !== code);
    persistAndRender();
  },

  togglePlayerMark(cardCode, num) {
    let set = runtime.manualMarksByCard.get(cardCode);
    if (!set) {
      set = new Set();
      runtime.manualMarksByCard.set(cardCode, set);
    }
    if (set.has(num)) set.delete(num);
    else set.add(num);
    render();
  },

  setPlayerAutoMark(enabled) {
    runtime.playerAutoMark = Boolean(enabled);
    render();
  },

  setPlayerSortByBest(enabled) {
    runtime.playerSortByBest = Boolean(enabled);
    render();
  },

  togglePlayerCompactMode() {
    runtime.playerCompactMode = !runtime.playerCompactMode;
    render();
  },

  togglePlayerBoard() {
    runtime.playerShowBoard = !runtime.playerShowBoard;
    render();
  },

  togglePlayerLocalBall(num) {
    const n = Number(num);
    const max = String(state.config.game.variant) === '90' ? 90 : 75;
    if (!Number.isInteger(n) || n < 1 || n > max) return;
    const idx = runtime.playerLocalBalls.indexOf(n);
    if (idx !== -1) {
      runtime.playerLocalBalls.splice(idx, 1);
      showToast(`Se quitó la bolilla ${formatBallLabel(n, state.config.game.variant)} de tus tablas.`, 'info');
    } else {
      runtime.playerLocalBalls.push(n);
      if (state.config.game.soundEffectsEnabled) playDrawSound();
      showToast(`Bolilla ${formatBallLabel(n, state.config.game.variant)} marcada en todas tus tablas.`, 'success');
    }
    render();
  },

  undoLastPlayerLocalBall() {
    if (runtime.playerLocalBalls.length === 0) return;
    const removed = runtime.playerLocalBalls.pop();
    showToast(`Se deshizo la última bolilla anotada (${formatBallLabel(removed, state.config.game.variant)}).`, 'info');
    render();
  },

  refreshPlayerView() {
    const latest = loadState();
    state.config = latest.config;
    state.session = latest.session;
    state.sales = latest.sales;
    state.payments = latest.payments;
    state.notifications = latest.notifications;
    showToast(
      `Vista actualizada (${state.session.drawnNumbers.length} bolilla(s) oficial(es) en sala).`,
      'success'
    );
    render();
  },

  addPlayerLocalBall(num) {
    const n = Number(num);
    if (!runtime.playerLocalBalls.includes(n)) {
      runtime.playerLocalBalls.push(n);
      if (state.config.game.soundEffectsEnabled) playDrawSound();
      showToast(`Bolilla ${formatBallLabel(n, state.config.game.variant)} marcada en todas tus tablas.`, 'success');
    } else {
      showToast(`La bolilla ${formatBallLabel(n, state.config.game.variant)} ya estaba anotada.`, 'info');
    }
    render();
  },

  clearPlayerLocalBalls() {
    runtime.playerLocalBalls = [];
    showToast('Se limpiaron tus bolillas anotadas.', 'info');
    render();
  },

  claimBingoFromPlayer(card) {
    const bonusAllowed = Array.isArray(state.config.game.bonusAllowedPatterns)
      ? state.config.game.bonusAllowedPatterns
      : ['quina-linea', 'linea-90'];
    if (card?.cardType === 'bonus' && !bonusAllowed.includes(state.config.game.activePatternId)) {
      showToast('Esta tabla BONUS participa únicamente en rondas de Quinas.', 'warning');
      return;
    }
    const res = evaluateCardPattern(card, state.session.drawnNumbers, state.config.game.activePatternId, state.config.game.customPatternMatrix);
    if (!res.isWinner) return;
    playBingoFanfare();
    dispatchOperationalNotification({
      eventType: 'claim',
      title: `Reclamo de BINGO: ${card.code}`,
      message: `Un jugador reclama ${res.patternName} (${res.detail}) con cartón ${card.code}.`,
      notificationsConfig: state.notifications,
    }).catch(() => {});
  },

  updateConfigPatch(patch, resetPool = false) {
    deepAssign(state.config, patch);
    if (patch.cloud?.roomCode) state.session.roomCode = patch.cloud.roomCode;
    if (resetPool) {
      state.session.drawnNumbers = [];
      state.session.remainingPool = buildPool(state.config.game.variant);
      state.session.lastBall = null;
      state.playerCards = [];
    }
    applyTheme();
    connectCloudRoom({
      cloudConfig: state.config.cloud,
      onEvent: handleCloudEvent,
      onStatus: (st) => {
        runtime.cloudStatus = st;
      },
    });
    persistAndRender();
  },

  updateNotificationsPatch(patch) {
    deepAssign(state.notifications, patch);
    persistAndRender();
  },

  updatePaymentsPatch(patch) {
    deepAssign(state.payments, patch);
    persistAndRender();
  },

  updatePrintConfig(patch, rerender = true) {
    runtime.printConfig = { ...runtime.printConfig, ...patch };
    if (rerender) render();
  },

  generatePrintBatch(quantity) {
    const existingCodes = new Set();
    const existingSigs = new Set();
    for (const s of state.sales) {
      for (const c of s.cards || []) {
        existingCodes.add(c.code);
        if (c.signature) existingSigs.add(c.signature);
      }
    }
    const batch = [];
    for (let i = 0; i < quantity; i++) {
      const card = generateBingoCard({
        variant: state.config.game.variant,
        freeCenter: state.config.game.freeCenter,
        prefix: state.config.game.cardPrefix,
        existingCodes,
        existingSignatures: existingSigs,
      });
      existingCodes.add(card.code);
      existingSigs.add(card.signature);
      batch.push(card);
    }
    runtime.printBatch = batch;
    runtime.printConfig.quantity = quantity;
    runtime.printConfig.source = 'batch';
    showToast(`Lote generado: ${batch.length} tabla(s) única(s) sin repetir.`, 'success');
    render();
  },

  registerPrintBatchAsSales() {
    if (runtime.printBatch.length === 0) return;
    const activeCount = state.sales
      .filter((s) => s.status !== 'anulado')
      .reduce((sum, s) => sum + (s.cards || []).filter((c) => c.cardType !== 'bonus').length, 0);
    const maxTotal = Number(state.config.game.maxTotalCards) || 0;
    if (maxTotal > 0 && activeCount + runtime.printBatch.length > maxTotal) {
      showToast(`El lote excede el cupo máximo de ${maxTotal} tablas (disponibles: ${Math.max(0, maxTotal - activeCount)}).`, 'warning');
      return;
    }
    const label = runtime.printConfig.courseTag?.trim() || 'Lote impreso (por asignar)';
    const chosenSeller = (state.sellers || []).find((s) => s.id === runtime.printConfig.sellerId);
    const sale = {
      id: generateCode('IMP', 5),
      createdAt: new Date().toISOString(),
      buyerName: label,
      buyerPhone: '',
      course: runtime.printConfig.courseTag?.trim() || '',
      sellerId: chosenSeller ? chosenSeller.id : '',
      sellerName: chosenSeller ? chosenSeller.name : 'Venta directa (Comité)',
      channel: 'fisico',
      amount: Number((runtime.printBatch.length * Number(state.config.game.cardPrice || 0)).toFixed(2)),
      status: 'reservado',
      paymentMethod: 'Impreso / En efectivo',
      cards: [...runtime.printBatch],
    };
    state.sales.unshift(sale);
    appendAudit(state, 'LOTE_IMPRESO_REGISTRADO', `${sale.id} • ${sale.sellerName} (${sale.cards.length} tablas físicas para ${label})`);
    runtime.printBatch = [];
    runtime.printConfig.source = 'sales';
    persistAndRender();
    syncSaleToCloud(state.config.cloud, sale).catch(() => {});
    showToast(`Lote ${sale.id} registrado en Ventas (${sale.cards.length} tablas listas para verificar en Locutor).`, 'success');
  },

  exportPrintBatchCsv(cards) {
    const headers = ['N', 'Codigo', 'Tipo', 'Variante', 'Semilla', 'Curso/Lote', 'Comprador'];
    const rows = cards.map((c, idx) => [
      idx + 1,
      c.code,
      c.cardType === 'bonus' ? 'BONUS' : 'OFICIAL',
      c.variant,
      c.seed,
      c.course || runtime.printConfig.courseTag || '',
      c.buyerName || '',
    ].map(escapeCsvCell).join(','));
    const csv = '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `codigos-tablas-impresas-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  },
};

function handleCloudEvent(evt) {
  if (!evt || typeof evt !== 'object') return;
  if (evt.type === 'ROOM_STATE' && evt.session) {
    state.session = { ...state.session, ...evt.session };
    render();
  }
}

function renderHeader() {
  const brandTitle = document.getElementById('header-brand-title');
  const brandSub = document.getElementById('header-brand-sub');
  const logoImg = document.getElementById('header-brand-logo');
  const orgLogoImg = document.getElementById('header-organizer-logo');

  if (brandTitle) brandTitle.textContent = state.config.brand.name;
  if (brandSub) {
    const parts = [state.config.brand.organizer, state.config.brand.city || `Sala ${state.session.roomCode}`].filter(Boolean);
    brandSub.textContent = parts.join(' • ');
  }
  if (logoImg) {
    if (state.config.brand.logoUrl) {
      logoImg.src = state.config.brand.logoUrl;
      logoImg.alt = state.config.brand.logoAlt || state.config.brand.name;
      logoImg.hidden = false;
    } else {
      logoImg.hidden = true;
    }
  }
  if (orgLogoImg) {
    if (state.config.brand.organizerLogoUrl) {
      orgLogoImg.src = state.config.brand.organizerLogoUrl;
      orgLogoImg.alt = state.config.brand.organizerLogoAlt || state.config.brand.organizer;
      orgLogoImg.hidden = false;
    } else {
      orgLogoImg.hidden = true;
    }
  }

  const nav = document.getElementById('main-nav');
  if (!nav) return;
  clearEl(nav);
  for (const item of getVisibleNavItems(runtime.roleMode)) {
    nav.appendChild(
      h(
        'button',
        {
          type: 'button',
          className: 'nav-btn',
          'aria-current': runtime.activeView === item.id ? 'page' : null,
          onClick: () => actions.navigate(item.id),
        },
        item.label
      )
    );
  }
}

function render() {
  applyTheme();
  renderHeader();
  const main = document.getElementById('main-content');
  if (!main) return;
  clearEl(main);

  const adminLink = document.getElementById('admin-access-link');
  if (adminLink) adminLink.hidden = runtime.roleMode === 'admin';

  let viewNode;
  switch (runtime.activeView) {
    case 'ventas':
      viewNode = renderPosView({ state, actions, simplifiedSellerMode: runtime.roleMode === 'vendedor' });
      break;
    case 'vendedores':
      viewNode = renderSellersView({ state, actions, runtime });
      break;
    case 'imprimir':
      viewNode = renderPrintView({ state, actions, runtime });
      break;
    case 'locutor':
      viewNode = renderCallerView({ state, actions, runtime });
      break;
    case 'jugador':
      viewNode = renderPlayerView({ state, actions, runtime });
      break;
    case 'tv':
      viewNode = renderTvView({ state, actions, roleMode: runtime.roleMode });
      break;
    case 'config':
      viewNode = renderSettingsView({ state, actions });
      break;
    default:
      viewNode = renderDashboardView({ state, actions });
  }
  main.appendChild(viewNode);
}

function hydrateFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const view = params.get('vista');
  const modo = params.get('modo');

  if (modo === 'admin') {
    runtime.roleMode = 'admin';
  } else if (view === 'jugador') {
    runtime.roleMode = 'jugador';
    runtime.activeView = 'jugador';
  } else if (view === 'vendedor') {
    runtime.roleMode = 'vendedor';
    runtime.activeView = 'ventas';
  } else if (view === 'tv' && params.get('sala')) {
    runtime.roleMode = 'jugador';
    runtime.activeView = 'tv';
  }

  const allowed = getVisibleNavItems(runtime.roleMode);
  if (view && allowed.some((n) => n.id === view)) {
    runtime.activeView = view;
  }

  const bundleParam = params.get('tablas');
  if (bundleParam) {
    const entries = bundleParam.split(',').slice(0, 30);
    let loadedCount = 0;
    for (const raw of entries) {
      const [bCode, bVar, bLibre, bSeed, bType, bMascot] = raw.split('~');
      if (!bCode || !bSeed) continue;
      const reconstructed = reconstructCardFromParams({
        code: bCode,
        variant: bVar || state.config.game.variant,
        freeCenter: bLibre !== '0',
        seed: bSeed,
        cardType: bType === 'b' ? 'bonus' : 'oficial',
        mascotId: bMascot || '',
      });
      if (reconstructed && !state.playerCards.some((c) => c.code === reconstructed.code)) {
        state.playerCards.push(reconstructed);
        loadedCount += 1;
      }
    }
    if (loadedCount > 0) saveState(state);
    if (state.playerCards.length >= 4) runtime.playerCompactMode = true;
    runtime.roleMode = 'jugador';
    runtime.activeView = 'jugador';
  }

  const seed = params.get('sem');
  const code = params.get('codigo');
  if (seed && code) {
    const reconstructed = reconstructCardFromParams({
      code,
      variant: params.get('var') || state.config.game.variant,
      freeCenter: params.get('libre') !== '0',
      seed,
      cardType: params.get('tipo') === 'b' ? 'bonus' : 'oficial',
      mascotId: params.get('masc') || '',
    });
    if (reconstructed && !state.playerCards.some((c) => c.code === reconstructed.code)) {
      state.playerCards.unshift(reconstructed);
      saveState(state);
    }
    runtime.roleMode = 'jugador';
    runtime.activeView = 'jugador';
  }
}

subscribeUpdates((payload) => {
  if (!payload || payload.type !== 'STATE_UPDATED') return;
  const latest = loadState();
  state.config = latest.config;
  state.session = latest.session;
  state.sales = latest.sales;
  state.payments = latest.payments;
  state.notifications = latest.notifications;
  state.sellers = latest.sellers || [];
  state.settlements = latest.settlements || [];
  state.auditLog = latest.auditLog || [];
  render();
});

document.getElementById('app-dialog-close')?.addEventListener('click', () => {
  document.getElementById('app-dialog')?.close();
});

if ('serviceWorker' in navigator && (window.location.protocol === 'https:' || window.location.hostname === 'localhost')) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

ensurePoolInitialized();
hydrateFromUrl();
connectCloudRoom({
  cloudConfig: state.config.cloud,
  onEvent: handleCloudEvent,
  onStatus: (st) => {
    runtime.cloudStatus = st;
  },
});
render();
