"use client";

import Link from "next/link";
import { useState } from "react";
import { useBudget } from "@/components/budget";
import { STARTER_CATEGORIES } from "@/lib/types";

export function StarterCategories() {
  const { addCategories } = useBudget();
  const [busy, setBusy] = useState(false);
  return (
    <div className="empty">
      <h2>Почнімо з категорій</h2>
      <p>
        Я підготувала {STARTER_CATEGORIES.length} постійних категорій за вашою таблицею: оренда, продукти, пальне, «Хочу»,
        кредитка та інші. Їх можна буде перейменувати, додати нові чи сховати зайві.
      </p>
      <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
        <button className="btn" disabled={busy}
          onClick={async () => { setBusy(true); try { await addCategories(STARTER_CATEGORIES); } catch {} finally { setBusy(false); } }}>
          Додати стартові категорії
        </button>
        <Link className="btn ghost" href="/categories" style={{ display: "inline-grid", placeItems: "center", textDecoration: "none" }}>
          Створити свої
        </Link>
      </div>
    </div>
  );
}
