"use client";

import { useState } from "react";
import { hostOf } from "@/lib/finds";
import { faviconUrl } from "@/lib/subscriptions";
import { safeHref } from "@/lib/wishlist";

const COLORS = ["#A48BFF", "#2EC4B6", "#E879C6", "#F5B53D", "#6EA0F5", "#FF8A8A", "#9BD84A"];

/** Іконка сайту: з самого сайту, інакше із сервісу фавіконок, інакше кольорова літера. */
export function SiteIcon({ url, icon, title, size = 46 }: { url: string; icon: string; title: string; size?: number }) {
  const host = hostOf(url);
  const srcs = [safeHref(icon), faviconUrl(host)].filter(Boolean);
  const [bad, setBad] = useState<string[]>([]);
  const src = srcs.find((s) => !bad.includes(s));
  const fail = (s: string) => setBad((b) => (b.includes(s) ? b : [...b, s]));
  const color = COLORS[[...host].reduce((n, c) => n + c.charCodeAt(0), 0) % COLORS.length];
  return (
    <span className="fn-ico" aria-hidden style={{ width: size, height: size, ...(src ? null : { background: color }) }}>
      {src
        // eslint-disable-next-line @next/next/no-img-element
        ? <img key={src} src={src} alt="" referrerPolicy="no-referrer" onError={() => fail(src)}
            onLoad={(e) => { if (e.currentTarget.naturalWidth < 2) fail(src); }} />
        : (title.trim()[0] ?? host[0] ?? "?").toUpperCase()}
    </span>
  );
}
