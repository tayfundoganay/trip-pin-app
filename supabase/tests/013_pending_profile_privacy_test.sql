-- A2 RLS testi: bekleyen istekte yalnızca ad ve avatar, kabulden sonra ülke listesi görünür.
-- 013_pending_profile_privacy.sql çalıştırıldıktan sonra SQL Editor'da çalıştır.
-- Her şey bir işlem içinde yapılır ve sonunda geri alınır; veritabanında iz kalmaz.
-- Hata vermeden bitiyorsa ("Success. No rows returned") test geçti; başarısızsa hangi kontrolün bozulduğunu yazar.

begin;

insert into auth.users (id, instance_id, aud, role, email)
values
  ('00000000-0000-0000-0000-00000000a201', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a2-ali@test.invalid'),
  ('00000000-0000-0000-0000-00000000a202', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a2-ayse@test.invalid');

insert into public.public_profiles (user_id, name, avatar, countries, pin_count)
values
  ('00000000-0000-0000-0000-00000000a201', 'Ali', '🧭', '{TR,IT}', 5),
  ('00000000-0000-0000-0000-00000000a202', 'Ayşe', '🌍', '{TR,FR,ES}', 9);

-- Ali, Ayşe'ye istek gönderir (bekliyor).
insert into public.friendships (requester, addressee)
values ('00000000-0000-0000-0000-00000000a201', '00000000-0000-0000-0000-00000000a202');

set local role authenticated;

-- Ali olarak: Ayşe'nin satırı tablodan görünmemeli, yalnızca ad ve avatar fonksiyondan gelmeli.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000a201","role":"authenticated"}', true);
do $$
begin
  if exists (select 1 from public.public_profiles where user_id = '00000000-0000-0000-0000-00000000a202') then
    raise exception 'A2: bekleyen istekte gönderen, alanın profil satırını (ülkeler) görebiliyor';
  end if;
  if (select name from public.pending_profiles(array['00000000-0000-0000-0000-00000000a202']::uuid[])) is distinct from 'Ayşe' then
    raise exception 'A2: bekleyen istekte ad görünmüyor';
  end if;
end $$;

-- Ayşe olarak: Ali'nin satırı da görünmemeli; ilgisiz bir kimlik fonksiyondan dönmemeli.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000a202","role":"authenticated"}', true);
do $$
begin
  if exists (select 1 from public.public_profiles where user_id = '00000000-0000-0000-0000-00000000a201') then
    raise exception 'A2: bekleyen istekte alan, gönderenin profil satırını görebiliyor';
  end if;
  if (select count(*) from public.pending_profiles(array['00000000-0000-0000-0000-00000000a201']::uuid[])) <> 1 then
    raise exception 'A2: bekleyen istekte gönderenin adı görünmüyor';
  end if;
end $$;

-- Ayşe isteği kabul eder.
update public.friendships set status = 'accepted'
where requester = '00000000-0000-0000-0000-00000000a201' and addressee = '00000000-0000-0000-0000-00000000a202';

do $$
begin
  if (select countries from public.public_profiles where user_id = '00000000-0000-0000-0000-00000000a201') is distinct from '{TR,IT}'::text[] then
    raise exception 'A2: kabulden sonra ülke listesi görünmüyor';
  end if;
  if exists (select 1 from public.pending_profiles(array['00000000-0000-0000-0000-00000000a201']::uuid[])) then
    raise exception 'A2: kabul edilmiş arkadaş hâlâ bekleyen olarak dönüyor';
  end if;
end $$;

reset role;

rollback;
