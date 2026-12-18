"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { createStore, type NewSubscription, type Snapshot } from "@/lib/store";
import { periodOf, todayIso } from "@/lib/period";
import { GROUPS, type Category, type Group, type PeriodInfo, type Plan, type Txn } from "@/lib/types";

export type MoveMode = "move" | "copy";

type Ctx = Snapshot & {
  ready: boolean;
  error: string | null;
  period: string;
  setPeriod: (p: string) => void;
  activeCategories: Category[];
  catById: Map<string, Category>;
  /** Групи в порядку, який вибрав користувач. */
  groupOrder: Group[];
  hiddenIn: (period: string) => Set<string>;
  addCategories: (rows: { name: string; grp: Group; icon?: string }[]) => Promise<Category[]>;
  updateCategory: (id: string, patch: Partial<Omit<Category, "id">>) => Promise<void>;
  reorderCategories: (order: { id: string; grp: Group }[]) => Promise<void>;
  setGroupOrder: (order: Group[]) => Promise<void>;
  setPlan: (period: string, categoryId: string, patch: Partial<Pick<Plan, "amount" | "paid">>) => Promise<void>;
  setPaid: (period: string, ids: string[], paid: boolean) => Promise<void>;
  copyPlans: (from: string, to: string) => Promise<number>;
  setHidden: (period: string, hidden: string[]) => Promise<void>;
  removeFromPeriod: (period: string, ids: string[]) => Promise<() => Promise<void>>;
  movePlans: (ids: string[], from: string, to: string, mode: MoveMode) => Promise<void>;
  addTxn: (row: Omit<Txn, "id" | "created_at" | "period">) => Promise<void>;
  updateTxn: (id: string, patch: Partial<Omit<Txn, "id" | "created_at" | "period">>) => Promise<void>;
  deleteTxn: (id: string) => Promise<Txn | undefined>;
  restoreTxn: (t: Txn) => Promise<void>;
  setExpectedIncome: (period: string, amount: number) => Promise<void>;
  addSubscription: (row: Omit<NewSubscription, "sort">) => Promise<void>;
  updateSubscription: (id: string, patch: Partial<NewSubscription>) => Promise<void>;
  deleteSubscription: (id: string) => Promise<void>;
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

const EMPTY: Snapshot = {
  categories: [], plans: [], txns: [], periods: [], subscriptions: [], settings: { group_order: [] }, planTools: true,
};

const NEEDS_MIGRATION = "спершу застосуйте в Supabase міграцію 20261219000000_plan_tools.sql";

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
    const known = new Set(GROUPS.map((g) => g.id));
    const saved = data.settings.group_order.filter((g) => known.has(g));
    const groupOrder = [...saved, ...GROUPS.map((g) => g.id).filter((g) => !saved.includes(g))];
    const periodInfo = (p: string): PeriodInfo =>
      data.periods.find((x) => x.key === p) ?? { key: p, expected_income: 0, note: "", hidden_categories: [] };
    const hiddenIn = (p: string) => new Set(periodInfo(p).hidden_categories);
    const needTools = () => {
      if (!data.planTools) { showToast(`Ця дія ще недоступна: ${NEEDS_MIGRATION}.`); throw new Error("no plan tools"); }
    };

    /** Зберігає рядок періоду; без міграції не надсилає нове поле. */
    const savePeriods = async (rows: PeriodInfo[]) => {
      setData((d) => ({ ...d, periods: [...d.periods.filter((x) => !rows.some((r) => r.key === x.key)), ...rows] }));
      for (const r of rows) {
        const { hidden_categories, ...old } = r;
        await store.upsertPeriod((data.planTools ? r : old) as PeriodInfo).catch(fail);
        void hidden_categories;
      }
    };

    const upsertPlans = async (rows: Omit<Plan, "id">[]) => {
      if (!rows.length) return;
      const savedRows = await store.upsertPlans(rows).catch(fail);
      setData((d) => ({
        ...d,
        plans: [
          ...d.plans.filter((x) => !savedRows.some((s) => s.period === x.period && s.category_id === x.category_id)),
          ...savedRows,
        ],
      }));
    };

    const deletePlans = async (ps: Plan[]) => {
      if (!ps.length) return;
      const ids = new Set(ps.map((p) => p.id));
      setData((d) => ({ ...d, plans: d.plans.filter((x) => !ids.has(x.id)) }));
      for (const p of ps) await store.deletePlan(p.id).catch(fail);
    };

    return {
      ...data, ready, error, period, setPeriod, activeCategories, catById, groupOrder, hiddenIn,
      toast, toastAction, showToast,

      async addCategories(rows) {
        const base = data.categories.reduce((m, c) => Math.max(m, c.sort), 0);
        const prepared = rows.map((r, i) => {
          const row = { name: r.name, grp: r.grp, sort: base + (i + 1) * 10 };
          return data.planTools && r.icon ? { ...row, icon: r.icon } : row;
        });
        const made = await store.addCategories(prepared).catch(fail);
        setData((d) => ({ ...d, categories: [...d.categories, ...made] }));
        return made;
      },

      async updateCategory(id, patch) {
        if ("icon" in patch && !data.planTools) {
          const { icon, ...rest } = patch;
          void icon;
          patch = rest;
        }
        setData((d) => ({ ...d, categories: d.categories.map((c) => (c.id === id ? { ...c, ...patch } : c)) }));
        await store.updateCategory(id, patch).catch(fail);
      },

      async reorderCategories(order) {
        const changes: { id: string; patch: Partial<Category> }[] = [];
        order.forEach((o, i) => {
          const c = catById.get(o.id);
          const sort = (i + 1) * 10;
          if (c && (c.sort !== sort || c.grp !== o.grp)) changes.push({ id: o.id, patch: { sort, grp: o.grp } });
        });
        if (!changes.length) return;
        setData((d) => ({
          ...d,
          categories: d.categories.map((c) => {
            const ch = changes.find((x) => x.id === c.id);
            return ch ? { ...c, ...ch.patch } : c;
          }),
        }));
        await Promise.all(changes.map((ch) => store.updateCategory(ch.id, ch.patch))).catch(fail);
      },

      async setGroupOrder(order) {
        needTools();
        setData((d) => ({ ...d, settings: { ...d.settings, group_order: order } }));
        await store.saveSettings({ ...data.settings, group_order: order }).catch(fail);
      },

      async setPlan(p, categoryId, patch) {
        const ex = data.plans.find((x) => x.period === p && x.category_id === categoryId);
        await upsertPlans([{ period: p, category_id: categoryId, amount: ex?.amount ?? 0, paid: ex?.paid ?? false, ...patch }]);
      },

      async setPaid(p, ids, paid) {
        await upsertPlans(ids.map((id) => {
          const ex = data.plans.find((x) => x.period === p && x.category_id === id);
          return { period: p, category_id: id, amount: ex?.amount ?? 0, paid };
        }));
      },

      async copyPlans(from, to) {
        const src = data.plans.filter((x) => x.period === from && x.amount > 0);
        if (!src.length) return 0;
        await upsertPlans(src.map((x) => ({ period: to, category_id: x.category_id, amount: x.amount, paid: false })));
        return src.length;
      },

      async setHidden(p, hidden) {
        needTools();
        const info = periodInfo(p);
        await savePeriods([{ ...info, hidden_categories: hidden }]);
        // Прихована категорія не має плану в цьому періоді.
        const hid = new Set(hidden);
        await deletePlans(data.plans.filter((x) => x.period === p && hid.has(x.category_id)));
      },

      async removeFromPeriod(p, ids) {
        needTools();
        const info = periodInfo(p);
        const removed = data.plans.filter((x) => x.period === p && ids.includes(x.category_id));
        const before = info.hidden_categories;
        await savePeriods([{ ...info, hidden_categories: [...new Set([...before, ...ids])] }]);
        await deletePlans(removed);
        return async () => {
          await savePeriods([{ ...info, hidden_categories: before }]);
          await upsertPlans(removed.map(({ id: _id, ...r }) => { void _id; return r; }));
        };
      },

      async movePlans(ids, from, to, mode) {
        needTools();
        const src = data.plans.filter((x) => x.period === from && ids.includes(x.category_id));
        await upsertPlans(src.map((x) => ({ period: to, category_id: x.category_id, amount: x.amount, paid: mode === "move" ? x.paid : false })));
        const toInfo = periodInfo(to);
        const rows: PeriodInfo[] = [{ ...toInfo, hidden_categories: toInfo.hidden_categories.filter((h) => !ids.includes(h)) }];
        if (mode === "move") {
          const fromInfo = periodInfo(from);
          rows.push({ ...fromInfo, hidden_categories: [...new Set([...fromInfo.hidden_categories, ...ids])] });
        }
        await savePeriods(rows);
        if (mode === "move") await deletePlans(src);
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
        await savePeriods([{ ...periodInfo(p), expected_income: amount }]);
      },

      async addSubscription(row) {
        needTools();
        const sort = data.subscriptions.reduce((m, s) => Math.max(m, s.sort), 0) + 10;
        const n = await store.addSubscription({ ...row, sort }).catch(fail);
        setData((d) => ({ ...d, subscriptions: [...d.subscriptions, n] }));
      },

      async updateSubscription(id, patch) {
        needTools();
        setData((d) => ({ ...d, subscriptions: d.subscriptions.map((s) => (s.id === id ? { ...s, ...patch } : s)) }));
        await store.updateSubscription(id, patch).catch(fail);
      },

      async deleteSubscription(id) {
        needTools();
        setData((d) => ({ ...d, subscriptions: d.subscriptions.filter((s) => s.id !== id) }));
        await store.deleteSubscription(id).catch(fail);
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

    // Категорія прихована, якщо її сховали в кожному з вибраних періодів.
    const hiddenSets = periods.map((k) => new Set(infos.find((p) => p.key === k)?.hidden_categories ?? []));
    const hidden = (id: string) => hiddenSets.length > 0 && hiddenSets.every((s) => s.has(id));

    // Активні не приховані категорії плюс будь-які, по яких у періоді є план чи факт.
    const ids = new Set([
      ...activeCategories.filter((c) => !hidden(c.id)).map((c) => c.id),
      ...[...planBy.keys()].filter((k) => (planBy.get(k) ?? 0) > 0 || !hidden(k)),
      ...factBy.keys(),
    ]);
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
