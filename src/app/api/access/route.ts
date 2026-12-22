import type { NextRequest } from "next/server";
import { AccessError, admin, failure, makeLink, readJson, requireOwner } from "@/lib/access";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/supabase/env";

// Керування доступом. Кожен метод починається з перевірки, що запит від власниці.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Чи відкрита звичайна реєстрація в Supabase: тоді зайти можна й без запрошення. null — не вдалося дізнатися. */
async function signupsOpen(): Promise<boolean | null> {
  try {
    const r = await fetch(`${SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: SUPABASE_KEY }, signal: AbortSignal.timeout(5000) });
    const s = await r.json();
    return typeof s.disable_signup === "boolean" ? !s.disable_signup : null;
  } catch { return null; }
}

export async function GET() {
  try {
    const me = await requireOwner();
    const db = admin();
    const [links, users, open] = await Promise.all([
      db.from("access_links").select("id,note,expires_at").eq("kind", "invite").is("used_at", null)
        .gt("expires_at", new Date().toISOString()).order("created_at", { ascending: false }),
      db.auth.admin.listUsers({ perPage: 200 }),
      signupsOpen(),
    ]);
    if (links.error) throw links.error;
    if (users.error) throw users.error;
    return Response.json({
      signupsOpen: open,
      invites: links.data,
      users: users.data.users
        .map((u) => ({ id: u.id, email: u.email ?? "", created_at: u.created_at, last_sign_in_at: u.last_sign_in_at ?? null, me: u.id === me }))
        .sort((a, b) => Number(b.me) - Number(a.me) || a.created_at.localeCompare(b.created_at)),
    });
  } catch (e) { return failure(e); }
}

export async function POST(request: NextRequest) {
  try {
    await requireOwner();
    const body = await readJson(request);
    if (body.action === "invite") {
      const note = String(body.note ?? "").trim().slice(0, 60);
      return Response.json({ token: await makeLink({ kind: "invite", note }) });
    }
    if (body.action === "reset" && typeof body.userId === "string" && UUID.test(body.userId)) {
      return Response.json({ token: await makeLink({ kind: "reset", user_id: body.userId }) });
    }
    throw new AccessError("Неправильний запит");
  } catch (e) { return failure(e); }
}

export async function DELETE(request: NextRequest) {
  try {
    await requireOwner();
    const { id } = await readJson(request);
    if (typeof id !== "string" || !UUID.test(id)) throw new AccessError("Неправильний запит");
    const { error } = await admin().from("access_links").delete().eq("id", id).is("used_at", null);
    if (error) throw error;
    return Response.json({ ok: true });
  } catch (e) { return failure(e); }
}
