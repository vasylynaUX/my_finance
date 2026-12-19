-- Налаштування періодів: бюджет можна планувати на місяць, двічі на місяць, тиждень чи два тижні.
-- Ключ періоду тепер — дата його початку ("2026-12-18") замість "2026-12-B".
-- Старі ключі перетворюються: A → 4 число, B → 18 число. Міграцію можна запускати повторно.

-- Правила поділу на періоди: [{ "from": "2027-01-04", "kind": "month", "day": 4 }, …].
-- Порожньо — як було: 4–17 і 18–3.
alter table public.user_settings add column if not exists period_rules jsonb not null default '[]';

-- Знімаємо старі перевірки формату ключа.
do $$
declare r record;
begin
  for r in
    select c.conrelid::regclass as tbl, c.conname
    from pg_constraint c
    where c.contype = 'c'
      and (
        (c.conrelid in ('public.plans'::regclass, 'public.incomes'::regclass, 'public.transactions'::regclass)
          and pg_get_constraintdef(c.oid) like '%period ~%')
        or (c.conrelid = 'public.periods'::regclass and pg_get_constraintdef(c.oid) like '%key ~%')
      )
  loop
    execute format('alter table %s drop constraint %I', r.tbl, r.conname);
  end loop;
end $$;

update public.plans set period = left(period, 7) || case right(period, 1) when 'A' then '-04' else '-18' end
  where period ~ '^\d{4}-\d{2}-[AB]$';
update public.incomes set period = left(period, 7) || case right(period, 1) when 'A' then '-04' else '-18' end
  where period ~ '^\d{4}-\d{2}-[AB]$';
update public.transactions set period = left(period, 7) || case right(period, 1) when 'A' then '-04' else '-18' end
  where period ~ '^\d{4}-\d{2}-[AB]$';
update public.periods set key = left(key, 7) || case right(key, 1) when 'A' then '-04' else '-18' end
  where key ~ '^\d{4}-\d{2}-[AB]$';

alter table public.plans add constraint plans_period_check check (period ~ '^\d{4}-\d{2}-\d{2}$');
alter table public.incomes add constraint incomes_period_check check (period ~ '^\d{4}-\d{2}-\d{2}$');
alter table public.transactions add constraint transactions_period_check check (period ~ '^\d{4}-\d{2}-\d{2}$');
alter table public.periods add constraint periods_key_check check (key ~ '^\d{4}-\d{2}-\d{2}$');
