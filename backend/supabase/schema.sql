-- Esquema alternativo para Supabase Free Tier (Postgres 500 MB + Realtime 200 conexiones)
-- Ejecutar en Supabase -> SQL Editor.

create extension if not exists "pgcrypto";

create table if not exists public.bingo_rooms (
  code text primary key,
  name text not null,
  variant text not null check (variant in ('75', '90')) default '75',
  active_pattern_id text not null default 'quina-linea',
  card_price numeric(10, 2) not null default 2.00,
  drawn_numbers integer[] not null default '{}',
  last_ball integer,
  status text not null check (status in ('esperando', 'en_curso', 'pausado', 'finalizado')) default 'esperando',
  updated_at timestamptz not null default now()
);

create table if not exists public.bingo_sales (
  id text primary key,
  room_code text not null references public.bingo_rooms(code) on delete cascade,
  buyer_name text not null,
  quantity integer not null check (quantity >= 1),
  amount numeric(10, 2) not null check (amount >= 0),
  payment_method text not null default 'Transferencia',
  payment_status text not null check (payment_status in ('reservado', 'pagado', 'anulado')) default 'reservado',
  created_at timestamptz not null default now()
);

create table if not exists public.bingo_cards (
  code text primary key,
  sale_id text not null references public.bingo_sales(id) on delete cascade,
  room_code text not null references public.bingo_rooms(code) on delete cascade,
  variant text not null check (variant in ('75', '90')),
  seed bigint not null,
  free_center boolean not null default true,
  signature text not null,
  unique (room_code, signature)
);

-- Seguridad por filas (RLS): lectura pública de salas activas; escritura solo por usuario autenticado/admin
alter table public.bingo_rooms enable row level security;
alter table public.bingo_sales enable row level security;
alter table public.bingo_cards enable row level security;

create policy "Lectura publica de salas"
  on public.bingo_rooms for select
  using (true);

create policy "Gestion de salas por organizador autenticado"
  on public.bingo_rooms for all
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

-- Publicar cambios en tiempo real para la vista de jugadores y Pantalla TV
alter publication supabase_realtime add table public.bingo_rooms;

-- Nota Free Tier: Supabase pausa proyectos tras 7 días sin tráfico.
-- Reactívalo antes de cada evento desde el panel o usa Cloudflare Workers + Durable Objects (sin pausa).
