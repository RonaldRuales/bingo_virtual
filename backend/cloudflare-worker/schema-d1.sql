-- Esquema SQLite para Cloudflare D1 (Free Tier: 5M lecturas/día, 100k escrituras/día, 5 GB)
-- Incluye índices explícitos para minimizar filas escaneadas.

CREATE TABLE IF NOT EXISTS rooms (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  variant TEXT NOT NULL CHECK (variant IN ('75', '90')) DEFAULT '75',
  active_pattern_id TEXT NOT NULL DEFAULT 'quina-linea',
  card_price REAL NOT NULL DEFAULT 2.0,
  status TEXT NOT NULL CHECK (status IN ('esperando', 'en_curso', 'pausado', 'finalizado')) DEFAULT 'esperando',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sales (
  id TEXT PRIMARY KEY,
  room_code TEXT NOT NULL,
  buyer_name TEXT NOT NULL,
  buyer_phone_masked TEXT DEFAULT '',
  quantity INTEGER NOT NULL CHECK (quantity >= 1),
  amount REAL NOT NULL CHECK (amount >= 0),
  payment_method TEXT NOT NULL,
  payment_status TEXT NOT NULL CHECK (payment_status IN ('reservado', 'pagado', 'anulado')) DEFAULT 'reservado',
  external_tx_ref TEXT DEFAULT '',
  created_at TEXT NOT NULL,
  FOREIGN KEY (room_code) REFERENCES rooms(code) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_sales_room_created ON sales (room_code, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sales_status ON sales (room_code, payment_status);

CREATE TABLE IF NOT EXISTS cards (
  code TEXT PRIMARY KEY,
  sale_id TEXT NOT NULL,
  room_code TEXT NOT NULL,
  variant TEXT NOT NULL CHECK (variant IN ('75', '90')),
  seed INTEGER NOT NULL,
  free_center INTEGER NOT NULL DEFAULT 1,
  signature TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (sale_id) REFERENCES sales(id) ON DELETE CASCADE,
  FOREIGN KEY (room_code) REFERENCES rooms(code) ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_cards_room_signature ON cards (room_code, signature);
CREATE INDEX IF NOT EXISTS idx_cards_sale ON cards (sale_id);

CREATE TABLE IF NOT EXISTS draw_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  room_code TEXT NOT NULL,
  ball_number INTEGER NOT NULL,
  draw_order INTEGER NOT NULL,
  drawn_at TEXT NOT NULL,
  FOREIGN KEY (room_code) REFERENCES rooms(code) ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_draw_room_order ON draw_history (room_code, draw_order);

CREATE TABLE IF NOT EXISTS winners (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  room_code TEXT NOT NULL,
  card_code TEXT NOT NULL,
  pattern_id TEXT NOT NULL,
  buyer_name TEXT NOT NULL,
  verified_at TEXT NOT NULL,
  FOREIGN KEY (room_code) REFERENCES rooms(code) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_winners_room ON winners (room_code, verified_at DESC);

CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  room_code TEXT,
  action TEXT NOT NULL,
  detail TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_audit_room_time ON audit_logs (room_code, created_at DESC);
