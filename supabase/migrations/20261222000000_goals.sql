-- Сторінка «Цілі»: слово року, мудборд, списки цілей, мандала, трекер звичок.
-- Міграцію можна запускати повторно: усе створюється лише якщо його ще немає.

-- ——— Рік: слово року ———
create table if not exists public.goal_years (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  year int not null check (year between 2000 and 2100),
  word text not null default '' check (length(word) <= 60),
  primary key (user_id, year)
);

-- ——— Мудборд: фото й написи ———
create table if not exists public.moodboard_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  year int not null check (year between 2000 and 2100),
  kind text not null check (kind in ('photo','text')),
  text text not null default '' check (length(text) <= 300),
  label text not null default '' check (length(label) <= 60),
  style text not null default 'plain' check (style in ('plain','accent','green','dark')),
  -- Шлях до фото у сховищі moodboard: <user_id>/<файл>.webp.
  image_path text not null default '',
  w int not null default 1 check (w in (1, 2)),
  h int not null default 1 check (h in (1, 2)),
  sort int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists moodboard_items_user_year on public.moodboard_items (user_id, year);

-- ——— Списки цілей ———
create table if not exists public.goal_lists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  year int not null check (year between 2000 and 2100),
  name text not null check (length(name) between 1 and 60),
  sort int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  list_id uuid not null references public.goal_lists on delete cascade,
  title text not null check (length(title) between 1 and 120),
  note text not null default '' check (length(note) <= 500),
  priority text not null default 'medium' check (priority in ('high','medium','low')),
  sort int not null default 0,
  due date,
  -- Ціль з ціною: скільки треба зібрати і з якої витрати бюджету рахувати накопичене.
  amount numeric(12,2) check (amount > 0),
  category_id uuid references public.categories on delete set null,
  done_at date,
  created_at timestamptz not null default now()
);
create index if not exists goals_list on public.goals (list_id);

-- ——— Мандала: 9 блоків по 9 клітинок ———
-- Блок 4 — центральний: клітинка 4 — головна ціль, решта — 8 напрямів.
-- Центри зовнішніх блоків показують назву напряму з центрального блоку й окремо не зберігаються.
create table if not exists public.mandala_cells (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  year int not null check (year between 2000 and 2100),
  block int not null check (block between 0 and 8),
  cell int not null check (cell between 0 and 8),
  text text not null default '' check (length(text) <= 80),
  done boolean not null default false,
  primary key (user_id, year, block, cell)
);

-- ——— Трекер звичок ———
create table if not exists public.habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null check (length(name) between 1 and 60),
  color text not null default '#5B8DEF' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  start_date date not null default current_date,
  days int not null check (days between 1 and 366),
  sort int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.habit_checks (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  habit_id uuid not null references public.habits on delete cascade,
  day date not null,
  primary key (habit_id, day)
);
create index if not exists habit_checks_user on public.habit_checks (user_id);

-- ——— Доступ: кожен бачить лише свої рядки ———
do $$
declare t text;
begin
  foreach t in array array['goal_years','moodboard_items','goal_lists','goals','mandala_cells','habits','habit_checks'] loop
    execute format('alter table public.%I enable row level security', t);
    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = t and policyname = 'own rows') then
      execute format('create policy "own rows" on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    end if;
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- ——— Сховище фото мудборду: приватне, кожен файл лежить у теці свого користувача ———
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('moodboard', 'moodboard', false, 5242880, array['image/webp','image/jpeg','image/png'])
on conflict (id) do nothing;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'moodboard own files') then
    create policy "moodboard own files" on storage.objects for all to authenticated
      using (bucket_id = 'moodboard' and (storage.foldername(name))[1] = (select auth.uid())::text)
      with check (bucket_id = 'moodboard' and (storage.foldername(name))[1] = (select auth.uid())::text);
  end if;
end $$;
