/**
 * Helpers DOM seguros (cero innerHTML con datos de usuario — prevención XSS ISO/IEC 27001).
 */
import { getBallLetter75 } from '../config/app.config.js';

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
 */
export function renderCallerBoard(drawnNumbers, lastBall, variant = '75') {
  const drawnSet = new Set(drawnNumbers.map(Number));
  if (String(variant) === '90') {
    const cells = [];
    for (let n = 1; n <= 90; n++) {
      const cls = ['board-cell'];
      if (drawnSet.has(n)) cls.push('is-drawn');
      if (Number(lastBall) === n) cls.push('is-last');
      cells.push(h('div', { className: cls.join(' '), 'aria-label': `Número ${n}${drawnSet.has(n) ? ' cantado' : ''}` }, String(n)));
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
            const cls = ['board-cell'];
            if (drawnSet.has(n)) cls.push('is-drawn');
            if (Number(lastBall) === n) cls.push('is-last');
            return h(
              'div',
              { className: cls.join(' '), 'aria-label': `${row.letter} ${n}${drawnSet.has(n) ? ' cantado' : ''}` },
              String(n)
            );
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
    h('span', { className: 'bingo-card-code' }, card.code)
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
    return h('article', { className: 'bingo-card is-wide', 'aria-label': `Cartón ${card.code}` }, header, h('div', { className: 'bingo-grid-90' }, cells));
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
  return h('article', { className: 'bingo-card', 'aria-label': `Cartón ${card.code}` }, header, h('div', { className: 'bingo-grid-75' }, nodes));
}
