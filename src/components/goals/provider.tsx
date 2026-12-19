"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useBudget } from "@/components/budget";
import { compressImage, createGoalsStore, type GNew, type GoalsSnapshot, type GRows, type GTable } from "@/lib/goals-store";
import { sortByOrder, type Goal, type Habit, type MandalaCell, type MoodItem, type Priority } from "@/lib/goals";

type Ctx = GoalsSnapshot & {
  ready: boolean;
  error: string | null;
  urls: Record<string, string>;
  setWord: (year: number, word: string) => Promise<void>;
  // Мудборд
  addText: (year: number, row?: Partial<GNew<"mood">>) => Promise<MoodItem>;
  addPhotos: (year: number, files: File[]) => Promise<void>;
  updateMood: (id: string, patch: Partial<GNew<"mood">>) => Promise<void>;
  removeMood: (id: string) => Promise<void>;
  reorderMood: (ids: string[]) => Promise<void>;
  // Списки цілей
  addList: (year: number, name: string) => Promise<string>;
  renameList: (id: string, name: string) => Promise<void>;
  removeList: (id: string) => Promise<void>;
  addGoal: (row: Pick<Goal, "list_id" | "title" | "priority"> & Partial<GNew<"goals">>) => Promise<Goal>;
  updateGoal: (id: string, patch: Partial<GNew<"goals">>) => Promise<void>;
  removeGoal: (id: string) => Promise<void>;
  /** Новий порядок і пріоритети після перетягування. */
  reorderGoals: (items: { id: string; priority: Priority }[]) => Promise<void>;
  // Мандала
  setCell: (row: MandalaCell) => Promise<void>;
  // Звички
  addHabit: (row: Omit<GNew<"habits">, "sort">) => Promise<void>;
  updateHabit: (id: string, patch: Partial<GNew<"habits">>) => Promise<void>;
  removeHabit: (id: string) => Promise<void>;
  toggleCheck: (habitId: string, day: string) => Promise<void>;
};

const GoalsCtx = createContext<Ctx | null>(null);

export function useGoals() {
  const c = useContext(GoalsCtx);
  if (!c) throw new Error("useGoals outside provider");
  return c;
}

const EMPTY: GoalsSnapshot = { years: [], mood: [], lists: [], goals: [], mandala: [], habits: [], checks: [] };
const strip = <T extends { id: string }>(x: T): Omit<T, "id"> => { const { id: _i, ...r } = x; void _i; return r; };
const nextSort = (xs: { sort: number }[]) => Math.max(0, ...xs.map((x) => x.sort)) + 10;

export function GoalsProvider({ children }: { children: React.ReactNode }) {
  const store = useMemo(() => createGoalsStore(), []);
  const { showToast } = useBudget();
  const [data, setData] = useState<GoalsSnapshot>(EMPTY);
  const ref = useRef<GoalsSnapshot>(EMPTY);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [urls, setUrls] = useState<Record<string, string>>({});

  const apply = useCallback((f: (d: GoalsSnapshot) => GoalsSnapshot) => {
    ref.current = f(ref.current);
    setData(ref.current);
  }, []);

  const loadUrls = useCallback(async (paths: string[]) => {
    const need = paths.filter((p) => p);
    if (!need.length) return;
    try {
      const got = await store.imageUrls(need);
      setUrls((u) => ({ ...u, ...got }));
    } catch {}
  }, [store]);

  useEffect(() => {
    let alive = true;
    store.load().then((s) => {
      if (!alive) return;
      ref.current = s;
      setData(s);
      setReady(true);
      loadUrls(s.mood.map((m) => m.image_path));
    }).catch((e: Error) => { if (alive) { setError(e.message); setReady(true); } });
    return () => { alive = false; };
  }, [store, loadUrls]);

  const value = useMemo<Ctx>(() => {
    const D = () => ref.current;
    // Зміни показуються одразу; якщо база відмовила — повертаємо як було і кажемо про це.
    async function guard<T>(undo: GoalsSnapshot, work: () => Promise<T>): Promise<T> {
      try { return await work(); } catch (e) {
        ref.current = undo; setData(undo);
        showToast(`Не вдалося зберегти: ${(e as Error).message}`);
        throw e;
      }
    }
    async function ins<T extends GTable>(t: T, rows: GNew<T>[]) {
      const made = await store.insert(t, rows);
      apply((d) => ({ ...d, [t]: [...(d[t] as unknown as GRows[T][]), ...made] }));
      return made;
    }
    async function upd<T extends GTable>(t: T, id: string, patch: Partial<GNew<T>>) {
      const before = D();
      apply((d) => ({ ...d, [t]: (d[t] as unknown as { id: string }[]).map((x) => (x.id === id ? { ...x, ...patch } : x)) }));
      await guard(before, () => store.update(t, id, patch));
    }
    async function del(t: GTable, ids: string[]) {
      const before = D();
      apply((d) => ({ ...d, [t]: (d[t] as unknown as { id: string }[]).filter((x) => !ids.includes(x.id)) }));
      await guard(before, () => store.remove(t, ids));
    }

    return {
      ...data, ready, error, urls,
      async setWord(year, word) {
        const before = D();
        apply((d) => ({ ...d, years: [...d.years.filter((y) => y.year !== year), { year, word }] }));
        await guard(before, () => store.setYear({ year, word }));
      },

      async addText(year, row) {
        const [m] = await ins("mood", [{ year, kind: "text", text: "", label: "", style: "plain", image_path: "", w: 1, h: 1, ...row, sort: nextSort(D().mood.filter((x) => x.year === year)) }]);
        return m;
      },
      async addPhotos(year, files) {
        for (const f of files) {
          if (!f.type.startsWith("image/")) { showToast(`«${f.name}» — не фото`); continue; }
          try {
            const path = await store.uploadImage(await compressImage(f));
            await loadUrls([path]);
            await ins("mood", [{ year, kind: "photo", text: "", label: "", style: "plain", image_path: path, w: 1, h: 1, sort: nextSort(D().mood.filter((x) => x.year === year)) }]);
          } catch (e) { showToast(`Фото не додано: ${(e as Error).message}`); }
        }
      },
      updateMood: (id, patch) => upd("mood", id, patch),
      async removeMood(id) {
        const m = D().mood.find((x) => x.id === id);
        if (!m) return;
        await del("mood", [id]);
        // Фото з мудборду видаляється одразу, а напис можна повернути.
        if (m.image_path) store.removeImage(m.image_path).catch(() => {});
        if (m.kind === "text") {
          showToast("Напис видалено", { label: "Повернути", run: () => { ins("mood", [strip(m)]).catch(() => {}); } });
        } else showToast("Фото видалено");
      },
      async reorderMood(ids) {
        const before = D();
        const sorts = new Map(ids.map((id, i) => [id, (i + 1) * 10]));
        apply((d) => ({ ...d, mood: d.mood.map((m) => (sorts.has(m.id) ? { ...m, sort: sorts.get(m.id)! } : m)) }));
        await guard(before, () => Promise.all(ids.map((id) => store.update("mood", id, { sort: sorts.get(id)! }))));
      },

      async addList(year, name) {
        const [l] = await ins("lists", [{ year, name, sort: nextSort(D().lists.filter((x) => x.year === year)) }]);
        return l.id;
      },
      renameList: (id, name) => upd("lists", id, { name }),
      async removeList(id) {
        const before = D();
        apply((d) => ({ ...d, goals: d.goals.filter((g) => g.list_id !== id) }));
        try { await del("lists", [id]); } catch { ref.current = before; setData(before); }
      },
      async addGoal(row) {
        const same = D().goals.filter((g) => g.list_id === row.list_id && g.priority === row.priority);
        const [g] = await ins("goals", [{ note: "", due: null, amount: null, category_id: null, done_at: null, ...row, sort: nextSort(same) }]);
        return g;
      },
      updateGoal: (id, patch) => upd("goals", id, patch),
      async removeGoal(id) {
        const g = D().goals.find((x) => x.id === id);
        if (!g) return;
        await del("goals", [id]);
        showToast(`«${g.title}» видалено`, { label: "Повернути", run: () => { ins("goals", [strip(g)]).catch(() => {}); } });
      },
      async reorderGoals(items) {
        const before = D();
        const next = new Map(items.map((x, i) => [x.id, { priority: x.priority, sort: (i + 1) * 10 }]));
        const changed = D().goals.filter((g) => { const n = next.get(g.id); return n && (n.sort !== g.sort || n.priority !== g.priority); });
        apply((d) => ({ ...d, goals: d.goals.map((g) => (next.has(g.id) ? { ...g, ...next.get(g.id)! } : g)) }));
        await guard(before, () => Promise.all(changed.map((g) => store.update("goals", g.id, next.get(g.id)!))));
      },

      async setCell(row) {
        const before = D();
        apply((d) => ({
          ...d,
          mandala: [...d.mandala.filter((c) => !(c.year === row.year && c.block === row.block && c.cell === row.cell)), ...(row.text.trim() || row.done ? [row] : [])],
        }));
        await guard(before, () => store.setCell(row));
      },

      async addHabit(row) { await ins("habits", [{ ...row, sort: nextSort(D().habits) }]); },
      updateHabit: (id, patch) => upd("habits", id, patch),
      async removeHabit(id) {
        const h = D().habits.find((x) => x.id === id);
        await del("habits", [id]);
        apply((d) => ({ ...d, checks: d.checks.filter((c) => c.habit_id !== id) }));
        if (h) showToast(`Звичку «${h.name}» видалено`);
      },
      async toggleCheck(habitId, day) {
        const on = !D().checks.some((c) => c.habit_id === habitId && c.day === day);
        const before = D();
        apply((d) => ({ ...d, checks: on ? [...d.checks, { habit_id: habitId, day }] : d.checks.filter((c) => !(c.habit_id === habitId && c.day === day)) }));
        await guard(before, () => store.setCheck({ habit_id: habitId, day }, on));
      },
    };
  }, [data, ready, error, urls, store, apply, showToast, loadUrls]);

  return <GoalsCtx.Provider value={value}>{children}</GoalsCtx.Provider>;
}

export const habitsSorted = (hs: Habit[]) => sortByOrder(hs);
