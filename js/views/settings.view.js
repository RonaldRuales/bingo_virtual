import { getPatternsByVariant } from '../../data/patterns.js';
import { TENANT_PRESETS } from '../../data/tenant-presets.js';
import { THEMES } from '../../data/themes.js';
import { clearSessionApiKey, getSessionApiKey, setSessionApiKey, testCloudHealth } from '../../services/cloud-adapter.service.js';
import { exportBrandProfileJson, isSafeImageUrl, processLogoFile } from '../../services/media.service.js';
import { dispatchOperationalNotification, requestBrowserNotificationPermission } from '../../services/notification.service.js';
import { exportBackupJson } from '../../services/storage.service.js';
import { h, renderPatternMini, showToast } from '../ui-helpers.js';
import { renderDictionarySection } from './dictionary-section.js';

export function renderSettingsView({ state, actions, runtime = {} }) {
  const { config, payments, notifications } = state;
  const patterns = getPatternsByVariant(config.game.variant);
  const policy = config.game.winnerPolicy || { mode: 'empates', maxWinnersPerRound: 3, splitPrizeOnTie: true, pauseAutoDrawOnWinner: true };
  const rounds = Array.isArray(config.game.roundSequence) ? config.game.roundSequence : [];

  // --- 1. Identidad, Logos y Marca Blanca (Arrendamiento multi-institución) ---
  const brandName = h('input', { id: 'cfg-brand-name', className: 'input', value: config.brand.name });
  const organizer = h('input', { id: 'cfg-organizer', className: 'input', value: config.brand.organizer, placeholder: 'Ej: Organiza: Comité de Padres de Familia' });
  const city = h('input', { id: 'cfg-city', className: 'input', value: config.brand.city || '', placeholder: 'Ej: Tulcán, Ecuador' });
  const tagline = h('input', { id: 'cfg-tagline', className: 'input', value: config.brand.tagline || '' });
  const websiteUrl = h('input', { id: 'cfg-website', className: 'input', type: 'url', value: config.brand.websiteUrl || '', placeholder: 'https://...' });
  const supportPhone = h('input', { id: 'cfg-phone', className: 'input', value: config.brand.supportPhone || '', placeholder: '593991234567' });
  const supportEmail = h('input', { id: 'cfg-email', className: 'input', type: 'email', value: config.brand.supportEmail || '' });
  const logoUrlInput = h('input', { id: 'cfg-logo-url', className: 'input', value: config.brand.logoUrl || '', placeholder: './assets/images/... o https://...' });
  const orgLogoUrlInput = h('input', { id: 'cfg-org-logo-url', className: 'input', value: config.brand.organizerLogoUrl || '', placeholder: 'Opcional: URL HTTPS o subir imagen' });
  const showLogoOnCards = h('input', { type: 'checkbox', checked: config.brand.showLogoOnCards !== false });
  const showOrgOnCards = h('input', { type: 'checkbox', checked: config.brand.showOrganizerOnCards !== false });
  const themeSelect = h(
    'select',
    { id: 'cfg-theme', className: 'select' },
    THEMES.map((t) => h('option', { value: t.id, selected: config.themeId === t.id }, t.name))
  );

  const logoFileInput = h('input', { id: 'cfg-logo-file', type: 'file', accept: 'image/png,image/jpeg,image/webp', className: 'sr-only' });
  logoFileInput.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const processed = await processLogoFile(file, 320);
      actions.updateConfigPatch({ brand: { logoUrl: processed.dataUrl, logoAlt: `Logo de ${config.brand.name}` } });
      showToast(`Logo principal cargado (${processed.width}×${processed.height} px, ~${processed.approxKb} KB).`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
    e.target.value = '';
  });

  const orgLogoFileInput = h('input', { id: 'cfg-org-logo-file', type: 'file', accept: 'image/png,image/jpeg,image/webp', className: 'sr-only' });
  orgLogoFileInput.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const processed = await processLogoFile(file, 260);
      actions.updateConfigPatch({ brand: { organizerLogoUrl: processed.dataUrl, organizerLogoAlt: `Logo de ${config.brand.organizer}` } });
      showToast(`Logo secundario cargado (${processed.width}×${processed.height} px, ~${processed.approxKb} KB).`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
    e.target.value = '';
  });

  const importProfileInput = h('input', { id: 'cfg-import-profile', type: 'file', accept: 'application/json,.json', className: 'sr-only' });
  importProfileInput.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!parsed || typeof parsed !== 'object' || !parsed.brand) {
        throw new Error('El archivo no tiene el formato de perfil de institución válido.');
      }
      actions.applyImportedBrandProfile(parsed);
    } catch (err) {
      showToast(`No se pudo importar el perfil: ${err.message}`, 'error');
    }
    e.target.value = '';
  });

  const brandCard = h(
    'section',
    { className: 'card' },
    h(
      'div',
      { className: 'card-header' },
      h('h1', { style: 'font-size:1.35rem;' }, 'Identidad, Logos y Marca Blanca (Arrendamiento)'),
      h('span', { className: 'badge badge-blue' }, 'Multi-institución')
    ),
    h(
      'div',
      { style: 'display:flex;gap:0.5rem;flex-wrap:wrap;margin-bottom:1rem;align-items:center;' },
      h('strong', { style: 'font-size:0.88rem;' }, 'Perfiles rápidos:'),
      TENANT_PRESETS.map((preset) =>
        h(
          'button',
          {
            type: 'button',
            className: 'btn btn-sm',
            onClick: () => actions.applyTenantPreset(preset),
          },
          preset.label
        )
      ),
      h('button', { type: 'button', className: 'btn btn-sm btn-blue-2d', onClick: () => exportBrandProfileJson(state) }, 'Exportar perfil (.json)'),
      h('label', { for: 'cfg-import-profile', className: 'btn btn-sm', style: 'cursor:pointer;' }, 'Importar perfil (.json)'),
      importProfileInput
    ),
    h(
      'div',
      { style: 'display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:1rem;margin-bottom:1rem;' },
      h(
        'div',
        { style: 'display:flex;gap:0.85rem;align-items:center;border:1px solid var(--color-border);border-radius:var(--radius-md);padding:0.75rem;' },
        h(
          'div',
          { className: 'logo-preview-box' },
          config.brand.logoUrl ? h('img', { src: config.brand.logoUrl, alt: 'Vista previa del logo principal' }) : 'Sin logo'
        ),
        h(
          'div',
          { style: 'display:flex;flex-direction:column;gap:0.4rem;' },
          h('strong', { style: 'font-size:0.9rem;' }, 'Logo principal (Institución)'),
          h('div', { style: 'display:flex;gap:0.4rem;flex-wrap:wrap;' },
            h('label', { for: 'cfg-logo-file', className: 'btn btn-blue-2d btn-sm', style: 'cursor:pointer;' }, 'Subir imagen'),
            logoFileInput,
            config.brand.logoUrl
              ? h('button', { type: 'button', className: 'btn btn-sm', onClick: () => actions.updateConfigPatch({ brand: { logoUrl: '' } }) }, 'Quitar')
              : null
          ),
          h('small', { style: 'color:var(--color-text-muted);font-size:0.75rem;' }, 'PNG, JPG o WebP (se optimiza automáticamente).')
        )
      ),
      h(
        'div',
        { style: 'display:flex;gap:0.85rem;align-items:center;border:1px solid var(--color-border);border-radius:var(--radius-md);padding:0.75rem;' },
        h(
          'div',
          { className: 'logo-preview-box' },
          config.brand.organizerLogoUrl ? h('img', { src: config.brand.organizerLogoUrl, alt: 'Vista previa del logo secundario' }) : 'Opcional'
        ),
        h(
          'div',
          { style: 'display:flex;flex-direction:column;gap:0.4rem;' },
          h('strong', { style: 'font-size:0.9rem;' }, 'Logo secundario (Organizador)'),
          h('div', { style: 'display:flex;gap:0.4rem;flex-wrap:wrap;' },
            h('label', { for: 'cfg-org-logo-file', className: 'btn btn-sm', style: 'cursor:pointer;' }, 'Subir imagen'),
            orgLogoFileInput,
            config.brand.organizerLogoUrl
              ? h('button', { type: 'button', className: 'btn btn-sm', onClick: () => actions.updateConfigPatch({ brand: { organizerLogoUrl: '' } }) }, 'Quitar')
              : null
          ),
          h('small', { style: 'color:var(--color-text-muted);font-size:0.75rem;' }, 'Ej. sello del Comité de Padres o auspiciante.')
        )
      )
    ),
    h(
      'form',
      {
        onSubmit: (evt) => {
          evt.preventDefault();
          const safeMain = logoUrlInput.value.trim();
          const safeOrg = orgLogoUrlInput.value.trim();
          if (safeMain && !isSafeImageUrl(safeMain)) {
            showToast('La URL del logo principal debe ser HTTPS, ruta local (./) o imagen cargada.', 'warning');
            return;
          }
          if (safeOrg && !isSafeImageUrl(safeOrg)) {
            showToast('La URL del logo secundario debe ser HTTPS o imagen cargada.', 'warning');
            return;
          }
          actions.updateConfigPatch({
            brand: {
              name: brandName.value.trim() || 'Bingo Virtual Pro',
              organizer: organizer.value.trim(),
              city: city.value.trim(),
              tagline: tagline.value.trim(),
              websiteUrl: websiteUrl.value.trim(),
              supportPhone: supportPhone.value.trim(),
              supportEmail: supportEmail.value.trim(),
              logoUrl: safeMain,
              organizerLogoUrl: safeOrg,
              showLogoOnCards: showLogoOnCards.checked,
              showOrganizerOnCards: showOrgOnCards.checked,
            },
            themeId: themeSelect.value,
          });
          showToast('Identidad visual y marca blanca guardadas.', 'success');
        },
        style: 'display:flex;flex-direction:column;gap:1rem;',
      },
      h(
        'div',
        { className: 'form-grid' },
        h('div', { className: 'field' }, h('label', { for: 'cfg-brand-name' }, 'Nombre de la institución / evento'), brandName),
        h('div', { className: 'field' }, h('label', { for: 'cfg-organizer' }, 'Organizador / Comité'), organizer),
        h('div', { className: 'field' }, h('label', { for: 'cfg-city' }, 'Ciudad y país'), city),
        h('div', { className: 'field' }, h('label', { for: 'cfg-theme' }, 'Tema visual'), themeSelect),
        h('div', { className: 'field' }, h('label', { for: 'cfg-tagline' }, 'Descripción o lema'), tagline),
        h('div', { className: 'field' }, h('label', { for: 'cfg-website' }, 'Sitio web oficial'), websiteUrl),
        h('div', { className: 'field' }, h('label', { for: 'cfg-phone' }, 'WhatsApp oficial'), supportPhone),
        h('div', { className: 'field' }, h('label', { for: 'cfg-email' }, 'Correo oficial'), supportEmail),
        h('div', { className: 'field' }, h('label', { for: 'cfg-logo-url' }, 'URL / ruta logo principal'), logoUrlInput),
        h('div', { className: 'field' }, h('label', { for: 'cfg-org-logo-url' }, 'URL / ruta logo organizador'), orgLogoUrlInput)
      ),
      h(
        'div',
        { style: 'display:flex;gap:1.25rem;flex-wrap:wrap;' },
        h('label', { className: 'checkbox-row' }, showLogoOnCards, 'Mostrar logo en cada cartón'),
        h('label', { className: 'checkbox-row' }, showOrgOnCards, 'Mostrar organizador en cada cartón')
      ),
      h('div', {}, h('button', { type: 'submit', className: 'btn btn-blue-2d' }, 'Guardar identidad y tema'))
    )
  );

  // --- 2. Reglas de Ganadores y Juego ---
  const variantSelect = h(
    'select',
    { id: 'cfg-variant', className: 'select' },
    h('option', { value: '75', selected: config.game.variant === '75' }, '75 bolas (5×5 B-I-N-G-O)'),
    h('option', { value: '90', selected: config.game.variant === '90' }, '90 bolas (3×9 clásico)')
  );
  const cardPrice = h('input', { id: 'cfg-price', className: 'input', type: 'number', step: '0.25', min: '0', value: String(config.game.cardPrice) });
  const maxTotalCardsInput = h('input', { id: 'cfg-max-total-cards', className: 'input', type: 'number', min: '0', max: '50000', value: String(config.game.maxTotalCards ?? 700) });
  const totalCoursesInput = h('input', { id: 'cfg-total-courses', className: 'input', type: 'number', min: '1', max: '200', value: String(config.game.totalCourses ?? 26) });
  const cardPrefix = h('input', { id: 'cfg-prefix', className: 'input', maxLength: '6', value: config.game.cardPrefix });
  const autoSec = h('input', { id: 'cfg-autosec', className: 'input', type: 'number', min: '2', max: '30', value: String(config.game.autoDrawIntervalSec) });
  const promoEnabled = h('input', { type: 'checkbox', checked: Boolean(config.game.bundlePromo?.enabled) });
  const promoQty = h('input', { id: 'cfg-promo-qty', className: 'input', type: 'number', min: '2', max: '20', value: String(config.game.bundlePromo?.quantity || 3) });
  const promoTotal = h('input', { id: 'cfg-promo-total', className: 'input', type: 'number', step: '0.25', min: '0', value: String(config.game.bundlePromo?.totalPrice || 5) });
  const freeCenter = h('input', { type: 'checkbox', checked: Boolean(config.game.freeCenter) });

  const winnerMode = h(
    'select',
    { id: 'cfg-winner-mode', className: 'select' },
    h('option', { value: 'unico', selected: policy.mode === 'unico' }, 'Solo 1 ganador por ronda (bloquea al primero)'),
    h('option', { value: 'empates', selected: policy.mode === 'empates' }, 'Permitir empates en la misma bolilla'),
    h('option', { value: 'puestos', selected: policy.mode === 'puestos' }, 'Varios puestos (1.º, 2.º, 3.º premio…)')
  );
  const maxWinners = h('input', { id: 'cfg-max-winners', className: 'input', type: 'number', min: '1', max: '20', value: String(policy.maxWinnersPerRound || 3) });
  const splitTie = h('input', { type: 'checkbox', checked: policy.splitPrizeOnTie !== false });
  const pauseOnWinner = h('input', { type: 'checkbox', checked: policy.pauseAutoDrawOnWinner !== false });

  const rulesCard = h(
    'section',
    { className: 'card' },
    h('div', { className: 'card-header' }, h('h2', {}, 'Reglas de juego, precios y política de ganadores'), h('span', { className: 'badge badge-success' }, '100% configurable')),
    h(
      'form',
      {
        onSubmit: (evt) => {
          evt.preventDefault();
          const nextVariant = variantSelect.value;
          const prevVariant = config.game.variant;
          const nextPromoQty = Math.max(2, Number(promoQty.value) || 3);
          const nextPromoPrice = Math.max(0, Number(promoTotal.value) || 0);
          actions.updateConfigPatch(
            {
              game: {
                variant: nextVariant,
                freeCenter: freeCenter.checked,
                cardPrice: Math.max(0, Number(cardPrice.value) || 0),
                maxTotalCards: Math.max(0, Math.floor(Number(maxTotalCardsInput.value) || 0)),
                totalCourses: Math.max(1, Math.floor(Number(totalCoursesInput.value) || 26)),
                cardPrefix: cardPrefix.value.trim().toUpperCase() || 'BNG',
                autoDrawIntervalSec: Math.min(30, Math.max(2, Number(autoSec.value) || 5)),
                activePatternId: nextVariant !== prevVariant ? (nextVariant === '90' ? 'linea-90' : 'quina-linea') : config.game.activePatternId,
                bundlePromo: {
                  enabled: promoEnabled.checked,
                  quantity: nextPromoQty,
                  totalPrice: nextPromoPrice,
                  label: `Promoción ${nextPromoQty} cartones por ${config.brand.currencySymbol}${nextPromoPrice.toFixed(2)}`,
                },
                winnerPolicy: {
                  mode: winnerMode.value,
                  maxWinnersPerRound: Math.max(1, Math.min(20, Number(maxWinners.value) || 3)),
                  splitPrizeOnTie: splitTie.checked,
                  pauseAutoDrawOnWinner: pauseOnWinner.checked,
                },
              },
            },
            nextVariant !== prevVariant
          );
          showToast('Reglas de juego y política de ganadores guardadas.', 'success');
        },
        style: 'display:flex;flex-direction:column;gap:1rem;',
      },
      h(
        'div',
        { className: 'form-grid' },
        h('div', { className: 'field' }, h('label', { for: 'cfg-winner-mode' }, '¿Cuántos ganadores permite cada ronda?'), winnerMode),
        h('div', { className: 'field' }, h('label', { for: 'cfg-max-winners' }, 'Máx. puestos (en modo varios puestos)'), maxWinners),
        h('div', { className: 'field' }, h('label', { for: 'cfg-variant' }, 'Variante de bingo'), variantSelect),
        h('div', { className: 'field' }, h('label', { for: 'cfg-price' }, 'Precio por cartón (USD)'), cardPrice),
        h('div', { className: 'field' }, h('label', { for: 'cfg-max-total-cards' }, 'Límite total de cartones (0 = ilimitado)'), maxTotalCardsInput, h('small', {}, 'Ej: 700 para 1 por estudiante.')),
        h('div', { className: 'field' }, h('label', { for: 'cfg-total-courses' }, 'Total de cursos / paralelos'), totalCoursesInput, h('small', {}, 'Ej: 26 cursos (Inicial a Bachillerato).')),
        h('div', { className: 'field' }, h('label', { for: 'cfg-prefix' }, 'Prefijo de códigos'), cardPrefix),
        h('div', { className: 'field' }, h('label', { for: 'cfg-autosec' }, 'Intervalo auto-canto (seg)'), autoSec),
        h('div', { className: 'field' }, h('label', { for: 'cfg-promo-qty' }, 'Cant. promoción'), promoQty),
        h('div', { className: 'field' }, h('label', { for: 'cfg-promo-total' }, 'Precio paquete (USD)'), promoTotal)
      ),
      h(
        'div',
        { style: 'display:flex;gap:1.25rem;flex-wrap:wrap;' },
        h('label', { className: 'checkbox-row' }, splitTie, 'Dividir premio monetario en empates'),
        h('label', { className: 'checkbox-row' }, pauseOnWinner, 'Pausar auto-canto al registrar ganador'),
        h('label', { className: 'checkbox-row' }, freeCenter, 'Casilla central LIBRE (75 bolas)'),
        h('label', { className: 'checkbox-row' }, promoEnabled, 'Activar promoción por paquete')
      ),
      h('div', {}, h('button', { type: 'submit', className: 'btn btn-blue-2d' }, 'Guardar reglas y ganadores'))
    )
  );

  // --- 2B. Calculadora Comercial y Punto de Equilibrio ---
  const totalPrizes = rounds.reduce((sum, r) => sum + (Number(r.prizeAmount) || 0), 0);
  const priceNow = Math.max(0, Number(config.game.cardPrice) || 0);
  const cupoNow = Math.max(0, Number(config.game.maxTotalCards) || 700);
  const coursesNow = Math.max(1, Number(config.game.totalCourses) || 26);
  const breakEven = priceNow > 0 ? Math.ceil(totalPrizes / priceNow) : 0;
  const scenarios = [100, 200, 350, 500, cupoNow > 0 ? cupoNow : 700].filter((v, i, a) => a.indexOf(v) === i).sort((a, b) => a - b);
  const sym = config.brand.currencySymbol || '$';

  const commercialCard = h(
    'section',
    { className: 'card' },
    h(
      'div',
      { className: 'card-header' },
      h('h2', {}, 'Calculadora Comercial y Punto de Equilibrio'),
      h('span', { className: 'badge badge-blue' }, `Premios totales: ${sym}${totalPrizes.toFixed(2)}`)
    ),
    h(
      'div',
      { className: 'notice', style: 'margin-bottom:1rem;' },
      priceNow > 0
        ? `Con ${sym}${priceNow.toFixed(2)} por tabla y ${sym}${totalPrizes.toFixed(2)} en premios, necesitas vender mínimo ${breakEven} tabla(s) para cubrir el 100% de premios (equivale a ${Math.ceil(breakEven / coursesNow)} tabla(s) por cada uno de tus ${coursesNow} cursos).`
        : 'Define un precio mayor a $0 para calcular el punto de equilibrio.'
    ),
    h(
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
            h('th', {}, 'Escenario de venta'),
            h('th', {}, 'Promedio por curso'),
            h('th', {}, 'Ingresos brutos'),
            h('th', {}, 'Premios (rondas)'),
            h('th', {}, 'WhatsApp Cloud API (~3 msg)'),
            h('th', {}, 'Utilidad neta estimada')
          )
        ),
        h(
          'tbody',
          {},
          scenarios.map((qty) => {
            const gross = qty * priceNow;
            const waCost = Number((qty * 3 * 0.0113).toFixed(2));
            const net = gross - totalPrizes - waCost;
            return h(
              'tr',
              {},
              h('td', {}, h('strong', {}, `${qty} tablas`)),
              h('td', {}, `${(qty / coursesNow).toFixed(1)} / curso`),
              h('td', {}, `${sym}${gross.toFixed(2)}`),
              h('td', {}, `${sym}${totalPrizes.toFixed(2)}`),
              h('td', {}, `${sym}${waCost.toFixed(2)}`),
              h('td', {}, h('span', { className: `badge ${net >= 0 ? 'badge-success' : 'badge-danger'}` }, `${net >= 0 ? '+' : ''}${sym}${net.toFixed(2)}`))
            );
          })
        )
      )
    ),
    h('small', { style: 'display:block;margin-top:0.5rem;color:var(--color-text-muted);' }, 'Nota: el costo de WhatsApp Cloud API es opcional (Meta tarifa utility Ecuador: $0.0113/mensaje). Si usas el botón wa.me + grupo de WhatsApp, ese costo es $0.00.')
  );

  // --- 3. Editor de Secuencia de Rondas y Premios ---
  const roundsEditor = h(
    'section',
    { className: 'card' },
    h(
      'div',
      { className: 'card-header' },
      h('h2', {}, 'Secuencia de rondas y premios'),
      h(
        'button',
        { type: 'button', className: 'btn btn-sm btn-blue-2d', onClick: () => actions.addRound() },
        '+ Agregar ronda'
      )
    ),
    h(
      'div',
      { style: 'display:flex;flex-direction:column;gap:0.75rem;' },
      rounds.map((round, idx) =>
        h(
          'div',
          { style: 'display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:0.6rem;padding:0.75rem;border:1px solid var(--color-border);border-radius:var(--radius-sm);align-items:end;' },
          h(
            'div',
            { className: 'field' },
            h('label', {}, `Ronda ${idx + 1} — Nombre`),
            h('input', {
              className: 'input',
              value: round.label,
              onChange: (e) => actions.updateRound(idx, { label: e.target.value.trim() || `Ronda ${idx + 1}` }),
            })
          ),
          h(
            'div',
            { className: 'field' },
            h('label', {}, 'Patrón ganador'),
            h(
              'select',
              {
                className: 'select',
                onChange: (e) => actions.updateRound(idx, { patternId: e.target.value }),
              },
              patterns.map((p) => h('option', { value: p.id, selected: p.id === round.patternId }, p.name))
            )
          ),
          h(
            'div',
            { className: 'field' },
            h('label', {}, 'Descripción del premio'),
            h('input', {
              className: 'input',
              value: round.prizeLabel || '',
              placeholder: 'Ej: Canasta / $100',
              onChange: (e) => actions.updateRound(idx, { prizeLabel: e.target.value }),
            })
          ),
          h(
            'div',
            { className: 'field' },
            h('label', {}, 'Monto premio (USD)'),
            h('input', {
              className: 'input',
              type: 'number',
              min: '0',
              step: '1',
              value: String(round.prizeAmount || 0),
              onChange: (e) => actions.updateRound(idx, { prizeAmount: Math.max(0, Number(e.target.value) || 0) }),
            })
          ),
          h(
            'div',
            { style: 'display:flex;gap:0.4rem;flex-wrap:wrap;' },
            h('button', { type: 'button', className: 'btn btn-sm', onClick: () => actions.selectRound(idx) }, idx === config.game.activeRoundIndex ? 'Activa' : 'Activar'),
            rounds.length > 1
              ? h('button', { type: 'button', className: 'btn btn-sm', onClick: () => actions.deleteRound(idx) }, 'Eliminar')
              : null
          )
        )
      )
    )
  );

  // --- 4. Selector y Editor de Patrones ---
  const patternSection = h(
    'section',
    { className: 'card' },
    h('div', { className: 'card-header' }, h('h2', {}, 'Modalidades y editor de figura personalizada')),
    h(
      'div',
      { className: 'patterns-grid' },
      patterns.map((p) =>
        h(
          'button',
          {
            type: 'button',
            className: `pattern-option ${p.id === config.game.activePatternId ? 'is-active' : ''}`,
            onClick: () => actions.setActivePattern(p.id),
          },
          renderPatternMini(p, config.game.customPatternMatrix),
          h('strong', { style: 'font-size:0.9rem;' }, p.name),
          h('span', { style: 'font-size:0.78rem;color:var(--color-text-muted);' }, p.description)
        )
      )
    ),
    config.game.variant === '75'
      ? h(
          'div',
          { style: 'margin-top:1.25rem;padding-top:1rem;border-top:1px solid var(--color-border);display:flex;flex-wrap:wrap;gap:1.5rem;align-items:center;' },
          h(
            'div',
            {},
            h('h3', {}, 'Editor de patrón personalizado (5×5)'),
            h('p', { style: 'color:var(--color-text-muted);font-size:0.88rem;margin:0.25rem 0 0.75rem;' }, 'Toca las casillas para dibujar tu figura propia (ej: inicial, corazón, cruz doble).'),
            h('button', { type: 'button', className: 'btn btn-sm btn-primary', onClick: () => actions.setActivePattern('personalizado') }, 'Usar este patrón personalizado')
          ),
          h(
            'div',
            { className: 'pattern-editor', 'aria-label': 'Editor de matriz 5 por 5' },
            config.game.customPatternMatrix.flatMap((row, r) =>
              row.map((val, c) =>
                h(
                  'button',
                  {
                    type: 'button',
                    className: `pattern-editor-btn ${val ? 'is-on' : ''}`,
                    'aria-pressed': val ? 'true' : 'false',
                    'aria-label': `Fila ${r + 1} columna ${c + 1}`,
                    onClick: () => actions.toggleCustomPatternCell(r, c),
                  },
                  val ? '✓' : '·'
                )
              )
            )
          )
        )
      : null
  );

  // --- 5. Notificaciones gratuitas ---
  const ntfyEnabled = h('input', { type: 'checkbox', checked: Boolean(notifications.ntfy.enabled) });
  const ntfyTopic = h('input', { id: 'cfg-ntfy-topic', className: 'input', value: notifications.ntfy.topic, placeholder: 'mi-bingo-privado-a9f3c2' });
  const hookEnabled = h('input', { type: 'checkbox', checked: Boolean(notifications.backendWebhook.enabled) });
  const hookUrl = h('input', { id: 'cfg-hook-url', className: 'input', value: notifications.backendWebhook.endpointUrl, placeholder: 'https://tu-worker.workers.dev/api/notify' });
  const tgViaBackend = h('input', { type: 'checkbox', checked: Boolean(notifications.backendWebhook.notifyTelegramViaBackend) });
  const emailViaBackend = h('input', { type: 'checkbox', checked: Boolean(notifications.backendWebhook.notifyEmailViaBackend) });
  const waGroupUrl = h('input', { id: 'cfg-wa-group', className: 'input', type: 'url', value: notifications.whatsapp.groupInviteUrl || '', placeholder: 'https://chat.whatsapp.com/...' });
  const liveStreamUrl = h('input', { id: 'cfg-live-url', className: 'input', type: 'url', value: notifications.whatsapp.liveStreamUrl || '', placeholder: 'https://youtube.com/live/... o Zoom/Meet/FB Live' });
  const waTemplate = h('textarea', { id: 'cfg-wa-tpl', className: 'textarea' }, notifications.whatsapp.saleTemplate);
  const notifTestResult = h('div', { role: 'status', 'aria-live': 'polite' });

  const notifCard = h(
    'section',
    { className: 'card' },
    h('div', { className: 'card-header' }, h('h2', {}, 'Notificaciones gratuitas multicanal y redes'), h('span', { className: 'badge badge-success' }, 'Cero secretos en navegador')),
    h(
      'form',
      {
        onSubmit: (evt) => {
          evt.preventDefault();
          actions.updateNotificationsPatch({
            whatsapp: {
              saleTemplate: waTemplate.value,
              groupInviteUrl: waGroupUrl.value.trim(),
              liveStreamUrl: liveStreamUrl.value.trim(),
            },
            ntfy: { enabled: ntfyEnabled.checked, topic: ntfyTopic.value.trim() },
            backendWebhook: {
              enabled: hookEnabled.checked,
              endpointUrl: hookUrl.value.trim(),
              notifyTelegramViaBackend: tgViaBackend.checked,
              notifyEmailViaBackend: emailViaBackend.checked,
            },
          });
          showToast('Configuración de notificaciones y redes guardada.', 'success');
        },
        style: 'display:flex;flex-direction:column;gap:1rem;',
      },
      h(
        'div',
        { className: 'form-grid' },
        h('div', { className: 'field' }, h('label', { for: 'cfg-wa-group' }, 'Enlace de Grupo o Canal de WhatsApp'), waGroupUrl, h('small', {}, 'Se incluye en el botón Compartir sala / QR.')),
        h('div', { className: 'field' }, h('label', { for: 'cfg-live-url' }, 'Enlace de transmisión en vivo (Zoom / FB / YT)'), liveStreamUrl, h('small', {}, 'Opcional para proyectar el bolillero en vivo.')),
        h('div', { className: 'field' }, h('label', { for: 'cfg-ntfy-topic' }, 'Tópico ntfy.sh (Push gratis al celular)'), ntfyTopic, h('label', { className: 'checkbox-row' }, ntfyEnabled, 'Activar ntfy.sh')),
        h('div', { className: 'field' }, h('label', { for: 'cfg-hook-url' }, 'Webhook Backend (Telegram / Resend)'), hookUrl, h('label', { className: 'checkbox-row' }, hookEnabled, 'Activar webhook'))
      ),
      h(
        'div',
        { style: 'display:flex;gap:1.25rem;flex-wrap:wrap;' },
        h('label', { className: 'checkbox-row' }, tgViaBackend, 'Avisar por Telegram vía backend'),
        h('label', { className: 'checkbox-row' }, emailViaBackend, 'Enviar correo (Resend/Brevo) vía backend')
      ),
      h('div', { className: 'field' }, h('label', { for: 'cfg-wa-tpl' }, 'Plantilla de mensaje WhatsApp'), waTemplate, h('small', {}, 'Variables: {jugador}, {marca}, {codigo}, {ronda}, {estado}, {monto}, {enlace}')),
      h(
        'div',
        { style: 'display:flex;gap:0.5rem;flex-wrap:wrap;' },
        h('button', { type: 'submit', className: 'btn btn-blue-2d' }, 'Guardar notificaciones'),
        h(
          'button',
          {
            type: 'button',
            className: 'btn',
            onClick: async () => {
              const res = await requestBrowserNotificationPermission();
              actions.updateNotificationsPatch({ browserPush: { enabled: res.permission === 'granted' } });
              showToast(res.message, res.permission === 'granted' ? 'success' : 'warning');
            },
          },
          'Activar alertas del navegador'
        ),
        h(
          'button',
          {
            type: 'button',
            className: 'btn',
            onClick: async () => {
              const results = await dispatchOperationalNotification({
                eventType: 'test',
                title: `Prueba ${config.brand.name}`,
                message: `Notificación operativa de prueba desde la sala ${state.session.roomCode}.`,
                notificationsConfig: state.notifications,
              });
              notifTestResult.className = 'notice';
              notifTestResult.textContent =
                results.length === 0
                  ? 'No hay ningún canal remoto ni permiso local activado.'
                  : results.map((r) => `${r.channel}: ${r.ok ? 'OK' : 'Error'} (${r.detail})`).join(' | ');
            },
          },
          'Probar envío'
        )
      ),
      notifTestResult
    )
  );

  // --- 6. Pasarelas Ecuador ---
  const ppEnabled = h('input', { type: 'checkbox', checked: Boolean(payments.payphone.enabled) });
  const ppLink = h('input', { id: 'cfg-pp-link', className: 'input', value: payments.payphone.paymentLink, placeholder: 'https://pay.payphonetodoesposible.com/...' });
  const nvEnabled = h('input', { type: 'checkbox', checked: Boolean(payments.nuvei.enabled) });
  const nvLink = h('input', { id: 'cfg-nv-link', className: 'input', value: payments.nuvei.linkToPayUrl, placeholder: 'https://...' });

  const paymentsCard = h(
    'section',
    { className: 'card' },
    h('div', { className: 'card-header' }, h('h2', {}, 'Pasarelas Ecuador (solo enlaces o claves públicas)'), h('span', { className: 'badge badge-warning' }, 'Nunca ingresar App Key')),
    h(
      'form',
      {
        onSubmit: (evt) => {
          evt.preventDefault();
          actions.updatePaymentsPatch({
            payphone: { enabled: ppEnabled.checked, paymentLink: ppLink.value.trim() },
            nuvei: { enabled: nvEnabled.checked, linkToPayUrl: nvLink.value.trim() },
          });
          showToast('Configuración de pasarelas guardada.', 'success');
        },
        style: 'display:flex;flex-direction:column;gap:1rem;',
      },
      h(
        'div',
        { className: 'form-grid' },
        h('div', { className: 'field' }, h('label', { for: 'cfg-pp-link' }, 'PayPhone — Enlace comercial HTTPS'), ppLink, h('label', { className: 'checkbox-row' }, ppEnabled, 'Activar PayPhone')),
        h('div', { className: 'field' }, h('label', { for: 'cfg-nv-link' }, 'Nuvei — Link to Pay HTTPS'), nvLink, h('label', { className: 'checkbox-row' }, nvEnabled, 'Activar Nuvei'))
      ),
      h('div', {}, h('button', { type: 'submit', className: 'btn btn-blue-2d' }, 'Guardar pasarelas'))
    )
  );

  // --- 7. Conexión en la Nube y Respaldos ---
  const cloudMode = h(
    'select',
    { id: 'cfg-cloud-mode', className: 'select' },
    h('option', { value: 'local', selected: config.cloud.mode === 'local' }, 'Local (navegador + BroadcastChannel)'),
    h('option', { value: 'cloudflare', selected: config.cloud.mode === 'cloudflare' }, 'Cloudflare Workers + Durable Objects'),
    h('option', { value: 'supabase', selected: config.cloud.mode === 'supabase' }, 'Supabase Postgres + Realtime')
  );
  const workerUrl = h('input', { id: 'cfg-worker-url', className: 'input', value: config.cloud.workerBaseUrl, placeholder: 'https://bingo-virtual-api.tu-subdominio.workers.dev' });
  const roomCode = h('input', { id: 'cfg-room-code', className: 'input', value: config.cloud.roomCode });
  const sessionKeyInput = h('input', {
    id: 'cfg-session-key',
    className: 'input',
    type: 'password',
    value: getSessionApiKey(),
    placeholder: 'Clave ADMIN / TREASURER / SELLER (solo sesión)',
    autocomplete: 'off',
  });
  const supabaseUrl = h('input', { id: 'cfg-sb-url', className: 'input', value: config.cloud.supabaseUrl || '', placeholder: 'https://tu-proyecto.supabase.co' });
  const supabaseAnon = h('input', { id: 'cfg-sb-anon', className: 'input', value: config.cloud.supabaseAnonKey || '', placeholder: 'Solo clave pública anon (nunca service_role)' });
  const healthStatus = h('div', { role: 'status', 'aria-live': 'polite' });

  const cloudCard = h(
    'section',
    { className: 'card' },
    h('div', { className: 'card-header' }, h('h2', {}, 'Nube en tiempo real y respaldos JSON'), h('span', { className: 'badge badge-success' }, getSessionApiKey() ? 'Clave de sesión activa' : 'Modo local / lectura')),
    h(
      'div',
      { className: 'form-grid', style: 'margin-bottom:1rem;' },
      h('div', { className: 'field' }, h('label', { for: 'cfg-cloud-mode' }, 'Modo de sincronización'), cloudMode),
      h('div', { className: 'field' }, h('label', { for: 'cfg-room-code' }, 'Código de sala'), roomCode),
      h('div', { className: 'field' }, h('label', { for: 'cfg-worker-url' }, 'URL del Worker (Cloudflare)'), workerUrl),
      h('div', { className: 'field' }, h('label', { for: 'cfg-session-key' }, 'Clave de operador (solo esta pestaña)'), sessionKeyInput, h('small', {}, 'Se guarda en sessionStorage y se borra al cerrar el navegador. Nunca se sube a GitHub.')),
      h('div', { className: 'field' }, h('label', { for: 'cfg-sb-url' }, 'Supabase URL (alternativa)'), supabaseUrl),
      h('div', { className: 'field' }, h('label', { for: 'cfg-sb-anon' }, 'Supabase Anon Key (pública)'), supabaseAnon)
    ),
    h(
      'div',
      { style: 'display:flex;gap:0.5rem;flex-wrap:wrap;margin-bottom:0.75rem;' },
      h(
        'button',
        {
          type: 'button',
          className: 'btn btn-blue-2d',
          onClick: () => {
            setSessionApiKey(sessionKeyInput.value);
            actions.updateConfigPatch({
              cloud: {
                mode: cloudMode.value,
                roomCode: roomCode.value.trim().toUpperCase() || 'LASALLE-01',
                workerBaseUrl: workerUrl.value.trim(),
                supabaseUrl: supabaseUrl.value.trim(),
                supabaseAnonKey: supabaseAnon.value.trim(),
              },
            });
            showToast('Configuración de nube y clave de sesión guardadas.', 'success');
          },
        },
        'Guardar conexión'
      ),
      h(
        'button',
        {
          type: 'button',
          className: 'btn',
          onClick: () => {
            clearSessionApiKey();
            sessionKeyInput.value = '';
            showToast('Clave temporal eliminada de esta pestaña.', 'info');
          },
        },
        'Limpiar clave'
      ),
      h(
        'button',
        {
          type: 'button',
          className: 'btn',
          onClick: async () => {
            const res = await testCloudHealth(workerUrl.value);
            healthStatus.className = `notice ${res.ok ? 'is-success' : 'is-warning'}`;
            healthStatus.textContent = res.message;
          },
        },
        'Probar Worker'
      ),
      h('button', { type: 'button', className: 'btn', onClick: () => exportBackupJson(state) }, 'Descargar respaldo completo JSON')
    ),
    healthStatus
  );

  const dictionaryCard = renderDictionarySection({ state, actions, runtime });

  return h('div', { className: 'view-stack' }, brandCard, rulesCard, dictionaryCard, commercialCard, roundsEditor, patternSection, notifCard, paymentsCard, cloudCard);
}
