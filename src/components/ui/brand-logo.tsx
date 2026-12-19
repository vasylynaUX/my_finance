"use client";

import { useId, useSyncExternalStore } from "react";

// Знак «Простір»: планета з кільцем і супутником, що обертається по орбіті.
// Супутник рендериться двічі (перед планетою і за нею), щоб «ховатися» за нею на задній половині орбіти.

const RING = "A12 3 0 0 1";
const FRONT = `M28 16${RING} 4 16`;
const BACK = `M4 16${RING} 28 16`;
const ORBIT = `${FRONT}${RING} 28 16`;
const DUR = "6s";

const query = "(prefers-reduced-motion: reduce)";
function subscribe(cb: () => void) {
  const m = window.matchMedia(query);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
}
const useReducedMotion = () =>
  useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false);

export function BrandLogo({ size = 32, animated = true }: { size?: number; animated?: boolean }) {
  const id = "orbit" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const still = useReducedMotion() || !animated;
  const motion = (
    <animateMotion dur={DUR} repeatCount="indefinite">
      <mpath href={`#${id}`} />
    </animateMotion>
  );
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden style={{ flex: "none" }}>
      <rect width="32" height="32" rx="9" fill="var(--acc)" />
      <g transform="rotate(-25 16 16)" fill="none" strokeLinecap="round">
        <path id={id} d={ORBIT} />
        <path d={BACK} stroke="#fff" strokeWidth="1.8" opacity=".55" />
        {still ? null : (
          <circle r="1.9" fill="#fff" opacity="0">
            {motion}
            <animate attributeName="opacity" dur={DUR} repeatCount="indefinite" calcMode="discrete" keyTimes="0;.5" values="0;.75" />
          </circle>
        )}
        <circle cx="16" cy="16" r="6.4" fill="#fff" />
        <path d={FRONT} stroke="var(--acc)" strokeWidth="3.2" strokeLinecap="butt" />
        <path d={FRONT} stroke="#fff" strokeWidth="1.8" />
        {still ? (
          <circle cx="9" cy="18.4" r="2.3" fill="#fff" stroke="var(--acc)" strokeWidth="1.4" />
        ) : (
          <circle r="2.3" fill="#fff" stroke="var(--acc)" strokeWidth="1.4">
            {motion}
            <animate attributeName="opacity" dur={DUR} repeatCount="indefinite" calcMode="discrete" keyTimes="0;.5" values="1;0" />
          </circle>
        )}
      </g>
    </svg>
  );
}
