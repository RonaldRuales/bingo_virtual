import { hasCapability } from '../../services/auth.service.js';
import { isValidEcuadorCedula, maskPhone } from '../../services/lopdp.service.js';
import { buildShareableCardUrl, buildWhatsAppSaleUrl } from '../../services/notification.service.js';
import { calculateSaleTotal, getNuveiStatus, getPayphoneStatus } from '../../services/payment.service.js';
import { getScheduleStatus } from '../../services/schedule.service.js';
import { exportSalesCsv } from '../../services/storage.service.js';
import { formatDateTime, formatMoney, h, openAppDialog, renderBingoCard, showToast } from '../ui-helpers.js';

export function renderPosView({ state, actions, runtime = {}, simplifiedSellerMode = false }) {
  const { config, payments, notifications, sales, sellers = [] } = state;
  const currentUser = runtime.currentUser || null;
  const isLockedSeller = currentUser?.role === 'vendedor' && Boolean(currentUser.sellerId);
  const symbol = config.brand.currencySymbol;
  const payphoneStatus = getPayphoneStatus(payments);
  const nuveiStatus = getNuveiStatus(payments);
  const schedule = getScheduleStatus(config.game.schedule);
  const activeSellers = sellers.filter((s) => s.status === 'activo');
  const visibleSales = isLockedSeller ? sales.filter((s) => s.sellerId === currentUser.sellerId) : sales;

  const activeCardsCount = sales.filter((s) => s.status !== 'anulado').reduce((sum, s) => sum + (s.cards?.length || 0), 0);
  const maxTotalCards = Number(config.game.maxTotalCards) || 0;
  const availableCards = maxTotalCards > 0 ? Math.max(0, maxTotalCards - activeCardsCount) : null;

  const nameInput = h('input', { id: 'pos-buyer-name', className: 'input', type: 'text', required: true, placeholder: 'Nombre y apellido del comprador' });
  const courseInput = h('input', { id: 'pos-course', className: 'input', type: 'text', placeholder: 'Ej: 5.º EGB A (opcional)' });
  const phoneInput = h('input', { id: 'pos-buyer-phone', className: 'input', type: 'tel', placeholder: 'Ej: 0991234567' });
  const cedulaInput = h('input', { id: 'pos-buyer-cedula', className: 'input', type: 'text', inputMode: 'numeric', maxLength: 10, placeholder: '10 dígitos (opcional — se cifra SHA-256)' });
  const sellerSelect = h(
    'select',
    { id: 'pos-seller', className: 'select', disabled: isLockedSeller },
    isLockedSeller ? null : h('option', { value: '' }, 'Venta directa (Comité / Admin)'),
    activeSellers
      .filter((s) => !isLockedSeller || s.id === currentUser.sellerId)
      .map((s) => {
        const pct = Number(s.commissionPct) || 0;
        const commTag = pct > 0 ? ` • ${pct}%` : '';
        return h('option', { value: s.id, selected: isLockedSeller && s.id === currentUser.sellerId }, `${s.name} (${s.course || s.role}${commTag})`);
      })
  );
  const channelSelect = h(
    'select',
    { id: 'pos-channel', className: 'select' },
    h('option', { value: 'virtual' }, 'Virtual (WhatsApp / Digital)'),
    h('option', { value: 'fisico' }, 'Físico (Papel / Presencial)')
  );
  const qtyInput = h('input', {
    id: 'pos-qty',
    className: 'input',
    type: 'number',
    min: '1',
    max: String(config.game.maxCardsPerSale || 12),
    value: '1',
  });
  const statusSelect = h(
    'select',
    { id: 'pos-status', className: 'select' },
    h('option', { value: 'pagado' }, 'Pagado y activo'),
    h('option', { value: 'reservado' }, 'Reservado (pendiente de pago)')
  );
  const methodSelect = h(
    'select',
    { id: 'pos-method', className: 'select' },
    h('option', { value: 'Transferencia / Efectivo' }, 'Transferencia / Efectivo'),
    h('option', { value: 'PayPhone' }, 'PayPhone'),
    h('option', { value: 'Nuvei' }, 'Nuvei'),
    h('option', { value: 'Otro' }, 'Otro canal')
  );
  const txRefInput = h('input', {
    id: 'pos-tx-ref',
    className: 'input',
    type: 'text',
    placeholder: 'Ej: TRF-0048291 (opcional)',
    maxLength: 60,
  });

  const consentCheck = h('input', { id: 'pos-lopdp-consent', type: 'checkbox', checked: true, required: true });
  const priceSummary = h('div', { className: 'notice is-success', role: 'status', 'aria-live': 'polite' });

  const updateTotalPreview = () => {
    const calc = calculateSaleTotal(qtyInput.value, config.game);
    const chosenSeller = sellers.find((s) => s.id === sellerSelect.value);
    const pct = Math.max(0, Math.min(30, Number(chosenSeller?.commissionPct) || 0));
    const commAmt = Number((calc.total * (pct / 100)).toFixed(2));
    const netAmt = Number((calc.total - commAmt).toFixed(2));
    const bonusNote = calc.bonusQty > 0
      ? ` + ${calc.bonusQty} BONUS (solo quinas) = ${calc.totalCards} tablas en total`
      : ' (incluye mascota rotativa de reintegro 5%)';
    const commNote = pct > 0
      ? ` | Comisión ${pct}%: ${formatMoney(commAmt, symbol)} • Neto Comité: ${formatMoney(netAmt, symbol)}`
      : '';
    priceSummary.textContent =
      `Total a cobrar: ${formatMoney(calc.total, symbol)} por ${calc.officialQty} oficial(es)${bonusNote}.${commNote}`;
  };
  qtyInput.addEventListener('input', updateTotalPreview);
  sellerSelect.addEventListener('change', updateTotalPreview);
  updateTotalPreview();

  const comboQuickRow = h(
    'div',
    { style: 'display:flex;gap:0.45rem;flex-wrap:wrap;align-items:center;' },
    h('strong', { style: 'font-size:0.82rem;color:var(--color-text-muted);' }, 'Combos rápidos:'),
    [
      { q: 1, label: '$1 → 1 oficial' },
      { q: 5, label: '$5 → 5 + 1 BONUS' },
      { q: 10, label: '$10 → 10 + 3 BONUS ★' },
      { q: 20, label: '$20 → 20 + 7 BONUS' },
    ].map((item) =>
      h(
        'button',
        {
          type: 'button',
          className: `btn btn-sm ${item.q === 10 ? 'btn-blue-2d' : ''}`,
          onClick: () => {
            qtyInput.value = String(item.q);
            updateTotalPreview();
          },
        },
        item.label
      )
    )
  );

  const handleSaleSubmit = async (evt) => {
    evt.preventDefault();
    const buyerName = nameInput.value.trim();
    if (!buyerName) {
      showToast('Ingrese el nombre del comprador.', 'warning');
      nameInput.focus();
      return;
    }
    const rawCedula = cedulaInput.value.replace(/\D/g, '');
    if (rawCedula && !isValidEcuadorCedula(rawCedula)) {
      showToast('La cédula ecuatoriana ingresada no es válida (verifica los 10 dígitos o déjala vacía).', 'warning');
      cedulaInput.focus();
      return;
    }
    if (!consentCheck.checked) {
      showToast('Confirme la autorización de uso de datos (LOPDP) para enviar la tabla.', 'warning');
      return;
    }
    const calc = calculateSaleTotal(qtyInput.value, config.game);
    const chosenSeller = sellers.find((s) => s.id === sellerSelect.value);
    const commPct = Math.max(0, Math.min(30, Number(chosenSeller?.commissionPct) || 0));
    const commAmount = Number((calc.total * (commPct / 100)).toFixed(2));
    await actions.createSale({
      buyerName,
      course: courseInput.value.trim(),
      buyerPhone: phoneInput.value.trim(),
      buyerCedula: rawCedula,
      sellerId: chosenSeller ? chosenSeller.id : '',
      sellerName: chosenSeller ? chosenSeller.name : 'Venta directa (Comité)',
      channel: channelSelect.value,
      quantity: calc.officialQty,
      bonusQty: calc.bonusQty,
      amount: calc.total,
      commissionPct: commPct,
      commissionAmount: commAmount,
      status: statusSelect.value,
      paymentMethod: methodSelect.value,
      externalTxRef: txRefInput.value.trim(),
    });
  };

  const formCard = h(
    'section',
    { className: 'card no-print' },
    h(
      'div',
      { className: 'card-header' },
      h('h1', { style: 'font-size:1.35rem;' }, 'Punto de Venta y Emisión de Cartones'),
      h(
        'div',
        { style: 'display:flex;gap:0.4rem;flex-wrap:wrap;' },
        h('span', { className: `badge ${schedule.isSalesOpen ? 'badge-success' : 'badge-warning'}` }, schedule.isSalesOpen ? 'Ventas abiertas (L–V)' : 'Fuera de horario (L–V)'),
        h('span', { className: 'badge badge-blue' }, maxTotalCards > 0 ? `Cupo: ${activeCardsCount} / ${maxTotalCards} (${availableCards} disp.)` : `Emitidas: ${activeCardsCount}`),
        h('span', { className: 'badge badge-neutral' }, `Sorteo: ${schedule.drawLabel}`)
      )
    ),
    h(
      'form',
      { onSubmit: handleSaleSubmit, style: 'display:flex;flex-direction:column;gap:1rem;' },
      h(
        'div',
        { className: 'form-grid' },
        h('div', { className: 'field' }, h('label', { for: 'pos-buyer-name' }, 'Nombre del jugador *'), nameInput),
        h('div', { className: 'field' }, h('label', { for: 'pos-course' }, 'Curso / Paralelo'), courseInput, h('small', {}, 'Opcional para el ranking voluntario por curso.')),
        h('div', { className: 'field' }, h('label', { for: 'pos-buyer-phone' }, 'WhatsApp / Teléfono'), phoneInput, h('small', {}, 'Para enviar y recuperar su tabla (celular completo).')),
        h('div', { className: 'field' }, h('label', { for: 'pos-buyer-cedula' }, 'Cédula Ecuador (opcional • LOPDP)'), cedulaInput, h('small', {}, 'Nunca se guarda en texto plano; solo hash SHA-256.')),
        h('div', { className: 'field' }, h('label', { for: 'pos-qty' }, 'Cantidad de cartones'), qtyInput, h('small', {}, config.game.bundlePromo?.enabled ? config.game.bundlePromo.label : `Precio unitario ${formatMoney(config.game.cardPrice, symbol)}`)),
        h('div', { className: 'field' }, h('label', { for: 'pos-status' }, 'Estado inicial'), statusSelect),
        h('div', { className: 'field' }, h('label', { for: 'pos-method' }, 'Medio de pago registrado'), methodSelect),
        h('div', { className: 'field' }, h('label', { for: 'pos-seller' }, 'Responsable / Vendedor'), sellerSelect, h('small', {}, 'Control de arqueo en la pestaña Vendedores.')),
        h('div', { className: 'field' }, h('label', { for: 'pos-channel' }, 'Canal de venta'), channelSelect),
        h('div', { className: 'field' }, h('label', { for: 'pos-tx-ref' }, 'N.º comprobante (anti-duplicado)'), txRefInput, h('small', {}, 'Bloquea si ya fue usado en otra venta activa.'))
      ),
      h(
        'label',
        { className: 'checkbox-row', style: 'font-size:0.84rem;color:var(--color-text-muted);' },
        consentCheck,
        'Participación voluntaria • Autorizo el uso de mi nombre y WhatsApp únicamente para recibir mi tabla, aviso de inicio y resultado del bingo (LOPDP Ecuador).'
      ),
      comboQuickRow,
      priceSummary,
      h(
        'div',
        { style: 'display:flex;gap:0.75rem;flex-wrap:wrap;' },
        h('button', { type: 'submit', className: 'btn btn-blue-2d btn-lg' }, 'Generar y registrar venta'),
        !simplifiedSellerMode
          ? h('button', { type: 'button', className: 'btn', onClick: () => exportSalesCsv(sales, symbol), disabled: sales.length === 0 }, 'Exportar ventas (CSV)')
          : null,
        !simplifiedSellerMode
          ? h('button', { type: 'button', className: 'btn', onClick: () => window.print(), disabled: sales.length === 0 }, 'Imprimir vista')
          : null
      )
    )
  );

  // Pasarelas Ecuador (Botones Azules 2D reales, sin cobros simulados)
  const handleGatewayClick = (name, st) => {
    if (st.ready && st.url) {
      window.open(st.url, '_blank', 'noopener,noreferrer');
      return;
    }
    openAppDialog({
      title: `${name} — Estado de configuración`,
      bodyNodes: [
        h('div', { className: 'notice is-warning' }, st.ready ? 'Modo SDK configurado. Requiere backend seguro para generar orden.' : st.reason),
        h(
          'p',
          { style: 'color:var(--color-text-muted);' },
          'Por seguridad (ISO/IEC 27001 / Regla de Pasarelas), este sistema jamás simula un cobro aprobado ni expone llaves privadas (App Key) en el navegador.'
        ),
        config.brand.supportPhone || config.brand.supportEmail
          ? h(
              'p',
              {},
              `Canal directo de soporte: ${[config.brand.supportPhone, config.brand.supportEmail].filter(Boolean).join(' • ')}`
            )
          : h('p', { style: 'font-size:0.9rem;' }, 'Configure su teléfono/correo de soporte o enlace comercial en la pestaña Configuración.'),
      ],
    });
  };

  const gatewaysCard = h(
    'section',
    { className: 'card no-print' },
    h(
      'div',
      { className: 'card-header' },
      h('h2', {}, 'Cobros en línea Ecuador (PayPhone y Nuvei)'),
      h('span', { className: 'badge badge-neutral' }, 'Cero cobros simulados')
    ),
    h(
      'div',
      { className: 'gateway-grid' },
      h(
        'div',
        { style: 'display:flex;flex-direction:column;gap:0.5rem;' },
        h(
          'button',
          { type: 'button', className: 'btn btn-blue-2d', onClick: () => handleGatewayClick('PayPhone', payphoneStatus) },
          payments.payphone.buttonLabel || 'Pagar con PayPhone'
        ),
        h(
          'span',
          { className: `badge ${payphoneStatus.ready ? 'badge-success' : 'badge-warning'}`, style: 'align-self:flex-start;' },
          payphoneStatus.ready ? 'Activo y configurado' : 'Pendiente de activar credenciales'
        )
      ),
      h(
        'div',
        { style: 'display:flex;flex-direction:column;gap:0.5rem;' },
        h(
          'button',
          { type: 'button', className: 'btn btn-blue-2d', onClick: () => handleGatewayClick('Nuvei', nuveiStatus) },
          payments.nuvei.buttonLabel || 'Pagar con Nuvei'
        ),
        h(
          'span',
          { className: `badge ${nuveiStatus.ready ? 'badge-success' : 'badge-warning'}`, style: 'align-self:flex-start;' },
          nuveiStatus.ready ? 'Activo y configurado' : 'Pendiente de activar credenciales'
        )
      )
    ),
    h('p', { style: 'font-size:0.84rem;color:var(--color-text-muted);margin-top:0.75rem;' }, payments.taxNote)
  );

  // Tabla de ventas registradas
  const openSaleCardsModal = (sale) => {
    const gallery = h(
      'div',
      { className: 'cards-gallery' },
      sale.cards.map((card) =>
        h(
          'div',
          { style: 'display:flex;flex-direction:column;gap:0.5rem;align-items:center;' },
          renderBingoCard({ card, brand: config.brand, interactive: false }),
          h(
            'div',
            { style: 'display:flex;gap:0.4rem;flex-wrap:wrap;justify-content:center;' },
            h(
              'button',
              {
                type: 'button',
                className: 'btn btn-sm',
                onClick: async () => {
                  const url = buildShareableCardUrl(card);
                  try {
                    await navigator.clipboard.writeText(url);
                    showToast(`Enlace del cartón ${card.code} copiado.`, 'success');
                  } catch {
                    showToast(url, 'info');
                  }
                },
              },
              'Copiar enlace'
            ),
            h(
              'a',
              {
                className: 'btn btn-success btn-sm',
                href: buildWhatsAppSaleUrl({ sale, card, config, notificationsConfig: notifications }),
                target: '_blank',
                rel: 'noopener noreferrer',
              },
              'WhatsApp'
            )
          )
        )
      )
    );
    openAppDialog({
      title: `Cartones de ${sale.buyerName} (${sale.id})`,
      bodyNodes: [gallery],
      footerButtons: [
        h('button', { type: 'button', className: 'btn btn-blue-2d', onClick: () => window.print() }, 'Imprimir'),
        h('button', { type: 'button', className: 'btn', onClick: () => document.getElementById('app-dialog').close() }, 'Cerrar'),
      ],
    });
  };

  const openEditSaleDialog = (sale) => {
    const eName = h('input', { id: 'es-name', className: 'input', value: sale.buyerName, required: true });
    const eCourse = h('input', { id: 'es-course', className: 'input', value: sale.course || '' });
    const ePhone = h('input', { id: 'es-phone', className: 'input', value: sale.buyerPhone || '' });
    const eMethod = h(
      'select',
      { id: 'es-method', className: 'select' },
      ['Transferencia / Efectivo', 'PayPhone', 'Nuvei', 'Impreso / En efectivo', 'Otro canal'].map((m) =>
        h('option', { value: m, selected: sale.paymentMethod === m }, m)
      )
    );
    const eRef = h('input', { id: 'es-ref', className: 'input', value: sale.externalTxRef || '', placeholder: 'N.º comprobante único' });
    const eSeller = h(
      'select',
      { id: 'es-seller', className: 'select' },
      h('option', { value: '', selected: !sale.sellerId }, 'Venta directa (Comité)'),
      sellers
        .filter((s) => s.status !== 'eliminado' || s.id === sale.sellerId)
        .map((s) => h('option', { value: s.id, selected: sale.sellerId === s.id }, `${s.name} (${Number(s.commissionPct) || 0}%)`))
    );
    const eReason = h('input', { id: 'es-reason', className: 'input', required: true, placeholder: 'Ej: corrección de nombre o comprobante' });

    openAppDialog({
      title: `Editar venta ${sale.id} (Auditada)`,
      bodyNodes: [
        h('div', { className: 'notice', style: 'font-size:0.84rem;' }, 'Todos los cambios se guardan con tu usuario, fecha/hora y valores antes → después en la bitácora.'),
        h('div', { className: 'field' }, h('label', { for: 'es-name' }, 'Nombre del jugador *'), eName),
        h('div', { className: 'field' }, h('label', { for: 'es-course' }, 'Curso / Paralelo'), eCourse),
        h('div', { className: 'field' }, h('label', { for: 'es-phone' }, 'WhatsApp / Teléfono'), ePhone),
        h('div', { className: 'field' }, h('label', { for: 'es-method' }, 'Medio de pago'), eMethod),
        h('div', { className: 'field' }, h('label', { for: 'es-ref' }, 'N.º comprobante'), eRef),
        h('div', { className: 'field' }, h('label', { for: 'es-seller' }, 'Vendedor responsable'), eSeller),
        h('div', { className: 'field' }, h('label', { for: 'es-reason' }, 'Motivo de la edición *'), eReason),
      ],
      footerButtons: [
        h('button', { type: 'button', className: 'btn', onClick: () => document.getElementById('app-dialog').close() }, 'Cancelar'),
        h(
          'button',
          {
            type: 'button',
            className: 'btn btn-blue-2d',
            onClick: () => {
              if (!eName.value.trim() || !eReason.value.trim()) {
                showToast('Completa nombre y motivo de la edición.', 'warning');
                return;
              }
              document.getElementById('app-dialog').close();
              actions.updateSale(sale.id, {
                buyerName: eName.value.trim(),
                course: eCourse.value.trim(),
                buyerPhone: ePhone.value.trim(),
                paymentMethod: eMethod.value,
                externalTxRef: eRef.value.trim(),
                sellerId: eSeller.value,
                reason: eReason.value.trim(),
              });
            },
          },
          'Guardar cambios'
        ),
      ],
    });
  };

  const salesContent =
    visibleSales.length === 0
      ? h(
          'div',
          { className: 'empty-state' },
          h('h3', {}, 'Aún no hay ventas registradas'),
          h('p', {}, 'Usa el formulario superior para emitir tus primeros cartones únicos verificables.')
        )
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
                h('th', {}, 'Venta / Fecha'),
                h('th', {}, 'Jugador'),
                h('th', {}, 'Responsable'),
                h('th', {}, 'Cartones'),
                h('th', {}, 'Monto'),
                h('th', {}, 'Estado'),
                h('th', { className: 'no-print' }, 'Acciones')
              )
            ),
            h(
              'tbody',
              {},
              visibleSales.map((sale) => {
                const badgeClass =
                  sale.status === 'pagado' ? 'badge-success' : sale.status === 'anulado' ? 'badge-danger' : 'badge-warning';
                const firstCard = sale.cards?.[0];
                return h(
                  'tr',
                  {},
                  h('td', {}, h('strong', {}, sale.id), h('div', { style: 'font-size:0.78rem;color:var(--color-text-muted);' }, formatDateTime(sale.createdAt))),
                  h('td', {},
                    h('strong', {}, sale.buyerName),
                    sale.course ? h('div', { style: 'font-size:0.78rem;font-weight:700;color:var(--color-primary);' }, sale.course) : null,
                    sale.buyerPhone ? h('div', { style: 'font-size:0.78rem;color:var(--color-text-muted);' }, `Tel: ${maskPhone(sale.buyerPhone)}${sale.buyerIdMasked ? ` • CI: ${sale.buyerIdMasked}` : ''}`) : (sale.buyerIdMasked ? h('div', { style: 'font-size:0.78rem;color:var(--color-text-muted);' }, `CI: ${sale.buyerIdMasked}`) : null)
                  ),
                  h('td', {}, h('div', { style: 'font-size:0.86rem;font-weight:700;' }, sale.sellerName || 'Sin asignar'), h('span', { className: 'badge badge-neutral' }, (sale.channel || 'virtual').toUpperCase())),
                  h('td', {},
                    (() => {
                      const off = sale.cards.filter((c) => c.cardType !== 'bonus').length;
                      const bon = sale.cards.filter((c) => c.cardType === 'bonus').length;
                      const firstM = sale.cards.find((c) => c.mascot)?.mascot;
                      return h('div', {},
                        `${off} of.${bon > 0 ? ` + ${bon} BONUS` : ''} `,
                        h('code', {}, sale.cards.map((c) => c.code).slice(0, 2).join(', ') + (sale.cards.length > 2 ? '…' : '')),
                        firstM ? h('div', { style: 'font-size:0.74rem;color:var(--color-text-muted);' }, `${firstM.emoji} ${firstM.name}${off > 1 ? '…' : ''}`) : null
                      );
                    })()
                  ),
                  h('td', {}, h('strong', {}, formatMoney(sale.amount, symbol)), h('div', { style: 'font-size:0.78rem;color:var(--color-text-muted);' }, `${sale.paymentMethod}${sale.externalTxRef ? ` • Ref: ${sale.externalTxRef}` : ''}`)),
                  h('td', {}, h('span', { className: `badge ${badgeClass}` }, sale.status.toUpperCase())),
                  h(
                    'td',
                    { className: 'no-print' },
                    h(
                      'div',
                      { style: 'display:flex;gap:0.35rem;flex-wrap:wrap;' },
                      h('button', { type: 'button', className: 'btn btn-sm', onClick: () => openSaleCardsModal(sale) }, 'Ver cartones'),
                      firstCard && sale.status !== 'anulado'
                        ? h(
                            'a',
                            {
                              className: 'btn btn-success btn-sm',
                              href: buildWhatsAppSaleUrl({ sale, card: firstCard, config, notificationsConfig: notifications }),
                              target: '_blank',
                              rel: 'noopener noreferrer',
                            },
                            'WhatsApp'
                          )
                        : null,
                      !simplifiedSellerMode && sale.status !== 'anulado' && hasCapability(currentUser, 'editSales', state.roles)
                        ? h('button', { type: 'button', className: 'btn btn-sm', onClick: () => openEditSaleDialog(sale) }, 'Editar')
                        : null,
                      !simplifiedSellerMode && sale.status === 'reservado'
                        ? h('button', { type: 'button', className: 'btn btn-blue-2d btn-sm', onClick: () => actions.updateSaleStatus(sale.id, 'pagado') }, 'Marcar pagado')
                        : null,
                      !simplifiedSellerMode && sale.status === 'anulado' && (currentUser?.role === 'superadmin' || currentUser?.role === 'admin')
                        ? h('button', { type: 'button', className: 'btn btn-sm', onClick: () => actions.updateSaleStatus(sale.id, 'reservado', { reason: 'Reactivada por Super Admin' }) }, 'Reactivar')
                        : null,
                      !simplifiedSellerMode && sale.status !== 'anulado' && hasCapability(currentUser, 'voidSales', state.roles)
                        ? h(
                            'button',
                            {
                              type: 'button',
                              className: 'btn btn-sm',
                              onClick: () => {
                                const reasonInput = h('input', { id: 'cancel-reason-input', className: 'input', required: true, placeholder: 'Ej: error de digitación / devolución autorizada' });
                                const authInput = h('input', { id: 'cancel-auth-input', className: 'input', required: true, value: currentUser ? `${currentUser.name} (${currentUser.username})` : '', placeholder: 'Nombre de quien autoriza (ej. Tesorera)' });
                                openAppDialog({
                                  title: `Anular venta ${sale.id} (Auditable)`,
                                  bodyNodes: [
                                    h('div', { className: 'notice is-warning' }, 'Por control anti-fraude, ninguna venta se borra del historial. Debe registrarse el motivo y quién autoriza la anulación.'),
                                    h('div', { className: 'field' }, h('label', { for: 'cancel-reason-input' }, 'Motivo de anulación *'), reasonInput),
                                    h('div', { className: 'field' }, h('label', { for: 'cancel-auth-input' }, 'Autorizado por *'), authInput),
                                  ],
                                  footerButtons: [
                                    h('button', { type: 'button', className: 'btn', onClick: () => document.getElementById('app-dialog').close() }, 'Cancelar'),
                                    h(
                                      'button',
                                      {
                                        type: 'button',
                                        className: 'btn btn-danger',
                                        onClick: () => {
                                          if (!reasonInput.value.trim() || !authInput.value.trim()) {
                                            showToast('Debes escribir el motivo y quién autoriza.', 'warning');
                                            return;
                                          }
                                          document.getElementById('app-dialog').close();
                                          actions.updateSaleStatus(sale.id, 'anulado', {
                                            cancelReason: reasonInput.value.trim(),
                                            cancelledBy: authInput.value.trim(),
                                          });
                                        },
                                      },
                                      'Confirmar anulación'
                                    ),
                                  ],
                                });
                              },
                            },
                            'Anular'
                          )
                        : null
                    )
                  )
                );
              })
            )
          )
        );

  const salesListCard = h(
    'section',
    { className: 'card' },
    h(
      'div',
      { className: 'card-header' },
      h('h2', {}, `Registro de cartones vendidos (${sales.length})`),
      h('span', { className: 'badge badge-neutral' }, `Total cartones: ${sales.filter((s) => s.status !== 'anulado').reduce((a, s) => a + s.cards.length, 0)}`)
    ),
    salesContent
  );

  const courseStatsMap = new Map();
  for (const s of sales) {
    if (s.status === 'anulado' || !s.course) continue;
    const key = s.course.trim();
    courseStatsMap.set(key, (courseStatsMap.get(key) || 0) + (s.cards?.length || 0));
  }
  const courseRanking = [...courseStatsMap.entries()].sort((a, b) => b[1] - a[1]);
  const rankingCard =
    courseRanking.length > 0
      ? h(
          'section',
          { className: 'card no-print' },
          h('div', { className: 'card-header' }, h('h2', {}, 'Participación voluntaria por curso'), h('span', { className: 'badge badge-neutral' }, `${courseRanking.length} curso(s) activos`)),
          h(
            'div',
            { style: 'display:flex;flex-wrap:wrap;gap:0.5rem;' },
            courseRanking.map(([courseName, count], idx) =>
              h('span', { className: `badge ${idx === 0 ? 'badge-success' : 'badge-blue'}` }, `${idx + 1}.º ${courseName}: ${count} tabla(s)`)
            )
          )
        )
      : null;

  if (simplifiedSellerMode) {
    return h('div', { className: 'view-stack' }, formCard, salesListCard);
  }
  return h('div', { className: 'view-stack' }, formCard, rankingCard, gatewaysCard, salesListCard);
}
