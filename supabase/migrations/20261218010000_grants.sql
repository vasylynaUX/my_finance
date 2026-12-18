-- Нові проєкти Supabase не дають доступу до нових таблиць автоматично.
-- Дозволяємо ролі authenticated працювати з таблицями; які саме рядки — вирішують правила RLS.
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.categories, public.periods, public.plans, public.transactions to authenticated;
