-- Trip Pin: arkadaşlık güvenlik düzeltmesi.
-- Supabase panelinde: SQL Editor → New query → bu dosyanın tamamını yapıştır → Run.
-- Tekrar çalıştırmak güvenlidir. 006_social_travel.sql daha önce çalıştırılmış olmalı.
--
-- Sorun: isteği alan kişi satırın tamamını güncelleyebiliyordu; "requester" sütununu başka bir kullanıcının
-- kimliğiyle değiştirip, istek göndermemiş biriyle kendini "arkadaş" yapabiliyordu (profilini ve akışını
-- görmek, onu kendi seyahatine eklemek için).
-- Çözüm: güncelleme izni yalnızca "status" sütununa verilir; ayrıca bir tetikleyici taraflar değişirse
-- güncellemeyi reddeder (izinler sonradan genişletilse bile korur).

revoke update on public.friendships from authenticated;
grant update (status) on public.friendships to authenticated;

create or replace function public.friendships_lock_parties()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.requester is distinct from old.requester
     or new.addressee is distinct from old.addressee
     or new.created_at is distinct from old.created_at then
    raise exception 'friendship parties cannot be changed';
  end if;
  return new;
end;
$$;

drop trigger if exists friendships_lock_parties on public.friendships;
create trigger friendships_lock_parties
  before update on public.friendships
  for each row execute function public.friendships_lock_parties();
