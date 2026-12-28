import { formatBallLabel, getActiveRound, getWinnerPolicyLabel } from '../../config/app.config.js';
import { getActiveCallPhrase } from '../../data/ecuador-calls.js';
import { getPatternById, getPatternsByVariant } from '../../data/patterns.js';
import {
  buildGroupAnnouncementText,
  buildGroupResultsText,
  buildGroupStartText,
  buildSocialShareData,
  buildWhatsAppResultUrl,
  buildWhatsAppWinnerUrl,
  maskPublicName,
} from '../../services/notification.service.js';
import { computeLiveViability } from '../../services/finance.service.js';
import { evaluateCardPattern, scanCardsStatus } from '../../services/pattern-checker.service.js';
import {
  formatDateTime,
  formatMoney,
  h,
  openAppDialog,
  openShareRoomDialog,
  renderBingoCard,
  renderCallerBoard,
  renderHeroBall,
  renderPatternMini,
  showToast,
} from '../ui-helpers.js';

export function renderCallerView({ state, actions, runtime }) {
  const { config, session, sales, notifications } = state;
  const maxBalls = config.game.variant === '90' ? 90 : 75;
  const patterns = getPatternsByVariant(config.game.variant);
  const activeRound = getActiveRound(config.game);
  const roundIndex = Math.max(0, Math.min((config.game.roundSequence?.length || 1) - 1, Number(config.game.activeRoundIndex) || 0));
  const rounds = config.game.roundSequence || [activeRound];
  const policy = config.game.winnerPolicy || { mode: 'empates', maxWinnersPerRound: 3, splitPrizeOnTie: true };
  const roundWinners = session.winners.filter((w) => Number(w.roundIndex) === roundIndex);
  const activePattern = getPatternById(config.game.activePatternId, config.game.variant, config.game.customPatternMatrix);
  const viability = computeLiveViability(state);
  const bonusAllowed = Array.isArray(config.game.bonusAllowedPatterns)
    ? config.game.bonusAllowedPatterns
    : ['quina-linea', 'linea-90'];
  const scan = scanCardsStatus(sales, session.drawnNumbers, activePattern.id, config.game.customPatternMatrix, bonusAllowed);

  const isRoundLocked = policy.mode === 'unico' && roundWinners.length >= 1;
  const isPuestosFull = policy.mode === 'puestos' && roundWinners.length >= (Number(policy.maxWinnersPerRound) || 3);
  const recentBalls = [...session.drawnNumbers].slice(-8).reverse();
  const activePhrase = session.lastBall !== null && config.game.jocosoEnabled !== false
    ? getActiveCallPhrase(session.lastBall, state.ecuadorCalls)
    : '';

  const headerPanel = h(
    'section',
    { className: 'card' },
    h(
      'div',
      { className: 'caller-top' },
      renderHeroBall(session.lastBall, config.game.variant, false),
      h(
        'div',
        { style: 'display:flex;flex-direction:column;gap:0.85rem;width:100%;' },
        h(
          'div',
          { style: 'display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:0.5rem;' },
          h(
            'div',
            {},
            h('h1', { style: 'font-size:1.35rem;' }, `Panel de Locutor — ${activeRound.label}`),
            h(
              'p',
              { style: 'font-size:0.88rem;color:var(--color-text-muted);' },
              `${getWinnerPolicyLabel(policy)} • Premio: ${activeRound.prizeLabel || 'Por definir'}${Number(activeRound.prizeAmount) > 0 ? ` (${formatMoney(activeRound.prizeAmount, config.brand.currencySymbol)})` : ''}`
            )
          ),
          h(
            'div',
            { style: 'display:flex;gap:0.4rem;flex-wrap:wrap;' },
            h('span', { className: 'badge badge-blue' }, `${session.drawnNumbers.length} / ${maxBalls} cantadas`),
            h('span', { className: `badge ${runtime.autoDrawActive ? 'badge-success' : 'badge-neutral'}` }, runtime.autoDrawActive ? `Auto cada ${config.game.autoDrawIntervalSec}s` : 'Manual')
          )
        ),
        h(
          'div',
          { className: `notice ${viability.status === 'viable' ? 'is-success' : viability.status === 'parcial_reservas' ? 'is-warning' : 'is-danger'}`, style: 'font-size:0.85rem;display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap;' },
          h('span', {}, viability.headline),
          h('button', { type: 'button', className: 'btn btn-sm', onClick: () => actions.navigate('informes') }, viability.status === 'viable' ? 'Emitir informe' : 'Gestionar acumulado')
        ),
        isRoundLocked || isPuestosFull
          ? h(
              'div',
              { className: 'notice is-warning' },
              isRoundLocked
                ? 'Modo ganador único: esta ronda ya tiene ganador registrado. Avanza a la siguiente ronda o cambia la regla en Configuración.'
                : `Se alcanzó el límite de ${policy.maxWinnersPerRound} puesto(s) para esta ronda.`
            )
          : null,
        h(
          'div',
          { className: 'caller-controls' },
          h(
            'button',
            {
              type: 'button',
              className: 'btn btn-primary btn-lg',
              disabled: session.drawnNumbers.length >= maxBalls,
              onClick: () => actions.drawNextBall(),
            },
            session.drawnNumbers.length >= maxBalls ? 'Sorteo completo' : 'Cantar siguiente bolilla'
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'btn btn-blue-2d btn-lg',
              disabled: session.drawnNumbers.length >= maxBalls,
              onClick: () => actions.toggleAutoDraw(),
            },
            runtime.autoDrawActive ? 'Pausar automático' : 'Iniciar automático'
          ),
          roundIndex < rounds.length - 1
            ? h(
                'button',
                {
                  type: 'button',
                  className: 'btn btn-success btn-lg',
                  onClick: () => {
                    openAppDialog({
                      title: 'Pasar a la siguiente ronda',
                      bodyNodes: [
                        h('p', {}, `Se activará: ${rounds[roundIndex + 1].label}. ¿Deseas mantener las bolillas ya cantadas o reiniciar el bolillero para empezar desde cero?`),
                      ],
                      footerButtons: [
                        h('button', { type: 'button', className: 'btn', onClick: () => document.getElementById('app-dialog').close() }, 'Cancelar'),
                        h(
                          'button',
                          {
                            type: 'button',
                            className: 'btn btn-blue-2d',
                            onClick: () => {
                              document.getElementById('app-dialog').close();
                              actions.advanceRound(false);
                            },
                          },
                          'Seguir con bolillas actuales'
                        ),
                        h(
                          'button',
                          {
                            type: 'button',
                            className: 'btn btn-primary',
                            onClick: () => {
                              document.getElementById('app-dialog').close();
                              actions.advanceRound(true);
                            },
                          },
                          'Reiniciar bolillero y avanzar'
                        ),
                      ],
                    });
                  },
                },
                'Siguiente ronda'
              )
            : null,
          h('button', { type: 'button', className: 'btn', onClick: () => actions.navigate('tv') }, 'Abrir pantalla TV'),
          h(
            'button',
            {
              type: 'button',
              className: 'btn btn-success',
              onClick: () =>
                openShareRoomDialog({
                  shareData: buildSocialShareData({ config, session, notificationsConfig: notifications, view: 'jugador' }),
                  roomCode: session.roomCode,
                  brandName: config.brand.name,
                }),
            },
            'Compartir sala / QR'
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'btn',
              onClick: async () => {
                const msg = buildGroupAnnouncementText({ config, session, activeRound, activePattern });
                try {
                  await navigator.clipboard.writeText(msg);
                  showToast('Aviso copiado. Pégalo en tu grupo o canal de WhatsApp.', 'success');
                } catch {
                  window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
                }
              },
            },
            'Copiar aviso grupo WA'
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'btn',
              onClick: () => {
                openAppDialog({
                  title: '¿Reiniciar bolillero de la sala?',
                  bodyNodes: [
                    h('p', {}, 'Se borrarán las bolillas cantadas en esta ronda. Los cartones vendidos, ganadores anteriores y el historial se conservan intactos.'),
                  ],
                  footerButtons: [
                    h('button', { type: 'button', className: 'btn', onClick: () => document.getElementById('app-dialog').close() }, 'Cancelar'),
                    h(
                      'button',
                      {
                        type: 'button',
                        className: 'btn btn-danger',
                        onClick: () => {
                          document.getElementById('app-dialog').close();
                          actions.resetBoard();
                        },
                      },
                      'Confirmar reinicio'
                    ),
                  ],
                });
              },
            },
            'Reiniciar bolillero'
          )
        ),
        activePhrase
          ? h('div', { className: 'notice is-warning', style: 'font-size:1rem;font-weight:800;color:#92400e;' }, `“${activePhrase}”`)
          : null,
        h(
          'div',
          { style: 'display:flex;align-items:center;gap:0.75rem;flex-wrap:wrap;' },
          h('strong', { style: 'font-size:0.86rem;color:var(--color-text-muted);' }, 'Últimas:'),
          h(
            'div',
            { className: 'recent-balls', 'aria-live': 'polite' },
            recentBalls.length === 0
              ? h('span', { style: 'font-size:0.88rem;color:var(--color-text-muted);' }, 'Aún no salen bolillas.')
              : recentBalls.map((n, idx) =>
                  h('span', { className: `ball-chip ${idx === 0 ? 'is-last' : ''}` }, formatBallLabel(n, config.game.variant))
                )
          )
        )
      )
    )
  );

  // Selector de rondas y patrón
  const patternBar = h(
    'section',
    { className: 'card' },
    h(
      'div',
      { className: 'card-header' },
      h('h2', {}, `Rondas y modalidad activa: ${activePattern.name}`),
      h('span', { className: 'badge badge-neutral' }, activePattern.description)
    ),
    h(
      'div',
      { style: 'display:flex;gap:0.45rem;flex-wrap:wrap;margin-bottom:0.85rem;' },
      rounds.map((r, idx) =>
        h(
          'button',
          {
            type: 'button',
            className: `btn btn-sm ${idx === roundIndex ? 'btn-blue-2d' : ''}`,
            onClick: () => actions.selectRound(idx),
          },
          r.label
        )
      )
    ),
    h(
      'div',
      { style: 'display:flex;gap:0.4rem;flex-wrap:wrap;align-items:center;' },
      patterns.map((p) =>
        h(
          'button',
          {
            type: 'button',
            className: `btn btn-sm ${p.id === activePattern.id ? 'btn-primary' : ''}`,
            onClick: () => actions.setActivePattern(p.id),
          },
          p.shortName
        )
      )
    )
  );

  const quickBallInput = h('input', {
    id: 'quick-physical-ball',
    className: 'input',
    type: 'text',
    placeholder: `Ej: ${config.game.variant === '90' ? '42' : '52 o G52'}`,
    style: 'max-width:150px;',
    'aria-label': 'Escribir número de bolilla física',
  });

  const handleQuickBall = (evt) => {
    evt.preventDefault();
    const digits = quickBallInput.value.replace(/\D/g, '');
    const num = Number(digits);
    if (!num || num < 1 || num > maxBalls) {
      showToast(`Ingresa un número válido entre 1 y ${maxBalls}.`, 'warning');
      return;
    }
    actions.toggleManualBall(num, true);
    quickBallInput.value = '';
    quickBallInput.focus();
  };

  const boardPanel = h(
    'section',
    { className: 'card' },
    h(
      'div',
      { className: 'card-header' },
      h(
        'div',
        {},
        h('h2', {}, `Tablero oficial (1–${maxBalls}) — Toca para marcar bolillas físicas`),
        h('small', { style: 'color:var(--color-text-muted);' }, 'Ideal para TikTok Live / Facebook Live con tómbola física: clic en un número lo marca o desmarca al instante y actualiza la Pantalla TV y el radar de ganadores.')
      ),
      h(
        'div',
        { style: 'display:flex;gap:0.75rem;flex-wrap:wrap;align-items:center;' },
        h(
          'form',
          { onSubmit: handleQuickBall, style: 'display:flex;gap:0.35rem;align-items:center;' },
          quickBallInput,
          h('button', { type: 'submit', className: 'btn btn-blue-2d btn-sm' }, 'Marcar')
        ),
        h(
          'button',
          {
            type: 'button',
            className: 'btn btn-sm',
            disabled: session.drawnNumbers.length === 0,
            onClick: () => actions.undoLastBall(),
          },
          'Deshacer última'
        ),
        h(
          'select',
          {
            className: 'select',
            style: 'max-width:140px;min-height:34px;padding:0.2rem 0.45rem;font-size:0.82rem;',
            'aria-label': 'Escoger voz ecuatoriana Luis o Andrea',
            onChange: (e) => {
              const v = e.target.value === 'andrea' ? 'andrea' : 'luis';
              actions.updateConfigPatch({ game: { ecuadorVoiceId: v } });
              showToast(`Voz activa: ${v === 'andrea' ? 'Andrea (es-EC)' : 'Luis (es-EC)'}`, 'success');
            },
          },
          h('option', { value: 'luis', selected: (config.game.ecuadorVoiceId || 'luis') === 'luis' }, 'Voz: Luis (EC)'),
          h('option', { value: 'andrea', selected: config.game.ecuadorVoiceId === 'andrea' }, 'Voz: Andrea (EC)')
        ),
        h(
          'label',
          { className: 'checkbox-row' },
          h('input', {
            type: 'checkbox',
            checked: config.game.voiceEnabled,
            onChange: (e) => actions.updateConfigPatch({ game: { voiceEnabled: e.target.checked } }),
          }),
          'Voz'
        ),
        h(
          'label',
          { className: 'checkbox-row' },
          h('input', {
            type: 'checkbox',
            checked: config.game.soundEffectsEnabled,
            onChange: (e) => actions.updateConfigPatch({ game: { soundEffectsEnabled: e.target.checked } }),
          }),
          'Sonido'
        )
      )
    ),
    renderCallerBoard(session.drawnNumbers, session.lastBall, config.game.variant, (n) => actions.toggleManualBall(n))
  );

  const codeInput = h('input', { id: 'verify-card-code', className: 'input', type: 'text', placeholder: 'Ej: LST-A8K3P2', style: 'max-width:260px;' });
  const verifyResult = h('div', { role: 'status', 'aria-live': 'polite' });

  const handleVerify = (evt) => {
    evt.preventDefault();
    const target = codeInput.value.trim().toUpperCase();
    if (!target) return;
    let foundSale = null;
    let foundCard = null;
    for (const s of sales) {
      const c = (s.cards || []).find((x) => x.code.toUpperCase() === target);
      if (c) {
        foundSale = s;
        foundCard = c;
        break;
      }
    }
    if (!foundCard) {
      verifyResult.textContent = `No se encontró el cartón ${target} en el registro de ventas.`;
      verifyResult.className = 'notice is-danger';
      return;
    }
    const res = evaluateCardPattern(foundCard, session.drawnNumbers, activePattern.id, config.game.customPatternMatrix);
    const bonusAllowed = Array.isArray(config.game.bonusAllowedPatterns)
      ? config.game.bonusAllowedPatterns
      : ['quina-linea', 'cuatro-esquinas', 'cruz', 'linea-90'];
    const blockedByBonus = foundCard.cardType === 'bonus' && !bonusAllowed.includes(activePattern.id);
    verifyResult.className = `notice ${blockedByBonus ? 'is-danger' : res.isWinner ? 'is-success' : 'is-warning'}`;
    verifyResult.textContent = blockedByBonus
      ? `TABLA BONUS — SOLO QUINAS: ${foundCard.code} (${foundSale.buyerName}) NO participa en ${activePattern.name}.`
      : res.isWinner
        ? `¡VERIFICADO! ${foundCard.code} (${foundSale.buyerName}) completó ${res.patternName} — ${res.detail}.`
        : `Cartón ${foundCard.code} (${foundSale.buyerName}): aún no gana (${res.matched}/${res.required}, faltan ${res.missing}).`;

    openAppDialog({
      title: res.isWinner ? `¡BINGO verificado! — ${foundCard.code}` : `Revisión de cartón — ${foundCard.code}`,
      bodyNodes: [
        h('div', { className: `notice ${res.isWinner ? 'is-success' : 'is-warning'}` }, verifyResult.textContent),
        h(
          'div',
          { style: 'display:flex;justify-content:center;' },
          renderBingoCard({
            card: foundCard,
            brand: config.brand,
            markedSet: new Set(session.drawnNumbers.map(Number)),
            winningCells: res.winningCells,
          })
        ),
      ],
      footerButtons: [
        res.isWinner && !blockedByBonus
          ? h(
              'button',
              {
                type: 'button',
                className: 'btn btn-success',
                onClick: () => {
                  actions.registerWinner({
                    buyerName: foundSale.buyerName,
                    buyerPhone: foundSale.buyerPhone,
                    cardCode: foundCard.code,
                    patternName: res.patternName,
                  });
                  document.getElementById('app-dialog').close();
                },
              },
              'Registrar ganador y notificar'
            )
          : null,
        h('button', { type: 'button', className: 'btn', onClick: () => document.getElementById('app-dialog').close() }, 'Cerrar'),
      ].filter(Boolean),
    });
  };

  const radarPanel = h(
    'section',
    { className: 'two-col-layout' },
    h(
      'div',
      { className: 'card' },
      h(
        'div',
        { className: 'card-header' },
        h('h2', {}, 'Radar automático de ganadores'),
        renderPatternMini(activePattern, config.game.customPatternMatrix)
      ),
      scan.winners.length > 0
        ? h(
            'div',
            { style: 'display:flex;flex-direction:column;gap:0.5rem;margin-bottom:0.75rem;' },
            h('span', { className: 'badge badge-success' }, `${scan.winners.length} cartón(es) completaron ${activePattern.shortName}`),
            scan.winners.map((w) =>
              h(
                'div',
                { className: 'notice is-success', style: 'display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap;' },
                h('span', {}, `${w.cardCode} — ${w.buyerName} (${w.detail})`),
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'btn btn-success btn-sm',
                    onClick: () =>
                      actions.registerWinner({
                        buyerName: w.buyerName,
                        buyerPhone: sales.find((s) => s.id === w.saleId)?.buyerPhone || '',
                        cardCode: w.cardCode,
                        patternName: w.patternName,
                      }),
                  },
                  'Declarar ganador'
                )
              )
            )
          )
        : h('p', { style: 'color:var(--color-text-muted);margin-bottom:0.75rem;' }, 'Ningún cartón vendido ha completado el patrón todavía.'),
      scan.nearWinners.length > 0
        ? h(
            'div',
            { style: 'display:flex;flex-direction:column;gap:0.35rem;' },
            h('strong', { style: 'font-size:0.88rem;' }, `¡A 1 bolilla de ganar! (${scan.nearWinners.length})`),
            scan.nearWinners.slice(0, 6).map((n) =>
              h('span', { className: 'badge badge-warning', style: 'align-self:flex-start;' }, `${n.cardCode} — ${n.buyerName}`)
            )
          )
        : null
    ),
    h(
      'div',
      { className: 'card' },
      h('div', { className: 'card-header' }, h('h2', {}, 'Verificador manual y ganadores')),
      h(
        'form',
        { onSubmit: handleVerify, style: 'display:flex;gap:0.5rem;flex-wrap:wrap;margin-bottom:0.75rem;' },
        h('label', { for: 'verify-card-code', className: 'sr-only' }, 'Código del cartón'),
        codeInput,
        h('button', { type: 'submit', className: 'btn btn-blue-2d' }, 'Verificar')
      ),
      verifyResult,
      session.winners.length > 0
        ? h(
            'div',
            { style: 'margin-top:1rem;display:flex;flex-direction:column;gap:0.5rem;' },
            h('h3', {}, `Ganadores registrados (${session.winners.length})`),
            session.winners.map((win) =>
              h(
                'div',
                { style: 'display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap;padding:0.45rem 0;border-bottom:1px solid var(--color-border);' },
                h(
                  'div',
                  { style: 'font-size:0.88rem;' },
                  h('strong', {}, `${win.placeLabel ? `${win.placeLabel} — ` : ''}${win.buyerName} (${win.cardCode})`),
                  h(
                    'div',
                    { style: 'font-size:0.78rem;color:var(--color-text-muted);' },
                    `${win.roundLabel || win.patternName} • Bolilla ${win.winningBallLabel || '—'}${Number(win.prizeShare) > 0 ? ` • Premio: ${formatMoney(win.prizeShare, config.brand.currencySymbol)}` : ''} • ${formatDateTime(win.verifiedAt)}`
                  )
                ),
                h(
                  'div',
                  { style: 'display:flex;gap:0.35rem;flex-wrap:wrap;' },
                  h(
                    'a',
                    {
                      className: 'btn btn-success btn-sm',
                      href: buildWhatsAppWinnerUrl({ winner: win, config, notificationsConfig: notifications, phone: win.buyerPhone || '' }),
                      target: '_blank',
                      rel: 'noopener noreferrer',
                      onClick: () => showToast('Abriendo mensaje de felicitación en WhatsApp.', 'info'),
                    },
                    'Felicitar WA'
                  ),
                  h(
                    'button',
                    { type: 'button', className: 'btn btn-sm', onClick: () => actions.removeWinner(win.id || win.cardCode, win.patternName) },
                    'Quitar'
                  )
                )
              )
            )
          )
        : null
    )
  );

  // --- Panel Mascota de Reintegro (5% rotativo) y Centro de Notificaciones Gratis WhatsApp (LOPDP) ---
  const reintegroMascot = session.reintegroMascot || null;
  const paidSalesList = sales.filter((s) => s.status === 'pagado');
  const reintegroSales = reintegroMascot
    ? paidSalesList.filter((s) => (s.cards || []).some((c) => c.cardType !== 'bonus' && c.mascot?.id === reintegroMascot.id))
    : [];

  const reintegroAndNotifyPanel = h(
    'section',
    { className: 'card' },
    h(
      'div',
      { className: 'card-header' },
      h('h2', {}, 'Mascota de Reintegro (5% exacto) y Avisos Gratis WhatsApp (LOPDP)'),
      h('span', { className: 'badge badge-success' }, '$0/mes • wa.me + Grupo WA')
    ),
    h(
      'div',
      { style: 'display:flex;gap:0.5rem;flex-wrap:wrap;margin-bottom:0.85rem;align-items:center;' },
      h(
        'button',
        { type: 'button', className: 'btn btn-primary', onClick: () => actions.drawReintegroMascot() },
        reintegroMascot ? 'Volver a sortear mascota' : 'Sortear Mascota de Reintegro'
      ),
      h(
        'button',
        {
          type: 'button',
          className: 'btn btn-success',
          onClick: async () => {
            const txt = buildGroupStartText({
              config,
              session,
              activeRound,
              liveUrl: notifications?.whatsapp?.liveStreamUrl || '',
            });
            try {
              await navigator.clipboard.writeText(txt);
              showToast('Aviso de INICIO copiado para tu Grupo o Canal de WhatsApp.', 'success');
            } catch {
              window.open(`https://wa.me/?text=${encodeURIComponent(txt)}`, '_blank', 'noopener,noreferrer');
            }
          },
        },
        'Copiar aviso INICIO (Grupo WA)'
      ),
      h(
        'button',
        {
          type: 'button',
          className: 'btn btn-blue-2d',
          onClick: async () => {
            const txt = buildGroupResultsText({ config, session, mascot: reintegroMascot });
            try {
              await navigator.clipboard.writeText(txt);
              showToast('Resultados (protegidos LOPDP, sin teléfonos) copiados para tu Grupo WA.', 'success');
            } catch {
              window.open(`https://wa.me/?text=${encodeURIComponent(txt)}`, '_blank', 'noopener,noreferrer');
            }
          },
        },
        'Copiar RESULTADOS (Grupo WA • LOPDP)'
      )
    ),
    reintegroMascot
      ? h(
          'div',
          { className: 'notice is-success', style: 'margin-bottom:0.85rem;' },
          `Mascota sorteada: ${reintegroMascot.emoji} ${reintegroMascot.name.toUpperCase()} — ${reintegroSales.length} venta(s) pagada(s) obtienen reintegro (1 tabla BONUS solo quinas para el próximo viernes o $1 crédito en nueva compra; salida de efectivo: $0.00).`
        )
      : h(
          'p',
          { style: 'font-size:0.88rem;color:var(--color-text-muted);margin:0 0 0.85rem;' },
          'Al terminar el sorteo, pulsa “Sortear Mascota de Reintegro” (20 animales en reparto rotativo exacto: imposible que salgan 200 caballos). Luego avisa gratis por WhatsApp a todos los jugadores.'
        ),
    paidSalesList.length > 0
      ? h(
          'div',
          { className: 'table-wrap' },
          h(
            'table',
            { className: 'data-table' },
            h('thead', {}, h('tr', {}, h('th', {}, 'Jugador (LOPDP)'), h('th', {}, 'Tabla(s)'), h('th', {}, 'Estado'), h('th', {}, 'Notificación privada WA'))),
            h(
              'tbody',
              {},
              paidSalesList.slice(0, 40).map((s) => {
                const winObj = session.winners.find((w) => (s.cards || []).some((c) => c.code === w.cardCode));
                const isWinner = Boolean(winObj);
                const hasReintegro = Boolean(reintegroMascot && (s.cards || []).some((c) => c.cardType !== 'bonus' && c.mascot?.id === reintegroMascot.id));
                const prizeText = winObj
                  ? `${winObj.roundLabel || winObj.patternName}${Number(winObj.prizeShare) > 0 ? ` (${formatMoney(winObj.prizeShare, config.brand.currencySymbol)})` : ''}`
                  : '';
                return h(
                  'tr',
                  {},
                  h('td', {}, h('strong', {}, maskPublicName(s.buyerName)), s.course ? h('div', { style: 'font-size:0.75rem;color:var(--color-text-muted);' }, s.course) : null),
                  h('td', {}, h('code', {}, (s.cards || []).map((c) => c.code).slice(0, 2).join(', ') + ((s.cards?.length || 0) > 2 ? '…' : ''))),
                  h('td', {},
                    isWinner
                      ? h('span', { className: 'badge badge-success' }, 'Ganador')
                      : hasReintegro
                        ? h('span', { className: 'badge badge-warning' }, `Reintegro ${reintegroMascot.emoji}`)
                        : h('span', { className: 'badge badge-neutral' }, 'Sin premio')
                  ),
                  h('td', {},
                    h(
                      'a',
                      {
                        className: `btn btn-sm ${isWinner ? 'btn-success' : hasReintegro ? 'btn-blue-2d' : ''}`,
                        href: buildWhatsAppResultUrl({ sale: s, isWinner, prizeText, hasReintegro, mascot: reintegroMascot, config, notificationsConfig: notifications }),
                        target: '_blank',
                        rel: 'noopener noreferrer',
                      },
                      isWinner ? 'Avisar premio WA' : hasReintegro ? 'Avisar reintegro WA' : 'Agradecer WA'
                    )
                  )
                );
              })
            )
          )
        )
      : null
  );

  return h('div', { className: 'view-stack' }, headerPanel, patternBar, boardPanel, radarPanel, reintegroAndNotifyPanel);
}
