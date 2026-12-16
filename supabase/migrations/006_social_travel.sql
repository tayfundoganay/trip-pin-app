-- Trip Pin: arkadaşlar, aktivite akışı, seyahat belgeleri ve bütçe bölüşme için ortak listesi.
-- Supabase panelinde: SQL Editor → New query → bu dosyanın tamamını yapıştır → Run.
-- Tekrar çalıştırmak güvenlidir. 005_photos_sharing.sql daha önce çalıştırılmış olmalı.
--
-- 1) public_profiles: arkadaşlara görünen kısa profil (ad, avatar, gezilen ülke kodları, arkadaş kodu).
--    Pinlerin kendisi paylaşılmaz; yalnızca ülke kodları ve sayılar. Uygulama bu satırı kendisi günceller.
-- 2) friendships: arkadaşlık istekleri. Kod ya da bağlantıyla istek gönderilir, karşı taraf kabul eder.
-- 3) activities: "Ayşe Roma'yı gittiği yerlere ekledi" gibi kısa akış kayıtları; yalnızca arkadaşlar görür.
-- 4) trip-docs: seyahat belgeleri (bilet, rezervasyon) için özel Storage kovası; sahibi ve ortakları erişir.
-- 5) trip_members: aynı seyahatin ortakları birbirini görebilir (bütçe bölüşmede kişi listesi için).
-- 6) Salt okunur paylaşım bağlantısı belgeleri ve hatırlatmaları da göstermez.

-- Profil ---------------------------------------------------------------------

create table if not exists public.public_profiles (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  friend_code text not null unique default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
  name text check (char_length(name) <= 60),
  avatar text check (char_length(avatar) <= 16),
  avatar_color text check (char_length(avatar_color) <= 16),
  countries text[] not null default '{}' check (cardinality(countries) <= 300),
  wish_countries text[] not null default '{}' check (cardinality(wish_countries) <= 300),
  pin_count integer not null default 0,
  city_count integer not null default 0,
  share_activity boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.friendships (
  requester uuid not null default auth.uid() references auth.users (id) on delete cascade,
  addressee uuid not null references auth.users (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  primary key (requester, addressee),
  check (requester <> addressee)
);
create index if not exists friendships_addressee on public.friendships (addressee);

alter table public.public_profiles enable row level security;
alter table public.friendships enable row level security;

-- İki kullanıcı arasında (bekleyen ya da kabul edilmiş) arkadaşlık satırı var mı?
create or replace function public.friend_status(p_a uuid, p_b uuid)
returns text
language sql stable security definer set search_path = ''
as $$
  select f.status from public.friendships f
  where (f.requester = p_a and f.addressee = p_b) or (f.requester = p_b and f.addressee = p_a)
  limit 1;
$$;

create or replace function public.are_friends(p_a uuid, p_b uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(public.friend_status(p_a, p_b) = 'accepted', false);
$$;

-- Profil: kendisi her şeyi; arkadaşlar ve istek gönderen/alan taraf okur.
drop policy if exists "public_profiles: kendisi" on public.public_profiles;
create policy "public_profiles: kendisi" on public.public_profiles
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "public_profiles: arkadaşlar okur" on public.public_profiles;
create policy "public_profiles: arkadaşlar okur" on public.public_profiles
  for select to authenticated
  using (public.friend_status((select auth.uid()), user_id) is not null);

-- Arkadaşlık: iki taraf görür ve siler; yalnızca isteği alan kabul edebilir. Ekleme fonksiyonla.
drop policy if exists "friendships: taraflar okur" on public.friendships;
create policy "friendships: taraflar okur" on public.friendships
  for select to authenticated
  using ((select auth.uid()) in (requester, addressee));

drop policy if exists "friendships: taraflar siler" on public.friendships;
create policy "friendships: taraflar siler" on public.friendships
  for delete to authenticated
  using ((select auth.uid()) in (requester, addressee));

drop policy if exists "friendships: alan kabul eder" on public.friendships;
create policy "friendships: alan kabul eder" on public.friendships
  for update to authenticated
  using ((select auth.uid()) = addressee)
  with check ((select auth.uid()) = addressee and status = 'accepted');

grant select, insert, update, delete on public.public_profiles to authenticated;
grant select, update, delete on public.friendships to authenticated;

-- Arkadaş koduyla istek gönder. Karşı taraf zaten istek gönderdiyse doğrudan arkadaş olunur.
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
  insert into public.friendships (requester, addressee) values (uid, target.user_id)
  on conflict (requester, addressee) do nothing;
  return jsonb_build_object('status', 'sent', 'name', target.name);
end;
$$;

revoke execute on function public.send_friend_request(text) from public, anon;
grant execute on function public.send_friend_request(text) to authenticated;
grant execute on function public.friend_status(uuid, uuid) to authenticated;
grant execute on function public.are_friends(uuid, uuid) to authenticated;

-- Aktivite akışı -------------------------------------------------------------

create table if not exists public.activities (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('pin_visited', 'pin_wish', 'country_new', 'trip_done', 'trip_dream')),
  data jsonb not null default '{}'::jsonb check (pg_column_size(data) < 2000),
  created_at timestamptz not null default now()
);
create index if not exists activities_user_time on public.activities (user_id, created_at desc);

alter table public.activities enable row level security;

drop policy if exists "activities: kendisi" on public.activities;
create policy "activities: kendisi" on public.activities
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Arkadaşlar okur; kişi profilinde aktivite paylaşımını kapattıysa görünmez.
drop policy if exists "activities: arkadaşlar okur" on public.activities;
create policy "activities: arkadaşlar okur" on public.activities
  for select to authenticated
  using (
    public.are_friends((select auth.uid()), user_id)
    and exists (select 1 from public.public_profiles p where p.user_id = activities.user_id and p.share_activity)
  );

grant select, insert, delete on public.activities to authenticated;

-- Ortak seyahat: ortaklar birbirini görür ------------------------------------

drop policy if exists "trip_members: aynı seyahattekiler okur" on public.trip_members;
create policy "trip_members: aynı seyahattekiler okur" on public.trip_members
  for select to authenticated
  using (public.is_trip_member(owner_id, trip_id));

-- Davette ortağın e-postası yerine görünen adı yazılsın (ad yoksa e-postanın @ öncesi).
create or replace function public.accept_trip_invite(p_token text)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  s public.trip_shares;
  uid uuid := (select auth.uid());
  v_name text;
begin
  if uid is null then
    raise exception 'not authenticated';
  end if;
  select * into s from public.trip_shares where token = p_token and role = 'edit';
  if not found then
    return null;
  end if;
  if s.owner_id <> uid then
    select coalesce(nullif(trim(u.raw_user_meta_data ->> 'display_name'), ''), split_part(u.email, '@', 1))
      into v_name from auth.users u where u.id = uid;
    insert into public.trip_members (owner_id, trip_id, member_id, member_name, owner_name)
    values (s.owner_id, s.trip_id, uid, left(v_name, 80), s.owner_name)
    on conflict (owner_id, trip_id, member_id) do nothing;
  end if;
  return jsonb_build_object('owner_id', s.owner_id, 'trip_id', s.trip_id, 'own', s.owner_id = uid);
end;
$$;

revoke execute on function public.accept_trip_invite(text) from public, anon;
grant execute on function public.accept_trip_invite(text) to authenticated;

-- Salt okunur bağlantıda belgeler, hatırlatmalar ve bölüşme kişileri de paylaşılmaz.
create or replace function public.get_shared_trip(p_token text)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'owner_id', s.owner_id,
    'owner_name', s.owner_name,
    'trip', t.data - 'expenses' - 'expense' - 'currency' - 'budget' - 'budgetCurrency' - 'checklist'
      - 'documents' - 'reminders' - 'travelers',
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

-- Seyahat belgeleri ----------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'trip-docs', 'trip-docs', false, 10485760,
  array['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/vnd.apple.pkpass']
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Dosya yolu "<seyahat sahibi>/<seyahat id>/<belge>.<uzantı>": sahibi ve seyahatin ortakları erişir.
create or replace function public.can_access_trip_doc(p_name text)
returns boolean
language plpgsql stable security definer set search_path = ''
as $$
declare
  parts text[] := storage.foldername(p_name);
  v_owner uuid;
begin
  if coalesce(array_length(parts, 1), 0) < 2 then
    return false;
  end if;
  begin
    v_owner := parts[1]::uuid;
  exception when others then
    return false;
  end;
  return (select auth.uid()) = v_owner or public.is_trip_member(v_owner, parts[2]);
end;
$$;

grant execute on function public.can_access_trip_doc(text) to authenticated;

drop policy if exists "trip-docs: okuma" on storage.objects;
create policy "trip-docs: okuma" on storage.objects
  for select to authenticated
  using (bucket_id = 'trip-docs' and public.can_access_trip_doc(name));

drop policy if exists "trip-docs: yükleme" on storage.objects;
create policy "trip-docs: yükleme" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'trip-docs' and public.can_access_trip_doc(name));

drop policy if exists "trip-docs: silme" on storage.objects;
create policy "trip-docs: silme" on storage.objects
  for delete to authenticated
  using (bucket_id = 'trip-docs' and public.can_access_trip_doc(name));
