-- Перевірка міграції вішліста на чистому Postgres із заглушками Supabase.
-- Запуск: tests/wishlist_db.sh (створює тимчасову базу, накладає заглушки й міграцію, потім цей файл).
\set ON_ERROR_STOP on
\set QUIET on

create or replace function pg_temp.ok(name text, cond boolean) returns void language plpgsql as $$
begin
  if cond then raise notice 'PASS %', name; else raise exception 'FAIL %', name; end if;
end $$;

-- Дві власниці: A і B.
insert into auth.users (id) values ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b');

-- ——— A створює групи й бажання ———
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
insert into public.wish_groups (id, name, surprise) values
  ('10000000-0000-0000-0000-000000000001', 'Друзі', true),
  ('10000000-0000-0000-0000-000000000002', 'Родина', false);
insert into public.wishes (id, title, price, priority) values
  ('20000000-0000-0000-0000-000000000001', 'Навушники', 13999, 'high'),
  ('20000000-0000-0000-0000-000000000002', 'Кавоварка', 1850, 'high'),
  ('20000000-0000-0000-0000-000000000003', 'Сукня', 3200, 'medium');
insert into public.wish_group_items (wish_id, group_id) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001'),
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002'),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002'),
  ('20000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000002');
update public.wishes set received_at = now() where id = '20000000-0000-0000-0000-000000000003';
select pg_temp.ok('ключ посилання довгий і випадковий', (select bool_and(length(share_token) >= 32) and count(distinct share_token) = 2 from public.wish_groups));

-- ——— B не бачить і не змінює чужого ———
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
select pg_temp.ok('B не бачить груп A', (select count(*) = 0 from public.wish_groups));
select pg_temp.ok('B не бачить бажань A', (select count(*) = 0 from public.wishes));
update public.wishes set title = 'зламано';
delete from public.wish_groups;
do $$ begin
  insert into public.wish_groups (name, user_id) values ('чуже', '00000000-0000-0000-0000-00000000000a');
  raise exception 'FAIL B вставила групу від імені A';
exception when insufficient_privilege or check_violation then raise notice 'PASS B не може створити групу від імені A';
end $$;
-- B не може прив'язати своє бажання до групи A.
insert into public.wishes (id, title) values ('20000000-0000-0000-0000-0000000000b1', 'Бажання B');
do $$ begin
  insert into public.wish_group_items (wish_id, group_id) values ('20000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-000000000002');
  raise exception 'FAIL B додала бажання в групу A';
exception when others then
  if sqlerrm like 'FAIL%' then raise; end if;
  raise notice 'PASS B не може додати бажання в групу A';
end $$;
do $$ begin
  perform 1 from public.wish_reservations;
  raise notice 'PASS читання бронювань без доступу до ключа';
end $$;
do $$ begin
  insert into public.wish_reservations (wish_id, guest_hash) values ('20000000-0000-0000-0000-000000000002', 'x');
  raise exception 'FAIL власниця може напряму вставити бронювання';
exception when insufficient_privilege then raise notice 'PASS напряму бронювати не можна';
end $$;

-- ——— Гість (anon) за посиланням ———
reset role;
select share_token as tf from public.wish_groups where id = '10000000-0000-0000-0000-000000000001' \gset
select share_token as tr from public.wish_groups where id = '10000000-0000-0000-0000-000000000002' \gset
set role anon;
select pg_temp.ok('anon не бачить рядків жодної таблиці', (select count(*) from public.wishes) + (select count(*) from public.wish_groups) + (select count(*) from public.wish_group_items) = 0);
do $$ begin
  perform 1 from public.wish_reservations;
  raise exception 'FAIL anon читає бронювання';
exception when insufficient_privilege then raise notice 'PASS anon не читає бронювання';
end $$;
select pg_temp.ok('чужий ключ нічого не відкриває', public.wishlist_public('nope-nope-nope-nope-nope-nope-nope-nope', 'guest-one-guest-one-guest-one') is null);
select pg_temp.ok('група за посиланням: назва', public.wishlist_public(:'tr', 'guest-one-guest-one-guest-one')->>'name' = 'Родина');
select pg_temp.ok('отримане бажання гостю не показується', jsonb_array_length(public.wishlist_public(:'tr', 'guest-one-guest-one-guest-one')->'items') = 2);
select pg_temp.ok('коротка спроба ключа гостя відхилена', public.wishlist_reserve(:'tr', '20000000-0000-0000-0000-000000000002', 'short') = 'gone');
select pg_temp.ok('гість 1 бронює кавоварку', public.wishlist_reserve(:'tr', '20000000-0000-0000-0000-000000000002', 'guest-one-guest-one-guest-one') = 'ok');
select pg_temp.ok('повторне бронювання тим самим гостем — ok', public.wishlist_reserve(:'tr', '20000000-0000-0000-0000-000000000002', 'guest-one-guest-one-guest-one') = 'ok');
select pg_temp.ok('гість 2 бачить «зайнято»', (select x->>'state' = 'taken' from jsonb_array_elements(public.wishlist_public(:'tr', 'guest-two-guest-two-guest-two')->'items') x where x->>'title' = 'Кавоварка'));
select pg_temp.ok('гість 1 бачить «твоє»', (select x->>'state' = 'mine' from jsonb_array_elements(public.wishlist_public(:'tr', 'guest-one-guest-one-guest-one')->'items') x where x->>'title' = 'Кавоварка'));
select pg_temp.ok('гість 2 не може забронювати зайняте', public.wishlist_reserve(:'tr', '20000000-0000-0000-0000-000000000002', 'guest-two-guest-two-guest-two') = 'taken');
select pg_temp.ok('гість 2 не може скасувати чуже', public.wishlist_cancel(:'tr', '20000000-0000-0000-0000-000000000002', 'guest-two-guest-two-guest-two') = 'gone');
select pg_temp.ok('не можна забронювати бажання з іншої групи через це посилання', public.wishlist_reserve(:'tf', '20000000-0000-0000-0000-000000000002', 'guest-two-guest-two-guest-two') = 'gone');
select pg_temp.ok('не можна забронювати отримане', public.wishlist_reserve(:'tr', '20000000-0000-0000-0000-000000000003', 'guest-two-guest-two-guest-two') = 'gone');
-- Навушники в двох групах: бронювання через «Друзі» видно і в «Родині».
select pg_temp.ok('гість 2 бронює навушники через «Друзі»', public.wishlist_reserve(:'tf', '20000000-0000-0000-0000-000000000001', 'guest-two-guest-two-guest-two') = 'ok');
select pg_temp.ok('бронь діє в усіх групах бажання', (select x->>'state' = 'taken' from jsonb_array_elements(public.wishlist_public(:'tr', 'guest-one-guest-one-guest-one')->'items') x where x->>'title' = 'Навушники'));

-- ——— Що бачить власниця ———
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
select pg_temp.ok('B не змінила й не видалила дані A', (select count(*) = 2 from public.wish_groups) and not exists (select 1 from public.wishes where title = 'зламано'));
select pg_temp.ok('власниця бачить бронь кавоварки (без сюрпризу)', exists (select 1 from public.wish_reservations where wish_id = '20000000-0000-0000-0000-000000000002'));
select pg_temp.ok('бронь навушників прихована: одна з груп у сюрпризі', not exists (select 1 from public.wish_reservations where wish_id = '20000000-0000-0000-0000-000000000001'));
do $$ begin
  perform guest_hash from public.wish_reservations;
  raise exception 'FAIL власниця бачить ключ гостя';
exception when insufficient_privilege then raise notice 'PASS ключ гостя власниці недоступний';
end $$;
update public.wish_groups set surprise = false where id = '10000000-0000-0000-0000-000000000001';
select pg_temp.ok('вимкнула сюрприз — бронь навушників видно', exists (select 1 from public.wish_reservations where wish_id = '20000000-0000-0000-0000-000000000001'));

-- ——— Закрити доступ і нове посилання ———
update public.wish_groups set shared = false where id = '10000000-0000-0000-0000-000000000002';
reset role; set role anon;
select pg_temp.ok('закритий доступ: посилання не відкривається', public.wishlist_public(:'tr', 'guest-one-guest-one-guest-one') is null);
select pg_temp.ok('закритий доступ: бронювати не можна', public.wishlist_reserve(:'tr', '20000000-0000-0000-0000-000000000002', 'guest-one-guest-one-guest-one') = 'gone');
reset role; set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
update public.wish_groups set shared = true, share_token = 'NewTokenNewTokenNewTokenNewToken12' where id = '10000000-0000-0000-0000-000000000002';
reset role; set role anon;
select pg_temp.ok('старе посилання після заміни не працює', public.wishlist_public(:'tr', 'guest-one-guest-one-guest-one') is null);
select pg_temp.ok('нове посилання працює, бронь збереглася', (select x->>'state' = 'mine' from jsonb_array_elements(public.wishlist_public('NewTokenNewTokenNewTokenNewToken12', 'guest-one-guest-one-guest-one')->'items') x where x->>'title' = 'Кавоварка'));
select pg_temp.ok('гість 1 скасовує свою бронь', public.wishlist_cancel('NewTokenNewTokenNewTokenNewToken12', '20000000-0000-0000-0000-000000000002', 'guest-one-guest-one-guest-one') = 'ok');
select pg_temp.ok('після скасування бажання вільне', (select x->>'state' = 'free' from jsonb_array_elements(public.wishlist_public('NewTokenNewTokenNewTokenNewToken12', 'guest-two-guest-two-guest-two')->'items') x where x->>'title' = 'Кавоварка'));

-- ——— Видалення бажання прибирає і бронь ———
reset role; set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
delete from public.wishes where id = '20000000-0000-0000-0000-000000000001';
reset role;
select pg_temp.ok('видалене бажання забирає бронь і зв''язки', not exists (select 1 from public.wish_reservations where wish_id = '20000000-0000-0000-0000-000000000001') and not exists (select 1 from public.wish_group_items where wish_id = '20000000-0000-0000-0000-000000000001'));
do $$ begin
  update public.wish_groups set share_token = 'bad token with spaces and short' where id = '10000000-0000-0000-0000-000000000001';
  raise exception 'FAIL прийнято поганий ключ';
exception when check_violation then raise notice 'PASS ключ посилання перевіряється';
end $$;
\echo ALL WISHLIST DB CHECKS PASSED
