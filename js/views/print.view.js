import { getScheduleStatus } from '../../services/schedule.service.js';
import { formatMoney, h, renderBingoCard, showToast } from '../ui-helpers.js';

function chunkArray(arr, size) {
  const out = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

export function renderPrintView({ state, actions, runtime }) {
  const { config, sales } = state;
  const cfg = runtime.printConfig;
  const schedule = getScheduleStatus(config.game.schedule);
  const existingCards = sales
    .filter((s) => s.status !== 'anulado')
    .flatMap((s) => (s.cards || []).map((c) => ({ ...c, buyerName: s.buyerName, course: s.course || '' })));

  const sourceCards = cfg.source === 'sales' ? existingCards : runtime.printBatch;
  const pages = chunkArray(sourceCards, cfg.perPage);
  const maxTotal = Number(config.game.maxTotalCards) || 0;
  const remainingQuota = maxTotal > 0 ? Math.max(0, maxTotal - existingCards.length) : 700;

  const qtyInput = h('input', {
    id: 'print-qty',
    className: 'input',
    type: 'number',
    min: '1',
    max: String(Math.max(1, maxTotal > 0 ? maxTotal : 1000)),
    value: String(cfg.quantity),
  });
  const perPageSelect = h(
    'select',
    {
      id: 'print-per-page',
      className: 'select',
      onChange: (e) => actions.updatePrintConfig({ perPage: Number(e.target.value) }),
    },
    [
      { v: 1, l: '1 tabla por hoja A4 (extra grande)' },
      { v: 2, l: '2 tablas por hoja A4 (grande)' },
      { v: 4, l: '4 tablas por hoja A4 (2×2 recomendado)' },
      { v: 6, l: '6 tablas por hoja A4 (2×3 económico)' },
      { v: 8, l: '8 tablas por hoja A4 (2×4 compacto)' },
    ].map((opt) => h('option', { value: String(opt.v), selected: cfg.perPage === opt.v }, opt.l))
  );
  const sourceSelect = h(
    'select',
    {
      id: 'print-source',
      className: 'select',
      onChange: (e) => actions.updatePrintConfig({ source: e.target.value }),
    },
    h('option', { value: 'batch', selected: cfg.source === 'batch' }, 'Nuevo lote para imprimir y vender'),
    h('option', { value: 'sales', selected: cfg.source === 'sales' }, `Tablas ya registradas en Ventas (${existingCards.length})`)
  );
  const orientSelect = h(
    'select',
    {
      id: 'print-orient',
      className: 'select',
      onChange: (e) => actions.updatePrintConfig({ orientation: e.target.value }),
    },
    h('option', { value: 'portrait', selected: cfg.orientation === 'portrait' }, 'Vertical (Portrait)'),
    h('option', { value: 'landscape', selected: cfg.orientation === 'landscape' }, 'Horizontal (Landscape)')
  );
  const courseTagInput = h('input', {
    id: 'print-course-tag',
    className: 'input',
    type: 'text',
    value: cfg.courseTag || '',
    placeholder: 'Ej: Lote 5.º EGB A (opcional)',
    onInput: (e) => actions.updatePrintConfig({ courseTag: e.target.value }, false),
  });
  const activeSellers = (state.sellers || []).filter((s) => s.status === 'activo');
  const printSellerSelect = h(
    'select',
    {
      id: 'print-seller',
      className: 'select',
      onChange: (e) => actions.updatePrintConfig({ sellerId: e.target.value }, false),
    },
    h('option', { value: '' }, 'Sin asignar (Comité)'),
    activeSellers.map((s) => h('option', { value: s.id, selected: cfg.sellerId === s.id }, `${s.name} (${s.course || s.role})`))
  );
  const showBuyerLines = h('input', {
    type: 'checkbox',
    checked: Boolean(cfg.showBuyerLines),
    onChange: (e) => actions.updatePrintConfig({ showBuyerLines: e.target.checked }),
  });
  const showCutLines = h('input', {
    type: 'checkbox',
    checked: Boolean(cfg.showCutLines),
    onChange: (e) => actions.updatePrintConfig({ showCutLines: e.target.checked }),
  });
  const showEventFooter = h('input', {
    type: 'checkbox',
    checked: Boolean(cfg.showEventFooter),
    onChange: (e) => actions.updatePrintConfig({ showEventFooter: e.target.checked }),
  });

  const controlsCard = h(
    'section',
    { className: 'card no-print' },
    h(
      'div',
      { className: 'card-header' },
      h('h1', { style: 'font-size:1.35rem;' }, 'Generador de Tablas Imprimibles / PDF (A4)'),
      h(
        'div',
        { style: 'display:flex;gap:0.4rem;flex-wrap:wrap;' },
        h('span', { className: 'badge badge-success' }, 'Cero tablas repetidas'),
        maxTotal > 0 ? h('span', { className: 'badge badge-blue' }, `Disponibles en cupo: ${remainingQuota} / ${maxTotal}`) : null
      )
    ),
    h(
      'p',
      { style: 'color:var(--color-text-muted);font-size:0.92rem;margin-bottom:1rem;' },
      'Cada tabla impresa recibe un código único verificable (sin duplicados en sus casillas). Al pulsar "Imprimir / Guardar como PDF", elige "Guardar como PDF" en la ventana de impresión de tu navegador.'
    ),
    h(
      'div',
      { className: 'form-grid', style: 'margin-bottom:1rem;' },
      h('div', { className: 'field' }, h('label', { for: 'print-source' }, 'Origen de las tablas'), sourceSelect),
      h('div', { className: 'field' }, h('label', { for: 'print-per-page' }, 'Tablas por hoja A4'), perPageSelect),
      h('div', { className: 'field' }, h('label', { for: 'print-orient' }, 'Orientación de página'), orientSelect),
      cfg.source === 'batch'
        ? h('div', { className: 'field' }, h('label', { for: 'print-qty' }, 'Cantidad de tablas a generar'), qtyInput, h('small', {}, 'Ej: 8, 16, 40, 100 o 700.'))
        : null,
      cfg.source === 'batch'
        ? h('div', { className: 'field' }, h('label', { for: 'print-course-tag' }, 'Etiqueta de lote / curso'), courseTagInput)
        : null,
      cfg.source === 'batch'
        ? h('div', { className: 'field' }, h('label', { for: 'print-seller' }, 'Responsable del lote impreso'), printSellerSelect)
        : null
    ),
    h(
      'div',
      { style: 'display:flex;gap:1.25rem;flex-wrap:wrap;margin-bottom:1rem;' },
      h('label', { className: 'checkbox-row' }, showBuyerLines, 'Incluir líneas para anotar comprador/curso'),
      h('label', { className: 'checkbox-row' }, showCutLines, 'Mostrar borde punteado de corte'),
      h('label', { className: 'checkbox-row' }, showEventFooter, 'Mostrar pie con precio y horario de sorteo')
    ),
    h(
      'div',
      { style: 'display:flex;gap:0.6rem;flex-wrap:wrap;' },
      cfg.source === 'batch'
        ? h(
            'button',
            {
              type: 'button',
              className: 'btn btn-blue-2d btn-lg',
              onClick: () => {
                const qty = Math.max(1, Math.min(maxTotal > 0 ? maxTotal : 1000, Math.floor(Number(qtyInput.value) || 8)));
                actions.generatePrintBatch(qty);
              },
            },
            'Generar lote sin repetir'
          )
        : null,
      h(
        'button',
        {
          type: 'button',
          className: 'btn btn-primary btn-lg',
          disabled: sourceCards.length === 0,
          onClick: () => {
            showToast('En el diálogo de impresión selecciona "Guardar como PDF" y escala 100%.', 'info');
            setTimeout(() => window.print(), 180);
          },
        },
        `Imprimir / Guardar PDF (${pages.length} hoja${pages.length === 1 ? '' : 's'})`
      ),
      cfg.source === 'batch' && runtime.printBatch.length > 0
        ? h(
            'button',
            {
              type: 'button',
              className: 'btn btn-success',
              onClick: () => actions.registerPrintBatchAsSales(),
            },
            'Registrar lote en Ventas (para verificar)'
          )
        : null,
      sourceCards.length > 0
        ? h(
            'button',
            {
              type: 'button',
              className: 'btn',
              onClick: () => actions.exportPrintBatchCsv(sourceCards),
            },
            'Exportar códigos (CSV)'
          )
        : null
    ),
    cfg.source === 'batch' && runtime.printBatch.length > 0
      ? h(
          'div',
          { className: 'notice is-warning', style: 'margin-top:0.85rem;font-size:0.86rem;' },
          'Tip importante: si vas a vender estas hojas en papel, pulsa "Registrar lote en Ventas (para verificar)". Así, cuando alguien cante ¡BINGO! con una tabla impresa, podrás digitar su código en el Panel de Locutor y verificarlo al instante.'
        )
      : null
  );

  const dynamicPageStyle = h('style', {}, `@media print { @page { size: A4 ${cfg.orientation}; margin: 6mm; } }`);

  const previewArea =
    sourceCards.length === 0
      ? h(
          'div',
          { className: 'card empty-state no-print' },
          h('h2', {}, cfg.source === 'sales' ? 'Aún no hay tablas registradas en Ventas' : 'Genera tu primer lote imprimible'),
          h('p', {}, 'Elige cuántas tablas deseas por hoja (1, 2, 4, 6 u 8) y pulsa "Generar lote sin repetir".')
        )
      : h(
          'div',
          { className: 'print-pages-wrap' },
          pages.map((sheetCards, sheetIdx) =>
            h(
              'section',
              {
                className: `print-sheet per-page-${cfg.perPage} is-${cfg.orientation} ${cfg.showCutLines ? 'with-cut-lines' : ''}`,
                'aria-label': `Hoja imprimible ${sheetIdx + 1} de ${pages.length}`,
              },
              sheetCards.map((card) =>
                h(
                  'div',
                  { className: 'print-slot' },
                  renderBingoCard({
                    card,
                    brand: config.brand,
                    interactive: false,
                  }),
                  cfg.showBuyerLines
                    ? h(
                        'div',
                        { className: 'print-buyer-lines' },
                        h('span', {}, `Comprador: ${card.buyerName || '___________________'}`),
                        h('span', {}, `Curso: ${card.course || cfg.courseTag || '___________'}`)
                      )
                    : null,
                  cfg.showEventFooter
                    ? h(
                        'div',
                        { className: 'print-card-footer' },
                        `Valor: ${formatMoney(config.game.cardPrice, config.brand.currencySymbol)} • Sorteo: ${schedule.drawLabel}`
                      )
                    : null
                )
              )
            )
          )
        );

  return h('div', { className: 'view-stack' }, dynamicPageStyle, controlsCard, previewArea);
}
