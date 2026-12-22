import { formatDateTime, formatMoney, h, openAppDialog, showToast } from '../ui-helpers.js';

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

  const commissionPct = Math.max(0, Math.min(50, Number(seller.commissionPct) || 0));
  const grossAmount = paidSales.reduce((a, s) => a + (Number(s.amount) || 0), 0);
  const commissionAmount = paidSales.reduce((a, s) => {
    const saleGross = Number(s.amount) || 0;
    const salePct = typeof s.commissionPct === 'number' ? s.commissionPct : commissionPct;
    const saleComm = typeof s.commissionAmount === 'number'
      ? s.commissionAmount
      : Number((saleGross * (salePct / 100)).toFixed(2));
    return a + saleComm;
  }, 0);
  const expectedAmount = Number((grossAmount - commissionAmount).toFixed(2));
  const deliveredAmount = settlements
    .filter((t) => t.sellerId === seller.id)
    .reduce((a, t) => a + (Number(t.amount) || 0), 0);
  const balance = Number((expectedAmount - deliveredAmount).toFixed(2));

  return {
    assignedQty,
    paidCards,
    reservedCards,
    cancelledCards,
    commissionPct,
    grossAmount: Number(grossAmount.toFixed(2)),
    commissionAmount: Number(commissionAmount.toFixed(2)),
    expectedAmount,
    deliveredAmount: Number(deliveredAmount.toFixed(2)),
    balance,
  };
}

export function renderSellersView({ state, actions, runtime }) {
  const { config, sales, sellers = [], settlements = [], auditLog = [] } = state;
  const symbol = config.brand.currencySymbol || '$';

  // --- Totales generales de caja, comisiones y control ---
  let totalGrossPaid = 0;
  let totalCommissions = 0;
  for (const s of sales) {
    if (s.status !== 'pagado') continue;
    const amt = Number(s.amount) || 0;
    totalGrossPaid += amt;
    if (typeof s.commissionAmount === 'number') {
      totalCommissions += s.commissionAmount;
    } else if (s.sellerId) {
      const sl = sellers.find((x) => x.id === s.sellerId);
      const pct = Math.max(0, Math.min(50, Number(sl?.commissionPct) || 0));
      totalCommissions += Number((amt * (pct / 100)).toFixed(2));
    }
  }
  const totalPaidExpected = Number((totalGrossPaid - totalCommissions).toFixed(2));
  const totalDelivered = settlements.reduce((a, t) => a + (Number(t.amount) || 0), 0);
  const totalPendingCash = Number((totalPaidExpected - totalDelivered).toFixed(2));
  const totalCancelled = sales.filter((s) => s.status === 'anulado').length;
  const unassignedPaid = sales.filter((s) => s.status === 'pagado' && !s.sellerId).length;

  const stats = h(
    'section',
    { className: 'stats-grid', 'aria-label': 'Resumen de control interno, comisiones y caja' },
    h(
      'div',
      { className: 'stat-card is-blue' },
      h('span', { className: 'stat-label' }, 'Puntos y vendedores'),
      h('span', { className: 'stat-value' }, String(sellers.length)),
      h('span', { className: 'stat-hint' }, `${sellers.filter((s) => s.status === 'activo').length} activo(s) • Tulcán y Carchi`)
    ),
    h(
      'div',
      { className: 'stat-card is-green' },
      h('span', { className: 'stat-label' }, 'Entregado a Tesorería'),
      h('span', { className: 'stat-value' }, formatMoney(totalDelivered, symbol)),
      h('span', { className: 'stat-hint' }, `${settlements.length} entrega(s) • Comisiones: ${formatMoney(totalCommissions, symbol)}`)
    ),
    h(
      'div',
      { className: `stat-card ${totalPendingCash > 0 ? 'is-gold' : 'is-green'}` },
      h('span', { className: 'stat-label' }, 'Neto por rendir'),
      h('span', { className: 'stat-value' }, formatMoney(totalPendingCash, symbol)),
      h('span', { className: 'stat-hint' }, `Bruto: ${formatMoney(totalGrossPaid, symbol)} • Esperado neto: ${formatMoney(totalPaidExpected, symbol)}`)
    ),
    h(
      'div',
      { className: 'stat-card' },
      h('span', { className: 'stat-label' }, 'Alertas de control'),
      h('span', { className: 'stat-value' }, String(totalCancelled + unassignedPaid)),
      h('span', { className: 'stat-hint' }, `${totalCancelled} anulada(s) • ${unassignedPaid} sin vendedor`)
    )
  );

  // --- Formulario de alta de vendedor / local aliado ---
  const sName = h('input', { id: 'sel-name', className: 'input', required: true, placeholder: 'Nombre del responsable o local' });
  const sRole = h(
    'select',
    { id: 'sel-role', className: 'select' },
    h('option', { value: 'Delegado de curso' }, 'Delegado de curso'),
    h('option', { value: 'Restaurante / Local aliado' }, 'Restaurante / Local aliado'),
    h('option', { value: 'Papelería / Tienda' }, 'Papelería / Tienda'),
    h('option', { value: 'Promotor cantón Carchi' }, 'Promotor cantón Carchi'),
    h('option', { value: 'Comité de Padres' }, 'Comité de Padres'),
    h('option', { value: 'Vendedor virtual' }, 'Vendedor virtual (WhatsApp/redes)'),
    h('option', { value: 'Tesorería / Admin' }, 'Tesorería / Administrador')
  );
  const sChannel = h(
    'select',
    { id: 'sel-channel', className: 'select' },
    h('option', { value: 'ambos' }, 'Físico y virtual'),
    h('option', { value: 'fisico' }, 'Solo físico (lote PDF A4)'),
    h('option', { value: 'virtual' }, 'Solo virtual (WhatsApp)')
  );
  const sCourse = h('input', { id: 'sel-course', className: 'input', placeholder: 'Ej: Centro Tulcán, San Gabriel, 5.º EGB A' });
  const sPhone = h('input', { id: 'sel-phone', className: 'input', type: 'tel', placeholder: 'Ej: 0991234567' });
  const sQuota = h('input', { id: 'sel-quota', className: 'input', type: 'number', min: '0', max: '2000', value: '50' });
  const sCommission = h('input', { id: 'sel-commission', className: 'input', type: 'number', min: '0', max: '30', step: '0.5', value: '0' });

  const registerSellerCard = h(
    'section',
    { className: 'card' },
    h(
      'div',
      { className: 'card-header' },
      h('h1', { style: 'font-size:1.35rem;' }, 'Vendedores, Locales Aliados y Comisiones'),
      h('span', { className: 'badge badge-blue' }, 'LOPDP • Arqueo automático')
    ),
    h(
      'form',
      {
        onSubmit: (evt) => {
          evt.preventDefault();
          if (!sName.value.trim()) {
            showToast('Ingrese el nombre del responsable o local.', 'warning');
            return;
          }
          actions.createSeller({
            name: sName.value.trim(),
            role: sRole.value,
            channel: sChannel.value,
            course: sCourse.value.trim(),
            phone: sPhone.value.trim(),
            quota: Math.max(0, Math.floor(Number(sQuota.value) || 0)),
            commissionPct: Math.max(0, Math.min(30, Number(sCommission.value) || 0)),
          });
          sName.value = '';
          sCourse.value = '';
          sPhone.value = '';
          sCommission.value = '0';
        },
        style: 'display:flex;flex-direction:column;gap:1rem;',
      },
      h(
        'div',
        { className: 'form-grid' },
        h('div', { className: 'field' }, h('label', { for: 'sel-name' }, 'Nombre / Local comercial *'), sName),
        h('div', { className: 'field' }, h('label', { for: 'sel-role' }, 'Tipo de responsable'), sRole),
        h('div', { className: 'field' }, h('label', { for: 'sel-channel' }, 'Canal autorizado'), sChannel),
        h('div', { className: 'field' }, h('label', { for: 'sel-course' }, 'Curso / Sector / Cantón'), sCourse),
        h('div', { className: 'field' }, h('label', { for: 'sel-phone' }, 'Teléfono / WhatsApp'), sPhone, h('small', {}, 'Se muestra enmascarado por privacidad (LOPDP).')),
        h('div', { className: 'field' }, h('label', { for: 'sel-quota' }, 'Cupo de tablas en consignación'), sQuota),
        h('div', { className: 'field' },
          h('label', { for: 'sel-commission' }, 'Comisión de venta (%)'),
          sCommission,
          h('small', {}, '0% aliado sin comisión • 10% estándar • 15% destacado • 20% máx.')
        )
      ),
      h(
        'div',
        { style: 'display:flex;gap:0.5rem;flex-wrap:wrap;align-items:center;' },
        h('button', { type: 'submit', className: 'btn btn-blue-2d' }, 'Registrar vendedor / local'),
        h('button', { type: 'button', className: 'btn btn-sm', onClick: () => { sCommission.value = '0'; } }, '0% Aliado'),
        h('button', { type: 'button', className: 'btn btn-sm', onClick: () => { sCommission.value = '10'; } }, '10% Estándar'),
        h('button', { type: 'button', className: 'btn btn-sm', onClick: () => { sCommission.value = '15'; } }, '15% Destacado'),
        h('button', { type: 'button', className: 'btn', onClick: () => actions.exportAuditReportCsv() }, 'Exportar cuadre y comisiones (CSV)')
      )
    )
  );

  // --- Registro de Entrega de Dinero / Arqueo de Caja ---
  const stSeller = h(
    'select',
    { id: 'set-seller', className: 'select', required: true },
    h('option', { value: '' }, 'Seleccione responsable...'),
    sellers.map((s) => h('option', { value: s.id }, `${s.name} (${s.course || s.role} • ${Number(s.commissionPct) || 0}%)`))
  );
  const stAmount = h('input', { id: 'set-amount', className: 'input', type: 'number', step: '0.01', min: '0.01', required: true, placeholder: 'Monto neto recibido' });
  const stMethod = h(
    'select',
    { id: 'set-method', className: 'select' },
    h('option', { value: 'Efectivo' }, 'Efectivo'),
    h('option', { value: 'Transferencia' }, 'Transferencia bancaria'),
    h('option', { value: 'PayPhone / Nuvei' }, 'PayPhone / Nuvei')
  );
  const stRef = h('input', { id: 'set-ref', className: 'input', placeholder: 'N.º comprobante o recibo' });
  const stReceiver = h('input', { id: 'set-receiver', className: 'input', required: true, placeholder: 'Ej: Tesorera del Comité' });

  const settlementHint = h('div', { className: 'notice is-success', hidden: true, role: 'status', 'aria-live': 'polite' });
  stSeller.addEventListener('change', () => {
    const sel = sellers.find((x) => x.id === stSeller.value);
    if (!sel) {
      settlementHint.hidden = true;
      return;
    }
    const sum = computeSellerSummary(sel, sales, settlements);
    settlementHint.hidden = false;
    settlementHint.textContent = `Vendido bruto: ${formatMoney(sum.grossAmount, symbol)} • Comisión (${sum.commissionPct}%): ${formatMoney(sum.commissionAmount, symbol)} • Neto a entregar: ${formatMoney(sum.expectedAmount, symbol)} • Ya entregado: ${formatMoney(sum.deliveredAmount, symbol)} • Saldo pendiente: ${formatMoney(sum.balance, symbol)}.`;
    if (sum.balance > 0) stAmount.value = sum.balance.toFixed(2);
  });

  const settlementCard = h(
    'section',
    { className: 'card' },
    h('div', { className: 'card-header' }, h('h2', {}, 'Registrar entrega a Tesorería (Arqueo neto tras comisión)')),
    sellers.length === 0
      ? h('p', { style: 'color:var(--color-text-muted);' }, 'Registra primero un vendedor, restaurante, papelería o delegado para cuadrar sus entregas de caja.')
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
              settlementHint.hidden = true;
            },
            style: 'display:flex;flex-direction:column;gap:1rem;',
          },
          h(
            'div',
            { className: 'form-grid' },
            h('div', { className: 'field' }, h('label', { for: 'set-seller' }, 'Responsable que entrega *'), stSeller),
            h('div', { className: 'field' }, h('label', { for: 'set-amount' }, 'Monto neto entregado (USD) *'), stAmount),
            h('div', { className: 'field' }, h('label', { for: 'set-method' }, 'Medio de entrega'), stMethod),
            h('div', { className: 'field' }, h('label', { for: 'set-ref' }, 'N.º comprobante / recibo'), stRef),
            h('div', { className: 'field' }, h('label', { for: 'set-receiver' }, 'Recibido por (Tesorería) *'), stReceiver)
          ),
          settlementHint,
          h('div', {}, h('button', { type: 'submit', className: 'btn btn-success' }, 'Registrar entrega con respaldo'))
        )
  );

  // --- Modal para recarga prepagada opcional ("Recargas" locales aliados) ---
  const openPrepaidDialog = (seller) => {
    const amtInput = h('input', {
      id: 'prepaid-amount-input',
      className: 'input',
      type: 'number',
      min: '1',
      max: '5000',
      step: '0.50',
      value: '20',
    });
    const refInput = h('input', {
      id: 'prepaid-ref-input',
      className: 'input',
      type: 'text',
      placeholder: 'Ej: Depósito / Efectivo recibo #12',
    });
    openAppDialog({
      title: `Acreditar recarga prepagada — ${seller.name}`,
      bodyNodes: [
        h('div', { className: 'notice' }, `Saldo prepagado actual: ${formatMoney(Number(seller.prepaidBalance) || 0, symbol)}. Al registrar ventas con este local, se descuenta automáticamente el valor neto tras comisión.`),
        h('div', { className: 'field' }, h('label', { for: 'prepaid-amount-input' }, 'Monto de recarga (USD) *'), amtInput),
        h('div', { className: 'field' }, h('label', { for: 'prepaid-ref-input' }, 'N.º comprobante o recibo'), refInput),
      ],
      footerButtons: [
        h('button', { type: 'button', className: 'btn', onClick: () => document.getElementById('app-dialog').close() }, 'Cancelar'),
        h(
          'button',
          {
            type: 'button',
            className: 'btn btn-success',
            onClick: () => {
              const val = Number(amtInput.value) || 0;
              if (val <= 0) {
                showToast('Ingresa un monto mayor a cero.', 'warning');
                return;
              }
              document.getElementById('app-dialog').close();
              actions.creditSellerPrepaid(seller.id, val, refInput.value.trim());
            },
          },
          'Acreditar recarga'
        ),
      ],
    });
  };

  // --- Modal para ajustar % de comisión ---
  const openCommissionDialog = (seller) => {
    const pctInput = h('input', {
      id: 'edit-comm-input',
      className: 'input',
      type: 'number',
      min: '0',
      max: '30',
      step: '0.5',
      value: String(Number(seller.commissionPct) || 0),
    });
    openAppDialog({
      title: `Ajustar comisión — ${seller.name}`,
      bodyNodes: [
        h('div', { className: 'notice' }, 'El cambio actualiza automáticamente el cálculo neto para las ventas registradas sin comisión fija y para futuras ventas.'),
        h('div', { className: 'field' }, h('label', { for: 'edit-comm-input' }, 'Nuevo porcentaje de comisión (%)'), pctInput),
        h(
          'div',
          { style: 'display:flex;gap:0.4rem;flex-wrap:wrap;margin-top:0.5rem;' },
          [0, 10, 15, 20].map((v) =>
            h('button', { type: 'button', className: 'btn btn-sm', onClick: () => { pctInput.value = String(v); } }, `${v}%`)
          )
        ),
      ],
      footerButtons: [
        h('button', { type: 'button', className: 'btn', onClick: () => document.getElementById('app-dialog').close() }, 'Cancelar'),
        h(
          'button',
          {
            type: 'button',
            className: 'btn btn-blue-2d',
            onClick: () => {
              const nextPct = Math.max(0, Math.min(30, Number(pctInput.value) || 0));
              document.getElementById('app-dialog').close();
              actions.updateSellerCommission(seller.id, nextPct);
            },
          },
          'Guardar %'
        ),
      ],
    });
  };

  // --- Tabla de Cuadre por Vendedor ---
  const sellersTable =
    sellers.length === 0
      ? h('div', { className: 'empty-state' }, h('h3', {}, 'Aún no hay vendedores ni locales registrados'), h('p', {}, 'Registra delegados de curso, restaurantes, papelerías o promotores de Carchi para controlar cada tabla vendida, su comisión y el neto a entregar.'))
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
                h('th', {}, 'Responsable / Sector'),
                h('th', {}, 'Canal / Rol'),
                h('th', {}, 'Tablas (Pag/Res/Anul)'),
                h('th', {}, 'Vendido'),
                h('th', {}, 'Comisión'),
                h('th', {}, 'Neto esperado'),
                h('th', {}, 'Entregado'),
                h('th', {}, 'Saldo'),
                h('th', {}, 'Acciones')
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
                    h('div', { style: 'font-size:0.78rem;color:var(--color-text-muted);' }, `${s.id}${s.course ? ` • ${s.course}` : ''} • ${maskPhone(s.phone)}`),
                    Number(s.prepaidBalance) > 0
                      ? h('span', { className: 'badge badge-blue', style: 'margin-top:0.2rem;' }, `Prepago: ${formatMoney(s.prepaidBalance, symbol)}`)
                      : null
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
                  h('td', {}, formatMoney(sum.grossAmount, symbol)),
                  h('td', {},
                    h('strong', {}, `${sum.commissionPct}%`),
                    h('div', { style: 'font-size:0.78rem;color:var(--color-text-muted);' }, formatMoney(sum.commissionAmount, symbol))
                  ),
                  h('td', {}, h('strong', {}, formatMoney(sum.expectedAmount, symbol))),
                  h('td', {}, formatMoney(sum.deliveredAmount, symbol)),
                  h('td', {}, balanceBadge),
                  h('td', {},
                    h('div', { style: 'display:flex;gap:0.35rem;flex-wrap:wrap;' },
                      h('button', { type: 'button', className: 'btn btn-sm btn-success', onClick: () => openPrepaidDialog(s) }, '+ Recarga'),
                      h('button', { type: 'button', className: 'btn btn-sm', onClick: () => openCommissionDialog(s) }, '% Com.'),
                      h('button', {
                        type: 'button',
                        className: 'btn btn-sm',
                        onClick: () => actions.toggleSellerStatus(s.id),
                      }, s.status === 'activo' ? 'Suspender' : 'Reactivar')
                    )
                  )
                );
              })
            )
          )
        );

  const sellersListCard = h(
    'section',
    { className: 'card' },
    h('div', { className: 'card-header' }, h('h2', {}, 'Cuadre de caja por responsable'), h('span', { className: 'badge badge-neutral' }, 'Regla: corte viernes 17:00 • sin borrado físico')),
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
              h('thead', {}, h('tr', {}, h('th', {}, 'ID / Fecha'), h('th', {}, 'Responsable'), h('th', {}, 'Monto neto'), h('th', {}, 'Medio / Ref.'), h('th', {}, 'Recibió'))),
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
          { v: 'VENDEDOR', l: 'Vendedores / comisiones' },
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
