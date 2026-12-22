"use client";

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createStore, type NewRow, type Rows, type Snapshot, type Table } from "@/lib/store";
import { groupHidden, includedIn, incomesToCarry, periodInfo, planOf, scheduleByPeriod, sortedCats, sortedGroups } from "@/lib/logic";
import { cleanRules, periodOf, periodRange, setRules, todayIso, withRule, type PeriodRule } from "@/lib/period";
import type { StarterItem } from "@/lib/starter";
import { PERMANENT, type Category, type Debt, type Group, type Income, type PeriodInfo, type Plan, type Subscription } from "@/lib/types";

export type MoveMode = "move" | "copy";
type PlanPatch = Partial<Pick<Plan, "amount" | "fact" | "paid">>;
type Toast = { msg: string; action: { label: string; run: () => void } | null; id: number };

export type ImportOptions = {
  from: string;
  to: string;
  amounts: boolean;
  composition: boolean;
  incomes: boolean;
  paid: boolean;
  replace: boolean;
};

export type DebtInput = {
  name: string;
  icon: string;
  total: number;
  payments: number;
  pay_day: number;
  payment: number;
  first_date: string;
};

type Ctx = Snapshot & {
  ready: boolean;
  error: string | null;
  period: string;
  setPeriod: (p: string) => void;
  today: string;
  groupsSorted: Group[];
  catsOf: (groupId: string, withArchived?: boolean) => Category[];
  groupOf: (cat: Category) => Group | undefined;
  debtGroup: Group | undefined;
  // Категорії
  addGroup: (row: { name: string; color: string; atStart: boolean }) => Promise<Group>;
  updateGroup: (id: string, patch: Partial<Pick<Group, "name" | "color">>) => Promise<void>;
  deleteGroup: (id: string) => Promise<void>;
  reorderGroups: (ids: string[]) => Promise<void>;
  // Витрати
  addCategory: (row: { name: string; group_id: string; icon: string; auto: boolean }) => Promise<Category>;
  updateCategory: (id: string, patch: Partial<Omit<Category, "id">>) => Promise<void>;
  archiveCategory: (id: string) => Promise<void>;
  reorderCategories: (order: { id: string; group_id: string }[]) => Promise<void>;
  /** Додає обраний стартовий набір і повертає id нових витрат. */
  addStarter: (items: StarterItem[]) => Promise<string[]>;
  /** Прибирає щойно доданий набір без сліду, щоб обрати знову. */
  undoStarter: (ids: string[]) => Promise<void>;
  // План
  setPlan: (period: string, categoryId: string, patch: PlanPatch) => Promise<void>;
  setPaid: (period: string, ids: string[], paid: boolean) => Promise<void>;
  setVisible: (period: string, visible: string[]) => Promise<void>;
  removeFromPeriod: (period: string, ids: string[]) => Promise<void>;
  /** Додає наявну витрату в план періоду. */
  addToPeriod: (period: string, categoryId: string, patch: PlanPatch) => Promise<void>;
  /** Прибирає категорії з «Плану», починаючи з цього періоду, або повертає їх. Витрати й суми не змінюються. */
  hideGroups: (period: string, groupIds: string[], hide: boolean) => Promise<void>;
  movePlans: (ids: string[], from: string, to: string, mode: MoveMode) => Promise<void>;
  importPlan: (o: ImportOptions) => Promise<void>;
  // Доходи
  addIncome: (row: Omit<Income, "id" | "sort" | "period">) => Promise<void>;
  updateIncome: (id: string, patch: Partial<Omit<Income, "id" | "period">>) => Promise<void>;
  deleteIncome: (id: string) => Promise<void>;
  carryIncomes: (period: string) => Promise<void>;
  /** Змінити, як ділити бюджет на періоди, починаючи з дати from (початку поточного чи наступного періоду). */
  setPeriodRule: (rule: PeriodRule, from: string) => Promise<void>;
  /** Почати заповнювати період: витрати з «кожного нового періоду», платежі за боргами, зарплата й аванс з минулого місяця. */
  startPeriod: (period: string) => Promise<void>;
  // Борги
  saveDebt: (categoryId: string | null, input: DebtInput) => Promise<void>;
  deleteDebt: (categoryId: string) => Promise<void>;
  // Підписки
  addSubscription: (row: Omit<Subscription, "id" | "sort">) => Promise<void>;
  updateSubscription: (id: string, patch: Partial<Omit<Subscription, "id">>) => Promise<void>;
  deleteSubscription: (id: string) => Promise<void>;
  signOut: () => Promise<void>;
  toast: Toast | null;
  showToast: (msg: string, action?: { label: string; run: () => void }) => void;
};

const BudgetCtx = createContext<Ctx | null>(null);

export function useBudget() {
  const c = useContext(BudgetCtx);
  if (!c) throw new Error("useBudget outside provider");
  return c;
}

const EMPTY: Snapshot = { groups: [], categories: [], plans: [], incomes: [], debts: [], periods: [], subscriptions: [], rules: [] };
const withoutId = <T extends { id: string }>(x: T): Omit<T, "id"> => { const { id: _i, ...r } = x; void _i; return r; };

export function BudgetProvider({ children }: { children: React.ReactNode }) {
  const store = useMemo(() => createStore(), []);
  const [data, setData] = useState<Snapshot>(EMPTY);
  const dataRef = useRef<Snapshot>(EMPTY);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [period, setPeriodState] = useState(() => periodOf(todayIso()));
  const [toast, setToast] = useState<Toast | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  /** Змінює стан і одразу оновлює ref, щоб наступна дія в тому ж обробнику бачила свіжі дані. */
  const apply = useCallback((f: (d: Snapshot) => Snapshot) => {
    dataRef.current = f(dataRef.current);
    setData(dataRef.current);
  }, []);

  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (async () => {
      let s = await store.load();
      // Шість постійних категорій є завжди. Якщо їх саме створила інша вкладка, база не дасть дубля — просто перечитуємо.
      const missing = PERMANENT.filter((p) => !s.groups.some((g) => g.tag === p.tag));
      if (missing.length) {
        try {
          const made = await store.insert("groups", missing.map((p) => ({
            name: p.name, color: p.color, tag: p.tag, sort: (PERMANENT.indexOf(p) + 1) * 10,
          })));
          s = { ...s, groups: [...s.groups, ...made] };
        } catch {
          s = await store.load();
        }
      }
      dataRef.current = s;
      setData(s);
      setPeriodState(periodOf(todayIso(), cleanRules(s.rules)));
      setReady(true);
    })().catch((e: Error) => { setError(e.message); setReady(true); });
  }, [store]);

  // Правила періодів читають усі розрахунки дат. Ставимо їх лише після того, як React застосував нові дані,
  // і одразу перемальовуємо: так сторінки, що ще гідратуються, бачать ті самі правила, що й сервер.
  const [rulesVer, setRulesVer] = useState(0);
  useLayoutEffect(() => {
    setRules(data.rules);
    // Навмисно: друга відмальовка з новими правилами після гідратації.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setRulesVer((v) => v + 1);
  }, [data.rules]);

  const showToast = useCallback((msg: string, action?: { label: string; run: () => void }) => {
    setToast({ msg, action: action ?? null, id: Date.now() });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 6000);
  }, []);

  const value = useMemo<Ctx>(() => {
    const D = () => dataRef.current;
    const fail = (e: unknown): never => {
      showToast(`Не вдалося зберегти: ${e instanceof Error ? e.message : "помилка"}`);
      throw e;
    };

    // ——— Загальні операції з оптимістичним оновленням ———
    const ins = async <T extends Table>(t: T, rows: NewRow<T>[]): Promise<Rows[T][]> => {
      const made = await store.insert(t, rows).catch(fail);
      apply((d) => ({ ...d, [t]: [...(d[t] as unknown as Rows[T][]), ...made] }));
      return made;
    };
    const upd = async <T extends Table>(t: T, id: string, patch: Partial<NewRow<T>>) => {
      apply((d) => ({ ...d, [t]: (d[t] as unknown as { id: string }[]).map((x) => (x.id === id ? { ...x, ...patch } : x)) }));
      await store.update(t, id, patch).catch(fail);
    };
    const del = async (t: Table, ids: string[]) => {
      if (!ids.length) return;
      apply((d) => ({ ...d, [t]: (d[t] as unknown as { id: string }[]).filter((x) => !ids.includes(x.id)) }));
      await store.remove(t, ids).catch(fail);
    };
    const upsertPlans = async (rows: (Omit<Plan, "id" | "fact" | "paid" | "amount"> & PlanPatch)[]) => {
      if (!rows.length) return;
      const full = rows.map((r) => {
        const ex = planOf(D(), r.period, r.category_id);
        return { period: r.period, category_id: r.category_id, amount: r.amount ?? ex?.amount ?? 0, fact: r.fact !== undefined ? r.fact : ex?.fact ?? null, paid: r.paid ?? ex?.paid ?? false };
      });
      // Спершу показуємо зміну, потім зберігаємо.
      apply((d) => ({
        ...d,
        plans: [
          ...d.plans.filter((x) => !full.some((s) => s.period === x.period && s.category_id === x.category_id)),
          ...full.map((f) => ({ ...f, id: planOf(d, f.period, f.category_id)?.id ?? `tmp-${f.period}-${f.category_id}` })),
        ],
      }));
      const saved = await store.upsertPlans(full).catch(fail);
      apply((d) => ({
        ...d,
        plans: [...d.plans.filter((x) => !saved.some((s) => s.period === x.period && s.category_id === x.category_id)), ...saved],
      }));
    };
    const deletePlans = async (ps: Plan[]) => del("plans", ps.map((p) => p.id).filter((id) => !id.startsWith("tmp-")));
    const savePeriod = async (row: PeriodInfo) => {
      apply((d) => ({ ...d, periods: [...d.periods.filter((x) => x.key !== row.key), row] }));
      await store.upsertPeriod(row).catch(fail);
    };

    /** Прибирає категорії з «Плану» або повертає їх: у цьому періоді й усіх наступних. */
    const setGroupsHidden = async (p: string, groupIds: string[], hide: boolean) => {
      if (!groupIds.length) return;
      const d = D();
      for (const info of [periodInfo(d, p), ...d.periods.filter((x) => x.key > p)]) {
        const rest = info.hidden_categories.filter((h) => !groupIds.includes(h));
        const next = hide ? [...rest, ...groupIds] : rest;
        if (next.length !== info.hidden_categories.length) await savePeriod({ ...info, hidden_categories: next });
      }
    };
    /** Нова витрата в прибраній категорії повертає її на «План». */
    const showGroupsOf = (p: string, categoryIds: string[]) => setGroupsHidden(p,
      [...new Set(D().categories.filter((c) => categoryIds.includes(c.id) && groupHidden(D(), c.group_id, p)).map((c) => c.group_id))], false);

    const groupsSorted = sortedGroups(data);
    const catsOf = (gid: string, withArchived = false) =>
      sortedCats(data.categories.filter((c) => c.group_id === gid && (withArchived || !c.archived)));
    const groupOf = (c: Category) => data.groups.find((g) => g.id === c.group_id);
    const debtGroup = data.groups.find((g) => g.tag === "debt");

    /** Оновлює рядки плану за графіком боргу: план = сума платежу; факт і «оплачено» лишаються. */
    const syncDebtPlans = async (debt: Debt, old?: Debt) => {
      // Платежі, що були до сьогодні, вважаються сплаченими раніше: у плани минулих періодів їх не додаємо.
      const now = periodOf(todayIso());
      const want = new Map([...scheduleByPeriod(debt)].filter(([p]) => p >= now));
      await upsertPlans([...want].map(([p, amount]) => ({ period: p, category_id: debt.category_id, amount })));
      if (old) {
        const stale = D().plans.filter((p) => p.category_id === debt.category_id && p.period >= now && !want.has(p.period) && p.fact == null && !p.paid);
        await deletePlans(stale);
      }
    };

    /** Зарплата й аванс, що надійшли місяць тому: очікувана сума = отримана тоді, дата — на місяць пізніше. */
    const carry = async (p: string) => {
        const d = D();
        const info = periodInfo(d, p);
        if (info.income_carried) return;
        if (d.incomes.some((i) => i.period === p && i.kind === "period")) {
          await savePeriod({ ...info, income_carried: true });
          return;
        }
        const prev = incomesToCarry(d, p);
        if (!prev.length) return;
        await savePeriod({ ...info, income_carried: true });
        await ins("incomes", prev.map(({ income: i, date }) => ({
          period: p, name: i.name, date, expected: i.received ?? i.expected, received: null, kind: "period" as const, sort: i.sort,
        })));
      };

    return {
      ...data, ready, error, period, today: todayIso(), toast, showToast,
      setPeriod: setPeriodState, groupsSorted, catsOf, groupOf, debtGroup,

      // ——— Категорії ———
      async addGroup({ name, color, atStart }) {
        const sorts = D().groups.map((g) => g.sort);
        const sort = atStart ? Math.min(0, ...sorts) - 10 : Math.max(0, ...sorts) + 10;
        const [g] = await ins("groups", [{ name, color, tag: null, sort }]);
        return g;
      },
      async updateGroup(id, patch) { await upd("groups", id, patch); },
      async deleteGroup(id) {
        const g = D().groups.find((x) => x.id === id);
        if (!g || g.tag) return;
        const active = D().categories.filter((c) => c.group_id === id && !c.archived);
        if (active.length) {
          showToast("Спершу перенесіть або видаліть витрати з цієї категорії");
          throw new Error("not empty");
        }
        // Архівні витрати лишаються в історії: переносимо їх у «Змінне».
        const fallback = D().groups.find((x) => x.tag === "variable");
        for (const c of D().categories.filter((c) => c.group_id === id)) {
          if (fallback) await upd("categories", c.id, { group_id: fallback.id });
        }
        await del("groups", [id]);
        showToast(`Категорію «${g.name}» видалено`);
      },
      async reorderGroups(ids) {
        const ch = ids.map((id, i) => ({ id, sort: (i + 1) * 10 })).filter((x) => D().groups.find((g) => g.id === x.id)?.sort !== x.sort);
        await Promise.all(ch.map((x) => upd("groups", x.id, { sort: x.sort })));
      },

      // ——— Витрати ———
      async addCategory({ name, group_id, icon, auto }) {
        const sort = Math.max(0, ...D().categories.filter((c) => c.group_id === group_id).map((c) => c.sort)) + 10;
        const [c] = await ins("categories", [{ name, group_id, icon, auto, sort, archived: false }]);
        return c;
      },
      async updateCategory(id, patch) { await upd("categories", id, patch); },
      async archiveCategory(id) {
        const c = D().categories.find((x) => x.id === id);
        if (!c) return;
        await upd("categories", id, { archived: true });
        showToast(`«${c.name}» видалено. В історії вона лишається`, {
          label: "Повернути", run: () => { upd("categories", id, { archived: false }).catch(() => {}); },
        });
      },
      async reorderCategories(order) {
        const ch: { id: string; patch: Partial<Category> }[] = [];
        const counters = new Map<string, number>();
        for (const o of order) {
          const k = (counters.get(o.group_id) ?? 0) + 10;
          counters.set(o.group_id, k);
          const c = D().categories.find((x) => x.id === o.id);
          if (c && (c.sort !== k || c.group_id !== o.group_id)) ch.push({ id: o.id, patch: { sort: k, group_id: o.group_id } });
        }
        await Promise.all(ch.map((x) => upd("categories", x.id, x.patch)));
      },
      async addStarter(items) {
        const byTag = new Map(D().groups.map((g) => [g.tag, g.id]));
        const made = await ins("categories", items.map((s, i) => ({
          name: s.name, icon: s.icon, group_id: byTag.get(s.tag)!, sort: (i + 1) * 10, archived: false, auto: true,
        })));
        return made.map((c) => c.id);
      },
      async undoStarter(ids) {
        await deletePlans(D().plans.filter((p) => ids.includes(p.category_id)));
        await del("categories", ids);
      },

      // ——— План ———
      async setPlan(p, categoryId, patch) { await upsertPlans([{ period: p, category_id: categoryId, ...patch }]); },
      async setPaid(p, ids, paid) { await upsertPlans(ids.map((id) => ({ period: p, category_id: id, paid }))); },

      async setVisible(p, visible) {
        const d = D();
        const all = d.categories.filter((c) => !c.archived);
        const vis = new Set(visible);
        const info = periodInfo(d, p);
        // Прибрана з «Плану» категорія повертається, якщо вибрали хоч одну її витрату; інакше її витрати не чіпаємо.
        const back = new Set(all.filter((c) => vis.has(c.id)).map((c) => c.group_id));
        const off = new Set(d.groups.filter((g) => info.hidden_categories.includes(g.id) && !back.has(g.id)).map((g) => g.id));
        const kept = new Set(all.filter((c) => off.has(c.group_id)).map((c) => c.id));
        const hidden = all.filter((c) => (kept.has(c.id) ? info.hidden_categories.includes(c.id) : !vis.has(c.id))).map((c) => c.id);
        await setGroupsHidden(p, d.groups.filter((g) => info.hidden_categories.includes(g.id) && back.has(g.id)).map((g) => g.id), false);
        await savePeriod({ ...info, started: true, hidden_categories: [...hidden, ...off] });
        // Витрата без «кожного нового періоду» з'являється в періоді через рядок плану.
        await upsertPlans(all.filter((c) => vis.has(c.id) && !c.auto && !planOf(D(), p, c.id)).map((c) => ({ period: p, category_id: c.id })));
        await deletePlans(D().plans.filter((x) => x.period === p && !vis.has(x.category_id) && !kept.has(x.category_id) && !x.fact && !x.amount && !x.paid));
      },

      async removeFromPeriod(p, ids) {
        const info = periodInfo(D(), p);
        const removed = D().plans.filter((x) => x.period === p && ids.includes(x.category_id));
        await savePeriod({ ...info, hidden_categories: [...new Set([...info.hidden_categories, ...ids])] });
        await deletePlans(removed);
        const word = ids.length === 1 ? "витрату" : `витрати: ${ids.length}`;
        showToast(`Прибрано з періоду ${word}`, {
          label: "Повернути",
          run: () => {
            (async () => {
              await savePeriod({ ...periodInfo(D(), p), hidden_categories: info.hidden_categories });
              await upsertPlans(removed.map(withoutId));
            })().catch(() => {});
          },
        });
      },

      async addToPeriod(p, categoryId, patch) {
        await showGroupsOf(p, [categoryId]);
        const info = periodInfo(D(), p);
        if (info.hidden_categories.includes(categoryId)) {
          await savePeriod({ ...info, hidden_categories: info.hidden_categories.filter((h) => h !== categoryId) });
        }
        await upsertPlans([{ period: p, category_id: categoryId, ...patch }]);
      },

      async hideGroups(p, groupIds, hide) {
        await setGroupsHidden(p, groupIds, hide);
        const names = D().groups.filter((g) => groupIds.includes(g.id)).map((g) => `«${g.name}»`).join(", ");
        if (hide) {
          showToast(`Прибрано з плану: ${names}`, { label: "Повернути", run: () => { setGroupsHidden(p, groupIds, false).catch(() => {}); } });
        } else showToast(`Знову в плані: ${names}`);
      },

      async movePlans(ids, from, to, mode) {
        if (from === to) return;
        const src = D().plans.filter((x) => x.period === from && ids.includes(x.category_id));
        await showGroupsOf(to, ids);
        const toInfo = periodInfo(D(), to);
        await savePeriod({ ...toInfo, hidden_categories: toInfo.hidden_categories.filter((h) => !ids.includes(h)) });
        await upsertPlans(ids.map((id) => {
          const s = src.find((x) => x.category_id === id);
          return mode === "move"
            ? { period: to, category_id: id, amount: s?.amount ?? 0, fact: s?.fact ?? null, paid: s?.paid ?? false }
            : { period: to, category_id: id, amount: s?.amount ?? 0 };
        }));
        if (mode === "move") {
          const fromInfo = periodInfo(D(), from);
          await savePeriod({ ...fromInfo, hidden_categories: [...new Set([...fromInfo.hidden_categories, ...ids])] });
          await deletePlans(src);
        }
      },

      async importPlan(o) {
        const d = D();
        await savePeriod({ ...periodInfo(d, o.to), started: true });
        const cats = d.categories.filter((c) => !c.archived);
        const srcVisible = cats.filter((c) => includedIn(d, c, o.from));
        if (o.composition) {
          const vis = new Set(srcVisible.map((c) => c.id));
          // Категорія, прибрана з «Плану» тут або там, не повертається через перенесення.
          const off = d.groups.filter((g) => groupHidden(d, g.id, o.from) || groupHidden(d, g.id, o.to)).map((g) => g.id);
          await savePeriod({ ...periodInfo(d, o.to), started: true, hidden_categories: [...cats.filter((c) => !vis.has(c.id)).map((c) => c.id), ...off] });
          await upsertPlans(srcVisible.filter((c) => !c.auto && !planOf(D(), o.to, c.id)).map((c) => ({ period: o.to, category_id: c.id })));
        }
        const rows: (Omit<Plan, "id" | "fact" | "paid" | "amount"> & PlanPatch)[] = [];
        for (const c of srcVisible) {
          const s = planOf(d, o.from, c.id);
          const t = planOf(D(), o.to, c.id);
          const r: Omit<Plan, "id" | "fact" | "paid" | "amount"> & PlanPatch = { period: o.to, category_id: c.id };
          if (o.amounts && s && s.amount > 0 && (o.replace || !t || !t.amount)) r.amount = s.amount;
          if (o.paid && s && (o.replace || !t?.paid)) r.paid = s.paid;
          if (r.amount !== undefined || r.paid !== undefined) rows.push(r);
        }
        await upsertPlans(rows);
        if (o.incomes) {
          const src = d.incomes.filter((i) => i.period === o.from && i.kind === "period");
          const existing = D().incomes.filter((i) => i.period === o.to && i.kind === "period");
          if (o.replace) await del("incomes", existing.filter((i) => i.received == null).map((i) => i.id));
          if (o.replace || !existing.length) {
            const start = periodRange(o.to).start;
            await ins("incomes", src.map((i) => ({
              period: o.to, name: i.name, date: start, expected: i.received ?? i.expected, received: null, kind: "period" as const, sort: i.sort,
            })));
          }
          await savePeriod({ ...periodInfo(D(), o.to), income_carried: true });
        }
      },

      // ——— Доходи ———
      async addIncome(row) {
        const sort = Math.max(0, ...D().incomes.map((i) => i.sort)) + 10;
        await ins("incomes", [{ ...row, period: periodOf(row.date), sort }]);
      },
      async updateIncome(id, patch) {
        await upd("incomes", id, patch.date ? { ...patch, period: periodOf(patch.date) } : patch);
      },
      async deleteIncome(id) {
        const i = D().incomes.find((x) => x.id === id);
        if (!i) return;
        await del("incomes", [id]);
        showToast(`Дохід «${i.name}» видалено`, {
          label: "Повернути", run: () => { ins("incomes", [withoutId(i)]).catch(() => {}); },
        });
      },
      async startPeriod(p) {
        await savePeriod({ ...periodInfo(D(), p), started: true });
        await carry(p);
      },
      carryIncomes: carry,

      async setPeriodRule(rule, from) {
        const rules = withRule(D().rules, rule, from);
        await store.saveRules(rules).catch(fail);
        setRules(rules);
        apply((d) => ({ ...d, rules }));
        // Дані з from і далі розкладаємо по нових періодах. Минулі періоди не змінюються.
        const d = D();
        const plans = d.plans.filter((x) => x.period >= from);
        const groups = new Map<string, Plan[]>();
        for (const x of plans) {
          const k = `${periodOf(x.period)}|${x.category_id}`;
          groups.set(k, [...(groups.get(k) ?? []), x]);
        }
        const merged: Omit<Plan, "id">[] = [];
        const stale: Plan[] = [];
        for (const [k, xs] of groups) {
          const to = k.split("|")[0];
          if (xs.length === 1 && xs[0].period === to) continue;
          const facts = xs.filter((x) => x.fact != null);
          merged.push({
            period: to, category_id: xs[0].category_id,
            amount: xs.reduce((s, x) => s + x.amount, 0),
            fact: facts.length ? facts.reduce((s, x) => s + (x.fact ?? 0), 0) : null,
            paid: xs.every((x) => x.paid),
          });
          stale.push(...xs.filter((x) => x.period !== to));
        }
        await deletePlans(stale);
        await upsertPlans(merged);

        const infos = d.periods.filter((x) => x.key >= from);
        const byKey = new Map<string, PeriodInfo[]>();
        for (const x of infos) byKey.set(periodOf(x.key), [...(byKey.get(periodOf(x.key)) ?? []), x]);
        const oldKeys = infos.filter((x) => periodOf(x.key) !== x.key).map((x) => x.key);
        if (oldKeys.length) {
          apply((dd) => ({ ...dd, periods: dd.periods.filter((x) => !oldKeys.includes(x.key)) }));
          await store.removePeriods(oldKeys).catch(fail);
        }
        for (const [key, xs] of byKey) {
          if (xs.length === 1 && xs[0].key === key) continue;
          await savePeriod({
            key,
            started: xs.some((x) => x.started),
            income_carried: xs.some((x) => x.income_carried),
            // Прихованим лишається лише те, що було приховане в усіх об'єднаних періодах.
            hidden_categories: xs.slice(1).reduce((acc, x) => acc.filter((h) => x.hidden_categories.includes(h)), xs[0].hidden_categories),
          });
        }

        for (const i of D().incomes.filter((x) => x.date >= from)) {
          const p = periodOf(i.date);
          if (p !== i.period) await upd("incomes", i.id, { period: p });
        }
        // Платежі за боргами — за новим поділом.
        for (const debt of D().debts) await syncDebtPlans(debt, debt);
        setPeriodState((p) => periodOf(p));
      },

      // ——— Борги ———
      async saveDebt(categoryId, input) {
        const g = D().groups.find((x) => x.tag === "debt");
        if (!g) return;
        let catId = categoryId;
        if (catId) {
          const c = D().categories.find((x) => x.id === catId)!;
          const patch: Partial<Category> = { auto: false };
          if (input.name !== c.name) patch.name = input.name;
          if (input.icon && input.icon !== c.icon) patch.icon = input.icon;
          await upd("categories", catId, patch);
        } else {
          const sort = Math.max(0, ...D().categories.filter((c) => c.group_id === g.id).map((c) => c.sort)) + 10;
          const [c] = await ins("categories", [{ name: input.name, group_id: g.id, icon: input.icon || "card", auto: false, sort, archived: false }]);
          catId = c.id;
        }
        const fields = { total: input.total, payments: input.payments, pay_day: input.pay_day, payment: input.payment, first_date: input.first_date };
        const old = D().debts.find((x) => x.category_id === catId);
        if (old) {
          await upd("debts", old.id, fields);
          await syncDebtPlans({ ...old, ...fields }, old);
        } else {
          const [debt] = await ins("debts", [{ category_id: catId!, ...fields }]);
          await showGroupsOf(period, [catId!]);
          await syncDebtPlans(debt);
        }
      },
      async deleteDebt(categoryId) {
        const debt = D().debts.find((x) => x.category_id === categoryId);
        if (debt) await del("debts", [debt.id]);
        // Майбутні платежі без факту прибираємо; історія сплат лишається.
        await deletePlans(D().plans.filter((p) => p.category_id === categoryId && p.fact == null && !p.paid));
        await upd("categories", categoryId, { archived: true });
        showToast("Борг видалено. Сплачені платежі лишаються в історії");
      },

      // ——— Підписки ———
      async addSubscription(row) {
        const sort = Math.max(0, ...D().subscriptions.map((s) => s.sort)) + 10;
        await ins("subscriptions", [{ ...row, sort }]);
      },
      async updateSubscription(id, patch) { await upd("subscriptions", id, patch); },
      async deleteSubscription(id) { await del("subscriptions", [id]); },

      async signOut() {
        await store.signOut();
        window.location.assign(new URL("/login", window.location.origin).href);
      },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, ready, error, period, store, toast, showToast, apply, rulesVer]);

  return <BudgetCtx.Provider value={value}>{children}</BudgetCtx.Provider>;
}
