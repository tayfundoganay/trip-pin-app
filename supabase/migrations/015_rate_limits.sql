-- Trip Pin: hız sınırlama ve kötüye kullanım koruması (A4).
-- Supabase panelinde: SQL Editor → New query → bu dosyanın tamamını yapıştır → Run.
-- Tekrar çalıştırmak güvenlidir. 006, 007, 010 ve 014 daha önce çalıştırılmış olmalı.
--
-- 1) ai_usage_global + global_quota_take(): tüm kullanıcıların toplamı için günlük üst sınır.
--    Çok sayıda hesap açılarak kullanıcı başına kotanın aşılmasına (ve Claude faturasının şişmesine) karşı.
-- 2) send_friend_request ve add_trip_friend: kullanıcı başına günlük kota (varsayılan 20 ve 30).
--    İkisi de karşı tarafa bildirim gönderen uçlar; e-posta (C4) eklendiğinde aynı kotayla korunurlar.
--    Sayaç 014'teki ai_usage tablosunda tutulur (kind = 'friend-request' / 'trip-friend').
-- 3) client_errors: herkesin yazabildiği tabloyu sele karşı korur. Dakikada en çok 30 kayıt,
--    aynı mesaj 10 dakikada bir kez. Fazlası hata vermeden sessizce atılır.
--
-- Not: Kayıt, doğrulama ve şifre sıfırlama e-postalarını Supabase Auth gönderir; onların sınırı
-- Authentication → Rate Limits bölümünden ayarlanır (bkz. README).

-- 1) Genel günlük üst sınır --------------------------------------------------

create table if not exists public.ai_usage_global (
  kind text not null,
  day date not null default (now() at time zone 'Europe/Istanbul')::date,
  count integer not null default 0,
  primary key (kind, day)
);

alter table public.ai_usage_global enable row level security;
-- Bilerek hiç kural yok: anon ve authenticated rolleri bu tabloya erişemez.

/** Bugünkü genel haktan bir tane düşer. Hak kaldıysa yeni sayıyı, bittiyse -1 döner. */
create or replace function public.global_quota_take(p_kind text, p_limit integer)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Europe/Istanbul')::date;
  v_count integer;
begin
  insert into public.ai_usage_global as u (kind, day, count)
  values (p_kind, v_today, 1)
  on conflict (kind, day) do update
    set count = u.count + 1
    where u.count < p_limit
  returning u.count into v_count;
  return coalesce(v_count, -1);
end;
$$;

create or replace function public.global_quota_refund(p_kind text)
returns void
language sql security definer set search_path = ''
as $$
  update public.ai_usage_global
  set count = greatest(count - 1, 0)
  where kind = p_kind and day = (now() at time zone 'Europe/Istanbul')::date;
$$;

revoke execute on function public.global_quota_take(text, integer) from public, anon, authenticated;
revoke execute on function public.global_quota_refund(text) from public, anon, authenticated;
grant execute on function public.global_quota_take(text, integer) to service_role;
grant execute on function public.global_quota_refund(text) to service_role;

-- 2) Arkadaşlık isteği ve seyahate ekleme kotası -----------------------------
-- 006'daki fonksiyonun aynısı; yalnızca yeni bir istek oluşturulurken günlük hak düşülür.
-- Kabul etme, zaten gönderilmiş isteği tekrar gönderme ve hatalı kod hak harcamaz.

create or replace function public.send_friend_request(p_code text)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  target public.public_profiles;
  cur text;
begin
  if uid is null then
    raise exception 'not authenticated';
  end if;
  select * into target from public.public_profiles where friend_code = upper(trim(p_code));
  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;
  if target.user_id = uid then
    return jsonb_build_object('status', 'self');
  end if;
  cur := public.friend_status(uid, target.user_id);
  if cur = 'accepted' then
    return jsonb_build_object('status', 'already', 'name', target.name);
  end if;
  if exists (select 1 from public.friendships where requester = target.user_id and addressee = uid) then
    update public.friendships set status = 'accepted' where requester = target.user_id and addressee = uid;
    return jsonb_build_object('status', 'accepted', 'name', target.name);
  end if;
  if cur = 'pending' then
    return jsonb_build_object('status', 'sent', 'name', target.name);
  end if;
  if public.ai_quota_take(uid, 'friend-request', 20) < 0 then
    return jsonb_build_object('status', 'rate_limited', 'limit', 20);
  end if;
  insert into public.friendships (requester, addressee) values (uid, target.user_id)
  on conflict (requester, addressee) do nothing;
  return jsonb_build_object('status', 'sent', 'name', target.name);
end;
$$;

revoke execute on function public.send_friend_request(text) from public, anon;
grant execute on function public.send_friend_request(text) to authenticated;

-- 007'deki fonksiyonun aynısı; yalnızca yeni bir ortak eklenirken günlük hak düşülür.
create or replace function public.add_trip_friend(p_trip text, p_friend uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  v_owner_name text;
  v_member_name text;
begin
  if uid is null then
    raise exception 'not authenticated';
  end if;
  if not exists (select 1 from public.trips t where t.user_id = uid and t.id = p_trip) then
    return jsonb_build_object('status', 'not_found');
  end if;
  if p_friend = uid or not public.are_friends(uid, p_friend) then
    return jsonb_build_object('status', 'not_friend');
  end if;
  select coalesce(nullif(trim(p.name), ''), nullif(trim(u.raw_user_meta_data ->> 'display_name'), ''), split_part(u.email, '@', 1))
    into v_member_name
    from auth.users u left join public.public_profiles p on p.user_id = u.id
    where u.id = p_friend;
  if exists (
    select 1 from public.trip_members m
    where m.owner_id = uid and m.trip_id = p_trip and m.member_id = p_friend
  ) then
    return jsonb_build_object('status', 'added', 'name', v_member_name);
  end if;
  if public.ai_quota_take(uid, 'trip-friend', 30) < 0 then
    return jsonb_build_object('status', 'rate_limited', 'limit', 30);
  end if;
  select coalesce(nullif(trim(p.name), ''), nullif(trim(u.raw_user_meta_data ->> 'display_name'), ''), split_part(u.email, '@', 1))
    into v_owner_name
    from auth.users u left join public.public_profiles p on p.user_id = u.id
    where u.id = uid;
  insert into public.trip_members (owner_id, trip_id, member_id, member_name, owner_name)
  values (uid, p_trip, p_friend, left(v_member_name, 80), left(v_owner_name, 80))
  on conflict (owner_id, trip_id, member_id) do nothing;
  return jsonb_build_object('status', 'added', 'name', v_member_name);
end;
$$;

revoke execute on function public.add_trip_friend(text, uuid) from public, anon;
grant execute on function public.add_trip_friend(text, uuid) to authenticated;

-- 3) Hata kaydı seli koruması ------------------------------------------------

create or replace function public.client_errors_throttle()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  -- Aynı anda gelen eklemeler sırayla sayılsın.
  perform pg_advisory_xact_lock(hashtext('client_errors_throttle'));
  if (select count(*) from public.client_errors where created_at > now() - interval '1 minute') >= 30 then
    return null;
  end if;
  if exists (
    select 1 from public.client_errors
    where created_at > now() - interval '10 minutes' and message = new.message
  ) then
    return null;
  end if;
  return new;
end;
$$;

revoke execute on function public.client_errors_throttle() from public, anon, authenticated;

drop trigger if exists client_errors_throttle on public.client_errors;
create trigger client_errors_throttle
  before insert on public.client_errors
  for each row execute function public.client_errors_throttle();
