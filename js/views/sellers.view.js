import { formatDateTime, formatMoney, h, showToast } from '../ui-helpers.js';

function maskPhone(phone) {
  const d = String(phone || '').replace(/\D/g, '');
  if (d.length <= 4) return d || '—';
  return `${'*'.repeat(Math.max(0, d.length - 4))}${d.slice(-4)}`;
}

export function computeSellerSummary(seller, sales, settlements) {
  const sellerSales = sales.filter((s) => s.sellerId === seller.id);
  const activeSales = sellerSales.filter((s) => s.status !== 'anulado');
  const paidSales = sellerSales.filter((s) => s.status === 'pagado');
  const reservedSales = sellerSales.filter((s) => s.status === 'reservado');
  const cancelledSales = sellerSales.filter((s) => s.status === 'anulado');

  const assignedQty = activeSales.reduce((a, s) => a + (s.cards?.length || 0), 0);
  const paidCards = paidSales.reduce((a, s) => a + (s.cards?.length || 0), 0);
  const reservedCards = reservedSales.reduce((a, s) => a + (s.cards?.length || 0), 0);
  const cancelledCards = cancelledSales.reduce((a, s) => a + (s.cards?.length || 0), 0);

  const expectedAmount = paidSales.reduce((a, s) => a + (Number(s.amount) || 0), 0);
  const deliveredAmount = settlements
    .filter((t) => t.sellerId === seller.id)
    .reduce((a, t) => a + (Number(t.amount) || 0), 0);
  const balance = Number((expectedAmount - deliveredAmount).toFixed(2));

  return {
    assignedQty,
    paidCards,
    reservedCards,
    cancelledCards,
    expectedAmount: Number(expectedAmount.toFixed(2)),
    deliveredAmount: Number(deliveredAmount.toFixed(2)),
    balance,
  };
}

export function renderSellersView({ state, actions, runtime }) {
  const { config, sales, sellers = [], settlements = [], auditLog = [] } = state;
  const symbol = config.brand.currencySymbol || '$';

  // --- Totales generales de caja y control ---
  const totalPaidExpected = sales
    .filter((s) => s.status === 'pagado')
    .reduce((a, s) => a + (Number(s.amount) || 0), 0);
  const totalDelivered = settlements.reduce((a, t) => a + (Number(t.amount) || 0), 0);
  const totalPendingCash = Number((totalPaidExpected - totalDelivered).toFixed(2));
  const totalCancelled = sales.filter((s) => s.status === 'anulado').length;
  const unassignedPaid = sales.filter((s) => s.status === 'pagado' && !s.sellerId).length;

  const stats = h(
    'section',
    { className: 'stats-grid', 'aria-label': 'Resumen de control interno y caja' },
    h(
      'div',
      { className: 'stat-card is-blue' },
      h('span', { className: 'stat-label' }, 'Vendedores registrados'),
      h('span', { className: 'stat-value' }, String(sellers.length)),
      h('span', { className: 'stat-hint' }, `${sellers.filter((s) => s.status === 'activo').length} activo(s)`)
    ),
    h(
      'div',
      { className: 'stat-card is-green' },
      h('span', { className: 'stat-label' }, 'Entregado a Tesorería'),
      h('span', { className: 'stat-value' }, formatMoney(totalDelivered, symbol)),
      h('span', { className: 'stat-hint' }, `${settlements.length} entrega(s) con respaldo`)
    ),
    h(
      'div',
      { className: `stat-card ${totalPendingCash > 0 ? 'is-gold' : 'is-green'}` },
      h('span', { className: 'stat-label' }, 'Por rendir (pagadas)'),
      h('span', { className: 'stat-value' }, formatMoney(totalPendingCash, symbol)),
      h('span', { className: 'stat-hint' }, `Esperado total: ${formatMoney(totalPaidExpected, symbol)}`)
    ),
    h(
      'div',
      { className: 'stat-card' },
      h('span', { className: 'stat-label' }, 'Alertas de control'),
      h('span', { className: 'stat-value' }, String(totalCancelled + unassignedPaid)),
      h('span', { className: 'stat-hint' }, `${totalCancelled} anulada(s) • ${unassignedPaid} sin vendedor`)
    )
  );

  // --- Formulario de alta de vendedor / responsable ---
  const sName = h('input', { id: 'sel-name', className: 'input', required: true, placeholder: 'Nombre y apellido del responsable' });
  const sRole = h(
    'select',
    { id: 'sel-role', className: 'select' },
    h('option', { value: 'Delegado de curso' }, 'Delegado de curso'),
    h('option', { value: 'Comité de Padres' }, 'Comité de Padres'),
    h('option', { value: 'Vendedor físico' }, 'Vendedor físico (papel)'),
    h('option', { value: 'Vendedor virtual' }, 'Vendedor virtual (WhatsApp/redes)'),
    h('option', { value: 'Tesorería / Admin' }, 'Tesorería / Administrador')
  );
  const sChannel = h(
    'select',
    { id: 'sel-channel', className: 'select' },
    h('option', { value: 'ambos' }, 'Físico y virtual'),
    h('option', { value: 'fisico' }, 'Solo físico (papel)'),
    h('option', { value: 'virtual' }, 'Solo virtual (digital)')
  );
  const sCourse = h('input', { id: 'sel-course', className: 'input', placeholder: 'Ej: 5.º EGB A' });
  const sPhone = h('input', { id: 'sel-phone', className: 'input', type: 'tel', placeholder: 'Ej: 0991234567' });
  const sQuota = h('input', { id: 'sel-quota', className: 'input', type: 'number', min: '0', max: '1000', value: '30' });

  const registerSellerCard = h(
    'section',
    { className: 'card' },
    h(
      'div',
      { className: 'card-header' },
      h('h1', { style: 'font-size:1.35rem;' }, 'Registro de Vendedores y Control Anti-Fraude'),
      h('span', { className: 'badge badge-blue' }, 'LOPDP • Teléfonos enmascarados')
    ),
    h(
      'form',
      {
        onSubmit: (evt) => {
          evt.preventDefault();
          if (!sName.value.trim()) {
            showToast('Ingrese el nombre del responsable.', 'warning');
            return;
          }
          actions.createSeller({
            name: sName.value.trim(),
            role: sRole.value,
            channel: sChannel.value,
            course: sCourse.value.trim(),
            phone: sPhone.value.trim(),
            quota: Math.max(0, Math.floor(Number(sQuota.value) || 0)),
          });
          sName.value = '';
          sCourse.value = '';
          sPhone.value = '';
        },
        style: 'display:flex;flex-direction:column;gap:1rem;',
      },
      h(
        'div',
        { className: 'form-grid' },
        h('div', { className: 'field' }, h('label', { for: 'sel-name' }, 'Nombre completo *'), sName),
        h('div', { className: 'field' }, h('label', { for: 'sel-role' }, 'Rol'), sRole),
        h('div', { className: 'field' }, h('label', { for: 'sel-channel' }, 'Canal autorizado'), sChannel),
        h('div', { className: 'field' }, h('label', { for: 'sel-course' }, 'Curso / Área'), sCourse),
        h('div', { className: 'field' }, h('label', { for: 'sel-phone' }, 'Teléfono / WhatsApp'), sPhone, h('small', {}, 'Se almacena para contacto interno y se muestra enmascarado.')),
        h('div', { className: 'field' }, h('label', { for: 'sel-quota' }, 'Cupo de tablas asignadas'), sQuota)
      ),
      h(
        'div',
        { style: 'display:flex;gap:0.6rem;flex-wrap:wrap;' },
        h('button', { type: 'submit', className: 'btn btn-blue-2d' }, 'Registrar responsable'),
        h('button', { type: 'button', className: 'btn', onClick: () => actions.exportAuditReportCsv() }, 'Exportar auditoría y cuadre (CSV)')
      )
    )
  );

  // --- Registro de Entrega de Dinero / Arqueo de Caja ---
  const stSeller = h(
    'select',
    { id: 'set-seller', className: 'select', required: true },
    h('option', { value: '' }, 'Seleccione responsable...'),
    sellers.map((s) => h('option', { value: s.id }, `${s.name} (${s.course || s.role})`))
  );
  const stAmount = h('input', { id: 'set-amount', className: 'input', type: 'number', step: '0.01', min: '0.01', required: true, placeholder: 'Ej: 30.00' });
  const stMethod = h(
    'select',
    { id: 'set-method', className: 'select' },
    h('option', { value: 'Efectivo' }, 'Efectivo'),
    h('option', { value: 'Transferencia' }, 'Transferencia bancaria'),
    h('option', { value: 'PayPhone / Nuvei' }, 'PayPhone / Nuvei')
  );
  const stRef = h('input', { id: 'set-ref', className: 'input', placeholder: 'N.º comprobante o recibo' });
  const stReceiver = h('input', { id: 'set-receiver', className: 'input', required: true, placeholder: 'Ej: Tesorera del Comité' });

  const settlementCard = h(
    'section',
    { className: 'card' },
    h('div', { className: 'card-header' }, h('h2', {}, 'Registrar entrega de dinero a Tesorería (Arqueo)')),
    sellers.length === 0
      ? h('p', { style: 'color:var(--color-text-muted);' }, 'Registra primero al menos un vendedor o delegado arriba para poder cuadrar entregas de caja.')
      : h(
          'form',
          {
            onSubmit: (evt) => {
              evt.preventDefault();
              if (!stSeller.value || !(Number(stAmount.value) > 0) || !stReceiver.value.trim()) {
                showToast('Completa vendedor, monto y quién recibe.', 'warning');
                return;
              }
              actions.createSettlement({
                sellerId: stSeller.value,
                amount: Number(stAmount.value),
                method: stMethod.value,
                reference: stRef.value.trim(),
                receivedBy: stReceiver.value.trim(),
              });
              stAmount.value = '';
              stRef.value = '';
            },
            style: 'display:flex;flex-direction:column;gap:1rem;',
          },
          h(
            'div',
            { className: 'form-grid' },
            h('div', { className: 'field' }, h('label', { for: 'set-seller' }, 'Responsable que entrega *'), stSeller),
            h('div', { className: 'field' }, h('label', { for: 'set-amount' }, 'Monto entregado (USD) *'), stAmount),
            h('div', { className: 'field' }, h('label', { for: 'set-method' }, 'Medio de entrega'), stMethod),
            h('div', { className: 'field' }, h('label', { for: 'set-ref' }, 'N.º comprobante / referencia'), stRef),
            h('div', { className: 'field' }, h('label', { for: 'set-receiver' }, 'Recibido por (Tesorería) *'), stReceiver)
          ),
          h('div', {}, h('button', { type: 'submit', className: 'btn btn-success' }, 'Registrar entrega con respaldo'))
        )
  );

  // --- Tabla de Cuadre por Vendedor ---
  const sellersTable =
    sellers.length === 0
      ? h('div', { className: 'empty-state' }, h('h3', {}, 'Aún no hay vendedores registrados'), h('p', {}, 'Registra a los delegados de los 26 cursos y vendedores virtuales para controlar cada tabla vendida y cada dólar entregado.'))
      : h(
          'div',
          { className: 'table-wrap' },
          h(
            'table',
            { className: 'data-table' },
            h(
              'thead',
              {},
              h(
                'tr',
                {},
                h('th', {}, 'Responsable'),
                h('th', {}, 'Canal / Rol'),
                h('th', {}, 'Tablas (Pag/Res/Anul)'),
                h('th', {}, 'Esperado'),
                h('th', {}, 'Entregado'),
                h('th', {}, 'Saldo / Estado'),
                h('th', {}, 'Acción')
              )
            ),
            h(
              'tbody',
              {},
              sellers.map((s) => {
                const sum = computeSellerSummary(s, sales, settlements);
                const overQuota = s.quota > 0 && sum.assignedQty > s.quota;
                const balanceBadge =
                  sum.balance > 0.009
                    ? h('span', { className: 'badge badge-danger' }, `Debe ${formatMoney(sum.balance, symbol)}`)
                    : sum.balance < -0.009
                      ? h('span', { className: 'badge badge-warning' }, `Sobrante ${formatMoney(Math.abs(sum.balance), symbol)}`)
                      : h('span', { className: 'badge badge-success' }, 'Cuadrado');
                return h(
                  'tr',
                  {},
                  h('td', {},
                    h('strong', {}, s.name),
                    h('div', { style: 'font-size:0.78rem;color:var(--color-text-muted);' }, `${s.id}${s.course ? ` • ${s.course}` : ''} • ${maskPhone(s.phone)}`)
                  ),
                  h('td', {}, h('div', {}, s.role), h('span', { className: 'badge badge-neutral' }, s.channel.toUpperCase())),
                  h('td', {},
                    h('div', {}, `${sum.paidCards} pag • ${sum.reservedCards} res • ${sum.cancelledCards} anul`),
                    s.quota > 0
                      ? h('small', { style: overQuota ? 'color:var(--color-danger);font-weight:700;' : 'color:var(--color-text-muted);' }, `Cupo: ${sum.assignedQty}/${s.quota}`)
                      : null,
                    sum.cancelledCards >= 2
                      ? h('div', {}, h('span', { className: 'badge badge-warning' }, 'Revisar anulaciones'))
                      : null
                  ),
                  h('td', {}, formatMoney(sum.expectedAmount, symbol)),
                  h('td', {}, formatMoney(sum.deliveredAmount, symbol)),
                  h('td', {}, balanceBadge),
                  h('td', {},
                    h('button', {
                      type: 'button',
                      className: 'btn btn-sm',
                      onClick: () => actions.toggleSellerStatus(s.id),
                    }, s.status === 'activo' ? 'Suspender' : 'Reactivar')
                  )
                );
              })
            )
          )
        );

  const sellersListCard = h(
    'section',
    { className: 'card' },
    h('div', { className: 'card-header' }, h('h2', {}, 'Cuadre de caja por responsable'), h('span', { className: 'badge badge-neutral' }, 'Solo anulaciones auditables (sin borrado)')),
    sellersTable
  );

  // --- Historial de entregas a Tesorería ---
  const settlementsCard =
    settlements.length > 0
      ? h(
          'section',
          { className: 'card' },
          h('div', { className: 'card-header' }, h('h2', {}, `Entregas registradas en Tesorería (${settlements.length})`)),
          h(
            'div',
            { className: 'table-wrap' },
            h(
              'table',
              { className: 'data-table' },
              h('thead', {}, h('tr', {}, h('th', {}, 'ID / Fecha'), h('th', {}, 'Responsable'), h('th', {}, 'Monto'), h('th', {}, 'Medio / Ref.'), h('th', {}, 'Recibió'))),
              h(
                'tbody',
                {},
                settlements.map((t) =>
                  h(
                    'tr',
                    {},
                    h('td', {}, h('strong', {}, t.id), h('div', { style: 'font-size:0.78rem;color:var(--color-text-muted);' }, formatDateTime(t.createdAt))),
                    h('td', {}, t.sellerName),
                    h('td', {}, h('strong', {}, formatMoney(t.amount, symbol))),
                    h('td', {}, `${t.method}${t.reference ? ` • Ref: ${t.reference}` : ''}`),
                    h('td', {}, t.receivedBy)
                  )
                )
              )
            )
          )
        )
      : null;

  // --- Bitácora de Auditoría inmutable ---
  const auditFilter = runtime.auditFilter || 'todas';
  const filteredLogs = auditLog.filter((item) => {
    if (auditFilter === 'todas') return true;
    return String(item.action || '').toUpperCase().includes(auditFilter);
  });

  const auditCard = h(
    'section',
    { className: 'card' },
    h(
      'div',
      { className: 'card-header' },
      h('h2', {}, `Bitácora de Auditoría (${filteredLogs.length})`),
      h(
        'select',
        {
          className: 'select',
          style: 'max-width:220px;',
          'aria-label': 'Filtrar bitácora de auditoría',
          onChange: (e) => actions.setAuditFilter(e.target.value),
        },
        [
          { v: 'todas', l: 'Todas las acciones' },
          { v: 'VENTA', l: 'Ventas y anulaciones' },
          { v: 'ENTREGA', l: 'Entregas de caja' },
          { v: 'VENDEDOR', l: 'Vendedores / responsables' },
          { v: 'LOTE', l: 'Lotes impresos PDF' },
          { v: 'GANADOR', l: 'Ganadores verificados' },
          { v: 'BOLILLA', l: 'Bolillas cantadas' },
        ].map((opt) => h('option', { value: opt.v, selected: auditFilter === opt.v }, opt.l))
      )
    ),
    filteredLogs.length === 0
      ? h('p', { style: 'color:var(--color-text-muted);' }, 'No hay eventos registrados para este filtro.')
      : h(
          'div',
          { className: 'table-wrap' },
          h(
            'table',
            { className: 'data-table' },
            h('thead', {}, h('tr', {}, h('th', {}, 'Fecha / Hora'), h('th', {}, 'Acción'), h('th', {}, 'Detalle verificable'))),
            h(
              'tbody',
              {},
              filteredLogs.slice(0, 60).map((log) =>
                h(
                  'tr',
                  {},
                  h('td', { style: 'white-space:nowrap;font-size:0.82rem;' }, formatDateTime(log.at)),
                  h('td', {}, h('span', { className: `badge ${log.action.includes('ANUL') || log.action.includes('SUSP') ? 'badge-danger' : log.action.includes('GANADOR') || log.action.includes('ENTREGA') ? 'badge-success' : 'badge-neutral'}` }, log.action)),
                  h('td', { style: 'font-size:0.88rem;' }, log.detail)
                )
              )
            )
          )
        )
  );

  return h('div', { className: 'view-stack' }, stats, registerSellerCard, settlementCard, sellersListCard, settlementsCard, auditCard);
}
