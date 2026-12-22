// Стартовий набір для нового акаунта: спільне для більшості людей плюс доповнення за життєвою ситуацією.
// Нічого з цього не додається само: людина обирає і підтверджує кнопкою. Суми завжди порожні.
import type { Tag } from "@/lib/types";

export type StarterItem = { name: string; tag: Tag; icon: string };

/** Основа: позначена одразу. */
export const STARTER_CORE: StarterItem[] = [
  { name: "Комунальні послуги", tag: "required", icon: "bulb" },
  { name: "Зв'язок та інтернет", tag: "required", icon: "wifi" },
  { name: "Транспорт", tag: "required", icon: "bus" },
  { name: "Продукти", tag: "variable", icon: "grocery" },
  { name: "Побут", tag: "variable", icon: "home" },
  { name: "Здоров'я й ліки", tag: "variable", icon: "pill" },
  { name: "Одяг і взуття", tag: "variable", icon: "clothes" },
  { name: "Догляд за собою", tag: "variable", icon: "beauty" },
  { name: "Кафе й ресторани", tag: "wants", icon: "food" },
  { name: "Розваги й відпочинок", tag: "wants", icon: "music" },
  { name: "Подушка безпеки", tag: "savings", icon: "piggy" },
  { name: "Донати", tag: "donations", icon: "heart" },
];

/** Відповідь на «Що ще є у вашому житті?». debt — замість витрат пропонуємо форму боргу. */
export type LifeOption = { key: string; name: string; icon: string; items: StarterItem[]; debt?: boolean };

export const STARTER_LIFE: LifeOption[] = [
  { key: "rent", name: "Орендую житло", icon: "home", items: [{ name: "Оренда", tag: "required", icon: "home" }] },
  { key: "car", name: "Маю авто", icon: "fuel", items: [
    { name: "Пальне", tag: "variable", icon: "fuel" },
    { name: "Сервіс і страховка авто", tag: "required", icon: "repair" },
  ] },
  { key: "kids", name: "Маю дітей", icon: "kids", items: [
    { name: "Садок або школа", tag: "required", icon: "edu" },
    { name: "Гуртки", tag: "variable", icon: "sport" },
    { name: "Дитячі речі", tag: "variable", icon: "toy" },
  ] },
  { key: "pets", name: "Маю тварин", icon: "paw", items: [{ name: "Тварини", tag: "variable", icon: "paw" }] },
  { key: "debt", name: "Маю кредит чи розстрочку", icon: "card", items: [], debt: true },
  { key: "study", name: "Навчаюся", icon: "book", items: [{ name: "Навчання", tag: "required", icon: "book" }] },
  { key: "sport", name: "Займаюся спортом", icon: "sport", items: [{ name: "Спорт", tag: "variable", icon: "sport" }] },
  { key: "fop", name: "Працюю як ФОП", icon: "docs", items: [{ name: "Податки", tag: "required", icon: "docs" }] },
  { key: "family", name: "Допомагаю рідним", icon: "heart", items: [{ name: "Допомога рідним", tag: "required", icon: "heart" }] },
  { key: "subs", name: "Плачу за підписки", icon: "repeat", items: [{ name: "Підписки", tag: "required", icon: "repeat" }] },
  { key: "gifts", name: "Дарую подарунки", icon: "gift", items: [{ name: "Подарунки", tag: "wants", icon: "gift" }] },
  { key: "travel", name: "Подорожую", icon: "travel", items: [{ name: "Подорожі", tag: "savings", icon: "travel" }] },
];

/** Що обрала людина: зняті витрати (за назвою) і позначені життєві ситуації (за key). */
export type StarterPick = { off: string[]; life: string[] };
export const EMPTY_PICK: StarterPick = { off: [], life: [] };

/** Усі витрати, які зараз показуємо в наборі: основа й доповнення, і зняті теж. */
export const starterShown = (p: StarterPick): StarterItem[] =>
  [...STARTER_CORE, ...STARTER_LIFE.filter((l) => p.life.includes(l.key)).flatMap((l) => l.items)];

/** Витрати, які буде додано. */
export const starterChosen = (p: StarterPick): StarterItem[] => starterShown(p).filter((x) => !p.off.includes(x.name));

export const starterHasDebt = (p: StarterPick) => STARTER_LIFE.some((l) => l.debt && p.life.includes(l.key));

/** Зняти чи повернути витрату. */
export const toggleItem = (p: StarterPick, name: string): StarterPick =>
  ({ ...p, off: p.off.includes(name) ? p.off.filter((x) => x !== name) : [...p.off, name] });

/** Позначити чи зняти життєву ситуацію. Її витрати щоразу з'являються позначеними. */
export function toggleLife(p: StarterPick, key: string): StarterPick {
  const names = STARTER_LIFE.find((l) => l.key === key)?.items.map((x) => x.name) ?? [];
  return {
    life: p.life.includes(key) ? p.life.filter((x) => x !== key) : [...p.life, key],
    off: p.off.filter((x) => !names.includes(x)),
  };
}

/** «Пальне, сервіс і страховка авто». */
export const lifeHint = (l: LifeOption) =>
  l.debt ? "Запропонуємо форму боргу" : l.items.map((x, i) => (i ? x.name[0].toLowerCase() + x.name.slice(1) : x.name)).join(", ");
