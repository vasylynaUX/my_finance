# Мій бюджет

Особистий веб-застосунок для планування й контролю витрат за двома періодами місяця:
**4–17 число** (від зарплати) і **18 число – 3 число** наступного місяця (від авансу).

Перша версія вміє:
- входити за поштою й паролем (Supabase Auth);
- показувати огляд періоду або місяця: дохід, план, витрачено, скільки ще можна витратити й скільки не розподілено;
- швидко додавати витрату чи дохід;
- планувати період за категоріями, копіювати план з того самого періоду минулого місяця, відмічати оплачені платежі;
- переглядати, шукати, змінювати й видаляти операції (з можливістю повернути);
- керувати категоріями: шість груп (Обов'язкове, Борги, Накопичення, Змінне, Хочу, Донати), архів.

Технології: Next.js 16, React 19, Supabase (Postgres + Auth + Row Level Security), Tailwind 4. Розміщення: Vercel.

## Налаштування (один раз)

### 1. Supabase
1. Створіть проєкт на [supabase.com](https://supabase.com).
2. **SQL Editor → New query**: по черзі вставте вміст файлів із `supabase/migrations/` (спершу `..._init.sql`, потім `..._grants.sql`) і натисніть **Run**.
3. **Authentication → Sign In / Providers**: вимкніть **Allow new users to sign up**, щоб ніхто інший не міг зареєструватися.
4. **Authentication → Users → Add user → Create new user**: вкажіть свою пошту й пароль, увімкніть **Auto Confirm User**.
5. **Project Settings → API** (або **Data API**): скопіюйте **Project URL** і **anon / publishable key**.

### 2. Vercel
1. **Add New → Project**, оберіть цей репозиторій з GitHub.
2. У **Environment Variables** додайте:
   - `NEXT_PUBLIC_SUPABASE_URL` — Project URL;
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` — anon / publishable key.
3. Натисніть **Deploy**. Після збірки відкрийте адресу проєкту й увійдіть.

## Локальний запуск

```bash
npm install
cp .env.example .env.local   # заповніть значення
npm run dev
```

Для перегляду інтерфейсу без Supabase поставте `NEXT_PUBLIC_DEMO=1`: дані зберігатимуться лише в браузері.

## Структура
- `supabase/migrations/` — схема бази й правила доступу (кожен бачить лише свої рядки).
- `src/lib/period.ts` — логіка періодів 4→17 і 18→3.
- `src/lib/store.ts` — робота з даними (Supabase або демо).
- `src/components/budget.tsx` — стан застосунку й підсумки.
- `src/app/(app)/` — сторінки: Огляд, План, Операції, Категорії. `src/app/login/` — вхід.
