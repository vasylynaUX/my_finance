"use client";

import { useState } from "react";
import { useBudget } from "@/components/budget";
import { todayIso } from "@/lib/period";
import { GROUPS } from "@/lib/types";
import { money } from "@/lib/format";

export function QuickAdd() {
  const { activeCategories, addTxn, showToast } = useBudget();
  const [kind, setKind] = useState<"expense" | "income">("expense");
  const [amount, setAmount] = useState("");
  const [cat, setCat] = useState("");
  const [note, setNote] = useState("");
  const [date, setDate] = useState(todayIso());
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const n = Number(amount.replace(",", ".").replace(/\s/g, ""));
    if (!(n > 0)) return showToast("Вкажіть суму більшу за нуль");
    if (kind === "expense" && !cat) return showToast("Оберіть категорію");
    setBusy(true);
    try {
      await addTxn({ kind, amount: n, category_id: kind === "expense" ? cat : null, note: note.trim(), date });
      showToast(kind === "expense" ? `Додано витрату ${money(n)}` : `Додано дохід ${money(n)}`);
      setAmount(""); setNote("");
    } catch {} finally { setBusy(false); }
  }

  return (
    <form className="quick" onSubmit={submit} aria-label="Швидке додавання">
      <div className="seg wide" role="group" aria-label="Тип">
        <button type="button" aria-pressed={kind === "expense"} onClick={() => setKind("expense")}>Витрата</button>
        <button type="button" aria-pressed={kind === "income"} onClick={() => setKind("income")}>Дохід</button>
      </div>
      <div>
        <label className="label" htmlFor="qa-amount">Сума, ₴</label>
        <input id="qa-amount" className="input amount" inputMode="decimal" autoComplete="off" placeholder="0"
          value={amount} onChange={(e) => setAmount(e.target.value)} />
      </div>
      <div>
        <label className="label" htmlFor="qa-cat">Категорія</label>
        <select id="qa-cat" className="select" value={kind === "income" ? "" : cat} disabled={kind === "income"}
          onChange={(e) => setCat(e.target.value)}>
          <option value="">{kind === "income" ? "Дохід" : "Оберіть…"}</option>
          {GROUPS.map((g) => {
            const cs = activeCategories.filter((c) => c.grp === g.id);
            return cs.length ? (
              <optgroup key={g.id} label={g.label}>
                {cs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </optgroup>
            ) : null;
          })}
        </select>
      </div>
      <div className="wide">
        <label className="label" htmlFor="qa-note">Нотатка</label>
        <input id="qa-note" className="input" placeholder={kind === "income" ? "Зарплата, аванс…" : "Що купили"}
          value={note} onChange={(e) => setNote(e.target.value)} maxLength={140} />
      </div>
      <div>
        <label className="label" htmlFor="qa-date">Дата</label>
        <input id="qa-date" type="date" className="input" value={date} onChange={(e) => setDate(e.target.value || todayIso())} />
      </div>
      <button className="btn" disabled={busy}>Додати</button>
    </form>
  );
}
