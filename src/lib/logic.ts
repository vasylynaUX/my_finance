// Розрахунки, спільні для всіх сторінок. Чисті функції: дані на вході, підсумки на виході.
import { addMonths, isoDate, parseIso, periodOf, periodRange, shiftPeriod } from "@/lib/period";
import { chargesIn } from "@/lib/subscriptions";
import type { Category, Debt, Group, Income, PeriodInfo, Plan, Subscription } from "@/lib/types";

export type Data = {
  groups: Group[];
  categories: Category[];
  plans: Plan[];
  incomes: Income[];
  debts: Debt[];
  periods: PeriodInfo[];
  subscriptions: Subscription[];
};

export const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0);

/** Дані періоду. Новий період успадковує від попереднього категорії, прибрані з «Плану»: вони не з'являються, доки їх не додадуть знову. */
export function periodInfo(d: Pick<Data, "periods" | "groups">, p: string): PeriodInfo {
  const own = d.periods.find((x) => x.key === p);
  if (own) return own;
  const prev = d.periods.reduce<PeriodInfo | null>((a, x) => (x.key < p && (!a || x.key > a.key) ? x : a), null);
  return { key: p, hidden_categories: prev ? prev.hidden_categories.filter((h) => d.groups.some((g) => g.id === h)) : [], income_carried: false, started: false };
}

/** Чи прибрано категорію з «Плану» цього періоду. Її витрати, суми й факти при цьому зберігаються. */
export const groupHidden = (d: Pick<Data, "periods" | "groups">, groupId: string, p: string) =>
  periodInfo(d, p).hidden_categories.includes(groupId);

export const planOf = (d: Pick<Data, "plans">, p: string, catId: string) =>
  d.plans.find((x) => x.period === p && x.category_id === catId);

/** Чи є витрата в плані періоду. */
export const visibleIn = (d: Data, cat: Category, p: string) => !groupHidden(d, cat.group_id, p) && includedIn(d, cat, p);

/** Те саме, але без огляду на те, чи прибрано з «Плану» всю категорію. */
export function includedIn(d: Data, cat: Category, p: string): boolean {
  if (cat.archived) return false;
  const info = periodInfo(d, p);
  if (info.hidden_categories.includes(cat.id)) return false;
  // Незаповнений період порожній: у ньому лише те, що туди перенесли чи додали вручну.
  // Платежі за боргами з'являються, щойно період почали.
  if (!info.started) return !!planOf(d, p, cat.id) && !d.debts.some((x) => x.category_id === cat.id);
  return cat.auto || !!planOf(d, p, cat.id);
}

export const sortedGroups = (d: Pick<Data, "groups">) => [...d.groups].sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name));
export const sortedCats = (cs: Category[]) => [...cs].sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name));

/** Витрата, куди сходяться підписки: «Підписки» з іконкою repeat або з такою назвою. */
export const isSubsCat = (c: Category) => c.icon === "repeat" || /підписк/i.test(c.name);

export function subsCharges(subs: Subscription[], p: string) {
  const { start, end } = periodRange(p);
  return subs.flatMap((s) => chargesIn(s, start, end).map((date) => ({ s, date }))).sort((a, b) => a.date.localeCompare(b.date));
}
export const subsSum = (subs: Subscription[], p: string) => sum(subsCharges(subs, p).map((c) => c.s.price));

export type Row = { cat: Category; group: Group; plan: number; fact: number; hasFact: boolean; paid: boolean; auto: boolean };

/** Підсумки одного періоду: те саме бачать «План» і «Огляд». */
export function periodTotals(d: Data, p: string) {
  const groups = sortedGroups(d);
  const subs = subsSum(d.subscriptions, p);
  const rows: Row[] = [];
  for (const g of groups) {
    for (const cat of sortedCats(d.categories.filter((c) => c.group_id === g.id))) {
      if (!visibleIn(d, cat, p)) continue;
      const pl = planOf(d, p, cat.id);
      // Поки план «Підписок» не вписано, він дорівнює сумі списань підписок у періоді.
      const auto = isSubsCat(cat) && !(pl && pl.amount > 0) && subs > 0;
      rows.push({
        cat, group: g, plan: auto ? subs : pl?.amount ?? 0, fact: pl?.fact ?? 0, hasFact: pl?.fact != null,
        paid: pl?.paid ?? false, auto,
      });
    }
  }
  const incomes = d.incomes.filter((i) => i.period === p).sort((a, b) => a.date.localeCompare(b.date) || a.sort - b.sort);
  const received = sum(incomes.map((i) => i.received ?? 0));
  const pending = sum(incomes.filter((i) => i.received == null).map((i) => i.expected ?? 0));
  const expected = sum(incomes.map((i) => i.expected ?? 0));
  // Поки дохід не надійшов, рахуємо від очікуваного.
  const base = sum(incomes.map((i) => i.received ?? i.expected ?? 0));
  const byExpected = pending > 0;
  const planned = sum(rows.map((r) => r.plan));
  // Витрачене в прибраних категоріях не планується, але ці гроші вже пішли: вони лишаються у «Витрачено» й не вважаються вільними.
  const hiddenSpent = sum(d.categories.filter((c) => groupHidden(d, c.group_id, p) && includedIn(d, c, p)).map((c) => planOf(d, p, c.id)?.fact ?? 0));
  const spent = sum(rows.map((r) => r.fact)) + hiddenSpent;
  return { rows, groups, incomes, received, pending, expected, base, byExpected, planned, spent, free: base - planned - hiddenSpent };
}

/** Зарплата, аванс та інші регулярні доходи, що місяць тому надійшли в ті самі дати:
 *  їх підставляємо в період з датою на місяць пізніше. */
export function incomesToCarry(d: Pick<Data, "incomes">, p: string) {
  const { start, end } = periodRange(p);
  const seen = new Set<string>();
  return d.incomes
    .filter((i) => i.kind === "period")
    .map((i) => ({ income: i, date: addMonths(i.date, 1) }))
    .filter((x) => x.date >= start && x.date <= end)
    .sort((a, b) => b.income.date.localeCompare(a.income.date))
    .filter((x) => { const k = `${x.income.name}|${x.date}`; if (seen.has(k)) return false; seen.add(k); return true; })
    .sort((a, b) => a.date.localeCompare(b.date));
}

// ——— Борги ———

/** Дати платежів: перший платіж, далі щомісяця в число pay_day. */
export function schedule(debt: Pick<Debt, "payments" | "pay_day" | "first_date">): string[] {
  if (!debt.first_date) return [];
  const f = parseIso(debt.first_date);
  const out = [debt.first_date];
  for (let i = 1; i < Math.min(debt.payments, 600); i++) {
    const y = f.getFullYear(), m = f.getMonth() + i;
    const last = new Date(y, m + 1, 0).getDate();
    out.push(isoDate(new Date(y, m, Math.min(debt.pay_day, last))));
  }
  return out;
}

/** Суми платежів за періодами: період → сума. */
export function scheduleByPeriod(debt: Debt): Map<string, number> {
  const m = new Map<string, number>();
  for (const date of schedule(debt)) {
    const p = periodOf(date);
    m.set(p, (m.get(p) ?? 0) + debt.payment);
  }
  return m;
}

/** Стан боргу. Платежі з датою до того дня, коли борг завели на сайті, вважаються сплаченими:
 *  їх робили ще до обліку тут. Далі сплачено = факти платежів на «Плані». */
export function debtStatus(d: Data, debt: Debt, today: string) {
  const facts = d.plans.filter((p) => p.category_id === debt.category_id);
  const factSum = sum(facts.map((p) => p.fact ?? 0));
  const dates = schedule(debt);
  const paidPeriods = new Set(facts.filter((p) => (p.fact ?? 0) > 0).map((p) => p.period));
  const since = debt.created_at ? debt.created_at.slice(0, 10) : today;
  const before = dates.filter((x) => x < since && !paidPeriods.has(periodOf(x)));
  const paidDates = new Set([...before, ...dates.filter((x) => paidPeriods.has(periodOf(x)))]);
  const paid = factSum + before.length * debt.payment;
  const done = Math.min(paidDates.size, debt.payments);
  const next = dates.find((x) => x >= today && !paidDates.has(x)) ?? null;
  return { paid, remaining: Math.max(0, debt.total - paid), done, next, dates, paidPeriods, paidDates, before: before.length };
}

// ——— Періоди для аналітики ———

export function periodsBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let p = from; p <= to && out.length < 500; p = shiftPeriod(p, 1)) out.push(p);
  return out;
}

/** Усі періоди, де є хоч якісь дані, від найдавнішого. */
export function periodsWithData(d: Data): string[] {
  const s = new Set<string>([...d.plans.filter((p) => p.amount > 0 || (p.fact ?? 0) > 0).map((p) => p.period), ...d.incomes.map((i) => i.period)]);
  return [...s].sort();
}

/** Короткий підпис періоду для графіків: «18 гру – 3 січ». */
export function shortLabel(p: string): string {
  const M = ["січ", "лют", "бер", "кві", "тра", "чер", "лип", "сер", "вер", "жов", "лис", "гру"];
  const { start, end } = periodRange(p);
  const s = parseIso(start), e = parseIso(end);
  return s.getMonth() === e.getMonth()
    ? `${s.getDate()}–${e.getDate()} ${M[s.getMonth()]}`
    : `${s.getDate()} ${M[s.getMonth()]} – ${e.getDate()} ${M[e.getMonth()]}`;
}

export const plural = (n: number, one: string, few: string, many: string) =>
  n % 10 === 1 && n % 100 !== 11 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? few : many;

/** Розбирає введену суму: «1 200,50» → 1200.5; порожньо → null. */
export function parseMoney(s: string): number | null {
  const t = s.replace(/\s/g, "").replace(",", ".").replace(/₴/g, "");
  if (!t) return null;
  const v = Number(t);
  return Number.isFinite(v) && v >= 0 ? Math.round(v * 100) / 100 : null;
}
