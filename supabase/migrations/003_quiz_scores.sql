-- Oyunlar: bayrak bilmece liderlik tablosu.
-- Her bitirilen tek kişilik tur bir satır. Giriş yapmış herkes tabloyu okuyabilir (sıralama için);
-- herkes yalnızca kendi adına satır ekleyebilir, satırlar sonradan değiştirilemez veya silinemez.
-- Supabase panelinde: SQL Editor → New query → bu dosyanın tamamını yapıştır → Run. Tekrar çalıştırmak güvenlidir.

create table if not exists public.quiz_scores (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  game text not null default 'flags' check (game in ('flags')),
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
