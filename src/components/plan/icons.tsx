import type { Category, Group } from "@/lib/types";

// Набір іконок категорій: контурні, 24×24. Ключ зберігається в categories.icon.
export const ICONS: Record<string, { label: string; svg: string }> = {
  home: { label: "Дім", svg: '<path d="M3 11l9-7 9 7M5 10v10h14V10"/>' },
  wifi: { label: "Інтернет", svg: '<path d="M2 9a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M12 19.5h.01"/>' },
  phone: { label: "Телефон", svg: '<rect x="6" y="2" width="12" height="20" rx="2"/><path d="M11 18h2"/>' },
  book: { label: "Навчання", svg: '<path d="M4 4h6a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H4zM20 4h-5a2 2 0 0 0-2 2M20 4v14h-6"/>' },
  park: { label: "Парковка", svg: '<rect x="4" y="3" width="16" height="18" rx="3"/><path d="M10 17V7h3a3 3 0 0 1 0 6h-3"/>' },
  repeat: { label: "Підписка", svg: '<path d="M17 2l3 3-3 3M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3M20 13v2a4 4 0 0 1-4 4H4"/>' },
  card: { label: "Картка", svg: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h3"/>' },
  cal: { label: "Розстрочка", svg: '<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/>' },
  dollar: { label: "Долар", svg: '<path d="M12 2v20M17 6H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>' },
  cart: { label: "Покупки", svg: '<path d="M3 4h2l2.4 11h11l2-8H6.2"/><circle cx="9" cy="20" r="1"/><circle cx="18" cy="20" r="1"/>' },
  fuel: { label: "Пальне", svg: '<path d="M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M4 10h10M14 8l3 3v6a2 2 0 0 0 4 0V9l-3-3"/>' },
  scissors: { label: "Догляд", svg: '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4L8.1 15.9M14.5 14.5L20 20M8.1 8.1L12 12"/>' },
  paw: { label: "Тварини", svg: '<path d="M12 13c-3 0-5 3-5 5a2 2 0 0 0 2 2c1 0 2-.5 3-.5s2 .5 3 .5a2 2 0 0 0 2-2c0-2-2-5-5-5z"/><circle cx="6" cy="10" r="1.6"/><circle cx="9.5" cy="6" r="1.6"/><circle cx="14.5" cy="6" r="1.6"/><circle cx="18" cy="10" r="1.6"/>' },
  gift: { label: "Подарунок", svg: '<path d="M3 8h18v4H3zM5 12v9h14v-9M12 8v13M12 8c-2-4-6-4-6-1.5S10 8 12 8zm0 0c2-4 6-4 6-1.5S14 8 12 8z"/>' },
  heart: { label: "Серце", svg: '<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/>' },
  car: { label: "Авто", svg: '<path d="M5 17h14M6 17v2M18 17v2M4 13l2-6h12l2 6v4H4z"/><circle cx="8" cy="14" r=".8"/><circle cx="16" cy="14" r=".8"/>' },
  food: { label: "Їжа", svg: '<path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M17 3c-2 2-3 5-3 8h3v10"/>' },
  health: { label: "Здоров'я", svg: '<path d="M12 21s-8-5-8-11a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 6-8 11-8 11z"/><path d="M9 11h6M12 8v6"/>' },
  coffee: { label: "Кава", svg: '<path d="M4 9h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM17 10h2a2 2 0 0 1 0 4h-2M8 3v3M12 3v3"/>' },
  other: { label: "Інше", svg: '<circle cx="12" cy="12" r="8"/><path d="M8.5 12h.01M12 12h.01M15.5 12h.01"/>' },
};

export const ICON_KEYS = Object.keys(ICONS);

const BY_NAME: [RegExp, string][] = [
  [/оренд|квартир|комунал/i, "home"],
  [/інтернет/i, "wifi"],
  [/мобіл|телефон|зв.?язок/i, "phone"],
  [/англ|курс|навч|мов/i, "book"],
  [/паркув/i, "park"],
  [/підписк/i, "repeat"],
  [/кредит/i, "card"],
  [/розстроч/i, "cal"],
  [/долар|валют|накопич/i, "dollar"],
  [/продукт|побут|покуп/i, "cart"],
  [/пальн|бензин|заправ/i, "fuel"],
  [/грумінг|догляд|краса/i, "scissors"],
  [/твари|кіт|пес|собак/i, "paw"],
  [/хочу|подарун/i, "gift"],
  [/донат|благод/i, "heart"],
  [/авто|машин/i, "car"],
  [/кафе|ресторан|їжа|обід/i, "food"],
  [/кава/i, "coffee"],
  [/лік|аптек|здоров|лікар/i, "health"],
];

const BY_GROUP: Record<Group, string> = {
  required: "home", debt: "card", savings: "dollar", variable: "cart", wants: "gift", donations: "heart",
};

export function iconFor(c: Pick<Category, "icon" | "name" | "grp">): string {
  if (c.icon && ICONS[c.icon]) return c.icon;
  return BY_NAME.find(([re]) => re.test(c.name))?.[1] ?? BY_GROUP[c.grp] ?? "other";
}

export function Svg({ k, size = 18 }: { k: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden dangerouslySetInnerHTML={{ __html: (ICONS[k] ?? ICONS.other).svg }} />
  );
}

export function CatIcon({ k, grp, size = 36 }: { k: string; grp: Group; size?: number }) {
  return (
    <span className="cat-ico" style={{ width: size, height: size, ["--c" as string]: `var(--g-${grp})` }}>
      <Svg k={k} size={Math.round(size / 2)} />
    </span>
  );
}

/** Маленькі службові іконки інтерфейсу. */
export const UI = {
  grip: '<circle cx="9" cy="6" r="1.4"/><circle cx="15" cy="6" r="1.4"/><circle cx="9" cy="12" r="1.4"/><circle cx="15" cy="12" r="1.4"/><circle cx="9" cy="18" r="1.4"/><circle cx="15" cy="18" r="1.4"/>',
  dots: '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  pen: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  rename: '<path d="M4 7V5h16v2M12 5v14M9 19h6"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  check: '<path d="M5 12l5 5L20 7"/>',
  filter: '<path d="M4 6h16M7 12h10M10 18h4"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5h10"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>',
};

export function Ui({ k, size = 16, stroke = 2 }: { k: keyof typeof UI; size?: number; stroke?: number }) {
  const filled = k === "grip" || k === "dots";
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden
      fill={filled ? "currentColor" : "none"} stroke={filled ? "none" : "currentColor"} strokeWidth={stroke}
      strokeLinecap="round" strokeLinejoin="round" dangerouslySetInnerHTML={{ __html: UI[k] }} />
  );
}
