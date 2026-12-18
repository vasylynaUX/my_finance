"use client";

import { useState } from "react";
import { useBudget, type MoveMode } from "@/components/budget";
import { money } from "@/lib/format";
import { periodLabel, shiftPeriod } from "@/lib/period";
import { CatIcon, iconFor } from "./icons";
import { Modal } from "./modal";

const word = (n: number) => (n % 10 === 1 && n % 100 !== 11 ? "витрату" : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? "витрати" : "витрат");

/** Перенесення або копіювання вибраних витрат (їхнього плану) в інший період. */
export function MoveDialog({ ids, onClose, onDone }: { ids: string[]; onClose: () => void; onDone: () => void }) {
  const { period, catById, plans, movePlans, showToast } = useBudget();
  const next = shiftPeriod(period, 1);
  const prev = shiftPeriod(period, -1);
  const [target, setTarget] = useState(next);
  const [other, setOther] = useState(shiftPeriod(period, 2));
  const [mode, setMode] = useState<MoveMode>("move");
  const [busy, setBusy] = useState(false);

  const cats = ids.map((id) => catById.get(id)).filter((c): c is NonNullable<typeof c> => !!c);
  const amountOf = (id: string) => plans.find((p) => p.period === period && p.category_id === id)?.amount ?? 0;
  const total = ids.reduce((s, id) => s + amountOf(id), 0);
  const options = Array.from({ length: 12 }, (_, i) => shiftPeriod(period, i - 4)).filter((p) => p !== period && p !== next && p !== prev);
  const dest = target === "other" ? other : target;

  async function run() {
    setBusy(true);
    try {
      await movePlans(ids, period, dest, mode);
      showToast(`${mode === "move" ? "Перенесено" : "Скопійовано"} ${ids.length} ${word(ids.length)} в ${periodLabel(dest)}`);
      onDone();
    } catch { setBusy(false); }
  }

  const opt = (value: string, title: string, sub: string) => (
    <label className="pl-opt" data-on={target === value}>
      <input type="radio" name="move-target" checked={target === value} onChange={() => setTarget(value)} />
      <span><b>{title}</b><small>{sub}</small></span>
    </label>
  );

  return (
    <Modal title="Перенести в інший період" sub={`Вибрано ${ids.length} ${word(ids.length)} · план ${money(total)}`} onClose={onClose}
      footer={
        <>
          <span style={{ flex: 1 }} />
          <button type="button" className="pl-btn" onClick={onClose}>Скасувати</button>
          <button type="button" className="pl-btn pri" disabled={busy || !ids.length} onClick={run}>
            {mode === "move" ? "Перенести" : "Скопіювати"} {ids.length} {word(ids.length)}
          </button>
        </>
      }>
      <div className="pl-form">
        <ul className="pl-mini-list">
          {cats.map((c) => (
            <li key={c.id}><CatIcon k={iconFor(c)} grp={c.grp} size={32} /><span>{c.name}</span><b>{money(amountOf(c.id))}</b></li>
          ))}
        </ul>
        <fieldset className="pl-field">
          <legend className="label">Куди</legend>
          <div className="pl-opts">
            {opt(next, "Наступний період", periodLabel(next))}
            {opt(prev, "Попередній період", periodLabel(prev))}
            <label className="pl-opt" data-on={target === "other"}>
              <input type="radio" name="move-target" checked={target === "other"} onChange={() => setTarget("other")} />
              <span><b>Інший період</b>
                <select aria-label="Інший період" className="select" value={other}
                  onFocus={() => setTarget("other")} onChange={(e) => { setOther(e.target.value); setTarget("other"); }}>
                  {options.map((p) => <option key={p} value={p}>{periodLabel(p)}</option>)}
                </select>
              </span>
            </label>
          </div>
        </fieldset>
        <div className="seg pl-seg" role="group" aria-label="Що зробити">
          <button type="button" aria-pressed={mode === "move"} onClick={() => setMode("move")}>Перенести</button>
          <button type="button" aria-pressed={mode === "copy"} onClick={() => setMode("copy")}>Скопіювати</button>
        </div>
        <p className="note" style={{ margin: 0 }}>
          {mode === "move"
            ? "«Перенести» прибере витрати з цього періоду. План і позначка «оплачено» перейдуть разом з ними."
            : "«Скопіювати» залишить витрати тут і додасть такий самий план у вибраний період."}
        </p>
      </div>
    </Modal>
  );
}
