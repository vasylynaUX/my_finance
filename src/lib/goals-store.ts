"use client";

import { createClient } from "@/lib/supabase/client";
import { DEMO } from "@/lib/store";
import type { Goal, GoalList, GoalYear, Habit, HabitCheck, MandalaCell, MoodItem } from "@/lib/goals";

export type GoalsSnapshot = {
  years: GoalYear[];
  mood: MoodItem[];
  lists: GoalList[];
  goals: Goal[];
  mandala: MandalaCell[];
  habits: Habit[];
  checks: HabitCheck[];
};

export type GRows = { mood: MoodItem; lists: GoalList; goals: Goal; habits: Habit };
export type GTable = keyof GRows;
export type GNew<T extends GTable> = Omit<GRows[T], "id">;

export interface GoalsStore {
  load(): Promise<GoalsSnapshot>;
  insert<T extends GTable>(t: T, rows: GNew<T>[]): Promise<GRows[T][]>;
  update<T extends GTable>(t: T, id: string, patch: Partial<GNew<T>>): Promise<void>;
  remove(t: GTable, ids: string[]): Promise<void>;
  setYear(row: GoalYear): Promise<void>;
  setCell(row: MandalaCell): Promise<void>;
  setCheck(row: HabitCheck, on: boolean): Promise<void>;
  /** Зберігає стиснене фото й повертає шлях до нього. */
  uploadImage(blob: Blob): Promise<string>;
  removeImage(path: string): Promise<void>;
  /** Адреси для показу фото. */
  imageUrls(paths: string[]): Promise<Record<string, string>>;
}

const TABLE: Record<GTable, string> = { mood: "moodboard_items", lists: "goal_lists", goals: "goals", habits: "habits" };
const COLS: Record<GTable, string> = {
  mood: "id,year,kind,text,label,style,image_path,w,h,sort",
  lists: "id,year,name,sort",
  goals: "id,list_id,title,note,priority,sort,due,amount,category_id,done_at",
  habits: "id,name,color,start_date,days,sort",
};
const nn = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(v));
const NORM: Record<GTable, (x: Record<string, unknown>) => unknown> = {
  mood: (x) => ({ ...x, w: Number(x.w) === 2 ? 2 : 1, h: Number(x.h) === 2 ? 2 : 1, sort: Number(x.sort ?? 0) }),
  lists: (x) => ({ ...x, sort: Number(x.sort ?? 0) }),
  goals: (x) => ({ ...x, amount: nn(x.amount), sort: Number(x.sort ?? 0) }),
  habits: (x) => ({ ...x, days: Number(x.days), sort: Number(x.sort ?? 0) }),
};
const norm = <T extends GTable>(t: T, rows: unknown[] | null) => (rows ?? []).map((r) => NORM[t](r as Record<string, unknown>) as GRows[T]);

export const GOALS_NEEDS_MIGRATION =
  "базу для сторінки «Цілі» ще не створено. Відкрийте Supabase → SQL Editor і виконайте файл supabase/migrations/20261222000000_goals.sql";

function supabaseGoals(): GoalsStore {
  const sb = createClient();
  const check = <T,>(r: { data: T; error: { message: string } | null }) => {
    if (r.error) throw new Error(r.error.message);
    return r.data;
  };
  return {
    async load() {
      const [y, m, l, g, c, h, k] = await Promise.all([
        sb.from("goal_years").select("year,word"),
        sb.from(TABLE.mood).select(COLS.mood).order("sort"),
        sb.from(TABLE.lists).select(COLS.lists).order("sort"),
        sb.from(TABLE.goals).select(COLS.goals).order("sort"),
        sb.from("mandala_cells").select("year,block,cell,text,done"),
        sb.from(TABLE.habits).select(COLS.habits).order("sort"),
        sb.from("habit_checks").select("habit_id,day"),
      ]);
      if ([y, m, l, g, c, h, k].some((r) => r.error && /does not exist|schema cache|relation/i.test(r.error.message))) throw new Error(GOALS_NEEDS_MIGRATION);
      return {
        years: (check(y) ?? []) as GoalYear[],
        mood: norm("mood", check(m)),
        lists: norm("lists", check(l)),
        goals: norm("goals", check(g)),
        mandala: (check(c) ?? []) as MandalaCell[],
        habits: norm("habits", check(h)),
        checks: (check(k) ?? []) as HabitCheck[],
      };
    },
    async insert(t, rows) {
      if (!rows.length) return [];
      return norm(t, check(await sb.from(TABLE[t]).insert(rows as never[]).select(COLS[t])));
    },
    async update(t, id, patch) { check(await sb.from(TABLE[t]).update(patch as never).eq("id", id)); },
    async remove(t, ids) { if (ids.length) check(await sb.from(TABLE[t]).delete().in("id", ids)); },
    async setYear(row) { check(await sb.from("goal_years").upsert(row, { onConflict: "user_id,year" })); },
    async setCell(row) {
      if (!row.text.trim() && !row.done) {
        check(await sb.from("mandala_cells").delete().match({ year: row.year, block: row.block, cell: row.cell }));
      } else check(await sb.from("mandala_cells").upsert(row, { onConflict: "user_id,year,block,cell" }));
    },
    async setCheck(row, on) {
      if (on) check(await sb.from("habit_checks").upsert(row, { onConflict: "habit_id,day", ignoreDuplicates: true }));
      else check(await sb.from("habit_checks").delete().match(row));
    },
    async uploadImage(blob) {
      const { data } = await sb.auth.getUser();
      if (!data.user) throw new Error("Потрібно увійти");
      const path = `${data.user.id}/${crypto.randomUUID()}.webp`;
      check(await sb.storage.from("moodboard").upload(path, blob, { contentType: blob.type || "image/webp", upsert: false }));
      return path;
    },
    async removeImage(path) { if (path) await sb.storage.from("moodboard").remove([path]); },
    async imageUrls(paths) {
      const list = paths.filter(Boolean);
      if (!list.length) return {};
      const r = await sb.storage.from("moodboard").createSignedUrls(list, 60 * 60 * 12);
      const out: Record<string, string> = {};
      for (const x of r.data ?? []) if (x.path && x.signedUrl) out[x.path] = x.signedUrl;
      return out;
    },
  };
}

// Демо-режим: усе в localStorage, фото — як data:-адреси (тому стискаються сильніше).
export const GOALS_DEMO_KEY = "goals-demo-v1";
const IMG_PREFIX = "goals-demo-img:";

function demoGoals(): GoalsStore {
  const empty = (): GoalsSnapshot => ({ years: [], mood: [], lists: [], goals: [], mandala: [], habits: [], checks: [] });
  const read = (): GoalsSnapshot => {
    try { const s = localStorage.getItem(GOALS_DEMO_KEY); if (s) return { ...empty(), ...JSON.parse(s) }; } catch {}
    return empty();
  };
  const write = (s: GoalsSnapshot) => { try { localStorage.setItem(GOALS_DEMO_KEY, JSON.stringify(s)); } catch {} };
  const mut = (f: (s: GoalsSnapshot) => void) => { const s = read(); f(s); write(s); };
  const list = (s: GoalsSnapshot, t: GTable) => s[t] as unknown as { id: string }[];
  return {
    async load() { return read(); },
    async insert(t, rows) {
      const made = rows.map((r) => ({ ...r, id: crypto.randomUUID() })) as unknown as GRows[typeof t][];
      mut((s) => { list(s, t).push(...(made as unknown as { id: string }[])); });
      return made;
    },
    async update(t, id, patch) { mut((s) => { const x = list(s, t).find((r) => r.id === id); if (x) Object.assign(x, patch); }); },
    async remove(t, ids) {
      mut((s) => {
        (s[t] as unknown) = list(s, t).filter((r) => !ids.includes(r.id));
        if (t === "lists") s.goals = s.goals.filter((g) => !ids.includes(g.list_id));
        if (t === "habits") s.checks = s.checks.filter((c) => !ids.includes(c.habit_id));
      });
    },
    async setYear(row) { mut((s) => { s.years = [...s.years.filter((y) => y.year !== row.year), row]; }); },
    async setCell(row) {
      mut((s) => {
        s.mandala = s.mandala.filter((c) => !(c.year === row.year && c.block === row.block && c.cell === row.cell));
        if (row.text.trim() || row.done) s.mandala.push(row);
      });
    },
    async setCheck(row, on) {
      mut((s) => {
        s.checks = s.checks.filter((c) => !(c.habit_id === row.habit_id && c.day === row.day));
        if (on) s.checks.push(row);
      });
    },
    async uploadImage(blob) {
      const url = await new Promise<string>((ok, bad) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = bad; r.readAsDataURL(blob); });
      const key = IMG_PREFIX + crypto.randomUUID();
      try { localStorage.setItem(key, url); } catch { throw new Error("У демо-режимі закінчилось місце для фото"); }
      return key;
    },
    async removeImage(path) { try { localStorage.removeItem(path); } catch {} },
    async imageUrls(paths) {
      const out: Record<string, string> = {};
      for (const p of paths) { const v = localStorage.getItem(p); if (v) out[p] = v; }
      return out;
    },
  };
}

export const createGoalsStore = (): GoalsStore => (DEMO ? demoGoals() : supabaseGoals());

/** Стискає фото в браузері: найбільша сторона до max px, формат WebP. */
export async function compressImage(file: File, max = DEMO ? 900 : 1600): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/webp", DEMO ? 0.75 : 0.85));
  if (!blob) throw new Error("Не вдалося обробити фото");
  return blob;
}
