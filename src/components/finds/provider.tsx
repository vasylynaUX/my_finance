"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useBudget } from "@/components/budget";
import { hostOf, siteKey, type Site } from "@/lib/finds";
import { createFindsStore, type NewSite } from "@/lib/finds-store";
import type { LinkPreview } from "@/lib/link-preview";

/** Назва й іконка, які вдалося взяти із сайту. Порожнє — сайт не віддав. */
export type SiteInfo = { title: string; icon: string };

/** Не відхиляється ніколи: без відповіді сайту запис просто лишається з адресою замість назви. */
export async function fetchSiteInfo(url: string): Promise<SiteInfo> {
  try {
    const r = await fetch(`/api/link-preview?url=${encodeURIComponent(url)}`);
    const d = (await r.json()) as Partial<LinkPreview>;
    // На головній сторінці заголовок часто рекламний («Купити одяг…»), тож там краща назва самого сайту.
    const home = new URL(url).pathname.length <= 1;
    return { title: (home && d.site) || d.title || d.site || "", icon: d.icon ?? "" };
  } catch { return { title: "", icon: "" }; }
}

type Ctx = {
  sites: Site[];
  ready: boolean;
  error: string | null;
  /** Уже збережений сайт з такою самою адресою. */
  existing: (url: string) => Site | undefined;
  /** info — назва й іконка ще завантажуються: допишуться самі, коли прийдуть. */
  add: (row: NewSite, info?: Promise<SiteInfo>) => Promise<void>;
  save: (id: string, patch: Partial<NewSite>) => Promise<void>;
  markOpened: (id: string) => void;
  remove: (site: Site) => Promise<void>;
};

const FindsCtx = createContext<Ctx | null>(null);

export function useFinds() {
  const c = useContext(FindsCtx);
  if (!c) throw new Error("useFinds outside provider");
  return c;
}

export function FindsProvider({ children }: { children: React.ReactNode }) {
  const store = useMemo(() => createFindsStore(), []);
  const { showToast } = useBudget();
  const [sites, setSites] = useState<Site[]>([]);
  const ref = useRef<Site[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const apply = useCallback((f: (s: Site[]) => Site[]) => { ref.current = f(ref.current); setSites(ref.current); }, []);

  useEffect(() => {
    let alive = true;
    store.load()
      .then((s) => { if (alive) { apply(() => s); setReady(true); } })
      .catch((e: Error) => { if (alive) { setError(e.message); setReady(true); } });
    return () => { alive = false; };
  }, [store, apply]);

  const value = useMemo<Ctx>(() => {
    const failed = (e: unknown) => showToast(`Не вдалося зберегти: ${(e as Error).message}`);

    // Зміна видна одразу; якщо база відмовила — повертаємо лише цей запис і кажемо про це.
    async function patch(id: string, p: Partial<Omit<Site, "id">>) {
      const before = ref.current.find((s) => s.id === id);
      if (!before) return;
      apply((s) => s.map((x) => (x.id === id ? { ...x, ...p } : x)));
      try { await store.update(id, p); } catch (e) {
        apply((s) => s.map((x) => (x.id === id ? before : x)));
        failed(e);
        throw e;
      }
    }
    async function drop(site: Site) {
      apply((s) => s.filter((x) => x.id !== site.id));
      try { await store.remove(site.id); } catch (e) { apply((s) => [site, ...s]); failed(e); throw e; }
    }

    return {
      sites, ready, error,
      existing: (url) => { const k = siteKey(url); return ref.current.find((s) => siteKey(s.url) === k); },
      async add(row, info) {
        let site: Site;
        try { site = await store.add(row); } catch (e) { failed(e); throw e; }
        apply((s) => [site, ...s]);
        showToast("Сайт збережено", { label: "Скасувати", run: () => { drop(site).then(() => showToast("Додавання скасовано"), () => {}); } });
        info?.then((got) => {
          // Поки сайт відповідав, запис могли змінити чи видалити.
          const now = ref.current.find((s) => s.id === site.id);
          if (!now) return;
          const p: Partial<Site> = {};
          if (got.title && now.title === hostOf(now.url)) p.title = got.title;
          if (got.icon && !now.icon_url) p.icon_url = got.icon;
          if (Object.keys(p).length) patch(site.id, p).catch(() => {});
        });
      },
      save: patch,
      markOpened(id) {
        if (ref.current.find((s) => s.id === id)?.opened_at === null) patch(id, { opened_at: new Date().toISOString() }).catch(() => {});
      },
      async remove(site) {
        await drop(site);
        showToast("Сайт видалено", {
          label: "Повернути",
          run: () => {
            apply((s) => [site, ...s]);
            store.restore(site).then(() => showToast("Сайт повернуто"), (e) => { apply((s) => s.filter((x) => x.id !== site.id)); failed(e); });
          },
        });
      },
    };
  }, [sites, ready, error, store, apply, showToast]);

  return <FindsCtx.Provider value={value}>{children}</FindsCtx.Provider>;
}
