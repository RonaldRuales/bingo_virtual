import { getAvailableEcuadorVoices, onVoicesUpdated, pickBestEcuadorVoice, speakBall } from '../../services/voice.service.js';
import { h, openAppDialog, showToast } from '../ui-helpers.js';

export function renderDictionarySection({ state, actions, runtime }) {
  const { config } = state;
  const calls = Array.isArray(state.ecuadorCalls) ? state.ecuadorCalls : [];
  const voices = getAvailableEcuadorVoices();
  const bestVoice = pickBestEcuadorVoice(config.game.voiceURI);

  // Declarar controles ANTES de usarlos (evita ReferenceError TDZ)
  const ecVoiceIdSelect = h(
    'select',
    { id: 'dict-ec-voice-id', className: 'select' },
    h('option', { value: 'luis', selected: (config.game.ecuadorVoiceId || 'luis') === 'luis' }, 'Luis (Ecuador — Masculina)'),
    h('option', { value: 'andrea', selected: config.game.ecuadorVoiceId === 'andrea' }, 'Andrea (Ecuador — Femenina)')
  );
  const voiceSelect = h(
    'select',
    { id: 'dict-voice-select', className: 'select' },
    h('option', { value: '', selected: !config.game.voiceURI }, 'Automática (solo es-EC Andrea / Luis)'),
    voices.map((v) =>
      h('option', { value: v.voiceURI, selected: config.game.voiceURI === v.voiceURI }, `${v.name} (${v.lang})`)
    )
  );
  const rateInput = h('input', { id: 'dict-voice-rate', className: 'input', type: 'number', min: '0.7', max: '1.4', step: '0.05', value: String(config.game.voiceRate ?? 1.05) });
  const pitchInput = h('input', { id: 'dict-voice-pitch', className: 'input', type: 'number', min: '0.75', max: '1.35', step: '0.05', value: String(config.game.voicePitch ?? 1.1) });
  const jocosoChk = h('input', { type: 'checkbox', checked: config.game.jocosoEnabled !== false });
  const mp3Chk = h('input', { type: 'checkbox', checked: config.game.preferMp3Audio !== false });

  const voiceLabelNow = () => (ecVoiceIdSelect.value === 'andrea' ? 'Andrea (es-EC)' : 'Luis (es-EC)');
  const voiceBadge = h(
    'span',
    { className: 'badge badge-success' },
    mp3Chk.checked
      ? `Hablando: ${voiceLabelNow()} • 90 MP3`
      : (bestVoice ? `Solo Ecuador: ${bestVoice.name}` : 'Solo Ecuador (MP3 activo recomendado)')
  );

  const saveVoicePrefs = () => {
    voiceBadge.textContent = mp3Chk.checked
      ? `Hablando: ${voiceLabelNow()} • 90 MP3`
      : (bestVoice ? `Solo Ecuador: ${bestVoice.name}` : 'Solo Ecuador (MP3 activo recomendado)');
    actions.updateConfigPatch({
      game: {
        ecuadorVoiceId: ecVoiceIdSelect.value === 'andrea' ? 'andrea' : 'luis',
        voiceURI: voiceSelect.value,
        voiceRate: Math.max(0.7, Math.min(1.4, Number(rateInput.value) || 1.05)),
        voicePitch: Math.max(0.75, Math.min(1.35, Number(pitchInput.value) || 1.1)),
        jocosoEnabled: jocosoChk.checked,
        preferMp3Audio: mp3Chk.checked,
        voiceConfigVersion: 3,
      },
    });
    showToast(`Voz activa: ${voiceLabelNow()} (solo Ecuador es-EC).`, 'success');
  };
  ecVoiceIdSelect.addEventListener('change', saveVoicePrefs);
  jocosoChk.addEventListener('change', saveVoicePrefs);
  mp3Chk.addEventListener('change', saveVoicePrefs);

  // Actualizar dropdown solo con voces reales de Ecuador (es-EC) cuando carguen
  onVoicesUpdated((freshEcVoices) => {
    if (!document.body.contains(voiceSelect)) return;
    const currentVal = voiceSelect.value || config.game.voiceURI || '';
    while (voiceSelect.firstChild) voiceSelect.removeChild(voiceSelect.firstChild);
    voiceSelect.appendChild(h('option', { value: '', selected: !currentVal }, 'MP3 Ecuador (es-EC Luis Neural) + voz es-EC'));
    freshEcVoices.forEach((v) => {
      voiceSelect.appendChild(h('option', { value: v.voiceURI, selected: currentVal === v.voiceURI }, `${v.name} (${v.lang})`));
    });
    if (!mp3Chk.checked && freshEcVoices[0]) {
      voiceBadge.textContent = `Solo Ecuador: ${freshEcVoices[0].name}`;
    }
  });

  // --- Formulario Agregar / Reemplazar frase ---
  const numInput = h('input', { id: 'dict-new-num', className: 'input', type: 'number', min: '1', max: '90', placeholder: '1–90', required: true, style: 'max-width:110px;' });
  const phraseInput = h('input', { id: 'dict-new-phrase', className: 'input', type: 'text', maxLength: 180, placeholder: 'Ej: ¡Los dos gringos!... cinco y cinco, cincuenta y cinco.', required: true });

  const exportDictJson = () => {
    const blob = new Blob([JSON.stringify(calls, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `diccionario-jocoso-ecuador-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const importInput = h('input', { id: 'dict-import-file', type: 'file', accept: 'application/json,.json', className: 'sr-only' });
  importInput.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (!Array.isArray(parsed)) throw new Error('Debe ser un arreglo JSON de { number, phrase, enabled }.');
      actions.importEcuadorCalls(parsed);
    } catch (err) {
      showToast(`No se pudo importar: ${err.message}`, 'error');
    }
    e.target.value = '';
  });

  // --- Modal Editar frase ---
  const openEditCallDialog = (entry) => {
    const ePhrase = h('textarea', { id: 'ed-phrase', className: 'textarea', maxLength: 180 }, entry.phrase || '');
    const eEnabled = h('input', { type: 'checkbox', checked: entry.enabled !== false });
    openAppDialog({
      title: `Editar frase — Número ${entry.number}`,
      bodyNodes: [
        h('div', { className: 'field' }, h('label', { for: 'ed-phrase' }, 'Frase para cantar (usa !, ... y comas para dar pausa natural)'), ePhrase),
        h('label', { className: 'checkbox-row', style: 'margin-top:0.35rem;' }, eEnabled, 'Frase activa en el sorteo'),
        h('div', { className: 'notice', style: 'margin-top:0.4rem;font-size:0.8rem;' }, 'Por tu configuración, nunca se usan voces con acento de España (es-ES). Las frases editadas hablan solo si tu navegador tiene voz es-EC (Andrea/Luis en Edge).'),
        h('div', { style: 'margin-top:0.5rem;' },
          h('button', {
            type: 'button',
            className: 'btn btn-sm btn-success',
            onClick: () => speakBall(entry.number, config.game.variant, {
              rate: config.game.voiceRate,
              pitch: config.game.voicePitch,
              voiceURI: config.game.voiceURI,
              jocosoEnabled: true,
              preferMp3: false,
              dictionary: [{ number: entry.number, phrase: ePhrase.value.trim(), enabled: true, isCustom: true }],
              onFallback: () => showToast('Tu navegador no tiene voz es-EC instalada (se bloqueó acento de España). Abre en Microsoft Edge para oír frases editadas.', 'warning'),
            }),
          }, 'Probar frase (solo es-EC)')
        ),
      ],
      footerButtons: [
        h('button', { type: 'button', className: 'btn', onClick: () => document.getElementById('app-dialog').close() }, 'Cancelar'),
        h('button', {
          type: 'button',
          className: 'btn btn-blue-2d',
          onClick: () => {
            document.getElementById('app-dialog').close();
            actions.saveEcuadorCall({ number: entry.number, phrase: ePhrase.value.trim(), enabled: eEnabled.checked });
          },
        }, 'Guardar frase'),
      ],
    });
  };

  // --- Filtros y tabla ---
  const modeFilter = runtime.dictFilter || 'todos';
  const searchQuery = String(runtime.dictSearch || '').trim().toLowerCase();
  const sorted = [...calls].sort((a, b) => Number(a.number) - Number(b.number));
  const filtered = sorted.filter((item) => {
    if (modeFilter === '75' && Number(item.number) > 75) return false;
    if (modeFilter === 'activos' && item.enabled === false) return false;
    if (modeFilter === 'inactivos' && item.enabled !== false) return false;
    if (searchQuery) {
      const hay = `${item.number} ${item.phrase || ''}`.toLowerCase();
      if (!hay.includes(searchQuery)) return false;
    }
    return true;
  });

  return h(
    'section',
    { className: 'card', id: 'diccionario-jocoso-section' },
    h(
      'div',
      { className: 'card-header' },
      h('div', {},
        h('h2', {}, 'Diccionario Jocoso Ecuador (1–90) — Solo Acento Ecuatoriano'),
        h('small', { style: 'color:var(--color-text-muted);' }, `${calls.filter((c) => c.enabled !== false).length} frase(s) activa(s) de ${calls.length} • Voces de España (es-ES) eliminadas`)
      ),
      voiceBadge
    ),
    h(
      'div',
      { className: 'notice is-success', style: 'margin-bottom:0.85rem;font-size:0.84rem;' },
      'Bloqueo estricto activado: se eliminaron todas las voces con acento de España (es-ES). Elige abajo entre Luis (masculina) o Andrea (femenina), ambos con acento real de Ecuador (es-EC).'
    ),
    h(
      'div',
      { className: 'form-grid', style: 'margin-bottom:0.85rem;' },
      h('div', { className: 'field' }, h('label', { for: 'dict-ec-voice-id' }, 'Locutor/a MP3 (Ecuador)'), ecVoiceIdSelect),
      h('div', { className: 'field' }, h('label', { for: 'dict-voice-select' }, 'Voz para frases editadas (es-EC)'), voiceSelect),
      h('div', { className: 'field' }, h('label', { for: 'dict-voice-rate' }, 'Velocidad (0.7–1.4)'), rateInput),
      h('div', { className: 'field' }, h('label', { for: 'dict-voice-pitch' }, 'Tono alegre (0.75–1.35)'), pitchInput)
    ),
    h(
      'div',
      { style: 'display:flex;gap:1rem;flex-wrap:wrap;align-items:center;margin-bottom:0.9rem;' },
      h('label', { className: 'checkbox-row' }, jocosoChk, 'Cantar con frases jocosas'),
      h('label', { className: 'checkbox-row' }, mp3Chk, 'Usar audios MP3 reales de Ecuador (Luis / Andrea)'),
      h('button', { type: 'button', className: 'btn btn-blue-2d btn-sm', onClick: saveVoicePrefs }, 'Guardar voz'),
      h('button', {
        type: 'button',
        className: 'btn btn-success btn-sm',
        onClick: () => speakBall(55, config.game.variant, {
          rate: Number(rateInput.value) || 1.05,
          pitch: Number(pitchInput.value) || 1.1,
          voiceURI: voiceSelect.value,
          jocosoEnabled: true,
          dictionary: calls,
          ecuadorVoiceId: ecVoiceIdSelect.value,
          preferMp3: mp3Chk.checked,
          onFallback: () => showToast('Sin voz es-EC disponible para respaldo (acento de España bloqueado). Activa los MP3 de Ecuador.', 'warning'),
        }),
      }, 'Probar voz (N.º 55)')
    ),
    // Agregar o actualizar una frase
    h(
      'form',
      {
        onSubmit: (evt) => {
          evt.preventDefault();
          const n = Math.floor(Number(numInput.value));
          if (!Number.isInteger(n) || n < 1 || n > 90) {
            showToast('El número debe estar entre 1 y 90.', 'warning');
            return;
          }
          actions.saveEcuadorCall({ number: n, phrase: phraseInput.value.trim(), enabled: true });
          numInput.value = '';
          phraseInput.value = '';
        },
        style: 'display:flex;gap:0.5rem;flex-wrap:wrap;align-items:end;padding:0.75rem;border:1px solid var(--color-border);border-radius:var(--radius-sm);background:var(--color-surface-alt);margin-bottom:0.85rem;',
      },
      h('div', { className: 'field' }, h('label', { for: 'dict-new-num' }, 'Número (1–90)'), numInput),
      h('div', { className: 'field', style: 'flex:1;min-width:240px;' }, h('label', { for: 'dict-new-phrase' }, 'Frase jocosa / personalizada'), phraseInput),
      h('button', { type: 'submit', className: 'btn btn-blue-2d' }, 'Agregar / Actualizar')
    ),
    // Controles de filtro, respaldo y restauración
    h(
      'div',
      { style: 'display:flex;gap:0.5rem;flex-wrap:wrap;align-items:center;justify-content:space-between;margin-bottom:0.75rem;' },
      h('div', { style: 'display:flex;gap:0.45rem;flex-wrap:wrap;align-items:center;' },
        h('select', {
          className: 'select',
          style: 'max-width:170px;',
          'aria-label': 'Filtrar diccionario jocoso',
          onChange: (e) => actions.setDictFilters({ filter: e.target.value }),
        }, [
          ['todos', 'Todos (1–90)'],
          ['75', 'Solo Bingo 75 (1–75)'],
          ['activos', 'Solo activos'],
          ['inactivos', 'Desactivados'],
        ].map(([v, l]) => h('option', { value: v, selected: modeFilter === v }, l))),
        h('input', {
          className: 'input',
          type: 'search',
          style: 'max-width:220px;',
          value: runtime.dictSearch || '',
          placeholder: 'Buscar número o palabra...',
          onChange: (e) => actions.setDictFilters({ search: e.target.value }),
        })
      ),
      h('div', { style: 'display:flex;gap:0.4rem;flex-wrap:wrap;' },
        h('button', { type: 'button', className: 'btn btn-sm', onClick: exportDictJson }, 'Exportar JSON'),
        h('label', { className: 'btn btn-sm', for: 'dict-import-file', style: 'cursor:pointer;' }, 'Importar JSON'),
        importInput,
        h('button', {
          type: 'button',
          className: 'btn btn-sm',
          onClick: () => {
            openAppDialog({
              title: 'Restaurar Diccionario Ecuador (1–90)',
              bodyNodes: [h('p', {}, 'Se restaurarán las 90 frases tradicionales de Ecuador. ¿Deseas continuar?')],
              footerButtons: [
                h('button', { type: 'button', className: 'btn', onClick: () => document.getElementById('app-dialog').close() }, 'Cancelar'),
                h('button', { type: 'button', className: 'btn btn-blue-2d', onClick: () => { document.getElementById('app-dialog').close(); actions.resetEcuadorCalls(); } }, 'Restaurar 90 frases'),
              ],
            });
          },
        }, 'Restaurar 90 frases')
      )
    ),
    // Tabla CRUD
    filtered.length === 0
      ? h('p', { style: 'color:var(--color-text-muted);' }, 'No se encontraron frases con ese filtro.')
      : h(
          'div',
          { className: 'table-wrap', style: 'max-height:460px;overflow-y:auto;' },
          h('table', { className: 'data-table' },
            h('thead', {}, h('tr', {}, h('th', { style: 'width:70px;' }, 'N.º'), h('th', {}, 'Frase cantada'), h('th', { style: 'width:110px;' }, 'Estado'), h('th', { style: 'width:240px;' }, 'Acciones'))),
            h('tbody', {}, filtered.map((entry) =>
              h('tr', {},
                h('td', {}, h('strong', { style: 'font-size:1rem;' }, String(entry.number))),
                h('td', { style: entry.enabled === false ? 'color:var(--color-text-muted);text-decoration:line-through;' : '' }, entry.phrase || '—'),
                h('td', {}, h('span', { className: `badge ${entry.enabled === false ? 'badge-neutral' : 'badge-success'}` }, entry.enabled === false ? 'DESACT.' : 'ACTIVA')),
                h('td', {},
                  h('div', { style: 'display:flex;gap:0.3rem;flex-wrap:wrap;' },
                    h('button', {
                      type: 'button',
                      className: 'btn btn-sm btn-success',
                      onClick: () => speakBall(entry.number, config.game.variant, {
                        rate: config.game.voiceRate,
                        pitch: config.game.voicePitch,
                        voiceURI: config.game.voiceURI,
                        jocosoEnabled: true,
                        dictionary: calls,
                        ecuadorVoiceId: ecVoiceIdSelect.value,
                        preferMp3: mp3Chk.checked,
                        onFallback: () => showToast('Frase personalizada sin voz es-EC en este navegador (acento de España bloqueado).', 'warning'),
                      }),
                    }, 'Oír'),
                    h('button', { type: 'button', className: 'btn btn-sm', onClick: () => openEditCallDialog(entry) }, 'Editar'),
                    h('button', { type: 'button', className: 'btn btn-sm', onClick: () => actions.toggleEcuadorCall(entry.number) }, entry.enabled === false ? 'Activar' : 'Pausar'),
                    h('button', { type: 'button', className: 'btn btn-sm', onClick: () => actions.deleteEcuadorCall(entry.number) }, 'Eliminar')
                  )
                )
              )
            ))
          )
        )
  );
}
