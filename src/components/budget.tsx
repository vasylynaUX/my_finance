"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { createStore, type Snapshot } from "@/lib/store";
import { periodOf, todayIso } from "@/lib/period";
import type { Category, Group, Plan, Txn } from "@/lib/types";

type Ctx = Snapshot & {
  ready: boolean;
  error: string | null;
  period: string;
  setPeriod: (p: string) => void;
  activeCategories: Category[];
  catById: Map<string, Category>;
  addCategories: (rows: { name: string; grp: Group }[]) => Promise<void>;
  updateCategory: (id: string, patch: Partial<Omit<Category, "id">>) => Promise<void>;
  setPlan: (period: string, categoryId: string, patch: Partial<Pick<Plan, "amount" | "paid">>) => Promise<void>;
  copyPlans: (from: string, to: string) => Promise<number>;
  addTxn: (row: Omit<Txn, "id" | "created_at" | "period">) => Promise<void>;
  updateTxn: (id: string, patch: Partial<Omit<Txn, "id" | "created_at" | "period">>) => Promise<void>;
  deleteTxn: (id: string) => Promise<Txn | undefined>;
  restoreTxn: (t: Txn) => Promise<void>;
  setExpectedIncome: (period: string, amount: number) => Promise<void>;
  signOut: () => Promise<void>;
  toast: string | null;
  showToast: (msg: string, action?: { label: string; run: () => void }) => void;
  toastAction: { label: string; run: () => void } | null;
};

const BudgetCtx = createContext<Ctx | null>(null);

export function useBudget() {
  const c = useContext(BudgetCtx);
  if (!c) throw new Error("useBudget outside provider");
  return c;
}

const EMPTY: Snapshot = { categories: [], plans: [], txns: [], periods: [] };

export function BudgetProvider({ children }: { children: React.ReactNode }) {
  const store = useMemo(() => createStore(), []);
  const [data, setData] = useState<Snapshot>(EMPTY);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [period, setPeriodState] = useState(() => periodOf(todayIso()));
  const [toast, setToast] = useState<string | null>(null);
  const [toastAction, setToastAction] = useState<Ctx["toastAction"]>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    store.load()
      .then((s) => { setData(s); setReady(true); })
      .catch((e: Error) => { setError(e.message); setReady(true); });
  }, [store]);

  const setPeriod = useCallback((p: string) => setPeriodState(p), []);

  const showToast = useCallback((msg: string, action?: { label: string; run: () => void }) => {
    setToast(msg);
    setToastAction(action ?? null);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => { setToast(null); setToastAction(null); }, 6000);
  }, []);

  const fail = useCallback((e: unknown) => {
    showToast(`Не вдалося зберегти: ${e instanceof Error ? e.message : "помилка"}`);
    throw e;
  }, [showToast]);

  const value = useMemo<Ctx>(() => {
    const activeCategories = data.categories.filter((c) => !c.archived).sort((a, b) => a.sort - b.sort);
    const catById = new Map(data.categories.map((c) => [c.id, c]));

    return {
      ...data, ready, error, period, setPeriod, activeCategories, catById, toast, toastAction, showToast,

      async addCategories(rows) {
        const base = data.categories.reduce((m, c) => Math.max(m, c.sort), 0);
        const made = await store.addCategories(rows.map((r, i) => ({ ...r, sort: base + (i + 1) * 10 }))).catch(fail);
        setData((d) => ({ ...d, categories: [...d.categories, ...made] }));
      },

      async updateCategory(id, patch) {
        setData((d) => ({ ...d, categories: d.categories.map((c) => (c.id === id ? { ...c, ...patch } : c)) }));
        await store.updateCategory(id, patch).catch(fail);
      },

      async setPlan(p, categoryId, patch) {
        const ex = data.plans.find((x) => x.period === p && x.category_id === categoryId);
        const row = { period: p, category_id: categoryId, amount: ex?.amount ?? 0, paid: ex?.paid ?? false, ...patch };
        const [saved] = await store.upsertPlans([row]).catch(fail);
        setData((d) => ({
          ...d,
          plans: [...d.plans.filter((x) => !(x.period === p && x.category_id === categoryId)), saved],
        }));
      },

      async copyPlans(from, to) {
        const src = data.plans.filter((x) => x.period === from && x.amount > 0);
        if (!src.length) return 0;
        const rows = src.map((x) => ({ period: to, category_id: x.category_id, amount: x.amount, paid: false }));
        const saved = await store.upsertPlans(rows).catch(fail);
        const ids = new Set(saved.map((s) => s.category_id));
        setData((d) => ({
          ...d,
          plans: [...d.plans.filter((x) => !(x.period === to && ids.has(x.category_id))), ...saved],
        }));
        return saved.length;
      },

      async addTxn(row) {
        const t = await store.addTxn({ ...row, period: periodOf(row.date) }).catch(fail);
        setData((d) => ({ ...d, txns: [t, ...d.txns] }));
      },

      async updateTxn(id, patch) {
        const full = patch.date ? { ...patch, period: periodOf(patch.date) } : patch;
        setData((d) => ({ ...d, txns: d.txns.map((t) => (t.id === id ? { ...t, ...full } : t)) }));
        await store.updateTxn(id, full).catch(fail);
      },

      async deleteTxn(id) {
        const t = data.txns.find((x) => x.id === id);
        setData((d) => ({ ...d, txns: d.txns.filter((x) => x.id !== id) }));
        await store.deleteTxn(id).catch(fail);
        return t;
      },

      async restoreTxn(t) {
        const { id: _id, created_at: _c, ...rest } = t;
        void _id; void _c;
        const n = await store.addTxn(rest).catch(fail);
        setData((d) => ({ ...d, txns: [n, ...d.txns] }));
      },

      async setExpectedIncome(p, amount) {
        const ex = data.periods.find((x) => x.key === p);
        const row = { key: p, expected_income: amount, note: ex?.note ?? "" };
        setData((d) => ({ ...d, periods: [...d.periods.filter((x) => x.key !== p), row] }));
        await store.upsertPeriod(row).catch(fail);
      },

      async signOut() {
        await store.signOut();
        window.location.assign(new URL("/login", window.location.origin).href);
      },
    };
  }, [data, ready, error, period, setPeriod, store, fail, toast, toastAction, showToast]);

  return <BudgetCtx.Provider value={value}>{children}</BudgetCtx.Provider>;
}

/** Підсумки для набору періодів (один період або обидва періоди місяця). */
export function useTotals(periods: string[]) {
  const { plans, txns, periods: infos, activeCategories, catById } = useBudget();
  return useMemo(() => {
    const set = new Set(periods);
    const inPeriod = txns.filter((t) => set.has(t.period));
    const expenses = inPeriod.filter((t) => t.kind === "expense");
    const incomeFact = inPeriod.filter((t) => t.kind === "income").reduce((s, t) => s + t.amount, 0);
    const incomeExpected = infos.filter((p) => set.has(p.key)).reduce((s, p) => s + p.expected_income, 0);
    const pl = plans.filter((p) => set.has(p.period));

    const planBy = new Map<string, number>();
    const paidBy = new Map<string, boolean>();
    for (const p of pl) {
      planBy.set(p.category_id, (planBy.get(p.category_id) ?? 0) + p.amount);
      paidBy.set(p.category_id, (paidBy.get(p.category_id) ?? true) && p.paid);
    }
    const factBy = new Map<string, number>();
    let uncategorized = 0;
    for (const t of expenses) {
      if (t.category_id && catById.has(t.category_id)) {
        factBy.set(t.category_id, (factBy.get(t.category_id) ?? 0) + t.amount);
      } else uncategorized += t.amount;
    }

    // Активні категорії плюс архівні, якщо в періоді по них є план чи факт.
    const ids = new Set([...activeCategories.map((c) => c.id), ...planBy.keys(), ...factBy.keys()]);
    const rows = [...ids]
      .map((id) => catById.get(id))
      .filter((c): c is NonNullable<typeof c> => !!c)
      .sort((a, b) => a.sort - b.sort)
      .map((c) => ({ cat: c, plan: planBy.get(c.id) ?? 0, fact: factBy.get(c.id) ?? 0, paid: paidBy.get(c.id) ?? false }));

    const planned = rows.reduce((s, r) => s + r.plan, 0);
    const spent = expenses.reduce((s, t) => s + t.amount, 0);
    const income = incomeFact > 0 ? incomeFact : incomeExpected;

    return { rows, planned, spent, income, incomeFact, incomeExpected, uncategorized, expenses, inPeriod };
  }, [periods, plans, txns, infos, activeCategories, catById]);
}
