"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BudgetProvider, useBudget } from "@/components/budget";
import { DEMO } from "@/lib/store";

const NAV = [
  { href: "/", label: "Огляд" },
  { href: "/plan", label: "План" },
  { href: "/operations", label: "Операції" },
  { href: "/categories", label: "Категорії" },
];

function Frame({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { signOut, toast, toastAction, ready, error } = useBudget();
  return (
    <>
      <header className="top">
        <div className="wrap">
          <div className="brand"><i aria-hidden />Мій бюджет</div>
          <nav className="nav" aria-label="Розділи">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} aria-current={path === n.href ? "page" : undefined}>{n.label}</Link>
            ))}
          </nav>
          <div className="spacer" />
          {DEMO ? <span className="note">Демо-режим</span> : <button className="link" onClick={signOut}>Вийти</button>}
        </div>
      </header>
      <main className="wrap" style={{ paddingBottom: 64 }}>
        {error ? <div className="warn">Не вдалося завантажити дані: {error}</div> : null}
        {ready ? children : <p className="note" style={{ paddingTop: 40 }}>Завантажую ваші дані…</p>}
      </main>
      {toast ? (
        <div className="toast" role="status">
          <span>{toast}</span>
          {toastAction ? <button onClick={toastAction.run}>{toastAction.label}</button> : null}
        </div>
      ) : null}
    </>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  return <BudgetProvider><Frame>{children}</Frame></BudgetProvider>;
}
