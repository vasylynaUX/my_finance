"use client";

import { createClient } from "@/lib/supabase/client";
import { zip, type ZipFile } from "@/lib/zip";

// «Завантажити мої дані»: усі рядки й фото користувача одним архівом.
// Читаємо від імені самого користувача, тож правила бази не дадуть потрапити в архів чужому.

/** Таблиця → назва файлу і стовпці первинного ключа (для стабільного читання частинами). */
export const EXPORT: [table: string, file: string, key: string[]][] = [
  ["groups", "категорії", ["id"]],
  ["categories", "витрати", ["id"]],
  ["periods", "періоди", ["key"]],
  ["plans", "план-і-факт", ["id"]],
  ["incomes", "доходи", ["id"]],
  ["debts", "борги", ["id"]],
  ["subscriptions", "підписки", ["id"]],
  ["transactions", "операції-старі", ["id"]],
  ["user_settings", "налаштування", ["user_id"]],
  ["goal_years", "слово-року", ["year"]],
  ["moodboard_items", "мудборд", ["id"]],
  ["goal_lists", "списки-цілей", ["id"]],
  ["goals", "цілі", ["id"]],
  ["mandala_cells", "мандала", ["year", "block", "cell"]],
  ["habits", "звички", ["id"]],
  ["habit_checks", "звички-дні", ["habit_id", "day"]],
  ["wish_groups", "вішліст-групи", ["id"]],
  ["wishes", "вішліст-бажання", ["id"]],
  ["wish_group_items", "вішліст-бажання-в-групах", ["wish_id", "group_id"]],
  ["saved_sites", "знахідки", ["id"]],
  ["supplies", "запаси", ["id"]],
  ["supply_packs", "запаси-упаковки", ["id"]],
];
const BUCKETS = ["moodboard", "wishlist"];
const PAGE = 1000;

type Row = Record<string, unknown>;

function csv(rows: Row[]): string {
  const cols = Object.keys(rows[0] ?? {});
  const cell = (v: unknown) => {
    const s = v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  // BOM: без нього Excel неправильно показує кирилицю.
  return "\uFEFF" + [cols.map(cell).join(","), ...rows.map((r) => cols.map((c) => cell(r[c])).join(","))].join("\r\n");
}

export async function exportMyData(): Promise<Blob> {
  const sb = createClient();
  const { data: s } = await sb.auth.getSession();
  const user = s.session?.user;
  if (!user) throw new Error("потрібно увійти");
  const enc = new TextEncoder();

  const all: Record<string, Row[]> = {};
  await Promise.all(EXPORT.map(async ([table, , key]) => {
    const rows: Row[] = [];
    for (;;) {
      let q = sb.from(table).select("*");
      for (const k of key) q = q.order(k);
      const { data, error } = await q.range(rows.length, rows.length + PAGE - 1);
      if (error) throw new Error(error.message);
      if (!data.length) break;
      rows.push(...(data as Row[]));
    }
    all[table] = rows;
  }));

  const files: ZipFile[] = [
    { name: "data.json", data: enc.encode(JSON.stringify({ email: user.email, created_at: user.created_at, exported_at: new Date().toISOString(), tables: all }, null, 2)) },
    ...EXPORT.filter(([t]) => all[t].length).map(([t, file]) => ({ name: `таблиці/${file}.csv`, data: enc.encode(csv(all[t])) })),
  ];
  for (const bucket of BUCKETS) {
    const store = sb.storage.from(bucket);
    for (let offset = 0; ; offset += PAGE) {
      const { data, error } = await store.list(user.id, { limit: PAGE, offset, sortBy: { column: "name", order: "asc" } });
      if (error) throw new Error(error.message);
      for (const f of data) {
        const r = await store.download(`${user.id}/${f.name}`);
        if (r.error) throw new Error(r.error.message);
        files.push({ name: `фото/${bucket}/${f.name}`, data: new Uint8Array(await r.data.arrayBuffer()) });
      }
      if (data.length < PAGE) break;
    }
  }
  return new Blob([zip(files)], { type: "application/zip" });
}
