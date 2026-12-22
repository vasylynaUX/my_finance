/** Тег постійної категорії: за ним система знає, що це за гроші. */
export type Tag = "required" | "debt" | "savings" | "variable" | "wants" | "donations";

/** Шість постійних категорій. Їх можна перейменувати й перефарбувати, але не видалити. */
export const PERMANENT: { tag: Tag; name: string; color: string; label: string }[] = [
  { tag: "required", name: "Обов'язкове", color: "#5B8DEF", label: "обов'язкове" },
  { tag: "debt", name: "Борги", color: "#FF6B6B", label: "борг" },
  { tag: "savings", name: "Накопичення", color: "#3DD68C", label: "накопичення" },
  { tag: "variable", name: "Змінне", color: "#F5B53D", label: "змінне" },
  { tag: "wants", name: "Хочу", color: "#E879C6", label: "хочу" },
  { tag: "donations", name: "Донати", color: "#2EC4B6", label: "донати" },
];

export const tagLabel = (t: Tag | null) => PERMANENT.find((p) => p.tag === t)?.label ?? "";

/** Кольори для нових категорій. */
export const COLORS = ["#A48BFF", "#5B8DEF", "#2EC4B6", "#3DD68C", "#9BD84A", "#F5B53D", "#FF9F45", "#FF6B6B", "#E879C6", "#C084FC", "#94A3B8", "#F0ABFC"];

/** Категорія: група витрат на зразок «Обов'язкове» чи власна «Подорожі». */
export type Group = {
  id: string;
  name: string;
  color: string;
  tag: Tag | null;
  sort: number;
};

/** Витрата: пункт усередині категорії («Оренда», «Інтернет»). */
export type Category = {
  id: string;
  name: string;
  group_id: string;
  sort: number;
  archived: boolean;
  icon: string;
  /** Додавати в кожен новий період. */
  auto: boolean;
};

export type Plan = {
  id: string;
  period: string;
  category_id: string;
  amount: number;
  /** Скільки фактично пішло; вписується вручну. null — ще не вписано. */
  fact: number | null;
  paid: boolean;
};

export type IncomeKind = "period" | "extra";

export type Income = {
  id: string;
  period: string;
  name: string;
  date: string;
  expected: number | null;
  received: number | null;
  /** period — зарплата чи аванс, підставляється в новий період; extra — додатковий дохід. */
  kind: IncomeKind;
  sort: number;
};

export type Debt = {
  id: string;
  category_id: string;
  total: number;
  payments: number;
  pay_day: number;
  payment: number;
  first_date: string;
  /** Коли борг завели на сайті: платежі до цієї дати вважаються сплаченими. */
  created_at?: string;
};

export type PeriodInfo = {
  key: string;
  /** Витрати й цілі категорії, прибрані з плану цього періоду. */
  hidden_categories: string[];
  /** Зарплату й аванс у цей період уже підставляли. */
  income_carried: boolean;
  /** Період почали заповнювати. Поки ні, на «Плані» він порожній. */
  started: boolean;
};

export type Every = "week" | "month" | "year";

export type Subscription = {
  id: string;
  name: string;
  price: number;
  start_date: string;
  every: Every;
  site: string;
  logo: string;
  sort: number;
};
