-- Trip Pin: bekleyen arkadaşlık isteğinde profil gizliliği (A2).
-- Supabase panelinde: SQL Editor → New query → bu dosyanın tamamını yapıştır → Run.
-- Tekrar çalıştırmak güvenlidir. 006_social_travel.sql ve 009_friendship_fix.sql daha önce çalıştırılmış olmalı.
--
-- Sorun: "public_profiles: arkadaşlar okur" kuralı bekleyen istekte de satırın tamamını açıyordu. Kodu bilen biri
-- istek gönderir göndermez karşı tarafın ülke listesini, istek listesini ve sayılarını okuyabiliyordu.
-- Çözüm:
-- 1) Tabloyu yalnızca kabul edilmiş arkadaşlar okur.
-- 2) pending_profiles(): bekleyen istekteki karşı tarafın yalnızca adını ve avatarını döndürür.
-- Aktivite akışı zaten yalnızca kabul edilmiş arkadaşlara açık (006).

drop policy if exists "public_profiles: arkadaşlar okur" on public.public_profiles;
create policy "public_profiles: arkadaşlar okur" on public.public_profiles
  for select to authenticated
  using (public.are_friends((select auth.uid()), user_id));

create or replace function public.pending_profiles(p_ids uuid[])
returns table (user_id uuid, name text, avatar text, avatar_color text)
language sql stable security definer set search_path = ''
as $$
  select p.user_id, p.name, p.avatar, p.avatar_color
  from public.public_profiles p
  where p.user_id = any (p_ids)
    and p.user_id <> (select auth.uid())
    and public.friend_status((select auth.uid()), p.user_id) = 'pending';
$$;

revoke execute on function public.pending_profiles(uuid[]) from public, anon;
grant execute on function public.pending_profiles(uuid[]) to authenticated;
