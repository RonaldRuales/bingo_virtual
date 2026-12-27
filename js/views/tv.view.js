import { getPatternById } from '../../data/patterns.js';
import { getActiveCallPhrase } from '../../data/ecuador-calls.js';
import { formatBallLabel, getActiveRound, getWinnerPolicyLabel } from '../../config/app.config.js';
import { maskPublicName } from '../../services/notification.service.js';
import { buildSocialShareData } from '../../services/notification.service.js';
import { formatMoney, h, openShareRoomDialog, renderCallerBoard, renderHeroBall, renderPatternMini } from '../ui-helpers.js';

export function renderTvView({ state, actions, roleMode = 'admin' }) {
  const { config, session } = state;
  const maxBalls = config.game.variant === '90' ? 90 : 75;
  const activeRound = getActiveRound(config.game);
  const activePattern = getPatternById(config.game.activePatternId, config.game.variant, config.game.customPatternMatrix);
  const recent = [...session.drawnNumbers].slice(-6).reverse();
  const activePhrase = session.lastBall !== null && config.game.jocosoEnabled !== false
    ? getActiveCallPhrase(session.lastBall, state.ecuadorCalls)
    : '';

  const toggleFullscreen = () => {
    const el = document.getElementById('tv-stage-root');
    if (!el) return;
    if (!document.fullscreenElement && el.requestFullscreen) {
      el.requestFullscreen().catch(() => {});
    } else if (document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
  };

  return h(
    'section',
    { id: 'tv-stage-root', className: 'tv-stage', 'aria-label': 'Pantalla de proyección en vivo' },
    h(
      'div',
      { className: 'tv-header' },
      h(
        'div',
        { className: 'tv-brand-wrap' },
        config.brand.logoUrl
          ? h('img', {
              className: 'tv-brand-logo',
              src: config.brand.logoUrl,
              alt: config.brand.logoAlt || config.brand.name,
              width: 76,
              height: 76,
            })
          : null,
        config.brand.organizerLogoUrl
          ? h('img', {
              className: 'tv-brand-logo',
              src: config.brand.organizerLogoUrl,
              alt: config.brand.organizerLogoAlt || config.brand.organizer,
              width: 76,
              height: 76,
            })
          : null,
        h(
          'div',
          {},
          h('h1', { style: 'font-size:clamp(1.5rem,2.6vw,2.3rem);' }, config.brand.name),
          h(
            'p',
            { style: 'color:var(--color-text-muted);font-weight:700;' },
            [config.brand.organizer, config.brand.city, `${activeRound.label} (${session.drawnNumbers.length}/${maxBalls})`].filter(Boolean).join(' • ')
          )
        )
      ),
      h(
        'div',
        { className: 'no-print', style: 'display:flex;gap:0.5rem;flex-wrap:wrap;' },
        h('button', { type: 'button', className: 'btn btn-blue-2d', onClick: toggleFullscreen }, 'Pantalla completa'),
        roleMode === 'admin'
          ? h(
              'button',
              {
                type: 'button',
                className: 'btn btn-success',
                onClick: () =>
                  openShareRoomDialog({
                    shareData: buildSocialShareData({ config, session, notificationsConfig: state.notifications, view: 'jugador' }),
                    roomCode: session.roomCode,
                    brandName: config.brand.name,
                  }),
              },
              'QR / Invitar'
            )
          : null,
        roleMode === 'admin'
          ? h('button', { type: 'button', className: 'btn', onClick: () => actions.drawNextBall(), disabled: session.drawnNumbers.length >= maxBalls }, 'Cantar bolilla')
          : null,
        roleMode === 'admin'
          ? h('button', { type: 'button', className: 'btn', onClick: () => actions.navigate('locutor') }, 'Volver a locutor')
          : h('button', { type: 'button', className: 'btn', onClick: () => actions.navigate('jugador') }, 'Ir a mis cartones')
      )
    ),
    h(
      'div',
      { className: 'tv-hero-grid' },
      renderHeroBall(session.lastBall, config.game.variant, true),
      h(
        'div',
        { style: 'display:flex;flex-direction:column;gap:0.75rem;' },
        h('h2', {}, 'Últimas bolillas cantadas'),
        activePhrase
          ? h('div', { className: 'notice is-warning', style: 'font-size:clamp(1.05rem,1.8vw,1.45rem);font-weight:900;color:#92400e;' }, `“${activePhrase}”`)
          : null,
        h(
          'div',
          { className: 'recent-balls' },
          recent.length === 0
            ? h('span', { style: 'color:var(--color-text-muted);' }, 'Esperando el inicio del sorteo...')
            : recent.map((n, i) =>
                h('span', { className: `ball-chip ${i === 0 ? 'is-last' : ''}`, style: 'width:56px;height:56px;font-size:1.1rem;' }, formatBallLabel(n, config.game.variant))
              )
        ),
        session.winners.length > 0
          ? h(
              'div',
              { className: 'notice is-success', style: 'display:flex;flex-direction:column;gap:0.3rem;' },
              h('strong', {}, `Ganadores oficiales (${session.winners.length}):`),
              h(
                'div',
                { style: 'display:flex;flex-wrap:wrap;gap:0.4rem;' },
                session.winners.map((w) =>
                  h(
                    'span',
                    { className: 'badge badge-success' },
                    `${w.placeLabel ? `${w.placeLabel}: ` : ''}${maskPublicName(w.buyerName)} (${w.cardCode})${Number(w.prizeShare) > 0 ? ` — ${formatMoney(w.prizeShare, config.brand.currencySymbol)}` : ''}`
                  )
                )
              )
            )
          : null
      ),
      h(
        'div',
        { className: 'card', style: 'display:flex;flex-direction:column;align-items:center;gap:0.5rem;min-width:210px;' },
        h('span', { className: 'stat-label' }, 'Patrón en juego'),
        renderPatternMini(activePattern, config.game.customPatternMatrix),
        h('strong', { style: 'font-size:1.05rem;text-align:center;' }, activePattern.name),
        h('span', { className: 'badge badge-blue', style: 'text-align:center;' }, getWinnerPolicyLabel(config.game.winnerPolicy)),
        activeRound.prizeLabel
          ? h('span', { style: 'font-size:0.86rem;font-weight:700;color:var(--color-gold);' }, `Premio: ${activeRound.prizeLabel}${Number(activeRound.prizeAmount) > 0 ? ` (${formatMoney(activeRound.prizeAmount, config.brand.currencySymbol)})` : ''}`)
          : null
      )
    ),
    renderCallerBoard(session.drawnNumbers, session.lastBall, config.game.variant)
  );
}
