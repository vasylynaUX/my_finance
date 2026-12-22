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
  /** Витрати, прибрані з цього періоду. */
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

/** Стартовий набір витрат: загальний приклад, додається лише кнопкою. */
export const STARTER: { name: string; tag: Tag; icon: string }[] = [
  { name: "Оренда", tag: "required", icon: "home" },
  { name: "Інтернет", tag: "required", icon: "wifi" },
  { name: "Мобільний", tag: "required", icon: "phone" },
  { name: "Навчання", tag: "required", icon: "book" },
  { name: "Транспорт", tag: "required", icon: "park" },
  { name: "Підписки", tag: "required", icon: "repeat" },
  { name: "Кредитка", tag: "debt", icon: "card" },
  { name: "Розстрочки", tag: "debt", icon: "cal" },
  { name: "Заощадження", tag: "savings", icon: "piggy" },
  { name: "Продукти + побут", tag: "variable", icon: "cart" },
  { name: "Пальне", tag: "variable", icon: "fuel" },
  { name: "Краса й догляд", tag: "variable", icon: "scissors" },
  { name: "Тварини", tag: "variable", icon: "paw" },
  { name: "Хочу", tag: "wants", icon: "gift" },
  { name: "Донати", tag: "donations", icon: "heart" },
];
