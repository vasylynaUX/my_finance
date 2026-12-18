"use client";

import { useMemo, useState } from "react";
import { useBudget } from "@/components/budget";
import { PeriodBar } from "@/components/period-bar";
import { money } from "@/lib/format";
import { parseIso, MONTHS_NOM } from "@/lib/period";
import { GROUPS, type Txn } from "@/lib/types";

const WEEK = ["неділя", "понеділок", "вівторок", "середа", "четвер", "пʼятниця", "субота"];
const dayLabel = (iso: string) => {
  const d = parseIso(iso);
  return `${d.getDate()} ${MONTHS_NOM[d.getMonth()].toLowerCase()}, ${WEEK[d.getDay()]}`;
};

function EditRow({ t, onDone }: { t: Txn; onDone: () => void }) {
  const { activeCategories, catById, updateTxn } = useBudget();
  const [amount, setAmount] = useState(String(t.amount));
  const [cat, setCat] = useState(t.category_id ?? "");
  const [note, setNote] = useState(t.note);
  const [date, setDate] = useState(t.date);
  const cats = [...activeCategories];
  if (t.category_id && !cats.some((c) => c.id === t.category_id)) {
    const c = catById.get(t.category_id);
    if (c) cats.push(c);
  }
  async function save(e: React.FormEvent) {
    e.preventDefault();
    const n = Number(amount.replace(",", ".").replace(/\s/g, ""));
    if (!(n > 0)) return;
    try {
      await updateTxn(t.id, { amount: n, note: note.trim(), date, category_id: t.kind === "income" ? null : cat || null });
      onDone();
    } catch {}
  }
  return (
    <form className="edit" onSubmit={save}>
      <input id={`e-amt-${t.id}`} aria-label="Сума" className="input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
      {t.kind === "expense" ? (
        <select id={`e-cat-${t.id}`} aria-label="Категорія" className="select" value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="">Без категорії</option>
          {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      ) : <div className="note" style={{ alignSelf: "center" }}>Дохід</div>}
      <input id={`e-note-${t.id}`} aria-label="Нотатка" className="input" value={note} onChange={(e) => setNote(e.target.value)} maxLength={140} />
      <input id={`e-date-${t.id}`} aria-label="Дата" type="date" className="input" value={date} onChange={(e) => setDate(e.target.value || t.date)} />
      <button className="btn small">Зберегти</button>
      <button type="button" className="btn ghost small" onClick={onDone}>Скасувати</button>
    </form>
  );
}

export default function Operations() {
  const { txns, period, catById, activeCategories, deleteTxn, restoreTxn, showToast } = useBudget();
  const [scope, setScope] = useState<"period" | "all">("period");
  const [cat, setCat] = useState("");
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<string | null>(null);

  const list = useMemo(() => {
    const ql = q.trim().toLowerCase();
    return txns
      .filter((t) => scope === "all" || t.period === period)
      .filter((t) => !cat || (cat === "income" ? t.kind === "income" : t.category_id === cat))
      .filter((t) => !ql || t.note.toLowerCase().includes(ql) || (catById.get(t.category_id ?? "")?.name ?? "").toLowerCase().includes(ql))
      .sort((a, b) => (a.date === b.date ? b.created_at.localeCompare(a.created_at) : b.date.localeCompare(a.date)));
  }, [txns, scope, period, cat, q, catById]);

  const spent = list.filter((t) => t.kind === "expense").reduce((s, t) => s + t.amount, 0);
  const days = [...new Set(list.map((t) => t.date))];

  async function remove(id: string) {
    try {
      const t = await deleteTxn(id);
      if (t) showToast("Операцію видалено", { label: "Повернути", run: () => { restoreTxn(t).catch(() => {}); showToast("Повернуто"); } });
    } catch {}
  }

  return (
    <>
      <PeriodBar />
      <div className="toolbar">
        <div className="seg" role="group" aria-label="Діапазон" style={{ flex: "0 0 auto", alignSelf: "center" }}>
          <button aria-pressed={scope === "period"} onClick={() => setScope("period")}>Цей період</button>
          <button aria-pressed={scope === "all"} onClick={() => setScope("all")}>Увесь час</button>
        </div>
        <div>
          <label className="label" htmlFor="f-cat">Категорія</label>
          <select id="f-cat" className="select" value={cat} onChange={(e) => setCat(e.target.value)}>
            <option value="">Усі операції</option>
            <option value="income">Лише доходи</option>
            {GROUPS.map((g) => {
              const cs = activeCategories.filter((c) => c.grp === g.id);
              return cs.length ? <optgroup key={g.id} label={g.label}>{cs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup> : null;
            })}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="f-q">Пошук</label>
          <input id="f-q" className="input" placeholder="Нотатка або категорія" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>

      <section className="section">
        <h2>Операції <small>{list.length} шт. · витрати {money(spent)}</small></h2>
        {!list.length ? <p className="note">Тут поки порожньо. Додайте витрату на сторінці «Огляд».</p> : null}
        <div id="ops">
          {days.map((d) => (
            <div key={d}>
              <div className="day">{dayLabel(d)}</div>
              {list.filter((t) => t.date === d).map((t) =>
                editing === t.id ? <EditRow key={t.id} t={t} onDone={() => setEditing(null)} /> : (
                  <div className="op" key={t.id}>
                    <div className="what">
                      <span className="dot" style={{ background: t.kind === "income" ? "var(--ok)" : `var(--g-${catById.get(t.category_id ?? "")?.grp ?? "required"})` }} />
                      <div>
                        <b>{t.kind === "income" ? "Дохід" : catById.get(t.category_id ?? "")?.name ?? "Без категорії"}</b>
                        {t.note ? <small>{t.note}</small> : null}
                      </div>
                    </div>
                    <div className={`sum ${t.kind === "income" ? "amt-inc" : "amt-exp"}`}>{t.kind === "income" ? "+" : "−"}{money(t.amount)}</div>
                    <div className="acts">
                      <button className="link" onClick={() => setEditing(t.id)}>Змінити</button>
                      <button className="link" onClick={() => remove(t.id)}>Видалити</button>
                    </div>
                  </div>
                ))}
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
