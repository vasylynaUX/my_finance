import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { createClient as createAdmin } from "@supabase/supabase-js";
import { DEMO, SUPABASE_URL } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

// Запрошення й нові паролі. Працює лише на сервері: секретний ключ Supabase обходить правила доступу до рядків,
// тому кожна дія власниці спершу перевіряється через requireOwner().

const SECRET = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim().replace(/^["']|["']$/g, "").trim();

/** Помилка, текст якої можна показати людині. */
export class AccessError extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}

export function admin() {
  if (DEMO) throw new AccessError("У демо-режимі запрошень немає", 503);
  if (!SECRET) {
    throw new AccessError("Запрошення ще не налаштовано: додайте SUPABASE_SERVICE_ROLE_KEY у Vercel → Settings → Environment Variables і зробіть Redeploy.", 503);
  }
  return createAdmin(SUPABASE_URL, SECRET, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
}

/** Пускає далі лише того, хто записаний у app_owner. Повертає його id. */
export async function requireOwner(): Promise<string> {
  if (DEMO) throw new AccessError("У демо-режимі запрошень немає", 503);
  const sb = await createClient();
  const { data } = await sb.auth.getClaims();
  const uid = data?.claims?.sub;
  if (!uid) throw new AccessError("Потрібно увійти", 401);
  // Запит іде від імені користувача: правило бази показує рядок лише самій власниці.
  const { data: row, error } = await sb.from("app_owner").select("user_id").eq("user_id", uid).maybeSingle();
  if (error) {
    console.error("app_owner", error);
    throw new AccessError("Базу ще не оновлено: виконайте supabase/migrations/20261225000000_access.sql у Supabase → SQL Editor.", 503);
  }
  if (!row) throw new AccessError("Ця сторінка лише для власниці сайту", 403);
  return uid;
}

export const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");
export const isToken = (t: unknown): t is string => typeof t === "string" && /^[A-Za-z0-9_-]{43}$/.test(t);

export const INVITE_DAYS = 7;
export const RESET_HOURS = 24;

export async function makeLink(input: { kind: "invite"; note: string } | { kind: "reset"; user_id: string }): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  const ms = input.kind === "invite" ? INVITE_DAYS * 86_400_000 : RESET_HOURS * 3_600_000;
  const db = admin();
  // Прострочені посилання (і імена в них) більше не потрібні.
  const old = await db.from("access_links").delete().lt("expires_at", new Date().toISOString());
  if (old.error) throw old.error;
  // Нове посилання на зміну пароля скасовує попередні для цієї людини.
  if (input.kind === "reset") {
    const { error } = await db.from("access_links").delete().eq("user_id", input.user_id).is("used_at", null);
    if (error) throw error;
  }
  const { error } = await db.from("access_links").insert({ ...input, token_hash: hashToken(token), expires_at: new Date(Date.now() + ms).toISOString() });
  if (error) throw error;
  return token;
}

/** Відповідь на помилку: зрозумілий текст для AccessError, загальний — для решти. */
export function failure(e: unknown): Response {
  if (e instanceof AccessError) return Response.json({ error: e.message }, { status: e.status });
  console.error("access failed", e);
  return Response.json({ error: "Щось пішло не так. Спробуйте ще раз." }, { status: 500 });
}

/** Тіло запиту. Вимога JSON не дає іншим сайтам надіслати запит звичайною формою. */
export async function readJson(request: Request): Promise<Record<string, unknown>> {
  if (!/^application\/json/i.test(request.headers.get("content-type") ?? "")) throw new AccessError("Неправильний запит", 415);
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object") throw new AccessError("Неправильний запит");
  return body as Record<string, unknown>;
}
