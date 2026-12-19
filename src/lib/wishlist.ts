// Вішліст: групи бажань, бажання, бронювання гостями за посиланням.

export type WishPriority = "high" | "medium" | "low";
export type Currency = "UAH" | "USD" | "EUR";

export type WishGroup = {
  id: string;
  name: string;
  /** Сюрприз: власниця не бачить, що вже забронювали. */
  surprise: boolean;
  share_token: string;
  /** Доступ за посиланням відкритий. */
  shared: boolean;
  sort: number;
};

export type Wish = {
  id: string;
  title: string;
  url: string;
  description: string;
  /** «Мої побажання»: розмір, колір, модель. */
  notes: string;
  image_url: string;
  price: number | null;
  currency: Currency;
  priority: WishPriority;
  received_at: string | null;
  sort: number;
};

export type WishLink = { wish_id: string; group_id: string };

/** Бажання на сторінці гостя. */
export type GuestWish = Pick<Wish, "id" | "title" | "url" | "description" | "notes" | "image_url" | "price" | "currency" | "priority"> & {
  state: "free" | "mine" | "taken";
};
export type GuestList = { name: string; items: GuestWish[] };
export type ReserveResult = "ok" | "taken" | "gone";

export const WISH_PRIORITIES: { key: WishPriority; label: string; color: string; bg: string }[] = [
  { key: "high", label: "Дуже хочу", color: "#FF9A9A", bg: "#2E1A1C" },
  { key: "medium", label: "Було б добре", color: "#B4A2FF", bg: "#221B3D" },
  { key: "low", label: "Так, ідея", color: "#A4A6AE", bg: "#25272C" },
];
export const PRIORITY_RANK: Record<WishPriority, number> = { high: 0, medium: 1, low: 2 };
export const prioOf = (p: WishPriority) => WISH_PRIORITIES.find((x) => x.key === p) ?? WISH_PRIORITIES[1];

export const CURRENCIES: { key: Currency; sign: string }[] = [
  { key: "UAH", sign: "₴" },
  { key: "USD", sign: "$" },
  { key: "EUR", sign: "€" },
];
const SIGN: Record<Currency, string> = { UAH: "₴", USD: "$", EUR: "€" };
const nf = new Intl.NumberFormat("uk-UA", { maximumFractionDigits: 2 });

export const price = (v: number | null, c: Currency) => (v == null ? "" : `${nf.format(v)} ${SIGN[c] ?? c}`);

/** Сума цін за валютами: «18 829 ₴ + 120 $». Бажання без ціни не враховуються. */
export function priceSum(ws: Pick<Wish, "price" | "currency">[]): string {
  const by = new Map<Currency, number>();
  for (const w of ws) if (w.price != null) by.set(w.currency, (by.get(w.currency) ?? 0) + w.price);
  if (!by.size) return "";
  return CURRENCIES.filter((c) => by.has(c.key)).map((c) => price(Math.round(by.get(c.key)! * 100) / 100, c.key)).join(" + ");
}

/** Порядок карток: спершу не отримані, далі за пріоритетом, потім як додавали. */
export function sortWishes<T extends Pick<Wish, "priority" | "sort"> & { received_at?: string | null }>(ws: T[]): T[] {
  return [...ws].sort((a, b) => Number(!!a.received_at) - Number(!!b.received_at)
    || PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || a.sort - b.sort);
}

/** Чи прихована бронь від власниці: бажання є хоч в одній групі з сюрпризом. */
export function hiddenBySurprise(wishId: string, links: WishLink[], groups: Pick<WishGroup, "id" | "surprise">[]) {
  return links.some((l) => l.wish_id === wishId && groups.find((g) => g.id === l.group_id)?.surprise);
}

/** Новий випадковий ключ посилання: 32 символи base64url (192 біти). */
export function newShareToken() {
  const b = new Uint8Array(24);
  crypto.getRandomValues(b);
  return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export const shareUrl = (token: string, origin: string) => `${origin.replace(/\/+$/, "")}/w/${token}`;

/**
 * Адреса сайту для посилань гостям. Тестові версії Vercel (preview) закриті входом у Vercel,
 * тож посилання завжди веде на основний сайт: NEXT_PUBLIC_SITE_URL, інакше основний домен проєкту у Vercel,
 * інакше поточна адреса.
 */
export function publicOrigin(current: string): string {
  const site = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (site) return site;
  const prod = process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (prod) return prod.startsWith("http") ? prod : `https://${prod}`;
  return current;
}

/** Приводить адресу товару до повного вигляду; повертає "" для неправильної. */
export function normalizeUrl(s: string): string {
  const t = s.trim();
  if (!t) return "";
  try {
    const u = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`);
    return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : "";
  } catch { return ""; }
}

/** Безпечна адреса для посилання чи картинки: лише http(s) і власні data:/blob: для демо. */
export function safeHref(s: string): string {
  if (!s) return "";
  if (/^data:image\//.test(s)) return s;
  try {
    const u = new URL(s);
    return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : "";
  } catch { return ""; }
}
