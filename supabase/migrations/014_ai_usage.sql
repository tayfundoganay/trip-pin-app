-- Trip Pin: yapay zeka kullanım kotası (B1, A4'ün ilk adımı).
-- Supabase panelinde: SQL Editor → New query → bu dosyanın tamamını yapıştır → Run.
-- Tekrar çalıştırmak güvenlidir.
--
-- plan-trip Edge Function her istekte ai_quota_take() ile kullanıcının o günkü hakkından bir tane düşer.
-- Tabloyu ve fonksiyonu yalnızca sunucu (service role) kullanır; tarayıcıdan okunamaz, yazılamaz.

create table if not exists public.ai_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null,
  day date not null default (now() at time zone 'Europe/Istanbul')::date,
  count integer not null default 0,
  primary key (user_id, kind, day)
);

alter table public.ai_usage enable row level security;
-- Bilerek hiç kural yok: anon ve authenticated rolleri bu tabloya erişemez.

/**
 * Günlük haktan bir tane düşer. Hak kaldıysa yeni sayıyı, bittiyse -1 döner.
 * Aynı anda gelen iki istek de doğru sayılır (tek satırlık atomik upsert).
 */
create or replace function public.ai_quota_take(p_user uuid, p_kind text, p_limit integer)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Europe/Istanbul')::date;
  v_count integer;
begin
  insert into public.ai_usage as u (user_id, kind, day, count)
  values (p_user, p_kind, v_today, 1)
  on conflict (user_id, kind, day) do update
    set count = u.count + 1
    where u.count < p_limit
  returning u.count into v_count;
  return coalesce(v_count, -1);
end;
$$;

/** Başarısız bir istekte düşülen hakkı geri verir (Claude hata verirse kullanıcı hakkını kaybetmesin). */
create or replace function public.ai_quota_refund(p_user uuid, p_kind text)
returns void
language sql security definer set search_path = ''
as $$
  update public.ai_usage
  set count = greatest(count - 1, 0)
  where user_id = p_user and kind = p_kind and day = (now() at time zone 'Europe/Istanbul')::date;
$$;

revoke execute on function public.ai_quota_take(uuid, text, integer) from public, anon, authenticated;
revoke execute on function public.ai_quota_refund(uuid, text) from public, anon, authenticated;
grant execute on function public.ai_quota_take(uuid, text, integer) to service_role;
grant execute on function public.ai_quota_refund(uuid, text) to service_role;
