export type Group = "required" | "debt" | "savings" | "variable" | "wants" | "donations";

export const GROUPS: { id: Group; label: string; hint: string }[] = [
  { id: "required", label: "Обов'язкове", hint: "оренда, зв'язок, навчання" },
  { id: "debt", label: "Борги", hint: "кредитка, розстрочки" },
  { id: "savings", label: "Накопичення", hint: "спершу заплатіть собі" },
  { id: "variable", label: "Змінне", hint: "продукти, пальне, догляд" },
  { id: "wants", label: "Хочу", hint: "приємні витрати" },
  { id: "donations", label: "Донати", hint: "" },
];

export const groupLabel = (g: Group) => GROUPS.find((x) => x.id === g)?.label ?? g;

export type Category = {
  id: string;
  name: string;
  grp: Group;
  sort: number;
  archived: boolean;
  /** Ключ іконки з набору застосунку; порожньо — підібрати за назвою. */
  icon: string;
};

export type Plan = {
  id: string;
  period: string;
  category_id: string;
  amount: number;
  paid: boolean;
};

export type Txn = {
  id: string;
  date: string;
  period: string;
  kind: "expense" | "income";
  amount: number;
  category_id: string | null;
  note: string;
  created_at: string;
};

export type PeriodInfo = {
  key: string;
  expected_income: number;
  note: string;
  /** Категорії, приховані в цьому періоді. */
  hidden_categories: string[];
};

export type Every = "week" | "month" | "year";

export type Subscription = {
  id: string;
  name: string;
  price: number;
  /** Перша дата списання, YYYY-MM-DD. Далі повторюється з частотою every. */
  start_date: string;
  every: Every;
  site: string;
  /** Адреса картинки або data:-URL зменшеного логотипа; порожньо — перша літера. */
  logo: string;
  sort: number;
};

export type Settings = {
  group_order: Group[];
};

/** Стартовий набір категорій, складений за таблицею My Finance. */
export const STARTER_CATEGORIES: { name: string; grp: Group }[] = [
  { name: "Оренда", grp: "required" },
  { name: "Інтернет", grp: "required" },
  { name: "Мобільний", grp: "required" },
  { name: "Англійська", grp: "required" },
  { name: "Парковка", grp: "required" },
  { name: "Підписки", grp: "required" },
  { name: "Кредитка", grp: "debt" },
  { name: "Розстрочки", grp: "debt" },
  { name: "На доларову", grp: "savings" },
  { name: "Продукти + побут", grp: "variable" },
  { name: "Пальне", grp: "variable" },
  { name: "Грумінг", grp: "variable" },
  { name: "Тварини", grp: "variable" },
  { name: "Хочу", grp: "wants" },
  { name: "Донати", grp: "donations" },
];
