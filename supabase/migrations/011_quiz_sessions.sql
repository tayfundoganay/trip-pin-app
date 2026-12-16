-- Trip Pin: liderlik tablosu hilesini kapatır (roadmap A1).
-- Supabase panelinde: SQL Editor → New query → bu dosyanın tamamını yapıştır → Run. Tekrar çalıştırmak güvenlidir.
-- 003_quiz_scores.sql ve 004_more_games.sql daha önce çalıştırılmış olmalı. Ardından 012_quiz_bank.sql çalıştırılır.
--
-- Sorun: uygulama skoru doğrudan quiz_scores tablosuna yazıyordu; herkes tarayıcıdan istediği puanı
-- (ör. 2000/2000) ekleyebiliyordu.
-- Çözüm: quiz_scores'a doğrudan yazma izni kaldırılır. Skor yalnızca sunucudaki oyun oturumuyla yazılır:
--   quiz_start   → sunucu turun sorularını soru bankasından (012) seçer, oturumu açar.
--   quiz_show    → soru ekrana geldi (sunucu saatiyle süre ölçümü başlar).
--   quiz_answer  → sunucu cevabı doğru cevapla karşılaştırır, süreyi kendi saatine göre sınırlar, puanı hesaplar.
--   quiz_finish  → bütün sorular cevaplandıysa sunucunun hesapladığı skor quiz_scores'a yazılır (oturum başına bir kez).
-- Puan kuralları lib/games/engine.ts'teki questionPoints ile aynıdır; biri değişirse öteki de değişmeli.

-- ── Tablolar ──

create table if not exists public.quiz_game_types (
  game text not null,
  type text not null,
  primary key (game, type)
);

create table if not exists public.quiz_bank (
  type text not null,
  country text not null,
  variant int not null,
  -- Doğru şıkkın id'si (haritada bul için boş; hedef lat/lng'dir).
  answer text not null,
  lat double precision,
  lng double precision,
  continent text not null,
  has_facts boolean not null,
  primary key (type, country, variant)
);

create table if not exists public.quiz_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  game text not null,
  board text not null,
  total int not null default 0,
  answered int not null default 0,
  points int not null default 0,
  correct int not null default 0,
  streak int not null default 0,
  best_streak int not null default 0,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);

create index if not exists quiz_sessions_user_created on public.quiz_sessions (user_id, created_at desc);

create table if not exists public.quiz_session_questions (
  session_id uuid not null references public.quiz_sessions (id) on delete cascade,
  idx int not null,
  type text not null,
  country text not null,
  variant int not null,
  answer text not null,
  lat double precision,
  lng double precision,
  limit_ms int not null,
  shown_at timestamptz,
  answered_at timestamptz,
  choice text,
  points int,
  correct boolean,
  primary key (session_id, idx)
);

-- Bu tablolara istemciden erişim yok; yalnızca aşağıdaki fonksiyonlar (security definer) kullanır.
alter table public.quiz_game_types enable row level security;
alter table public.quiz_bank enable row level security;
alter table public.quiz_sessions enable row level security;
alter table public.quiz_session_questions enable row level security;
revoke all on public.quiz_game_types, public.quiz_bank, public.quiz_sessions, public.quiz_session_questions
  from anon, authenticated;

-- ── quiz_scores: doğrudan yazma kapanır ──

alter table public.quiz_scores add column if not exists session_id uuid unique;

drop policy if exists "quiz_scores: kendi adına ekler" on public.quiz_scores;
revoke insert, update, delete on public.quiz_scores from anon, authenticated;
grant select on public.quiz_scores to authenticated;

-- ── Oturum başlat ──

create or replace function public.quiz_start(p_game text, p_board text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_region text := split_part(coalesce(p_board, ''), ':', 1);
  v_diff text := split_part(coalesce(p_board, ''), ':', 2);
  v_secs int;
  v_map_secs int;
  v_types text[];
  v_order text[] := '{}';
  v_type text;
  v_pool text[];
  v_used text[] := '{}';
  v_country text;
  v_row public.quiz_bank;
  v_session uuid;
  v_n int := 0;
  v_tries int := 0;
  v_out jsonb := '[]'::jsonb;
begin
  if v_uid is null then
    raise exception 'quiz_auth: giriş gerekli' using errcode = '42501';
  end if;
  if p_board is distinct from v_region || ':' || v_diff
     or v_diff not in ('kolay', 'normal', 'zor')
     or v_region not in ('all', 'EU', 'AS', 'AF', 'NA', 'SA', 'OC', 'AN') then
    raise exception 'quiz_invalid: geçersiz tablo' using errcode = '22023';
  end if;

  select array_agg(gt.type) into v_types from public.quiz_game_types gt where gt.game = p_game;
  if v_types is null then
    raise exception 'quiz_invalid: geçersiz oyun ya da soru bankası boş' using errcode = '22023';
  end if;

  -- Kötüye kullanım sınırı: saatte en çok 60 tur.
  if (select count(*) from public.quiz_sessions s
      where s.user_id = v_uid and s.created_at > now() - interval '1 hour') >= 60 then
    raise exception 'quiz_rate_limit: çok fazla tur' using errcode = '54000';
  end if;
  -- Eski oturumları temizle.
  delete from public.quiz_sessions s where s.user_id = v_uid and s.created_at < now() - interval '1 day';

  v_secs := case v_diff when 'kolay' then 20 when 'normal' then 15 else 8 end;
  v_map_secs := case v_diff when 'kolay' then 30 when 'normal' then 20 else 12 end;

  -- Oyunun soru havuzu (engine.ts questionPool ile aynı): bayrak dışındaki oyunlarda yalnızca bilgisi olan ülkeler.
  select array_agg(distinct b.country) into v_pool
  from public.quiz_bank b
  where b.type = any (v_types)
    and (p_game = 'flags' or b.has_facts)
    and (v_region = 'all' or b.continent = v_region);
  if v_pool is null then
    raise exception 'quiz_invalid: bu seçimde soru yok' using errcode = '22023';
  end if;

  insert into public.quiz_sessions (user_id, game, board) values (v_uid, p_game, p_board)
  returning id into v_session;

  -- engine.ts buildRound ile aynı: türler karışık sırayla döner, her ülke en çok bir kez sorulur.
  while v_n < 10 and v_tries < 40 loop
    v_tries := v_tries + 1;
    if cardinality(v_order) = 0 then
      select array_agg(t order by random()) into v_order from unnest(v_types) t;
    end if;
    v_type := v_order[cardinality(v_order)];
    v_order := v_order[1:cardinality(v_order) - 1];

    v_country := null;
    select c.country into v_country
    from (select distinct b.country from public.quiz_bank b
          where b.type = v_type and b.country = any (v_pool) and not (b.country = any (v_used))) c
    order by random() limit 1;
    if v_country is null then
      continue;
    end if;

    select b.* into v_row from public.quiz_bank b
    where b.type = v_type and b.country = v_country
    order by random() limit 1;

    insert into public.quiz_session_questions (session_id, idx, type, country, variant, answer, lat, lng, limit_ms)
    values (v_session, v_n, v_type, v_country, v_row.variant, v_row.answer, v_row.lat, v_row.lng,
            (case when v_type = 'map' then v_map_secs else v_secs end) * 1000);
    v_out := v_out || jsonb_build_array(jsonb_build_object('type', v_type, 'country', v_country, 'variant', v_row.variant));
    v_used := v_used || v_country;
    v_n := v_n + 1;
  end loop;

  update public.quiz_sessions set total = v_n where id = v_session;
  return jsonb_build_object('session', v_session, 'questions', v_out);
end;
$$;

-- ── Soru ekranda ──

create or replace function public.quiz_show(p_session uuid, p_index int)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.quiz_session_questions q
  set shown_at = now()
  from public.quiz_sessions s
  where s.id = p_session
    and s.user_id = auth.uid()
    and s.finished_at is null
    and s.answered = p_index
    and q.session_id = s.id
    and q.idx = p_index
    and q.shown_at is null;
$$;

-- ── Cevap ──

create or replace function public.quiz_answer(p_session uuid, p_index int, p_choice text, p_ms int)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_s public.quiz_sessions;
  v_q public.quiz_session_questions;
  v_server numeric;
  v_elapsed numeric;
  v_speed int;
  v_ok boolean := false;
  v_points int := 0;
  v_streak int;
  v_lat double precision;
  v_lng double precision;
  v_a double precision;
  v_km double precision;
  v_r double precision := pi() / 180;
begin
  select * into v_s from public.quiz_sessions
  where id = p_session and user_id = auth.uid()
  for update;
  if not found or v_s.finished_at is not null then
    raise exception 'quiz_session: oturum bulunamadı' using errcode = '22023';
  end if;
  if p_index is distinct from v_s.answered then
    raise exception 'quiz_session: soru sırası hatalı' using errcode = '22023';
  end if;
  select * into v_q from public.quiz_session_questions where session_id = p_session and idx = p_index;
  if not found then
    raise exception 'quiz_session: soru bulunamadı' using errcode = '22023';
  end if;

  -- Süre: sunucu saatine göre en fazla 1,5 sn ağ gecikmesi düşülür. Soru ekrana geldi bildirilmediyse hız bonusu yok.
  if v_q.shown_at is null then
    v_server := null;
    v_elapsed := v_q.limit_ms;
  else
    v_server := extract(epoch from (now() - v_q.shown_at)) * 1000;
    v_elapsed := least(v_q.limit_ms, greatest(coalesce(p_ms, 0), v_server - 1500, 0));
  end if;
  v_speed := round(50 * greatest(0, 1 - v_elapsed / v_q.limit_ms));

  if v_server is not null and v_server > v_q.limit_ms + 5000 then
    -- Süre çoktan dolmuş: cevap sayılmaz.
    v_ok := false;
    v_points := 0;
  elsif v_q.type = 'map' then
    if p_choice ~ '^-?[0-9]{1,3}(\.[0-9]+)?,-?[0-9]{1,3}(\.[0-9]+)?$' then
      v_lat := split_part(p_choice, ',', 1)::double precision;
      v_lng := split_part(p_choice, ',', 2)::double precision;
      v_a := sin((v_q.lat - v_lat) * v_r / 2) ^ 2
           + cos(v_lat * v_r) * cos(v_q.lat * v_r) * sin((v_q.lng - v_lng) * v_r / 2) ^ 2;
      v_km := 6371 * 2 * asin(least(1, sqrt(v_a)));
      v_ok := v_km <= 300;
      v_points := round((150 * greatest(0, 1 - greatest(0, v_km - 25) / 2500))::numeric)
                  + case when v_ok then v_speed else 0 end;
    end if;
  else
    v_ok := p_choice = v_q.answer;
  end if;

  v_streak := case when v_ok then v_s.streak + 1 else 0 end;
  if v_ok and v_q.type <> 'map' then
    v_points := 100 + v_speed + least(50, greatest(0, v_streak - 1) * 10);
  end if;

  update public.quiz_session_questions
  set answered_at = now(), choice = left(p_choice, 64), points = v_points, correct = v_ok
  where session_id = p_session and idx = p_index;

  update public.quiz_sessions
  set answered = answered + 1,
      points = points + v_points,
      correct = correct + (case when v_ok then 1 else 0 end),
      streak = v_streak,
      best_streak = greatest(best_streak, v_streak)
  where id = p_session;

  return jsonb_build_object('points', v_points, 'correct', v_ok);
end;
$$;

-- ── Tur sonu: skoru yaz ──

create or replace function public.quiz_finish(p_session uuid, p_display_name text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_s public.quiz_sessions;
  v_name text := regexp_replace(btrim(coalesce(p_display_name, '')), '\s+', ' ', 'g');
begin
  select * into v_s from public.quiz_sessions
  where id = p_session and user_id = auth.uid()
  for update;
  if not found or v_s.finished_at is not null then
    raise exception 'quiz_session: oturum bulunamadı' using errcode = '22023';
  end if;
  if v_s.total = 0 or v_s.answered < v_s.total then
    raise exception 'quiz_session: tur bitmedi' using errcode = '22023';
  end if;
  if v_s.created_at < now() - interval '30 minutes' then
    raise exception 'quiz_session: oturumun süresi doldu' using errcode = '22023';
  end if;
  if char_length(v_name) not between 2 and 24 then
    raise exception 'quiz_invalid: ad 2-24 karakter olmalı' using errcode = '22023';
  end if;

  update public.quiz_sessions set finished_at = now() where id = p_session;

  if v_s.points > 0 then
    insert into public.quiz_scores (user_id, game, board, display_name, points, correct, total, best_streak, session_id)
    values (v_s.user_id, v_s.game, v_s.board, v_name, v_s.points, v_s.correct, v_s.total, v_s.best_streak, v_s.id);
  end if;

  return jsonb_build_object('points', v_s.points, 'correct', v_s.correct, 'total', v_s.total, 'best_streak', v_s.best_streak);
end;
$$;

revoke all on function public.quiz_start(text, text) from public, anon;
revoke all on function public.quiz_show(uuid, int) from public, anon;
revoke all on function public.quiz_answer(uuid, int, text, int) from public, anon;
revoke all on function public.quiz_finish(uuid, text) from public, anon;
grant execute on function public.quiz_start(text, text) to authenticated;
grant execute on function public.quiz_show(uuid, int) to authenticated;
grant execute on function public.quiz_answer(uuid, int, text, int) to authenticated;
grant execute on function public.quiz_finish(uuid, text) to authenticated;
