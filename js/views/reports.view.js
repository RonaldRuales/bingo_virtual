import { getRoleDefinition, hasCapability } from '../../services/auth.service.js';
import { ACCUMULATED_POLICIES, computeLiveViability, computeReportSealSha256 } from '../../services/finance.service.js';
import { formatDateTime, formatMoney, h, openAppDialog, showToast } from '../ui-helpers.js';
import { computeSellerSummary } from './sellers.view.js';

const REPORT_TYPE_LABELS = {
  pre_sorteo: 'Informe Pre-Sorteo (Viabilidad de Premios)',
  cierre_final: 'Acta de Cierre Final y Ganadores',
  arqueo_vendedores: 'Informe de Arqueo, Vendedores y Comisiones',
  auditoria_forense: 'Informe de Auditoría Forense de Accesos',
};

function buildReportPrintCard(report, config, brandRoles) {
  const sym = config.brand?.currencySymbol || '$';
  const snap = report.snapshot || {};
  const logoUrl = snap.brand?.logoUrl || config.brand?.logoUrl || '';
  const orgLogoUrl = snap.brand?.organizerLogoUrl || config.brand?.organizerLogoUrl || '';
  const v = snap.viability || {};
  const sellerRows = snap.sellersSummary || [];
  const winners = snap.winners || [];
  const logs = snap.auditSample || [];
  const roleLabel = getRoleDefinition(report.issuedByRole, brandRoles)?.label || report.issuedByRole;

  return h(
    'article',
    {
      className: 'official-report-sheet',
      style: 'border:2px solid var(--color-primary);border-radius:10px;padding:1.25rem;background:#fff;color:#111827;display:flex;flex-direction:column;gap:0.9rem;',
    },
    // Encabezado con ambos logos y sello inmodificable
    h(
      'header',
      { style: 'display:flex;justify-content:space-between;align-items:center;gap:1rem;flex-wrap:wrap;padding-bottom:0.75rem;border-bottom:2px solid var(--color-primary);' },
      h(
        'div',
        { style: 'display:flex;align-items:center;gap:0.75rem;' },
        logoUrl ? h('img', { src: logoUrl, alt: snap.brand?.name || 'Logo institucional', width: 58, height: 58, style: 'object-fit:contain;border:1px solid #cbd5e1;border-radius:6px;padding:2px;background:#fff;' }) : null,
        orgLogoUrl ? h('img', { src: orgLogoUrl, alt: snap.brand?.organizer || 'Logo organizador', width: 54, height: 54, style: 'object-fit:contain;border:1px solid #cbd5e1;border-radius:6px;padding:2px;background:#fff;' }) : null,
        h(
          'div',
          {},
          h('strong', { style: 'font-size:1.05rem;display:block;color:#1B2A59;' }, snap.brand?.name || config.brand?.name),
          h('div', { style: 'font-size:0.84rem;color:#334155;' }, snap.brand?.organizer || config.brand?.organizer),
          h('div', { style: 'font-size:0.78rem;color:#64748b;' }, `${snap.brand?.city || ''} • Sala ${snap.roomCode || ''} • Período 2026–2027`)
        )
      ),
      h(
        'div',
        { style: 'text-align:right;font-size:0.8rem;' },
        h('div', { style: 'font-weight:900;color:#B91C1C;letter-spacing:0.04em;' }, `FOLIO ${report.id}`),
        h('div', { style: 'font-weight:700;' }, REPORT_TYPE_LABELS[report.type] || report.type),
        h('div', { style: 'color:#475569;' }, `Emitido: ${formatDateTime(report.issuedAt)}`),
        h('div', { style: 'color:#475569;' }, `Por: ${report.issuedByName} (${report.issuedByUsername} • ${roleLabel})`)
      )
    ),
    h(
      'div',
      { style: 'padding:0.45rem 0.7rem;background:#F1F5F9;border-left:4px solid #1B2A59;font-size:0.76rem;color:#1e293b;' },
      `DOCUMENTO OFICIAL INMODIFICABLE • Sello criptográfico SHA-256: `,
      h('code', { style: 'word-break:break-all;font-size:0.72rem;' }, report.sha256)
    ),
    // Resumen financiero y viabilidad
    h(
      'div',
      { className: 'stats-grid', style: 'grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:0.65rem;' },
      [
        ['Tablas pagadas', `${v.paidOfficialCards || 0} of. (+${v.paidBonusCards || 0} BONUS)`],
        ['Ingreso bruto', formatMoney(v.grossPaid || 0, sym)],
        ['Comisiones', formatMoney(v.commissionsPaid || 0, sym)],
        ['Neto disponible', formatMoney(v.totalAvailableFunds || 0, sym)],
        ['Pozo premios', `${formatMoney(v.effectivePrizePool || 0, sym)}${v.carryAmount > 0 ? ` (incl. acum. ${formatMoney(v.carryAmount, sym)})` : ''}`],
        [v.netProfit >= 0 ? 'Ganancia neta Comité' : 'Faltante para premios', formatMoney(v.netProfit >= 0 ? v.netProfit : v.shortfall, sym)],
      ].map(([lbl, val]) =>
        h('div', { style: 'border:1px solid #cbd5e1;border-radius:6px;padding:0.45rem 0.6rem;background:#F8FAFC;' },
          h('div', { style: 'font-size:0.72rem;color:#475569;text-transform:uppercase;font-weight:700;' }, lbl),
          h('div', { style: 'font-size:0.95rem;font-weight:900;color:#0f172a;' }, String(val))
        )
      )
    ),
    h(
      'div',
      { style: `padding:0.55rem 0.75rem;border-radius:6px;font-size:0.84rem;border:1px solid ${v.status === 'viable' ? '#059669' : '#d97706'};background:${v.status === 'viable' ? '#ECFDF5' : '#FFFBEB'};color:${v.status === 'viable' ? '#065F46' : '#92400E'};` },
      h('strong', {}, v.headline || ''),
      h('div', { style: 'margin-top:0.2rem;' }, v.recommendation || '')
    ),
    // Detalle por vendedores si aplica
    sellerRows.length > 0 && (report.type === 'arqueo_vendedores' || report.type === 'cierre_final' || report.type === 'pre_sorteo')
      ? h(
          'div',
          {},
          h('h3', { style: 'font-size:0.92rem;margin:0 0 0.35rem;color:#1B2A59;' }, `Resumen por Vendedor / Local (${sellerRows.length})`),
          h('table', { className: 'data-table', style: 'font-size:0.78rem;' },
            h('thead', {}, h('tr', {}, h('th', {}, 'Responsable'), h('th', {}, 'Pagadas'), h('th', {}, 'Bruto'), h('th', {}, 'Comisión'), h('th', {}, 'Neto esp.'), h('th', {}, 'Entregado'), h('th', {}, 'Saldo'))),
            h('tbody', {}, sellerRows.map((sr) =>
              h('tr', {},
                h('td', {}, `${sr.name} (${sr.course || sr.role})`),
                h('td', {}, String(sr.paidCards)),
                h('td', {}, formatMoney(sr.grossAmount, sym)),
                h('td', {}, `${sr.commissionPct}% (${formatMoney(sr.commissionAmount, sym)})`),
                h('td', {}, formatMoney(sr.expectedAmount, sym)),
                h('td', {}, formatMoney(sr.deliveredAmount, sym)),
                h('td', {}, formatMoney(sr.balance, sym))
              )
            ))
          )
        )
      : null,
    // Ganadores si es cierre final
    report.type === 'cierre_final'
      ? h(
          'div',
          {},
          h('h3', { style: 'font-size:0.92rem;margin:0 0 0.35rem;color:#1B2A59;' }, `Ganadores Registrados (${winners.length})`),
          winners.length === 0
            ? h('p', { style: 'font-size:0.82rem;color:#475569;margin:0;' }, 'No se registraron ganadores en esta sesión (ej. partida declarada acumulada o pendiente de juego).')
            : h('table', { className: 'data-table', style: 'font-size:0.78rem;' },
                h('thead', {}, h('tr', {}, h('th', {}, 'Ronda'), h('th', {}, 'Cartón'), h('th', {}, 'Ganador'), h('th', {}, 'Premio'), h('th', {}, 'Hora'))),
                h('tbody', {}, winners.map((w) =>
                  h('tr', {},
                    h('td', {}, w.roundLabel || w.patternName),
                    h('td', {}, w.cardCode),
                    h('td', {}, w.buyerName),
                    h('td', {}, formatMoney(w.prizeShare || 0, sym)),
                    h('td', {}, formatDateTime(w.verifiedAt))
                  )
                ))
              )
        )
      : null,
    // Auditoría si aplica
    report.type === 'auditoria_forense'
      ? h(
          'div',
          {},
          h('h3', { style: 'font-size:0.92rem;margin:0 0 0.35rem;color:#1B2A59;' }, `Eventos de Auditoría (${logs.length} más recientes)`),
          h('table', { className: 'data-table', style: 'font-size:0.74rem;' },
            h('thead', {}, h('tr', {}, h('th', {}, 'Fecha/Hora'), h('th', {}, 'Usuario (Rol)'), h('th', {}, 'Menú'), h('th', {}, 'Acción'), h('th', {}, 'Detalle'))),
            h('tbody', {}, logs.slice(0, 40).map((l) =>
              h('tr', {},
                h('td', { style: 'white-space:nowrap;' }, formatDateTime(l.at)),
                h('td', {}, `${l.username} (${l.userRole})`),
                h('td', {}, l.menu),
                h('td', {}, l.action),
                h('td', {}, l.detail)
              )
            ))
          )
        )
      : null,
    // Firmas de transparencia
    h(
      'footer',
      { style: 'display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:1.25rem;margin-top:0.75rem;padding-top:1.1rem;' },
      ['Emitió / Responsable', 'Presidente del Comité', 'Tesorero/a del Comité', 'Vocal / Veedor'].map((sig) =>
        h('div', { style: 'text-align:center;font-size:0.76rem;color:#334155;' },
          h('div', { style: 'border-top:1px solid #334155;padding-top:0.25rem;font-weight:700;' }, sig),
          h('div', { style: 'color:#64748b;' }, 'Firma y nombre')
        )
      )
    )
  );
}

export function renderReportsView({ state, actions, runtime }) {
  const { config, session, sellers = [], sales = [], settlements = [], roles = [], reports = [] } = state;
  const sym = config.brand?.currencySymbol || '$';
  const user = runtime.currentUser;
  const canIssue = hasCapability(user, 'issueReports', roles);
  const canAccumulate = hasCapability(user, 'manageAccumulated', roles);
  const viability = computeLiveViability(state);
  const acc = session.accumulated || { active: false, weekCount: 1, carryAmount: 0, policy: 'tope_2x_seguro', sponsorFund: 0 };

  // --- 1. Semáforo de Viabilidad y Regla de Acumulado Seguro ---
  const policySelect = h(
    'select',
    { id: 'acc-policy', className: 'select', disabled: !canAccumulate },
    Object.values(ACCUMULATED_POLICIES).map((p) =>
      h('option', { value: p.id, selected: acc.policy === p.id }, p.label)
    )
  );
  const sponsorInput = h('input', {
    id: 'acc-sponsor',
    className: 'input',
    type: 'number',
    min: '0',
    step: '1',
    value: String(Number(acc.sponsorFund) || 0),
    disabled: !canAccumulate,
  });

  const openDeclareAccumulatedModal = () => {
    const modeSelect = h(
      'select',
      { id: 'dec-acc-mode', className: 'select' },
      h('option', { value: 'duplicar_con_tope' }, `Duplicar / Acumular pozo → ${formatMoney(viability.basePrizePool + viability.nextCarryIfAccumulated, sym)}${viability.hitCap2x ? ' (Tope seguro 2× aplicado)' : ''}`),
      h('option', { value: 'reparto_70_30' }, `Reparto seguro 70/30 este viernes (${formatMoney(viability.proportionalPrizePool, sym)} premios / ${formatMoney(viability.proportionalCommitteeNet, sym)} Comité)`),
      h('option', { value: 'duplicar_forzado' }, `Forzar +${formatMoney(viability.basePrizePool, sym)} (pozo ${formatMoney(viability.effectivePrizePool + viability.basePrizePool, sym)} — requiere auspiciantes)`)
    );
    const noteInput = h('input', { id: 'dec-acc-note', className: 'input', required: true, placeholder: 'Ej: Semana 1 no alcanzó $200, se acumula al próximo viernes' });
    openAppDialog({
      title: 'Declarar Acumulado / Aplicar Regla de Pozo Seguro',
      bodyNodes: [
        h('div', { className: 'notice is-warning', style: 'font-size:0.86rem;' },
          `Situación actual: Ingreso neto ${formatMoney(viability.totalAvailableFunds, sym)} vs. Pozo ${formatMoney(viability.effectivePrizePool, sym)} (faltan ${formatMoney(viability.shortfall, sym)}).`
        ),
        h('div', { className: 'notice', style: 'font-size:0.82rem;' },
          '¿Qué pasa si en la 2.ª semana tampoco se alcanza el doble ($400)? Con el Tope Seguro 2× el pozo NO sube indefinidamente ($600/$800); lo recaudado en Semana 2 se suma hasta completar $400 o se aplica reparto 70/30 (cero pérdida para el Comité).'
        ),
        h('div', { className: 'field' }, h('label', { for: 'dec-acc-mode' }, 'Decisión aprobada por el Comité *'), modeSelect),
        h('div', { className: 'field' }, h('label', { for: 'dec-acc-note' }, 'Observación / Acta *'), noteInput),
      ],
      footerButtons: [
        h('button', { type: 'button', className: 'btn', onClick: () => document.getElementById('app-dialog').close() }, 'Cancelar'),
        h('button', {
          type: 'button',
          className: 'btn btn-danger',
          onClick: () => {
            if (!noteInput.value.trim()) {
              showToast('Escribe el motivo/acta.', 'warning');
              return;
            }
            document.getElementById('app-dialog').close();
            actions.declareAccumulatedRound({ mode: modeSelect.value, note: noteInput.value.trim() });
          },
        }, 'Registrar decisión auditada'),
      ],
    });
  };

  const viabilityCard = h(
    'section',
    { className: 'card no-print' },
    h(
      'div',
      { className: 'card-header' },
      h('h1', { style: 'font-size:1.35rem;' }, 'Informes Oficiales Sellados y Control de Acumulado'),
      h('span', { className: `badge ${viability.status === 'viable' ? 'badge-success' : viability.status === 'parcial_reservas' ? 'badge-warning' : 'badge-danger'}` },
        viability.status === 'viable' ? 'VIABLE — GANANCIA NETA' : viability.status === 'parcial_reservas' ? 'FALTAN RESERVAS' : 'RECOMENDADO: ACUMULADO'
      )
    ),
    h(
      'div',
      { className: `notice ${viability.status === 'viable' ? 'is-success' : viability.status === 'parcial_reservas' ? 'is-warning' : 'is-danger'}`, style: 'margin-bottom:0.85rem;' },
      h('strong', {}, viability.headline),
      h('div', { style: 'font-size:0.88rem;margin-top:0.2rem;' }, viability.recommendation)
    ),
    h(
      'div',
      { className: 'stats-grid', style: 'margin-bottom:0.85rem;' },
      h('div', { className: 'stat-card is-blue' }, h('span', { className: 'stat-label' }, 'Neto real + auspiciantes'), h('span', { className: 'stat-value' }, formatMoney(viability.totalAvailableFunds, sym)), h('span', { className: 'stat-hint' }, `Bruto ${formatMoney(viability.grossPaid, sym)} − Com. ${formatMoney(viability.commissionsPaid, sym)} + Ausp. ${formatMoney(viability.sponsorFund, sym)}`)),
      h('div', { className: 'stat-card' }, h('span', { className: 'stat-label' }, `Pozo activo (Semana ${viability.weekCount})`), h('span', { className: 'stat-value' }, formatMoney(viability.effectivePrizePool, sym)), h('span', { className: 'stat-hint' }, `Base ${formatMoney(viability.basePrizePool, sym)} + Acumulado ${formatMoney(viability.carryAmount, sym)}`)),
      h('div', { className: `stat-card ${viability.netProfit >= 0 ? 'is-green' : 'is-gold'}` }, h('span', { className: 'stat-label' }, viability.netProfit >= 0 ? 'Ganancia neta Comité' : 'Faltante actual'), h('span', { className: 'stat-value' }, formatMoney(viability.netProfit >= 0 ? viability.netProfit : viability.shortfall, sym)), h('span', { className: 'stat-hint' }, `Cobertura: ${viability.coveragePct}% • Reservas: ${formatMoney(viability.reservedGross, sym)}`)),
      h('div', { className: 'stat-card' }, h('span', { className: 'stat-label' }, 'Respaldo 70/30 si 2.ª sem.'), h('span', { className: 'stat-value' }, formatMoney(viability.proportionalPrizePool, sym)), h('span', { className: 'stat-hint' }, `Premios 70% • Comité 30% (${formatMoney(viability.proportionalCommitteeNet, sym)})`))
    ),
    h(
      'div',
      { className: 'form-grid', style: 'align-items:end;' },
      h('div', { className: 'field' }, h('label', { for: 'acc-policy' }, 'Regla de Acumulado (si no alcanza para premios)'), policySelect),
      h('div', { className: 'field' }, h('label', { for: 'acc-sponsor' }, 'Fondo de auspiciantes confirmado (USD)'), sponsorInput),
      canAccumulate
        ? h('div', { style: 'display:flex;gap:0.45rem;flex-wrap:wrap;' },
            h('button', { type: 'button', className: 'btn btn-sm btn-blue-2d', onClick: () => actions.updateAccumulatedConfig({ policy: policySelect.value, sponsorFund: Number(sponsorInput.value) || 0 }) }, 'Guardar regla'),
            h('button', { type: 'button', className: 'btn btn-sm btn-danger', onClick: openDeclareAccumulatedModal }, 'Declarar Acumulado'),
            viability.carryAmount > 0
              ? h('button', { type: 'button', className: 'btn btn-sm', onClick: () => actions.resetAccumulatedPool() }, 'Cerrar / Reiniciar a base')
              : null
          )
        : null
    )
  );

  // --- 2. Emisión de Informes Oficiales Sellados (SHA-256) ---
  const reportTypeSelect = h(
    'select',
    { id: 'rep-type', className: 'select' },
    Object.entries(REPORT_TYPE_LABELS).map(([k, lbl]) => h('option', { value: k }, lbl))
  );
  const reportNoteInput = h('input', { id: 'rep-note', className: 'input', placeholder: 'Nota u observación oficial (opcional)' });

  const emitCard = h(
    'section',
    { className: 'card no-print' },
    h(
      'div',
      { className: 'card-header' },
      h('h2', {}, 'Emitir Informe Oficial Inmodificable (con Logos y Sello SHA-256)'),
      h('span', { className: 'badge badge-blue' }, 'Append-only • Sin editar ni borrar')
    ),
    !canIssue
      ? h('p', { style: 'color:var(--color-text-muted);' }, 'Tu rol actual puede consultar informes emitidos, pero no generar nuevos.')
      : h(
          'div',
          { style: 'display:flex;gap:0.75rem;flex-wrap:wrap;align-items:end;' },
          h('div', { className: 'field', style: 'min-width:290px;flex:1;' }, h('label', { for: 'rep-type' }, 'Tipo de informe'), reportTypeSelect),
          h('div', { className: 'field', style: 'min-width:240px;flex:1;' }, h('label', { for: 'rep-note' }, 'Observación'), reportNoteInput),
          h('button', {
            type: 'button',
            className: 'btn btn-blue-2d',
            onClick: () => actions.issueOfficialReport({ type: reportTypeSelect.value, note: reportNoteInput.value.trim() }),
          }, 'Emitir y Sellar Informe')
        )
  );

  // --- 3. Historial de informes sellados ---
  const selectedReport = runtime.activeReportId
    ? reports.find((r) => r.id === runtime.activeReportId)
    : reports[0] || null;

  const listCard = h(
    'section',
    { className: 'card no-print' },
    h('div', { className: 'card-header' }, h('h2', {}, `Informes Emitidos e Inmodificables (${reports.length})`)),
    reports.length === 0
      ? h('p', { style: 'color:var(--color-text-muted);' }, 'Aún no se han emitido informes oficiales. Genera un Informe Pre-Sorteo antes de empezar o un Acta de Cierre Final al terminar el bingo.')
      : h(
          'div',
          { className: 'table-wrap' },
          h(
            'table',
            { className: 'data-table' },
            h('thead', {}, h('tr', {}, h('th', {}, 'Folio / Fecha'), h('th', {}, 'Tipo'), h('th', {}, 'Emitido por'), h('th', {}, 'Huella SHA-256'), h('th', {}, 'Acciones'))),
            h('tbody', {}, reports.map((r) =>
              h('tr', {},
                h('td', {}, h('strong', {}, r.id), h('div', { style: 'font-size:0.78rem;color:var(--color-text-muted);' }, formatDateTime(r.issuedAt))),
                h('td', {}, REPORT_TYPE_LABELS[r.type] || r.type),
                h('td', {}, `${r.issuedByName} (${r.issuedByUsername})`),
                h('td', {}, h('code', { style: 'font-size:0.74rem;' }, `${String(r.sha256 || '').slice(0, 14)}…`)),
                h('td', {},
                  h('div', { style: 'display:flex;gap:0.35rem;flex-wrap:wrap;' },
                    h('button', { type: 'button', className: 'btn btn-sm btn-primary', onClick: () => actions.selectReport(r.id) }, 'Ver / Imprimir'),
                    h('button', {
                      type: 'button',
                      className: 'btn btn-sm btn-success',
                      onClick: async () => {
                        const recomputed = await computeReportSealSha256(r.snapshot);
                        const ok = recomputed === r.sha256;
                        actions.auditReportVerification(r.id, ok);
                        openAppDialog({
                          title: ok ? `Integridad verificada — ${r.id}` : `¡ALERTA! Posible alteración — ${r.id}`,
                          bodyNodes: [
                            h('div', { className: `notice ${ok ? 'is-success' : 'is-danger'}` },
                              ok
                                ? 'El sello criptográfico SHA-256 COINCIDE exactamente. Este informe NO ha sido modificado desde su emisión.'
                                : 'El contenido actual del informe NO coincide con el sello SHA-256 original.'
                            ),
                            h('div', { style: 'font-size:0.78rem;word-break:break-all;' }, h('strong', {}, 'Sello original: '), h('code', {}, r.sha256)),
                            h('div', { style: 'font-size:0.78rem;word-break:break-all;' }, h('strong', {}, 'Sello recalculado: '), h('code', {}, recomputed)),
                          ],
                        });
                      },
                    }, 'Verificar SHA-256')
                  )
                )
              )
            ))
          )
        )
  );

  const previewCard = selectedReport
    ? h(
        'section',
        { className: 'card' },
        h(
          'div',
          { className: 'card-header no-print' },
          h('h2', {}, `Vista Oficial del Informe ${selectedReport.id}`),
          h('button', { type: 'button', className: 'btn btn-blue-2d', onClick: () => window.print() }, 'Imprimir / Guardar PDF')
        ),
        buildReportPrintCard(selectedReport, config, roles)
      )
    : null;

  const historyCard =
    Array.isArray(session.accumulatedHistory) && session.accumulatedHistory.length > 0
      ? h(
          'section',
          { className: 'card no-print' },
          h('div', { className: 'card-header' }, h('h2', {}, `Historial de Acumulados (${session.accumulatedHistory.length})`)),
          h('div', { className: 'table-wrap' },
            h('table', { className: 'data-table' },
              h('thead', {}, h('tr', {}, h('th', {}, 'Fecha'), h('th', {}, 'Semana'), h('th', {}, 'Decisión'), h('th', {}, 'Pozo anterior → nuevo'), h('th', {}, 'Declarado por'), h('th', {}, 'Acta / Motivo'))),
              h('tbody', {}, session.accumulatedHistory.map((item) =>
                h('tr', {},
                  h('td', { style: 'white-space:nowrap;font-size:0.8rem;' }, formatDateTime(item.at)),
                  h('td', {}, `Semana ${item.weekCount}`),
                  h('td', {}, h('span', { className: 'badge badge-warning' }, item.mode)),
                  h('td', {}, `${formatMoney(item.prevPool, sym)} → ${formatMoney(item.newPool, sym)}`),
                  h('td', {}, `${item.declaredByName} (${item.declaredByRole})`),
                  h('td', {}, item.note)
                )
              ))
            )
          )
        )
      : null;

  return h('div', { className: 'view-stack' }, viabilityCard, emitCard, listCard, previewCard, historyCard);
}
