"use client";

import { createClient } from "@/lib/supabase/client";
import { DEMO } from "@/lib/supabase/env";
import { normalizeKey, type RuleSpan } from "@/lib/period";
import type { Category, Debt, Group, Income, PeriodInfo, Plan, Subscription } from "@/lib/types";

export { DEMO };

export type Snapshot = {
  groups: Group[];
  categories: Category[];
  plans: Plan[];
  incomes: Income[];
  debts: Debt[];
  periods: PeriodInfo[];
  subscriptions: Subscription[];
  /** Як ділити бюджет на періоди. Порожньо — як від початку: 4–17 і 18–3. */
  rules: RuleSpan[];
};

/** Таблиці, з якими працюють загальні операції. */
export type Rows = {
  groups: Group;
  categories: Category;
  incomes: Income;
  debts: Debt;
  subscriptions: Subscription;
  plans: Plan;
};
export type Table = keyof Rows;
export type NewRow<T extends Table> = Omit<Rows[T], "id">;

export interface Store {
  load(): Promise<Snapshot>;
  insert<T extends Table>(table: T, rows: NewRow<T>[]): Promise<Rows[T][]>;
  update<T extends Table>(table: T, id: string, patch: Partial<NewRow<T>>): Promise<void>;
  remove(table: Table, ids: string[]): Promise<void>;
  /** Вставляє або оновлює плани за (період, витрата). */
  upsertPlans(rows: Omit<Plan, "id">[]): Promise<Plan[]>;
  upsertPeriod(row: PeriodInfo): Promise<void>;
  removePeriods(keys: string[]): Promise<void>;
  saveRules(rules: RuleSpan[]): Promise<void>;
  signOut(): Promise<void>;
}

const COLS: Record<Table, string> = {
  groups: "id,name,color,tag,sort",
  categories: "id,name,group_id,sort,archived,icon,auto",
  plans: "id,period,category_id,amount,fact,paid",
  incomes: "id,period,name,date,expected,received,kind,sort",
  debts: "id,category_id,total,payments,pay_day,payment,first_date,created_at",
  subscriptions: "id,name,price,start_date,every,site,logo,sort",
};

const n = (v: unknown) => Number(v ?? 0);
const nn = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(v));

/** Supabase віддає numeric як рядки: зводимо до чисел. */
const NORM: Record<Table, (x: Record<string, unknown>) => unknown> = {
  groups: (x) => ({ ...x, sort: n(x.sort) }),
  categories: (x) => ({ ...x, icon: String(x.icon ?? ""), auto: x.auto !== false, archived: !!x.archived }),
  plans: (x) => ({ ...x, period: normalizeKey(String(x.period)), amount: n(x.amount), fact: nn(x.fact), paid: !!x.paid }),
  incomes: (x) => ({ ...x, period: normalizeKey(String(x.period)), expected: nn(x.expected), received: nn(x.received) }),
  debts: (x) => ({ ...x, total: n(x.total), payments: n(x.payments), pay_day: n(x.pay_day), payment: n(x.payment) }),
  subscriptions: (x) => ({ ...x, price: n(x.price) }),
};
const norm = <T extends Table>(t: T, rows: unknown[] | null) =>
  (rows ?? []).map((r) => NORM[t](r as Record<string, unknown>) as Rows[T]);
const normPeriod = (x: Record<string, unknown>): PeriodInfo => ({
  key: normalizeKey(String(x.key)),
  hidden_categories: (x.hidden_categories as string[] | null) ?? [],
  income_carried: !!x.income_carried,
  started: !!x.started,
});

export const NEEDS_MIGRATION =
  "базу ще не оновлено. Відкрийте Supabase → SQL Editor і виконайте файли supabase/migrations/20261220000000_connected_pages.sql, 20261221000000_period_started.sql і 20261224000000_period_settings.sql";

function supabaseStore(): Store {
  const sb = createClient();
  const check = <T,>(r: { data: T; error: { message: string } | null }) => {
    if (r.error) throw new Error(r.error.message);
    return r.data;
  };

  return {
    async load() {
      const [g, c, p, i, d, per, s, us] = await Promise.all([
        sb.from("groups").select(COLS.groups).order("sort"),
        sb.from("categories").select(COLS.categories).order("sort"),
        sb.from("plans").select(COLS.plans),
        sb.from("incomes").select(COLS.incomes).order("date"),
        sb.from("debts").select(COLS.debts),
        sb.from("periods").select("key,hidden_categories,income_carried,started"),
        sb.from("subscriptions").select(COLS.subscriptions).order("sort"),
        sb.from("user_settings").select("period_rules").maybeSingle(),
      ]);
      if (us.error || g.error || i.error || d.error || c.error?.message.includes("group_id") || per.error?.message.includes("income_carried") || per.error?.message.includes("started")) {
        throw new Error(NEEDS_MIGRATION);
      }
      return {
        groups: norm("groups", check(g)),
        categories: norm("categories", check(c)),
        plans: norm("plans", check(p)),
        incomes: norm("incomes", check(i)),
        debts: norm("debts", check(d)),
        periods: (check(per) ?? []).map((x) => normPeriod(x as Record<string, unknown>)),
        subscriptions: norm("subscriptions", check(s)),
        rules: ((us.data as { period_rules?: RuleSpan[] } | null)?.period_rules) ?? [],
      };
    },
    async insert(table, rows) {
      if (!rows.length) return [];
      return norm(table, check(await sb.from(table).insert(rows as never[]).select(COLS[table])));
    },
    async update(table, id, patch) {
      check(await sb.from(table).update(patch as never).eq("id", id));
    },
    async remove(table, ids) {
      if (ids.length) check(await sb.from(table).delete().in("id", ids));
    },
    async upsertPlans(rows) {
      if (!rows.length) return [];
      const r = await sb.from("plans").upsert(rows, { onConflict: "user_id,period,category_id" }).select(COLS.plans);
      return norm("plans", check(r));
    },
    async upsertPeriod(row) {
      check(await sb.from("periods").upsert(row, { onConflict: "user_id,key" }));
    },
    async removePeriods(keys) {
      if (keys.length) check(await sb.from("periods").delete().in("key", keys));
    },
    async saveRules(rules) {
      check(await sb.from("user_settings").upsert({ period_rules: rules }, { onConflict: "user_id" }));
    },
    async signOut() {
      await sb.auth.signOut();
    },
  };
}

// Демо-режим: дані в localStorage браузера, без входу. Для перегляду й тестів інтерфейсу.
export const DEMO_KEY = "budget-demo-v2";

function demoStore(): Store {
  const empty = (): Snapshot => ({ groups: [], categories: [], plans: [], incomes: [], debts: [], periods: [], subscriptions: [], rules: [] });
  const read = (): Snapshot => {
    try {
      const raw = localStorage.getItem(DEMO_KEY);
      if (raw) {
        const s = { ...empty(), ...JSON.parse(raw) } as Snapshot;
        s.plans.forEach((p) => { p.period = normalizeKey(p.period); });
        s.incomes.forEach((i) => { i.period = normalizeKey(i.period); });
        s.periods.forEach((p) => { p.key = normalizeKey(p.key); });
        return s;
      }
    } catch {}
    return empty();
  };
  const write = (s: Snapshot) => {
    try { localStorage.setItem(DEMO_KEY, JSON.stringify(s)); } catch {}
  };
  const mut = (f: (s: Snapshot) => void) => { const s = read(); f(s); write(s); };
  const list = (s: Snapshot, t: Table) => s[t] as unknown as { id: string }[];

  return {
    async load() { return read(); },
    async insert(table, rows) {
      const made = rows.map((r) => ({ ...r, id: crypto.randomUUID(), ...(table === "debts" ? { created_at: new Date().toISOString() } : {}) })) as unknown as Rows[typeof table][];
      mut((s) => { list(s, table).push(...(made as unknown as { id: string }[])); });
      return made;
    },
    async update(table, id, patch) {
      mut((s) => { const x = list(s, table).find((r) => r.id === id); if (x) Object.assign(x, patch); });
    },
    async remove(table, ids) {
      mut((s) => { (s[table] as unknown) = list(s, table).filter((r) => !ids.includes(r.id)); });
    },
    async upsertPlans(rows) {
      const out: Plan[] = [];
      mut((s) => {
        for (const r of rows) {
          const ex = s.plans.find((p) => p.period === r.period && p.category_id === r.category_id);
          if (ex) { Object.assign(ex, r); out.push({ ...ex }); }
          else { const p = { ...r, id: crypto.randomUUID() }; s.plans.push(p); out.push({ ...p }); }
        }
      });
      return out;
    },
    async upsertPeriod(row) {
      mut((s) => { s.periods = [...s.periods.filter((p) => p.key !== row.key), row]; });
    },
    async removePeriods(keys) {
      mut((s) => { s.periods = s.periods.filter((p) => !keys.includes(p.key)); });
    },
    async saveRules(rules) {
      mut((s) => { s.rules = rules; });
    },
    async signOut() {},
  };
}

export const createStore = (): Store => (DEMO ? demoStore() : supabaseStore());
