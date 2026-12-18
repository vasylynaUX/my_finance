import { isoDate, parseIso } from "@/lib/period";
import type { Every, Subscription } from "@/lib/types";

function addStep(d: Date, every: Every, anchorDay: number): Date {
  if (every === "week") return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7);
  const months = every === "month" ? 1 : 12;
  const y = d.getFullYear();
  const m = d.getMonth() + months;
  // 31-ше число в коротшому місяці переходить на останній день місяця.
  const last = new Date(y, m + 1, 0).getDate();
  return new Date(y, m, Math.min(anchorDay, last));
}

/** Дати списань підписки між start і end включно (YYYY-MM-DD). */
export function chargesIn(sub: Pick<Subscription, "start_date" | "every">, start: string, end: string): string[] {
  const out: string[] = [];
  const first = parseIso(sub.start_date);
  const anchor = first.getDate();
  let d = first;
  for (let i = 0; i < 2000 && isoDate(d) <= end; i++) {
    const s = isoDate(d);
    if (s >= start) out.push(s);
    d = addStep(d, sub.every, anchor);
  }
  return out;
}

// Відомі сервіси: щоб логотип підтягувався за назвою, без введення сайту.
const KNOWN: [RegExp, string][] = [
  [/youtube|ютуб/i, "youtube.com"],
  [/netflix|нетфлікс/i, "netflix.com"],
  [/spotify|спотіфай/i, "spotify.com"],
  [/apple|icloud|айклауд/i, "apple.com"],
  [/google|гугл/i, "google.com"],
  [/київстар|kyivstar/i, "kyivstar.ua"],
  [/vodafone|водафон/i, "vodafone.ua"],
  [/lifecell|лайфсел/i, "lifecell.ua"],
  [/megogo|мегого/i, "megogo.net"],
  [/sweet/i, "sweet.tv"],
  [/chatgpt|openai/i, "openai.com"],
  [/claude|anthropic/i, "claude.ai"],
  [/notion/i, "notion.so"],
  [/figma/i, "figma.com"],
  [/adobe/i, "adobe.com"],
  [/canva/i, "canva.com"],
  [/duolingo/i, "duolingo.com"],
  [/telegram|телеграм/i, "telegram.org"],
  [/microsoft|office|xbox/i, "microsoft.com"],
  [/playstation/i, "playstation.com"],
  [/steam/i, "steampowered.com"],
  [/amazon|prime/i, "amazon.com"],
  [/disney/i, "disneyplus.com"],
  [/hbo|max\b/i, "max.com"],
  [/linkedin/i, "linkedin.com"],
  [/github/i, "github.com"],
  [/dropbox/i, "dropbox.com"],
  [/discord/i, "discord.com"],
  [/twitch/i, "twitch.tv"],
];

export const guessSite = (name: string) => KNOWN.find(([re]) => re.test(name))?.[1] ?? "";

/** Чистий домен з того, що ввів користувач: "https://www.netflix.com/ua" → "netflix.com". */
export function domainOf(site: string): string {
  const s = site.trim().toLowerCase().replace(/^[a-z]+:\/\//, "").replace(/^www\./, "");
  return s.split(/[/?#\s]/)[0] ?? "";
}

/** Іконка сайту через публічний сервіс фавіконок. */
export const faviconUrl = (domain: string) =>
  domain ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128` : "";

/** Зменшує картинку до 96×96 і повертає data:-URL, щоб зберегти в базі без окремого сховища. */
export function shrinkImage(file: File, size = 96): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = size; c.height = size;
      const ctx = c.getContext("2d");
      if (!ctx) { URL.revokeObjectURL(url); reject(new Error("canvas")); return; }
      const k = Math.min(size / img.width, size / img.height);
      const w = img.width * k, h = img.height * k;
      ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL("image/png"));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Не вдалося прочитати картинку")); };
    img.src = url;
  });
}
