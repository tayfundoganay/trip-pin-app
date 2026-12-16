-- Trip Pin: istemci hata kayıtları (D4).
-- Supabase panelinde: SQL Editor → New query → bu dosyanın tamamını yapıştır → Run.
-- Tekrar çalıştırmak güvenlidir.
--
-- Tarayıcıda yakalanan hatalar buraya düşer. Kişisel veri tutulmaz: kullanıcı kimliği, e-posta, IP,
-- tarayıcı parmak izi ya da adres çubuğundaki sorgu/parça yazılmaz; mesajdaki e-posta, anahtar ve
-- koordinat benzeri değerler istemcide maskelenir (lib/errorReporting.ts).
-- Herkes (giriş yapmamış ziyaretçi dahil) yalnızca EKLEYEBİLİR; okuma yalnızca panelden (service role).

create table if not exists public.client_errors (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  source text not null check (source in ('error', 'unhandledrejection', 'react')),
  message text not null check (char_length(message) <= 500),
  stack text check (char_length(stack) <= 4000),
  path text check (char_length(path) <= 200),
  app_version text check (char_length(app_version) <= 64)
);

create index if not exists client_errors_created_at_idx on public.client_errors (created_at desc);

alter table public.client_errors enable row level security;

revoke all on public.client_errors from anon, authenticated;
grant insert (source, message, stack, path, app_version) on public.client_errors to anon, authenticated;

drop policy if exists "client_errors_insert" on public.client_errors;
create policy "client_errors_insert" on public.client_errors
  for insert to anon, authenticated
  with check (true);

-- Son 7 günün en sık hataları (panelde SQL Editor'da çalıştırılabilir):
-- select message, count(*), max(created_at) from public.client_errors
-- where created_at > now() - interval '7 days' group by message order by 2 desc limit 20;
--
-- 90 günden eski kayıtları silmek için:
-- delete from public.client_errors where created_at < now() - interval '90 days';
