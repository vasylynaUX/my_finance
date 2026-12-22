import { createClient as createPlain } from "@supabase/supabase-js";
import type { NextRequest } from "next/server";
import { AccessError, admin, failure, readJson } from "@/lib/access";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

const BUCKETS = ["moodboard", "wishlist"];

/** Видаляє акаунт того, хто надіслав запит, з усіма даними й фото. Потрібен пароль. Скасувати неможливо. */
export async function DELETE(request: NextRequest) {
  try {
    const db = admin();
    const sb = await createClient();
    const { data } = await sb.auth.getUser();
    const user = data.user;
    if (!user?.email) throw new AccessError("Потрібно увійти", 401);

    const { password } = await readJson(request);
    if (typeof password !== "string" || !password) throw new AccessError("Введіть пароль");
    // Окремий клієнт: перевірка пароля не має змінити вхід у браузері.
    const check = createPlain(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
    const signed = await check.auth.signInWithPassword({ email: user.email, password });
    if (signed.error?.code === "invalid_credentials") throw new AccessError("Неправильний пароль");
    if (signed.error) throw signed.error;
    if (signed.data.user.id !== user.id) throw new AccessError("Неправильний пароль");

    // Без власниці ніхто не зміг би запрошувати й відновлювати паролі.
    const owner = await db.from("app_owner").select("user_id").eq("user_id", user.id).maybeSingle();
    if (owner.error) throw owner.error;
    if (owner.data) throw new AccessError("Акаунт власниці сайту тут видалити не можна", 403);

    // Фото не видаляються разом з користувачем, тому спершу вони.
    for (const bucket of BUCKETS) {
      const store = db.storage.from(bucket);
      for (;;) {
        const { data: files, error } = await store.list(user.id, { limit: 100 });
        if (error) throw error;
        if (!files.length) break;
        const removed = await store.remove(files.map((f) => `${user.id}/${f.name}`));
        if (removed.error) throw removed.error;
        if (!removed.data.length) throw new Error(`не вдалося видалити фото з ${bucket}`);
      }
    }
    const { error } = await db.auth.admin.deleteUser(user.id);
    if (error) throw error;
    return Response.json({ ok: true });
  } catch (e) { return failure(e); }
}
