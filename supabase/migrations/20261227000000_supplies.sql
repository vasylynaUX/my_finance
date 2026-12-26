-- Вкладка «Запаси»: речі, які закінчуються (корм, косметика), і кожна їхня упаковка з датами.
-- Наявні дані не змінюються. Міграцію можна запускати повторно.

create table if not exists public.supplies (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null check (length(name) between 1 and 80),
  -- Об'єм або вага словами: «12 кг», «50 мл».
  size text not null default '' check (length(size) <= 40),
  -- Остання відома ціна упаковки.
  price numeric(12, 2) check (price >= 0),
  tags text[] not null default '{}' check (cardinality(tags) <= 10),
  -- Скільки місяців можна користуватися після відкриття.
  shelf_months int check (shelf_months between 1 and 60),
  -- На скільки днів приблизно вистачає: для прогнозу, доки немає жодної закінченої упаковки.
  guess_days int check (guess_days between 1 and 3650),
  -- Скільки невідкритих упаковок удома.
  spares int not null default 0 check (spares between 0 and 99),
  -- За скільки днів до закінчення підказувати.
  remind_days int not null default 7 check (remind_days between 0 and 90),
  -- Витрата в «Плані», куди додавати покупку.
  category_id uuid references public.categories on delete set null,
  -- Поки не купую: без підказок.
  paused boolean not null default false,
  -- Що вже зробили з підказкою в «Плані»: {"pack": id упаковки, "state": "planned" | "skipped", "period": ключ періоду}.
  hint jsonb,
  created_at timestamptz not null default now(),
  unique (id, user_id)
);

create table if not exists public.supply_packs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  supply_id uuid not null,
  -- Смак або вид, якщо відкрито кілька одразу.
  label text not null default '' check (length(label) <= 40),
  opened_on date not null,
  -- Останній день користування; порожньо — ще відкрита.
  finished_on date check (finished_on >= opened_on),
  price numeric(12, 2) check (price >= 0),
  created_at timestamptz not null default now(),
  -- Упаковка завжди належить речі того самого користувача.
  foreign key (supply_id, user_id) references public.supplies (id, user_id) on delete cascade
);
create index if not exists supplies_user on public.supplies (user_id);
create index if not exists supplies_category on public.supplies (category_id);
create index if not exists supply_packs_supply on public.supply_packs (supply_id, user_id);
create index if not exists supply_packs_user on public.supply_packs (user_id);

alter table public.supplies enable row level security;
alter table public.supply_packs enable row level security;
revoke all on public.supplies, public.supply_packs from anon;
grant select, insert, update, delete on public.supplies, public.supply_packs to authenticated;
drop policy if exists "own rows" on public.supplies;
create policy "own rows" on public.supplies for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "own rows" on public.supply_packs;
create policy "own rows" on public.supply_packs for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
