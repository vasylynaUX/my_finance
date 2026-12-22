import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import type { NextRequest } from "next/server";
import { isPrivateAddress, parsePreview } from "@/lib/link-preview";
import { DEMO } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

// Підтягує назву, фото й ціну зі сторінки товару.
// Якщо підтягнути не вдалося, відповідь усе одно 200 з полем error: це звичайна ситуація (магазин не пускає), а не збій сайту. Лише для власниці (вхід обов'язковий)
// і лише на публічні адреси: внутрішні мережі сервера недоступні.
const MAX_BYTES = 1_500_000;
const MAX_HOPS = 4;
const TIMEOUT_MS = 8000;

/** Помилка, текст якої можна показати людині. Решту (DNS, мережа) замінюємо загальним текстом. */
class Shown extends Error {}

async function assertPublic(u: URL) {
  if (u.protocol !== "http:" && u.protocol !== "https:") throw new Shown("Підтримуються лише посилання http(s)");
  if (u.username || u.password) throw new Shown("Посилання з логіном не підтримуються");
  if (u.port && u.port !== "80" && u.port !== "443") throw new Shown("Нестандартний порт не підтримується");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (/^localhost$|\.local$|\.internal$/i.test(host)) throw new Shown("Адреса недоступна");
  let ips: string[];
  try { ips = isIP(host) ? [host] : (await lookup(host, { all: true })).map((x) => x.address); }
  catch { throw new Shown("Сайт не знайдено — перевір посилання або впиши вручну"); }
  if (!ips.length || ips.some(isPrivateAddress)) throw new Shown("Адреса недоступна");
}

async function readLimited(res: Response): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done || !value) break;
    chunks.push(value);
    size += value.byteLength;
    if (size >= MAX_BYTES) { await reader.cancel(); break; }
  }
  const buf = new Uint8Array(size);
  let off = 0;
  for (const c of chunks) { buf.set(c.subarray(0, Math.min(c.byteLength, size - off)), off); off += c.byteLength; if (off >= size) break; }
  const charset = /charset=([\w-]+)/i.exec(res.headers.get("content-type") ?? "")?.[1] ?? "utf-8";
  try { return new TextDecoder(charset).decode(buf); } catch { return new TextDecoder().decode(buf); }
}

export async function GET(request: NextRequest) {
  if (!DEMO) {
    const sb = await createClient();
    const { data } = await sb.auth.getClaims();
    if (!data?.claims) return Response.json({ error: "Потрібно увійти" }, { status: 401 });
  }
  const raw = request.nextUrl.searchParams.get("url") ?? "";
  let url: URL;
  try { url = new URL(raw); } catch { return Response.json({ error: "Неправильне посилання" }); }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    let res: Response | null = null;
    for (let hop = 0; hop <= MAX_HOPS; hop++) {
      await assertPublic(url);
      res = await fetch(url, {
        redirect: "manual",
        signal: ctrl.signal,
        headers: {
          "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
          accept: "text/html,application/xhtml+xml",
          "accept-language": "uk-UA,uk;q=0.9,en;q=0.6",
        },
      });
      const loc = res.headers.get("location");
      if (res.status >= 300 && res.status < 400 && loc) { url = new URL(loc, url); continue; }
      break;
    }
    if (!res || !res.ok) return Response.json({ error: `Сайт не віддав сторінку (${res?.status ?? "помилка"}) — впиши вручну` });
    if (!/html|xml/i.test(res.headers.get("content-type") ?? "")) return Response.json({ error: "Це не сторінка товару — впиши вручну" });
    const html = await readLimited(res);
    return Response.json(parsePreview(html, url.toString()));
  } catch (e) {
    const msg = (e as Error).name === "AbortError" ? "Сайт відповідає надто довго — впиши вручну"
      : e instanceof Shown ? e.message : "Не вдалося відкрити сторінку — впиши вручну";
    return Response.json({ error: msg });
  } finally {
    clearTimeout(timer);
  }
}
