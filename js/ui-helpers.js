/**
 * Helpers DOM seguros (cero innerHTML con datos de usuario — prevención XSS ISO/IEC 27001).
 */
import { getBallLetter75 } from '../config/app.config.js';

const URL_ATTRS = new Set(['href', 'src', 'formaction', 'xlink:href']);

function sanitizeUrlValue(raw) {
  const cleaned = String(raw ?? '').replace(/[\u0000-\u001F\u007F\s]+/g, '');
  if (!cleaned) return '';
  const lower = cleaned.toLowerCase();
  if (lower.startsWith('javascript:') || lower.startsWith('vbscript:') || lower.startsWith('data:text/html')) {
    return '#';
  }
  return String(raw);
}

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  if (attrs && typeof attrs === 'object') {
    for (const [key, value] of Object.entries(attrs)) {
      if (value === null || value === undefined || value === false) continue;
      if (key === 'className') {
        el.className = value;
      } else if (key === 'dataset' && typeof value === 'object') {
        for (const [dk, dv] of Object.entries(value)) {
          if (dv !== undefined && dv !== null) el.dataset[dk] = String(dv);
        }
      } else if (key.startsWith('on') && typeof value === 'function') {
        el.addEventListener(key.slice(2).toLowerCase(), value);
      } else if (value === true) {
        el.setAttribute(key, '');
      } else if (URL_ATTRS.has(key.toLowerCase())) {
        el.setAttribute(key, sanitizeUrlValue(value));
      } else {
        el.setAttribute(key, String(value));
      }
    }
  }
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    if (child instanceof Node) {
      el.appendChild(child);
    } else {
      el.appendChild(document.createTextNode(String(child)));
    }
  }
  return el;
}

export function clearEl(el) {
  while (el.firstChild) el.removeChild(el.firstChild);
}

export function formatMoney(amount, symbol = '$') {
  const num = Number(amount) || 0;
  return `${symbol}${num.toFixed(2)}`;
}

export function formatDateTime(isoString) {
  if (!isoString) return '—';
  try {
    return new Intl.DateTimeFormat('es-EC', {
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(new Date(isoString));
  } catch {
    return String(isoString);
  }
}

export function showToast(message, type = 'info') {
  const region = document.getElementById('toast-region');
  if (!region) return;
  while (region.children.length >= 3) {
    region.firstElementChild.remove();
  }
  const toast = h('div', { className: `toast is-${type}`, role: 'status' }, message);
  region.appendChild(toast);
  setTimeout(() => {
    toast.remove();
  }, 4200);
}

export function openAppDialog({ title, bodyNodes = [], footerButtons = [] }) {
  const dialog = document.getElementById('app-dialog');
  const titleEl = document.getElementById('app-dialog-title');
  const bodyEl = document.getElementById('app-dialog-body');
  const footEl = document.getElementById('app-dialog-foot');
  if (!dialog) return;

  titleEl.textContent = title;
  clearEl(bodyEl);
  bodyNodes.forEach((n) => {
    if (n) bodyEl.appendChild(n instanceof Node ? n : document.createTextNode(String(n)));
  });

  clearEl(footEl);
  if (footerButtons.length === 0) {
    footEl.appendChild(
      h('button', { type: 'button', className: 'btn', onClick: () => dialog.close() }, 'Cerrar')
    );
  } else {
    footerButtons.forEach((btn) => footEl.appendChild(btn));
  }

  if (typeof dialog.showModal === 'function') {
    dialog.showModal();
  } else {
    dialog.setAttribute('open', '');
  }
}

/**
 * Abre el modal reutilizable para compartir el enlace de la sala en WhatsApp,
 * Facebook, X, compartir nativo del celular y código QR.
 */
export function openShareRoomDialog({ shareData, roomCode, brandName }) {
  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: brandName, text: shareData.text, url: shareData.url });
        return;
      } catch {
        // Cancelado por el usuario
      }
    }
    try {
      await navigator.clipboard.writeText(shareData.url);
      showToast('Enlace de la sala copiado para compartir.', 'success');
    } catch {
      showToast(shareData.url, 'info');
    }
  };

  openAppDialog({
    title: `Invitar a la sala ${roomCode}`,
    bodyNodes: [
      h('p', { style: 'font-size:0.9rem;color:var(--color-text-muted);' }, 'Comparte este enlace por WhatsApp, grupos de padres, estados, Facebook o código QR para que se conecten desde cualquier celular:'),
      h(
        'div',
        { style: 'display:flex;gap:0.5rem;flex-wrap:wrap;' },
        h('input', { type: 'text', className: 'input', value: shareData.url, readonly: true, 'aria-label': 'Enlace de invitación a la sala', style: 'flex:1;min-width:220px;' }),
        h(
          'button',
          {
            type: 'button',
            className: 'btn btn-blue-2d',
            onClick: async () => {
              try {
                await navigator.clipboard.writeText(shareData.url);
                showToast('Enlace copiado al portapapeles.', 'success');
              } catch {
                showToast('Copia manualmente el enlace del recuadro.', 'warning');
              }
            },
          },
          'Copiar enlace'
        )
      ),
      h(
        'div',
        { style: 'display:flex;gap:0.5rem;flex-wrap:wrap;' },
        h('a', { className: 'btn btn-success btn-sm', href: shareData.whatsappUrl, target: '_blank', rel: 'noopener noreferrer' }, 'WhatsApp'),
        h('a', { className: 'btn btn-blue-2d btn-sm', href: shareData.facebookUrl, target: '_blank', rel: 'noopener noreferrer' }, 'Facebook'),
        h('a', { className: 'btn btn-sm', href: shareData.xUrl, target: '_blank', rel: 'noopener noreferrer' }, 'X / Twitter'),
        h('button', { type: 'button', className: 'btn btn-sm', onClick: handleNativeShare }, 'Más redes / Celular'),
        shareData.groupUrl
          ? h('a', { className: 'btn btn-success btn-sm', href: shareData.groupUrl, target: '_blank', rel: 'noopener noreferrer' }, 'Grupo / Canal WA')
          : null,
        shareData.liveUrl
          ? h('a', { className: 'btn btn-primary btn-sm', href: shareData.liveUrl, target: '_blank', rel: 'noopener noreferrer' }, 'Ver transmisión en vivo')
          : null
      ),
      h(
        'div',
        { style: 'display:flex;flex-direction:column;gap:0.45rem;padding:0.75rem;border:1px solid var(--color-border);border-radius:var(--radius-sm);background:var(--color-surface-alt);' },
        h('strong', { style: 'font-size:0.86rem;' }, 'Enlaces con panel sencillo (sin configuraciones):'),
        h(
          'div',
          { style: 'display:flex;gap:0.4rem;flex-wrap:wrap;' },
          h(
            'button',
            {
              type: 'button',
              className: 'btn btn-sm btn-blue-2d',
              onClick: async () => {
                try {
                  await navigator.clipboard.writeText(shareData.sellerUrl || shareData.url);
                  showToast('Enlace sencillo para Vendedores copiado.', 'success');
                } catch {
                  showToast(shareData.sellerUrl || shareData.url, 'info');
                }
              },
            },
            'Copiar link Vendedores'
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'btn btn-sm',
              onClick: async () => {
                try {
                  await navigator.clipboard.writeText(shareData.tvUrl || shareData.url);
                  showToast('Enlace solo Pantalla TV copiado.', 'success');
                } catch {
                  showToast(shareData.tvUrl || shareData.url, 'info');
                }
              },
            },
            'Copiar link Pantalla TV'
          )
        )
      ),
      h(
        'div',
        { style: 'display:flex;flex-direction:column;align-items:center;gap:0.4rem;padding:0.75rem;border:1px solid var(--color-border);border-radius:var(--radius-md);background:#ffffff;' },
        h('img', {
          src: shareData.qrImageUrl,
          alt: `Código QR para ingresar a la sala ${roomCode}`,
          width: 200,
          height: 200,
          loading: 'lazy',
        }),
        h('small', { style: 'color:#475569;' }, 'Escanea para abrir la sala desde el celular')
      ),
      h('div', { className: 'notice is-warning', style: 'font-size:0.84rem;' }, 'Importante: para que las bolillas del locutor se actualicen solas en todos los celulares por internet, activa el backend gratuito (Cloudflare Workers o Supabase). Mientras tanto, puedes enviar el enlace del cartón por WhatsApp y transmitir el tablero por Zoom, Meet o Facebook Live.'),
    ],
  });
}

export function closeAppDialog() {
  const dialog = document.getElementById('app-dialog');
  if (!dialog) return;
  if (typeof dialog.close === 'function') dialog.close();
  else dialog.removeAttribute('open');
}

export function renderPatternMini(pattern, customMatrix = null) {
  if (!pattern) return h('span');
  if (pattern.preview90) {
    return h(
      'div',
      { className: 'pattern-mini-grid is-90', 'aria-hidden': 'true' },
      pattern.preview90.flat().map((v) => h('span', { className: `pattern-mini-cell ${v ? 'is-on' : ''}` }))
    );
  }
  const mat = pattern.type === 'custom' && customMatrix ? customMatrix : pattern.matrix || pattern.preview;
  return h(
    'div',
    { className: 'pattern-mini-grid', 'aria-hidden': 'true' },
    (mat || []).flat().map((v) => h('span', { className: `pattern-mini-cell ${v ? 'is-on' : ''}` }))
  );
}

/**
 * Renderiza una balota destacada (normal o tamaño TV).
 */
export function renderHeroBall(num, variant = '75', isTv = false) {
  if (num === null || num === undefined) {
    return h(
      'div',
      { className: `ball-hero ${isTv ? 'is-tv' : ''}`, 'aria-label': 'Aún no se ha cantado ninguna bolilla' },
      h('span', { className: 'ball-hero-letter' }, String(variant) === '90' ? 'N.º' : 'BINGO'),
      h('span', { className: 'ball-hero-number' }, '--')
    );
  }
  const letter = String(variant) === '90' ? '' : getBallLetter75(num);
  return h(
    'div',
    {
      className: `ball-hero ${letter ? `col-${letter}` : ''} ${isTv ? 'is-tv' : ''}`,
      'aria-label': letter ? `Última bolilla: ${letter} ${num}` : `Última bolilla: ${num}`,
    },
    h('span', { className: 'ball-hero-letter' }, letter || 'N.º'),
    h('span', { className: 'ball-hero-number' }, String(num))
  );
}

/**
 * Renderiza el tablero completo de control (1–75 o 1–90).
 * Si se pasa `onToggleBall`, cada número es un botón clicable para marcar/desmarcar
 * bolillas físicas durante transmisiones en TikTok Live o Facebook Live.
 */
export function renderCallerBoard(drawnNumbers, lastBall, variant = '75', onToggleBall = null) {
  const drawnSet = new Set(drawnNumbers.map(Number));
  const interactive = typeof onToggleBall === 'function';

  const makeCell = (n, labelText) => {
    const isDrawn = drawnSet.has(n);
    const cls = ['board-cell'];
    if (isDrawn) cls.push('is-drawn');
    if (Number(lastBall) === n) cls.push('is-last');

    if (interactive) {
      return h(
        'button',
        {
          type: 'button',
          className: cls.join(' '),
          style: 'cursor:pointer;font-family:inherit;',
          'aria-pressed': isDrawn ? 'true' : 'false',
          'aria-label': `${labelText}${isDrawn ? ' cantada (clic para desmarcar)' : ' (clic para marcar)'}`,
          onClick: () => onToggleBall(n),
        },
        String(n)
      );
    }
    return h('div', { className: cls.join(' '), 'aria-label': `${labelText}${isDrawn ? ' cantada' : ''}` }, String(n));
  };

  if (String(variant) === '90') {
    const cells = [];
    for (let n = 1; n <= 90; n++) {
      cells.push(makeCell(n, `Número ${n}`));
    }
    return h('div', { className: 'caller-board-90' }, cells);
  }

  const rows = [
    { letter: 'B', min: 1, max: 15 },
    { letter: 'I', min: 16, max: 30 },
    { letter: 'N', min: 31, max: 45 },
    { letter: 'G', min: 46, max: 60 },
    { letter: 'O', min: 61, max: 75 },
  ];
  return h(
    'div',
    { className: 'caller-board-wrap' },
    h(
      'div',
      { className: 'caller-board-75' },
      rows.map((row) =>
        h(
          'div',
          { className: 'board-row-75' },
          h('div', { className: `board-letter-badge col-${row.letter}` }, row.letter),
          Array.from({ length: row.max - row.min + 1 }, (_, i) => {
            const n = row.min + i;
            return makeCell(n, `${row.letter} ${n}`);
          })
        )
      )
    )
  );
}

/**
 * Renderiza un cartón de bingo (75 o 90 bolas) interactivo o de solo lectura.
 */
export function renderBingoCard({
  card,
  brandName = 'Bingo Virtual Pro',
  brand = null,
  markedSet = new Set(),
  winningCells = [],
  interactive = false,
  onToggleCell = null,
}) {
  const winSet = new Set(winningCells);
  const is90 = String(card.variant) === '90';
  const displayName = brand?.name || brandName;
  const showLogo = brand?.showLogoOnCards !== false && Boolean(brand?.logoUrl);
  const showOrg = brand?.showOrganizerOnCards !== false && Boolean(brand?.organizer);
  const isBonus = card.cardType === 'bonus';
  const mascotFooter = !isBonus && card.mascot
    ? h('div', { style: 'margin-top:0.45rem;padding-top:0.35rem;border-top:1px dashed var(--color-border);font-size:0.74rem;font-weight:700;color:var(--color-text-muted);text-align:center;' }, `Reintegro: ${card.mascot.emoji} ${card.mascot.name}`)
    : isBonus
      ? h('div', { style: 'margin-top:0.45rem;padding:0.25rem 0.45rem;border-radius:4px;background:#FEF3C7;color:#92400E;font-size:0.7rem;font-weight:800;text-align:center;border:1px solid #F59E0B;' }, 'TABLA BONUS — SOLO QUINAS (NO PARTICIPA POR PREMIO MAYOR)')
      : null;

  const header = h(
    'div',
    { className: 'bingo-card-head' },
    h(
      'div',
      { className: 'bingo-card-brand' },
      showLogo
        ? h('img', {
            className: 'bingo-card-logo',
            src: brand.logoUrl,
            alt: brand.logoAlt || displayName,
            width: 30,
            height: 30,
          })
        : null,
      h(
        'div',
        {},
        h('span', { style: 'display:block;line-height:1.15;' }, displayName),
        showOrg ? h('span', { className: 'bingo-card-org' }, brand.organizer) : null
      )
    ),
    h('span', { className: `bingo-card-code${isBonus ? ' badge-warning' : ''}` }, isBonus ? `BONUS ${card.code}` : card.code)
  );

  if (is90) {
    const cells = [];
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 9; c++) {
        const val = card.grid[r][c];
        if (val === null) {
          cells.push(h('div', { className: 'bingo-cell is-empty', 'aria-hidden': 'true' }));
        } else {
          const marked = markedSet.has(Number(val));
          const winning = winSet.has(`${r}-${c}`);
          const cls = ['bingo-cell'];
          if (marked) cls.push('is-marked');
          if (winning) cls.push('is-winning');
          cells.push(
            h(
              'button',
              {
                type: 'button',
                className: cls.join(' '),
                disabled: !interactive,
                'aria-pressed': marked ? 'true' : 'false',
                'aria-label': `Número ${val}${marked ? ', marcado' : ''}`,
                onClick: interactive && onToggleCell ? () => onToggleCell(Number(val)) : null,
              },
              String(val)
            )
          );
        }
      }
    }
    return h('article', { className: 'bingo-card is-wide', style: isBonus ? 'border:2px solid #F59E0B;background:#FFFBEB;' : null, 'aria-label': `Cartón ${card.code}` }, header, h('div', { className: 'bingo-grid-90' }, cells), mascotFooter);
  }

  const letters = ['B', 'I', 'N', 'G', 'O'];
  const nodes = letters.map((l) => h('div', { className: 'bingo-col-header' }, l));
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      const val = card.grid[r][c];
      const isFree = val === 'LIBRE';
      const marked = isFree || markedSet.has(Number(val));
      const winning = winSet.has(`${r}-${c}`);
      const cls = ['bingo-cell'];
      if (isFree) cls.push('is-free');
      if (marked && !isFree) cls.push('is-marked');
      if (winning) cls.push('is-winning');
      nodes.push(
        h(
          'button',
          {
            type: 'button',
            className: cls.join(' '),
            disabled: isFree || !interactive,
            'aria-pressed': marked ? 'true' : 'false',
            'aria-label': isFree ? 'Casilla libre' : `${letters[c]} ${val}${marked ? ', marcado' : ''}`,
            onClick: !isFree && interactive && onToggleCell ? () => onToggleCell(Number(val)) : null,
          },
          isFree ? 'LIBRE' : String(val)
        )
      );
    }
  }
  return h('article', { className: 'bingo-card', style: isBonus ? 'border:2px solid #F59E0B;background:#FFFBEB;' : null, 'aria-label': `Cartón ${card.code}` }, header, h('div', { className: 'bingo-grid-75' }, nodes), mascotFooter);
}
