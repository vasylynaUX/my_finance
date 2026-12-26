"use client";

import { useEffect } from "react";

/** На телефоні діалог стоїть над клавіатурою: скільки екрана вона закрила, браузер каже через visualViewport. */
export function useKeyboardInset() {
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const root = document.documentElement;
    const set = () => {
      // Збільшення двома пальцями теж змінює visualViewport, але це не клавіатура.
      const kb = vv.scale > 1.05 ? 0 : Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
      root.style.setProperty("--kb", `${kb}px`);
      root.toggleAttribute("data-kb", kb > 120);
    };
    set();
    vv.addEventListener("resize", set);
    vv.addEventListener("scroll", set);
    return () => {
      vv.removeEventListener("resize", set);
      vv.removeEventListener("scroll", set);
      root.style.removeProperty("--kb");
      root.removeAttribute("data-kb");
    };
  }, []);
}
