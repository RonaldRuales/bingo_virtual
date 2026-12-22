import { formatBallLabel } from '../../config/app.config.js';
import { getPatternById } from '../../data/patterns.js';
import { evaluateCardPattern } from '../../services/pattern-checker.service.js';
import { h, openAppDialog, renderBingoCard, renderCallerBoard, renderPatternMini, showToast } from '../ui-helpers.js';

export function renderPlayerView({ state, actions, runtime }) {
  const { config, session, playerCards } = state;
  const maxBalls = config.game.variant === '90' ? 90 : 75;
  const activePattern = getPatternById(config.game.activePatternId, config.game.variant, config.game.customPatternMatrix);
  const bonusAllowed = Array.isArray(config.game.bonusAllowedPatterns)
    ? config.game.bonusAllowedPatterns
    : ['quina-linea', 'linea-90'];
  const isBonusAllowedNow = bonusAllowed.includes(activePattern.id);

  // Combinar bolillas oficiales (si vienen de la sala) + bolillas anotadas por el propio jugador (para TikTok/FB Live)
  const localBalls = runtime.playerLocalBalls || [];
  const combinedDrawnSet = new Set([...session.drawnNumbers.map(Number), ...localBalls.map(Number)]);
  const combinedDrawnList = [...combinedDrawnSet];

  const codeLookup = h('input', {
    id: 'player-lookup-code',
    className: 'input',
    type: 'text',
    placeholder: 'Código LST-XXXXXX, celular completo o cédula',
    style: 'max-width:345px;min-width:270px;',
  });

  const handleLoadCode = async (evt) => {
    evt.preventDefault();
    const raw = codeLookup.value.trim();
    if (!raw) return;
    if (/^[A-Za-z]{2,5}-/.test(raw)) {
      actions.loadPlayerCardByCode(raw.toUpperCase());
    } else {
      await actions.recoverPlayerCards(raw);
    }
    codeLookup.value = '';
  };

  // Barra rápida para marcar una bolilla escuchada en el Live en TODAS las tablas a la vez
  const globalBallInput = h('input', {
    id: 'player-global-ball',
    className: 'input',
    type: 'text',
    inputMode: 'numeric',
    placeholder: `Ej: ${config.game.variant === '90' ? '42' : '52'}`,
    style: 'max-width:120px;',
    'aria-label': 'Número cantado en el Live para marcar en todas mis tablas',
  });

  const handleMarkInAll = (evt) => {
    evt.preventDefault();
    const num = Number(globalBallInput.value.replace(/\D/g, ''));
    if (!num || num < 1 || num > maxBalls) {
      showToast(`Escribe un número del 1 al ${maxBalls}.`, 'warning');
      return;
    }
    actions.addPlayerLocalBall(num);
    globalBallInput.value = '';
    globalBallInput.focus();
  };

  // Evaluar TODAS las tablas y ordenar automáticamente las más cercanas a ganar primero
  const evaluated = playerCards.map((card) => {
    const manualMarks = runtime.manualMarksByCard.get(card.code) || new Set();
    const effectiveMarks = runtime.playerAutoMark
      ? new Set([...manualMarks, ...combinedDrawnSet])
      : manualMarks;
    const evalRes = evaluateCardPattern(card, combinedDrawnList, activePattern.id, config.game.customPatternMatrix);
    return { card, effectiveMarks, evalRes };
  });

  const sorted = runtime.playerSortByBest !== false
    ? [...evaluated].sort((a, b) => {
        if (a.evalRes.isWinner !== b.evalRes.isWinner) return a.evalRes.isWinner ? -1 : 1;
        return a.evalRes.missing - b.evalRes.missing;
      })
    : evaluated;

  const winningCount = sorted.filter((x) => x.evalRes.isWinner).length;
  const oneAwayCount = sorted.filter((x) => !x.evalRes.isWinner && x.evalRes.missing === 1).length;
  const bestCard = sorted[0];

  const topCard = h(
    'section',
    { className: 'card' },
    h(
      'div',
      { className: 'card-header' },
      h('h1', { style: 'font-size:1.35rem;' }, `Mis Tablas (${playerCards.length})`),
      h(
        'div',
        { style: 'display:flex;align-items:center;gap:0.6rem;flex-wrap:wrap;' },
        renderPatternMini(activePattern, config.game.customPatternMatrix),
        h('span', { className: 'badge badge-primary' }, activePattern.shortName),
        winningCount > 0 ? h('span', { className: 'badge badge-success' }, `¡${winningCount} BINGO!`) : null,
        oneAwayCount > 0 ? h('span', { className: 'badge badge-warning' }, `${oneAwayCount} a 1 bolilla`) : null
      )
    ),
    h(
      'div',
      { style: 'display:flex;justify-content:space-between;align-items:center;gap:0.75rem;flex-wrap:wrap;margin-bottom:0.85rem;' },
      h(
        'form',
        { onSubmit: handleLoadCode, style: 'display:flex;gap:0.45rem;flex-wrap:wrap;align-items:center;' },
        h('label', { for: 'player-lookup-code', className: 'sr-only' }, 'Recuperar tabla por código exacto, número de celular completo o cédula de 10 dígitos'),
        codeLookup,
        h('button', { type: 'submit', className: 'btn btn-blue-2d btn-sm' }, 'Recuperar tabla'),
        h('button', { type: 'button', className: 'btn btn-sm', onClick: () => actions.addDemoPracticeCard() }, '+ Tabla de práctica')
      ),
      h(
        'div',
        { style: 'display:flex;gap:1rem;flex-wrap:wrap;align-items:center;' },
        h(
          'label',
          { className: 'checkbox-row' },
          h('input', {
            type: 'checkbox',
            checked: Boolean(runtime.playerAutoMark),
            onChange: (e) => actions.setPlayerAutoMark(e.target.checked),
          }),
          'Auto-marcar todas'
        ),
        h(
          'label',
          { className: 'checkbox-row' },
          h('input', {
            type: 'checkbox',
            checked: runtime.playerSortByBest !== false,
            onChange: (e) => actions.setPlayerSortByBest(e.target.checked),
          }),
          'Mejores arriba'
        ),
        h(
          'button',
          {
            type: 'button',
            className: `btn btn-sm ${runtime.playerCompactMode ? 'btn-blue-2d' : ''}`,
            onClick: () => actions.togglePlayerCompactMode(),
          },
          runtime.playerCompactMode ? 'Vista grande' : 'Vista compacta (4–10)'
        ),
        h(
          'button',
          {
            type: 'button',
            className: `btn btn-sm ${runtime.playerShowBoard ? 'btn-primary' : ''}`,
            onClick: () => actions.togglePlayerBoard(),
          },
          runtime.playerShowBoard ? 'Ocultar tablero' : `Ver tablero (1–${maxBalls})`
        ),
        h(
          'button',
          {
            type: 'button',
            className: 'btn btn-sm btn-blue-2d',
            onClick: () => actions.refreshPlayerView(),
          },
          'Actualizar'
        )
      )
    ),
    runtime.playerShowBoard
      ? h(
          'div',
          { style: 'margin-bottom:0.85rem;padding:0.75rem;border:1px solid var(--color-border);border-radius:var(--radius-sm);background:var(--color-surface);' },
          h(
            'div',
            { style: 'display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.5rem;margin-bottom:0.5rem;' },
            h('strong', { style: 'font-size:0.9rem;' }, `Tablero de bolillas (1–${maxBalls}) — ${combinedDrawnList.length} marcada(s)`),
            h('small', { style: 'color:var(--color-text-muted);' }, 'Toca cualquier número para marcarlo o quitarlo en todas tus tablas.')
          ),
          renderCallerBoard(
            combinedDrawnList,
            localBalls.length > 0 ? localBalls[localBalls.length - 1] : session.lastBall,
            config.game.variant,
            (n) => actions.togglePlayerLocalBall(n)
          )
        )
      : null,
    playerCards.length > 0
      ? h(
          'div',
          { style: 'display:flex;gap:0.65rem;flex-wrap:wrap;align-items:center;padding:0.75rem;border:1px solid var(--color-border);border-radius:var(--radius-sm);background:var(--color-surface-alt);' },
          h('strong', { style: 'font-size:0.88rem;' }, 'Marcar bolilla del Live en TODAS tus tablas:'),
          h(
            'form',
            { onSubmit: handleMarkInAll, style: 'display:flex;gap:0.4rem;align-items:center;' },
            globalBallInput,
            h('button', { type: 'submit', className: 'btn btn-primary btn-sm' }, 'Marcar en todas')
          ),
          localBalls.length > 0
            ? h('button', { type: 'button', className: 'btn btn-sm', onClick: () => actions.undoLastPlayerLocalBall() }, 'Deshacer última')
            : null,
          localBalls.length > 0
            ? h('button', { type: 'button', className: 'btn btn-sm', onClick: () => actions.clearPlayerLocalBalls() }, `Limpiar (${localBalls.length})`)
            : null
        )
      : null,
    localBalls.length > 0
      ? h(
          'div',
          { style: 'display:flex;gap:0.35rem;flex-wrap:wrap;align-items:center;margin-top:0.65rem;' },
          h('small', { style: 'font-weight:700;color:var(--color-text-muted);' }, 'Tus bolillas (clic para quitar si te equivocaste):'),
          [...localBalls].reverse().map((n) =>
            h(
              'button',
              {
                type: 'button',
                className: 'badge badge-blue',
                style: 'cursor:pointer;',
                'aria-label': `Quitar bolilla ${formatBallLabel(n, config.game.variant)}`,
                onClick: () => actions.togglePlayerLocalBall(n),
              },
              `${formatBallLabel(n, config.game.variant)} ×`
            )
          )
        )
      : null,
    playerCards.length >= 2 && bestCard
      ? h(
          'div',
          { className: `notice ${bestCard.evalRes.isWinner ? 'is-success' : bestCard.evalRes.missing === 1 ? 'is-warning' : ''}`, style: 'margin-top:0.75rem;font-size:0.9rem;' },
          bestCard.evalRes.isWinner
            ? `¡Tienes BINGO en tu tabla ${bestCard.card.code}! (${bestCard.evalRes.patternName} — ${bestCard.evalRes.detail}).`
            : `Tu mejor tabla ahora es ${bestCard.card.code}: llevas ${bestCard.evalRes.matched}/${bestCard.evalRes.required} (te falta(n) ${bestCard.evalRes.missing}).`
        )
      : null,
    session.lastBall !== null
      ? h(
          'div',
          { className: 'notice', style: 'margin-top:0.65rem;font-size:0.88rem;' },
          `Última bolilla oficial de la sala: ${formatBallLabel(session.lastBall, config.game.variant)} • Total: ${session.drawnNumbers.length}`
        )
      : null
  );

  const gallery =
    playerCards.length === 0
      ? h(
          'div',
          { className: 'card empty-state' },
          h('h2', {}, 'Todavía no tienes tablas cargadas'),
          h('p', {}, 'Abre el enlace único recibido por WhatsApp (puede abrir 1, 4 o 10 tablas juntas), ingresa tu código o genera tablas de práctica.'),
          h('button', { type: 'button', className: 'btn btn-blue-2d', onClick: () => actions.addDemoPracticeCard() }, 'Generar tabla de práctica')
        )
      : h(
          'section',
          { className: `cards-gallery ${runtime.playerCompactMode ? 'is-compact' : ''}`, 'aria-label': 'Tablas activas del jugador' },
          sorted.map(({ card, effectiveMarks, evalRes }) => {
            const blockedBonus = card.cardType === 'bonus' && !isBonusAllowedNow;
            const handleClaim = () => {
              if (blockedBonus) {
                showToast(`La tabla ${card.code} es BONUS (SOLO QUINAS) y no participa en ${activePattern.name}.`, 'warning');
                return;
              }
              if (evalRes.isWinner) {
                actions.claimBingoFromPlayer(card);
                openAppDialog({
                  title: `¡BINGO! — ${card.code}`,
                  bodyNodes: [
                    h('div', { className: 'notice is-success' }, `Tu tabla ${card.code} completó ${evalRes.patternName} (${evalRes.detail}). Envía o dicta tu código ${card.code} al organizador para verificarla en el tablero oficial.`),
                  ],
                });
              } else {
                showToast(`Aún faltan ${evalRes.missing} número(s) para ${evalRes.patternName}.`, 'warning');
              }
            };

            return h(
              'div',
              {
                className: 'card',
                style: `display:flex;flex-direction:column;gap:0.6rem;align-items:center;width:100%;max-width:${runtime.playerCompactMode ? '300px' : '420px'};padding:${runtime.playerCompactMode ? '0.6rem' : '1rem'};${!blockedBonus && evalRes.isWinner ? 'border:2.5px solid #047857;' : !blockedBonus && evalRes.missing === 1 ? 'border:2px solid #d97706;' : ''}`,
              },
              renderBingoCard({
                card,
                brand: config.brand,
                markedSet: effectiveMarks,
                winningCells: !blockedBonus && evalRes.isWinner ? evalRes.winningCells : [],
                interactive: true,
                onToggleCell: (num) => actions.togglePlayerMark(card.code, num),
              }),
              h(
                'div',
                { style: 'display:flex;gap:0.4rem;flex-wrap:wrap;justify-content:center;width:100%;' },
                blockedBonus
                  ? h('span', { className: 'badge badge-warning' }, 'BONUS: Solo Quinas')
                  : evalRes.isWinner
                    ? h('span', { className: 'badge badge-success' }, '¡BINGO!')
                    : evalRes.missing === 1
                      ? h('span', { className: 'badge badge-warning' }, '¡Te falta 1!')
                      : h('span', { className: 'badge badge-neutral' }, `${evalRes.matched}/${evalRes.required}`),
                h('button', { type: 'button', className: 'btn btn-primary btn-sm', disabled: blockedBonus, onClick: handleClaim }, blockedBonus ? 'Solo Quinas' : '¡BINGO!'),
                h('button', { type: 'button', className: 'btn btn-sm', onClick: () => actions.removePlayerCard(card.code) }, 'Quitar')
              )
            );
          })
        );

  return h('div', { className: 'view-stack' }, topCard, gallery);
}
