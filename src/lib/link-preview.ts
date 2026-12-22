// Розбір сторінки товару: назва, фото й ціна з OG-тегів, JSON-LD (schema.org Product) та мікророзмітки.
import type { Currency } from "@/lib/wishlist";

export type LinkPreview = {
  title: string;
  image: string;
  price: number | null;
  currency: Currency | null;
  /** Назва самого сайту, а не сторінки (og:site_name). */
  site: string;
  /** Іконка сайту з <link rel="icon">; "" — не вказана. */
  icon: string;
};

const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
    }
    return ENT[e.toLowerCase()] ?? m;
  });
}

const clean = (s: unknown) => (typeof s === "string" ? decodeEntities(s).replace(/\s+/g, " ").trim() : "");

/** Атрибути одного тегу: <meta property="og:title" content="..."> → { property, content }. */
function attrs(tag: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of tag.matchAll(/([a-zA-Z_:-]+)\s*=\s*("([^"]*)"|'([^']*)'|([^\s"'>]+))/g)) {
    out[m[1].toLowerCase()] = m[3] ?? m[4] ?? m[5] ?? "";
  }
  return out;
}

export function parsePrice(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) && v >= 0 ? Math.round(v * 100) / 100 : null;
  if (typeof v !== "string") return null;
  let t = v.replace(/[\s\u00a0\u202f]/g, "").replace(/[^\d.,]/g, "");
  if (!t) return null;
  // «1.299,50» або «1,299.50»: остання крапка чи кома — десяткова, решта — розділювачі тисяч.
  const last = Math.max(t.lastIndexOf("."), t.lastIndexOf(","));
  if (last >= 0 && t.length - last - 1 <= 2) t = t.slice(0, last).replace(/[.,]/g, "") + "." + t.slice(last + 1);
  else t = t.replace(/[.,]/g, "");
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
}

export function parseCurrency(v: unknown): Currency | null {
  const s = clean(v).toUpperCase();
  if (!s) return null;
  if (/UAH|ГРН|₴/.test(s)) return "UAH";
  if (/USD|\$/.test(s)) return "USD";
  if (/EUR|€/.test(s)) return "EUR";
  return null;
}

type Json = Record<string, unknown>;
/** Усі об'єкти JSON-LD, включно з @graph і вкладеними масивами. */
function ldObjects(html: string): Json[] {
  const out: Json[] = [];
  const walk = (x: unknown) => {
    if (Array.isArray(x)) x.forEach(walk);
    else if (x && typeof x === "object") {
      out.push(x as Json);
      const g = (x as Json)["@graph"];
      if (g) walk(g);
    }
  };
  for (const m of html.matchAll(/<script[^>]+type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try { walk(JSON.parse(m[1].trim())); } catch {}
  }
  return out;
}

const isType = (o: Json, t: string) => {
  const v = o["@type"];
  return Array.isArray(v) ? v.includes(t) : v === t;
};

function firstImage(v: unknown): string {
  if (typeof v === "string") return v;
  if (Array.isArray(v)) return firstImage(v[0]);
  if (v && typeof v === "object") return firstImage((v as Json).url ?? (v as Json).contentUrl);
  return "";
}

function absolute(u: string, base: string): string {
  if (!u) return "";
  try {
    const x = new URL(decodeEntities(u.trim()), base);
    return x.protocol === "http:" || x.protocol === "https:" ? x.toString() : "";
  } catch { return ""; }
}

/** Найкраща іконка сайту: спершу apple-touch-icon (велика й без прозорого тла), далі найбільша зі звичайних. */
function pickIcon(head: string, base: string): string {
  let best = "";
  let top = -1;
  for (const m of head.matchAll(/<link\b[^>]*>/gi)) {
    const a = attrs(m[0]);
    const rel = (a.rel ?? "").toLowerCase().split(/\s+/);
    const apple = rel.some((r) => r.startsWith("apple-touch-icon"));
    if (!apple && !rel.includes("icon")) continue;
    const href = absolute(a.href ?? "", base);
    if (!href || href.length > 2000) continue;
    const size = /svg/i.test(a.type ?? "") || /\.svg($|\?)/i.test(href) ? 256 : Number(/^(\d+)x/i.exec(a.sizes ?? "")?.[1] ?? 16);
    const score = (apple ? 1000 : 0) + size;
    if (score > top) { top = score; best = href; }
  }
  return best;
}

export function parsePreview(html: string, baseUrl: string): LinkPreview {
  const head = html.slice(0, 600_000);
  const meta: Record<string, string> = {};
  for (const m of head.matchAll(/<meta\b[^>]*>/gi)) {
    const a = attrs(m[0]);
    const key = (a.property ?? a.name ?? a.itemprop ?? "").toLowerCase();
    if (key && a.content !== undefined && !(key in meta)) meta[key] = a.content;
  }
  const product = ldObjects(head).find((o) => isType(o, "Product"));
  const offerRaw = product?.offers;
  const offer = (Array.isArray(offerRaw) ? offerRaw[0] : offerRaw) as Json | undefined;

  let price: number | null = null;
  let currency: Currency | null = null;
  if (offer) {
    price = parsePrice(offer.price ?? offer.lowPrice ?? (offer.priceSpecification as Json | undefined)?.price);
    currency = parseCurrency(offer.priceCurrency ?? (offer.priceSpecification as Json | undefined)?.priceCurrency);
  }
  if (price == null) {
    price = parsePrice(meta["product:price:amount"] ?? meta["og:price:amount"] ?? meta["price"]);
    currency = parseCurrency(meta["product:price:currency"] ?? meta["og:price:currency"] ?? meta["pricecurrency"]) ?? currency;
  }
  if (price == null) {
    const m = head.match(/itemprop\s*=\s*["']price["'][^>]*content\s*=\s*["']([^"']+)["']/i)
      ?? head.match(/content\s*=\s*["']([^"']+)["'][^>]*itemprop\s*=\s*["']price["']/i);
    if (m) price = parsePrice(m[1]);
  }

  const titleTag = head.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
  const title = clean(meta["og:title"]) || clean(product?.name) || clean(meta["twitter:title"]) || clean(titleTag);
  const image = absolute(meta["og:image:secure_url"] ?? meta["og:image"] ?? "", baseUrl)
    || absolute(firstImage(product?.image), baseUrl)
    || absolute(meta["twitter:image"] ?? meta["twitter:image:src"] ?? "", baseUrl);

  return { title: title.slice(0, 160), image, price, currency: price == null ? null : currency ?? "UAH", site: clean(meta["og:site_name"]).slice(0, 160), icon: pickIcon(head, baseUrl) };
}

/** Адреса, куди не можна ходити з сервера: локальні, приватні, службові мережі. */
export function isPrivateAddress(ip: string): boolean {
  const v4 = ip.replace(/^::ffff:/i, "");
  if (/^\d+\.\d+\.\d+\.\d+$/.test(v4)) {
    const [a, b] = v4.split(".").map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254)
      || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19))
      || a >= 224;
  }
  const s = ip.toLowerCase();
  return s === "::" || s === "::1" || s.startsWith("fc") || s.startsWith("fd") || s.startsWith("fe8") || s.startsWith("fe9")
    || s.startsWith("fea") || s.startsWith("feb") || s.startsWith("ff") || s.startsWith("64:ff9b") || s.startsWith("2001:db8");
}
