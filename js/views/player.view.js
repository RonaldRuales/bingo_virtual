import { formatBallLabel } from '../../config/app.config.js';
import { getPatternById } from '../../data/patterns.js';
import { evaluateCardPattern } from '../../services/pattern-checker.service.js';
import { h, openAppDialog, renderBingoCard, renderPatternMini, showToast } from '../ui-helpers.js';

export function renderPlayerView({ state, actions, runtime }) {
  const { config, session, playerCards } = state;
  const activePattern = getPatternById(config.game.activePatternId, config.game.variant, config.game.customPatternMatrix);
  const drawnSet = new Set(session.drawnNumbers.map(Number));

  const codeLookup = h('input', {
    id: 'player-lookup-code',
    className: 'input',
    type: 'text',
    placeholder: 'Código de tu cartón (ej: BNG-XXXXXX)',
    style: 'max-width:290px;',
  });

  const handleLoadCode = (evt) => {
    evt.preventDefault();
    const code = codeLookup.value.trim().toUpperCase();
    if (!code) return;
    actions.loadPlayerCardByCode(code);
    codeLookup.value = '';
  };

  const topCard = h(
    'section',
    { className: 'card' },
    h(
      'div',
      { className: 'card-header' },
      h('h1', { style: 'font-size:1.35rem;' }, 'Vista del Jugador — Mis Cartones'),
      h(
        'div',
        { style: 'display:flex;align-items:center;gap:0.6rem;' },
        renderPatternMini(activePattern, config.game.customPatternMatrix),
        h('span', { className: 'badge badge-primary' }, activePattern.shortName)
      )
    ),
    h(
      'div',
      { style: 'display:flex;justify-content:space-between;align-items:center;gap:1rem;flex-wrap:wrap;' },
      h(
        'form',
        { onSubmit: handleLoadCode, style: 'display:flex;gap:0.5rem;flex-wrap:wrap;align-items:center;' },
        h('label', { for: 'player-lookup-code', className: 'sr-only' }, 'Buscar cartón por código'),
        codeLookup,
        h('button', { type: 'submit', className: 'btn btn-blue-2d' }, 'Cargar mi cartón'),
        h('button', { type: 'button', className: 'btn', onClick: () => actions.addDemoPracticeCard() }, 'Cartón de práctica')
      ),
      h(
        'label',
        { className: 'checkbox-row' },
        h('input', {
          type: 'checkbox',
          checked: Boolean(runtime.playerAutoMark),
          onChange: (e) => actions.setPlayerAutoMark(e.target.checked),
        }),
        'Auto-marcar bolillas cantadas'
      )
    ),
    session.lastBall !== null
      ? h(
          'div',
          { className: 'notice', style: 'margin-top:0.85rem;' },
          `Última bolilla cantada: ${formatBallLabel(session.lastBall, config.game.variant)} • Total cantadas: ${session.drawnNumbers.length}`
        )
      : h(
          'p',
          { style: 'margin-top:0.75rem;color:var(--color-text-muted);font-size:0.9rem;' },
          'El sorteo aún no comienza. Toca las casillas para marcarlas manualmente o activa el auto-marcado.'
        )
  );

  const gallery =
    playerCards.length === 0
      ? h(
          'div',
          { className: 'card empty-state' },
          h('h2', {}, 'Todavía no tienes cartones cargados'),
          h('p', {}, 'Abre el enlace único recibido por WhatsApp, ingresa tu código de cartón o genera un cartón de práctica para probar la interfaz.'),
          h('button', { type: 'button', className: 'btn btn-blue-2d', onClick: () => actions.addDemoPracticeCard() }, 'Generar cartón de práctica')
        )
      : h(
          'section',
          { className: 'cards-gallery', 'aria-label': 'Cartones activos del jugador' },
          playerCards.map((card) => {
            const manualMarks = runtime.manualMarksByCard.get(card.code) || new Set();
            const effectiveMarks = runtime.playerAutoMark
              ? new Set([...manualMarks, ...drawnSet])
              : manualMarks;
            const officialEval = evaluateCardPattern(card, session.drawnNumbers, activePattern.id, config.game.customPatternMatrix);

            const handleClaim = () => {
              if (officialEval.isWinner) {
                actions.claimBingoFromPlayer(card);
                openAppDialog({
                  title: '¡BINGO verificado!',
                  bodyNodes: [
                    h('div', { className: 'notice is-success' }, `Tu cartón ${card.code} completó oficialmente ${officialEval.patternName} (${officialEval.detail}).`),
                  ],
                });
              } else {
                showToast(`Aún faltan ${officialEval.missing} número(s) oficialmente cantados para ${officialEval.patternName}.`, 'warning');
              }
            };

            return h(
              'div',
              { className: 'card', style: 'display:flex;flex-direction:column;gap:0.75rem;align-items:center;width:100%;max-width:420px;' },
              renderBingoCard({
                card,
                brandName: config.brand.name,
                markedSet: effectiveMarks,
                winningCells: officialEval.isWinner ? officialEval.winningCells : [],
                interactive: true,
                onToggleCell: (num) => actions.togglePlayerMark(card.code, num),
              }),
              h(
                'div',
                { style: 'display:flex;gap:0.5rem;flex-wrap:wrap;justify-content:center;width:100%;' },
                officialEval.missing === 1
                  ? h('span', { className: 'badge badge-warning' }, '¡Te falta 1 bolilla!')
                  : h('span', { className: `badge ${officialEval.isWinner ? 'badge-success' : 'badge-neutral'}` }, officialEval.isWinner ? '¡Patrón completo!' : `Progreso oficial: ${officialEval.matched}/${officialEval.required}`),
                h('button', { type: 'button', className: 'btn btn-primary btn-sm', onClick: handleClaim }, '¡BINGO!'),
                h('button', { type: 'button', className: 'btn btn-sm', onClick: () => actions.removePlayerCard(card.code) }, 'Quitar')
              )
            );
          })
        );

  return h('div', { className: 'view-stack' }, topCard, gallery);
}
