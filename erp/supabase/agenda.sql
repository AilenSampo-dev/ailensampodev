-- Agenda 2027 compartida por link (ERP app.ailensampo.com).
-- Correr una vez en Supabase → SQL Editor. Solo el servidor (service role) accede: RLS activo y sin políticas.

create table if not exists public.agenda_estado (
  id          text primary key,
  data        jsonb not null,
  updated_at  timestamptz not null default now()
);

create table if not exists public.agenda_accesos (
  token          text primary key,
  nombre         text not null,
  activo         boolean not null default true,
  created_at     timestamptz not null default now(),
  ultimo_acceso  timestamptz
);

create table if not exists public.agenda_comentarios (
  id          bigint generated always as identity primary key,
  semana      text not null,
  token       text references public.agenda_accesos (token) on delete set null,
  autor       text not null,
  texto       text not null,
  resuelto    boolean not null default false,
  created_at  timestamptz not null default now()
);
create index if not exists agenda_comentarios_semana_idx on public.agenda_comentarios (semana, created_at);

alter table public.agenda_estado enable row level security;
alter table public.agenda_accesos enable row level security;
alter table public.agenda_comentarios enable row level security;
