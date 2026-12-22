-- Доступ за запрошенням: хто керує доступом і одноразові посилання (запрошення й новий пароль).
-- Наявні дані не змінюються. Міграцію можна запускати повторно.

-- ——— Хто запрошує: один користувач, перший створений у проєкті ———
create table if not exists public.app_owner (
  only_one boolean primary key default true check (only_one),
  user_id uuid not null references auth.users on delete cascade
);
insert into public.app_owner (user_id)
select id from auth.users order by created_at, id limit 1
on conflict (only_one) do nothing;

alter table public.app_owner enable row level security;
revoke all on public.app_owner from anon, authenticated;
grant select on public.app_owner to authenticated, service_role;
drop policy if exists "owner sees self" on public.app_owner;
create policy "owner sees self" on public.app_owner for select to authenticated
  using (user_id = (select auth.uid()));

-- ——— Одноразові посилання ———
-- Сам ключ посилання не зберігається, лише його SHA-256.
create table if not exists public.access_links (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('invite','reset')),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  -- Для кого запрошення, своїми словами («Оля»).
  note text not null default '' check (length(note) <= 60),
  -- Чий пароль змінює посилання (лише для reset).
  user_id uuid references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz,
  check ((kind = 'reset') = (user_id is not null))
);

-- Із браузера таблиця недоступна нікому: з нею працює лише сервер сайту із секретним ключем.
alter table public.access_links enable row level security;
revoke all on public.access_links from anon, authenticated;
grant usage on schema public to service_role;
grant select, insert, update, delete on public.access_links to service_role;
-- Сервер ставить новому користувачу нейтральний поділ на періоди (календарний місяць).
grant select, insert, update on public.user_settings to service_role;

-- ——— Видалення акаунта ———
-- Разом з акаунтом зникають усі його рядки. restrict міг би це заблокувати залежно від порядку видалення;
-- no action так само не дає видалити категорію з витратами, але перевіряє це в кінці запиту.
alter table public.categories drop constraint if exists categories_group_id_fkey;
alter table public.categories add constraint categories_group_id_fkey
  foreign key (group_id) references public.groups on delete no action;
