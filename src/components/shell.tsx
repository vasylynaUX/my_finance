"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BudgetProvider, useBudget } from "@/components/budget";
import { BrandLogo } from "@/components/ui/brand-logo";
import { Ui } from "@/components/ui/icons";
import { DEMO } from "@/lib/store";

// Чотири розділи «Простору». «Мої фінанси» має власні вкладки (див. finance-tabs).
const NAV = [
  { href: "/finance/plan", section: "/finance", label: "Мої фінанси", icon: "wallet" as const },
  { href: "/goals", section: "/goals", label: "Цілі", icon: "target" as const },
  { href: "/wishlist", section: "/wishlist", label: "Вішліст", icon: "gift" as const },
  { href: "/finds", section: "/finds", label: "Знахідки", icon: "bookmark" as const },
];

function Frame({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { signOut, toast, ready, error } = useBudget();
  return (
    <>
      <header className="top">
        <div className="top-in">
          <Link href="/finance/plan" className="brand"><BrandLogo />ПРОСТІР</Link>
          <nav className="nav" aria-label="Головне меню">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} aria-current={path === n.section || path.startsWith(n.section + "/") ? "page" : undefined}><span className="nav-ico"><Ui k={n.icon} size={22} /></span>{n.label}</Link>
            ))}
          </nav>
          <div className="top-end">
            {DEMO ? <span className="lb">Демо</span> : null}
            <Link href="/account" className="linkbtn" aria-current={path === "/account" || path === "/access" ? "page" : undefined}>Акаунт</Link>
            <button type="button" className="linkbtn" onClick={signOut}>Вийти</button>
          </div>
        </div>
      </header>
      {error ? <div className="wrap"><div className="warn" role="alert">Не вдалося завантажити дані: {error}</div></div>
        : !ready ? <p className="wrap lb">Завантажую ваші дані…</p> : null}
      {/* Сторінка рендериться завжди (так Next перевіряє миттєву навігацію), але видно її лише з даними. */}
      <div hidden={!ready || !!error}>{children}</div>
      {toast ? (
        <div className="toast" role="status" key={toast.id}>
          <span>{toast.msg}</span>
          {toast.action ? <button type="button" onClick={toast.action.run}>{toast.action.label}</button> : null}
        </div>
      ) : null}
    </>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  return <BudgetProvider><Frame>{children}</Frame></BudgetProvider>;
}
