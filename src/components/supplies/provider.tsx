"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useBudget } from "@/components/budget";
import { supplyState, type Hint, type Pack, type Supply, type SupplyState } from "@/lib/supplies";
import { createSuppliesStore, type NewPack, type NewSupply, type SupplyData } from "@/lib/supplies-store";

export type AfterFinish = "open" | "remind" | "pause";

type Ctx = {
  states: SupplyState[];
  ready: boolean;
  error: string | null;
  /** first — перша упаковка; null — ще не відкрито. */
  add: (row: NewSupply, first: Omit<NewPack, "supply_id"> | null) => Promise<void>;
  save: (id: string, patch: Partial<NewSupply>) => Promise<void>;
  remove: (id: string) => Promise<void>;
  /** Відкриває ще одну упаковку: запасну, якщо вона є. */
  openPack: (supplyId: string, row: Omit<NewPack, "supply_id" | "finished_on">) => Promise<void>;
  savePack: (id: string, patch: Partial<NewPack>) => Promise<void>;
  removePack: (id: string) => Promise<void>;
  /** next — коли відкрито нову, якщо after === "open". */
  finish: (packId: string, on: string, after: AfterFinish, next: string) => Promise<void>;
  setHint: (id: string, hint: Hint | null) => Promise<void>;
};

const SuppliesCtx = createContext<Ctx | null>(null);

export function useSupplies() {
  const c = useContext(SuppliesCtx);
  if (!c) throw new Error("useSupplies outside provider");
  return c;
}

export function SuppliesProvider({ children }: { children: React.ReactNode }) {
  const store = useMemo(() => createSuppliesStore(), []);
  const { showToast, today } = useBudget();
  const [data, setData] = useState<SupplyData>({ supplies: [], packs: [] });
  const ref = useRef(data);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const apply = useCallback((f: (d: SupplyData) => SupplyData) => { ref.current = f(ref.current); setData(ref.current); }, []);

  useEffect(() => {
    let alive = true;
    store.load()
      .then((d) => { if (alive) { apply(() => d); setReady(true); } })
      .catch((e: Error) => { if (alive) { setError(e.message); setReady(true); } });
    return () => { alive = false; };
  }, [store, apply]);

  const value = useMemo<Ctx>(() => {
    const failed = (e: unknown): never => { showToast(`Не вдалося зберегти: ${(e as Error).message}`); throw e; };
    const quiet = () => {};

    // Зміна видна одразу; якщо база відмовила — повертаємо лише цей запис і кажемо про це.
    async function patchSupply(id: string, p: Partial<Supply>) {
      const before = ref.current.supplies.find((s) => s.id === id);
      if (!before) return;
      const put = (x: Partial<Supply>) => apply((d) => ({ ...d, supplies: d.supplies.map((s) => (s.id === id ? { ...s, ...x } : s)) }));
      put(p);
      await store.updateSupply(id, p).catch((e) => { put(before); failed(e); });
    }
    async function patchPack(id: string, p: Partial<Pack>) {
      const before = ref.current.packs.find((x) => x.id === id);
      if (!before) return;
      const put = (y: Partial<Pack>) => apply((d) => ({ ...d, packs: d.packs.map((x) => (x.id === id ? { ...x, ...y } : x)) }));
      put(p);
      await store.updatePack(id, p).catch((e) => { put(before); failed(e); });
    }
    async function insertPack(row: NewPack): Promise<Pack> {
      const p = await store.addPack(row).catch(failed);
      apply((d) => ({ ...d, packs: [...d.packs, p] }));
      return p;
    }
    async function dropPack(pack: Pack) {
      apply((d) => ({ ...d, packs: d.packs.filter((x) => x.id !== pack.id) }));
      await store.removePack(pack.id).catch((e) => { apply((d) => ({ ...d, packs: [...d.packs, pack] })); failed(e); });
    }
    async function dropSupply(id: string) {
      const supply = ref.current.supplies.find((s) => s.id === id);
      if (!supply) return null;
      const packs = ref.current.packs.filter((p) => p.supply_id === id);
      const back = () => apply((d) => ({ supplies: [...d.supplies, supply], packs: [...d.packs, ...packs] }));
      apply((d) => ({ supplies: d.supplies.filter((s) => s.id !== id), packs: d.packs.filter((p) => p.supply_id !== id) }));
      await store.removeSupply(id).catch((e) => { back(); failed(e); });
      return { supply, packs, back };
    }
    /** Відкриває упаковку й оновлює річ: мінус запасна, остання ціна, знову купую. Повертає, як скасувати. */
    async function open(supplyId: string, row: Omit<NewPack, "supply_id" | "finished_on">) {
      const s = ref.current.supplies.find((x) => x.id === supplyId);
      if (!s) return async () => {};
      const pack = await insertPack({ ...row, supply_id: supplyId, finished_on: null });
      const before = { spares: s.spares, price: s.price, paused: s.paused };
      const after = { spares: Math.max(0, s.spares - 1), price: row.price ?? s.price, paused: false };
      const changed = after.spares !== before.spares || after.price !== before.price || before.paused;
      if (changed) await patchSupply(supplyId, after);
      return async () => { await dropPack(pack); if (changed) await patchSupply(supplyId, before); };
    }

    return {
      states: data.supplies.map((s) => supplyState(s, data.packs, today)),
      ready, error,
      async add(row, first) {
        const s = await store.addSupply(row).catch(failed);
        let packs: Pack[] = [];
        if (first) {
          // Без упаковки річ була б неповною: якщо вона не збереглась, прибираємо й річ.
          try { packs = [await store.addPack({ ...first, supply_id: s.id })]; } catch (e) { await store.removeSupply(s.id).catch(quiet); failed(e); }
        }
        apply((d) => ({ supplies: [...d.supplies, s], packs: [...d.packs, ...packs] }));
        showToast(`Додано: ${s.name}`, { label: "Скасувати", run: () => { dropSupply(s.id).then(() => showToast("Додавання скасовано"), quiet); } });
      },
      save: patchSupply,
      async remove(id) {
        const gone = await dropSupply(id);
        if (!gone) return;
        showToast(`Видалено: ${gone.supply.name}`, {
          label: "Повернути",
          run: () => { store.restoreSupply(gone.supply, gone.packs).then(() => { gone.back(); showToast("Річ повернуто"); }, failed).catch(quiet); },
        });
      },
      async openPack(supplyId, row) {
        const undo = await open(supplyId, row);
        showToast("Нову упаковку відкрито", { label: "Скасувати", run: () => { undo().catch(quiet); } });
      },
      savePack: patchPack,
      async removePack(id) {
        const pack = ref.current.packs.find((p) => p.id === id);
        if (!pack) return;
        await dropPack(pack);
        showToast("Упаковку видалено", {
          label: "Повернути",
          run: () => { store.restorePack(pack).then(() => { apply((d) => ({ ...d, packs: [...d.packs, pack] })); }, failed).catch(quiet); },
        });
      },
      async finish(packId, on, after, next) {
        const pack = ref.current.packs.find((p) => p.id === packId);
        const s = ref.current.supplies.find((x) => x.id === pack?.supply_id);
        if (!pack || !s) return;
        await patchPack(packId, { finished_on: on });
        let undoNext = async () => {};
        try {
          if (after === "open") undoNext = await open(s.id, { label: pack.label, opened_on: next, price: s.price });
          else if (s.paused !== (after === "pause")) {
            await patchSupply(s.id, { paused: after === "pause" });
            undoNext = () => patchSupply(s.id, { paused: s.paused });
          }
        } catch (e) { await patchPack(packId, { finished_on: null }).catch(quiet); throw e; }
        showToast(after === "open" ? "Записано, нову упаковку відкрито" : "Записано", {
          label: "Скасувати",
          run: () => { (async () => { await undoNext(); await patchPack(packId, { finished_on: null }); })().catch(quiet); },
        });
      },
      setHint: (id, hint) => patchSupply(id, { hint }),
    };
  }, [data, ready, error, store, apply, showToast, today]);

  return <SuppliesCtx.Provider value={value}>{children}</SuppliesCtx.Provider>;
}
