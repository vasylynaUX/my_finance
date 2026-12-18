// Бюджет ділиться на два періоди за датами надходжень:
//   A: 4–17 число (від зарплати 4-го),
//   B: 18 число – 3 число наступного місяця (від авансу 18-го).
// Ключ періоду: "2026-12-A" або "2026-12-B" (місяць, у якому період починається).

export type PeriodKey = string;

const MONTHS_GEN = [
  "січня", "лютого", "березня", "квітня", "травня", "червня",
  "липня", "серпня", "вересня", "жовтня", "листопада", "грудня",
];
export const MONTHS_NOM = [
  "Січень", "Лютий", "Березень", "Квітень", "Травень", "Червень",
  "Липень", "Серпень", "Вересень", "Жовтень", "Листопад", "Грудень",
];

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

export function periodOf(dateIso: string): PeriodKey {
  const d = parseIso(dateIso);
  let y = d.getFullYear();
  let m = d.getMonth() + 1;
  const day = d.getDate();
  if (day >= 18) return `${y}-${pad(m)}-B`;
  if (day >= 4) return `${y}-${pad(m)}-A`;
  // 1–3 число належить до періоду B попереднього місяця
  m -= 1;
  if (m === 0) { m = 12; y -= 1; }
  return `${y}-${pad(m)}-B`;
}

export function parsePeriod(key: PeriodKey) {
  const [y, m, half] = key.split("-");
  return { year: Number(y), month: Number(m), half: half as "A" | "B" };
}

export function periodRange(key: PeriodKey): { start: string; end: string } {
  const { year, month, half } = parsePeriod(key);
  if (half === "A") {
    return { start: isoDate(new Date(year, month - 1, 4)), end: isoDate(new Date(year, month - 1, 17)) };
  }
  return { start: isoDate(new Date(year, month - 1, 18)), end: isoDate(new Date(year, month, 3)) };
}

export function shiftPeriod(key: PeriodKey, delta: number): PeriodKey {
  const { year, month, half } = parsePeriod(key);
  let idx = (year * 12 + (month - 1)) * 2 + (half === "A" ? 0 : 1) + delta;
  const h = idx % 2 === 0 ? "A" : "B";
  idx = Math.floor(idx / 2);
  return `${Math.floor(idx / 12)}-${pad((idx % 12) + 1)}-${h}`;
}

/** Той самий тип періоду в попередньому місяці (A → A, B → B). */
export function samePeriodLastMonth(key: PeriodKey): PeriodKey {
  return shiftPeriod(key, -2);
}

export function monthOf(key: PeriodKey): string {
  return key.slice(0, 7);
}

export function periodsOfMonth(month: string): [PeriodKey, PeriodKey] {
  return [`${month}-A`, `${month}-B`];
}

export function periodLabel(key: PeriodKey): string {
  const { start, end } = periodRange(key);
  const s = parseIso(start);
  const e = parseIso(end);
  if (s.getMonth() === e.getMonth()) {
    return `${s.getDate()}–${e.getDate()} ${MONTHS_GEN[s.getMonth()]}`;
  }
  return `${s.getDate()} ${MONTHS_GEN[s.getMonth()]} – ${e.getDate()} ${MONTHS_GEN[e.getMonth()]}`;
}

export function periodSource(key: PeriodKey): string {
  return parsePeriod(key).half === "A" ? "від зарплати" : "від авансу";
}

export function monthLabel(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return `${MONTHS_NOM[m - 1]} ${y}`;
}

/** Скільки днів лишилось до кінця періоду, включно з сьогодні. */
export function daysLeft(key: PeriodKey, today = todayIso()): number {
  const { start, end } = periodRange(key);
  if (today > end) return 0;
  const from = today < start ? parseIso(start) : parseIso(today);
  return Math.round((parseIso(end).getTime() - from.getTime()) / 86400000) + 1;
}
