-- Arkadaşa yer önerme testi. 016_place_suggestions.sql çalıştırıldıktan sonra SQL Editor'da çalıştır.
-- Her şey bir işlem içinde yapılır ve sonunda geri alınır. Hata vermeden bitiyorsa test geçti.

begin;

insert into auth.users (id, instance_id, aud, role, email)
values
  ('00000000-0000-0000-0000-00000000b601', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'b6-ali@test.invalid'),
  ('00000000-0000-0000-0000-00000000b602', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'b6-ayse@test.invalid'),
  ('00000000-0000-0000-0000-00000000b603', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'b6-can@test.invalid');
insert into public.friendships (requester, addressee, status)
values
  ('00000000-0000-0000-0000-00000000b601', '00000000-0000-0000-0000-00000000b602', 'accepted'),
  ('00000000-0000-0000-0000-00000000b601', '00000000-0000-0000-0000-00000000b603', 'pending');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000b601","role":"authenticated"}', true);
do $$
declare
  ayse uuid := '00000000-0000-0000-0000-00000000b602';
  can uuid := '00000000-0000-0000-0000-00000000b603';
  roma jsonb := '{"name":"Roma","lat":41.9,"lng":12.5,"note":"gizli"}';
begin
  if public.suggest_place(ayse, roma, 'Mutlaka git') ->> 'status' <> 'sent' then raise exception '016: öneri gönderilemedi'; end if;
  if public.suggest_place(ayse, roma) ->> 'status' <> 'already' then raise exception '016: aynı öneri ikinci kez yazıldı'; end if;
  if public.suggest_place(can, roma) ->> 'status' <> 'not_friend' then raise exception '016: bekleyen isteğe öneri gitti'; end if;
  if public.suggest_place(ayse, '{"name":"x","lat":"a","lng":1}') ->> 'status' <> 'invalid' then raise exception '016: bozuk konum kabul edildi'; end if;
  if exists (select 1 from public.place_suggestions where place ? 'note') then raise exception '016: bilinmeyen alan saklandı'; end if;
  begin
    insert into public.place_suggestions (sender, recipient, place) values (auth.uid(), can, roma);
    raise exception '016: tabloya doğrudan yazılabildi';
  exception when insufficient_privilege then null;
  end;
end $$;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000b603","role":"authenticated"}', true);
do $$
begin
  if exists (select 1 from public.place_suggestions) then raise exception '016: ilgisiz kişi öneriyi görüyor'; end if;
end $$;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000b602","role":"authenticated"}', true);
do $$
begin
  if (select count(*) from public.place_suggestions) <> 1 then raise exception '016: alan kişi öneriyi görmüyor'; end if;
  delete from public.place_suggestions;
  if exists (select 1 from public.place_suggestions) then raise exception '016: alan kişi öneriyi silemedi'; end if;
end $$;

reset role;
rollback;
