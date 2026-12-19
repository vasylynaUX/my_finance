"use client";

import { useState } from "react";
import { safeHref } from "@/lib/wishlist";

/** Фото товару або заглушка; фото з чужих сайтів вантажимо без referrer, щоб їх частіше показували. */
export function Thumb({ src, size }: { src: string; size: number }) {
  const [bad, setBad] = useState(false);
  const url = safeHref(src);
  return (
    <span className="wl-thumb" style={{ width: size, height: size }}>
      {url && !bad
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={url} alt="" referrerPolicy="no-referrer" loading="lazy" onError={() => setBad(true)} />
        : <svg width={Math.round(size * 0.4)} height={Math.round(size * 0.4)} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden><rect x="3" y="4" width="18" height="16" rx="3" /><circle cx="9" cy="10" r="2" /><path d="M21 16l-5-5-9 9" /></svg>}
    </span>
  );
}

export function Switch({ label, on, onChange, hint }: { label: string; on: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} className="wl-switch" onClick={() => onChange(!on)}>
      <span className="wl-track" aria-hidden><span /></span>
      <span className="wl-switch-text"><span>{label}</span>{hint ? <small>{hint}</small> : null}</span>
    </button>
  );
}
