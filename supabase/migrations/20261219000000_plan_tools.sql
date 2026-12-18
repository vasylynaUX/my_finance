-- Інструменти сторінки «План»: іконки категорій, вибір категорій на період,
-- порядок груп і підписки. Усе лише додається, наявні дані не змінюються.

-- Іконка категорії (ключ із набору застосунку; порожньо = підібрати за назвою).
alter table public.categories add column if not exists icon text not null default '';

-- Категорії, приховані в конкретному періоді («Категорії на період»).
alter table public.periods add column if not exists hidden_categories uuid[] not null default '{}';

-- Налаштування користувача: порядок груп.
create table if not exists public.user_settings (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  group_order text[] not null default '{}'
);

-- Підписки: назва, ціна, перша дата списання, як часто, сайт і логотип.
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

alter table public.user_settings enable row level security;
alter table public.subscriptions enable row level security;

drop policy if exists "own rows" on public.user_settings;
create policy "own rows" on public.user_settings for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "own rows" on public.subscriptions;
create policy "own rows" on public.subscriptions for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant select, insert, update, delete on public.user_settings, public.subscriptions to authenticated;
