-- Схема бюджету: категорії, періоди, план, операції.
-- Кожен рядок належить користувачу (user_id) і захищений Row Level Security.

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null check (length(name) between 1 and 60),
  grp text not null check (grp in ('required','debt','savings','variable','wants','donations')),
  sort int not null default 0,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

-- Період: "2026-12-A" = 4–17 число (зарплата), "2026-12-B" = 18 число – 3 наступного місяця (аванс).
create table public.periods (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  key text not null check (key ~ '^\d{4}-\d{2}-[AB]$'),
  expected_income numeric(12,2) not null default 0 check (expected_income >= 0),
  note text not null default '',
  primary key (user_id, key)
);

create table public.plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  period text not null check (period ~ '^\d{4}-\d{2}-[AB]$'),
  category_id uuid not null references public.categories on delete cascade,
  amount numeric(12,2) not null default 0 check (amount >= 0),
  paid boolean not null default false,
  unique (user_id, period, category_id)
);

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  date date not null default current_date,
  period text not null check (period ~ '^\d{4}-\d{2}-[AB]$'),
  kind text not null default 'expense' check (kind in ('expense','income')),
  amount numeric(12,2) not null check (amount > 0),
  category_id uuid references public.categories on delete set null,
  note text not null default '',
  created_at timestamptz not null default now()
);

create index on public.transactions (user_id, period);
create index on public.transactions (user_id, date desc);
create index on public.plans (user_id, period);

alter table public.categories enable row level security;
alter table public.periods enable row level security;
alter table public.plans enable row level security;
alter table public.transactions enable row level security;

create policy "own rows" on public.categories for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own rows" on public.periods for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own rows" on public.plans for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own rows" on public.transactions for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
