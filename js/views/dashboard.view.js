import { getPatternById } from '../../data/patterns.js';
import { formatMoney, h, renderPatternMini } from '../ui-helpers.js';

export function renderDashboardView({ state, actions }) {
  const { config, session, sales } = state;
  const activeSales = sales.filter((s) => s.status !== 'anulado');
  const paidSales = activeSales.filter((s) => s.status === 'pagado');
  const totalCardsSold = activeSales.reduce((sum, s) => sum + (s.cards?.length || 0), 0);
  const totalRevenue = paidSales.reduce((sum, s) => sum + (Number(s.amount) || 0), 0);
  const maxBalls = config.game.variant === '90' ? 90 : 75;
  const activePattern = getPatternById(config.game.activePatternId, config.game.variant, config.game.customPatternMatrix);

  const hero = h(
    'section',
    { className: 'hero-banner', 'aria-labelledby': 'hero-heading' },
    h(
      'div',
      { className: 'hero-copy' },
      h('span', { className: 'badge badge-blue', style: 'align-self:flex-start' }, `Bingo ${config.game.variant} bolas • Sala ${session.roomCode}`),
      h('h1', { id: 'hero-heading' }, config.brand.name),
      h(
        'p',
        { style: 'color: var(--color-text-muted); font-size: 1.03rem;' },
        config.brand.tagline
      ),
      h(
        'div',
        { className: 'hero-actions' },
        h(
          'button',
          { type: 'button', className: 'btn btn-blue-2d btn-lg', onClick: () => actions.navigate('ventas') },
          'Vender cartones'
        ),
        h(
          'button',
          { type: 'button', className: 'btn btn-primary btn-lg', onClick: () => actions.navigate('locutor') },
          'Abrir panel de locutor'
        ),
        h(
          'button',
          { type: 'button', className: 'btn btn-lg', onClick: () => actions.navigate('tv') },
          'Pantalla TV en vivo'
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
      h('span', { className: 'stat-value' }, String(totalCardsSold)),
      h('span', { className: 'stat-hint' }, `${activeSales.length} venta(s) registrada(s)`)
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
      h('span', { className: 'stat-hint' }, session.lastBall !== null ? `Última: ${session.lastBall}` : 'Sin iniciar sorteo')
    ),
    h(
      'div',
      { className: 'stat-card is-gold' },
      h('span', { className: 'stat-label' }, 'Modalidad activa'),
      h('div', { style: 'display:flex;align-items:center;gap:0.75rem;margin-top:0.15rem;' },
        renderPatternMini(activePattern, config.game.customPatternMatrix),
        h('span', { style: 'font-size:1.1rem;font-weight:800;' }, activePattern.shortName)
      ),
      h('span', { className: 'stat-hint' }, activePattern.category)
    )
  );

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
        h('h2', {}, 'Quina, tabla completa y +14 figuras'),
        h(
          'p',
          { style: 'color: var(--color-text-muted);' },
          'Cambia la regla en segundos: línea horizontal, vertical, diagonal, 4 esquinas, cruz, marco, letras T/L/H, tabla completa o diseña tu propia matriz 5×5.'
        ),
        h(
          'div',
          { style: 'margin-top:auto;padding-top:0.5rem;' },
          h('button', { type: 'button', className: 'btn btn-sm', onClick: () => actions.navigate('config') }, 'Configurar modalidades')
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
        h('h2', {}, 'Venta fácil y notificaciones gratis'),
        h(
          'p',
          { style: 'color: var(--color-text-muted);' },
          'Emite cartones únicos verificables, compártelos con enlace directo por WhatsApp, imprime en A4 y envía alertas instantáneas con ntfy.sh, Web Push o Telegram.'
        ),
        h(
          'div',
          { style: 'margin-top:auto;padding-top:0.5rem;display:flex;gap:0.5rem;flex-wrap:wrap;' },
          h('button', { type: 'button', className: 'btn btn-blue-2d btn-sm', onClick: () => actions.navigate('ventas') }, 'Ir a ventas'),
          h('button', { type: 'button', className: 'btn btn-sm', onClick: () => actions.navigate('jugador') }, 'Vista de jugador')
        )
      )
    )
  );

  const cloudNotice = h(
    'section',
    { className: 'card' },
    h(
      'div',
      { className: 'card-header' },
      h('h2', {}, 'Arquitectura lista para la nube (\$0/mes Free Tier)'),
      h('span', { className: 'badge badge-success' }, config.cloud.mode === 'local' ? 'Modo local activo' : `Modo: ${config.cloud.mode}`)
    ),
    h(
      'p',
      { style: 'color: var(--color-text-muted); margin-bottom: 0.75rem;' },
      'Frontend PWA sin compilación (Cloudflare Pages / GitHub Pages) + backend autoritativo opcional en Cloudflare Workers con Durable Objects y D1 (100.000 req/día gratis sin pausas) o Supabase Postgres + Realtime.'
    ),
    h(
      'div',
      { style: 'display:flex;gap:0.5rem;flex-wrap:wrap;' },
      h('span', { className: 'badge badge-neutral' }, 'RNG criptográfico CSPRNG'),
      h('span', { className: 'badge badge-neutral' }, 'Voz en español'),
      h('span', { className: 'badge badge-neutral' }, 'Pagos Ecuador: PayPhone y Nuvei'),
      h('span', { className: 'badge badge-neutral' }, 'WhatsApp + ntfy.sh + Telegram')
    )
  );

  return h('div', { className: 'view-stack' }, hero, stats, showcase, cloudNotice);
}
