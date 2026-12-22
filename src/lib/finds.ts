// «Знахідки»: збережені сайти. Тут лише чиста логіка — адреси, теги, фільтри.

export type Site = {
  id: string;
  url: string;
  title: string;
  icon_url: string;
  /** Що тут купую або для чого цей сайт. */
  note: string;
  tags: string[];
  /** Коли сайт уперше відкрили зі списку; null — ще «новий». */
  opened_at: string | null;
  created_at: string;
};

/** Теги, які пропонуємо, доки людина не додала своїх. */
export const STARTER_TAGS = ["Одяг", "Косметика", "Догляд", "Тварини", "Декор", "Курси"];
export const MAX_TAGS = 10;

/** Повна адреса сайту з того, що вставили чи вписали; "" — це не адреса. */
export function siteUrl(raw: string): string {
  const t = raw.trim();
  if (!t || /\s/.test(t)) return "";
  try {
    const u = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(t) ? t : `https://${t}`);
    if (u.protocol !== "http:" && u.protocol !== "https:") return "";
    if (u.username || u.password || !/[^.]\.[^.]/.test(u.hostname)) return "";
    return u.href.length <= 2000 ? u.href : "";
  } catch { return ""; }
}

/** Адреса з довільного тексту: «Поділитися» часто передає «Назва магазину https://…». */
export function findUrl(text: string): string {
  const m = text.match(/https?:\/\/[^\s<>"«»]+/i);
  if (m) return siteUrl(m[0].replace(/[),.;!?]+$/, ""));
  return siteUrl(text);
}

/** Що передали сторінці через «Поділитися»: Android — ?url=&text=, iPhone — усе після #. */
export function sharedUrl(search: string, hash: string): string {
  const q = new URLSearchParams(search);
  for (const k of ["url", "text", "title"]) {
    const found = findUrl(q.get(k) ?? "");
    if (found) return found;
  }
  let h = hash.replace(/^#/, "");
  if (/^https?%3a/i.test(h)) try { h = decodeURIComponent(h); } catch {}
  return findUrl(h);
}

export function hostOf(url: string): string {
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; }
}

/** Однакові сторінки дають однаковий ключ: без www, протоколу, якоря, кінцевої скісної й рекламних міток. */
export function siteKey(url: string): string {
  try {
    const u = new URL(url);
    for (const k of [...u.searchParams.keys()]) if (/^(utm_|fbclid$|gclid$|igsh|srsltid$)/i.test(k)) u.searchParams.delete(k);
    u.searchParams.sort();
    const q = u.searchParams.toString();
    return hostOf(url) + u.pathname.replace(/\/+$/, "") + (q ? `?${q}` : "");
  } catch { return url; }
}

export const sameTag = (a: string, b: string) => a.toLocaleLowerCase("uk") === b.toLocaleLowerCase("uk");

/** Теги зі списку з кількістю сайтів: спершу найуживаніші. */
export function usedTags(sites: Pick<Site, "tags">[]): { tag: string; n: number }[] {
  const by = new Map<string, number>();
  for (const s of sites) for (const t of s.tags) by.set(t, (by.get(t) ?? 0) + 1);
  return [...by].map(([tag, n]) => ({ tag, n })).sort((a, b) => b.n - a.n || a.tag.localeCompare(b.tag, "uk"));
}

/** Теги для вибору: свої за частотою, далі стартові, яких ще немає. */
export function tagChoices(sites: Pick<Site, "tags">[], extra: string[] = []): string[] {
  const out: string[] = [];
  for (const t of [...usedTags(sites).map((x) => x.tag), ...STARTER_TAGS, ...extra]) if (!out.some((x) => sameTag(x, t))) out.push(t);
  return out;
}

export type SiteFilter = { q: string; fresh: boolean; tag: string | null };

/** Фільтри діють разом; останні додані — зверху. */
export function filterSites(sites: Site[], f: SiteFilter): Site[] {
  const words = f.q.toLocaleLowerCase("uk").split(/\s+/).filter(Boolean);
  return sites
    .filter((s) => (!f.fresh || !s.opened_at) && (!f.tag || s.tags.includes(f.tag)))
    .filter((s) => {
      const text = [s.title, hostOf(s.url), s.note, ...s.tags].join(" ").toLocaleLowerCase("uk");
      return words.every((w) => text.includes(w));
    })
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}
