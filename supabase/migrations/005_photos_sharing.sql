-- Trip Pin: pin fotoğrafları ve seyahat paylaşımı.
-- Supabase panelinde: SQL Editor → New query → bu dosyanın tamamını yapıştır → Run.
-- Tekrar çalıştırmak güvenlidir.
--
-- 1) trip_shares: seyahat bağlantıları. "view" = giriş gerektirmeyen salt okunur bağlantı,
--    "edit" = birlikte düzenleme daveti (açan kişi giriş yapınca seyahate ortak olur).
-- 2) trip_members: birlikte düzenleyenler. Ortaklar seyahatin satırını ve ona bağlı pinleri okuyup değiştirebilir.
-- 3) trip-photos: pin fotoğrafları için özel Storage kovası (en fazla 2 MB, yalnızca JPEG/WebP;
--    uygulama fotoğrafları yüklemeden önce ~250 KB'a küçültür).

create table if not exists public.trip_shares (
  token text primary key default replace(gen_random_uuid()::text, '-', ''),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- Bağlantıyı açanlara görünen ad.
  owner_name text check (char_length(owner_name) <= 80),
  trip_id text not null,
  role text not null check (role in ('view', 'edit')),
  created_at timestamptz not null default now(),
  unique (owner_id, trip_id, role)
);

create table if not exists public.trip_members (
  owner_id uuid not null references auth.users (id) on delete cascade,
  trip_id text not null,
  member_id uuid not null references auth.users (id) on delete cascade,
  member_name text,
  owner_name text,
  created_at timestamptz not null default now(),
  primary key (owner_id, trip_id, member_id)
);
create index if not exists trip_members_member on public.trip_members (member_id);

alter table public.trip_shares enable row level security;
alter table public.trip_members enable row level security;

drop policy if exists "trip_shares: sahibi" on public.trip_shares;
create policy "trip_shares: sahibi" on public.trip_shares
  for all to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

-- Ortaklık satırını sahibi ve ortak görür; ikisi de silebilir (çıkarma / ayrılma). Ekleme yalnızca davetle (aşağıdaki fonksiyon).
drop policy if exists "trip_members: taraflar okur" on public.trip_members;
create policy "trip_members: taraflar okur" on public.trip_members
  for select to authenticated
  using ((select auth.uid()) in (owner_id, member_id));

drop policy if exists "trip_members: taraflar siler" on public.trip_members;
create policy "trip_members: taraflar siler" on public.trip_members
  for delete to authenticated
  using ((select auth.uid()) in (owner_id, member_id));

grant select, insert, delete on public.trip_shares to authenticated;
grant select, delete on public.trip_members to authenticated;

-- Giriş yapan kullanıcı bu seyahatin ortağı mı?
create or replace function public.is_trip_member(p_owner uuid, p_trip text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select p_trip is not null and exists (
    select 1 from public.trip_members m
    where m.owner_id = p_owner and m.trip_id = p_trip and m.member_id = (select auth.uid())
  );
$$;

-- Ortaklar: seyahati okur ve günceller (silemez), seyahate bağlı pinleri okur, ekler, günceller, siler.
drop policy if exists "trips: ortaklar okur" on public.trips;
create policy "trips: ortaklar okur" on public.trips
  for select to authenticated
  using (public.is_trip_member(user_id, id));

drop policy if exists "trips: ortaklar günceller" on public.trips;
create policy "trips: ortaklar günceller" on public.trips
  for update to authenticated
  using (public.is_trip_member(user_id, id))
  with check (public.is_trip_member(user_id, id));

drop policy if exists "pins: ortak seyahatin pinleri" on public.pins;
create policy "pins: ortak seyahatin pinleri" on public.pins
  for all to authenticated
  using (public.is_trip_member(user_id, data ->> 'tripId'))
  with check (public.is_trip_member(user_id, data ->> 'tripId'));

-- Salt okunur bağlantı: giriş gerekmez. Bütçe, harcama ve bavul listesi paylaşılmaz.
create or replace function public.get_shared_trip(p_token text)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'owner_id', s.owner_id,
    'owner_name', s.owner_name,
    'trip', t.data - 'expenses' - 'expense' - 'currency' - 'budget' - 'budgetCurrency' - 'checklist',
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

-- Birlikte düzenleme davetini kabul et: giriş yapan kullanıcıyı seyahate ortak yapar.
create or replace function public.accept_trip_invite(p_token text)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  s public.trip_shares;
  uid uuid := (select auth.uid());
begin
  if uid is null then
    raise exception 'not authenticated';
  end if;
  select * into s from public.trip_shares where token = p_token and role = 'edit';
  if not found then
    return null;
  end if;
  if s.owner_id <> uid then
    insert into public.trip_members (owner_id, trip_id, member_id, member_name, owner_name)
    values (s.owner_id, s.trip_id, uid, left(auth.email(), 80), s.owner_name)
    on conflict (owner_id, trip_id, member_id) do nothing;
  end if;
  return jsonb_build_object('owner_id', s.owner_id, 'trip_id', s.trip_id, 'own', s.owner_id = uid);
end;
$$;

revoke execute on function public.get_shared_trip(text) from public;
revoke execute on function public.accept_trip_invite(text) from public, anon;
grant execute on function public.get_shared_trip(text) to anon, authenticated;
grant execute on function public.accept_trip_invite(text) to authenticated;
grant execute on function public.is_trip_member(uuid, text) to authenticated;

-- Fotoğraflar ---------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('trip-photos', 'trip-photos', false, 2097152, array['image/jpeg', 'image/webp'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Dosya yolu "<pin sahibi>/<pin id>/<foto>.jpg". Sahibi her zaman erişir; pin bir seyahate bağlıysa
-- o seyahatin ortakları da erişir; salt okunur bağlantısı olan seyahatin fotoğrafları herkese okunur.
create or replace function public.can_access_photo(p_name text, p_write boolean)
returns boolean
language plpgsql stable security definer set search_path = ''
as $$
declare
  parts text[] := storage.foldername(p_name);
  v_owner uuid;
  v_trip text;
begin
  if coalesce(array_length(parts, 1), 0) < 2 then
    return false;
  end if;
  begin
    v_owner := parts[1]::uuid;
  exception when others then
    return false;
  end;
  if (select auth.uid()) = v_owner then
    return true;
  end if;
  select p.data ->> 'tripId' into v_trip from public.pins p where p.user_id = v_owner and p.id = parts[2];
  if v_trip is null then
    return false;
  end if;
  if exists (
    select 1 from public.trip_members m
    where m.owner_id = v_owner and m.trip_id = v_trip and m.member_id = (select auth.uid())
  ) then
    return true;
  end if;
  return not p_write and exists (
    select 1 from public.trip_shares s where s.owner_id = v_owner and s.trip_id = v_trip and s.role = 'view'
  );
end;
$$;

grant execute on function public.can_access_photo(text, boolean) to anon, authenticated;

drop policy if exists "trip-photos: okuma" on storage.objects;
create policy "trip-photos: okuma" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'trip-photos' and public.can_access_photo(name, false));

drop policy if exists "trip-photos: yükleme" on storage.objects;
create policy "trip-photos: yükleme" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'trip-photos' and public.can_access_photo(name, true));

drop policy if exists "trip-photos: silme" on storage.objects;
create policy "trip-photos: silme" on storage.objects
  for delete to authenticated
  using (bucket_id = 'trip-photos' and public.can_access_photo(name, true));
