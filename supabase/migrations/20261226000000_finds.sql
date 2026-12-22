-- Сторінка «Знахідки»: збережені сайти з описом і тегами.
-- Наявні дані не змінюються. Міграцію можна запускати повторно.

create table if not exists public.saved_sites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  url text not null check (url ~* '^https?://' and length(url) <= 2000),
  title text not null check (length(title) between 1 and 160),
  icon_url text not null default '' check (length(icon_url) <= 2000),
  -- Що тут купую або для чого цей сайт.
  note text not null default '' check (length(note) <= 500),
  tags text[] not null default '{}' check (cardinality(tags) <= 10),
  -- Коли сайт уперше відкрили зі списку; порожньо — сайт ще «новий».
  opened_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists saved_sites_user_created on public.saved_sites (user_id, created_at desc);

alter table public.saved_sites enable row level security;
revoke all on public.saved_sites from anon;
grant select, insert, update, delete on public.saved_sites to authenticated;
drop policy if exists "own rows" on public.saved_sites;
create policy "own rows" on public.saved_sites for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
