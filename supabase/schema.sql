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

-- Oyunlar: liderlik tablosu (bkz. migrations/003_quiz_scores.sql ve 004_more_games.sql).
create table if not exists public.quiz_scores (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  game text not null default 'flags' constraint quiz_scores_game_check
    check (game in ('flags', 'food', 'famous', 'landmarks', 'capitals', 'currency', 'shapes', 'map', 'mixed')),
  -- "<mod>:<zorluk>", ör. "all:normal", "EU:zor"
  board text not null check (char_length(board) <= 32),
  display_name text not null check (char_length(display_name) between 2 and 24),
  points int not null check (points between 0 and 2000),
  correct int not null check (correct between 0 and 10),
  total int not null check (total between 1 and 10),
  best_streak int not null default 0 check (best_streak between 0 and 10),
  created_at timestamptz not null default now()
);

create index if not exists quiz_scores_board_points on public.quiz_scores (game, board, points desc, created_at);

alter table public.quiz_scores enable row level security;

drop policy if exists "quiz_scores: herkes okur" on public.quiz_scores;
create policy "quiz_scores: herkes okur" on public.quiz_scores
  for select to authenticated
  using (true);

drop policy if exists "quiz_scores: kendi adına ekler" on public.quiz_scores;
create policy "quiz_scores: kendi adına ekler" on public.quiz_scores
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

grant select, insert on public.quiz_scores to authenticated;

-- Pin fotoğrafları (Storage) ve seyahat paylaşımı için migrations/005_photos_sharing.sql dosyasını da çalıştır.
