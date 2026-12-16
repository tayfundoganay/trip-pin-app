-- Trip Pin: seyahat anketleri ("Hangi otel?", "Hangi tarih?").
-- Supabase panelinde: SQL Editor → New query → bu dosyanın tamamını yapıştır → Run.
-- Tekrar çalıştırmak güvenlidir. 005_photos_sharing.sql daha önce çalıştırılmış olmalı (is_trip_member).
--
-- Anketin sorusu ve seçenekleri seyahatin kendi verisinde (trips.data -> 'polls') durur.
-- Oylar ayrı tabloda tutulur: herkes yalnızca kendi oy satırını yazar, böylece aynı anda oy veren iki kişi
-- birbirinin oyunu ezmez. Oyları seyahatin sahibi ve ortakları görür.

create table if not exists public.trip_poll_votes (
  owner_id uuid not null references auth.users (id) on delete cascade,
  trip_id text not null,
  poll_id text not null check (char_length(poll_id) <= 64),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  user_name text check (char_length(user_name) <= 80),
  choices text[] not null check (cardinality(choices) <= 20),
  updated_at timestamptz not null default now(),
  primary key (owner_id, trip_id, poll_id, user_id)
);

alter table public.trip_poll_votes enable row level security;

-- Seyahatin sahibi ya da ortağı mı?
drop policy if exists "trip_poll_votes: ekip okur" on public.trip_poll_votes;
create policy "trip_poll_votes: ekip okur" on public.trip_poll_votes
  for select to authenticated
  using ((select auth.uid()) = owner_id or public.is_trip_member(owner_id, trip_id));

drop policy if exists "trip_poll_votes: kendi oyunu ekler" on public.trip_poll_votes;
create policy "trip_poll_votes: kendi oyunu ekler" on public.trip_poll_votes
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and ((select auth.uid()) = owner_id or public.is_trip_member(owner_id, trip_id))
  );

drop policy if exists "trip_poll_votes: kendi oyunu değiştirir" on public.trip_poll_votes;
create policy "trip_poll_votes: kendi oyunu değiştirir" on public.trip_poll_votes
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and ((select auth.uid()) = owner_id or public.is_trip_member(owner_id, trip_id))
  );

-- Kendi oyunu geri çeker; seyahatin sahibi anketi silince oyları da temizler.
drop policy if exists "trip_poll_votes: siler" on public.trip_poll_votes;
create policy "trip_poll_votes: siler" on public.trip_poll_votes
  for delete to authenticated
  using ((select auth.uid()) in (user_id, owner_id));

grant select, insert, update, delete on public.trip_poll_votes to authenticated;

-- Salt okunur bağlantıda anketler ve hesaplaşma kayıtları da paylaşılmaz.
create or replace function public.get_shared_trip(p_token text)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'owner_id', s.owner_id,
    'owner_name', s.owner_name,
    'trip', t.data - 'expenses' - 'expense' - 'currency' - 'budget' - 'budgetCurrency' - 'checklist'
      - 'documents' - 'reminders' - 'travelers' - 'settlements' - 'polls',
    'pins', coalesce((
      select jsonb_agg(p.data order by p.created_at)
      from public.pins p
      where p.user_id = s.owner_id and p.data ->> 'tripId' = s.trip_id
    ), '[]'::jsonb)
  )
  from public.trip_shares s
  join public.trips t on t.user_id = s.owner_id and t.id = s.trip_id
  where s.token = p_token and s.role = 'view';
$$;

revoke execute on function public.get_shared_trip(text) from public;
grant execute on function public.get_shared_trip(text) to anon, authenticated;
