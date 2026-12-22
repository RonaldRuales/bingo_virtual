import { getActiveRound, getWinnerPolicyLabel } from '../../config/app.config.js';
import { getPatternById } from '../../data/patterns.js';
import { computeLiveViability } from '../../services/finance.service.js';
import { buildSocialShareData, maskPublicName } from '../../services/notification.service.js';
import { getScheduleStatus } from '../../services/schedule.service.js';
import { formatMoney, h, openShareRoomDialog, renderPatternMini } from '../ui-helpers.js';

export function renderDashboardView({ state, actions }) {
  const { config, session, sales } = state;
  const activeSales = sales.filter((s) => s.status !== 'anulado');
  const paidSales = activeSales.filter((s) => s.status === 'pagado');
  const totalCardsSold = activeSales.reduce((sum, s) => sum + (s.cards?.length || 0), 0);
  const totalRevenue = paidSales.reduce((sum, s) => sum + (Number(s.amount) || 0), 0);
  const maxBalls = config.game.variant === '90' ? 90 : 75;
  const activeRound = getActiveRound(config.game);
  const activePattern = getPatternById(config.game.activePatternId, config.game.variant, config.game.customPatternMatrix);
  const schedule = getScheduleStatus(config.game.schedule);
  const viability = computeLiveViability(state);

  const viabilityBanner = h(
    'section',
    { className: `notice ${viability.status === 'viable' ? 'is-success' : viability.status === 'parcial_reservas' ? 'is-warning' : 'is-danger'}`, 'aria-label': 'Estado financiero para premios y ganancia neta' },
    h('div', { style: 'display:flex;justify-content:space-between;align-items:center;gap:0.75rem;flex-wrap:wrap;' },
      h('div', {},
        h('strong', {}, viability.headline),
        h('div', { style: 'font-size:0.84rem;margin-top:0.15rem;' }, viability.recommendation)
      ),
      h('button', { type: 'button', className: 'btn btn-sm btn-blue-2d', onClick: () => actions.navigate('informes') }, 'Ver Informes / Acumulado')
    )
  );

  const scheduleBanner = h(
    'section',
    { className: `notice ${schedule.isGameTimeWindow ? 'is-success' : schedule.isSalesOpen ? '' : 'is-warning'}`, 'aria-label': 'Horario de ventas y próximo sorteo' },
    h(
      'div',
      { style: 'display:flex;justify-content:space-between;align-items:center;gap:0.75rem;flex-wrap:wrap;' },
      h(
        'div',
        {},
        h('strong', {}, schedule.label),
        h('div', { style: 'font-size:0.84rem;color:var(--color-text-muted);' }, `${schedule.cutoffLabel} • Próximo sorteo: ${schedule.drawLabel}`)
      ),
      h(
        'div',
        { style: 'display:flex;gap:0.45rem;flex-wrap:wrap;align-items:center;' },
        h('span', { className: `badge ${schedule.isSalesOpen ? 'badge-success' : 'badge-warning'}` }, schedule.isSalesOpen ? 'Ventas abiertas' : 'Fuera de horario de venta'),
        h('span', { className: 'badge badge-blue' }, schedule.countdownText)
      )
    )
  );

  const hero = h(
    'section',
    { className: 'hero-banner', 'aria-labelledby': 'hero-heading' },
    h(
      'div',
      { className: 'hero-copy' },
      h(
        'div',
        { className: 'hero-brand-strip' },
        config.brand.logoUrl
          ? h('img', {
              className: 'hero-brand-logo',
              src: config.brand.logoUrl,
              alt: config.brand.logoAlt || config.brand.name,
              width: 72,
              height: 72,
            })
          : null,
        config.brand.organizerLogoUrl
          ? h('img', {
              className: 'hero-brand-logo',
              src: config.brand.organizerLogoUrl,
              alt: config.brand.organizerLogoAlt || config.brand.organizer,
              width: 72,
              height: 72,
            })
          : null,
        h(
          'div',
          { style: 'display:flex;flex-direction:column;gap:0.25rem;' },
          h('span', { className: 'badge badge-blue', style: 'align-self:flex-start' }, `${config.brand.city || 'Ecuador'} • Sala ${session.roomCode}`),
          config.brand.organizer ? h('strong', { style: 'font-size:0.95rem;color:var(--color-primary);' }, config.brand.organizer) : null
        )
      ),
      h('h1', { id: 'hero-heading' }, config.brand.name),
      h('p', { style: 'color: var(--color-text-muted); font-size: 1.03rem;' }, config.brand.tagline),
      h(
        'div',
        { className: 'hero-actions' },
        h('button', { type: 'button', className: 'btn btn-blue-2d btn-lg', onClick: () => actions.navigate('ventas') }, 'Vender cartones'),
        h('button', { type: 'button', className: 'btn btn-primary btn-lg', onClick: () => actions.navigate('locutor') }, 'Abrir panel de locutor'),
        h('button', { type: 'button', className: 'btn btn-lg', onClick: () => actions.navigate('tv') }, 'Pantalla TV en vivo'),
        h(
          'button',
          {
            type: 'button',
            className: 'btn btn-success btn-lg',
            onClick: () =>
              openShareRoomDialog({
                shareData: buildSocialShareData({ config, session, notificationsConfig: state.notifications, view: 'jugador' }),
                roomCode: session.roomCode,
                brandName: config.brand.name,
              }),
          },
          'Compartir sala / QR'
        )
      )
    ),
    h(
      'div',
      { className: 'hero-media' },
      h('img', {
        src: './assets/images/hero-bingo.jpg',
        alt: 'Tómbola moderna con bolillas numeradas rojas, azules y doradas junto a cartones de bingo',
        width: 1200,
        height: 675,
        fetchpriority: 'high',
      })
    )
  );

  const stats = h(
    'section',
    { className: 'stats-grid', 'aria-label': 'Resumen real de la sesión' },
    h(
      'div',
      { className: 'stat-card is-blue' },
      h('span', { className: 'stat-label' }, 'Cartones emitidos'),
      h('span', { className: 'stat-value' }, Number(config.game.maxTotalCards) > 0 ? `${totalCardsSold}/${config.game.maxTotalCards}` : String(totalCardsSold)),
      h('span', { className: 'stat-hint' }, `${activeSales.length} venta(s) registrada(s)${Number(config.game.maxTotalCards) > 0 ? ` • ${Math.max(0, Number(config.game.maxTotalCards) - totalCardsSold)} disp.` : ''}`)
    ),
    h(
      'div',
      { className: 'stat-card is-green' },
      h('span', { className: 'stat-label' }, 'Recaudado confirmado'),
      h('span', { className: 'stat-value' }, formatMoney(totalRevenue, config.brand.currencySymbol)),
      h('span', { className: 'stat-hint' }, `${paidSales.length} pagada(s) • ${activeSales.length - paidSales.length} reservada(s)`)
    ),
    h(
      'div',
      { className: 'stat-card' },
      h('span', { className: 'stat-label' }, 'Bolillas cantadas'),
      h('span', { className: 'stat-value' }, `${session.drawnNumbers.length}/${maxBalls}`),
      h('span', { className: 'stat-hint' }, `${activeRound.label}`)
    ),
    h(
      'div',
      { className: 'stat-card is-gold' },
      h('span', { className: 'stat-label' }, 'Modalidad y regla'),
      h(
        'div',
        { style: 'display:flex;align-items:center;gap:0.75rem;margin-top:0.15rem;' },
        renderPatternMini(activePattern, config.game.customPatternMatrix),
        h('span', { style: 'font-size:1.05rem;font-weight:800;' }, activePattern.shortName)
      ),
      h('span', { className: 'stat-hint' }, getWinnerPolicyLabel(config.game.winnerPolicy))
    )
  );

  const winnersSummary =
    session.winners.length > 0
      ? h(
          'section',
          { className: 'card' },
          h(
            'div',
            { className: 'card-header' },
            h('h2', {}, `Ganadores registrados (${session.winners.length})`),
            h('button', { type: 'button', className: 'btn btn-sm', onClick: () => actions.navigate('locutor') }, 'Gestionar en Locutor')
          ),
          h(
            'div',
            { style: 'display:flex;flex-wrap:wrap;gap:0.5rem;' },
            session.winners.map((w) =>
              h(
                'span',
                { className: 'badge badge-success' },
                `${w.placeLabel ? `${w.placeLabel}: ` : ''}${maskPublicName(w.buyerName)} (${w.cardCode}) — ${w.patternName}`
              )
            )
          )
        )
      : null;

  const showcase = h(
    'section',
    { className: 'showcase-grid', 'aria-label': 'Capacidades principales' },
    h(
      'article',
      { className: 'showcase-card' },
      h('img', {
        src: './assets/images/patrones-bingo.jpg',
        alt: 'Ejemplos visuales de patrones ganadores de bingo: quina horizontal, cuatro esquinas, letra X y tabla completa',
        width: 960,
        height: 540,
        loading: 'lazy',
      }),
      h(
        'div',
        { className: 'showcase-card-body' },
        h('h2', {}, 'Quina, tabla completa, empates y puestos'),
        h(
          'p',
          { style: 'color: var(--color-text-muted);' },
          'Configura ganador único por ronda, empates en la misma bolilla con división de premio o varios puestos (1.º, 2.º, 3.º…) con secuencia de rondas personalizable.'
        ),
        h(
          'div',
          { style: 'margin-top:auto;padding-top:0.5rem;' },
          h('button', { type: 'button', className: 'btn btn-sm', onClick: () => actions.navigate('config') }, 'Configurar reglas y rondas')
        )
      )
    ),
    h(
      'article',
      { className: 'showcase-card' },
      h('img', {
        src: './assets/images/sala-vivo.jpg',
        alt: 'Personas jugando bingo virtual en computadora y teléfono móvil con tablero en vivo',
        width: 960,
        height: 540,
        loading: 'lazy',
      }),
      h(
        'div',
        { className: 'showcase-card-body' },
        h('h2', {}, 'Marca blanca lista para arrendar'),
        h(
          'p',
          { style: 'color: var(--color-text-muted);' },
          'Cambia logos, nombre de la institución, organizador, colores, precios y rondas en segundos. Exporta o importa perfiles JSON para cualquier colegio, club o fundación.'
        ),
        h(
          'div',
          { style: 'margin-top:auto;padding-top:0.5rem;display:flex;gap:0.5rem;flex-wrap:wrap;' },
          h('button', { type: 'button', className: 'btn btn-blue-2d btn-sm', onClick: () => actions.navigate('config') }, 'Cambiar marca / logos'),
          h('button', { type: 'button', className: 'btn btn-sm', onClick: () => actions.navigate('jugador') }, 'Vista de jugador')
        )
      )
    )
  );

  return h('div', { className: 'view-stack' }, hero, viabilityBanner, scheduleBanner, stats, winnersSummary, showcase);
}
