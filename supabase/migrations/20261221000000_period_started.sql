-- Новий період порожній, поки його не почали заповнювати: кнопкою «Почати період»,
-- «Перенести план» або вибором витрат на період.
-- Міграцію можна запускати повторно.

alter table public.periods add column if not exists started boolean not null default false;

-- Поточний період (за київським часом) у форматі ключа: 4–17 → A, 18–3 → B.
create or replace function pg_temp.period_key(d date) returns text language sql immutable as $$
  select case
    when extract(day from d) >= 18 then to_char(d, 'YYYY-MM') || '-B'
    when extract(day from d) >= 4 then to_char(d, 'YYYY-MM') || '-A'
    else to_char(d - interval '1 month', 'YYYY-MM') || '-B'
  end
$$;

-- Наявні періоди з даними й усі до поточного включно вважаються розпочатими.
insert into public.periods (user_id, key)
select distinct p.user_id, p.period from public.plans p
where (p.amount > 0 or p.fact is not null or p.paid)
on conflict (user_id, key) do nothing;

update public.periods pe set started = true
where not pe.started and (
  pe.key <= pg_temp.period_key((now() at time zone 'Europe/Kyiv')::date)
  or exists (
    select 1 from public.plans p
    join public.categories c on c.id = p.category_id
    where p.user_id = pe.user_id and p.period = pe.key
      and (p.fact is not null or p.paid or (p.amount > 0 and not exists (select 1 from public.debts d where d.category_id = c.id)))
  )
);

-- Зарплата чи аванс, які тестова версія сама підставила в майбутні незаповнені періоди, прибираємо.
delete from public.incomes i
using public.periods pe
where pe.user_id = i.user_id and pe.key = i.period and not pe.started
  and i.kind = 'period' and i.received is null
  and i.created_at >= '2026-12-18 20:00+00';
