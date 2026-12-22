-- Esquema alternativo para Supabase Free Tier (Postgres 500 MB + Realtime 200 conexiones)
-- Actualizado v1.11.0: vendedores, comisiones (%), arqueos, cursos, canal físico/virtual,
-- anulaciones auditables y bitácora inmutable.
-- Ejecutar en Supabase -> SQL Editor.

create extension if not exists "pgcrypto";

create table if not exists public.bingo_rooms (
  code text primary key,
  name text not null,
  variant text not null check (variant in ('75', '90')) default '75',
  active_pattern_id text not null default 'quina-linea',
  active_round_index integer not null default 0,
  card_price numeric(10, 2) not null default 1.00,
  max_total_cards integer not null default 700,
  total_courses integer not null default 26,
  drawn_numbers integer[] not null default '{}',
  last_ball integer,
  status text not null check (status in ('esperando', 'en_curso', 'pausado', 'finalizado')) default 'esperando',
  updated_at timestamptz not null default now()
);

create table if not exists public.bingo_sellers (
  id text primary key,
  room_code text not null references public.bingo_rooms(code) on delete cascade,
  name text not null,
  role text not null default 'Delegado de curso',
  channel text not null check (channel in ('fisico', 'virtual', 'ambos')) default 'ambos',
  course_or_sector text default '',
  phone_masked text default '',
  quota integer not null default 0,
  commission_pct numeric(5, 2) not null default 0 check (commission_pct >= 0 and commission_pct <= 50),
  prepaid_balance numeric(10, 2) not null default 0,
  status text not null check (status in ('activo', 'suspendido', 'eliminado')) default 'activo',
  delete_reason text default '',
  deleted_by text default '',
  deleted_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.bingo_roles (
  id text primary key,
  label text not null,
  description text default '',
  badge text default 'badge-neutral',
  menus_json jsonb not null default '[]'::jsonb,
  capabilities_json jsonb not null default '{}'::jsonb,
  is_system_protected boolean not null default false,
  status text not null check (status in ('activo', 'eliminado')) default 'activo',
  delete_reason text default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.bingo_users (
  id text primary key,
  room_code text not null references public.bingo_rooms(code) on delete cascade,
  username text not null unique,
  full_name text not null,
  role text not null default 'vendedor',
  seller_id text default '',
  password_hash text not null,
  password_salt text not null,
  password_algo text not null default 'PBKDF2-SHA256-100000',
  status text not null check (status in ('activo', 'suspendido', 'eliminado')) default 'activo',
  delete_reason text default '',
  failed_attempts integer not null default 0,
  locked_until timestamptz,
  last_login_at timestamptz,
  created_by text default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.bingo_user_sessions (
  token_hash text primary key,
  user_id text not null references public.bingo_users(id) on delete cascade,
  username text not null,
  full_name text not null,
  role text not null,
  seller_id text default '',
  room_code text not null,
  ip_address text default '',
  user_agent text default '',
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz
);

create table if not exists public.bingo_sales (
  id text primary key,
  room_code text not null references public.bingo_rooms(code) on delete cascade,
  buyer_name text not null,
  buyer_phone_masked text default '',
  buyer_phone_hash text default '',
  buyer_id_hash text default '',
  buyer_id_masked text default '',
  course text default '',
  seller_id text default '',
  seller_name text default 'Venta directa (Comité)',
  channel text not null check (channel in ('fisico', 'virtual')) default 'virtual',
  quantity integer not null check (quantity >= 1),
  official_qty integer not null default 0,
  bonus_qty integer not null default 0,
  amount numeric(10, 2) not null check (amount >= 0),
  commission_pct numeric(5, 2) not null default 0,
  commission_amount numeric(10, 2) not null default 0,
  net_amount numeric(10, 2) not null default 0,
  payment_method text not null default 'Transferencia',
  payment_status text not null check (payment_status in ('reservado', 'pagado', 'anulado')) default 'reservado',
  external_tx_ref text default '',
  cancel_reason text default '',
  cancelled_by text default '',
  cancelled_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.bingo_cards (
  code text primary key,
  sale_id text not null references public.bingo_sales(id),
  room_code text not null references public.bingo_rooms(code),
  variant text not null check (variant in ('75', '90')),
  seed bigint not null,
  free_center boolean not null default true,
  card_type text not null check (card_type in ('oficial', 'bonus')) default 'oficial',
  mascot_id text default '',
  mascot_name text default '',
  mascot_emoji text default '',
  signature text not null,
  unique (room_code, signature)
);

create table if not exists public.bingo_settlements (
  id text primary key,
  room_code text not null references public.bingo_rooms(code),
  seller_id text not null,
  seller_name text not null,
  amount numeric(10, 2) not null check (amount > 0),
  method text not null default 'Efectivo',
  reference text default '',
  received_by text not null,
  status text not null check (status in ('activo', 'anulado')) default 'activo',
  cancel_reason text default '',
  cancelled_by text default '',
  cancelled_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.bingo_audit_logs (
  id bigint generated always as identity primary key,
  room_code text,
  user_id text default '',
  username text default 'sistema',
  user_name text default 'Sistema',
  actor_role text default 'admin',
  menu text default 'General',
  action text not null,
  entity_type text default '',
  entity_id text default '',
  detail text not null,
  ip_address text default '',
  user_agent text default '',
  created_at timestamptz not null default now()
);

create table if not exists public.bingo_official_reports (
  id text primary key,
  room_code text not null references public.bingo_rooms(code),
  report_type text not null,
  note text default '',
  issued_by_id text default '',
  issued_by_username text not null,
  issued_by_name text not null,
  issued_by_role text not null,
  sha256_seal text not null,
  snapshot_json jsonb not null,
  issued_at timestamptz not null default now()
);

create table if not exists public.bingo_accumulated_rounds (
  id text primary key,
  room_code text not null references public.bingo_rooms(code),
  week_count integer not null default 1,
  mode text not null,
  prev_pool numeric(10, 2) not null default 0,
  new_pool numeric(10, 2) not null default 0,
  shortfall numeric(10, 2) not null default 0,
  declared_by_username text not null,
  declared_by_name text not null,
  declared_by_role text not null,
  note text not null,
  created_at timestamptz not null default now()
);

-- Seguridad por filas (RLS)
alter table public.bingo_rooms enable row level security;
alter table public.bingo_sellers enable row level security;
alter table public.bingo_roles enable row level security;
alter table public.bingo_users enable row level security;
alter table public.bingo_user_sessions enable row level security;
alter table public.bingo_official_reports enable row level security;
alter table public.bingo_accumulated_rounds enable row level security;
alter table public.bingo_sales enable row level security;
alter table public.bingo_cards enable row level security;
alter table public.bingo_settlements enable row level security;
alter table public.bingo_audit_logs enable row level security;

create policy "Lectura publica de salas"
  on public.bingo_rooms for select using (true);

create policy "Gestion de salas por organizador autenticado"
  on public.bingo_rooms for all
  using (auth.role() = 'authenticated')
  with check (auth.role() = 'authenticated');

create policy "Vendedores solo organizador autenticado"
  on public.bingo_sellers for all
  using (auth.role() = 'authenticated')
  with check (auth.role() = 'authenticated');

create policy "Ventas visibles solo por organizador autenticado"
  on public.bingo_sales for all
  using (auth.role() = 'authenticated')
  with check (auth.role() = 'authenticated');

create policy "Cartones consultables por organizador autenticado"
  on public.bingo_cards for all
  using (auth.role() = 'authenticated')
  with check (auth.role() = 'authenticated');

create policy "Arqueos solo organizador autenticado"
  on public.bingo_settlements for all
  using (auth.role() = 'authenticated')
  with check (auth.role() = 'authenticated');

create policy "Auditoria lectura e insercion autenticada"
  on public.bingo_audit_logs for select
  using (auth.role() = 'authenticated');

create policy "Auditoria solo insercion autenticada"
  on public.bingo_audit_logs for insert
  with check (auth.role() = 'authenticated');

-- Publicar cambios en tiempo real para la vista de jugadores y Pantalla TV
alter publication supabase_realtime add table public.bingo_rooms;

-- Nota Free Tier: Supabase pausa proyectos tras 7 días sin tráfico.
-- Reactívalo antes de cada evento desde el panel o usa Cloudflare Workers + Durable Objects (sin pausa).
