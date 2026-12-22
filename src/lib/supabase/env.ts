// Значення змінних іноді вставляють з пробілами, переносами рядка чи лапками — прибираємо їх.
const clean = (v: string | undefined) => (v ?? "").trim().replace(/^["']|["']$/g, "").trim();

export const SUPABASE_URL = clean(process.env.NEXT_PUBLIC_SUPABASE_URL).replace(/\/+$/, "");
export const SUPABASE_KEY = clean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

/** Демо-режим. Тут, а не в store.ts: із файлу з "use client" сервер отримав би не значення, а посилання на модуль (завжди істинне). */
export const DEMO = process.env.NEXT_PUBLIC_DEMO === "1";
