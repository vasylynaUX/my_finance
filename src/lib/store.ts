"use client";

import { createClient } from "@/lib/supabase/client";
import type { Category, Group, PeriodInfo, Plan, Txn } from "@/lib/types";

export const DEMO = process.env.NEXT_PUBLIC_DEMO === "1";

export type Snapshot = {
  categories: Category[];
  plans: Plan[];
  txns: Txn[];
  periods: PeriodInfo[];
};

export interface Store {
  load(): Promise<Snapshot>;
  addCategories(rows: { name: string; grp: Group; sort: number }[]): Promise<Category[]>;
  updateCategory(id: string, patch: Partial<Omit<Category, "id">>): Promise<void>;
  upsertPlans(rows: Omit<Plan, "id">[]): Promise<Plan[]>;
  deletePlan(id: string): Promise<void>;
  addTxn(row: Omit<Txn, "id" | "created_at">): Promise<Txn>;
  updateTxn(id: string, patch: Partial<Omit<Txn, "id" | "created_at">>): Promise<void>;
  deleteTxn(id: string): Promise<void>;
  upsertPeriod(row: PeriodInfo): Promise<void>;
  signOut(): Promise<void>;
}

const num = (v: unknown) => Number(v ?? 0);

function supabaseStore(): Store {
  const sb = createClient();
  const check = <T,>(r: { data: T; error: { message: string } | null }) => {
    if (r.error) throw new Error(r.error.message);
    return r.data;
  };
  const normPlan = (p: Record<string, unknown>) => ({ ...p, amount: num(p.amount) }) as Plan;
  const normTxn = (t: Record<string, unknown>) => ({ ...t, amount: num(t.amount) }) as Txn;

  return {
    async load() {
      const [c, p, t, per] = await Promise.all([
        sb.from("categories").select("id,name,grp,sort,archived").order("sort"),
        sb.from("plans").select("id,period,category_id,amount,paid"),
        sb.from("transactions").select("id,date,period,kind,amount,category_id,note,created_at")
          .order("date", { ascending: false }).order("created_at", { ascending: false }),
        sb.from("periods").select("key,expected_income,note"),
      ]);
      return {
        categories: check(c) as Category[],
        plans: (check(p) ?? []).map(normPlan),
        txns: (check(t) ?? []).map(normTxn),
        periods: (check(per) ?? []).map((x) => ({ ...x, expected_income: num(x.expected_income) })),
      };
    },
    async addCategories(rows) {
      return check(await sb.from("categories").insert(rows).select("id,name,grp,sort,archived")) as Category[];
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
    async signOut() {
      await sb.auth.signOut();
    },
  };
}

// Демо-режим: дані в localStorage браузера, без входу. Лише для перегляду інтерфейсу.
function demoStore(): Store {
  const KEY = "budget-demo-v1";
  const read = (): Snapshot => {
    try {
      const s = localStorage.getItem(KEY);
      if (s) return JSON.parse(s);
    } catch {}
    return { categories: [], plans: [], txns: [], periods: [] };
  };
  const write = (s: Snapshot) => {
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {}
  };
  const id = () => crypto.randomUUID();
  const mut = (f: (s: Snapshot) => void) => { const s = read(); f(s); write(s); };

  return {
    async load() { return read(); },
    async addCategories(rows) {
      const made = rows.map((r) => ({ ...r, id: id(), archived: false }));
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
    async signOut() {},
  };
}

export const createStore = (): Store => (DEMO ? demoStore() : supabaseStore());
