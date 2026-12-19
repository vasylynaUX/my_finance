"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useBudget } from "@/components/budget";
import { compressImage } from "@/lib/goals-store";
import { newShareToken, type Wish, type WishGroup } from "@/lib/wishlist";
import { createWishStore, type NewWish, type WishSnapshot } from "@/lib/wishlist-store";

type Ctx = WishSnapshot & {
  ready: boolean;
  error: string | null;
  addGroup: (name: string) => Promise<WishGroup>;
  renameGroup: (id: string, name: string) => Promise<void>;
  setSurprise: (id: string, on: boolean) => Promise<void>;
  setShared: (id: string, on: boolean) => Promise<void>;
  /** Нове посилання: старе перестає працювати. */
  newLink: (id: string) => Promise<void>;
  /** Видаляє групу й бажання, які були лише в ній. */
  removeGroup: (id: string) => Promise<void>;
  saveWish: (id: string | null, row: Omit<NewWish, "sort" | "received_at">, groupIds: string[]) => Promise<Wish>;
  setReceived: (id: string, on: boolean) => Promise<void>;
  removeWish: (id: string) => Promise<void>;
  uploadImage: (file: File) => Promise<string>;
};

const WishCtx = createContext<Ctx | null>(null);

export function useWishes() {
  const c = useContext(WishCtx);
  if (!c) throw new Error("useWishes outside provider");
  return c;
}

const EMPTY: WishSnapshot = { groups: [], wishes: [], links: [], reserved: [] };
const nextSort = (xs: { sort: number }[]) => Math.max(0, ...xs.map((x) => x.sort)) + 10;

export function WishProvider({ children }: { children: React.ReactNode }) {
  const store = useMemo(() => createWishStore(), []);
  const { showToast } = useBudget();
  const [data, setData] = useState<WishSnapshot>(EMPTY);
  const ref = useRef<WishSnapshot>(EMPTY);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const apply = useCallback((f: (d: WishSnapshot) => WishSnapshot) => {
    ref.current = f(ref.current);
    setData(ref.current);
  }, []);

  useEffect(() => {
    let alive = true;
    store.load().then((s) => {
      if (!alive) return;
      ref.current = s;
      setData(s);
      setReady(true);
    }).catch((e: Error) => { if (alive) { setError(e.message); setReady(true); } });
    return () => { alive = false; };
  }, [store]);

  const value = useMemo<Ctx>(() => {
    const D = () => ref.current;
    // Зміни показуються одразу; якщо база відмовила — повертаємо як було і кажемо про це.
    async function guard<T>(undo: WishSnapshot, work: () => Promise<T>): Promise<T> {
      try { return await work(); } catch (e) {
        ref.current = undo; setData(undo);
        showToast(`Не вдалося зберегти: ${(e as Error).message}`);
        throw e;
      }
    }
    async function patchGroup(id: string, patch: Partial<WishGroup>) {
      const before = D();
      apply((d) => ({ ...d, groups: d.groups.map((g) => (g.id === id ? { ...g, ...patch } : g)) }));
      await guard(before, () => store.updateGroup(id, patch));
    }
    // Які броні бачить власниця, вирішує база (сюрприз ховає їх) — після зміни сюрпризу перечитуємо.
    async function refreshReserved() {
      try { const s = await store.load(); apply((d) => ({ ...d, reserved: s.reserved })); } catch {}
    }

    return {
      ...data, ready, error,
      async addGroup(name) {
        const g = await guard(D(), () => store.addGroup({ name, surprise: false, shared: true, sort: nextSort(D().groups), share_token: newShareToken() }));
        apply((d) => ({ ...d, groups: [...d.groups, g] }));
        return g;
      },
      renameGroup: (id, name) => patchGroup(id, { name }),
      async setSurprise(id, on) { await patchGroup(id, { surprise: on }); await refreshReserved(); },
      setShared: (id, on) => patchGroup(id, { shared: on }),
      newLink: (id) => patchGroup(id, { share_token: newShareToken() }),
      async removeGroup(id) {
        const before = D();
        const inGroup = before.links.filter((l) => l.group_id === id).map((l) => l.wish_id);
        const orphans = inGroup.filter((w) => !before.links.some((l) => l.wish_id === w && l.group_id !== id));
        apply((d) => ({
          ...d,
          groups: d.groups.filter((g) => g.id !== id),
          wishes: d.wishes.filter((w) => !orphans.includes(w.id)),
          links: d.links.filter((l) => l.group_id !== id),
        }));
        await guard(before, async () => { await store.removeWishes(orphans); await store.removeGroups([id]); });
      },
      async saveWish(id, row, groupIds) {
        const before = D();
        if (id) {
          const old = before.wishes.find((w) => w.id === id)!;
          const next: Wish = { ...old, ...row };
          apply((d) => ({
            ...d,
            wishes: d.wishes.map((w) => (w.id === id ? next : w)),
            links: [...d.links.filter((l) => l.wish_id !== id), ...groupIds.map((group_id) => ({ wish_id: id, group_id }))],
          }));
          await guard(before, async () => { await store.updateWish(id, row); await store.setLinks(id, groupIds); });
          // Бажання могло потрапити в групу з сюрпризом або вийти з неї.
          if (before.reserved.includes(id) || groupIds.some((g) => before.groups.find((x) => x.id === g)?.surprise)) await refreshReserved();
          return next;
        }
        const w = await guard(before, () => store.addWish({ ...row, received_at: null, sort: nextSort(before.wishes) }));
        apply((d) => ({ ...d, wishes: [...d.wishes, w] }));
        try { await store.setLinks(w.id, groupIds); } catch (e) {
          showToast(`Бажання збережено, але не додано до груп: ${(e as Error).message}`);
          throw e;
        }
        apply((d) => ({ ...d, links: [...d.links, ...groupIds.map((group_id) => ({ wish_id: w.id, group_id }))] }));
        return w;
      },
      async setReceived(id, on) {
        const before = D();
        const received_at = on ? new Date().toISOString() : null;
        apply((d) => ({ ...d, wishes: d.wishes.map((w) => (w.id === id ? { ...w, received_at } : w)) }));
        await guard(before, () => store.updateWish(id, { received_at }));
      },
      async removeWish(id) {
        const before = D();
        apply((d) => ({ ...d, wishes: d.wishes.filter((w) => w.id !== id), links: d.links.filter((l) => l.wish_id !== id), reserved: d.reserved.filter((r) => r !== id) }));
        await guard(before, () => store.removeWishes([id]));
      },
      async uploadImage(file) {
        const blob = await compressImage(file);
        return store.uploadImage(blob);
      },
    };
  }, [data, ready, error, store, apply, showToast]);

  return <WishCtx.Provider value={value}>{children}</WishCtx.Provider>;
}
