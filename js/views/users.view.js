import { USER_ROLES, generateStrongPassword } from '../../services/auth.service.js';
import { exportFullAuditCsv } from '../../services/storage.service.js';
import { formatDateTime, h, openAppDialog, showToast } from '../ui-helpers.js';

export function renderUsersView({ state, actions, runtime }) {
  const { users = [], sellers = [], auditLog = [] } = state;
  const currentUser = runtime.currentUser;
  const activeSellers = sellers.filter((s) => s.status !== 'eliminado');
  const visibleUsers = users.filter((u) => runtime.showDeletedUsers ? true : u.status !== 'eliminado');

  const stats = h(
    'section',
    { className: 'stats-grid', 'aria-label': 'Resumen de cuentas y seguridad' },
    h(
      'div',
      { className: 'stat-card is-blue' },
      h('span', { className: 'stat-label' }, 'Usuarios activos'),
      h('span', { className: 'stat-value' }, String(users.filter((u) => u.status === 'activo').length)),
      h('span', { className: 'stat-hint' }, `${users.filter((u) => u.status === 'suspendido').length} suspendido(s) • ${users.filter((u) => u.status === 'eliminado').length} archivado(s)`)
    ),
    h(
      'div',
      { className: 'stat-card is-green' },
      h('span', { className: 'stat-label' }, 'Vendedores con acceso'),
      h('span', { className: 'stat-value' }, String(users.filter((u) => u.role === 'vendedor' && u.status === 'activo').length)),
      h('span', { className: 'stat-hint' }, 'Trazabilidad individual por local')
    ),
    h(
      'div',
      { className: 'stat-card is-gold' },
      h('span', { className: 'stat-label' }, 'Ingresos fallidos / bloqueos'),
      h('span', { className: 'stat-value' }, String(auditLog.filter((l) => l.action === 'LOGIN_FALLIDO' || l.action === 'LOGIN_BLOQUEADO').length)),
      h('span', { className: 'stat-hint' }, 'Bloqueo automático al 5.º intento')
    ),
    h(
      'div',
      { className: 'stat-card' },
      h('span', { className: 'stat-label' }, 'Eventos auditados'),
      h('span', { className: 'stat-value' }, String(auditLog.length)),
      h('span', { className: 'stat-hint' }, 'Retención local: hasta 1 000 eventos')
    )
  );

  // --- Formulario Crear Usuario ---
  const uName = h('input', { id: 'usr-name', className: 'input', required: true, placeholder: 'Ej: Ana Morales (Papelería Central)' });
  const uUsername = h('input', { id: 'usr-username', className: 'input', required: true, placeholder: 'Ej: papeleria.central' });
  const uRole = h(
    'select',
    { id: 'usr-role', className: 'select' },
    Object.entries(USER_ROLES).map(([key, info]) => h('option', { value: key, selected: key === 'vendedor' }, info.label))
  );
  const uSeller = h(
    'select',
    { id: 'usr-seller', className: 'select' },
    h('option', { value: '' }, '— Sin vincular a un local específico —'),
    activeSellers.map((s) => h('option', { value: s.id }, `${s.name} (${s.course || s.role})`))
  );
  const uPass = h('input', { id: 'usr-pass', className: 'input', type: 'text', required: true, minLength: 8, placeholder: 'Mínimo 8 caracteres' });

  const createCard = h(
    'section',
    { className: 'card' },
    h(
      'div',
      { className: 'card-header' },
      h('h1', { style: 'font-size:1.35rem;' }, 'Usuarios, Roles y Acceso de Vendedores Locales'),
      h('span', { className: 'badge badge-blue' }, 'PBKDF2-SHA256 • Sin borrado físico')
    ),
    h(
      'div',
      { className: 'notice', style: 'margin-bottom:0.85rem;font-size:0.86rem;' },
      'Crea una cuenta individual para cada vendedor, restaurante, papelería, tesorera o locutor. Al ingresar, el sistema registra automáticamente usuario, fecha, hora, menú visitado y cada alta, edición o anulación.'
    ),
    h(
      'form',
      {
        onSubmit: async (evt) => {
          evt.preventDefault();
          if (!uName.value.trim() || !uUsername.value.trim() || uPass.value.length < 8) {
            showToast('Completa nombre, usuario y contraseña (mínimo 8 caracteres).', 'warning');
            return;
          }
          const ok = await actions.createUserAccount({
            name: uName.value.trim(),
            username: uUsername.value.trim(),
            role: uRole.value,
            sellerId: uSeller.value,
            password: uPass.value,
          });
          if (ok) {
            uName.value = '';
            uUsername.value = '';
            uPass.value = '';
            uSeller.value = '';
          }
        },
        style: 'display:flex;flex-direction:column;gap:0.95rem;',
      },
      h(
        'div',
        { className: 'form-grid' },
        h('div', { className: 'field' }, h('label', { for: 'usr-name' }, 'Nombre completo / Local *'), uName),
        h('div', { className: 'field' }, h('label', { for: 'usr-username' }, 'Usuario de login *'), uUsername, h('small', {}, 'Minúsculas, números, punto o guion.')),
        h('div', { className: 'field' }, h('label', { for: 'usr-role' }, 'Rol y permisos *'), uRole),
        h('div', { className: 'field' }, h('label', { for: 'usr-seller' }, 'Vincular a vendedor / local'), uSeller, h('small', {}, 'Si es Vendedor, sus ventas se asignan automáticamente a este local.')),
        h(
          'div',
          { className: 'field' },
          h('label', { for: 'usr-pass' }, 'Contraseña inicial *'),
          h(
            'div',
            { style: 'display:flex;gap:0.4rem;' },
            uPass,
            h('button', { type: 'button', className: 'btn btn-sm', onClick: () => { uPass.value = generateStrongPassword(12); } }, 'Generar')
          ),
          h('small', {}, 'Entrégala en privado al responsable; no se guarda en texto plano.')
        )
      ),
      h('div', { style: 'display:flex;gap:0.5rem;flex-wrap:wrap;' }, h('button', { type: 'submit', className: 'btn btn-blue-2d' }, 'Crear usuario'))
    )
  );

  // --- Modales CRUD ---
  const openEditUserDialog = (user) => {
    const nameInput = h('input', { id: 'eu-name', className: 'input', value: user.name, required: true });
    const roleSelect = h(
      'select',
      { id: 'eu-role', className: 'select' },
      Object.entries(USER_ROLES).map(([key, info]) => h('option', { value: key, selected: user.role === key }, info.label))
    );
    const sellerSelect = h(
      'select',
      { id: 'eu-seller', className: 'select' },
      h('option', { value: '' }, '— Sin vincular —'),
      activeSellers.map((s) => h('option', { value: s.id, selected: user.sellerId === s.id }, `${s.name} (${s.course || s.role})`))
    );
    const statusSelect = h(
      'select',
      { id: 'eu-status', className: 'select' },
      h('option', { value: 'activo', selected: user.status === 'activo' }, 'Activo'),
      h('option', { value: 'suspendido', selected: user.status === 'suspendido' }, 'Suspendido')
    );

    openAppDialog({
      title: `Editar usuario — ${user.username}`,
      bodyNodes: [
        h('div', { className: 'field' }, h('label', { for: 'eu-name' }, 'Nombre completo *'), nameInput),
        h('div', { className: 'field' }, h('label', { for: 'eu-role' }, 'Rol'), roleSelect),
        h('div', { className: 'field' }, h('label', { for: 'eu-seller' }, 'Local / Vendedor vinculado'), sellerSelect),
        h('div', { className: 'field' }, h('label', { for: 'eu-status' }, 'Estado de la cuenta'), statusSelect),
      ],
      footerButtons: [
        h('button', { type: 'button', className: 'btn', onClick: () => document.getElementById('app-dialog').close() }, 'Cancelar'),
        h(
          'button',
          {
            type: 'button',
            className: 'btn btn-blue-2d',
            onClick: () => {
              document.getElementById('app-dialog').close();
              actions.updateUserAccount(user.id, {
                name: nameInput.value.trim(),
                role: roleSelect.value,
                sellerId: sellerSelect.value,
                status: statusSelect.value,
              });
            },
          },
          'Guardar cambios'
        ),
      ],
    });
  };

  const openResetPassDialog = (user) => {
    const passInput = h('input', { id: 'rp-pass', className: 'input', type: 'text', value: generateStrongPassword(12), minLength: 8 });
    openAppDialog({
      title: `Restablecer contraseña — ${user.username}`,
      bodyNodes: [
        h('div', { className: 'notice is-warning' }, 'Se generará un nuevo hash PBKDF2-SHA256 y se desbloqueará la cuenta si tenía intentos fallidos.'),
        h('div', { className: 'field' }, h('label', { for: 'rp-pass' }, 'Nueva contraseña (mín. 8 caracteres) *'), passInput),
        h('button', { type: 'button', className: 'btn btn-sm', onClick: () => { passInput.value = generateStrongPassword(12); } }, 'Generar otra'),
      ],
      footerButtons: [
        h('button', { type: 'button', className: 'btn', onClick: () => document.getElementById('app-dialog').close() }, 'Cancelar'),
        h(
          'button',
          {
            type: 'button',
            className: 'btn btn-blue-2d',
            onClick: async (evt) => {
              if (passInput.value.length < 8) {
                showToast('Mínimo 8 caracteres.', 'warning');
                return;
              }
              evt.currentTarget.disabled = true;
              await actions.resetUserPassword(user.id, passInput.value);
              document.getElementById('app-dialog').close();
            },
          },
          'Aplicar contraseña'
        ),
      ],
    });
  };

  const openDeleteUserDialog = (user) => {
    const reasonInput = h('input', { id: 'du-reason', className: 'input', required: true, placeholder: 'Ej: dejó de colaborar como punto de venta' });
    openAppDialog({
      title: `Eliminar (archivar) usuario — ${user.username}`,
      bodyNodes: [
        h('div', { className: 'notice is-warning' }, 'Por trazabilidad forense, el usuario no se borra de la base de datos: queda marcado como ELIMINADO (no podrá iniciar sesión) y todo su historial se conserva intacto.'),
        h('div', { className: 'field' }, h('label', { for: 'du-reason' }, 'Motivo obligatorio *'), reasonInput),
      ],
      footerButtons: [
        h('button', { type: 'button', className: 'btn', onClick: () => document.getElementById('app-dialog').close() }, 'Cancelar'),
        h(
          'button',
          {
            type: 'button',
            className: 'btn btn-danger',
            onClick: () => {
              if (!reasonInput.value.trim()) {
                showToast('Escribe el motivo para archivar la cuenta.', 'warning');
                return;
              }
              document.getElementById('app-dialog').close();
              actions.softDeleteUser(user.id, reasonInput.value.trim());
            },
          },
          'Confirmar archivo'
        ),
      ],
    });
  };

  // --- Tabla de Usuarios ---
  const usersListCard = h(
    'section',
    { className: 'card' },
    h(
      'div',
      { className: 'card-header' },
      h('h2', {}, `Cuentas registradas (${visibleUsers.length})`),
      h(
        'label',
        { className: 'checkbox-row', style: 'font-size:0.84rem;' },
        h('input', {
          type: 'checkbox',
          checked: Boolean(runtime.showDeletedUsers),
          onChange: (e) => actions.setShowDeletedUsers(e.target.checked),
        }),
        'Mostrar archivados'
      )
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
          h('tr', {}, h('th', {}, 'Usuario / Nombre'), h('th', {}, 'Rol'), h('th', {}, 'Local vinculado'), h('th', {}, 'Último ingreso'), h('th', {}, 'Estado'), h('th', {}, 'Acciones'))
        ),
        h(
          'tbody',
          {},
          visibleUsers.map((u) => {
            const roleInfo = USER_ROLES[u.role] || { label: u.role, badge: 'badge-neutral' };
            const isSelf = currentUser && currentUser.userId === u.id;
            const statusCls = u.status === 'activo' ? 'badge-success' : u.status === 'eliminado' ? 'badge-danger' : 'badge-warning';
            const lockedNow = u.lockedUntil && Date.now() < new Date(u.lockedUntil).getTime();
            return h(
              'tr',
              {},
              h('td', {},
                h('strong', {}, u.name),
                h('div', { style: 'font-size:0.78rem;color:var(--color-text-muted);' }, `${u.username} • ${u.id}`)
              ),
              h('td', {}, h('span', { className: `badge ${roleInfo.badge}` }, roleInfo.label)),
              h('td', {}, u.sellerName || '—'),
              h('td', { style: 'font-size:0.82rem;white-space:nowrap;' }, u.lastLoginAt ? formatDateTime(u.lastLoginAt) : 'Nunca'),
              h('td', {},
                h('span', { className: `badge ${statusCls}` }, u.status.toUpperCase()),
                lockedNow ? h('div', {}, h('span', { className: 'badge badge-danger', style: 'margin-top:0.2rem;' }, 'BLOQUEADO')) : null,
                u.deleteReason ? h('div', { style: 'font-size:0.74rem;color:var(--color-text-muted);' }, u.deleteReason) : null
              ),
              h('td', {},
                u.status === 'eliminado'
                  ? h('button', { type: 'button', className: 'btn btn-sm', onClick: () => actions.restoreUserAccount(u.id) }, 'Reactivar')
                  : h(
                      'div',
                      { style: 'display:flex;gap:0.35rem;flex-wrap:wrap;' },
                      h('button', { type: 'button', className: 'btn btn-sm', onClick: () => openEditUserDialog(u) }, 'Editar'),
                      h('button', { type: 'button', className: 'btn btn-sm btn-blue-2d', onClick: () => openResetPassDialog(u) }, 'Clave'),
                      !isSelf
                        ? h('button', { type: 'button', className: 'btn btn-sm', onClick: () => openDeleteUserDialog(u) }, 'Eliminar')
                        : h('span', { className: 'badge badge-neutral' }, 'Tu cuenta')
                    )
              )
            );
          })
        )
      )
    )
  );

  // --- Auditoría Forense Completa con filtros por usuario, menú, acción y texto ---
  const uniqueUsernames = [...new Set(auditLog.map((l) => l.username || 'sistema'))];
  const uniqueMenus = [...new Set(auditLog.map((l) => l.menu || 'General'))];

  const userFilter = runtime.forensicUserFilter || 'todos';
  const menuFilter = runtime.forensicMenuFilter || 'todos';
  const actionFilter = runtime.forensicActionFilter || 'todas';
  const searchQuery = String(runtime.forensicSearch || '').trim().toLowerCase();

  const filteredLogs = auditLog.filter((item) => {
    if (userFilter !== 'todos' && (item.username || 'sistema') !== userFilter) return false;
    if (menuFilter !== 'todos' && (item.menu || 'General') !== menuFilter) return false;
    if (actionFilter !== 'todas' && !String(item.action || '').toUpperCase().includes(actionFilter)) return false;
    if (searchQuery) {
      const hay = `${item.username} ${item.userName} ${item.menu} ${item.action} ${item.detail} ${item.entityId}`.toLowerCase();
      if (!hay.includes(searchQuery)) return false;
    }
    return true;
  });

  const forensicCard = h(
    'section',
    { className: 'card' },
    h(
      'div',
      { className: 'card-header' },
      h('h2', {}, `Historial Forense de Accesos y Cambios (${filteredLogs.length})`),
      h('button', { type: 'button', className: 'btn btn-blue-2d btn-sm', onClick: () => exportFullAuditCsv(filteredLogs) }, 'Exportar auditoría CSV')
    ),
    h(
      'div',
      { className: 'form-grid', style: 'margin-bottom:0.85rem;' },
      h(
        'div',
        { className: 'field' },
        h('label', { for: 'fa-user' }, 'Filtrar por usuario'),
        h(
          'select',
          { id: 'fa-user', className: 'select', onChange: (e) => actions.setForensicFilters({ user: e.target.value }) },
          h('option', { value: 'todos', selected: userFilter === 'todos' }, 'Todos los usuarios'),
          uniqueUsernames.map((un) => h('option', { value: un, selected: userFilter === un }, un))
        )
      ),
      h(
        'div',
        { className: 'field' },
        h('label', { for: 'fa-menu' }, 'Filtrar por menú'),
        h(
          'select',
          { id: 'fa-menu', className: 'select', onChange: (e) => actions.setForensicFilters({ menu: e.target.value }) },
          h('option', { value: 'todos', selected: menuFilter === 'todos' }, 'Todos los menús'),
          uniqueMenus.map((m) => h('option', { value: m, selected: menuFilter === m }, m))
        )
      ),
      h(
        'div',
        { className: 'field' },
        h('label', { for: 'fa-action' }, 'Tipo de acción'),
        h(
          'select',
          { id: 'fa-action', className: 'select', onChange: (e) => actions.setForensicFilters({ action: e.target.value }) },
          [
            { v: 'todas', l: 'Todas las acciones' },
            { v: 'LOGIN', l: 'Ingresos / Fallidos / Bloqueos' },
            { v: 'LOGOUT', l: 'Cierres de sesión' },
            { v: 'MENU', l: 'Navegación por menús' },
            { v: 'USUARIO', l: 'CRUD Usuarios' },
            { v: 'VENDEDOR', l: 'CRUD Vendedores' },
            { v: 'VENTA', l: 'CRUD Ventas / Anulaciones' },
            { v: 'ENTREGA', l: 'CRUD Entregas / Arqueos' },
            { v: 'RECARGA', l: 'Recargas prepagadas' },
            { v: 'BOLILLA', l: 'Bolillas cantadas' },
            { v: 'GANADOR', l: 'Ganadores' },
          ].map((o) => h('option', { value: o.v, selected: actionFilter === o.v }, o.l))
        )
      ),
      h(
        'div',
        { className: 'field' },
        h('label', { for: 'fa-search' }, 'Buscar detalle o código'),
        h('input', {
          id: 'fa-search',
          className: 'input',
          type: 'search',
          value: runtime.forensicSearch || '',
          placeholder: 'Ej: VTA-, TRF-, anulada...',
          onChange: (e) => actions.setForensicFilters({ search: e.target.value }),
        })
      )
    ),
    filteredLogs.length === 0
      ? h('p', { style: 'color:var(--color-text-muted);' }, 'No hay eventos registrados con esos filtros.')
      : h(
          'div',
          { className: 'table-wrap' },
          h(
            'table',
            { className: 'data-table' },
            h('thead', {}, h('tr', {}, h('th', {}, 'Fecha / Hora'), h('th', {}, 'Usuario (Rol)'), h('th', {}, 'Menú'), h('th', {}, 'Acción'), h('th', {}, 'Detalle / Antes → Después'))),
            h(
              'tbody',
              {},
              filteredLogs.slice(0, 120).map((log) =>
                h(
                  'tr',
                  {},
                  h('td', { style: 'white-space:nowrap;font-size:0.8rem;' }, formatDateTime(log.at)),
                  h('td', {},
                    h('strong', { style: 'font-size:0.84rem;' }, log.userName || log.username || 'Sistema'),
                    h('div', { style: 'font-size:0.74rem;color:var(--color-text-muted);' }, `${log.username || 'sistema'} • ${log.userRole || 'sistema'}${log.device ? ` • ${log.device}` : ''}`)
                  ),
                  h('td', {}, h('span', { className: 'badge badge-neutral' }, log.menu || 'General')),
                  h('td', {}, h('span', { className: `badge ${log.action.includes('FALLID') || log.action.includes('BLOQ') || log.action.includes('ANUL') || log.action.includes('ELIMIN') || log.action.includes('SUSP') ? 'badge-danger' : log.action.includes('LOGIN_OK') || log.action.includes('ENTREGA') || log.action.includes('GANADOR') ? 'badge-success' : 'badge-blue'}` }, log.action)),
                  h('td', { style: 'font-size:0.84rem;' }, log.detail)
                )
              )
            )
          )
        )
  );

  return h('div', { className: 'view-stack' }, stats, createCard, usersListCard, forensicCard);
}
