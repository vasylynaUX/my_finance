import type { NextRequest } from "next/server";
import { AccessError, admin, failure, hashToken, isToken, readJson } from "@/lib/access";
import { MIN_PASSWORD } from "@/lib/password";
import { BASE_FROM } from "@/lib/period";

// Відкриває одноразове посилання: запрошення (новий користувач) або новий пароль. Без входу, доступ дає лише сам ключ.

const GONE = "Посилання вже використане або застаріло. Попросіть нове.";

type Link = { id: string; kind: "invite" | "reset"; user_id: string | null };

/** Що це за посилання, щоб показати правильну форму. Саме відкриття посилання його не витрачає. */
export async function PUT(request: NextRequest) {
  try {
    const { token } = await readJson(request);
    if (!isToken(token)) throw new AccessError(GONE, 410);
    const db = admin();
    const { data, error } = await db.from("access_links").select("id,kind,user_id").eq("token_hash", hashToken(token))
      .is("used_at", null).gt("expires_at", new Date().toISOString()).maybeSingle<Link>();
    if (error) throw error;
    if (!data) throw new AccessError(GONE, 410);
    let email = "";
    if (data.kind === "reset") {
      const u = await db.auth.admin.getUserById(data.user_id!);
      if (u.error) throw u.error;
      email = u.data.user.email ?? "";
    }
    return Response.json({ kind: data.kind, email });
  } catch (e) { return failure(e); }
}

export async function POST(request: NextRequest) {
  try {
    const body = await readJson(request);
    const { token, password } = body;
    if (!isToken(token)) throw new AccessError(GONE, 410);
    if (typeof password !== "string" || password.length < MIN_PASSWORD) throw new AccessError(`Пароль має містити щонайменше ${MIN_PASSWORD} символів`);
    if (new TextEncoder().encode(password).length > 72) throw new AccessError("Пароль задовгий");
    const db = admin();

    // Одним запитом позначаємо посилання використаним: з двох одночасних спроб пройде лише перша.
    const { data: link, error } = await db.from("access_links").update({ used_at: new Date().toISOString() })
      .eq("token_hash", hashToken(token)).is("used_at", null).gt("expires_at", new Date().toISOString())
      .select("id,kind,user_id").maybeSingle<Link>();
    if (error) throw error;
    if (!link) throw new AccessError(GONE, 410);

    try {
      if (link.kind === "reset") {
        const { data, error } = await db.auth.admin.updateUserById(link.user_id!, { password });
        if (error) throw friendly(error);
        await forget(db, link.id);
        return Response.json({ email: data.user.email });
      }
      const email = String(body.email ?? "").trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AccessError("Перевірте адресу пошти");
      if (body.agree !== true) throw new AccessError("Потрібна згода з політикою приватності");
      const { data, error } = await db.auth.admin.createUser({
        email, password, email_confirm: true,
        // Коли людина погодилася з політикою. app_metadata сама людина змінити не може.
        app_metadata: { privacy_accepted_at: new Date().toISOString() },
      });
      if (error) throw friendly(error);
      // Порожній старт: без витрат і сум, період — календарний місяць. Змінити можна в налаштуваннях періоду.
      const s = await db.from("user_settings").insert({ user_id: data.user.id, period_rules: [{ from: BASE_FROM, kind: "month", day: 1 }] });
      if (s.error) console.error("user_settings", s.error);
      await forget(db, link.id);
      return Response.json({ email });
    } catch (e) {
      // Не вийшло (наприклад, пошта вже зайнята): посилання лишається дійсним для ще однієї спроби.
      const { error } = await db.from("access_links").update({ used_at: null }).eq("id", link.id);
      if (error) console.error("release link", error);
      throw e;
    }
  } catch (e) { return failure(e); }
}

/** Використане посилання більше не потрібне, а в ньому може бути ім'я запрошеної людини. */
async function forget(db: ReturnType<typeof admin>, id: string) {
  const { error } = await db.from("access_links").delete().eq("id", id);
  if (error) console.error("forget link", error);
}

function friendly(e: { code?: string }): unknown {
  if (e.code === "email_exists" || e.code === "user_already_exists") return new AccessError("Користувач із такою поштою вже є. Увійдіть або попросіть посилання для нового пароля.");
  if (e.code === "weak_password") return new AccessError("Пароль заслабкий. Зробіть його довшим, додайте цифри й великі літери.");
  if (e.code === "same_password") return new AccessError("Це ваш теперішній пароль. Введіть інший або просто увійдіть.");
  if (e.code === "email_address_invalid" || e.code === "validation_failed") return new AccessError("Перевірте адресу пошти");
  return e;
}
