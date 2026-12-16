-- Trip Pin: seyahate arkadaş ekleme ve "seyahat planladı" akış kaydı.
-- Supabase panelinde: SQL Editor → New query → bu dosyanın tamamını yapıştır → Run.
-- Tekrar çalıştırmak güvenlidir. 005_photos_sharing.sql ve 006_social_travel.sql daha önce çalıştırılmış olmalı.
--
-- 1) add_trip_friend: seyahat sahibi, arkadaşlar listesindeki birini davet bağlantısı göndermeden seyahate ortak yapar.
--    Seyahat arkadaşın Seyahatlerim'inde de görünür; ortak istediği zaman ayrılabilir.
-- 2) activities: "trip_planned" (seyahat planladı) türü eklenir.
-- Görev dağılımı seyahatin kendi verisinde tutulur, ayrıca tablo gerekmez.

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
    into v_owner_name
    from auth.users u left join public.public_profiles p on p.user_id = u.id
    where u.id = uid;
  select coalesce(nullif(trim(p.name), ''), nullif(trim(u.raw_user_meta_data ->> 'display_name'), ''), split_part(u.email, '@', 1))
    into v_member_name
    from auth.users u left join public.public_profiles p on p.user_id = u.id
    where u.id = p_friend;
  insert into public.trip_members (owner_id, trip_id, member_id, member_name, owner_name)
  values (uid, p_trip, p_friend, left(v_member_name, 80), left(v_owner_name, 80))
  on conflict (owner_id, trip_id, member_id) do nothing;
  return jsonb_build_object('status', 'added', 'name', v_member_name);
end;
$$;

revoke execute on function public.add_trip_friend(text, uuid) from public, anon;
grant execute on function public.add_trip_friend(text, uuid) to authenticated;

alter table public.activities drop constraint if exists activities_kind_check;
alter table public.activities add constraint activities_kind_check
  check (kind in ('pin_visited', 'pin_wish', 'country_new', 'trip_done', 'trip_dream', 'trip_planned'));
