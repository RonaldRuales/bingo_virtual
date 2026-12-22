import { formatBallLabel } from '../config/app.config.js';
import { generateBingoCard, reconstructCardFromParams } from '../services/card-generator.service.js';
import { connectCloudRoom } from '../services/cloud-adapter.service.js';
import { dispatchOperationalNotification } from '../services/notification.service.js';
import { evaluateCardPattern } from '../services/pattern-checker.service.js';
import { generateCode, secureShuffle } from '../services/rng.service.js';
import { appendAudit, loadState, saveState, subscribeUpdates } from '../services/storage.service.js';
import { playBingoFanfare, playDrawSound, speakAnnouncement, speakBall } from '../services/voice.service.js';
import { clearEl, h, showToast } from './ui-helpers.js';
import { renderCallerView } from './views/caller.view.js';
import { renderDashboardView } from './views/dashboard.view.js';
import { renderPlayerView } from './views/player.view.js';
import { renderPosView } from './views/pos.view.js';
import { renderSettingsView } from './views/settings.view.js';
import { renderTvView } from './views/tv.view.js';

const NAV_ITEMS = [
  { id: 'inicio', label: 'Inicio' },
  { id: 'ventas', label: 'Ventas' },
  { id: 'locutor', label: 'Locutor' },
  { id: 'jugador', label: 'Jugador' },
  { id: 'tv', label: 'Pantalla TV' },
  { id: 'config', label: 'Configuración' },
];

const state = loadState();

const runtime = {
  activeView: 'inicio',
  autoDrawActive: false,
  autoDrawTimer: null,
  playerAutoMark: true,
  manualMarksByCard: new Map(),
  cloudStatus: { connected: false, mode: 'local', message: 'Modo local activo' },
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
  document.documentElement.setAttribute('data-theme', state.config.themeId || 'carmesi-institucional');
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

function persistAndRender() {
  saveState(state);
  render();
}

const actions = {
  navigate(viewId) {
    if (!NAV_ITEMS.some((i) => i.id === viewId)) viewId = 'inicio';
    runtime.activeView = viewId;
    if (viewId !== 'locutor' && runtime.autoDrawActive) {
      // Mantener auto-canto solo en locutor/tv
      if (viewId !== 'tv') stopAutoDraw();
    }
    const url = new URL(window.location.href);
    url.searchParams.set('vista', viewId);
    window.history.replaceState({}, '', url.toString());
    render();
    document.getElementById('main-content')?.focus({ preventScroll: true });
  },

  createSale({ buyerName, buyerPhone, quantity, amount, status, paymentMethod }) {
    const existingCodes = new Set();
    const existingSigs = new Set();
    for (const s of state.sales) {
      for (const c of s.cards || []) {
        existingCodes.add(c.code);
        if (c.signature) existingSigs.add(c.signature);
      }
    }
    const cards = [];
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
      cards.push(card);
    }

    const sale = {
      id: generateCode('VTA', 5),
      createdAt: new Date().toISOString(),
      buyerName,
      buyerPhone,
      amount: Number(amount),
      status,
      paymentMethod,
      cards,
    };

    state.sales.unshift(sale);
    appendAudit(state, 'VENTA_CREADA', `${sale.id} (${cards.length} cartón/es, ${status}, ${state.config.brand.currencySymbol}${sale.amount.toFixed(2)})`);
    persistAndRender();
    showToast(`Venta ${sale.id} creada con ${cards.length} cartón(es) único(s).`, 'success');

    if (state.notifications.ntfy?.notifyOnSale) {
      dispatchOperationalNotification({
        eventType: 'sale',
        title: `Nueva venta ${sale.id}`,
        message: `${cards.length} cartón(es) • ${status.toUpperCase()} • ${state.config.brand.currencySymbol}${sale.amount.toFixed(2)}`,
        notificationsConfig: state.notifications,
      }).catch(() => {});
    }
  },

  updateSaleStatus(saleId, newStatus) {
    const sale = state.sales.find((s) => s.id === saleId);
    if (!sale) return;
    sale.status = newStatus;
    appendAudit(state, 'VENTA_ESTADO', `${sale.id} -> ${newStatus}`);
    persistAndRender();
    showToast(`Venta ${sale.id} actualizada a "${newStatus}".`, 'success');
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

  registerWinner({ buyerName, buyerPhone = '', cardCode, patternName }) {
    stopAutoDraw();
    const exists = state.session.winners.some((w) => w.cardCode === cardCode && w.patternName === patternName);
    if (exists) {
      showToast('Este ganador ya estaba registrado en la sesión.', 'warning');
      return;
    }
    const winner = {
      roundIndex: state.config.game.activeRoundIndex,
      patternName,
      cardCode,
      buyerName,
      buyerPhone,
      verifiedAt: new Date().toISOString(),
    };
    state.session.winners.unshift(winner);
    playBingoFanfare();
    if (state.config.game.voiceEnabled) {
      speakAnnouncement(`¡Bingo verificado! Felicitaciones a ${buyerName}, cartón ${cardCode}.`);
    }
    appendAudit(state, 'GANADOR_VERIFICADO', `${cardCode} (${buyerName}) — ${patternName}`);
    persistAndRender();
    showToast(`¡Ganador registrado: ${buyerName} (${cardCode})!`, 'success');

    if (state.notifications.ntfy?.notifyOnClaim) {
      dispatchOperationalNotification({
        eventType: 'claim',
        title: `¡BINGO! ${cardCode}`,
        message: `Ganador verificado en patrón: ${patternName}.`,
        notificationsConfig: state.notifications,
      }).catch(() => {});
    }
  },

  loadPlayerCardByCode(code) {
    const clean = code.toUpperCase();
    for (const s of state.sales) {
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

  claimBingoFromPlayer(card) {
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
  if (brandTitle) brandTitle.textContent = state.config.brand.name;
  if (brandSub) brandSub.textContent = `Sala ${state.session.roomCode} • ${state.config.game.variant} bolas`;

  const nav = document.getElementById('main-nav');
  if (!nav) return;
  clearEl(nav);
  for (const item of NAV_ITEMS) {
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

  let viewNode;
  switch (runtime.activeView) {
    case 'ventas':
      viewNode = renderPosView({ state, actions });
      break;
    case 'locutor':
      viewNode = renderCallerView({ state, actions, runtime });
      break;
    case 'jugador':
      viewNode = renderPlayerView({ state, actions, runtime });
      break;
    case 'tv':
      viewNode = renderTvView({ state, actions });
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
  if (view && NAV_ITEMS.some((n) => n.id === view)) {
    runtime.activeView = view;
  }

  const seed = params.get('sem');
  const code = params.get('codigo');
  if (seed && code) {
    const reconstructed = reconstructCardFromParams({
      code,
      variant: params.get('var') || state.config.game.variant,
      freeCenter: params.get('libre') !== '0',
      seed,
    });
    if (reconstructed && !state.playerCards.some((c) => c.code === reconstructed.code)) {
      state.playerCards.unshift(reconstructed);
      saveState(state);
    }
    runtime.activeView = 'jugador';
  }
}

// Sincronización automática entre pestañas (Locutor <-> TV <-> Jugador)
subscribeUpdates((payload) => {
  if (!payload || payload.type !== 'STATE_UPDATED') return;
  const latest = loadState();
  state.config = latest.config;
  state.session = latest.session;
  state.sales = latest.sales;
  state.payments = latest.payments;
  state.notifications = latest.notifications;
  render();
});

// Cierre accesible del modal con Escape
document.getElementById('app-dialog-close')?.addEventListener('click', () => {
  document.getElementById('app-dialog')?.close();
});

// Registro opcional de Service Worker (PWA)
if ('serviceWorker' in navigator && (window.location.protocol === 'https:' || window.location.hostname === 'localhost')) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

// Inicialización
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
