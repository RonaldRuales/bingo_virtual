-- Esquema completo SQLite para Cloudflare D1 (Free Tier: 5M lecturas/día, 100k escrituras/día, 5 GB)
-- Actualizado v1.11.0: vendedores, comisiones (%), sectores/cantones, arqueos,
-- cursos, canal físico/virtual, anulaciones auditables, rondas y bolillas manuales.

CREATE TABLE IF NOT EXISTS rooms (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  variant TEXT NOT NULL CHECK (variant IN ('75', '90')) DEFAULT '75',
  active_pattern_id TEXT NOT NULL DEFAULT 'quina-linea',
  active_round_index INTEGER NOT NULL DEFAULT 0,
  card_price REAL NOT NULL DEFAULT 1.0,
  max_total_cards INTEGER NOT NULL DEFAULT 700,
  total_courses INTEGER NOT NULL DEFAULT 26,
  round_sequence_json TEXT DEFAULT '[]',
  winner_policy_json TEXT DEFAULT '{}',
  status TEXT NOT NULL CHECK (status IN ('esperando', 'en_curso', 'pausado', 'finalizado')) DEFAULT 'esperando',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sellers (
  id TEXT PRIMARY KEY,
  room_code TEXT NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'Delegado de curso',
  channel TEXT NOT NULL CHECK (channel IN ('fisico', 'virtual', 'ambos')) DEFAULT 'ambos',
  course_or_sector TEXT DEFAULT '',
  phone_masked TEXT DEFAULT '',
  quota INTEGER NOT NULL DEFAULT 0,
  commission_pct REAL NOT NULL CHECK (commission_pct >= 0 AND commission_pct <= 50) DEFAULT 0,
  prepaid_balance REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL CHECK (status IN ('activo', 'suspendido', 'eliminado')) DEFAULT 'activo',
  delete_reason TEXT DEFAULT '',
  deleted_by TEXT DEFAULT '',
  deleted_at TEXT DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sellers_room ON sellers (room_code, status);

CREATE TABLE IF NOT EXISTS roles (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  description TEXT DEFAULT '',
  badge TEXT DEFAULT 'badge-neutral',
  menus_json TEXT NOT NULL DEFAULT '[]',
  capabilities_json TEXT NOT NULL DEFAULT '{}',
  is_system_protected INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL CHECK (status IN ('activo', 'eliminado')) DEFAULT 'activo',
  delete_reason TEXT DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  room_code TEXT NOT NULL,
  username TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'vendedor',
  seller_id TEXT DEFAULT '',
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  password_algo TEXT NOT NULL DEFAULT 'PBKDF2-SHA256-100000',
  status TEXT NOT NULL CHECK (status IN ('activo', 'suspendido', 'eliminado')) DEFAULT 'activo',
  delete_reason TEXT DEFAULT '',
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until TEXT DEFAULT '',
  last_login_at TEXT DEFAULT '',
  created_by TEXT DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_users_room_status ON users (room_code, status);

CREATE TABLE IF NOT EXISTS user_sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  username TEXT NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL,
  seller_id TEXT DEFAULT '',
  room_code TEXT NOT NULL,
  ip_address TEXT DEFAULT '',
  user_agent TEXT DEFAULT '',
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  revoked_at TEXT DEFAULT '',
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_sessions_user ON user_sessions (user_id, expires_at);

CREATE TABLE IF NOT EXISTS sales (
  id TEXT PRIMARY KEY,
  room_code TEXT NOT NULL,
  buyer_name TEXT NOT NULL,
  buyer_phone_masked TEXT DEFAULT '',
  buyer_phone_hash TEXT DEFAULT '',
  buyer_id_hash TEXT DEFAULT '',
  buyer_id_masked TEXT DEFAULT '',
  course TEXT DEFAULT '',
  seller_id TEXT DEFAULT '',
  seller_name TEXT DEFAULT 'Venta directa (Comité)',
  channel TEXT NOT NULL CHECK (channel IN ('fisico', 'virtual')) DEFAULT 'virtual',
  quantity INTEGER NOT NULL CHECK (quantity >= 1),
  official_qty INTEGER NOT NULL DEFAULT 0,
  bonus_qty INTEGER NOT NULL DEFAULT 0,
  amount REAL NOT NULL CHECK (amount >= 0),
  commission_pct REAL NOT NULL DEFAULT 0,
  commission_amount REAL NOT NULL DEFAULT 0,
  net_amount REAL NOT NULL DEFAULT 0,
  payment_method TEXT NOT NULL,
  payment_status TEXT NOT NULL CHECK (payment_status IN ('reservado', 'pagado', 'anulado')) DEFAULT 'reservado',
  lopdp_consent INTEGER NOT NULL DEFAULT 1,
  external_tx_ref TEXT DEFAULT '',
  cancel_reason TEXT DEFAULT '',
  cancelled_by TEXT DEFAULT '',
  cancelled_at TEXT DEFAULT '',
  updated_by TEXT DEFAULT '',
  updated_at TEXT DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sales_room_created ON sales (room_code, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sales_status ON sales (room_code, payment_status);
CREATE INDEX IF NOT EXISTS idx_sales_seller ON sales (room_code, seller_id);
CREATE INDEX IF NOT EXISTS idx_sales_phone_hash ON sales (room_code, buyer_phone_hash);
CREATE INDEX IF NOT EXISTS idx_sales_id_hash ON sales (room_code, buyer_id_hash);

CREATE TABLE IF NOT EXISTS cards (
  code TEXT PRIMARY KEY,
  sale_id TEXT NOT NULL,
  room_code TEXT NOT NULL,
  variant TEXT NOT NULL CHECK (variant IN ('75', '90')),
  seed INTEGER NOT NULL,
  free_center INTEGER NOT NULL DEFAULT 1,
  card_type TEXT NOT NULL CHECK (card_type IN ('oficial', 'bonus')) DEFAULT 'oficial',
  mascot_id TEXT DEFAULT '',
  mascot_name TEXT DEFAULT '',
  mascot_emoji TEXT DEFAULT '',
  signature TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (sale_id) REFERENCES sales(id)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_cards_room_signature ON cards (room_code, signature);
CREATE INDEX IF NOT EXISTS idx_cards_sale ON cards (sale_id);

CREATE TABLE IF NOT EXISTS settlements (
  id TEXT PRIMARY KEY,
  room_code TEXT NOT NULL,
  seller_id TEXT NOT NULL,
  seller_name TEXT NOT NULL,
  amount REAL NOT NULL CHECK (amount > 0),
  method TEXT NOT NULL,
  reference TEXT DEFAULT '',
  received_by TEXT NOT NULL,
  note TEXT DEFAULT '',
  status TEXT NOT NULL CHECK (status IN ('activo', 'anulado')) DEFAULT 'activo',
  cancel_reason TEXT DEFAULT '',
  cancelled_by TEXT DEFAULT '',
  cancelled_at TEXT DEFAULT '',
  updated_at TEXT DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_settlements_room_seller ON settlements (room_code, seller_id, created_at DESC);

CREATE TABLE IF NOT EXISTS draw_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  room_code TEXT NOT NULL,
  ball_number INTEGER NOT NULL,
  draw_order INTEGER NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('auto', 'manual', 'undo')) DEFAULT 'auto',
  drawn_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_draw_room_order ON draw_history (room_code, draw_order);

CREATE TABLE IF NOT EXISTS winners (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  room_code TEXT NOT NULL,
  round_index INTEGER NOT NULL DEFAULT 0,
  round_label TEXT DEFAULT '',
  place_label TEXT DEFAULT 'Ganador',
  prize_amount REAL NOT NULL DEFAULT 0,
  card_code TEXT NOT NULL,
  pattern_id TEXT NOT NULL,
  buyer_name TEXT NOT NULL,
  verified_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_winners_room ON winners (room_code, verified_at DESC);

CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  room_code TEXT,
  user_id TEXT DEFAULT '',
  username TEXT DEFAULT 'sistema',
  user_name TEXT DEFAULT 'Sistema',
  actor_role TEXT DEFAULT 'admin',
  menu TEXT DEFAULT 'General',
  action TEXT NOT NULL,
  entity_type TEXT DEFAULT '',
  entity_id TEXT DEFAULT '',
  detail TEXT NOT NULL,
  ip_address TEXT DEFAULT '',
  user_agent TEXT DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_audit_room_time ON audit_logs (room_code, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_user ON audit_logs (username, created_at DESC);

CREATE TABLE IF NOT EXISTS official_reports (
  id TEXT PRIMARY KEY,
  room_code TEXT NOT NULL,
  report_type TEXT NOT NULL,
  note TEXT DEFAULT '',
  issued_by_id TEXT DEFAULT '',
  issued_by_username TEXT NOT NULL,
  issued_by_name TEXT NOT NULL,
  issued_by_role TEXT NOT NULL,
  sha256_seal TEXT NOT NULL,
  snapshot_json TEXT NOT NULL,
  issued_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_reports_room_time ON official_reports (room_code, issued_at DESC);

CREATE TABLE IF NOT EXISTS accumulated_rounds (
  id TEXT PRIMARY KEY,
  room_code TEXT NOT NULL,
  week_count INTEGER NOT NULL DEFAULT 1,
  mode TEXT NOT NULL,
  prev_pool REAL NOT NULL DEFAULT 0,
  new_pool REAL NOT NULL DEFAULT 0,
  shortfall REAL NOT NULL DEFAULT 0,
  declared_by_username TEXT NOT NULL,
  declared_by_name TEXT NOT NULL,
  declared_by_role TEXT NOT NULL,
  note TEXT NOT NULL,
  created_at TEXT NOT NULL
);
