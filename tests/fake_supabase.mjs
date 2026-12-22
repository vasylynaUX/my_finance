// Спрощений Supabase у пам'яті для tests/access_e2e.py: вхід, адмін-методи, таблиці з ізоляцією за user_id, сховище.
// Справжні правила бази перевіряє tests/access_db.sh. Запуск: node tests/fake_supabase.mjs 54999
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";

const PORT = Number(process.argv[2] ?? 54999);
const SECRET = "service-secret";
const users = new Map(), db = {}, files = new Map(), codes = new Map();
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const addUser = (email, password, meta = {}) => {
  const u = { id: randomUUID(), aud: "authenticated", role: "authenticated", email, password, created_at: new Date().toISOString(), last_sign_in_at: null, app_metadata: meta, user_metadata: {}, identities: [] };
  users.set(u.id, u); return u;
};
const owner = addUser("owner@example.com", "owner-pass-1");
db.app_owner = [{ only_one: true, user_id: owner.id }];
const G = randomUUID();
db.groups = [{ id: G, user_id: owner.id, name: "Таємна група", color: "#5B8DEF", tag: "required", sort: 10 }];
db.categories = [{ id: randomUUID(), user_id: owner.id, name: "Таємна витрата", group_id: G, sort: 10, archived: false, icon: "home", auto: true }];
const pub = ({ password, ...u }) => (void password, u);
const session = (u) => {
  u.last_sign_in_at = new Date().toISOString();
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return { access_token: `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: u.id, exp, role: "authenticated", email: u.email })}.c2ln`, token_type: "bearer", expires_in: 3600, expires_at: exp, refresh_token: u.id, user: pub(u) };
};

createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks);
  let body; try { body = JSON.parse(raw.toString() || "{}"); } catch { body = {}; }
  const url = new URL(req.url, "http://x"), p = url.pathname, m = req.method;
  const send = (s, o, h = {}) => {
    res.writeHead(s, { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*", "access-control-expose-headers": "*", "content-type": "application/json", ...h });
    res.end(o === undefined ? "" : Buffer.isBuffer(o) ? o : JSON.stringify(o));
  };
  if (m === "OPTIONS") return send(200, {});
  const tok = (req.headers.authorization ?? "").replace("Bearer ", "");
  const svc = tok === SECRET;
  let me = null; try { me = users.get(JSON.parse(Buffer.from(tok.split(".")[1], "base64url")).sub) ?? null; } catch {}
  const err = (s, code) => send(s, { code, error_code: code, msg: code, message: code }, { "x-supabase-api-version": "2024-01-01" });

  // ——— Лише для тестів ———
  if (p === "/_state") return send(200, { users: [...users.values()], db, files: [...files.keys()] });
  if (p === "/_photo") { files.set(`moodboard/${body.uid}/a.webp`, Buffer.from("PHOTO")); return send(200, {}); }
  if (p === "/_expire") { for (const l of db.access_links) l.expires_at = "2020-01-01T00:00:00Z"; return send(200, {}); }
  if (p === "/_code") return send(200, { code: [...codes.keys()].at(-1) ?? null });

  if (p === "/auth/v1/settings") return send(200, { disable_signup: true });
  if (p === "/auth/v1/.well-known/jwks.json") return send(200, { keys: [] });
  if (p === "/auth/v1/logout") return send(204);
  if (p === "/auth/v1/recover") { const u = [...users.values()].find((x) => x.email === body.email); if (u) codes.set(randomUUID(), u.id); return send(200, {}); }
  if (p === "/auth/v1/token") {
    const g = url.searchParams.get("grant_type");
    let u;
    if (g === "password") u = [...users.values()].find((x) => x.email === body.email && x.password === body.password);
    if (g === "refresh_token") u = users.get(body.refresh_token);
    if (g === "pkce") { u = users.get(codes.get(body.auth_code)); codes.delete(body.auth_code); }
    return u ? send(200, session(u)) : err(400, "invalid_credentials");
  }
  if (p === "/auth/v1/user") {
    if (!me) return err(403, "user_not_found");
    if (m === "PUT") me.password = body.password;
    return send(200, pub(me));
  }
  if (p.startsWith("/auth/v1/admin/users")) {
    if (!svc) return err(403, "not_admin");
    const u = users.get(p.split("/")[5]);
    if (p.split("/")[5]) {
      if (!u) return err(404, "user_not_found");
      if (m === "PUT") Object.assign(u, body);
      if (m === "DELETE") { users.delete(u.id); for (const t in db) db[t] = db[t].filter((r) => r.user_id !== u.id); }
      return send(200, pub(u));
    }
    if (m === "GET") return send(200, { users: [...users.values()].map(pub), aud: "" });
    if ([...users.values()].some((x) => x.email === body.email)) return err(422, "email_exists");
    return send(200, pub(addUser(body.email, body.password, body.app_metadata)));
  }
  if (p.startsWith("/rest/v1/")) {
    const t = p.split("/")[3], q = url.searchParams;
    if (t === "access_links" && !svc) return err(403, "42501");
    db[t] ??= [];
    const match = (r) => (svc || r.user_id === me?.id) && [...q].every(([k, v]) => {
      if (["select", "order", "limit", "offset", "on_conflict", "columns"].includes(k)) return true;
      const [op, ...rest] = v.split("."), x = rest.join(".");
      if (op === "eq") return String(r[k]) === x;
      if (op === "is") return r[k] == null;
      if (op === "gt") return r[k] > x;
      if (op === "lt") return r[k] < x;
      if (op === "in") return x.slice(1, -1).split(",").includes(String(r[k]));
      throw new Error(`фільтр ${v}`);
    });
    let out;
    if (m === "GET") out = db[t].filter(match);
    if (m === "DELETE") { out = db[t].filter(match); db[t] = db[t].filter((r) => !out.includes(r)); }
    if (m === "PATCH") { out = db[t].filter(match); out.forEach((r) => Object.assign(r, body)); }
    if (m === "POST") {
      out = (Array.isArray(body) ? body : [body]).map((r) => ({ id: randomUUID(), created_at: new Date().toISOString(), ...(svc ? {} : { user_id: me?.id }), ...r }));
      if (!svc && out.some((r) => !me || r.user_id !== me.id)) return err(403, "42501");
      const keys = q.get("on_conflict")?.split(",");
      if (keys) db[t] = db[t].filter((o) => !out.some((r) => r.user_id === o.user_id && keys.every((k) => r[k] === o[k])));
      db[t].push(...out);
    }
    const off = Number(q.get("offset") ?? 0); out = out.slice(off, off + Number(q.get("limit") ?? 1000));
    if ((req.headers.accept ?? "").includes("pgrst.object")) return out.length === 1 ? send(200, out[0]) : err(406, "PGRST116");
    return send(m === "POST" ? 201 : 200, out);
  }
  if (p.startsWith("/storage/v1/object/")) {
    const [kind, ...rest] = p.split("/").slice(4), mine = (k) => svc || k.split("/")[1] === me?.id;
    if (kind === "list") {
      const pre = `${rest[0]}/${body.prefix.replace(/\/$/, "")}/`;
      return send(200, [...files.keys()].filter((k) => k.startsWith(pre) && mine(k)).slice(body.offset ?? 0).map((k) => ({ name: k.slice(pre.length), id: k })));
    }
    if (m === "DELETE") { const gone = body.prefixes.map((x) => `${kind}/${x}`).filter((k) => mine(k) && files.delete(k)); return send(200, gone.map((name) => ({ name }))); }
    const k = [kind, ...rest].join("/");
    return files.has(k) && mine(k) ? send(200, files.get(k), { "content-type": "image/webp" }) : err(404, "not_found");
  }
  console.error("невідомий запит", m, req.url);
  err(404, "not_found");
}).listen(PORT, "127.0.0.1");
