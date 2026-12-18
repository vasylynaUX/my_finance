-- Пов'язані сторінки: власні категорії (групи), факт у плані, журнал доходів, борги.
-- Міграцію можна запускати повторно: усе створюється лише якщо його ще немає,
-- а наявні дані переносяться один раз і не дублюються.
-- Містить і зміни з 20261219000000_plan_tools.sql, тож окремо його застосовувати не треба.

-- ——— З plan_tools: іконки, приховані витрати періоду, підписки ———
alter table public.categories add column if not exists icon text not null default '';
alter table public.periods add column if not exists hidden_categories uuid[] not null default '{}';

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null check (length(name) between 1 and 60),
  price numeric(12,2) not null default 0 check (price >= 0),
  start_date date not null default current_date,
  every text not null default 'month' check (every in ('week','month','year')),
  site text not null default '',
  logo text not null default '' check (length(logo) <= 200000),
  sort int not null default 0,
  created_at timestamptz not null default now()
);

-- ——— Категорії (групи витрат): шість постійних з тегом і власні без тегу ———
create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null check (length(name) between 1 and 40),
  color text not null default '#A48BFF' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  tag text check (tag in ('required','debt','savings','variable','wants','donations')),
  sort int not null default 0,
  created_at timestamptz not null default now(),
  unique (user_id, tag)
);

insert into public.groups (user_id, name, color, tag, sort)
select u.user_id, g.name, g.color, g.tag, g.sort
from (
  select user_id from public.categories
  union select user_id from public.periods
  union select user_id from public.plans
) u
cross join (values
  ('Обов''язкове', '#5B8DEF', 'required', 10),
  ('Борги', '#FF6B6B', 'debt', 20),
  ('Накопичення', '#3DD68C', 'savings', 30),
  ('Змінне', '#F5B53D', 'variable', 40),
  ('Хочу', '#E879C6', 'wants', 50),
  ('Донати', '#2EC4B6', 'donations', 60)
) as g(name, color, tag, sort)
on conflict (user_id, tag) do nothing;

alter table public.categories add column if not exists group_id uuid references public.groups on delete restrict;
-- Витрата у власній категорії не має старої групи grp.
alter table public.categories alter column grp drop not null;
-- «Додавати в кожен новий період»: якщо вимкнено, витрата є лише там, де її додали.
alter table public.categories add column if not exists auto boolean not null default true;
alter table public.periods add column if not exists income_carried boolean not null default false;

update public.categories c set group_id = g.id
from public.groups g
where c.group_id is null and g.user_id = c.user_id and g.tag = c.grp;

-- ——— Факт у плані; наявні витрати з «Операцій» переносяться у факт ———
alter table public.plans add column if not exists fact numeric(12,2) check (fact >= 0);

with s as (
  select user_id, period, category_id, sum(amount) as total
  from public.transactions
  where kind = 'expense' and category_id is not null
  group by user_id, period, category_id
)
insert into public.plans (user_id, period, category_id, amount, paid, fact)
select user_id, period, category_id, 0, false, total from s
on conflict (user_id, period, category_id) do update
  set fact = excluded.fact
  where public.plans.fact is null;

-- ——— Журнал доходів ———
create table if not exists public.incomes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  period text not null check (period ~ '^\d{4}-\d{2}-[AB]$'),
  name text not null check (length(name) between 1 and 60),
  date date not null default current_date,
  expected numeric(12,2) check (expected >= 0),
  received numeric(12,2) check (received >= 0),
  kind text not null default 'extra' check (kind in ('period','extra')),
  sort int not null default 0,
  source_txn uuid unique,
  created_at timestamptz not null default now()
);
create index if not exists incomes_user_period on public.incomes (user_id, period);

-- Очікуваний дохід періоду → запис «Зарплата» (4–17) або «Аванс» (18–3).
insert into public.incomes (user_id, period, name, date, expected, kind)
select p.user_id, p.key,
  case when right(p.key, 1) = 'A' then 'Зарплата' else 'Аванс' end,
  (left(p.key, 7) || case when right(p.key, 1) = 'A' then '-04' else '-18' end)::date,
  p.expected_income, 'period'
from public.periods p
where p.expected_income > 0
  and not exists (select 1 from public.incomes i where i.user_id = p.user_id and i.period = p.key and i.kind = 'period');

-- Зарплата чи аванс з «Операцій» (у примітці «зарплата» або «аванс») → «Отримано» доходу періоду.
update public.incomes i set received = s.total
from (
  select user_id, period, sum(amount) as total
  from public.transactions
  where kind = 'income' and note ~* '(зарп|аванс)'
  group by user_id, period
) s
where i.user_id = s.user_id and i.period = s.period and i.kind = 'period' and i.received is null;

-- Решта доходів з «Операцій» → додаткові доходи, вже отримані.
insert into public.incomes (user_id, period, name, date, received, kind, source_txn)
select t.user_id, t.period, coalesce(nullif(left(t.note, 60), ''), 'Дохід'), t.date, t.amount, 'extra', t.id
from public.transactions t
where t.kind = 'income'
  and not (t.note ~* '(зарп|аванс)' and exists (
    select 1 from public.incomes i where i.user_id = t.user_id and i.period = t.period and i.kind = 'period'))
on conflict (source_txn) do nothing;

-- ——— Борги: загальна сума і графік платежів ———
create table if not exists public.debts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  category_id uuid not null references public.categories on delete cascade,
  total numeric(12,2) not null default 0 check (total >= 0),
  payments int not null default 1 check (payments between 1 and 600),
  pay_day int not null default 1 check (pay_day between 1 and 31),
  payment numeric(12,2) not null default 0 check (payment >= 0),
  first_date date not null default current_date,
  created_at timestamptz not null default now(),
  unique (category_id)
);

-- ——— Доступ: кожен бачить лише свої рядки ———
alter table public.subscriptions enable row level security;
alter table public.groups enable row level security;
alter table public.incomes enable row level security;
alter table public.debts enable row level security;

drop policy if exists "own rows" on public.subscriptions;
create policy "own rows" on public.subscriptions for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "own rows" on public.groups;
create policy "own rows" on public.groups for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "own rows" on public.incomes;
create policy "own rows" on public.incomes for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "own rows" on public.debts;
create policy "own rows" on public.debts for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant select, insert, update, delete on public.subscriptions, public.groups, public.incomes, public.debts to authenticated;
