// Сторінка «Цілі»: типи даних і чиста логіка (без React і бази), спільна для всіх вкладок.
import { isoDate, parseIso } from "@/lib/period";

export type Priority = "high" | "medium" | "low";
export type CardStyle = "plain" | "accent" | "green" | "dark";

export type GoalYear = { year: number; word: string };

export type MoodItem = {
  id: string;
  year: number;
  kind: "photo" | "text";
  /** Текст напису; для фото — підпис (може бути порожнім). */
  text: string;
  /** Маленька позначка над написом: «Слово року», «Афірмація». */
  label: string;
  style: CardStyle;
  image_path: string;
  w: 1 | 2;
  h: 1 | 2;
  sort: number;
};

export type GoalList = { id: string; year: number; name: string; sort: number };

export type Goal = {
  id: string;
  list_id: string;
  title: string;
  note: string;
  priority: Priority;
  sort: number;
  due: string | null;
  /** Скільки треба зібрати. null — ціль без ціни. */
  amount: number | null;
  /** Витрата бюджету, з фактів якої рахується накопичене. */
  category_id: string | null;
  done_at: string | null;
};

export type MandalaCell = { year: number; block: number; cell: number; text: string; done: boolean };

export type Habit = { id: string; name: string; color: string; start_date: string; days: number; sort: number };
export type HabitCheck = { habit_id: string; day: string };

export const PRIORITIES: { key: Priority; label: string; color: string }[] = [
  { key: "high", label: "Високий пріоритет", color: "#FF6B6B" },
  { key: "medium", label: "Середній пріоритет", color: "#F5B53D" },
  { key: "low", label: "Низький пріоритет", color: "#5B8DEF" },
];
export const PRIORITY_SHORT: Record<Priority, string> = { high: "Високий", medium: "Середній", low: "Низький" };

/** Кольори напрямів мандали — за порядком клітинок центрального блоку (0–3, 5–8). */
export const AREA_COLORS = ["#2EC4B6", "#5B8DEF", "#A48BFF", "#F5B53D", "", "#E879C6", "#FF9F45", "#FF6B6B", "#9BD84A"];

export const HABIT_COLORS = ["#5B8DEF", "#2EC4B6", "#A48BFF", "#F5B53D", "#E879C6", "#9BD84A", "#FF9F45", "#FF6B6B"];
export const DURATIONS = [21, 30, 66, 100, 365];

export const HABIT_IDEAS: { name: string; items: string[] }[] = [
  { name: "Гроші", items: ["День без незапланованих витрат", "Записати всі витрати", "Відкласти 50 ₴"] },
  { name: "Здоров'я", items: ["2 л води", "10 000 кроків", "Сон до 23:00", "Без солодкого"] },
  { name: "Розвиток", items: ["20 сторінок книжки", "15 хв іноземної мови"] },
  { name: "Спокій", items: ["10 хв медитації", "Щоденник вдячності", "Година без телефону перед сном"] },
  { name: "Дім і близькі", items: ["15 хв прибирання", "Зателефонувати близьким"] },
];

/** Теми й ідеї цілей для року, де ще немає жодного списку. */
export const GOAL_IDEAS: { name: string; icon: string; color: string; items: string[] }[] = [
  { name: "Здоров'я", icon: "heart", color: "#3DD68C", items: ["Пройти профілактичний огляд", "Рухатися тричі на тиждень", "Налагодити сон"] },
  { name: "Гроші", icon: "piggy", color: "#F5B53D", items: ["Зібрати подушку безпеки", "Вести бюджет щомісяця", "Відкласти на велику покупку"] },
  { name: "Розвиток", icon: "book", color: "#5B8DEF", items: ["Опанувати нову навичку", "Прочитати 12 книжок", "Підтягнути іноземну мову"] },
  { name: "Близькі й відпочинок", icon: "travel", color: "#E879C6", items: ["Провести відпустку разом", "Частіше бачитися з рідними", "Знайти хобі"] },
];

/** Підказки назв напрямів мандали — за порядком напрямів. */
export const AREA_HINTS = ["Здоров'я", "Гроші", "Робота", "Розвиток", "Близькі", "Дім", "Відпочинок", "Спокій"];

export const MONTHS_SHORT = ["Січ", "Лют", "Бер", "Кві", "Тра", "Чер", "Лип", "Сер", "Вер", "Жов", "Лис", "Гру"];
const MONTHS_GEN = ["січня", "лютого", "березня", "квітня", "травня", "червня", "липня", "серпня", "вересня", "жовтня", "листопада", "грудня"];

/** Рік, який плануємо: у грудні — наступний, інакше поточний. */
export function defaultYear(today: string): number {
  const [y, m] = today.split("-").map(Number);
  return m === 12 ? y + 1 : y;
}

export function addDays(iso: string, n: number): string {
  const d = parseIso(iso);
  d.setDate(d.getDate() + n);
  return isoDate(d);
}

export function daysBetween(a: string, b: string): number {
  return Math.round((parseIso(b).getTime() - parseIso(a).getTime()) / 86400000);
}

/** «24 лютого», а для іншого року — «24 лютого 2026». */
export function dayLabel(iso: string, year?: number): string {
  const d = parseIso(iso);
  const s = `${d.getDate()} ${MONTHS_GEN[d.getMonth()]}`;
  return year !== undefined && d.getFullYear() !== year ? `${s} ${d.getFullYear()}` : s;
}

export const dayWord = (n: number) => {
  const a = Math.abs(n) % 100, b = a % 10;
  if (a > 10 && a < 20) return "днів";
  if (b === 1) return "день";
  if (b >= 2 && b <= 4) return "дні";
  return "днів";
};

/** Дні звички з позначками; today поза діапазоном — усі дні минулі або майбутні. */
export function habitDays(h: Habit, checks: Set<string>, today: string) {
  return Array.from({ length: h.days }, (_, i) => {
    const day = addDays(h.start_date, i);
    return { i, day, done: checks.has(day), future: day > today, today: day === today };
  });
}

/** Підсумок звички: серія днів поспіль, відсоток виконання серед минулих днів, скільки лишилось. */
export function habitStats(h: Habit, checks: Set<string>, today: string) {
  const end = addDays(h.start_date, h.days - 1);
  const passed = today < h.start_date ? 0 : Math.min(h.days, daysBetween(h.start_date, today) + 1);
  let done = 0;
  for (let i = 0; i < passed; i++) if (checks.has(addDays(h.start_date, i))) done++;
  // Серія: від сьогодні назад; якщо сьогодні ще не відмічено, рахуємо від учора.
  let streak = 0;
  let d = today > end ? end : today;
  if (!checks.has(d)) d = addDays(d, -1);
  while (d >= h.start_date && checks.has(d)) { streak++; d = addDays(d, -1); }
  const left = today < h.start_date ? h.days : Math.max(0, daysBetween(today, end));
  return { done, passed, streak, pct: passed ? Math.round((done / passed) * 100) : 0, left, finished: today > end, end };
}

/** Чи перетинається звичка з роком. */
export function habitInYear(h: Habit, year: number): boolean {
  const end = addDays(h.start_date, h.days - 1);
  return h.start_date <= `${year}-12-31` && end >= `${year}-01-01`;
}

/** Дні звички, розкладені по місяцях — для звичок довших за ~3 місяці. */
export function byMonths<T extends { day: string }>(days: T[]) {
  const years = new Set(days.map((d) => d.day.slice(0, 4))).size;
  const out: { key: string; label: string; days: T[] }[] = [];
  for (const d of days) {
    const key = d.day.slice(0, 7);
    let m = out[out.length - 1];
    if (!m || m.key !== key) {
      m = { key, label: MONTHS_SHORT[Number(key.slice(5)) - 1] + (years > 1 ? ` ’${key.slice(2, 4)}` : ""), days: [] };
      out.push(m);
    }
    m.days.push(d);
  }
  return out;
}

// ——— Мандала ———

/** Клітинка центрального блоку, що відповідає зовнішньому блоку b (той самий номер). */
export const CENTER = 4;

export function mandalaGrid(cells: MandalaCell[], year: number) {
  const at = new Map(cells.filter((c) => c.year === year).map((c) => [`${c.block}-${c.cell}`, c]));
  const get = (b: number, i: number) => at.get(`${b}-${i}`);
  return Array.from({ length: 9 }, (_, b) => Array.from({ length: 9 }, (_, i) => {
    if (b !== CENTER && i === CENTER) {
      const area = get(CENTER, b);
      return { block: b, cell: i, text: area?.text ?? "", done: false, kind: "area" as const, mirror: true };
    }
    const c = get(b, i);
    const kind = b === CENTER ? (i === CENTER ? "main" : "area") : "step";
    return { block: b, cell: i, text: c?.text ?? "", done: !!c?.done, kind: kind as "main" | "area" | "step", mirror: false };
  }));
}

/** Скільки кроків напряму виконано і скільки заповнено. */
export function areaProgress(cells: MandalaCell[], year: number, block: number) {
  const steps = cells.filter((c) => c.year === year && c.block === block && c.cell !== CENTER && c.text.trim());
  return { filled: steps.length, done: steps.filter((c) => c.done).length };
}

// ——— Цілі ———

export function sortGoals(goals: Goal[]): Goal[] {
  const p: Record<Priority, number> = { high: 0, medium: 1, low: 2 };
  return [...goals].sort((a, b) => p[a.priority] - p[b.priority] || a.sort - b.sort || a.title.localeCompare(b.title));
}

export const sortByOrder = <T extends { sort: number }>(xs: T[]) => [...xs].sort((a, b) => a.sort - b.sort);
