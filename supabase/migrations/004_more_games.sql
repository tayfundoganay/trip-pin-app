-- Oyunlar: yeni bilgi yarışmalarının liderlik tablosu.
-- quiz_scores tablosu yalnızca bayrak bilmeceyi ("flags") kabul ediyordu; yeni oyunları da kabul etsin.
-- Supabase panelinde: SQL Editor → New query → bu dosyanın tamamını yapıştır → Run. Tekrar çalıştırmak güvenlidir.

alter table public.quiz_scores drop constraint if exists quiz_scores_game_check;
alter table public.quiz_scores add constraint quiz_scores_game_check
  check (game in ('flags', 'food', 'famous', 'landmarks', 'capitals', 'currency', 'shapes', 'map', 'mixed'));
