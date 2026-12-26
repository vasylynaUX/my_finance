// Іконки витрат (контурні, 24×24) і службові іконки інтерфейсу. Ключ іконки зберігається в categories.icon.

export const ICONS: Record<string, { label: string; svg: string }> = {
  home: { label: "Дім", svg: "<path d=\"M3 11l9-7 9 7M5 10v10h14V10\"/>" },
  wifi: { label: "Інтернет", svg: "<path d=\"M2 9a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M12 19.5h.01\"/>" },
  phone: { label: "Телефон", svg: "<rect x=\"6\" y=\"2\" width=\"12\" height=\"20\" rx=\"2\"/><path d=\"M11 18h2\"/>" },
  book: { label: "Книга", svg: "<path d=\"M4 4h6a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H4zM20 4h-5a2 2 0 0 0-2 2M20 4v14h-6\"/>" },
  park: { label: "Парковка", svg: "<rect x=\"4\" y=\"3\" width=\"16\" height=\"18\" rx=\"3\"/><path d=\"M10 17V7h3a3 3 0 0 1 0 6h-3\"/>" },
  repeat: { label: "Підписка", svg: "<path d=\"M17 2l3 3-3 3M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3M20 13v2a4 4 0 0 1-4 4H4\"/>" },
  card: { label: "Картка", svg: "<rect x=\"3\" y=\"5\" width=\"18\" height=\"14\" rx=\"2\"/><path d=\"M3 10h18M7 15h3\"/>" },
  cal: { label: "Розстрочка", svg: "<rect x=\"4\" y=\"5\" width=\"16\" height=\"16\" rx=\"2\"/><path d=\"M4 10h16M8 3v4M16 3v4\"/>" },
  dollar: { label: "Долар", svg: "<path d=\"M12 2v20M17 6H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6\"/>" },
  cart: { label: "Візок", svg: "<path d=\"M3 4h2l2.4 11h11l2-8H6.2\"/><circle cx=\"9\" cy=\"20\" r=\"1\"/><circle cx=\"18\" cy=\"20\" r=\"1\"/>" },
  fuel: { label: "Пальне", svg: "<path d=\"M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M4 10h10M14 8l3 3v6a2 2 0 0 0 4 0V9l-3-3\"/>" },
  scissors: { label: "Грумінг", svg: "<circle cx=\"6\" cy=\"6\" r=\"3\"/><circle cx=\"6\" cy=\"18\" r=\"3\"/><path d=\"M20 4L8.1 15.9M14.5 14.5L20 20M8.1 8.1L12 12\"/>" },
  paw: { label: "Тварини", svg: "<path d=\"M12 13c-3 0-5 3-5 5a2 2 0 0 0 2 2c1 0 2-.5 3-.5s2 .5 3 .5a2 2 0 0 0 2-2c0-2-2-5-5-5z\"/><circle cx=\"6\" cy=\"10\" r=\"1.6\"/><circle cx=\"9.5\" cy=\"6\" r=\"1.6\"/><circle cx=\"14.5\" cy=\"6\" r=\"1.6\"/><circle cx=\"18\" cy=\"10\" r=\"1.6\"/>" },
  gift: { label: "Подарунок", svg: "<path d=\"M3 8h18v4H3zM5 12v9h14v-9M12 8v13M12 8c-2-4-6-4-6-1.5S10 8 12 8zm0 0c2-4 6-4 6-1.5S14 8 12 8z\"/>" },
  heart: { label: "Серце", svg: "<path d=\"M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z\"/>" },
  bag: { label: "Сумка покупок", svg: "<path d=\"M5 8h14l-1 12H6z\"/><path d=\"M9 8V6a3 3 0 0 1 6 0v2\"/>" },
  receipt: { label: "Чек", svg: "<path d=\"M6 3h12v18l-3-2-3 2-3-2-3 2z\"/><path d=\"M9 8h6M9 12h6M9 16h4\"/>" },
  list: { label: "Список покупок", svg: "<path d=\"M9 6h11M9 12h11M9 18h11\"/><path d=\"M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2\"/>" },
  tag: { label: "Цінник", svg: "<path d=\"M3 12V4h8l10 10-8 8z\"/><circle cx=\"7.5\" cy=\"8.5\" r=\"1.5\"/>" },
  grocery: { label: "Продукти", svg: "<path d=\"M4 10h16l-2 10H6z\"/><path d=\"M8 10l3-6M16 10l-3-6\"/>" },
  food: { label: "Кафе", svg: "<path d=\"M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M17 3c-2 2-3 5-3 8h3v10\"/>" },
  coffee: { label: "Кава", svg: "<path d=\"M4 9h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM17 10h2a2 2 0 0 1 0 4h-2M8 3v3M12 3v3\"/>" },
  pizza: { label: "Піца", svg: "<path d=\"M12 3L3 19h18z\"/><circle cx=\"10\" cy=\"13\" r=\"1\"/><circle cx=\"14\" cy=\"15\" r=\"1\"/><circle cx=\"12\" cy=\"9\" r=\"1\"/>" },
  clothes: { label: "Одяг", svg: "<path d=\"M8 3l4 3 4-3 5 4-3 3v11H6V10L3 7z\"/>" },
  shoe: { label: "Взуття", svg: "<path d=\"M3 17V9l5 1 3 3 7 1a3 3 0 0 1 3 3v1H3z\"/><path d=\"M3 20h18\"/>" },
  beauty: { label: "Краса", svg: "<path d=\"M12 3l1.8 4.6L18 9l-4.2 1.4L12 15l-1.8-4.6L6 9l4.2-1.4z\"/><path d=\"M18 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z\"/>" },
  bottle: { label: "Флакон", svg: "<path d=\"M10 3h4v4h-4zM8 11a4 4 0 0 1 4-4 4 4 0 0 1 4 4v8a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2zM8 13h8\"/>" },
  jar: { label: "Баночка", svg: "<path d=\"M6 4h12v4H6zM5 11a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2zM5 14h14\"/>" },
  pill: { label: "Ліки", svg: "<rect x=\"3\" y=\"9\" width=\"18\" height=\"6\" rx=\"3\" transform=\"rotate(-45 12 12)\"/><path d=\"M9.5 9.5l5 5\"/>" },
  tooth: { label: "Стоматолог", svg: "<path d=\"M7 3c-3 0-4 3-3 6 1 2 1 4 1.5 7 .4 3 2.5 4 3 1l1-4h3l1 4c.5 3 2.6 2 3-1 .5-3 .5-5 1.5-7 1-3 0-6-3-6-2 0-3 1-5 1s-3-1-5-1z\"/>" },
  sport: { label: "Спорт", svg: "<path d=\"M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12\"/>" },
  kids: { label: "Діти", svg: "<circle cx=\"12\" cy=\"8\" r=\"4\"/><path d=\"M5 21a7 7 0 0 1 14 0\"/><path d=\"M10 8h.01M14 8h.01\"/>" },
  toy: { label: "Іграшки", svg: "<rect x=\"4\" y=\"9\" width=\"16\" height=\"10\" rx=\"2\"/><path d=\"M8 9V6a4 4 0 0 1 8 0v3\"/><circle cx=\"9\" cy=\"14\" r=\"1\"/><circle cx=\"15\" cy=\"14\" r=\"1\"/>" },
  edu: { label: "Освіта", svg: "<path d=\"M2 9l10-5 10 5-10 5z\"/><path d=\"M6 11v5c3 2 9 2 12 0v-5\"/>" },
  travel: { label: "Подорожі", svg: "<path d=\"M10 14L3 11l1-2 8 1 4-6h2l-2 7 5 1 1 2-6 1-2 5h-2z\"/>" },
  taxi: { label: "Таксі", svg: "<path d=\"M5 17h14M6 17v2M18 17v2M4 13l2-6h12l2 6v4H4z\"/><path d=\"M10 7V5h4v2\"/>" },
  bus: { label: "Транспорт", svg: "<rect x=\"5\" y=\"3\" width=\"14\" height=\"14\" rx=\"3\"/><path d=\"M5 11h14M8 21l1-4M16 21l-1-4\"/><circle cx=\"9\" cy=\"14\" r=\".8\"/><circle cx=\"15\" cy=\"14\" r=\".8\"/>" },
  bulb: { label: "Комуналка", svg: "<path d=\"M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.4 1 1.1 1 1.9V16h5v-.2c0-.8.4-1.5 1-1.9A6 6 0 0 0 12 3z\"/>" },
  water: { label: "Вода", svg: "<path d=\"M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z\"/>" },
  repair: { label: "Ремонт", svg: "<path d=\"M14 6a4 4 0 0 0 5 5l-9 9-3-3 9-9a4 4 0 0 0-2-2z\"/>" },
  tech: { label: "Техніка", svg: "<rect x=\"3\" y=\"4\" width=\"18\" height=\"12\" rx=\"2\"/><path d=\"M8 20h8M12 16v4\"/>" },
  game: { label: "Ігри", svg: "<path d=\"M6 9h12a4 4 0 0 1 3.8 5.2l-.6 2a2.5 2.5 0 0 1-4.2 1L15 15H9l-2 2.2a2.5 2.5 0 0 1-4.2-1l-.6-2A4 4 0 0 1 6 9z\"/><path d=\"M8 12v2M7 13h2M15.5 12.5h.01M17.5 13.5h.01\"/>" },
  music: { label: "Музика", svg: "<path d=\"M9 18V5l11-2v13\"/><circle cx=\"6\" cy=\"18\" r=\"3\"/><circle cx=\"17\" cy=\"16\" r=\"3\"/>" },
  flower: { label: "Квіти", svg: "<circle cx=\"12\" cy=\"9\" r=\"3\"/><path d=\"M12 6a3 3 0 1 1 3 3 3 3 0 1 1-3 3 3 3 0 1 1-3-3 3 3 0 1 1 3-3M12 12v9M12 17c-2-2-4-2-5-1M12 16c2-2 4-2 5-1\"/>" },
  piggy: { label: "Скарбничка", svg: "<path d=\"M5 11a7 6 0 0 1 13-2h2v4h-1.5a7 6 0 0 1-2.5 3V19h-3v-2h-3v2H7v-3a6 6 0 0 1-2-5z\"/><circle cx=\"15\" cy=\"10\" r=\".8\"/>" },
  bank: { label: "Банк", svg: "<path d=\"M3 10l9-6 9 6M5 10v8M9 10v8M15 10v8M19 10v8M3 21h18\"/>" },
  percent: { label: "Відсотки", svg: "<path d=\"M19 5L5 19\"/><circle cx=\"7\" cy=\"7\" r=\"2.5\"/><circle cx=\"17\" cy=\"17\" r=\"2.5\"/>" },
  shield: { label: "Страховка", svg: "<path d=\"M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z\"/><path d=\"M9 12l2 2 4-4\"/>" },
  docs: { label: "Документи", svg: "<path d=\"M6 3h8l4 4v14H6z\"/><path d=\"M14 3v4h4M9 12h6M9 16h6\"/>" },
};

export const ICON_KEYS = Object.keys(ICONS);

/** Ключі зі старої версії сайту. */
const ALIAS: Record<string, string> = { car: "taxi", health: "pill", other: "tag" };

const BY_NAME: [RegExp, string][] = [
  [/оренд|квартир/i, "home"], [/комунал|світло|газ/i, "bulb"], [/вода/i, "water"],
  [/інтернет/i, "wifi"], [/мобіл|телефон|зв.?язок/i, "phone"], [/англ|курс|мов/i, "book"], [/навч|школ|універ/i, "edu"],
  [/паркув/i, "park"], [/підписк/i, "repeat"], [/кредит/i, "card"], [/розстроч/i, "cal"],
  [/долар|валют/i, "dollar"], [/накопич|скарбн|подушк/i, "piggy"], [/депозит|банк/i, "bank"],
  [/продукт/i, "grocery"], [/побут|покуп/i, "cart"], [/пальн|бензин|заправ/i, "fuel"],
  [/грумінг/i, "scissors"], [/краса|косметик|манікюр/i, "beauty"], [/твари|кіт|пес|собак|ветерин/i, "paw"],
  [/хочу|подарун/i, "gift"], [/донат|благод|зсу/i, "heart"], [/таксі|авто|машин/i, "taxi"], [/транспорт|метро|проїзд/i, "bus"],
  [/кафе|ресторан|обід|доставк/i, "food"], [/кава/i, "coffee"], [/лік|аптек|здоров|лікар/i, "pill"], [/стомат|зуб/i, "tooth"],
  [/спорт|зал|фітнес/i, "sport"], [/діт|дитин/i, "kids"], [/одяг/i, "clothes"], [/взутт/i, "shoe"], [/подорож|відпуст|квитк/i, "travel"],
  [/ремонт/i, "repair"], [/технік|гаджет/i, "tech"], [/ігр/i, "game"], [/музик/i, "music"], [/квіт/i, "flower"],
  [/страхов/i, "shield"], [/документ|податк/i, "docs"],
];

/** Іконка витрати: вибрана користувачем, інакше підібрана за назвою. */
export function iconFor(c: { icon: string; name: string }): string {
  const k = ALIAS[c.icon] ?? c.icon;
  if (k && ICONS[k]) return k;
  return BY_NAME.find(([re]) => re.test(c.name))?.[1] ?? "tag";
}

export function Svg({ k, size = 18 }: { k: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden dangerouslySetInnerHTML={{ __html: (ICONS[k] ?? ICONS.tag).svg }} />
  );
}

/** Іконка витрати в кольоровій плашці категорії. */
export function CatIcon({ k, color, size = 36 }: { k: string; color: string; size?: number }) {
  return (
    <span className="cat-ico" style={{ width: size, height: size, color, background: `${color}26` }}>
      <Svg k={k} size={Math.round(size / 2)} />
    </span>
  );
}

export const UI = {
  grip: '<circle cx="9" cy="6" r="1.4"/><circle cx="15" cy="6" r="1.4"/><circle cx="9" cy="12" r="1.4"/><circle cx="15" cy="12" r="1.4"/><circle cx="9" cy="18" r="1.4"/><circle cx="15" cy="18" r="1.4"/>',
  dots: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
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
  cal: '<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/>',
  up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>',
  chevron: '<path d="M6 9l6 6 6-6"/>',
  left: '<path d="M15 6l-6 6 6 6"/>',
  right: '<path d="M9 6l6 6-6 6"/>',
  card: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h3"/>',
  link: '<path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/>',
  eyeoff: '<path d="M3 3l18 18M10.6 6.1A9.8 9.8 0 0 1 12 6c6 0 9.5 6 9.5 6a17 17 0 0 1-3.2 3.8M6.6 6.6A17 17 0 0 0 2.5 12S6 18 12 18a9 9 0 0 0 4-.9"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  ext: '<path d="M7 17L17 7M8 7h9v9"/>',
  wallet: '<path d="M5 7V6a2 2 0 0 1 2-2h10v3"/><rect x="3" y="7" width="18" height="13" rx="2.5"/><path d="M16 13.5h2"/>',
  target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1"/>',
  gift: '<rect x="4" y="10" width="16" height="10" rx="1.5"/><path d="M3 10h18M12 10v10M12 10c-1.6-3.2-5.4-4.2-5.9-2.2S8.6 10 12 10zM12 10c1.6-3.2 5.4-4.2 5.9-2.2S15.4 10 12 10z"/>',
  bookmark: '<path d="M6 4h12v17l-6-4-6 4z"/>',
  paste: '<rect x="6" y="5" width="12" height="16" rx="2"/><path d="M9 5V3h6v2M9 11h6M9 15h4"/>',
  sliders: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14.9-3M4 4v4h4M4 13a8 8 0 0 0 14.9 3M20 20v-4h-4"/>',
};

export function Ui({ k, size = 16, stroke = 2 }: { k: keyof typeof UI; size?: number; stroke?: number }) {
  const filled = k === "grip" || k === "dots";
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden
      fill={filled ? "currentColor" : "none"} stroke={filled ? "none" : "currentColor"} strokeWidth={stroke}
      strokeLinecap="round" strokeLinejoin="round" dangerouslySetInnerHTML={{ __html: UI[k] }} />
  );
}

/** Логотип «Гаманець». */
