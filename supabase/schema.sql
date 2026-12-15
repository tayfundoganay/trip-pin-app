-- Trip Pin veritabanı şeması.
-- Supabase panelinde: SQL Editor → New query → bu dosyanın tamamını yapıştır → Run.
-- Her kullanıcı yalnızca kendi satırlarını görebilir ve değiştirebilir (Row Level Security).

create table if not exists public.pins (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create table if not exists public.trips (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create table if not exists public.plans (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

alter table public.pins enable row level security;
alter table public.plans enable row level security;
alter table public.trips enable row level security;

drop policy if exists "pins: kendi satırları" on public.pins;
create policy "pins: kendi satırları" on public.pins
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "plans: kendi satırları" on public.plans;
create policy "plans: kendi satırları" on public.plans
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "trips: kendi satırları" on public.trips;
create policy "trips: kendi satırları" on public.trips
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Yeni Supabase projelerinde tablolar Data API'ye otomatik açılmayabilir:
-- giriş yapmış kullanıcılara erişim izni ver (hangi satırları görebilecekleri yukarıdaki RLS kurallarıyla sınırlı).
grant select, insert, update, delete on public.pins to authenticated;
grant select, insert, update, delete on public.plans to authenticated;
grant select, insert, update, delete on public.trips to authenticated;
