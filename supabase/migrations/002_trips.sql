-- Seyahat günlüğü: her seyahat ayrı bir kayıt (başlık, tarih aralığı, notlar, harcama).
-- Pinler seyahate, pinin kendi verisindeki "tripId" alanıyla bağlanır; pins tablosu değişmez.
-- Supabase panelinde: SQL Editor → New query → bu dosyanın tamamını yapıştır → Run. Tekrar çalıştırmak güvenlidir.

create table if not exists public.trips (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

alter table public.trips enable row level security;

drop policy if exists "trips: kendi satırları" on public.trips;
create policy "trips: kendi satırları" on public.trips
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.trips to authenticated;
