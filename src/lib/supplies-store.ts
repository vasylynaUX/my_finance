"use client";

import { createClient } from "@/lib/supabase/client";
import { DEMO } from "@/lib/store";
import type { Pack, Supply } from "@/lib/supplies";

export type NewSupply = Omit<Supply, "id" | "created_at">;
export type NewPack = Omit<Pack, "id" | "created_at">;
export type SupplyData = { supplies: Supply[]; packs: Pack[] };

export interface SuppliesStore {
  load(): Promise<SupplyData>;
  addSupply(row: NewSupply): Promise<Supply>;
  updateSupply(id: string, patch: Partial<NewSupply>): Promise<void>;
  /** Разом з усіма упаковками. */
  removeSupply(id: string): Promise<void>;
  /** Повертає щойно видалену річ з усією історією. */
  restoreSupply(supply: Supply, packs: Pack[]): Promise<void>;
  addPack(row: NewPack): Promise<Pack>;
  updatePack(id: string, patch: Partial<NewPack>): Promise<void>;
  removePack(id: string): Promise<void>;
  restorePack(pack: Pack): Promise<void>;
}

export const SUPPLIES_NEED_MIGRATION =
  "базу для «Запасів» ще не створено. Відкрийте Supabase → SQL Editor і виконайте файл supabase/migrations/20261227000000_supplies.sql";

const SUPPLY = "id,name,size,price,tags,shelf_months,guess_days,spares,remind_days,category_id,paused,hint,created_at";
const PACK = "id,supply_id,label,opened_on,finished_on,price,created_at";
const PAGE = 1000;

const price = <T extends { price: unknown }>(x: T) => ({ ...x, price: x.price == null ? null : Number(x.price) });

function supabaseSupplies(): SuppliesStore {
  const sb = createClient();
  const check = <T,>(r: { data: T; error: { message: string } | null }) => {
    if (r.error) throw new Error(/does not exist|schema cache/i.test(r.error.message) ? SUPPLIES_NEED_MIGRATION : r.error.message);
    return r.data;
  };
  const all = async (table: string, cols: string) => {
    const out: unknown[] = [];
    for (;;) {
      const rows = (check(await sb.from(table).select(cols).order("created_at").order("id").range(out.length, out.length + PAGE - 1)) ?? []) as unknown[];
      out.push(...rows);
      if (rows.length < PAGE) return out;
    }
  };
  return {
    async load() {
      const [s, p] = await Promise.all([all("supplies", SUPPLY), all("supply_packs", PACK)]);
      return { supplies: (s as Supply[]).map(price), packs: (p as Pack[]).map(price) };
    },
    async addSupply(row) { return price(check(await sb.from("supplies").insert(row).select(SUPPLY).single()) as unknown as Supply); },
    async updateSupply(id, patch) { check(await sb.from("supplies").update(patch).eq("id", id)); },
    async removeSupply(id) { check(await sb.from("supplies").delete().eq("id", id)); },
    async restoreSupply(supply, packs) {
      check(await sb.from("supplies").insert(supply));
      if (packs.length) check(await sb.from("supply_packs").insert(packs));
    },
    async addPack(row) { return price(check(await sb.from("supply_packs").insert(row).select(PACK).single()) as unknown as Pack); },
    async updatePack(id, patch) { check(await sb.from("supply_packs").update(patch).eq("id", id)); },
    async removePack(id) { check(await sb.from("supply_packs").delete().eq("id", id)); },
    async restorePack(pack) { check(await sb.from("supply_packs").insert(pack)); },
  };
}

// Демо-режим: усе в localStorage цього браузера.
export const SUPPLIES_DEMO_KEY = "supplies-demo-v1";

function demoSupplies(): SuppliesStore {
  const read = (): SupplyData => {
    try { return JSON.parse(localStorage.getItem(SUPPLIES_DEMO_KEY) ?? "") as SupplyData; } catch { return { supplies: [], packs: [] }; }
  };
  const mut = (f: (d: SupplyData) => SupplyData) => localStorage.setItem(SUPPLIES_DEMO_KEY, JSON.stringify(f(read())));
  const born = () => ({ id: crypto.randomUUID(), created_at: new Date().toISOString() });
  return {
    async load() { return read(); },
    async addSupply(row) { const s = { ...row, ...born() }; mut((d) => ({ ...d, supplies: [...d.supplies, s] })); return s; },
    async updateSupply(id, patch) { mut((d) => ({ ...d, supplies: d.supplies.map((s) => (s.id === id ? { ...s, ...patch } : s)) })); },
    async removeSupply(id) { mut((d) => ({ supplies: d.supplies.filter((s) => s.id !== id), packs: d.packs.filter((p) => p.supply_id !== id) })); },
    async restoreSupply(supply, packs) { mut((d) => ({ supplies: [...d.supplies, supply], packs: [...d.packs, ...packs] })); },
    async addPack(row) { const p = { ...row, ...born() }; mut((d) => ({ ...d, packs: [...d.packs, p] })); return p; },
    async updatePack(id, patch) { mut((d) => ({ ...d, packs: d.packs.map((p) => (p.id === id ? { ...p, ...patch } : p)) })); },
    async removePack(id) { mut((d) => ({ ...d, packs: d.packs.filter((p) => p.id !== id) })); },
    async restorePack(pack) { mut((d) => ({ ...d, packs: [...d.packs, pack] })); },
  };
}

export const createSuppliesStore = (): SuppliesStore => (DEMO ? demoSupplies() : supabaseSupplies());
