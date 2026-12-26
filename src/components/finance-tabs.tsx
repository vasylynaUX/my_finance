"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export const FINANCE_TABS = [
  { href: "/finance/plan", label: "План" },
  { href: "/finance/overview", label: "Огляд" },
  { href: "/finance/categories", label: "Категорії" },
  { href: "/finance/operations", label: "Операції" },
  { href: "/finance/supplies", label: "Запаси" },
];

/** Вкладки розділу «Мої фінанси». Кожна вкладка має свою адресу, тож її можна відкрити за посиланням. */
export function FinanceTabs() {
  const path = usePathname();
  return (
    <div className="subnav">
      <div className="subnav-in">
        <p className="subnav-title">Мої фінанси</p>
        <nav className="seg tabs" aria-label="Вкладки «Мої фінанси»">
          {FINANCE_TABS.map((t) => (
            <Link key={t.href} href={t.href} aria-current={path === t.href ? "page" : undefined}>{t.label}</Link>
          ))}
        </nav>
      </div>
    </div>
  );
}
