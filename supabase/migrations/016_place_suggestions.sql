-- Trip Pin: arkadaşa yer önerme.
-- Supabase panelinde: SQL Editor → New query → bu dosyanın tamamını yapıştır → Run.
-- Tekrar çalıştırmak güvenlidir. 006, 014 ve 015 daha önce çalıştırılmış olmalı.
--
-- place_suggestions: bir kullanıcının arkadaşına önerdiği yer ve kısa mesajı. Satır yalnızca suggest_place() ile eklenir:
-- arkadaşlık, alanlar ve günlük kota (30) orada denetlenir. Pinin notu, fotoğrafı ve tarihi önerilen yere katılmaz.

create table if not exists public.place_suggestions (
  id bigint generated always as identity primary key,
  sender uuid not null references auth.users (id) on delete cascade,
  recipient uuid not null references auth.users (id) on delete cascade,
  place jsonb not null,
  message text check (char_length(message) <= 280),
  created_at timestamptz not null default now(),
  check (sender <> recipient)
);
create index if not exists place_suggestions_recipient on public.place_suggestions (recipient, created_at desc);
create index if not exists place_suggestions_sender on public.place_suggestions (sender);

alter table public.place_suggestions enable row level security;

-- Alan kişi, gönderen hâlâ arkadaşıysa görür ve siler (ekleyince ya da kapatınca). Gönderen kendi önerisini görür.
drop policy if exists "place_suggestions: taraflar okur" on public.place_suggestions;
create policy "place_suggestions: taraflar okur" on public.place_suggestions
  for select to authenticated
  using (
    sender = (select auth.uid())
    or (recipient = (select auth.uid()) and public.are_friends(sender, recipient))
  );

drop policy if exists "place_suggestions: alan siler" on public.place_suggestions;
create policy "place_suggestions: alan siler" on public.place_suggestions
  for delete to authenticated
  using (recipient = (select auth.uid()));

-- Ekleme ve değiştirme için kural yok; ayrıca yetkisi de alınır.
revoke insert, update, truncate on public.place_suggestions from anon, authenticated;
revoke all on public.place_suggestions from anon;
grant select, delete on public.place_suggestions to authenticated;

/** Arkadaşa yer önerir. status: sent, already (aynı öneri bekliyor), not_friend, invalid, rate_limited. */
create or replace function public.suggest_place(p_friend uuid, p_place jsonb, p_message text default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  v_name text := left(trim(p_place ->> 'name'), 200);
  v_lat double precision;
  v_lng double precision;
begin
  if uid is null then
    raise exception 'not authenticated';
  end if;
  if p_friend is null or p_friend = uid or not public.are_friends(uid, p_friend) then
    return jsonb_build_object('status', 'not_friend');
  end if;
  if coalesce(v_name, '') = ''
    or jsonb_typeof(p_place -> 'lat') is distinct from 'number'
    or jsonb_typeof(p_place -> 'lng') is distinct from 'number' then
    return jsonb_build_object('status', 'invalid');
  end if;
  v_lat := (p_place ->> 'lat')::double precision;
  v_lng := (p_place ->> 'lng')::double precision;
  if abs(v_lat) > 90 or abs(v_lng) > 180 then
    return jsonb_build_object('status', 'invalid');
  end if;
  if exists (
    select 1 from public.place_suggestions s
    where s.sender = uid and s.recipient = p_friend and s.place ->> 'name' = v_name
      and abs((s.place ->> 'lat')::double precision - v_lat) < 0.01
      and abs((s.place ->> 'lng')::double precision - v_lng) < 0.01
  ) then
    return jsonb_build_object('status', 'already');
  end if;
  if public.ai_quota_take(uid, 'place-suggestion', 30) < 0 then
    return jsonb_build_object('status', 'rate_limited', 'limit', 30);
  end if;
  -- Yalnızca bilinen alanlar saklanır.
  insert into public.place_suggestions (sender, recipient, place, message)
  values (
    uid,
    p_friend,
    jsonb_strip_nulls(jsonb_build_object(
      'name', v_name,
      'nameEn', left(p_place ->> 'nameEn', 200),
      'lat', v_lat,
      'lng', v_lng,
      'category', left(p_place ->> 'category', 20),
      'country', left(p_place ->> 'country', 100),
      'countryCode', left(p_place ->> 'countryCode', 2)
    )),
    nullif(left(trim(p_message), 280), '')
  );
  return jsonb_build_object('status', 'sent');
end;
$$;

revoke execute on function public.suggest_place(uuid, jsonb, text) from public, anon;
grant execute on function public.suggest_place(uuid, jsonb, text) to authenticated;
