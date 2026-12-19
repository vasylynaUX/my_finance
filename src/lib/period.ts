// Бюджетні періоди. Як ділити час на періоди, користувач налаштовує сам:
//   місяць від певного числа, двічі на місяць (за датами зарплати й авансу), тиждень чи два тижні.
// Правила мають дату, з якої діють: минулі періоди лишаються такими, як були.
// Ключ періоду — дата його початку: "2026-12-18".

export type PeriodKey = string;

export type PeriodRule =
  /** Місяць, від числа day (1–28). */
  | { kind: "month"; day: number }
  /** Двічі на місяць: від числа days[0] і від числа days[1] (1–28). */
  | { kind: "half"; days: [number, number] }
  /** Тиждень, від дня тижня weekday (1 — понеділок … 7 — неділя). */
  | { kind: "week"; weekday: number }
  /** Два тижні, відлік від дати anchor. */
  | { kind: "biweek"; anchor: string };

/** Правило з датою, з якої воно діє. */
export type RuleSpan = PeriodRule & { from: string };

/** Як було від початку: 4–17 (від зарплати) і 18–3 (від авансу). */
export const BASE_FROM = "1900-01-01";
export const DEFAULT_RULES: RuleSpan[] = [{ from: BASE_FROM, kind: "half", days: [4, 18] }];

const MONTHS_GEN = [
  "січня", "лютого", "березня", "квітня", "травня", "червня",
  "липня", "серпня", "вересня", "жовтня", "листопада", "грудня",
];
export const MONTHS_NOM = [
  "Січень", "Лютий", "Березень", "Квітень", "Травень", "Червень",
  "Липень", "Серпень", "Вересень", "Жовтень", "Листопад", "Грудень",
];
export const WEEKDAYS = ["понеділка", "вівторка", "середи", "четверга", "пʼятниці", "суботи", "неділі"];

const pad = (n: number) => String(n).padStart(2, "0");

/** Локальна дата у форматі YYYY-MM-DD. */
export function isoDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function todayIso(): string {
  return isoDate(new Date());
}

/** Розбирає YYYY-MM-DD як локальну дату (не UTC). */
export function parseIso(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(iso: string, n: number): string {
  const d = parseIso(iso);
  return isoDate(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n));
}

/** Та сама дата через n місяців; 31 січня + 1 місяць = 28/29 лютого. */
export function addMonths(iso: string, n: number): string {
  const d = parseIso(iso);
  const last = new Date(d.getFullYear(), d.getMonth() + n + 1, 0).getDate();
  return isoDate(new Date(d.getFullYear(), d.getMonth() + n, Math.min(d.getDate(), last)));
}

const dayDiff = (a: string, b: string) => Math.round((parseIso(a).getTime() - parseIso(b).getTime()) / 86400000);

/** Старі ключі "2026-12-A" / "2026-12-B" → дата початку. */
export function normalizeKey(key: string): PeriodKey {
  const m = /^(\d{4}-\d{2})-([AB])$/.exec(key);
  return m ? `${m[1]}-${m[2] === "A" ? "04" : "18"}` : key;
}

// ——— Поточні правила ———

let RULES: RuleSpan[] = DEFAULT_RULES;

/** Чисті правила: відсортовані, перше діє від самого початку. */
export function cleanRules(rules: RuleSpan[] | null | undefined): RuleSpan[] {
  const list = (rules ?? []).filter((r) => r && r.from).sort((a, b) => a.from.localeCompare(b.from));
  if (!list.length) return DEFAULT_RULES;
  if (list[0].from > BASE_FROM) return [...DEFAULT_RULES, ...list];
  return list;
}

export function setRules(rules: RuleSpan[] | null | undefined) {
  RULES = cleanRules(rules);
}

export function getRules(): RuleSpan[] {
  return RULES;
}

/** Нові правила: усе до from лишається, з from діє rule. */
export function withRule(rules: RuleSpan[], rule: PeriodRule, from: string): RuleSpan[] {
  return [...cleanRules(rules).filter((r) => r.from < from), { ...rule, from } as RuleSpan];
}

// ——— Розрахунок ———

/** Початок періоду правила, у який потрапляє дата (без урахування дати, з якої правило діє). */
function alignedStart(rule: PeriodRule, iso: string): string {
  const d = parseIso(iso);
  const y = d.getFullYear(), m = d.getMonth(), day = d.getDate();
  switch (rule.kind) {
    case "month":
      return isoDate(day >= rule.day ? new Date(y, m, rule.day) : new Date(y, m - 1, rule.day));
    case "half": {
      const [a, b] = rule.days;
      if (day >= b) return isoDate(new Date(y, m, b));
      if (day >= a) return isoDate(new Date(y, m, a));
      return isoDate(new Date(y, m - 1, b));
    }
    case "week": {
      const wd = ((d.getDay() + 6) % 7) + 1;
      return addDays(iso, -((wd - rule.weekday + 7) % 7));
    }
    case "biweek":
      return addDays(rule.anchor, Math.floor(dayDiff(iso, rule.anchor) / 14) * 14);
  }
}

/** Початок наступного періоду правила після вирівняного початку s. */
function advance(rule: PeriodRule, s: string): string {
  switch (rule.kind) {
    case "month": return addMonths(s, 1);
    case "half": {
      const d = parseIso(s);
      const [a, b] = rule.days;
      return isoDate(d.getDate() === a ? new Date(d.getFullYear(), d.getMonth(), b) : new Date(d.getFullYear(), d.getMonth() + 1, a));
    }
    case "week": return addDays(s, 7);
    case "biweek": return addDays(s, 14);
  }
}

function segmentIndex(rules: RuleSpan[], iso: string): number {
  let i = 0;
  for (let k = 0; k < rules.length; k++) if (rules[k].from <= iso) i = k;
  return i;
}

function rangeIn(rules: RuleSpan[], iso: string): { start: string; end: string } {
  const i = segmentIndex(rules, iso);
  const r = rules[i];
  const aligned = alignedStart(r, iso);
  const start = aligned < r.from ? r.from : aligned;
  let next = advance(r, aligned);
  const segEnd = rules[i + 1]?.from;
  if (segEnd && segEnd < next) next = segEnd;
  return { start, end: addDays(next, -1) };
}

/** Період, у який потрапляє дата. */
export function periodOf(dateIso: string, rules: RuleSpan[] = RULES): PeriodKey {
  return rangeIn(rules, dateIso).start;
}

export function periodRange(key: PeriodKey, rules: RuleSpan[] = RULES): { start: string; end: string } {
  return rangeIn(rules, normalizeKey(key));
}

export function shiftPeriod(key: PeriodKey, delta: number, rules: RuleSpan[] = RULES): PeriodKey {
  let k = periodOf(normalizeKey(key), rules);
  for (let i = 0; i < Math.abs(delta); i++) {
    k = delta > 0 ? addDays(periodRange(k, rules).end, 1) : periodOf(addDays(k, -1), rules);
  }
  return k;
}

/** Схожий минулий період: для «двічі на місяць» — той самий період минулого місяця,
 *  для місяця й тижнів — попередній. */
export function samePeriodLastMonth(key: PeriodKey): PeriodKey {
  const k = normalizeKey(key);
  const kind = ruleOf(k).kind;
  return kind === "week" || kind === "biweek" ? shiftPeriod(k, -1) : periodOf(addMonths(k, -1));
}

export function periodLabel(key: PeriodKey, rules: RuleSpan[] = RULES): string {
  const { start, end } = periodRange(key, rules);
  const s = parseIso(start);
  const e = parseIso(end);
  if (start === end) return `${s.getDate()} ${MONTHS_GEN[s.getMonth()]}`;
  if (s.getMonth() === e.getMonth()) {
    return `${s.getDate()}–${e.getDate()} ${MONTHS_GEN[s.getMonth()]}`;
  }
  return `${s.getDate()} ${MONTHS_GEN[s.getMonth()]} – ${e.getDate()} ${MONTHS_GEN[e.getMonth()]}`;
}

/** Опис правила для людей: «місяць від 4 числа». */
export function ruleLabel(rule: PeriodRule): string {
  switch (rule.kind) {
    case "month": return `місяць від ${rule.day} числа`;
    case "half": return `двічі на місяць: від ${rule.days[0]} і від ${rule.days[1]} числа`;
    case "week": return `тиждень від ${WEEKDAYS[rule.weekday - 1]}`;
    case "biweek": return "два тижні";
  }
}

/** Коротка назва поділу: «Місяць», «Пів місяця»… */
export function kindName(rule: PeriodRule): string {
  return { month: "Місяць", half: "Пів місяця", week: "Тиждень", biweek: "Два тижні" }[rule.kind];
}

/** Яке правило діє в періоді. */
export function ruleOf(key: PeriodKey, rules: RuleSpan[] = RULES): RuleSpan {
  return rules[segmentIndex(rules, normalizeKey(key))];
}

export function monthLabel(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return `${MONTHS_NOM[m - 1]} ${y}`;
}

/** Скільки днів лишилось до кінця періоду, включно з сьогодні. */
export function daysLeft(key: PeriodKey, today = todayIso()): number {
  const { start, end } = periodRange(key);
  if (today > end) return 0;
  const from = today < start ? start : today;
  return dayDiff(end, from) + 1;
}

export function periodDays(key: PeriodKey): number {
  const { start, end } = periodRange(key);
  return dayDiff(end, start) + 1;
}
