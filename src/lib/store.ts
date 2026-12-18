"use client";

import { createClient } from "@/lib/supabase/client";
import type { Category, Group, PeriodInfo, Plan, Settings, Subscription, Txn } from "@/lib/types";

export const DEMO = process.env.NEXT_PUBLIC_DEMO === "1";

export type Snapshot = {
  categories: Category[];
  plans: Plan[];
  txns: Txn[];
  periods: PeriodInfo[];
  subscriptions: Subscription[];
  settings: Settings;
  /** false, поки в базі не застосована міграція 20261219000000_plan_tools.sql. */
  planTools: boolean;
};

export type NewSubscription = Omit<Subscription, "id">;

export interface Store {
  load(): Promise<Snapshot>;
  addCategories(rows: { name: string; grp: Group; sort: number; icon?: string }[]): Promise<Category[]>;
  updateCategory(id: string, patch: Partial<Omit<Category, "id">>): Promise<void>;
  upsertPlans(rows: Omit<Plan, "id">[]): Promise<Plan[]>;
  deletePlan(id: string): Promise<void>;
  addTxn(row: Omit<Txn, "id" | "created_at">): Promise<Txn>;
  updateTxn(id: string, patch: Partial<Omit<Txn, "id" | "created_at">>): Promise<void>;
  deleteTxn(id: string): Promise<void>;
  upsertPeriod(row: PeriodInfo): Promise<void>;
  saveSettings(s: Settings): Promise<void>;
  addSubscription(row: NewSubscription): Promise<Subscription>;
  updateSubscription(id: string, patch: Partial<NewSubscription>): Promise<void>;
  deleteSubscription(id: string): Promise<void>;
  signOut(): Promise<void>;
}

const num = (v: unknown) => Number(v ?? 0);
const DEFAULT_SETTINGS: Settings = { group_order: [] };

const normPeriod = (x: Record<string, unknown>): PeriodInfo => ({
  key: String(x.key),
  expected_income: num(x.expected_income),
  note: String(x.note ?? ""),
  hidden_categories: (x.hidden_categories as string[] | null) ?? [],
});
const normCat = (c: Record<string, unknown>) => ({ ...c, icon: String(c.icon ?? "") }) as Category;
const normSub = (s: Record<string, unknown>) => ({ ...s, price: num(s.price) }) as Subscription;

function supabaseStore(): Store {
  const sb = createClient();
  const check = <T,>(r: { data: T; error: { message: string } | null }) => {
    if (r.error) throw new Error(r.error.message);
    return r.data;
  };
  const normPlan = (p: Record<string, unknown>) => ({ ...p, amount: num(p.amount) }) as Plan;
  const normTxn = (t: Record<string, unknown>) => ({ ...t, amount: num(t.amount) }) as Txn;
  const CAT = "id,name,grp,sort,archived,icon";
  const SUB = "id,name,price,start_date,every,site,logo,sort";

  return {
    async load() {
      const [c, p, t, per, subs, set] = await Promise.all([
        sb.from("categories").select(CAT).order("sort"),
        sb.from("plans").select("id,period,category_id,amount,paid"),
        sb.from("transactions").select("id,date,period,kind,amount,category_id,note,created_at")
          .order("date", { ascending: false }).order("created_at", { ascending: false }),
        sb.from("periods").select("key,expected_income,note,hidden_categories"),
        sb.from("subscriptions").select(SUB).order("sort"),
        sb.from("user_settings").select("group_order").maybeSingle(),
      ]);

      // Код може потрапити на сайт раніше, ніж міграція в базу: тоді читаємо стару схему.
      const planTools = !c.error && !per.error && !subs.error && !set.error;
      const cats = c.error ? await sb.from("categories").select("id,name,grp,sort,archived").order("sort") : c;
      const pers = per.error ? await sb.from("periods").select("key,expected_income,note") : per;

      return {
        categories: (check(cats) ?? []).map((x) => normCat(x as Record<string, unknown>)),
        plans: (check(p) ?? []).map(normPlan),
        txns: (check(t) ?? []).map(normTxn),
        periods: (check(pers) ?? []).map((x) => normPeriod(x as Record<string, unknown>)),
        subscriptions: subs.error ? [] : (subs.data ?? []).map((x) => normSub(x as Record<string, unknown>)),
        settings: set.error || !set.data ? DEFAULT_SETTINGS : { group_order: (set.data.group_order ?? []) as Group[] },
        planTools,
      };
    },
    async addCategories(rows) {
      return (check(await sb.from("categories").insert(rows).select(CAT)) ?? []).map((x) => normCat(x as Record<string, unknown>));
    },
    async updateCategory(id, patch) {
      check(await sb.from("categories").update(patch).eq("id", id));
    },
    async upsertPlans(rows) {
      const r = await sb.from("plans").upsert(rows, { onConflict: "user_id,period,category_id" })
        .select("id,period,category_id,amount,paid");
      return (check(r) ?? []).map(normPlan);
    },
    async deletePlan(id) {
      check(await sb.from("plans").delete().eq("id", id));
    },
    async addTxn(row) {
      const r = await sb.from("transactions").insert(row)
        .select("id,date,period,kind,amount,category_id,note,created_at").single();
      return normTxn(check(r) as Record<string, unknown>);
    },
    async updateTxn(id, patch) {
      check(await sb.from("transactions").update(patch).eq("id", id));
    },
    async deleteTxn(id) {
      check(await sb.from("transactions").delete().eq("id", id));
    },
    async upsertPeriod(row) {
      check(await sb.from("periods").upsert(row, { onConflict: "user_id,key" }));
    },
    async saveSettings(s) {
      check(await sb.from("user_settings").upsert(s, { onConflict: "user_id" }));
    },
    async addSubscription(row) {
      return normSub(check(await sb.from("subscriptions").insert(row).select(SUB).single()) as Record<string, unknown>);
    },
    async updateSubscription(id, patch) {
      check(await sb.from("subscriptions").update(patch).eq("id", id));
    },
    async deleteSubscription(id) {
      check(await sb.from("subscriptions").delete().eq("id", id));
    },
    async signOut() {
      await sb.auth.signOut();
    },
  };
}

// Демо-режим: дані в localStorage браузера, без входу. Лише для перегляду інтерфейсу.
function demoStore(): Store {
  const KEY = "budget-demo-v1";
  const empty = (): Snapshot => ({
    categories: [], plans: [], txns: [], periods: [], subscriptions: [], settings: DEFAULT_SETTINGS, planTools: true,
  });
  const read = (): Snapshot => {
    try {
      const s = localStorage.getItem(KEY);
      if (s) {
        const d = { ...empty(), ...JSON.parse(s) } as Snapshot;
        d.categories = d.categories.map((c) => normCat(c as unknown as Record<string, unknown>));
        d.periods = d.periods.map((p) => normPeriod(p as unknown as Record<string, unknown>));
        return d;
      }
    } catch {}
    return empty();
  };
  const write = (s: Snapshot) => {
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {}
  };
  const id = () => crypto.randomUUID();
  const mut = (f: (s: Snapshot) => void) => { const s = read(); f(s); write(s); };

  return {
    async load() { return read(); },
    async addCategories(rows) {
      const made = rows.map((r) => ({ icon: "", ...r, id: id(), archived: false }));
      mut((s) => s.categories.push(...made));
      return made;
    },
    async updateCategory(cid, patch) {
      mut((s) => { s.categories = s.categories.map((c) => (c.id === cid ? { ...c, ...patch } : c)); });
    },
    async upsertPlans(rows) {
      const out: Plan[] = [];
      mut((s) => {
        for (const r of rows) {
          const ex = s.plans.find((p) => p.period === r.period && p.category_id === r.category_id);
          if (ex) { Object.assign(ex, r); out.push(ex); }
          else { const p = { ...r, id: id() }; s.plans.push(p); out.push(p); }
        }
      });
      return out;
    },
    async deletePlan(pid) { mut((s) => { s.plans = s.plans.filter((p) => p.id !== pid); }); },
    async addTxn(row) {
      const t = { ...row, id: id(), created_at: new Date().toISOString() };
      mut((s) => s.txns.unshift(t));
      return t;
    },
    async updateTxn(tid, patch) {
      mut((s) => { s.txns = s.txns.map((t) => (t.id === tid ? { ...t, ...patch } : t)); });
    },
    async deleteTxn(tid) { mut((s) => { s.txns = s.txns.filter((t) => t.id !== tid); }); },
    async upsertPeriod(row) {
      mut((s) => { s.periods = [...s.periods.filter((p) => p.key !== row.key), row]; });
    },
    async saveSettings(st) { mut((s) => { s.settings = st; }); },
    async addSubscription(row) {
      const n = { ...row, id: id() };
      mut((s) => s.subscriptions.push(n));
      return n;
    },
    async updateSubscription(sid, patch) {
      mut((s) => { s.subscriptions = s.subscriptions.map((x) => (x.id === sid ? { ...x, ...patch } : x)); });
    },
    async deleteSubscription(sid) {
      mut((s) => { s.subscriptions = s.subscriptions.filter((x) => x.id !== sid); });
    },
    async signOut() {},
  };
}

export const createStore = (): Store => (DEMO ? demoStore() : supabaseStore());
