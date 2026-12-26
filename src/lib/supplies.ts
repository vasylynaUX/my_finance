// «Запаси»: на скільки вистачає речей і коли їх знову купувати. Тут лише чиста логіка.
import { addDays, addMonths, parseIso, periodOf } from "./period.ts";

export type Hint = { pack: string; state: "planned" | "skipped"; period: string };

export type Supply = {
  id: string;
  name: string;
  /** Об'єм або вага словами: «12 кг». */
  size: string;
  /** Остання відома ціна упаковки. */
  price: number | null;
  tags: string[];
  /** Скільки місяців можна користуватися після відкриття. */
  shelf_months: number | null;
  /** На скільки приблизно вистачає, доки немає історії. */
  guess_days: number | null;
  /** Невідкриті упаковки вдома. */
  spares: number;
  /** За скільки днів до закінчення підказувати. */
  remind_days: number;
  category_id: string | null;
  /** Поки не купую: без підказок. */
  paused: boolean;
  hint: Hint | null;
  created_at: string;
};

export type Pack = {
  id: string;
  supply_id: string;
  /** Смак або вид, якщо відкрито кілька одразу. */
  label: string;
  opened_on: string;
  /** Останній день користування; null — ще відкрита. */
  finished_on: string | null;
  price: number | null;
  created_at: string;
};

export const REMIND_DAYS = 7;
/** Прогноз рахуємо за останніми упаковками: звички змінюються. */
const RECENT = 5;

export const daysBetween = (a: string, b: string) => Math.round((parseIso(b).getTime() - parseIso(a).getTime()) / 86400000);
/** Скільки днів користувалися: перший і останній день теж рахуються. */
export const packDays = (p: Pick<Pack, "opened_on">, last: string) => daysBetween(p.opened_on, last) + 1;

const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;

export type OpenPack = {
  pack: Pack;
  /** Який зараз день користування; 1 — день відкриття. */
  day: number;
  /** Останній день за прогнозом; null — прогнозу ще немає. */
  end: string | null;
  /** Скільки днів лишилось після сьогодні; від'ємне — мало вже закінчитись. */
  left: number | null;
  /** Строк після відкриття мине раніше, ніж річ закінчиться. */
  byShelf: boolean;
  shelfEnd: string | null;
};

export type SupplyState = {
  supply: Supply;
  open: OpenPack[];
  /** Закінчені, найновіші спершу. */
  done: Pack[];
  /** На скільки днів зазвичай вистачає. */
  usual: number | null;
  /** usual — з історії, а не з припущення. */
  known: boolean;
  /** Коли закінчиться остання відкрита упаковка. */
  end: string | null;
  left: number | null;
  /** Коли підказувати про покупку (не раніше сьогодні); null — купувати не треба або невідомо. */
  buyOn: string | null;
  perDay: number | null;
  /** Скільки упаковок купувати: стільки, скільки відкрито одночасно. */
  qty: number;
  cost: number | null;
  /** Упаковка, до якої належить підказка: остання за прогнозом або остання закінчена. */
  lead: Pack | null;
  /** buy — час купити, ok — ще вистачає, first — прогнозу немає, idle — нічого не відкрито. */
  status: "buy" | "ok" | "first" | "idle";
};

export function supplyState(supply: Supply, packs: Pack[], today: string): SupplyState {
  const mine = packs.filter((p) => p.supply_id === supply.id);
  const done = mine.filter((p) => p.finished_on)
    .sort((a, b) => b.finished_on!.localeCompare(a.finished_on!) || b.opened_on.localeCompare(a.opened_on) || b.created_at.localeCompare(a.created_at));
  const known = done.length > 0;
  const usual = known ? Math.max(1, Math.round(mean(done.slice(0, RECENT).map((p) => packDays(p, p.finished_on!))))) : supply.guess_days;

  const open = mine.filter((p) => !p.finished_on).map((pack): OpenPack => {
    const byUse = usual ? addDays(pack.opened_on, usual - 1) : null;
    const shelfEnd = supply.shelf_months ? addMonths(pack.opened_on, supply.shelf_months) : null;
    const byShelf = !!shelfEnd && (!byUse || shelfEnd < byUse);
    const end = byShelf ? shelfEnd : byUse;
    return { pack, day: packDays(pack, today), end, left: end ? daysBetween(today, end) : null, byShelf, shelfEnd };
  }).sort((a, b) => (a.end ?? "9999").localeCompare(b.end ?? "9999") || a.pack.opened_on.localeCompare(b.pack.opened_on) || a.pack.created_at.localeCompare(b.pack.created_at));

  const last = open.at(-1) ?? null;
  const end = last?.end ?? null;
  const qty = Math.max(1, open.length);

  let buyOn: string | null = null;
  if (!supply.paused) {
    if (last) {
      if (end) {
        // Запасні відкриють, коли закінчаться ці; якщо закінчилось раніше за прогнозом — рахуємо від сьогодні.
        const from = end < today ? today : end;
        const each = usual ?? daysBetween(last.pack.opened_on, last.shelfEnd!) + 1;
        const out = supply.spares ? addDays(from, supply.spares * each) : end;
        const at = addDays(out, -supply.remind_days);
        buyOn = at < today ? today : at;
      }
    } else if (done.length && !supply.spares) buyOn = today;
  }
  return {
    supply, open, done, usual, known, end, left: last?.left ?? null, buyOn, qty, lead: last?.pack ?? done[0] ?? null,
    perDay: supply.price != null && usual ? supply.price / usual : null,
    cost: supply.price == null ? null : supply.price * qty,
    status: buyOn === today ? "buy" : !open.length ? "idle" : end ? "ok" : "first",
  };
}

/** Спершу те, що закінчиться найраніше. */
export const byEnd = (a: SupplyState, b: SupplyState) =>
  (a.end ?? (a.open.length ? "9999" : "")).localeCompare(b.end ?? (b.open.length ? "9999" : "")) || a.supply.name.localeCompare(b.supply.name, "uk");

/** Що купувати в цьому періоді. */
export const toBuyIn = (states: SupplyState[], period: string) => states.filter((s) => s.buyOn && periodOf(s.buyOn) === period).sort(byEnd);

/** Підказку вже перенесли в план або відклали в цьому періоді. Нова упаковка починає все спочатку. */
export function hintDone(s: SupplyState, period: string): boolean {
  const h = s.supply.hint;
  return !!h && h.pack === s.lead?.id && (h.state === "planned" || h.period === period);
}

/** Середня ціна за день з історії. */
export function averagePerDay(s: SupplyState): number | null {
  const priced = s.done.filter((p) => p.price != null);
  if (!priced.length) return s.perDay;
  return priced.reduce((x, p) => x + p.price!, 0) / priced.reduce((x, p) => x + packDays(p, p.finished_on!), 0);
}

/** Чи почала річ закінчуватися швидше або повільніше; days — від давнішої упаковки до новішої. */
export function trend(s: SupplyState): { faster: boolean; days: number[] } | null {
  const days = s.done.slice(0, 3).map((p) => packDays(p, p.finished_on!)).reverse();
  if (days.length < 2) return null;
  const [first, lastD] = [days[0], days.at(-1)!];
  if (Math.abs(lastD - first) < Math.max(2, first * 0.1)) return null;
  const down = days.every((d, i) => !i || d < days[i - 1]);
  const up = days.every((d, i) => !i || d > days[i - 1]);
  return down || up ? { faster: down, days } : null;
}

/** Порожній вибір — усі речі; інакше ті, що мають хоча б один із вибраних тегів. */
export const matchTags = (s: Pick<Supply, "tags">, picked: string[]) => !picked.length || s.tags.some((t) => picked.includes(t));

const plural = (n: number, one: string, few: string, many: string) =>
  n % 10 === 1 && n % 100 !== 11 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? few : many;
export const days = (n: number) => `${n} ${plural(n, "день", "дні", "днів")}`;
export const things = (n: number) => `${n} ${plural(n, "річ", "речі", "речей")}`;

const MONTHS = ["січня", "лютого", "березня", "квітня", "травня", "червня", "липня", "серпня", "вересня", "жовтня", "листопада", "грудня"];
/** «3 грудня»; рік додаємо, лише якщо він не поточний і дата далеко. */
export function dayText(iso: string, today: string): string {
  const d = parseIso(iso);
  const far = Math.abs(daysBetween(today, iso)) > 300;
  return `${d.getDate()} ${MONTHS[d.getMonth()]}${far ? ` ${d.getFullYear()}` : ""}`;
}

/** Іконка речі за назвою й тегами. */
export function supplyIcon(name: string, tags: string[]): string | null {
  const t = `${name} ${tags.join(" ")}`;
  if (/корм|наповнювач|ласощ|собак|кіт|кот[иі]|твари/i.test(t)) return "paw";
  if (/крем|маск|скраб|бальзам|пудр/i.test(name)) return "jar";
  if (/шампун|кондиц|сироват|гель|лосьйон|тонік|олі[яй]|мило|засіб|парфум|пінк|молочко/i.test(name)) return "bottle";
  return null;
}
