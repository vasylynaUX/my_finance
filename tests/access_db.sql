\set ON_ERROR_STOP on
create or replace function pg_temp.ok(name text, cond boolean) returns void language plpgsql as $$
begin if cond then raise notice 'PASS %', name; else raise exception 'FAIL %', name; end if; end $$;

select pg_temp.ok('запрошує перший створений користувач', (select user_id = '00000000-0000-0000-0000-00000000000a' from public.app_owner));

-- Однакові дані для A і B, вставлені від імені кожного.
create or replace function pg_temp.fill(u uuid) returns void language plpgsql as $$
declare g uuid; c uuid; l uuid; h uuid; wg uuid; w uuid; sp uuid;
begin
  perform set_config('request.jwt.claim.sub', u::text, true);
  insert into public.groups (name) values ('Група') returning id into g;
  insert into public.categories (name, group_id) values ('Витрата', g) returning id into c;
  insert into public.periods (key) values ('2026-12-01');
  insert into public.plans (period, category_id, amount) values ('2026-12-01', c, 5);
  insert into public.transactions (period, amount, category_id) values ('2026-12-01', 5, c);
  insert into public.user_settings (period_rules) values ('[]');
  insert into public.subscriptions (name) values ('x');
  insert into public.incomes (period, name) values ('2026-12-01', 'x');
  insert into public.debts (category_id) values (c);
  insert into public.goal_years (year) values (2026);
  insert into public.moodboard_items (year, kind) values (2026, 'text');
  insert into public.goal_lists (year, name) values (2026, 'x') returning id into l;
  insert into public.goals (list_id, title, category_id) values (l, 'x', c);
  insert into public.mandala_cells (year, block, cell) values (2026, 0, 0);
  insert into public.habits (name, days) values ('x', 5) returning id into h;
  insert into public.habit_checks (habit_id, day) values (h, '2026-12-01');
  insert into public.wish_groups (name) values ('x') returning id into wg;
  insert into public.wishes (title) values ('x') returning id into w;
  insert into public.wish_group_items (wish_id, group_id) values (w, wg);
  insert into public.saved_sites (url, title) values ('https://x.example/', 'x');
  insert into public.supplies (name, category_id) values ('x', c) returning id into sp;
  insert into public.supply_packs (supply_id, opened_on) values (sp, '2026-12-01');
end $$;
grant usage on schema public to authenticated;
set role authenticated;
select pg_temp.fill('00000000-0000-0000-0000-00000000000a');
select pg_temp.fill('00000000-0000-0000-0000-00000000000b');

-- B у кожній таблиці з user_id бачить лише свій рядок і не може змінити чи видалити чужий.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
do $$
declare t text; n int; bad int; tables int := 0;
begin
  for t in select c.table_name from information_schema.columns c join pg_tables p on p.schemaname = 'public' and p.tablename = c.table_name
           where c.table_schema = 'public' and c.column_name = 'user_id' and c.table_name not in ('app_owner', 'access_links') loop
    execute format('select count(*), count(*) filter (where user_id <> auth.uid()) from public.%I', t) into n, bad;
    if n <> 1 or bad <> 0 then raise exception 'FAIL %: B бачить % рядків, чужих %', t, n, bad; end if;
    execute format('delete from public.%I where user_id = ''00000000-0000-0000-0000-00000000000a''', t);
    get diagnostics n = row_count;
    if n <> 0 then raise exception 'FAIL %: B видалила чуже', t; end if;
    tables := tables + 1;
  end loop;
  raise notice 'PASS ізоляція в % таблицях', tables;
end $$;
do $$ begin
  insert into public.incomes (user_id, period, name) values ('00000000-0000-0000-0000-00000000000a', '2026-12-01', 'чуже');
  raise exception 'FAIL B вставила рядок від імені A';
exception when insufficient_privilege then raise notice 'PASS B не вставляє рядки від імені A'; end $$;

select pg_temp.ok('B не бачить, хто власниця', (select count(*) = 0 from public.app_owner));
do $$ begin
  update public.app_owner set user_id = auth.uid();
  raise exception 'FAIL B змінила власницю';
exception when insufficient_privilege then raise notice 'PASS B не може стати власницею'; end $$;
do $$ begin
  perform * from public.access_links;
  raise exception 'FAIL посилання видно з браузера';
exception when insufficient_privilege then raise notice 'PASS посилання недоступні користувачам'; end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
do $$ begin
  insert into public.access_links (kind, token_hash, expires_at) values ('invite', repeat('a', 64), now());
  raise exception 'FAIL посилання створено повз сервер';
exception when insufficient_privilege then raise notice 'PASS навіть власниця створює посилання лише через сервер'; end $$;

set role service_role;
insert into public.access_links (kind, token_hash, expires_at) values ('invite', repeat('a', 64), now() + interval '1 day');
insert into public.access_links (kind, token_hash, expires_at, user_id) values ('reset', repeat('b', 64), now() + interval '1 day', '00000000-0000-0000-0000-00000000000b');
update public.access_links set used_at = now() where token_hash = repeat('a', 64);
insert into public.user_settings (user_id) values ('00000000-0000-0000-0000-00000000000b') on conflict do nothing;
reset role;

do $$ begin
  delete from public.groups where user_id = '00000000-0000-0000-0000-00000000000a';
  raise exception 'FAIL категорію з витратами видалено';
exception when foreign_key_violation then raise notice 'PASS категорію з витратами видалити не можна'; end $$;

delete from auth.users where id = '00000000-0000-0000-0000-00000000000b';
do $$
declare t text; a int; b int;
begin
  for t in select c.table_name from information_schema.columns c join pg_tables p on p.schemaname = 'public' and p.tablename = c.table_name
           where c.table_schema = 'public' and c.column_name = 'user_id' and c.table_name not in ('app_owner', 'access_links') loop
    execute format('select count(*) filter (where user_id::text like ''%%a''), count(*) filter (where user_id::text like ''%%b'') from public.%I', t) into a, b;
    if a <> 1 or b <> 0 then raise exception 'FAIL %: після видалення B лишилось A=% B=%', t, a, b; end if;
  end loop;
  raise notice 'PASS акаунт B видалено повністю, дані A на місці';
end $$;

-- «Запаси»: упаковку не можна додати до чужої речі, а дати мають іти по порядку.
do $$ declare o uuid; s uuid; begin
  insert into auth.users values ('00000000-0000-0000-0000-00000000000c', now());
  select user_id, id into o, s from public.supplies limit 1;
  begin
    insert into public.supply_packs (user_id, supply_id, opened_on) values ('00000000-0000-0000-0000-00000000000c', s, '2026-12-01');
    raise exception 'FAIL упаковку додано до чужої речі';
  exception when foreign_key_violation then raise notice 'PASS упаковку не додати до чужої речі'; end;
  begin
    insert into public.supply_packs (user_id, supply_id, opened_on, finished_on) values (o, s, '2026-12-02', '2026-12-01');
    raise exception 'FAIL закінчилась раніше, ніж відкрили';
  exception when check_violation then raise notice 'PASS закінчитись раніше відкриття не може'; end;
  delete from public.supplies where id = s;
  if exists (select 1 from public.supply_packs where supply_id = s) then raise exception 'FAIL упаковки лишились без речі'; end if;
  raise notice 'PASS разом із річчю зникає її історія';
end $$;
