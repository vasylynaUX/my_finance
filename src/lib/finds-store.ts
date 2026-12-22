"use client";

import { createClient } from "@/lib/supabase/client";
import { DEMO } from "@/lib/store";
import type { Site } from "@/lib/finds";

export type NewSite = Pick<Site, "url" | "title" | "icon_url" | "note" | "tags">;

export interface FindsStore {
  load(): Promise<Site[]>;
  add(row: NewSite): Promise<Site>;
  update(id: string, patch: Partial<Omit<Site, "id">>): Promise<void>;
  remove(id: string): Promise<void>;
  /** Повертає щойно видалений сайт таким, яким він був. */
  restore(site: Site): Promise<void>;
}

export const FINDS_NEED_MIGRATION =
  "базу для «Знахідок» ще не створено. Відкрийте Supabase → SQL Editor і виконайте файл supabase/migrations/20261226000000_finds.sql";

const COLS = "id,url,title,icon_url,note,tags,opened_at,created_at";
const PAGE = 1000;

function supabaseFinds(): FindsStore {
  const sb = createClient();
  const check = <T,>(r: { data: T; error: { message: string } | null }) => {
    if (r.error) throw new Error(/does not exist|schema cache|relation/i.test(r.error.message) ? FINDS_NEED_MIGRATION : r.error.message);
    return r.data;
  };
  return {
    async load() {
      const out: Site[] = [];
      for (;;) {
        const rows = (check(await sb.from("saved_sites").select(COLS).order("created_at", { ascending: false }).order("id").range(out.length, out.length + PAGE - 1)) ?? []) as Site[];
        out.push(...rows);
        if (rows.length < PAGE) return out;
      }
    },
    async add(row) { return check(await sb.from("saved_sites").insert(row).select(COLS).single()) as Site; },
    async update(id, patch) { check(await sb.from("saved_sites").update(patch).eq("id", id)); },
    async remove(id) { check(await sb.from("saved_sites").delete().eq("id", id)); },
    async restore(site) { check(await sb.from("saved_sites").insert(site)); },
  };
}

// Демо-режим: усе в localStorage цього браузера.
export const FINDS_DEMO_KEY = "finds-demo-v1";

function demoFinds(): FindsStore {
  const read = (): Site[] => { try { return JSON.parse(localStorage.getItem(FINDS_DEMO_KEY) ?? "[]"); } catch { return []; } };
  const write = (s: Site[]) => localStorage.setItem(FINDS_DEMO_KEY, JSON.stringify(s));
  return {
    async load() { return read(); },
    async add(row) {
      const site: Site = { ...row, id: crypto.randomUUID(), opened_at: null, created_at: new Date().toISOString() };
      write([site, ...read()]);
      return site;
    },
    async update(id, patch) { write(read().map((s) => (s.id === id ? { ...s, ...patch } : s))); },
    async remove(id) { write(read().filter((s) => s.id !== id)); },
    async restore(site) { write([site, ...read()]); },
  };
}

export const createFindsStore = (): FindsStore => (DEMO ? demoFinds() : supabaseFinds());
