-- Сторінка «Вішліст»: групи бажань, бажання, бронювання гостями за посиланням.
-- Міграцію можна запускати повторно: усе створюється лише якщо його ще немає.

-- ——— Групи: у кожної своє посилання і власний режим сюрпризу ———
create table if not exists public.wish_groups (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null check (length(name) between 1 and 60),
  -- Сюрприз: власниця не бачить, що вже забронювали.
  surprise boolean not null default false,
  -- Випадковий ключ посилання /w/<ключ>; новий ключ робить старе посилання недійсним.
  share_token text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')
    check (length(share_token) between 32 and 128 and share_token ~ '^[A-Za-z0-9_-]+$'),
  -- Доступ за посиланням можна тимчасово закрити.
  shared boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists wish_groups_user on public.wish_groups (user_id);

-- ——— Бажання: одне бажання може бути в кількох групах ———
create table if not exists public.wishes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null check (length(title) between 1 and 160),
  url text not null default '' check (length(url) <= 2000),
  description text not null default '' check (length(description) <= 1000),
  -- «Мої побажання»: розмір, колір, модель.
  notes text not null default '' check (length(notes) <= 1000),
  image_url text not null default '' check (length(image_url) <= 2000),
  price numeric(12,2) check (price >= 0),
  currency text not null default 'UAH' check (currency in ('UAH','USD','EUR')),
  priority text not null default 'medium' check (priority in ('high','medium','low')),
  -- Позначає лише власниця: подарунок уже в неї.
  received_at timestamptz,
  sort int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists wishes_user on public.wishes (user_id);

create table if not exists public.wish_group_items (
  wish_id uuid not null references public.wishes on delete cascade,
  group_id uuid not null references public.wish_groups on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  primary key (wish_id, group_id)
);
create index if not exists wish_group_items_group on public.wish_group_items (group_id);

-- ——— Бронювання: одне на бажання (діє в усіх його групах). Імен не зберігаємо. ———
-- guest_hash — SHA-256 від випадкового ключа, який живе лише в браузері гостя.
create table if not exists public.wish_reservations (
  wish_id uuid primary key references public.wishes on delete cascade,
  guest_hash text not null,
  created_at timestamptz not null default now()
);

-- ——— Доступ власниці: кожен бачить лише свої рядки ———
do $$
declare t text;
begin
  foreach t in array array['wish_groups','wishes','wish_group_items'] loop
    execute format('alter table public.%I enable row level security', t);
    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = t and policyname = 'own rows') then
      execute format('create policy "own rows" on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    end if;
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- Бажання й група в одному зв'язку мають належати тій самій власниці.
create or replace function public.wish_group_items_same_owner() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.wishes where id = new.wish_id and user_id = new.user_id)
     or not exists (select 1 from public.wish_groups where id = new.group_id and user_id = new.user_id) then
    raise exception 'wish and group must belong to the same user';
  end if;
  return new;
end $$;
drop trigger if exists wish_group_items_same_owner on public.wish_group_items;
create trigger wish_group_items_same_owner before insert or update on public.wish_group_items
  for each row execute function public.wish_group_items_same_owner();

-- Бронювання власниця бачить лише для своїх бажань і лише якщо жодна з груп бажання не в режимі сюрпризу.
-- Бачить тільки сам факт бронювання (wish_id), ключ гостя їй недоступний.
alter table public.wish_reservations enable row level security;
revoke all on public.wish_reservations from anon, authenticated;
grant select (wish_id) on public.wish_reservations to authenticated;
do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'wish_reservations' and policyname = 'owner sees reservations without surprise') then
    create policy "owner sees reservations without surprise" on public.wish_reservations for select to authenticated
      using (
        exists (select 1 from public.wishes w where w.id = wish_id and w.user_id = (select auth.uid()))
        and not exists (
          select 1 from public.wish_group_items gi join public.wish_groups g on g.id = gi.group_id
          where gi.wish_id = wish_reservations.wish_id and g.surprise
        )
      );
  end if;
end $$;

-- ——— Гість за посиланням: лише через ці функції, напряму до таблиць доступу немає ———
create or replace function public.wish_guest_hash(p_guest text) returns text
language sql immutable as $$ select encode(sha256(convert_to(p_guest, 'UTF8')), 'hex') $$;

-- Група за ключем посилання: назва й бажання, що ще не отримані, зі станом free / mine / taken.
create or replace function public.wishlist_public(p_token text, p_guest text)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare g public.wish_groups; h text;
begin
  if p_token is null or length(p_token) < 32 then return null; end if;
  select * into g from public.wish_groups where share_token = p_token and shared;
  if not found then return null; end if;
  h := case when p_guest is not null and length(p_guest) >= 20 then public.wish_guest_hash(p_guest) end;
  return jsonb_build_object(
    'name', g.name,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', w.id, 'title', w.title, 'url', w.url, 'description', w.description, 'notes', w.notes,
        'image_url', w.image_url, 'price', w.price, 'currency', w.currency, 'priority', w.priority,
        'state', case when r.wish_id is null then 'free' when h is not null and r.guest_hash = h then 'mine' else 'taken' end
      ) order by w.sort, w.created_at)
      from public.wish_group_items gi
      join public.wishes w on w.id = gi.wish_id
      left join public.wish_reservations r on r.wish_id = w.id
      where gi.group_id = g.id and w.received_at is null
    ), '[]'::jsonb)
  );
end $$;

-- Забронювати: 'ok' — твоє, 'taken' — уже взяв хтось інший, 'gone' — посилання чи бажання недоступні.
create or replace function public.wishlist_reserve(p_token text, p_wish uuid, p_guest text)
returns text
language plpgsql volatile security definer set search_path = public as $$
declare gid uuid; h text; cur text;
begin
  if p_guest is null or length(p_guest) < 20 or length(p_guest) > 200 then return 'gone'; end if;
  select id into gid from public.wish_groups where share_token = p_token and shared;
  if gid is null then return 'gone'; end if;
  if not exists (
    select 1 from public.wish_group_items gi join public.wishes w on w.id = gi.wish_id
    where gi.group_id = gid and gi.wish_id = p_wish and w.received_at is null
  ) then return 'gone'; end if;
  h := public.wish_guest_hash(p_guest);
  -- Первинний ключ на wish_id: з двох одночасних запитів виграє перший.
  insert into public.wish_reservations (wish_id, guest_hash) values (p_wish, h) on conflict (wish_id) do nothing;
  select guest_hash into cur from public.wish_reservations where wish_id = p_wish;
  return case when cur = h then 'ok' else 'taken' end;
end $$;

-- Скасувати можна лише своє бронювання (з того ж браузера).
create or replace function public.wishlist_cancel(p_token text, p_wish uuid, p_guest text)
returns text
language plpgsql volatile security definer set search_path = public as $$
declare gid uuid;
begin
  if p_guest is null or length(p_guest) < 20 then return 'gone'; end if;
  select id into gid from public.wish_groups where share_token = p_token and shared;
  if gid is null then return 'gone'; end if;
  if not exists (select 1 from public.wish_group_items where group_id = gid and wish_id = p_wish) then return 'gone'; end if;
  delete from public.wish_reservations where wish_id = p_wish and guest_hash = public.wish_guest_hash(p_guest);
  return case when found then 'ok' else 'gone' end;
end $$;

revoke all on function public.wishlist_public(text, text), public.wishlist_reserve(text, uuid, text), public.wishlist_cancel(text, uuid, text) from public;
grant execute on function public.wishlist_public(text, text), public.wishlist_reserve(text, uuid, text), public.wishlist_cancel(text, uuid, text) to anon, authenticated;
revoke all on function public.wish_group_items_same_owner() from public, anon, authenticated;

-- ——— Фото бажань: публічні для перегляду (гість бачить їх без входу), писати — лише у свою теку ———
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('wishlist', 'wishlist', true, 5242880, array['image/webp','image/jpeg','image/png'])
on conflict (id) do nothing;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'wishlist own files') then
    create policy "wishlist own files" on storage.objects for all to authenticated
      using (bucket_id = 'wishlist' and (storage.foldername(name))[1] = (select auth.uid())::text)
      with check (bucket_id = 'wishlist' and (storage.foldername(name))[1] = (select auth.uid())::text);
  end if;
end $$;
