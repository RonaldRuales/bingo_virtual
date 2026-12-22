import {
  ALL_MENU_IDS,
  CAPABILITY_LABELS,
  MENU_LABELS,
  generateStrongPassword,
  getRoleDefinition,
  getRoleDefinitions,
  hasCapability,
  isSuperAdmin,
  resolveRoleId,
} from '../../services/auth.service.js';
import { exportFullAuditCsv } from '../../services/storage.service.js';
import { formatDateTime, h, openAppDialog, showToast } from '../ui-helpers.js';

export function renderUsersView({ state, actions, runtime }) {
  const { users = [], sellers = [], auditLog = [] } = state;
  const roleDefs = getRoleDefinitions(state.roles);
  const visibleRoles = roleDefs.filter((r) => (runtime.showDeletedRoles ? true : r.status !== 'eliminado'));
  const assignableRoles = roleDefs.filter((r) => r.status !== 'eliminado' && r.id !== 'superadmin');
  const currentUser = runtime.currentUser;
  const isSA = isSuperAdmin(currentUser);
  const canManageRoles = hasCapability(currentUser, 'manageRoles', roleDefs);
  const canManageUsers = hasCapability(currentUser, 'manageUsers', roleDefs);
  const activeSellers = sellers.filter((s) => s.status !== 'eliminado');
  const visibleUsers = users.filter((u) => (runtime.showDeletedUsers ? true : u.status !== 'eliminado'));

  const stats = h(
    'section',
    { className: 'stats-grid', 'aria-label': 'Resumen de roles, cuentas y seguridad' },
    h(
      'div',
      { className: 'stat-card is-blue' },
      h('span', { className: 'stat-label' }, 'Roles activos'),
      h('span', { className: 'stat-value' }, String(roleDefs.filter((r) => r.status !== 'eliminado').length)),
      h('span', { className: 'stat-hint' }, 'Super Admin, Directiva y Vendedores')
    ),
    h(
      'div',
      { className: 'stat-card is-green' },
      h('span', { className: 'stat-label' }, 'Usuarios activos'),
      h('span', { className: 'stat-value' }, String(users.filter((u) => u.status === 'activo').length)),
      h('span', { className: 'stat-hint' }, `${users.filter((u) => u.status === 'suspendido').length} suspendido(s) • ${users.filter((u) => u.status === 'eliminado').length} archivado(s)`)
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

  // =====================================================
  // SECCIÓN 1: CRUD COMPLETO DE ROLES (EXCLUSIVO SUPER ADMIN)
  // =====================================================
  const openRoleFormDialog = (existingRole = null) => {
    const isEdit = Boolean(existingRole);
    const rLabel = h('input', { id: 'rf-label', className: 'input', value: existingRole?.label || '', required: true, placeholder: 'Ej: Secretaria / Auditor Externo' });
    const rDesc = h('input', { id: 'rf-desc', className: 'input', value: existingRole?.description || '', placeholder: 'Responsabilidad de este rol' });
    const rBadge = h(
      'select',
      { id: 'rf-badge', className: 'select' },
      [
        ['badge-primary', 'Azul Marino'],
        ['badge-blue', 'Azul 2D'],
        ['badge-success', 'Verde'],
        ['badge-warning', 'Ámbar'],
        ['badge-neutral', 'Gris Neutro'],
      ].map(([val, txt]) => h('option', { value: val, selected: (existingRole?.badge || 'badge-neutral') === val }, txt))
    );

    const menuChecks = new Map();
    const menuGrid = h(
      'div',
      { style: 'display:grid;grid-template-columns:repeat(auto-fill,minmax(145px,1fr));gap:0.4rem;' },
      ALL_MENU_IDS.map((mId) => {
        const chk = h('input', {
          type: 'checkbox',
          checked: existingRole ? (existingRole.menus || []).includes(mId) : ['inicio', 'informes', 'tv'].includes(mId),
        });
        menuChecks.set(mId, chk);
        return h('label', { className: 'checkbox-row', style: 'font-size:0.84rem;' }, chk, MENU_LABELS[mId] || mId);
      })
    );

    const capChecks = new Map();
    const capGrid = h(
      'div',
      { style: 'display:grid;grid-template-columns:repeat(auto-fill,minmax(185px,1fr));gap:0.4rem;' },
      Object.entries(CAPABILITY_LABELS).map(([cKey, cLabel]) => {
        const chk = h('input', {
          type: 'checkbox',
          checked: existingRole ? Boolean(existingRole.capabilities?.[cKey]) : false,
        });
        capChecks.set(cKey, chk);
        return h('label', { className: 'checkbox-row', style: 'font-size:0.84rem;' }, chk, cLabel);
      })
    );

    openAppDialog({
      title: isEdit ? `Editar rol — ${existingRole.label}` : 'Crear nuevo rol del sistema',
      bodyNodes: [
        h('div', { className: 'form-grid' },
          h('div', { className: 'field' }, h('label', { for: 'rf-label' }, 'Nombre del rol *'), rLabel),
          h('div', { className: 'field' }, h('label', { for: 'rf-badge' }, 'Color de etiqueta'), rBadge)
        ),
        h('div', { className: 'field' }, h('label', { for: 'rf-desc' }, 'Descripción'), rDesc),
        h('div', { style: 'margin-top:0.35rem;' }, h('strong', { style: 'font-size:0.86rem;display:block;margin-bottom:0.3rem;' }, 'Menús permitidos:'), menuGrid),
        h('div', { style: 'margin-top:0.35rem;' }, h('strong', { style: 'font-size:0.86rem;display:block;margin-bottom:0.3rem;' }, 'Permisos / acciones permitidas:'), capGrid),
      ],
      footerButtons: [
        h('button', { type: 'button', className: 'btn', onClick: () => document.getElementById('app-dialog').close() }, 'Cancelar'),
        h('button', {
          type: 'button',
          className: 'btn btn-blue-2d',
          onClick: () => {
            if (!rLabel.value.trim()) {
              showToast('Escribe el nombre del rol.', 'warning');
              return;
            }
            const menus = [...menuChecks.entries()].filter(([, el]) => el.checked).map(([id]) => id);
            if (menus.length === 0) {
              showToast('Selecciona al menos un menú permitido.', 'warning');
              return;
            }
            const capabilities = {};
            for (const [k, el] of capChecks.entries()) capabilities[k] = el.checked;
            document.getElementById('app-dialog').close();
            if (isEdit) {
              actions.updateRole(existingRole.id, { label: rLabel.value.trim(), description: rDesc.value.trim(), badge: rBadge.value, menus, capabilities });
            } else {
              actions.createRole({ label: rLabel.value.trim(), description: rDesc.value.trim(), badge: rBadge.value, menus, capabilities });
            }
          },
        }, isEdit ? 'Guardar rol' : 'Crear rol'),
      ],
    });
  };

  const openDeleteRoleDialog = (role) => {
    const assignedCount = users.filter((u) => u.status !== 'eliminado' && resolveRoleId(u.role) === role.id).length;
    const reasonInput = h('input', { id: 'dr-reason', className: 'input', required: true, placeholder: 'Ej: rol reemplazado por otro cargo del Comité' });
    openAppDialog({
      title: `Archivar rol — ${role.label}`,
      bodyNodes: [
        assignedCount > 0
          ? h('div', { className: 'notice is-danger' }, `Este rol está asignado a ${assignedCount} usuario(s) activo(s). Reasígnalos antes de archivarlo.`)
          : h('div', { className: 'notice is-warning' }, 'El rol no se borra físicamente: queda archivado para preservar la auditoría histórica.'),
        assignedCount === 0 ? h('div', { className: 'field' }, h('label', { for: 'dr-reason' }, 'Motivo obligatorio *'), reasonInput) : null,
      ].filter(Boolean),
      footerButtons: [
        h('button', { type: 'button', className: 'btn', onClick: () => document.getElementById('app-dialog').close() }, 'Cancelar'),
        assignedCount === 0
          ? h('button', {
              type: 'button',
              className: 'btn btn-danger',
              onClick: () => {
                if (!reasonInput.value.trim()) {
                  showToast('Escribe el motivo.', 'warning');
                  return;
                }
                document.getElementById('app-dialog').close();
                actions.softDeleteRole(role.id, reasonInput.value.trim());
              },
            }, 'Archivar rol')
          : null,
      ].filter(Boolean),
    });
  };

  const rolesCard = h(
    'section',
    { className: 'card' },
    h(
      'div',
      { className: 'card-header' },
      h('div', {},
        h('h1', { style: 'font-size:1.35rem;' }, 'Roles y Permisos del Sistema (CRUD)'),
        h('small', { style: 'color:var(--color-text-muted);' }, 'Incluye Presidente, Vicepresidente, Tesorero/a, Vocal, Locutor y Vendedor. Exclusivo Super Admin (Ronald Ruales).')
      ),
      h('div', { style: 'display:flex;gap:0.5rem;align-items:center;flex-wrap:wrap;' },
        h('label', { className: 'checkbox-row', style: 'font-size:0.82rem;' },
          h('input', { type: 'checkbox', checked: Boolean(runtime.showDeletedRoles), onChange: (e) => actions.setShowDeletedRoles(e.target.checked) }),
          'Mostrar archivados'
        ),
        canManageRoles
          ? h('button', { type: 'button', className: 'btn btn-blue-2d btn-sm', onClick: () => openRoleFormDialog(null) }, '+ Nuevo rol')
          : null
      )
    ),
    h(
      'div',
      { className: 'table-wrap' },
      h('table', { className: 'data-table' },
        h('thead', {}, h('tr', {}, h('th', {}, 'Rol'), h('th', {}, 'Menús permitidos'), h('th', {}, 'Permisos clave'), h('th', {}, 'Estado'), h('th', {}, 'Acciones'))),
        h('tbody', {}, visibleRoles.map((r) => {
          const capList = Object.entries(r.capabilities || {}).filter(([, v]) => v).map(([k]) => CAPABILITY_LABELS[k] || k);
          return h('tr', {},
            h('td', {},
              h('span', { className: `badge ${r.badge || 'badge-neutral'}` }, r.label),
              h('div', { style: 'font-size:0.76rem;color:var(--color-text-muted);margin-top:0.2rem;' }, r.description || r.id)
            ),
            h('td', { style: 'font-size:0.78rem;' }, (r.menus || []).map((m) => MENU_LABELS[m] || m).join(', ')),
            h('td', { style: 'font-size:0.78rem;' }, capList.length > 0 ? capList.slice(0, 4).join(', ') + (capList.length > 4 ? ` (+${capList.length - 4})` : '') : 'Solo consulta / ventas'),
            h('td', {}, h('span', { className: `badge ${r.status === 'eliminado' ? 'badge-danger' : 'badge-success'}` }, r.status === 'eliminado' ? 'ARCHIVADO' : 'ACTIVO')),
            h('td', {},
              r.isSystemProtected
                ? h('span', { className: 'badge badge-danger' }, 'PROTEGIDO')
                : !canManageRoles
                  ? h('span', { style: 'font-size:0.78rem;color:var(--color-text-muted);' }, 'Solo Super Admin')
                  : r.status === 'eliminado'
                    ? h('button', { type: 'button', className: 'btn btn-sm', onClick: () => actions.restoreRole(r.id) }, 'Reactivar')
                    : h('div', { style: 'display:flex;gap:0.35rem;flex-wrap:wrap;' },
                        h('button', { type: 'button', className: 'btn btn-sm', onClick: () => openRoleFormDialog(r) }, 'Editar'),
                        h('button', { type: 'button', className: 'btn btn-sm', onClick: () => openDeleteRoleDialog(r) }, 'Eliminar')
                      )
            )
          );
        }))
      )
    )
  );

  // =====================================================
  // SECCIÓN 2: CREAR USUARIO (ASIGNAR ROL DIRECTIVO / LOCAL)
  // =====================================================
  const uName = h('input', { id: 'usr-name', className: 'input', required: true, placeholder: 'Ej: María Gómez (Tesorera Comité)' });
  const uUsername = h('input', { id: 'usr-username', className: 'input', required: true, placeholder: 'Ej: tesorera.lasalle' });
  const uRole = h(
    'select',
    { id: 'usr-role', className: 'select' },
    assignableRoles.map((r) => h('option', { value: r.id, selected: r.id === 'vendedor' }, r.label))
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
    h('div', { className: 'card-header' },
      h('h2', {}, 'Crear Usuario (Presidente, Vicepresidente, Tesorero, Vocal o Vendedor)'),
      h('span', { className: 'badge badge-blue' }, 'PBKDF2-SHA256 • Sin borrado físico')
    ),
    !canManageUsers
      ? h('p', { style: 'color:var(--color-text-muted);' }, 'Únicamente el Super Admin (Ronald Ruales) puede crear o modificar cuentas de usuario.')
      : h('form', {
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
        h('div', { className: 'form-grid' },
          h('div', { className: 'field' }, h('label', { for: 'usr-name' }, 'Nombre completo / Local *'), uName),
          h('div', { className: 'field' }, h('label', { for: 'usr-username' }, 'Usuario de login *'), uUsername),
          h('div', { className: 'field' }, h('label', { for: 'usr-role' }, 'Rol asignado *'), uRole),
          h('div', { className: 'field' }, h('label', { for: 'usr-seller' }, 'Vincular a vendedor / local'), uSeller),
          h('div', { className: 'field' }, h('label', { for: 'usr-pass' }, 'Contraseña inicial *'),
            h('div', { style: 'display:flex;gap:0.4rem;' },
              uPass,
              h('button', { type: 'button', className: 'btn btn-sm', onClick: () => { uPass.value = generateStrongPassword(12); } }, 'Generar')
            )
          )
        ),
        h('div', {}, h('button', { type: 'submit', className: 'btn btn-blue-2d' }, 'Crear usuario'))
      )
  );

  // --- Modales CRUD de Usuarios ---
  const openEditUserDialog = (user) => {
    const nameInput = h('input', { id: 'eu-name', className: 'input', value: user.name, required: true });
    const roleSelect = h('select', { id: 'eu-role', className: 'select' },
      assignableRoles.map((r) => h('option', { value: r.id, selected: resolveRoleId(user.role) === r.id }, r.label))
    );
    const sellerSelect = h('select', { id: 'eu-seller', className: 'select' },
      h('option', { value: '' }, '— Sin vincular —'),
      activeSellers.map((s) => h('option', { value: s.id, selected: user.sellerId === s.id }, `${s.name} (${s.course || s.role})`))
    );
    const statusSelect = h('select', { id: 'eu-status', className: 'select' },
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
        h('button', {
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
        }, 'Guardar cambios'),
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
        h('button', {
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
        }, 'Aplicar contraseña'),
      ],
    });
  };

  const openDeleteUserDialog = (user) => {
    const reasonInput = h('input', { id: 'du-reason', className: 'input', required: true, placeholder: 'Ej: dejó de colaborar en el Comité / punto de venta' });
    openAppDialog({
      title: `Eliminar (archivar) usuario — ${user.username}`,
      bodyNodes: [
        h('div', { className: 'notice is-warning' }, 'Por trazabilidad forense, el usuario no se borra físicamente: queda marcado como ELIMINADO y todo su historial se conserva intacto.'),
        h('div', { className: 'field' }, h('label', { for: 'du-reason' }, 'Motivo obligatorio *'), reasonInput),
      ],
      footerButtons: [
        h('button', { type: 'button', className: 'btn', onClick: () => document.getElementById('app-dialog').close() }, 'Cancelar'),
        h('button', {
          type: 'button',
          className: 'btn btn-danger',
          onClick: () => {
            if (!reasonInput.value.trim()) {
              showToast('Escribe el motivo.', 'warning');
              return;
            }
            document.getElementById('app-dialog').close();
            actions.softDeleteUser(user.id, reasonInput.value.trim());
          },
        }, 'Confirmar archivo'),
      ],
    });
  };

  const usersListCard = h(
    'section',
    { className: 'card' },
    h('div', { className: 'card-header' },
      h('h2', {}, `Cuentas registradas (${visibleUsers.length})`),
      h('label', { className: 'checkbox-row', style: 'font-size:0.84rem;' },
        h('input', { type: 'checkbox', checked: Boolean(runtime.showDeletedUsers), onChange: (e) => actions.setShowDeletedUsers(e.target.checked) }),
        'Mostrar archivados'
      )
    ),
    h('div', { className: 'table-wrap' },
      h('table', { className: 'data-table' },
        h('thead', {}, h('tr', {}, h('th', {}, 'Usuario / Nombre'), h('th', {}, 'Rol'), h('th', {}, 'Local vinculado'), h('th', {}, 'Último ingreso'), h('th', {}, 'Estado'), h('th', {}, 'Acciones'))),
        h('tbody', {}, visibleUsers.map((u) => {
          const rDef = getRoleDefinition(u.role, roleDefs);
          const uIsSA = resolveRoleId(u.role) === 'superadmin';
          const isSelf = currentUser && currentUser.userId === u.id;
          const statusCls = u.status === 'activo' ? 'badge-success' : u.status === 'eliminado' ? 'badge-danger' : 'badge-warning';
          const lockedNow = u.lockedUntil && Date.now() < new Date(u.lockedUntil).getTime();
          return h('tr', {},
            h('td', {}, h('strong', {}, u.name), h('div', { style: 'font-size:0.78rem;color:var(--color-text-muted);' }, `${u.username} • ${u.id}`)),
            h('td', {}, h('span', { className: `badge ${rDef.badge || 'badge-neutral'}` }, rDef.label)),
            h('td', {}, u.sellerName || '—'),
            h('td', { style: 'font-size:0.82rem;white-space:nowrap;' }, u.lastLoginAt ? formatDateTime(u.lastLoginAt) : 'Nunca'),
            h('td', {},
              h('span', { className: `badge ${statusCls}` }, u.status.toUpperCase()),
              lockedNow ? h('div', {}, h('span', { className: 'badge badge-danger', style: 'margin-top:0.2rem;' }, 'BLOQUEADO')) : null,
              u.deleteReason ? h('div', { style: 'font-size:0.74rem;color:var(--color-text-muted);' }, u.deleteReason) : null
            ),
            h('td', {},
              uIsSA
                ? (isSA && isSelf
                    ? h('button', { type: 'button', className: 'btn btn-sm btn-blue-2d', onClick: () => openResetPassDialog(u) }, 'Mi clave')
                    : h('span', { className: 'badge badge-danger' }, 'EXCLUSIVO'))
                : !canManageUsers
                  ? h('span', { style: 'font-size:0.78rem;color:var(--color-text-muted);' }, 'Solo lectura')
                  : u.status === 'eliminado'
                    ? h('button', { type: 'button', className: 'btn btn-sm', onClick: () => actions.restoreUserAccount(u.id) }, 'Reactivar')
                    : h('div', { style: 'display:flex;gap:0.35rem;flex-wrap:wrap;' },
                        h('button', { type: 'button', className: 'btn btn-sm', onClick: () => openEditUserDialog(u) }, 'Editar'),
                        h('button', { type: 'button', className: 'btn btn-sm btn-blue-2d', onClick: () => openResetPassDialog(u) }, 'Clave'),
                        !isSelf ? h('button', { type: 'button', className: 'btn btn-sm', onClick: () => openDeleteUserDialog(u) }, 'Eliminar') : h('span', { className: 'badge badge-neutral' }, 'Tu cuenta')
                      )
            )
          );
        }))
      )
    )
  );

  // =====================================================
  // SECCIÓN 3: AUDITORÍA FORENSE
  // =====================================================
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
    h('div', { className: 'card-header' },
      h('h2', {}, `Historial Forense de Accesos y Cambios (${filteredLogs.length})`),
      h('button', { type: 'button', className: 'btn btn-blue-2d btn-sm', onClick: () => exportFullAuditCsv(filteredLogs) }, 'Exportar auditoría CSV')
    ),
    h('div', { className: 'form-grid', style: 'margin-bottom:0.85rem;' },
      h('div', { className: 'field' }, h('label', { for: 'fa-user' }, 'Usuario'),
        h('select', { id: 'fa-user', className: 'select', onChange: (e) => actions.setForensicFilters({ user: e.target.value }) },
          h('option', { value: 'todos', selected: userFilter === 'todos' }, 'Todos'),
          uniqueUsernames.map((un) => h('option', { value: un, selected: userFilter === un }, un))
        )
      ),
      h('div', { className: 'field' }, h('label', { for: 'fa-menu' }, 'Menú'),
        h('select', { id: 'fa-menu', className: 'select', onChange: (e) => actions.setForensicFilters({ menu: e.target.value }) },
          h('option', { value: 'todos', selected: menuFilter === 'todos' }, 'Todos'),
          uniqueMenus.map((m) => h('option', { value: m, selected: menuFilter === m }, m))
        )
      ),
      h('div', { className: 'field' }, h('label', { for: 'fa-action' }, 'Acción'),
        h('select', { id: 'fa-action', className: 'select', onChange: (e) => actions.setForensicFilters({ action: e.target.value }) },
          [
            ['todas', 'Todas'], ['LOGIN', 'Ingresos / Fallidos'], ['LOGOUT', 'Cierres'],
            ['MENU', 'Menús'], ['ROL', 'CRUD Roles'], ['USUARIO', 'CRUD Usuarios'],
            ['VENDEDOR', 'CRUD Vendedores'], ['VENTA', 'CRUD Ventas'],
            ['ENTREGA', 'CRUD Entregas'], ['INFORME', 'Informes sellados'],
            ['ACUMULADO', 'Acumulados'], ['RECARGA', 'Recargas'],
          ].map(([v, l]) => h('option', { value: v, selected: actionFilter === v }, l))
        )
      ),
      h('div', { className: 'field' }, h('label', { for: 'fa-search' }, 'Buscar'),
        h('input', { id: 'fa-search', className: 'input', type: 'search', value: runtime.forensicSearch || '', placeholder: 'VTA-, INF-, anulada...', onChange: (e) => actions.setForensicFilters({ search: e.target.value }) })
      )
    ),
    filteredLogs.length === 0
      ? h('p', { style: 'color:var(--color-text-muted);' }, 'No hay eventos con esos filtros.')
      : h('div', { className: 'table-wrap' },
          h('table', { className: 'data-table' },
            h('thead', {}, h('tr', {}, h('th', {}, 'Fecha / Hora'), h('th', {}, 'Usuario (Rol)'), h('th', {}, 'Menú'), h('th', {}, 'Acción'), h('th', {}, 'Detalle / Antes → Después'))),
            h('tbody', {}, filteredLogs.slice(0, 120).map((log) =>
              h('tr', {},
                h('td', { style: 'white-space:nowrap;font-size:0.8rem;' }, formatDateTime(log.at)),
                h('td', {}, h('strong', { style: 'font-size:0.84rem;' }, log.userName || log.username || 'Sistema'), h('div', { style: 'font-size:0.74rem;color:var(--color-text-muted);' }, `${log.username || 'sistema'} • ${log.userRole || 'sistema'}${log.device ? ` • ${log.device}` : ''}`)),
                h('td', {}, h('span', { className: 'badge badge-neutral' }, log.menu || 'General')),
                h('td', {}, h('span', { className: `badge ${log.action.includes('FALLID') || log.action.includes('BLOQ') || log.action.includes('ANUL') || log.action.includes('ELIMIN') || log.action.includes('ACUM') ? 'badge-danger' : log.action.includes('LOGIN_OK') || log.action.includes('INFORME') || log.action.includes('ENTREGA') ? 'badge-success' : 'badge-blue'}` }, log.action)),
                h('td', { style: 'font-size:0.84rem;' }, log.detail)
              )
            ))
          )
        )
  );

  return h('div', { className: 'view-stack' }, stats, rolesCard, createCard, usersListCard, forensicCard);
}
