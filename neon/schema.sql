-- TypeRush Arena: Neon PostgreSQL schema.
-- Automatically applied on server startup when DATABASE_URL is set, or run manually in Neon SQL Editor.

create extension if not exists pgcrypto;

create table if not exists public.users (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  password_hash text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references users(id) on delete cascade,
  username text unique not null check (char_length(username) between 3 and 16 and username ~ '^[A-Za-z0-9_ -]+$'),
  avatar text not null default '🏎️' check (avatar in ('🏎️','🚀','🦊','🐉','⚡','🔥','👾','🎯')),
  name_changed boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.profiles add column if not exists name_changed boolean not null default false;
alter table public.profiles add column if not exists streak int not null default 0;
create unique index if not exists profiles_username_lower_idx on public.profiles (lower(username));

create table if not exists public.race_results (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.users(id) on delete cascade,
  room_code text not null,
  rank int not null,
  players int not null,
  wpm numeric not null check (wpm >= 0 and wpm <= 250),
  accuracy numeric not null,
  finish_ms int,
  dnf boolean not null default false,
  mode text not null,
  difficulty text not null,
  track text not null,
  device text not null,
  created_at timestamptz not null default now()
);

create index if not exists race_results_user_created_idx on public.race_results (user_id, created_at desc);

create or replace view public.leaderboard as
  select p.username, p.avatar, max(r.wpm)::int as best_wpm, count(*)::int as races, count(*) filter (where r.rank = 1)::int as wins
  from public.race_results r
  join public.profiles p on p.id = r.user_id
  where not r.dnf and r.players >= 2
  group by p.username, p.avatar;

create table if not exists public.friendships (
  requester uuid not null references users(id) on delete cascade,
  addressee uuid not null references users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted')),
  created_at timestamptz not null default now(),
  primary key (requester, addressee),
  check (requester <> addressee)
);

create table if not exists public.custom_cars (
  id text primary key,
  name text not null,
  car_class text not null default 'S',
  stars int not null default 5,
  rank int not null default 4500,
  flip180 boolean not null default false,
  glb_data bytea not null,
  created_at timestamptz not null default now()
);

create table if not exists public.custom_maps (
  id text primary key,
  name text not null,
  glb_data bytea not null,
  created_at timestamptz not null default now()
);
