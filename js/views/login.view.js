import { h, showToast } from '../ui-helpers.js';

/**
 * Vista de Control de Acceso (Inicio de sesión / Configuración inicial de Administrador).
 * - Sin contraseñas maestras ni usuarios ficticios precargados (ISO/IEC 27001).
 * - Si aún no existe ningún usuario registrado, solicita crear el primer Administrador.
 */
export function renderLoginView({ state, actions, runtime }) {
  const { config, users = [] } = state;
  const activeUsersCount = users.filter((u) => u.status !== 'eliminado').length;
  const isBootstrap = activeUsersCount === 0;
  const logoUrl = config.brand?.logoUrl || './assets/images/logo-lasalle-tulcan.png';

  const passToggleBtn = (input) => {
    const btn = h(
      'button',
      {
        type: 'button',
        className: 'btn btn-sm',
        'aria-label': 'Mostrar u ocultar contraseña',
        onClick: () => {
          const showing = input.type === 'text';
          input.type = showing ? 'password' : 'text';
          btn.textContent = showing ? 'Mostrar' : 'Ocultar';
        },
      },
      'Mostrar'
    );
    return btn;
  };

  if (isBootstrap) {
    const fullNameInput = h('input', {
      id: 'boot-name',
      className: 'input',
      type: 'text',
      required: true,
      autocomplete: 'name',
      placeholder: 'Ronald Ruales (Super Admin)',
    });
    const usernameInput = h('input', {
      id: 'boot-username',
      className: 'input',
      type: 'text',
      required: true,
      autocomplete: 'username',
      placeholder: 'Ej: ronald.ruales',
    });
    const passwordInput = h('input', {
      id: 'boot-password',
      className: 'input',
      type: 'password',
      required: true,
      minLength: 8,
      autocomplete: 'new-password',
      placeholder: 'Mínimo 8 caracteres',
    });
    const confirmInput = h('input', {
      id: 'boot-confirm',
      className: 'input',
      type: 'password',
      required: true,
      minLength: 8,
      autocomplete: 'new-password',
      placeholder: 'Repite la contraseña',
    });
    const errorBox = h('div', { className: 'notice is-danger', role: 'alert', hidden: !runtime.authError }, runtime.authError || '');

    const handleSubmit = async (evt) => {
      evt.preventDefault();
      if (passwordInput.value !== confirmInput.value) {
        errorBox.hidden = false;
        errorBox.textContent = 'Las contraseñas no coinciden.';
        confirmInput.focus();
        return;
      }
      if (passwordInput.value.length < 8) {
        errorBox.hidden = false;
        errorBox.textContent = 'La contraseña debe tener al menos 8 caracteres.';
        passwordInput.focus();
        return;
      }
      errorBox.hidden = true;
      await actions.bootstrapAdminUser({
        name: fullNameInput.value.trim(),
        username: usernameInput.value.trim(),
        password: passwordInput.value,
      });
    };

    return h(
      'section',
      { style: 'max-width:520px;margin:1.5rem auto;' },
      h(
        'div',
        { className: 'card', style: 'display:flex;flex-direction:column;gap:1.1rem;' },
        h(
          'div',
          { style: 'display:flex;align-items:center;gap:0.85rem;' },
          h('img', { src: logoUrl, alt: config.brand?.logoAlt || 'Escudo', width: 52, height: 52, style: 'border-radius:8px;object-fit:contain;background:#fff;border:1px solid var(--color-border);padding:3px;' }),
          h(
            'div',
            {},
            h('h1', { style: 'font-size:1.3rem;margin:0;' }, 'Configurar Super Admin (Acceso Total)'),
            h('p', { style: 'font-size:0.86rem;color:var(--color-text-muted);margin:0.15rem 0 0;' }, config.brand?.name || 'Bingo Virtual Pro')
          )
        ),
        h(
          'div',
          { className: 'notice is-success', style: 'font-size:0.86rem;' },
          'Por seguridad (ISO/IEC 27001), el sistema no incluye contraseñas por defecto. Únicamente el Super Admin (Ronald Ruales) tendrá acceso total a toda la plataforma: CRUD de Roles (Presidente, Vicepresidente, Tesorero, Vocal, etc.), Usuarios, Informes sellados SHA-256 y Acumulado.'
        ),
        errorBox,
        h(
          'form',
          { onSubmit: handleSubmit, style: 'display:flex;flex-direction:column;gap:0.85rem;' },
          h('div', { className: 'field' }, h('label', { for: 'boot-name' }, 'Nombre completo *'), fullNameInput),
          h('div', { className: 'field' }, h('label', { for: 'boot-username' }, 'Usuario de acceso *'), usernameInput, h('small', {}, 'Solo letras minúsculas, números, punto o guion (mín. 3).')),
          h(
            'div',
            { className: 'field' },
            h('label', { for: 'boot-password' }, 'Contraseña segura *'),
            h('div', { style: 'display:flex;gap:0.4rem;' }, passwordInput, passToggleBtn(passwordInput)),
            h('small', {}, 'Se guarda únicamente como hash criptográfico PBKDF2-SHA256 con salt único.')
          ),
          h('div', { className: 'field' }, h('label', { for: 'boot-confirm' }, 'Confirmar contraseña *'), confirmInput),
          h('button', { type: 'submit', className: 'btn btn-blue-2d btn-lg' }, 'Crear Super Admin y Entrar')
        ),
        h(
          'div',
          { style: 'display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap;padding-top:0.75rem;border-top:1px solid var(--color-border);' },
          h('small', { style: 'color:var(--color-text-muted);' }, '¿Compraste una tabla?'),
          h('button', { type: 'button', className: 'btn btn-sm', onClick: () => actions.enterPublicPlayerMode() }, 'Ir a Mis Tablas (Jugador)')
        )
      )
    );
  }

  const usernameInput = h('input', {
    id: 'login-username',
    className: 'input',
    type: 'text',
    required: true,
    autocomplete: 'username',
    placeholder: 'Tu usuario asignado',
  });
  const passwordInput = h('input', {
    id: 'login-password',
    className: 'input',
    type: 'password',
    required: true,
    autocomplete: 'current-password',
    placeholder: 'Tu contraseña',
  });
  const errorBox = h('div', { className: 'notice is-danger', role: 'alert', hidden: !runtime.authError }, runtime.authError || '');
  const loginSubmitBtn = h('button', { type: 'submit', className: 'btn btn-blue-2d btn-lg' }, 'Ingresar al sistema');

  const handleLogin = async (evt) => {
    evt.preventDefault();
    if (!usernameInput.value.trim() || !passwordInput.value) {
      showToast('Ingresa tu usuario y contraseña.', 'warning');
      return;
    }
    errorBox.hidden = true;
    loginSubmitBtn.disabled = true;
    loginSubmitBtn.textContent = 'Verificando...';
    await actions.loginWithCredentials(usernameInput.value.trim(), passwordInput.value);
    loginSubmitBtn.disabled = false;
    loginSubmitBtn.textContent = 'Ingresar al sistema';
  };

  return h(
    'section',
    { style: 'max-width:460px;margin:2rem auto;' },
    h(
      'div',
      { className: 'card', style: 'display:flex;flex-direction:column;gap:1.1rem;' },
      h(
        'div',
        { style: 'display:flex;align-items:center;gap:0.85rem;' },
        h('img', { src: logoUrl, alt: config.brand?.logoAlt || 'Escudo', width: 52, height: 52, style: 'border-radius:8px;object-fit:contain;background:#fff;border:1px solid var(--color-border);padding:3px;' }),
        h(
          'div',
          {},
          h('h1', { style: 'font-size:1.35rem;margin:0;' }, 'Iniciar Sesión'),
          h('p', { style: 'font-size:0.86rem;color:var(--color-text-muted);margin:0.15rem 0 0;' }, `${config.brand?.name || 'Bingo Virtual Pro'} • Control de acceso`)
        )
      ),
      h(
        'div',
        { className: 'notice', style: 'font-size:0.84rem;' },
        'Cada ingreso, cambio de menú, venta, edición o anulación queda registrado con tu usuario, fecha y hora en la bitácora de auditoría.'
      ),
      errorBox,
      h(
        'form',
        { onSubmit: handleLogin, style: 'display:flex;flex-direction:column;gap:0.9rem;' },
        h('div', { className: 'field' }, h('label', { for: 'login-username' }, 'Usuario'), usernameInput),
        h(
          'div',
          { className: 'field' },
          h('label', { for: 'login-password' }, 'Contraseña'),
          h('div', { style: 'display:flex;gap:0.4rem;' }, passwordInput, passToggleBtn(passwordInput))
        ),
        loginSubmitBtn
      ),
      h(
        'small',
        { style: 'color:var(--color-text-muted);font-size:0.78rem;' },
        config.cloud?.mode === 'cloudflare'
          ? 'Modo Nube activo: autenticación sincronizada con Cloudflare Worker + D1.'
          : 'Modo local activo: la sesión vive en este navegador (PBKDF2-SHA256). Para control multi-equipo real, activa Cloudflare Worker + D1 en Configuración.'
      ),
      h(
        'div',
        { style: 'display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap;padding-top:0.75rem;border-top:1px solid var(--color-border);' },
        h('button', { type: 'button', className: 'btn btn-sm', onClick: () => actions.enterPublicPlayerMode() }, 'Soy jugador (Mis tablas)'),
        h('button', { type: 'button', className: 'btn btn-sm', onClick: () => actions.enterPublicTvMode() }, 'Ver Pantalla TV')
      )
    )
  );
}
