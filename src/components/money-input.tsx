"use client";

import { useState } from "react";

/** Поле суми, що зберігає значення, коли користувач виходить із поля або натискає Enter. */
export function MoneyInput({ id, value, onSave, label }: { id: string; value: number; onSave: (n: number) => void; label: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? (value ? String(value) : "");
  const commit = () => {
    if (draft === null) return;
    const n = Number(draft.replace(",", ".").replace(/\s/g, "")) || 0;
    setDraft(null);
    if (n >= 0 && n !== value) onSave(n);
  };
  return (
    <input id={id} aria-label={label} className="input" inputMode="decimal" autoComplete="off" placeholder="0"
      value={shown} onFocus={() => setDraft(shown)} onChange={(e) => setDraft(e.target.value)}
      onBlur={commit} onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} />
  );
}
