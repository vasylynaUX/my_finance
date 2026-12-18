"use client";

import { useState } from "react";
import { useBudget } from "@/components/budget";
import { StarterCategories } from "@/components/starter";
import { GROUPS, type Category, type Group } from "@/lib/types";

function NameInput({ c }: { c: Category }) {
  const { updateCategory } = useBudget();
  const [v, setV] = useState(c.name);
  return (
    <input id={`name-${c.id}`} aria-label="Назва" className="input" value={v} maxLength={60}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => { const n = v.trim(); if (n && n !== c.name) updateCategory(c.id, { name: n }).catch(() => {}); else setV(c.name); }}
      onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} />
  );
}

export default function Categories() {
  const { categories, addCategories, updateCategory } = useBudget();
  const [name, setName] = useState("");
  const [grp, setGrp] = useState<Group>("variable");
  const [showArchived, setShowArchived] = useState(false);

  const visible = categories.filter((c) => showArchived || !c.archived).sort((a, b) => a.sort - b.sort);
  const archivedCount = categories.filter((c) => c.archived).length;

  return (
    <>
      <div className="pbar">
        <div>
          <h1>Категорії</h1>
          <div className="src">Постійний список, щоб місяці можна було порівнювати. Конкретну покупку пишіть у нотатці.</div>
        </div>
      </div>

      {!categories.length ? <StarterCategories /> : null}

      <form className="toolbar" onSubmit={async (e) => {
        e.preventDefault();
        const n = name.trim();
        if (!n) return;
        try { await addCategories([{ name: n, grp }]); setName(""); } catch {}
      }}>
        <div>
          <label className="label" htmlFor="c-name">Нова категорія</label>
          <input id="c-name" className="input" placeholder="Наприклад, Подарунки" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="c-grp">Група</label>
          <select id="c-grp" className="select" value={grp} onChange={(e) => setGrp(e.target.value as Group)}>
            {GROUPS.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
          </select>
        </div>
        <button className="btn">Додати</button>
      </form>

      <section className="section">
        <h2>
          Ваші категорії
          {archivedCount ? (
            <small><button className="link" onClick={() => setShowArchived(!showArchived)}>
              {showArchived ? "Сховати архів" : `Показати архів (${archivedCount})`}
            </button></small>
          ) : null}
        </h2>
        <div className="groups">
          {GROUPS.map((g) => {
            const cs = visible.filter((c) => c.grp === g.id);
            if (!cs.length) return null;
            return (
              <div className="group" key={g.id}>
                <header><span className="dot" style={{ background: `var(--g-${g.id})` }} /><b>{g.label}</b><span className="sum">{g.hint}</span></header>
                {cs.map((c) => (
                  <div className="row" key={c.id} style={{ display: "grid", gridTemplateColumns: "minmax(0,1.4fr) minmax(0,1fr) auto", gap: 8, alignItems: "center", opacity: c.archived ? 0.55 : 1 }}>
                    <NameInput c={c} />
                    <select id={`grp-${c.id}`} aria-label="Група" className="select" value={c.grp}
                      onChange={(e) => updateCategory(c.id, { grp: e.target.value as Group }).catch(() => {})}>
                      {GROUPS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
                    </select>
                    <button className="link" onClick={() => updateCategory(c.id, { archived: !c.archived }).catch(() => {})}>
                      {c.archived ? "Повернути" : "В архів"}
                    </button>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </section>
    </>
  );
}
