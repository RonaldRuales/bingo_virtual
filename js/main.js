import {
  DEFAULT_ROLE_DEFINITIONS,
  MENU_LABELS,
  clearAuthSession,
  createUserRecord,
  formatActorForAudit,
  getActiveAuthSession,
  getAllowedViewsForUserRole,
  getCompactDeviceLabel,
  getRoleDefinition,
  getRoleDefinitions,
  hashPasswordPbkdf2,
  hasCapability,
  isSuperAdmin,
  normalizeRoleId,
  resolveRoleId,
  saveAuthSession,
  verifyUserCredentials,
} from '../services/auth.service.js';
import { computeLiveViability, computeReportSealSha256 } from '../services/finance.service.js';
import { formatBallLabel, getActiveRound } from '../config/app.config.js';
import { cloneDefaultEcuadorCalls } from '../data/ecuador-calls.js';
import { REINTEGRO_MASCOTS } from '../data/mascots.js';
import { generateBingoCard, reconstructCardFromParams } from '../services/card-generator.service.js';
import {
  connectCloudRoom,
  sendRoomActionToCloud,
  syncSaleStatusToCloud,
  syncSaleToCloud,
  syncSellerCommissionToCloud,
  syncSellerToCloud,
  syncSettlementToCloud,
} from '../services/cloud-adapter.service.js';
import { hashBuyerIdentifier, isValidEcuadorCedula, maskCedula, normalizeEcuadorPhoneFull } from '../services/lopdp.service.js';
import { dispatchOperationalNotification } from '../services/notification.service.js';
import { evaluateCardPattern } from '../services/pattern-checker.service.js';
import { generateCode, secureShuffle } from '../services/rng.service.js';
import { appendAudit, escapeCsvCell, loadState, saveState, subscribeUpdates } from '../services/storage.service.js';
import { playBingoFanfare, playDrawSound, speakAnnouncement, speakBall } from '../services/voice.service.js';
import { clearEl, h, showToast } from './ui-helpers.js';
import { renderCallerView } from './views/caller.view.js';
import { renderDashboardView } from './views/dashboard.view.js';
import { renderLoginView } from './views/login.view.js';
import { renderPlayerView } from './views/player.view.js';
import { renderPosView } from './views/pos.view.js';
import { renderPrintView } from './views/print.view.js';
import { renderReportsView } from './views/reports.view.js';
import { computeSellerSummary, renderSellersView } from './views/sellers.view.js';
import { renderSettingsView } from './views/settings.view.js';
import { renderTvView } from './views/tv.view.js';
import { renderUsersView } from './views/users.view.js';

const ALL_NAV_ITEMS = [
  { id: 'inicio', label: 'Inicio' },
  { id: 'ventas', label: 'Ventas' },
  { id: 'vendedores', label: 'Vendedores' },
  { id: 'informes', label: 'Informes' },
  { id: 'usuarios', label: 'Usuarios' },
  { id: 'imprimir', label: 'Imprimir PDF' },
  { id: 'locutor', label: 'Locutor' },
  { id: 'jugador', label: 'Jugador' },
  { id: 'tv', label: 'Pantalla TV' },
  { id: 'config', label: 'Configuración' },
];

function getVisibleNavItems(roleMode, currentUser = null) {
  if (roleMode === 'jugador') {
    return [
      { id: 'jugador', label: 'Mis cartones' },
      { id: 'tv', label: 'Ver en vivo' },
    ];
  }
  if (currentUser) {
    const allowedIds = getAllowedViewsForUserRole(currentUser.role, state.roles);
    return ALL_NAV_ITEMS.filter((i) => allowedIds.includes(i.id));
  }
  if (roleMode === 'vendedor') {
    return [
      { id: 'ventas', label: 'Vender cartones' },
      { id: 'tv', label: 'Ver en vivo' },
    ];
  }
  return [];
}

const state = loadState();
if (!Array.isArray(state.users)) state.users = [];
if (!Array.isArray(state.roles) || state.roles.length === 0) {
  state.roles = JSON.parse(JSON.stringify(DEFAULT_ROLE_DEFINITIONS));
}
if (!Array.isArray(state.reports)) state.reports = [];
if (!Array.isArray(state.ecuadorCalls) || state.ecuadorCalls.length === 0) {
  state.ecuadorCalls = cloneDefaultEcuadorCalls();
}
// Migración única v1.17.4: activar exclusivamente los 90 MP3 reales es-EC (cero acento es-ES)
if ((Number(state.config.game.voiceConfigVersion) || 0) < 3) {
  state.config.game.preferMp3Audio = true;
  state.config.game.jocosoEnabled = true;
  state.config.game.voiceRate = 1.05;
  state.config.game.voicePitch = 1.1;
  state.config.game.voiceURI = '';
  state.config.game.voiceConfigVersion = 3;
  saveState(state);
}
if (!state.session.accumulated) {
  state.session.accumulated = { active: false, weekCount: 1, carryAmount: 0, policy: 'tope_2x_seguro', sponsorFund: 0, lastDeclaredAt: null, lastDeclaredBy: '' };
}
if (!Array.isArray(state.session.accumulatedHistory)) state.session.accumulatedHistory = [];

const runtime = {
  roleMode: 'admin', // 'admin' | 'jugador' | 'vendedor'
  activeView: 'inicio',
  currentUser: getActiveAuthSession(),
  authError: '',
  showDeletedUsers: false,
  showDeletedRoles: false,
  showDeletedSellers: false,
  dictFilter: 'todos',
  dictSearch: '',
  activeReportId: null,
  forensicUserFilter: 'todos',
  forensicMenuFilter: 'todos',
  forensicActionFilter: 'todas',
  forensicSearch: '',
  autoDrawActive: false,
  autoDrawTimer: null,
  playerAutoMark: true,
  playerSortByBest: true,
  playerCompactMode: false,
  playerShowBoard: false,
  playerLocalBalls: [],
  manualMarksByCard: new Map(),
  cloudStatus: { connected: false, mode: 'local', message: 'Modo local activo' },
  auditFilter: 'todas',
  printBatch: [],
  printConfig: {
    source: 'batch',
    perPage: 4,
    orientation: 'portrait',
    quantity: 8,
    courseTag: '',
    sellerId: '',
    showBuyerLines: true,
    showCutLines: true,
    showEventFooter: true,
  },
};

function buildPool(variant) {
  const max = String(variant) === '90' ? 90 : 75;
  const nums = [];
  for (let i = 1; i <= max; i++) nums.push(i);
  return secureShuffle(nums);
}

function ensurePoolInitialized() {
  const max = String(state.config.game.variant) === '90' ? 90 : 75;
  const drawnSet = new Set(state.session.drawnNumbers.map(Number));
  if (!Array.isArray(state.session.remainingPool) || state.session.remainingPool.length === 0) {
    if (drawnSet.size < max) {
      const remaining = [];
      for (let i = 1; i <= max; i++) {
        if (!drawnSet.has(i)) remaining.push(i);
      }
      state.session.remainingPool = secureShuffle(remaining);
    }
  }
}

function stopAutoDraw() {
  runtime.autoDrawActive = false;
  if (runtime.autoDrawTimer) {
    clearInterval(runtime.autoDrawTimer);
    runtime.autoDrawTimer = null;
  }
}

function applyTheme() {
  document.documentElement.setAttribute('data-theme', state.config.themeId || 'lasalle-azul-dorado');
  document.title = state.config.brand.name
    ? `Bingo Virtual — ${state.config.brand.name}`
    : 'Bingo Virtual Pro';
}

function deepAssign(target, patch) {
  for (const [k, v] of Object.entries(patch || {})) {
    if (v && typeof v === 'object' && !Array.isArray(v) && target[k] && typeof target[k] === 'object') {
      deepAssign(target[k], v);
    } else {
      target[k] = v;
    }
  }
}

function recalculateRoundPrizeShares(roundIndex) {
  const policy = state.config.game.winnerPolicy || {};
  const round = state.config.game.roundSequence?.[roundIndex];
  const baseAmount = Number(round?.prizeAmount) || 0;
  if (baseAmount <= 0 || !policy.splitPrizeOnTie) return;

  const sameRound = state.session.winners.filter((w) => Number(w.roundIndex) === Number(roundIndex));
  if (policy.mode === 'empates') {
    const share = Number((baseAmount / Math.max(1, sameRound.length)).toFixed(2));
    for (const w of sameRound) w.prizeShare = share;
  } else if (policy.mode === 'unico' && sameRound.length > 0) {
    sameRound[0].prizeShare = baseAmount;
  }
}

function auditEvent(action, detail, menuOverride = '', extra = {}) {
  const menuLabel = menuOverride || MENU_LABELS[runtime.activeView] || 'General';
  appendAudit(state, action, detail, {
    actor: extra.actor || formatActorForAudit(runtime.currentUser),
    menu: menuLabel,
    entityType: extra.entityType || '',
    entityId: extra.entityId || '',
    device: getCompactDeviceLabel(),
  });
}

function persistAndRender() {
  saveState(state);
  render();
}

const actions = {
  navigate(viewId) {
    const allowed = getVisibleNavItems(runtime.roleMode, runtime.currentUser);
    if (allowed.length === 0) {
      runtime.activeView = viewId;
      render();
      return;
    }
    if (!allowed.some((i) => i.id === viewId)) {
      viewId = allowed[0].id;
    }
    const changed = runtime.activeView !== viewId;
    runtime.activeView = viewId;
    if (viewId !== 'locutor' && viewId !== 'tv' && runtime.autoDrawActive) {
      stopAutoDraw();
    }
    const url = new URL(window.location.href);
    url.searchParams.set('vista', viewId);
    window.history.replaceState({}, '', url.toString());
    if (changed && runtime.currentUser) {
      auditEvent('MENU_INGRESO', `Ingresó al menú "${MENU_LABELS[viewId] || viewId}"`, MENU_LABELS[viewId] || viewId);
      saveState(state);
    }
    render();
    document.getElementById('main-content')?.focus({ preventScroll: true });
  },

  enterPublicPlayerMode() {
    runtime.roleMode = 'jugador';
    runtime.activeView = 'jugador';
    render();
  },

  enterPublicTvMode() {
    runtime.roleMode = 'jugador';
    runtime.activeView = 'tv';
    render();
  },

  async bootstrapAdminUser({ name, username, password }) {
    try {
      if ((state.users || []).some((u) => u.status !== 'eliminado')) {
        runtime.authError = 'Ya existe un administrador registrado. Inicia sesión.';
        render();
        return false;
      }
      const adminUser = await createUserRecord({
        name,
        username,
        role: 'superadmin',
        password,
        createdBy: 'Configuración inicial',
      });
      state.users = [adminUser];
      runtime.currentUser = saveAuthSession(adminUser);
      runtime.authError = '';
      runtime.roleMode = 'admin';
      runtime.activeView = 'inicio';
      auditEvent('ADMIN_BOOTSTRAP', `Super Admin exclusivo creado: ${adminUser.username} (${adminUser.name})`, 'Acceso', {
        actor: formatActorForAudit(runtime.currentUser),
        entityType: 'usuario',
        entityId: adminUser.id,
      });
      persistAndRender();
      showToast(`Bienvenido, ${adminUser.name}. Acceso total de Super Admin activado.`, 'success');
      return true;
    } catch (err) {
      runtime.authError = err.message || 'No se pudo crear la cuenta.';
      render();
      return false;
    }
  },

  async loginWithCredentials(username, password) {
    const res = await verifyUserCredentials(state.users, username, password);
    if (!res.ok) {
      const failActor = res.user
        ? { userId: res.user.id, username: res.user.username, userName: res.user.name, userRole: res.user.role }
        : { userId: '', username: String(username || '').trim().toLowerCase(), userName: 'Intento no autorizado', userRole: 'desconocido' };
      const act = res.reason === 'locked_now' || res.reason === 'locked' ? 'LOGIN_BLOQUEADO' : 'LOGIN_FALLIDO';
      auditEvent(act, res.message, 'Acceso', { actor: failActor, entityType: 'acceso' });
      runtime.authError = res.message;
      persistAndRender();
      return false;
    }
    const user = res.user;
    runtime.currentUser = saveAuthSession(user);
    runtime.authError = '';
    runtime.roleMode = user.role === 'vendedor' ? 'vendedor' : 'admin';
    const allowedViews = getAllowedViewsForUserRole(user.role, state.roles);
    runtime.activeView = allowedViews.includes(runtime.activeView) ? runtime.activeView : allowedViews[0];
    auditEvent('LOGIN_OK', `Ingreso exitoso al sistema → menú "${MENU_LABELS[runtime.activeView] || runtime.activeView}"`, 'Acceso', {
      actor: formatActorForAudit(runtime.currentUser),
      entityType: 'usuario',
      entityId: user.id,
    });
    persistAndRender();
    const roleLabel = getRoleDefinition(user.role, state.roles)?.label || user.role;
    showToast(`Sesión iniciada: ${user.name} (${roleLabel}).`, 'success');
    return true;
  },

  logoutUser() {
    if (runtime.currentUser) {
      auditEvent('LOGOUT', `Cerró sesión desde el menú "${MENU_LABELS[runtime.activeView] || runtime.activeView}"`, 'Acceso');
      saveState(state);
    }
    stopAutoDraw();
    clearAuthSession();
    runtime.currentUser = null;
    runtime.authError = '';
    render();
    showToast('Sesión cerrada de forma segura.', 'info');
  },

  async createUserAccount({ name, username, role, sellerId = '', password }) {
    try {
      const exists = (state.users || []).some((u) => u.username === String(username || '').trim().toLowerCase());
      if (exists) {
        showToast('Ese nombre de usuario ya está registrado. Elige otro.', 'warning');
        return false;
      }
      const seller = sellerId ? (state.sellers || []).find((s) => s.id === sellerId) : null;
      const user = await createUserRecord({
        name,
        username,
        role,
        password,
        sellerId: seller ? seller.id : '',
        sellerName: seller ? seller.name : '',
        createdBy: runtime.currentUser?.username || 'admin',
      });
      if (!Array.isArray(state.users)) state.users = [];
      state.users.unshift(user);
      auditEvent('USUARIO_CREADO', `${user.username} (${user.name}) • Rol: ${user.role}${seller ? ` • Local: ${seller.name}` : ''}`, 'Usuarios', { entityType: 'usuario', entityId: user.id });
      persistAndRender();
      showToast(`Usuario ${user.username} creado correctamente.`, 'success');
      return true;
    } catch (err) {
      showToast(err.message || 'No se pudo crear el usuario.', 'warning');
      return false;
    }
  },

  updateUserAccount(userId, patch) {
    const user = (state.users || []).find((u) => u.id === userId);
    if (!user) return;
    if (user.role === 'admin' && patch.role !== 'admin') {
      const otherAdmins = (state.users || []).filter((u) => u.id !== userId && u.role === 'admin' && u.status === 'activo').length;
      if (otherAdmins === 0) {
        showToast('No puedes quitar el rol Admin al último administrador activo.', 'warning');
        return;
      }
    }
    const changes = [];
    if (patch.name && patch.name !== user.name) { changes.push(`nombre: "${user.name}" → "${patch.name}"`); user.name = patch.name; }
    if (patch.role && patch.role !== user.role) { changes.push(`rol: ${user.role} → ${patch.role}`); user.role = patch.role; }
    if (patch.status && patch.status !== user.status) { changes.push(`estado: ${user.status} → ${patch.status}`); user.status = patch.status; }
    if (patch.sellerId !== undefined && patch.sellerId !== (user.sellerId || '')) {
      const seller = patch.sellerId ? (state.sellers || []).find((s) => s.id === patch.sellerId) : null;
      changes.push(`local: "${user.sellerName || 'ninguno'}" → "${seller ? seller.name : 'ninguno'}"`);
      user.sellerId = seller ? seller.id : '';
      user.sellerName = seller ? seller.name : '';
    }
    user.updatedAt = new Date().toISOString();
    auditEvent('USUARIO_EDITADO', `${user.username}: ${changes.length ? changes.join(', ') : 'sin cambios'}`, 'Usuarios', { entityType: 'usuario', entityId: user.id });
    persistAndRender();
    showToast(`Usuario ${user.username} actualizado.`, 'success');
  },

  async resetUserPassword(userId, newPassword) {
    const user = (state.users || []).find((u) => u.id === userId);
    if (!user) return;
    const { hash, salt, algo } = await hashPasswordPbkdf2(newPassword);
    user.passwordHash = hash;
    user.passwordSalt = salt;
    user.passwordAlgo = algo;
    user.failedAttempts = 0;
    user.lockedUntil = null;
    user.updatedAt = new Date().toISOString();
    auditEvent('USUARIO_CLAVE_RESET', `Contraseña restablecida y cuenta desbloqueada para ${user.username}`, 'Usuarios', { entityType: 'usuario', entityId: user.id });
    persistAndRender();
    showToast(`Contraseña actualizada para ${user.username}.`, 'success');
  },

  softDeleteUser(userId, reason) {
    const user = (state.users || []).find((u) => u.id === userId);
    if (!user) return;
    if (runtime.currentUser?.userId === user.id) {
      showToast('No puedes archivar tu propia sesión activa.', 'warning');
      return;
    }
    if (user.role === 'admin') {
      const otherAdmins = (state.users || []).filter((u) => u.id !== userId && u.role === 'admin' && u.status === 'activo').length;
      if (otherAdmins === 0) {
        showToast('Debe existir al menos un administrador activo.', 'warning');
        return;
      }
    }
    user.status = 'eliminado';
    user.deleteReason = String(reason || '').trim();
    user.updatedAt = new Date().toISOString();
    auditEvent('USUARIO_ELIMINADO', `${user.username} archivado — Motivo: ${user.deleteReason}`, 'Usuarios', { entityType: 'usuario', entityId: user.id });
    persistAndRender();
    showToast(`Usuario ${user.username} archivado.`, 'info');
  },

  restoreUserAccount(userId) {
    const user = (state.users || []).find((u) => u.id === userId);
    if (!user) return;
    user.status = 'activo';
    user.deleteReason = '';
    user.failedAttempts = 0;
    user.lockedUntil = null;
    user.updatedAt = new Date().toISOString();
    auditEvent('USUARIO_REACTIVADO', `${user.username} reactivado`, 'Usuarios', { entityType: 'usuario', entityId: user.id });
    persistAndRender();
    showToast(`Usuario ${user.username} reactivado.`, 'success');
  },

  // --- CRUD de Roles (EXCLUSIVO Super Admin) ---
  createRole({ label, description = '', badge = 'badge-neutral', menus = [], capabilities = {} }) {
    if (!hasCapability(runtime.currentUser, 'manageRoles', state.roles)) {
      showToast('Solo el Super Admin (Ronald Ruales) puede crear roles.', 'danger');
      return false;
    }
    const id = normalizeRoleId(label.replace(/\s+/g, '_'));
    if (!id || (state.roles || []).some((r) => r.id === id)) {
      showToast('Ya existe un rol con ese nombre.', 'warning');
      return false;
    }
    const role = {
      id,
      label: String(label).trim().slice(0, 48),
      description: String(description).trim().slice(0, 200),
      badge,
      menus: [...menus],
      capabilities: { ...capabilities, manageRoles: false },
      isSystemProtected: false,
      status: 'activo',
      createdAt: new Date().toISOString(),
    };
    state.roles.push(role);
    auditEvent('ROL_CREADO', `Rol "${role.label}" (${role.id}) — menús: ${role.menus.join(', ')}`, 'Usuarios y Roles', { entityType: 'rol', entityId: role.id });
    persistAndRender();
    showToast(`Rol "${role.label}" creado correctamente.`, 'success');
    return true;
  },

  updateRole(roleId, patch) {
    if (!hasCapability(runtime.currentUser, 'manageRoles', state.roles)) {
      showToast('Solo el Super Admin puede modificar roles.', 'danger');
      return;
    }
    const role = (state.roles || []).find((r) => r.id === roleId);
    if (!role || role.isSystemProtected) return;
    const prevLabel = role.label;
    role.label = patch.label || role.label;
    role.description = patch.description ?? role.description;
    role.badge = patch.badge || role.badge;
    role.menus = Array.isArray(patch.menus) && patch.menus.length > 0 ? patch.menus : role.menus;
    role.capabilities = { ...(patch.capabilities || role.capabilities), manageRoles: false };
    role.updatedAt = new Date().toISOString();
    auditEvent('ROL_EDITADO', `Rol ${role.id}: "${prevLabel}" → "${role.label}" • menús: ${role.menus.join(', ')}`, 'Usuarios y Roles', { entityType: 'rol', entityId: role.id });
    persistAndRender();
    showToast(`Rol "${role.label}" actualizado.`, 'success');
  },

  softDeleteRole(roleId, reason) {
    if (!hasCapability(runtime.currentUser, 'manageRoles', state.roles)) return;
    const role = (state.roles || []).find((r) => r.id === roleId);
    if (!role || role.isSystemProtected) return;
    role.status = 'eliminado';
    role.deleteReason = String(reason || '').trim();
    auditEvent('ROL_ELIMINADO', `Rol "${role.label}" archivado — Motivo: ${role.deleteReason}`, 'Usuarios y Roles', { entityType: 'rol', entityId: role.id });
    persistAndRender();
    showToast(`Rol "${role.label}" archivado.`, 'info');
  },

  restoreRole(roleId) {
    if (!hasCapability(runtime.currentUser, 'manageRoles', state.roles)) return;
    const role = (state.roles || []).find((r) => r.id === roleId);
    if (!role) return;
    role.status = 'activo';
    role.deleteReason = '';
    auditEvent('ROL_REACTIVADO', `Rol "${role.label}" reactivado`, 'Usuarios y Roles', { entityType: 'rol', entityId: role.id });
    persistAndRender();
    showToast(`Rol "${role.label}" reactivado.`, 'success');
  },

  // --- Acumulado Seguro y Viabilidad Financiera ---
  updateAccumulatedConfig({ policy, sponsorFund }) {
    if (!hasCapability(runtime.currentUser, 'manageAccumulated', state.roles)) {
      showToast('No tienes permiso para cambiar la regla de acumulado.', 'warning');
      return;
    }
    if (!state.session.accumulated) state.session.accumulated = {};
    state.session.accumulated.policy = policy || 'tope_2x_seguro';
    state.session.accumulated.sponsorFund = Math.max(0, Number(sponsorFund) || 0);
    auditEvent('ACUMULADO_CONFIG', `Regla: ${state.session.accumulated.policy} • Auspiciantes: $${state.session.accumulated.sponsorFund.toFixed(2)}`, 'Informes', { entityType: 'acumulado' });
    persistAndRender();
    showToast('Regla de acumulado y fondo de auspiciantes actualizados.', 'success');
  },

  declareAccumulatedRound({ mode, note }) {
    if (!hasCapability(runtime.currentUser, 'manageAccumulated', state.roles)) {
      showToast('No tienes permiso para declarar acumulado.', 'warning');
      return;
    }
    const v = computeLiveViability(state);
    const prevPool = v.effectivePrizePool;
    const acc = state.session.accumulated;
    let newCarry = acc.carryAmount || 0;
    let nextWeek = (Number(acc.weekCount) || 1) + 1;
    if (mode === 'duplicar_con_tope') {
      newCarry = v.nextCarryIfAccumulated;
      acc.active = true;
    } else if (mode === 'duplicar_forzado') {
      newCarry = Number(((Number(acc.carryAmount) || 0) + v.basePrizePool).toFixed(2));
      acc.active = true;
    } else if (mode === 'reparto_70_30') {
      newCarry = 0;
      nextWeek = 1;
      acc.active = false;
    }
    const newPool = Number((v.basePrizePool + newCarry).toFixed(2));
    acc.carryAmount = newCarry;
    acc.weekCount = nextWeek;
    acc.lastDeclaredAt = new Date().toISOString();
    acc.lastDeclaredBy = runtime.currentUser?.username || 'superadmin';
    state.session.accumulatedHistory.unshift({
      id: generateCode('ACU', 5),
      at: acc.lastDeclaredAt,
      weekCount: v.weekCount,
      mode,
      prevPool,
      newPool,
      shortfall: v.shortfall,
      declaredByName: runtime.currentUser?.name || 'Super Admin',
      declaredByRole: runtime.currentUser?.role || 'superadmin',
      note,
    });
    auditEvent('ACUMULADO_DECLARADO', `Modo ${mode} • Pozo $${prevPool.toFixed(2)} → $${newPool.toFixed(2)} • Acta: ${note}`, 'Informes', { entityType: 'acumulado' });
    persistAndRender();
    showToast(`Decisión registrada: pozo actualizado a $${newPool.toFixed(2)}.`, 'warning');
  },

  resetAccumulatedPool() {
    if (!hasCapability(runtime.currentUser, 'manageAccumulated', state.roles)) return;
    const prevCarry = Number(state.session.accumulated?.carryAmount) || 0;
    state.session.accumulated.active = false;
    state.session.accumulated.carryAmount = 0;
    state.session.accumulated.weekCount = 1;
    auditEvent('ACUMULADO_REINICIADO', `Pozo acumulado ($${prevCarry.toFixed(2)}) liquidado; vuelve al premio base`, 'Informes', { entityType: 'acumulado' });
    persistAndRender();
    showToast('Pozo reiniciado al premio base.', 'success');
  },

  // --- Informes Oficiales Inmodificables con Sello SHA-256 ---
  async issueOfficialReport({ type, note = '' }) {
    if (!hasCapability(runtime.currentUser, 'issueReports', state.roles)) {
      showToast('No tienes permiso para emitir informes oficiales.', 'warning');
      return;
    }
    const viability = computeLiveViability(state);
    const sellersSummary = (state.sellers || [])
      .filter((s) => s.status !== 'eliminado' || state.sales.some((sa) => sa.sellerId === s.id))
      .map((s) => {
        const sum = computeSellerSummary(s, state.sales, state.settlements || []);
        return { id: s.id, name: s.name, role: s.role, course: s.course, ...sum };
      });
    const issuedAt = new Date().toISOString();
    const id = generateCode('INF', 6);
    const snapshot = {
      folio: id,
      type,
      issuedAt,
      note,
      roomCode: state.session.roomCode,
      brand: {
        name: state.config.brand.name,
        organizer: state.config.brand.organizer,
        city: state.config.brand.city,
        logoUrl: state.config.brand.logoUrl,
        organizerLogoUrl: state.config.brand.organizerLogoUrl,
      },
      issuedBy: formatActorForAudit(runtime.currentUser),
      viability,
      sellersSummary,
      winners: (state.session.winners || []).map((w) => ({
        roundLabel: w.roundLabel, patternName: w.patternName, cardCode: w.cardCode,
        buyerName: w.buyerName, prizeShare: w.prizeShare, verifiedAt: w.verifiedAt,
      })),
      auditSample: (state.auditLog || []).slice(0, 60).map((l) => ({
        at: l.at, username: l.username, userRole: l.userRole, menu: l.menu, action: l.action, detail: l.detail,
      })),
    };
    const sha256 = await computeReportSealSha256(snapshot);
    const report = {
      id,
      type,
      note,
      issuedAt,
      issuedById: runtime.currentUser?.userId || '',
      issuedByUsername: runtime.currentUser?.username || 'superadmin',
      issuedByName: runtime.currentUser?.name || 'Super Admin',
      issuedByRole: runtime.currentUser?.role || 'superadmin',
      sha256,
      snapshot,
    };
    if (!Array.isArray(state.reports)) state.reports = [];
    state.reports.unshift(report);
    runtime.activeReportId = report.id;
    auditEvent('INFORME_EMITIDO', `Folio ${id} (${type}) sellado SHA-256: ${sha256.slice(0, 16)}…`, 'Informes', { entityType: 'informe', entityId: id });
    persistAndRender();
    showToast(`Informe oficial ${id} emitido y sellado con SHA-256.`, 'success');
  },

  selectReport(reportId) {
    runtime.activeReportId = reportId;
    render();
  },

  auditReportVerification(reportId, ok) {
    auditEvent('INFORME_VERIFICADO', `Folio ${reportId}: integridad SHA-256 ${ok ? 'VÁLIDA' : 'ALTERADA'}`, 'Informes', { entityType: 'informe', entityId: reportId });
    saveState(state);
  },

  // --- CRUD del Diccionario Jocoso Ecuador (1-90) ---
  saveEcuadorCall({ number, phrase, enabled = true }) {
    const n = Math.floor(Number(number));
    if (!Number.isInteger(n) || n < 1 || n > 90) return;
    if (!Array.isArray(state.ecuadorCalls)) state.ecuadorCalls = cloneDefaultEcuadorCalls();
    const cleanPhrase = String(phrase || '').trim().slice(0, 180);
    const existing = state.ecuadorCalls.find((c) => Number(c.number) === n);
    if (existing) {
      existing.phrase = cleanPhrase;
      existing.enabled = Boolean(enabled);
      existing.isCustom = true;
    } else {
      state.ecuadorCalls.push({ number: n, phrase: cleanPhrase, enabled: Boolean(enabled), isCustom: true });
      state.ecuadorCalls.sort((a, b) => Number(a.number) - Number(b.number));
    }
    auditEvent('DICCIONARIO_GUARDADO', `Número ${n}: "${cleanPhrase}" (${enabled ? 'activa' : 'pausada'})`, 'Configuración', { entityType: 'diccionario', entityId: String(n) });
    persistAndRender();
    showToast(`Frase del número ${n} guardada.`, 'success');
  },

  toggleEcuadorCall(number) {
    const entry = (state.ecuadorCalls || []).find((c) => Number(c.number) === Number(number));
    if (!entry) return;
    entry.enabled = entry.enabled === false;
    auditEvent('DICCIONARIO_ESTADO', `Número ${entry.number} → ${entry.enabled ? 'activa' : 'pausada'}`, 'Configuración', { entityType: 'diccionario', entityId: String(entry.number) });
    persistAndRender();
  },

  deleteEcuadorCall(number) {
    const n = Number(number);
    state.ecuadorCalls = (state.ecuadorCalls || []).filter((c) => Number(c.number) !== n);
    auditEvent('DICCIONARIO_ELIMINADO', `Frase jocosa del número ${n} eliminada`, 'Configuración', { entityType: 'diccionario', entityId: String(n) });
    persistAndRender();
    showToast(`Frase del número ${n} eliminada (se cantará solo el número).`, 'info');
  },

  resetEcuadorCalls() {
    state.ecuadorCalls = cloneDefaultEcuadorCalls();
    auditEvent('DICCIONARIO_RESTAURADO', 'Diccionario jocoso Ecuador (1–90) restaurado por defecto', 'Configuración', { entityType: 'diccionario' });
    persistAndRender();
    showToast('Diccionario jocoso Ecuador (1–90) restaurado.', 'success');
  },

  importEcuadorCalls(items) {
    const clean = [];
    const seen = new Set();
    for (const raw of items) {
      const n = Math.floor(Number(raw?.number));
      if (!Number.isInteger(n) || n < 1 || n > 90 || seen.has(n)) continue;
      seen.add(n);
      clean.push({ number: n, phrase: String(raw?.phrase || '').trim().slice(0, 180), enabled: raw?.enabled !== false });
    }
    if (clean.length === 0) {
      showToast('El archivo no contiene entradas válidas (1–90).', 'warning');
      return;
    }
    state.ecuadorCalls = clean.sort((a, b) => a.number - b.number);
    auditEvent('DICCIONARIO_IMPORTADO', `${clean.length} frase(s) importada(s) desde JSON`, 'Configuración', { entityType: 'diccionario' });
    persistAndRender();
    showToast(`Diccionario importado: ${clean.length} frase(s).`, 'success');
  },

  setDictFilters(patch) {
    if (patch.filter !== undefined) runtime.dictFilter = patch.filter;
    if (patch.search !== undefined) runtime.dictSearch = patch.search;
    render();
  },

  setShowDeletedRoles(val) { runtime.showDeletedRoles = Boolean(val); render(); },
  setShowDeletedUsers(val) { runtime.showDeletedUsers = Boolean(val); render(); },
  setShowDeletedSellers(val) { runtime.showDeletedSellers = Boolean(val); render(); },
  setForensicFilters(patch) {
    if (patch.user !== undefined) runtime.forensicUserFilter = patch.user;
    if (patch.menu !== undefined) runtime.forensicMenuFilter = patch.menu;
    if (patch.action !== undefined) runtime.forensicActionFilter = patch.action;
    if (patch.search !== undefined) runtime.forensicSearch = patch.search;
    render();
  },

  async createSale({ buyerName, buyerPhone, buyerCedula = '', course = '', sellerId = '', sellerName = 'Venta directa (Comité)', channel = 'virtual', quantity, bonusQty = 0, amount, commissionPct = 0, commissionAmount, status, paymentMethod, externalTxRef = '' }) {
    const cleanCedula = String(buyerCedula || '').replace(/\D/g, '');
    if (cleanCedula && !isValidEcuadorCedula(cleanCedula)) {
      showToast('La cédula ecuatoriana ingresada no es válida.', 'warning');
      return;
    }
    const buyerIdHash = cleanCedula ? await hashBuyerIdentifier(cleanCedula, state.session.roomCode) : '';
    const buyerIdMasked = cleanCedula ? maskCedula(cleanCedula) : '';
    const cleanRef = String(externalTxRef || '').trim().toUpperCase();
    if (cleanRef) {
      const dupRefSale = state.sales.find(
        (s) => s.status !== 'anulado' && s.externalTxRef && String(s.externalTxRef).trim().toUpperCase() === cleanRef
      );
      if (dupRefSale) {
        showToast(`Alerta anti-fraude: el comprobante "${cleanRef}" ya fue registrado en la venta ${dupRefSale.id}.`, 'danger');
        return;
      }
    }
    const existingCodes = new Set();
    const existingSigs = new Set();
    let totalActiveCards = 0;
    let totalOfficialIssued = 0;
    for (const s of state.sales) {
      if (s.status !== 'anulado') totalActiveCards += (s.cards || []).filter((c) => c.cardType !== 'bonus').length;
      for (const c of s.cards || []) {
        existingCodes.add(c.code);
        if (c.signature) existingSigs.add(c.signature);
        if (c.cardType !== 'bonus') totalOfficialIssued += 1;
      }
    }
    const maxTotal = Number(state.config.game.maxTotalCards) || 0;
    if (maxTotal > 0 && totalActiveCards + quantity > maxTotal) {
      const remaining = Math.max(0, maxTotal - totalActiveCards);
      showToast(`Cupo insuficiente: quedan ${remaining} tabla(s) disponibles de ${maxTotal}. Ajusta el límite en Configuración.`, 'warning');
      return;
    }
    const cards = [];
    for (let i = 0; i < quantity; i++) {
      const card = generateBingoCard({
        variant: state.config.game.variant,
        freeCenter: state.config.game.freeCenter,
        prefix: state.config.game.cardPrefix,
        existingCodes,
        existingSignatures: existingSigs,
        cardType: 'oficial',
        mascotRotationIndex: totalOfficialIssued + i,
      });
      existingCodes.add(card.code);
      existingSigs.add(card.signature);
      cards.push(card);
    }
    const safeBonus = Math.max(0, Math.min(30, Math.floor(Number(bonusQty) || 0)));
    for (let b = 0; b < safeBonus; b++) {
      const bonusCard = generateBingoCard({
        variant: state.config.game.variant,
        freeCenter: state.config.game.freeCenter,
        prefix: `${state.config.game.cardPrefix}B`,
        existingCodes,
        existingSignatures: existingSigs,
        cardType: 'bonus',
      });
      existingCodes.add(bonusCard.code);
      existingSigs.add(bonusCard.signature);
      cards.push(bonusCard);
    }

    const gross = Number(amount) || 0;
    const pct = Math.max(0, Math.min(30, Number(commissionPct) || 0));
    const commAmt = typeof commissionAmount === 'number'
      ? Number(commissionAmount.toFixed(2))
      : Number((gross * (pct / 100)).toFixed(2));
    const netAmt = Number((gross - commAmt).toFixed(2));

    const sale = {
      id: generateCode('VTA', 5),
      createdAt: new Date().toISOString(),
      buyerName,
      buyerPhone,
      buyerIdHash,
      buyerIdMasked,
      course: String(course || '').trim(),
      sellerId: sellerId || '',
      sellerName: sellerName || 'Venta directa (Comité)',
      channel: channel === 'fisico' ? 'fisico' : 'virtual',
      officialQty: quantity,
      bonusQty: safeBonus,
      amount: gross,
      commissionPct: pct,
      commissionAmount: commAmt,
      netAmount: netAmt,
      status,
      paymentMethod,
      externalTxRef: cleanRef,
      cards,
    };

    // Si el vendedor tiene saldo prepagado ("Recargas") activo, descontar el neto tras comisión
    if (sellerId) {
      const sellerObj = (state.sellers || []).find((x) => x.id === sellerId);
      if (sellerObj && typeof sellerObj.prepaidBalance === 'number' && sellerObj.prepaidBalance > 0) {
        sellerObj.prepaidBalance = Number(Math.max(0, sellerObj.prepaidBalance - netAmt).toFixed(2));
        appendAudit(state, 'RECARGA_DESCONTADA', `${sellerObj.id} — ${sellerObj.name}: -${state.config.brand.currencySymbol}${netAmt.toFixed(2)} (saldo ${state.config.brand.currencySymbol}${sellerObj.prepaidBalance.toFixed(2)})`);
      }
    }

    state.sales.unshift(sale);
    const commLog = pct > 0 ? `, com ${pct}% ${state.config.brand.currencySymbol}${commAmt.toFixed(2)}` : '';
    const bonusLog = safeBonus > 0 ? ` + ${safeBonus} BONUS` : '';
    auditEvent('VENTA_CREADA', `${sale.id} • ${sale.sellerName} [${sale.channel}] (${quantity} of.${bonusLog}, ${status}, ${state.config.brand.currencySymbol}${sale.amount.toFixed(2)}${commLog})`, 'Ventas', { entityType: 'venta', entityId: sale.id });
    persistAndRender();
    syncSaleToCloud(state.config.cloud, sale).catch(() => {});
    showToast(`Venta ${sale.id} creada: ${quantity} oficial(es)${bonusLog}.`, 'success');

    if (state.notifications.ntfy?.notifyOnSale) {
      dispatchOperationalNotification({
        eventType: 'sale',
        title: `Nueva venta ${sale.id}`,
        message: `${cards.length} cartón(es) • ${status.toUpperCase()} • ${state.config.brand.currencySymbol}${sale.amount.toFixed(2)}`,
        notificationsConfig: state.notifications,
      }).catch(() => {});
    }
  },

  updateSale(saleId, patch) {
    const sale = state.sales.find((s) => s.id === saleId);
    if (!sale) return;
    const cleanRef = String(patch.externalTxRef || '').trim().toUpperCase();
    if (cleanRef) {
      const dup = state.sales.find((s) => s.id !== saleId && s.status !== 'anulado' && s.externalTxRef && String(s.externalTxRef).toUpperCase() === cleanRef);
      if (dup) {
        showToast(`Alerta anti-fraude: comprobante "${cleanRef}" ya está en ${dup.id}.`, 'danger');
        return;
      }
    }
    const diffs = [];
    if (patch.buyerName !== undefined && patch.buyerName !== sale.buyerName) { diffs.push(`jugador: "${sale.buyerName}" → "${patch.buyerName}"`); sale.buyerName = patch.buyerName; }
    if (patch.course !== undefined && patch.course !== (sale.course || '')) { diffs.push(`curso: "${sale.course || ''}" → "${patch.course}"`); sale.course = patch.course; }
    if (patch.buyerPhone !== undefined && patch.buyerPhone !== (sale.buyerPhone || '')) { diffs.push('teléfono actualizado'); sale.buyerPhone = patch.buyerPhone; }
    if (patch.paymentMethod !== undefined && patch.paymentMethod !== sale.paymentMethod) { diffs.push(`medio: "${sale.paymentMethod}" → "${patch.paymentMethod}"`); sale.paymentMethod = patch.paymentMethod; }
    if (cleanRef !== (sale.externalTxRef || '')) { diffs.push(`ref: "${sale.externalTxRef || '—'}" → "${cleanRef || '—'}"`); sale.externalTxRef = cleanRef; }
    if (patch.sellerId !== undefined && patch.sellerId !== (sale.sellerId || '')) {
      const sl = patch.sellerId ? (state.sellers || []).find((x) => x.id === patch.sellerId) : null;
      const oldName = sale.sellerName || 'Venta directa (Comité)';
      const newName = sl ? sl.name : 'Venta directa (Comité)';
      diffs.push(`vendedor: "${oldName}" → "${newName}"`);
      sale.sellerId = sl ? sl.id : '';
      sale.sellerName = newName;
      sale.commissionPct = sl ? Math.max(0, Math.min(30, Number(sl.commissionPct) || 0)) : 0;
      sale.commissionAmount = Number(((Number(sale.amount) || 0) * (sale.commissionPct / 100)).toFixed(2));
      sale.netAmount = Number(((Number(sale.amount) || 0) - sale.commissionAmount).toFixed(2));
    }
    sale.updatedAt = new Date().toISOString();
    sale.updatedBy = runtime.currentUser?.username || 'admin';
    auditEvent('VENTA_EDITADA', `${sale.id} (${diffs.join(', ') || 'sin cambios'}) • Motivo: ${patch.reason || 'actualización'}`, 'Ventas', { entityType: 'venta', entityId: sale.id });
    persistAndRender();
    showToast(`Venta ${sale.id} actualizada y auditada.`, 'success');
  },

  updateSaleStatus(saleId, newStatus, meta = {}) {
    const sale = state.sales.find((s) => s.id === saleId);
    if (!sale) return;
    const prevStatus = sale.status;
    sale.status = newStatus;
    if (newStatus === 'anulado') {
      sale.cancelReason = String(meta.cancelReason || 'Sin motivo').trim();
      sale.cancelledBy = String(meta.cancelledBy || runtime.currentUser?.name || 'Admin').trim();
      sale.cancelledAt = new Date().toISOString();
      auditEvent('VENTA_ANULADA', `${sale.id} (${sale.sellerName || 'Sin asignar'}) — Motivo: ${sale.cancelReason} • Autorizó: ${sale.cancelledBy}`, 'Ventas', { entityType: 'venta', entityId: sale.id });
    } else if (prevStatus === 'anulado') {
      auditEvent('VENTA_REACTIVADA', `${sale.id}: anulado → ${newStatus} (${meta.reason || 'reactivada'})`, 'Ventas', { entityType: 'venta', entityId: sale.id });
    } else {
      auditEvent('VENTA_ESTADO', `${sale.id}: ${prevStatus} → ${newStatus}`, 'Ventas', { entityType: 'venta', entityId: sale.id });
    }
    persistAndRender();
    syncSaleStatusToCloud(state.config.cloud, sale.id, newStatus, meta).catch(() => {});
    showToast(`Venta ${sale.id} actualizada a "${newStatus}".`, 'success');
  },

  updateSeller(sellerId, patch) {
    const seller = (state.sellers || []).find((s) => s.id === sellerId);
    if (!seller) return;
    const diffs = [];
    for (const [k, label] of [['name', 'nombre'], ['role', 'rol'], ['channel', 'canal'], ['course', 'sector'], ['quota', 'cupo'], ['commissionPct', 'comisión']]) {
      if (patch[k] !== undefined && String(patch[k]) !== String(seller[k] ?? '')) {
        diffs.push(`${label}: "${seller[k] ?? ''}" → "${patch[k]}"`);
        seller[k] = patch[k];
      }
    }
    if (patch.phone !== undefined && patch.phone !== (seller.phone || '')) {
      diffs.push('teléfono actualizado');
      seller.phone = patch.phone;
    }
    seller.updatedAt = new Date().toISOString();
    auditEvent('VENDEDOR_EDITADO', `${seller.id} (${seller.name}): ${diffs.join(', ') || 'sin cambios'}`, 'Vendedores', { entityType: 'vendedor', entityId: seller.id });
    persistAndRender();
    syncSellerToCloud(state.config.cloud, seller).catch(() => {});
    showToast(`Vendedor ${seller.name} actualizado.`, 'success');
  },

  softDeleteSeller(sellerId, reason) {
    const seller = (state.sellers || []).find((s) => s.id === sellerId);
    if (!seller) return;
    seller.status = 'eliminado';
    seller.deleteReason = String(reason || '').trim();
    seller.deletedAt = new Date().toISOString();
    seller.deletedBy = runtime.currentUser?.username || 'admin';
    auditEvent('VENDEDOR_ELIMINADO', `${seller.id} — ${seller.name} archivado. Motivo: ${seller.deleteReason}`, 'Vendedores', { entityType: 'vendedor', entityId: seller.id });
    persistAndRender();
    showToast(`Vendedor ${seller.name} archivado (historial preservado).`, 'info');
  },

  restoreSeller(sellerId) {
    const seller = (state.sellers || []).find((s) => s.id === sellerId);
    if (!seller) return;
    seller.status = 'activo';
    seller.deleteReason = '';
    auditEvent('VENDEDOR_REACTIVADO', `${seller.id} — ${seller.name} reactivado`, 'Vendedores', { entityType: 'vendedor', entityId: seller.id });
    persistAndRender();
    showToast(`Vendedor ${seller.name} reactivado.`, 'success');
  },

  updateSettlement(settlementId, patch) {
    const entry = (state.settlements || []).find((t) => t.id === settlementId);
    if (!entry) return;
    const diffs = [];
    if (patch.amount !== undefined && Number(patch.amount) !== Number(entry.amount)) {
      diffs.push(`monto: $${Number(entry.amount).toFixed(2)} → $${Number(patch.amount).toFixed(2)}`);
      entry.amount = Number(patch.amount);
    }
    if (patch.method !== undefined && patch.method !== entry.method) { diffs.push(`medio: "${entry.method}" → "${patch.method}"`); entry.method = patch.method; }
    if (patch.reference !== undefined && patch.reference !== (entry.reference || '')) { diffs.push(`ref: "${entry.reference || '—'}" → "${patch.reference || '—'}"`); entry.reference = patch.reference; }
    if (patch.receivedBy !== undefined && patch.receivedBy !== entry.receivedBy) { diffs.push(`recibió: "${entry.receivedBy}" → "${patch.receivedBy}"`); entry.receivedBy = patch.receivedBy; }
    entry.updatedAt = new Date().toISOString();
    auditEvent('ENTREGA_EDITADA', `${entry.id} (${entry.sellerName}): ${diffs.join(', ') || 'sin cambios'} • Motivo: ${patch.reason || ''}`, 'Vendedores', { entityType: 'entrega', entityId: entry.id });
    persistAndRender();
    showToast(`Entrega ${entry.id} actualizada y auditada.`, 'success');
  },

  voidSettlement(settlementId, reason) {
    const entry = (state.settlements || []).find((t) => t.id === settlementId);
    if (!entry) return;
    entry.status = 'anulado';
    entry.cancelReason = String(reason || '').trim();
    entry.cancelledBy = runtime.currentUser?.name || runtime.currentUser?.username || 'admin';
    entry.cancelledAt = new Date().toISOString();
    auditEvent('ENTREGA_ANULADA', `${entry.id} (${entry.sellerName} $${Number(entry.amount).toFixed(2)}) — Motivo: ${entry.cancelReason}`, 'Vendedores', { entityType: 'entrega', entityId: entry.id });
    persistAndRender();
    showToast(`Entrega ${entry.id} anulada (historial preservado).`, 'info');
  },

  createSeller({ name, role, channel, course, phone, quota, commissionPct = 0 }) {
    if (!Array.isArray(state.sellers)) state.sellers = [];
    const comm = Math.max(0, Math.min(30, Number(commissionPct) || 0));
    const seller = {
      id: generateCode('VND', 4),
      name,
      role,
      channel,
      course,
      phone,
      quota,
      commissionPct: comm,
      status: 'activo',
      createdAt: new Date().toISOString(),
    };
    state.sellers.unshift(seller);
    appendAudit(state, 'VENDEDOR_CREADO', `${seller.id} — ${seller.name} (${seller.role}, ${seller.channel}, cupo ${seller.quota}, com. ${comm}%)`);
    persistAndRender();
    syncSellerToCloud(state.config.cloud, seller).catch(() => {});
    showToast(`Responsable ${seller.name} (${seller.id}) registrado (${comm}% comisión).`, 'success');
  },

  updateSellerCommission(sellerId, commissionPct) {
    const seller = (state.sellers || []).find((s) => s.id === sellerId);
    if (!seller) return;
    const comm = Math.max(0, Math.min(30, Number(commissionPct) || 0));
    seller.commissionPct = comm;
    appendAudit(state, 'VENDEDOR_COMISION', `${seller.id} — ${seller.name}: comisión ajustada a ${comm}%`);
    persistAndRender();
    syncSellerCommissionToCloud(state.config.cloud, seller.id, comm).catch(() => {});
    showToast(`Comisión de ${seller.name} actualizada a ${comm}%.`, 'success');
  },

  creditSellerPrepaid(sellerId, amount, reference = '') {
    const seller = (state.sellers || []).find((s) => s.id === sellerId);
    const val = Number(amount) || 0;
    if (!seller || val <= 0) return;
    seller.prepaidBalance = Number(((Number(seller.prepaidBalance) || 0) + val).toFixed(2));
    appendAudit(state, 'RECARGA_VENDEDOR', `${seller.id} — ${seller.name}: +${state.config.brand.currencySymbol}${val.toFixed(2)}${reference ? ` (ref: ${reference})` : ''} • saldo ${state.config.brand.currencySymbol}${seller.prepaidBalance.toFixed(2)}`);
    persistAndRender();
    showToast(`Recarga acreditada a ${seller.name}. Saldo: ${state.config.brand.currencySymbol}${seller.prepaidBalance.toFixed(2)}.`, 'success');
  },

  toggleSellerStatus(sellerId) {
    const seller = (state.sellers || []).find((s) => s.id === sellerId);
    if (!seller) return;
    seller.status = seller.status === 'activo' ? 'suspendido' : 'activo';
    appendAudit(state, seller.status === 'activo' ? 'VENDEDOR_REACTIVADO' : 'VENDEDOR_SUSPENDIDO', `${seller.id} — ${seller.name}`);
    persistAndRender();
    showToast(`Estado de ${seller.name}: ${seller.status}.`, 'info');
  },

  createSettlement({ sellerId, amount, method, reference, receivedBy }) {
    if (!Array.isArray(state.settlements)) state.settlements = [];
    const seller = (state.sellers || []).find((s) => s.id === sellerId);
    if (!seller) return;
    const entry = {
      id: generateCode('ARQ', 5),
      sellerId: seller.id,
      sellerName: seller.name,
      amount: Number(amount),
      method,
      reference,
      receivedBy,
      createdAt: new Date().toISOString(),
    };
    state.settlements.unshift(entry);
    appendAudit(state, 'ENTREGA_CAJA', `${entry.id} — ${seller.name} entregó ${state.config.brand.currencySymbol}${entry.amount.toFixed(2)} (${method}${reference ? `, ref: ${reference}` : ''}) a ${receivedBy}`);
    persistAndRender();
    syncSettlementToCloud(state.config.cloud, entry).catch(() => {});
    showToast(`Entrega ${entry.id} registrada correctamente.`, 'success');
  },

  setAuditFilter(filter) {
    runtime.auditFilter = filter || 'todas';
    render();
  },

  exportAuditReportCsv() {
    const sym = state.config.brand.currencySymbol || '$';
    const headers = ['ID Vendedor', 'Nombre', 'Rol', 'Canal', 'Curso / Sector', 'Cupo', 'Comision %', 'Prepago USD', 'Pagadas', 'Reservadas', 'Anuladas', 'Bruto Vendido', 'Comision USD', 'Neto Esperado', 'Entregado', 'Saldo'];
    const rows = (state.sellers || []).map((s) => {
      const sum = computeSellerSummary(s, state.sales, state.settlements || []);
      return [
        s.id, s.name, s.role, s.channel, s.course, s.quota, `${sum.commissionPct}%`,
        `${sym}${(Number(s.prepaidBalance) || 0).toFixed(2)}`,
        sum.paidCards, sum.reservedCards, sum.cancelledCards,
        `${sym}${sum.grossAmount.toFixed(2)}`, `${sym}${sum.commissionAmount.toFixed(2)}`,
        `${sym}${sum.expectedAmount.toFixed(2)}`, `${sym}${sum.deliveredAmount.toFixed(2)}`,
        `${sym}${sum.balance.toFixed(2)}`,
      ].map(escapeCsvCell).join(',');
    });
    const csv = '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `auditoria-vendedores-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  },

  drawNextBall() {
    ensurePoolInitialized();
    if (state.session.remainingPool.length === 0) {
      stopAutoDraw();
      showToast('Todas las bolillas del tablero ya fueron cantadas.', 'info');
      render();
      return;
    }
    const next = state.session.remainingPool.pop();
    state.session.drawnNumbers.push(next);
    state.session.lastBall = next;
    state.session.status = 'en_curso';
    if (!state.session.startedAt) state.session.startedAt = new Date().toISOString();

    if (state.config.game.soundEffectsEnabled) playDrawSound();
    if (state.config.game.voiceEnabled) {
      speakBall(next, state.config.game.variant, {
        rate: state.config.game.voiceRate,
        pitch: state.config.game.voicePitch,
        voiceURI: state.config.game.voiceURI,
        jocosoEnabled: state.config.game.jocosoEnabled !== false,
        dictionary: state.ecuadorCalls,
        ecuadorVoiceId: state.config.game.ecuadorVoiceId || 'luis',
        preferMp3: Boolean(state.config.game.preferMp3Audio),
      });
    }

    appendAudit(state, 'BOLILLA_CANTADA', formatBallLabel(next, state.config.game.variant));
    persistAndRender();
    sendRoomActionToCloud(state.config.cloud, 'mark', { ball: next }).catch(() => {});
  },

  /**
   * Permite marcar o desmarcar manualmente bolillas físicas durante transmisiones
   * en TikTok Live / Facebook Live con tómbola real.
   */
  toggleManualBall(num, onlyMark = false) {
    const n = Number(num);
    const max = String(state.config.game.variant) === '90' ? 90 : 75;
    if (!Number.isInteger(n) || n < 1 || n > max) return;

    ensurePoolInitialized();
    const idx = state.session.drawnNumbers.indexOf(n);

    if (idx !== -1) {
      if (onlyMark) {
        showToast(`La bolilla ${formatBallLabel(n, state.config.game.variant)} ya estaba marcada.`, 'info');
        return;
      }
      state.session.drawnNumbers.splice(idx, 1);
      if (!state.session.remainingPool.includes(n)) {
        state.session.remainingPool.push(n);
      }
      state.session.lastBall = state.session.drawnNumbers.length > 0
        ? state.session.drawnNumbers[state.session.drawnNumbers.length - 1]
        : null;
      appendAudit(state, 'BOLILLA_DESMARCADA', `${formatBallLabel(n, state.config.game.variant)} (corrección manual)`);
      persistAndRender();
      sendRoomActionToCloud(state.config.cloud, 'unmark', { ball: n }).catch(() => {});
      showToast(`Bolilla ${formatBallLabel(n, state.config.game.variant)} desmarcada.`, 'info');
      return;
    }

    state.session.drawnNumbers.push(n);
    state.session.remainingPool = state.session.remainingPool.filter((x) => x !== n);
    state.session.lastBall = n;
    state.session.status = 'en_curso';
    if (!state.session.startedAt) state.session.startedAt = new Date().toISOString();

    if (state.config.game.soundEffectsEnabled) playDrawSound();
    if (state.config.game.voiceEnabled) {
      speakBall(n, state.config.game.variant, {
        rate: state.config.game.voiceRate,
        pitch: state.config.game.voicePitch,
        voiceURI: state.config.game.voiceURI,
        jocosoEnabled: state.config.game.jocosoEnabled !== false,
        dictionary: state.ecuadorCalls,
        ecuadorVoiceId: state.config.game.ecuadorVoiceId || 'luis',
        preferMp3: Boolean(state.config.game.preferMp3Audio),
      });
    }

    appendAudit(state, 'BOLILLA_FISICA_MARCADA', formatBallLabel(n, state.config.game.variant));
    persistAndRender();
    sendRoomActionToCloud(state.config.cloud, 'mark', { ball: n }).catch(() => {});
  },

  undoLastBall() {
    if (state.session.drawnNumbers.length === 0) return;
    const removed = state.session.drawnNumbers.pop();
    if (!state.session.remainingPool.includes(removed)) {
      state.session.remainingPool.push(removed);
    }
    state.session.lastBall = state.session.drawnNumbers.length > 0
      ? state.session.drawnNumbers[state.session.drawnNumbers.length - 1]
      : null;
    appendAudit(state, 'BOLILLA_DESHECHA', formatBallLabel(removed, state.config.game.variant));
    persistAndRender();
    sendRoomActionToCloud(state.config.cloud, 'undo', {}).catch(() => {});
    showToast(`Se deshizo la última bolilla (${formatBallLabel(removed, state.config.game.variant)}).`, 'info');
  },

  toggleAutoDraw() {
    if (runtime.autoDrawActive) {
      stopAutoDraw();
      render();
      return;
    }
    runtime.autoDrawActive = true;
    const ms = Math.max(2000, (Number(state.config.game.autoDrawIntervalSec) || 5) * 1000);
    actions.drawNextBall();
    runtime.autoDrawTimer = setInterval(() => {
      actions.drawNextBall();
    }, ms);
    render();
  },

  resetBoard() {
    stopAutoDraw();
    state.session.drawnNumbers = [];
    state.session.remainingPool = buildPool(state.config.game.variant);
    state.session.lastBall = null;
    state.session.status = 'esperando';
    state.session.startedAt = null;
    state.session.endedAt = null;
    appendAudit(state, 'BOLILLERO_REINICIADO', `Variante ${state.config.game.variant}`);
    persistAndRender();
    sendRoomActionToCloud(state.config.cloud, 'reset', { variant: state.config.game.variant }).catch(() => {});
    showToast('Bolillero reiniciado con nuevo orden criptográfico.', 'success');
  },

  setActivePattern(patternId) {
    state.config.game.activePatternId = patternId;
    appendAudit(state, 'PATRON_CAMBIADO', patternId);
    persistAndRender();
    showToast('Modalidad ganadora actualizada.', 'info');
  },

  toggleCustomPatternCell(r, c) {
    const mat = state.config.game.customPatternMatrix.map((row) => [...row]);
    mat[r][c] = mat[r][c] ? 0 : 1;
    state.config.game.customPatternMatrix = mat;
    persistAndRender();
  },

  selectRound(index) {
    const rounds = state.config.game.roundSequence || [];
    if (index < 0 || index >= rounds.length) return;
    state.config.game.activeRoundIndex = index;
    state.config.game.activePatternId = rounds[index].patternId || state.config.game.activePatternId;
    appendAudit(state, 'RONDA_ACTIVADA', rounds[index].label);
    persistAndRender();
    sendRoomActionToCloud(state.config.cloud, 'round', {
      activeRoundIndex: index,
      activePatternId: state.config.game.activePatternId,
    }).catch(() => {});
    showToast(`Ronda activa: ${rounds[index].label}`, 'info');
  },

  advanceRound(resetBolillero = false) {
    const rounds = state.config.game.roundSequence || [];
    const nextIdx = Math.min(rounds.length - 1, (Number(state.config.game.activeRoundIndex) || 0) + 1);
    state.config.game.activeRoundIndex = nextIdx;
    state.config.game.activePatternId = rounds[nextIdx].patternId;
    if (resetBolillero) {
      stopAutoDraw();
      state.session.drawnNumbers = [];
      state.session.remainingPool = buildPool(state.config.game.variant);
      state.session.lastBall = null;
      sendRoomActionToCloud(state.config.cloud, 'reset', { variant: state.config.game.variant }).catch(() => {});
    }
    sendRoomActionToCloud(state.config.cloud, 'round', {
      activeRoundIndex: nextIdx,
      activePatternId: state.config.game.activePatternId,
    }).catch(() => {});
    appendAudit(state, 'RONDA_AVANZADA', `${rounds[nextIdx].label} (reinicio=${resetBolillero})`);
    persistAndRender();
    showToast(`Avanzaste a ${rounds[nextIdx].label}.`, 'success');
  },

  addRound() {
    const nextNum = (state.config.game.roundSequence?.length || 0) + 1;
    const defaultPat = state.config.game.variant === '90' ? 'linea-90' : 'quina-linea';
    state.config.game.roundSequence.push({
      id: `ronda-${Date.now()}`,
      label: `Ronda ${nextNum}`,
      patternId: defaultPat,
      prizeLabel: 'Por definir',
      prizeAmount: 0,
      maxWinners: 1,
    });
    persistAndRender();
    showToast(`Ronda ${nextNum} agregada.`, 'success');
  },

  updateRound(index, patch) {
    const round = state.config.game.roundSequence?.[index];
    if (!round) return;
    Object.assign(round, patch);
    if (index === state.config.game.activeRoundIndex && patch.patternId) {
      state.config.game.activePatternId = patch.patternId;
    }
    persistAndRender();
  },

  deleteRound(index) {
    if ((state.config.game.roundSequence?.length || 0) <= 1) return;
    state.config.game.roundSequence.splice(index, 1);
    if (state.config.game.activeRoundIndex >= state.config.game.roundSequence.length) {
      state.config.game.activeRoundIndex = state.config.game.roundSequence.length - 1;
    }
    persistAndRender();
    showToast('Ronda eliminada.', 'info');
  },

  registerWinner({ buyerName, buyerPhone = '', cardCode, patternName }) {
    const policy = state.config.game.winnerPolicy || { mode: 'empates', maxWinnersPerRound: 3, splitPrizeOnTie: true, pauseAutoDrawOnWinner: true };
    const roundIndex = Math.max(0, Number(state.config.game.activeRoundIndex) || 0);
    const activeRound = getActiveRound(state.config.game);
    const bonusAllowed = Array.isArray(state.config.game.bonusAllowedPatterns)
      ? state.config.game.bonusAllowedPatterns
      : ['quina-linea', 'cuatro-esquinas', 'cruz', 'linea-90'];

    // Validar que una tabla BONUS jamás gane el Premio Mayor / rondas no permitidas
    for (const s of state.sales) {
      const c = (s.cards || []).find((x) => x.code === cardCode);
      if (c && c.cardType === 'bonus' && !bonusAllowed.includes(state.config.game.activePatternId)) {
        showToast(`La tabla ${cardCode} es BONUS (SOLO QUINAS) y no participa en "${activeRound.label}".`, 'warning');
        return;
      }
    }
    const roundWinners = state.session.winners.filter((w) => Number(w.roundIndex) === roundIndex);

    if (policy.mode === 'unico' && roundWinners.length >= 1) {
      showToast('Modo ganador único activo: esta ronda ya tiene ganador. Avanza a la siguiente ronda o cambia la regla.', 'warning');
      return;
    }
    if (policy.mode === 'puestos' && roundWinners.length >= (Number(policy.maxWinnersPerRound) || 3)) {
      showToast(`Se alcanzó el máximo de ${policy.maxWinnersPerRound} puesto(s) para esta ronda.`, 'warning');
      return;
    }
    const exists = state.session.winners.some((w) => w.cardCode === cardCode && Number(w.roundIndex) === roundIndex && w.patternName === patternName);
    if (exists) {
      showToast('Este cartón ya está registrado como ganador en esta ronda.', 'warning');
      return;
    }

    if (policy.pauseAutoDrawOnWinner !== false) stopAutoDraw();

    const placeNum = roundWinners.length + 1;
    const placeLabel =
      policy.mode === 'puestos'
        ? `${placeNum}.º Premio`
        : policy.mode === 'empates' && roundWinners.length > 0
          ? 'Empate'
          : 'Ganador';

    const winner = {
      id: generateCode('WIN', 5),
      roundIndex,
      roundLabel: activeRound.label,
      patternName,
      cardCode,
      buyerName,
      buyerPhone,
      placeLabel,
      winningBallLabel: state.session.lastBall !== null ? formatBallLabel(state.session.lastBall, state.config.game.variant) : '—',
      prizeShare: Number(activeRound.prizeAmount) || 0,
      verifiedAt: new Date().toISOString(),
    };
    state.session.winners.unshift(winner);
    recalculateRoundPrizeShares(roundIndex);

    playBingoFanfare();
    if (state.config.game.voiceEnabled) {
      speakAnnouncement(`¡Bingo verificado! ${placeLabel}: felicitaciones a ${buyerName}, cartón ${cardCode}.`);
    }
    appendAudit(state, 'GANADOR_VERIFICADO', `${cardCode} (${buyerName}) — ${activeRound.label} [${placeLabel}]`);
    persistAndRender();
    showToast(`¡${placeLabel} registrado: ${buyerName} (${cardCode})!`, 'success');

    if (state.notifications.ntfy?.notifyOnClaim) {
      dispatchOperationalNotification({
        eventType: 'claim',
        title: `¡BINGO! ${placeLabel} — ${cardCode}`,
        message: `${activeRound.label} • ${patternName}.`,
        notificationsConfig: state.notifications,
      }).catch(() => {});
    }
  },

  removeWinner(idOrCode, patternName) {
    const idx = state.session.winners.findIndex((w) => w.id === idOrCode || (w.cardCode === idOrCode && w.patternName === patternName));
    if (idx === -1) return;
    const [removed] = state.session.winners.splice(idx, 1);
    recalculateRoundPrizeShares(removed.roundIndex);
    appendAudit(state, 'GANADOR_QUITADO', `${removed.cardCode} (${removed.buyerName})`);
    persistAndRender();
    showToast(`Se quitó el registro de ${removed.cardCode}.`, 'info');
  },

  drawReintegroMascot() {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    const mascot = REINTEGRO_MASCOTS[arr[0] % REINTEGRO_MASCOTS.length];
    state.session.reintegroMascot = { ...mascot, drawnAt: new Date().toISOString() };
    appendAudit(state, 'REINTEGRO_SORTEADO', `Mascota de reintegro: ${mascot.emoji} ${mascot.name} (sin salida de efectivo)`);
    playBingoFanfare();
    if (state.config.game.voiceEnabled) {
      speakAnnouncement(`Mascota de reintegro de hoy: ${mascot.name}. Quien tenga esta figura recibe una tabla bonus para el próximo viernes.`);
    }
    persistAndRender();
    showToast(`Mascota de reintegro: ${mascot.emoji} ${mascot.name}`, 'success');
  },

  applyTenantPreset(preset) {
    if (!preset) return;
    state.config.brand = { ...state.config.brand, ...preset.brand };
    state.config.themeId = preset.themeId || state.config.themeId;
    if (preset.cardPrefix) state.config.game.cardPrefix = preset.cardPrefix;
    if (preset.roomCode) {
      state.config.cloud.roomCode = preset.roomCode;
      state.session.roomCode = preset.roomCode;
    }
    appendAudit(state, 'PERFIL_MARCA_APLICADO', preset.label);
    persistAndRender();
    showToast(`Perfil aplicado: ${preset.label}`, 'success');
  },

  applyImportedBrandProfile(profile) {
    if (profile.brand) state.config.brand = { ...state.config.brand, ...profile.brand };
    if (profile.themeId) state.config.themeId = profile.themeId;
    if (profile.cardPrefix) state.config.game.cardPrefix = profile.cardPrefix;
    if (typeof profile.cardPrice === 'number') state.config.game.cardPrice = profile.cardPrice;
    if (profile.bundlePromo) state.config.game.bundlePromo = profile.bundlePromo;
    if (profile.winnerPolicy) state.config.game.winnerPolicy = { ...state.config.game.winnerPolicy, ...profile.winnerPolicy };
    if (Array.isArray(profile.roundSequence) && profile.roundSequence.length > 0) {
      state.config.game.roundSequence = profile.roundSequence;
      state.config.game.activeRoundIndex = 0;
    }
    if (profile.roomCode) {
      state.config.cloud.roomCode = profile.roomCode;
      state.session.roomCode = profile.roomCode;
    }
    appendAudit(state, 'PERFIL_IMPORTADO', state.config.brand.name);
    persistAndRender();
    showToast(`Perfil importado: ${state.config.brand.name}`, 'success');
  },

  loadPlayerCardByCode(code) {
    const clean = code.toUpperCase();
    for (const s of state.sales) {
      if (s.status === 'anulado') continue;
      const found = (s.cards || []).find((c) => c.code.toUpperCase() === clean);
      if (found) {
        if (!state.playerCards.some((x) => x.code === found.code)) {
          state.playerCards.unshift(found);
          persistAndRender();
        }
        showToast(`Cartón ${found.code} cargado.`, 'success');
        return;
      }
    }
    showToast(`No se encontró el cartón ${clean} en esta sesión local. Usa el enlace completo recibido por WhatsApp.`, 'warning');
  },

  async recoverPlayerCards(query) {
    const raw = String(query || '').trim();
    const qUpper = raw.toUpperCase();
    const digits = raw.replace(/\D/g, '');
    const normalizedPhone = normalizeEcuadorPhoneFull(raw);
    const isExactCedula = digits.length === 10 && digits === raw.replace(/[\s-]/g, '');

    if (isExactCedula && !isValidEcuadorCedula(digits) && !normalizedPhone) {
      showToast('Cédula no válida. Verifica los 10 dígitos o ingresa tu celular completo (ej. 0991234567).', 'warning');
      return;
    }
    if (!normalizedPhone && !isExactCedula && !/^[A-Z]{2,5}-[A-Z0-9]{4,}$/.test(qUpper)) {
      showToast('Por privacidad (LOPDP), ingresa tu código exacto (LST-XXXXXX), tu celular COMPLETO (10 dígitos) o tu cédula (10 dígitos).', 'warning');
      return;
    }

    const queryCedulaHash = isExactCedula ? await hashBuyerIdentifier(digits, state.session.roomCode) : '';
    let recovered = 0;

    for (const s of state.sales) {
      if (s.status === 'anulado') continue;
      const salePhoneNorm = normalizeEcuadorPhoneFull(s.buyerPhone);
      const matchPhone = Boolean(normalizedPhone && salePhoneNorm && salePhoneNorm === normalizedPhone);
      const matchCedula = Boolean(queryCedulaHash && s.buyerIdHash && s.buyerIdHash === queryCedulaHash);
      const matchCode = (s.cards || []).some((c) => c.code.toUpperCase() === qUpper);
      if (matchCode || matchPhone || matchCedula) {
        for (const c of s.cards || []) {
          if (!state.playerCards.some((x) => x.code === c.code)) {
            state.playerCards.push(c);
            recovered += 1;
          }
        }
      }
    }
    if (recovered > 0) {
      if (state.playerCards.length >= 4) runtime.playerCompactMode = true;
      persistAndRender();
      showToast(`Se recuperaron ${recovered} tabla(s) activa(s) en tu pantalla.`, 'success');
    } else {
      showToast('No encontramos tablas activas con ese dato exacto en esta sesión local. Verifica tu celular completo, cédula o código.', 'warning');
    }
  },

  addDemoPracticeCard() {
    const card = generateBingoCard({
      variant: state.config.game.variant,
      freeCenter: state.config.game.freeCenter,
      prefix: 'PRAC',
    });
    state.playerCards.unshift(card);
    persistAndRender();
    showToast(`Cartón de práctica ${card.code} generado.`, 'success');
  },

  removePlayerCard(code) {
    state.playerCards = state.playerCards.filter((c) => c.code !== code);
    persistAndRender();
  },

  togglePlayerMark(cardCode, num) {
    let set = runtime.manualMarksByCard.get(cardCode);
    if (!set) {
      set = new Set();
      runtime.manualMarksByCard.set(cardCode, set);
    }
    if (set.has(num)) set.delete(num);
    else set.add(num);
    render();
  },

  setPlayerAutoMark(enabled) {
    runtime.playerAutoMark = Boolean(enabled);
    render();
  },

  setPlayerSortByBest(enabled) {
    runtime.playerSortByBest = Boolean(enabled);
    render();
  },

  togglePlayerCompactMode() {
    runtime.playerCompactMode = !runtime.playerCompactMode;
    render();
  },

  togglePlayerBoard() {
    runtime.playerShowBoard = !runtime.playerShowBoard;
    render();
  },

  togglePlayerLocalBall(num) {
    const n = Number(num);
    const max = String(state.config.game.variant) === '90' ? 90 : 75;
    if (!Number.isInteger(n) || n < 1 || n > max) return;
    const idx = runtime.playerLocalBalls.indexOf(n);
    if (idx !== -1) {
      runtime.playerLocalBalls.splice(idx, 1);
      showToast(`Se quitó la bolilla ${formatBallLabel(n, state.config.game.variant)} de tus tablas.`, 'info');
    } else {
      runtime.playerLocalBalls.push(n);
      if (state.config.game.soundEffectsEnabled) playDrawSound();
      showToast(`Bolilla ${formatBallLabel(n, state.config.game.variant)} marcada en todas tus tablas.`, 'success');
    }
    render();
  },

  undoLastPlayerLocalBall() {
    if (runtime.playerLocalBalls.length === 0) return;
    const removed = runtime.playerLocalBalls.pop();
    showToast(`Se deshizo la última bolilla anotada (${formatBallLabel(removed, state.config.game.variant)}).`, 'info');
    render();
  },

  refreshPlayerView() {
    const latest = loadState();
    state.config = latest.config;
    state.session = latest.session;
    state.sales = latest.sales;
    state.payments = latest.payments;
    state.notifications = latest.notifications;
    showToast(
      `Vista actualizada (${state.session.drawnNumbers.length} bolilla(s) oficial(es) en sala).`,
      'success'
    );
    render();
  },

  addPlayerLocalBall(num) {
    const n = Number(num);
    if (!runtime.playerLocalBalls.includes(n)) {
      runtime.playerLocalBalls.push(n);
      if (state.config.game.soundEffectsEnabled) playDrawSound();
      showToast(`Bolilla ${formatBallLabel(n, state.config.game.variant)} marcada en todas tus tablas.`, 'success');
    } else {
      showToast(`La bolilla ${formatBallLabel(n, state.config.game.variant)} ya estaba anotada.`, 'info');
    }
    render();
  },

  clearPlayerLocalBalls() {
    runtime.playerLocalBalls = [];
    showToast('Se limpiaron tus bolillas anotadas.', 'info');
    render();
  },

  claimBingoFromPlayer(card) {
    const bonusAllowed = Array.isArray(state.config.game.bonusAllowedPatterns)
      ? state.config.game.bonusAllowedPatterns
      : ['quina-linea', 'linea-90'];
    if (card?.cardType === 'bonus' && !bonusAllowed.includes(state.config.game.activePatternId)) {
      showToast('Esta tabla BONUS participa únicamente en rondas de Quinas.', 'warning');
      return;
    }
    const res = evaluateCardPattern(card, state.session.drawnNumbers, state.config.game.activePatternId, state.config.game.customPatternMatrix);
    if (!res.isWinner) return;
    playBingoFanfare();
    dispatchOperationalNotification({
      eventType: 'claim',
      title: `Reclamo de BINGO: ${card.code}`,
      message: `Un jugador reclama ${res.patternName} (${res.detail}) con cartón ${card.code}.`,
      notificationsConfig: state.notifications,
    }).catch(() => {});
  },

  updateConfigPatch(patch, resetPool = false) {
    deepAssign(state.config, patch);
    if (patch.cloud?.roomCode) state.session.roomCode = patch.cloud.roomCode;
    if (resetPool) {
      state.session.drawnNumbers = [];
      state.session.remainingPool = buildPool(state.config.game.variant);
      state.session.lastBall = null;
      state.playerCards = [];
    }
    applyTheme();
    connectCloudRoom({
      cloudConfig: state.config.cloud,
      onEvent: handleCloudEvent,
      onStatus: (st) => {
        runtime.cloudStatus = st;
      },
    });
    persistAndRender();
  },

  updateNotificationsPatch(patch) {
    deepAssign(state.notifications, patch);
    persistAndRender();
  },

  updatePaymentsPatch(patch) {
    deepAssign(state.payments, patch);
    persistAndRender();
  },

  updatePrintConfig(patch, rerender = true) {
    runtime.printConfig = { ...runtime.printConfig, ...patch };
    if (rerender) render();
  },

  generatePrintBatch(quantity) {
    const existingCodes = new Set();
    const existingSigs = new Set();
    for (const s of state.sales) {
      for (const c of s.cards || []) {
        existingCodes.add(c.code);
        if (c.signature) existingSigs.add(c.signature);
      }
    }
    const batch = [];
    for (let i = 0; i < quantity; i++) {
      const card = generateBingoCard({
        variant: state.config.game.variant,
        freeCenter: state.config.game.freeCenter,
        prefix: state.config.game.cardPrefix,
        existingCodes,
        existingSignatures: existingSigs,
      });
      existingCodes.add(card.code);
      existingSigs.add(card.signature);
      batch.push(card);
    }
    runtime.printBatch = batch;
    runtime.printConfig.quantity = quantity;
    runtime.printConfig.source = 'batch';
    showToast(`Lote generado: ${batch.length} tabla(s) única(s) sin repetir.`, 'success');
    render();
  },

  registerPrintBatchAsSales() {
    if (runtime.printBatch.length === 0) return;
    const activeCount = state.sales
      .filter((s) => s.status !== 'anulado')
      .reduce((sum, s) => sum + (s.cards || []).filter((c) => c.cardType !== 'bonus').length, 0);
    const maxTotal = Number(state.config.game.maxTotalCards) || 0;
    if (maxTotal > 0 && activeCount + runtime.printBatch.length > maxTotal) {
      showToast(`El lote excede el cupo máximo de ${maxTotal} tablas (disponibles: ${Math.max(0, maxTotal - activeCount)}).`, 'warning');
      return;
    }
    const label = runtime.printConfig.courseTag?.trim() || 'Lote impreso (por asignar)';
    const chosenSeller = (state.sellers || []).find((s) => s.id === runtime.printConfig.sellerId);
    const sale = {
      id: generateCode('IMP', 5),
      createdAt: new Date().toISOString(),
      buyerName: label,
      buyerPhone: '',
      course: runtime.printConfig.courseTag?.trim() || '',
      sellerId: chosenSeller ? chosenSeller.id : '',
      sellerName: chosenSeller ? chosenSeller.name : 'Venta directa (Comité)',
      channel: 'fisico',
      amount: Number((runtime.printBatch.length * Number(state.config.game.cardPrice || 0)).toFixed(2)),
      status: 'reservado',
      paymentMethod: 'Impreso / En efectivo',
      cards: [...runtime.printBatch],
    };
    state.sales.unshift(sale);
    appendAudit(state, 'LOTE_IMPRESO_REGISTRADO', `${sale.id} • ${sale.sellerName} (${sale.cards.length} tablas físicas para ${label})`);
    runtime.printBatch = [];
    runtime.printConfig.source = 'sales';
    persistAndRender();
    syncSaleToCloud(state.config.cloud, sale).catch(() => {});
    showToast(`Lote ${sale.id} registrado en Ventas (${sale.cards.length} tablas listas para verificar en Locutor).`, 'success');
  },

  exportPrintBatchCsv(cards) {
    const headers = ['N', 'Codigo', 'Tipo', 'Variante', 'Semilla', 'Curso/Lote', 'Comprador'];
    const rows = cards.map((c, idx) => [
      idx + 1,
      c.code,
      c.cardType === 'bonus' ? 'BONUS' : 'OFICIAL',
      c.variant,
      c.seed,
      c.course || runtime.printConfig.courseTag || '',
      c.buyerName || '',
    ].map(escapeCsvCell).join(','));
    const csv = '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `codigos-tablas-impresas-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  },
};

function handleCloudEvent(evt) {
  if (!evt || typeof evt !== 'object') return;
  if (evt.type === 'ROOM_STATE' && evt.session) {
    state.session = { ...state.session, ...evt.session };
    render();
  }
}

function renderHeader() {
  const brandTitle = document.getElementById('header-brand-title');
  const brandSub = document.getElementById('header-brand-sub');
  const logoImg = document.getElementById('header-brand-logo');
  const orgLogoImg = document.getElementById('header-organizer-logo');

  if (brandTitle) brandTitle.textContent = state.config.brand.name;
  if (brandSub) {
    const parts = [state.config.brand.organizer, state.config.brand.city || `Sala ${state.session.roomCode}`].filter(Boolean);
    brandSub.textContent = parts.join(' • ');
  }
  if (logoImg) {
    if (state.config.brand.logoUrl) {
      logoImg.src = state.config.brand.logoUrl;
      logoImg.alt = state.config.brand.logoAlt || state.config.brand.name;
      logoImg.hidden = false;
    } else {
      logoImg.hidden = true;
    }
  }
  if (orgLogoImg) {
    if (state.config.brand.organizerLogoUrl) {
      orgLogoImg.src = state.config.brand.organizerLogoUrl;
      orgLogoImg.alt = state.config.brand.organizerLogoAlt || state.config.brand.organizer;
      orgLogoImg.hidden = false;
    } else {
      orgLogoImg.hidden = true;
    }
  }

  const nav = document.getElementById('main-nav');
  if (!nav) return;
  clearEl(nav);
  for (const item of getVisibleNavItems(runtime.roleMode, runtime.currentUser)) {
    nav.appendChild(
      h(
        'button',
        {
          type: 'button',
          className: 'nav-btn',
          'aria-current': runtime.activeView === item.id ? 'page' : null,
          onClick: () => actions.navigate(item.id),
        },
        item.label
      )
    );
  }

  const userSlot = document.getElementById('header-user-slot');
  if (userSlot) {
    clearEl(userSlot);
    if (runtime.currentUser && runtime.roleMode !== 'jugador') {
      const rDef = getRoleDefinition(runtime.currentUser.role, state.roles);
      userSlot.appendChild(
        h(
          'div',
          { className: 'user-session-pill' },
          h('span', { className: `badge ${rDef.badge || 'badge-neutral'}` }, rDef.label),
          h('strong', { style: 'font-size:0.82rem;' }, runtime.currentUser.username),
          h('button', { type: 'button', className: 'btn btn-sm', onClick: () => actions.logoutUser() }, 'Salir')
        )
      );
    }
  }
}

function render() {
  applyTheme();
  renderHeader();
  const main = document.getElementById('main-content');
  if (!main) return;
  clearEl(main);

  const adminLink = document.getElementById('admin-access-link');
  if (adminLink) adminLink.hidden = runtime.roleMode === 'admin' && Boolean(runtime.currentUser);

  // Puerta de seguridad para vistas de operadores/vendedores (jugador y TV público siguen libres)
  const needsAuth = runtime.roleMode !== 'jugador';
  if (needsAuth && !runtime.currentUser) {
    main.appendChild(renderLoginView({ state, actions, runtime }));
    return;
  }

  // Asegurar que el usuario autenticado no acceda a vistas fuera de su rol
  if (runtime.currentUser && runtime.roleMode !== 'jugador') {
    const allowed = getAllowedViewsForUserRole(runtime.currentUser.role, state.roles);
    if (!allowed.includes(runtime.activeView)) {
      runtime.activeView = allowed[0];
    }
  }

  let viewNode;
  switch (runtime.activeView) {
    case 'ventas':
      viewNode = renderPosView({ state, actions, runtime, simplifiedSellerMode: resolveRoleId(runtime.currentUser?.role) === 'vendedor' || runtime.roleMode === 'vendedor' });
      break;
    case 'vendedores':
      viewNode = renderSellersView({ state, actions, runtime });
      break;
    case 'informes':
      viewNode = renderReportsView({ state, actions, runtime });
      break;
    case 'usuarios':
      viewNode = renderUsersView({ state, actions, runtime });
      break;
    case 'imprimir':
      viewNode = renderPrintView({ state, actions, runtime });
      break;
    case 'locutor':
      viewNode = renderCallerView({ state, actions, runtime });
      break;
    case 'jugador':
      viewNode = renderPlayerView({ state, actions, runtime });
      break;
    case 'tv':
      viewNode = renderTvView({ state, actions, roleMode: runtime.roleMode });
      break;
    case 'config':
      viewNode = renderSettingsView({ state, actions, runtime });
      break;
    default:
      viewNode = renderDashboardView({ state, actions });
  }
  main.appendChild(viewNode);
}

function hydrateFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const view = params.get('vista');
  const modo = params.get('modo');

  if (modo === 'admin') {
    runtime.roleMode = 'admin';
  } else if (view === 'jugador') {
    runtime.roleMode = 'jugador';
    runtime.activeView = 'jugador';
  } else if (view === 'vendedor') {
    runtime.roleMode = 'vendedor';
    runtime.activeView = 'ventas';
  } else if (view === 'tv' && params.get('sala')) {
    runtime.roleMode = 'jugador';
    runtime.activeView = 'tv';
  }

  const allowed = getVisibleNavItems(runtime.roleMode, runtime.currentUser);
  if (view && allowed.some((n) => n.id === view)) {
    runtime.activeView = view;
  }

  const bundleParam = params.get('tablas');
  if (bundleParam) {
    const entries = bundleParam.split(',').slice(0, 30);
    let loadedCount = 0;
    for (const raw of entries) {
      const [bCode, bVar, bLibre, bSeed, bType, bMascot] = raw.split('~');
      if (!bCode || !bSeed) continue;
      const reconstructed = reconstructCardFromParams({
        code: bCode,
        variant: bVar || state.config.game.variant,
        freeCenter: bLibre !== '0',
        seed: bSeed,
        cardType: bType === 'b' ? 'bonus' : 'oficial',
        mascotId: bMascot || '',
      });
      if (reconstructed && !state.playerCards.some((c) => c.code === reconstructed.code)) {
        state.playerCards.push(reconstructed);
        loadedCount += 1;
      }
    }
    if (loadedCount > 0) saveState(state);
    if (state.playerCards.length >= 4) runtime.playerCompactMode = true;
    runtime.roleMode = 'jugador';
    runtime.activeView = 'jugador';
  }

  const seed = params.get('sem');
  const code = params.get('codigo');
  if (seed && code) {
    const reconstructed = reconstructCardFromParams({
      code,
      variant: params.get('var') || state.config.game.variant,
      freeCenter: params.get('libre') !== '0',
      seed,
      cardType: params.get('tipo') === 'b' ? 'bonus' : 'oficial',
      mascotId: params.get('masc') || '',
    });
    if (reconstructed && !state.playerCards.some((c) => c.code === reconstructed.code)) {
      state.playerCards.unshift(reconstructed);
      saveState(state);
    }
    runtime.roleMode = 'jugador';
    runtime.activeView = 'jugador';
  }
}

subscribeUpdates((payload) => {
  if (!payload || payload.type !== 'STATE_UPDATED') return;
  const latest = loadState();
  state.config = latest.config;
  state.session = latest.session;
  state.sales = latest.sales;
  state.payments = latest.payments;
  state.notifications = latest.notifications;
  state.sellers = latest.sellers || [];
  state.roles = latest.roles || state.roles;
  state.users = latest.users || [];
  state.reports = latest.reports || [];
  state.ecuadorCalls = Array.isArray(latest.ecuadorCalls) ? latest.ecuadorCalls : state.ecuadorCalls;
  state.settlements = latest.settlements || [];
  state.auditLog = latest.auditLog || [];
  render();
});

document.getElementById('app-dialog-close')?.addEventListener('click', () => {
  document.getElementById('app-dialog')?.close();
});

if ('serviceWorker' in navigator && (window.location.protocol === 'https:' || window.location.hostname === 'localhost')) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

ensurePoolInitialized();
hydrateFromUrl();
connectCloudRoom({
  cloudConfig: state.config.cloud,
  onEvent: handleCloudEvent,
  onStatus: (st) => {
    runtime.cloudStatus = st;
  },
});
render();
