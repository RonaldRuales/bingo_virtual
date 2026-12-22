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
  status TEXT NOT NULL CHECK (status IN ('activo', 'suspendido')) DEFAULT 'activo',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sellers_room ON sellers (room_code, status);

CREATE TABLE IF NOT EXISTS sales (
  id TEXT PRIMARY KEY,
  room_code TEXT NOT NULL,
  buyer_name TEXT NOT NULL,
  buyer_phone_masked TEXT DEFAULT '',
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
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sales_room_created ON sales (room_code, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sales_status ON sales (room_code, payment_status);
CREATE INDEX IF NOT EXISTS idx_sales_seller ON sales (room_code, seller_id);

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
  actor_role TEXT DEFAULT 'admin',
  action TEXT NOT NULL,
  detail TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_audit_room_time ON audit_logs (room_code, created_at DESC);
