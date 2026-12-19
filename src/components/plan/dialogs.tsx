"use client";

import { useState } from "react";
import { useBudget, type MoveMode } from "@/components/budget";
import { CatIcon, Ui, iconFor } from "@/components/ui/icons";
import { Modal } from "@/components/ui/kit";
import { money } from "@/lib/format";
import { periodTotals, plural, visibleIn } from "@/lib/logic";
import { periodLabel, periodOf, periodRange, samePeriodLastMonth, shiftPeriod } from "@/lib/period";

const words = (n: number) => `${n} ${plural(n, "витрата", "витрати", "витрат")}`;

/** «Витрати на період»: які витрати є в плані цього періоду. */
export function PeriodPicker({ onClose, onCreate }: { onClose: () => void; onCreate: () => void }) {
  const b = useBudget();
  const { period, groupsSorted, catsOf, setVisible, showToast } = b;
  const all = groupsSorted.flatMap((g) => catsOf(g.id));
  const [on, setOn] = useState(() => new Set(all.filter((c) => visibleIn(b, c, period)).map((c) => c.id)));
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const match = (name: string) => name.toLowerCase().includes(q.trim().toLowerCase());
  const set = (ids: string[], v: boolean) => setOn((s) => { const n = new Set(s); ids.forEach((id) => (v ? n.add(id) : n.delete(id))); return n; });

  async function apply() {
    setBusy(true);
    try {
      await setVisible(period, [...on]);
      showToast(`У плані ${words(on.size)}`);
      onClose();
    } catch { setBusy(false); }
  }

  return (
    <Modal title="Витрати на період" sub={`${periodLabel(period)} · лише вибрані будуть у плані`} onClose={onClose}
      footer={
        <>
          <span className="lb spacer">Вибрано <b style={{ color: "var(--ink)" }}>{on.size} з {all.length}</b></span>
          <button type="button" className="btn" onClick={onClose}>Скасувати</button>
          <button type="button" className="btn pri" disabled={busy} onClick={apply}>Застосувати</button>
        </>
      }>
      <label className="search"><Ui k="search" /><input aria-label="Пошук витрат" placeholder="Знайти витрату" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      <div className="row">
        <button type="button" className="btn small" onClick={() => {
          const prev = samePeriodLastMonth(period);
          setOn(new Set(all.filter((c) => visibleIn(b, c, prev)).map((c) => c.id)));
        }}>Як у минулому періоді</button>
        <button type="button" className="btn small" onClick={() => set(all.map((c) => c.id), true)}>Вибрати всі</button>
        <button type="button" className="btn small" onClick={() => set(all.map((c) => c.id), false)}>Зняти всі</button>
      </div>
      {groupsSorted.map((g) => {
        const cs = catsOf(g.id).filter((c) => match(c.name));
        if (!cs.length) return null;
        const allOn = cs.every((c) => on.has(c.id));
        return (
          <div key={g.id} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div className="row" style={{ paddingTop: 6 }}>
              <span className="dot" style={{ background: g.color, width: 8, height: 8 }} />
              <span className="spacer" style={{ fontSize: 13, fontWeight: 600, color: "#C9CBD1" }}>{g.name}</span>
              <button type="button" className="btn small" style={{ border: 0, background: "transparent", color: "var(--muted)" }}
                onClick={() => set(cs.map((c) => c.id), !allOn)}>{allOn ? "Зняти всі" : "Вибрати всі"}</button>
            </div>
            <div className="pick-grid">
              {cs.map((c) => (
                <label key={c.id} className="pick-item" style={{ ["--c" as string]: g.color }}>
                  <CatIcon k={iconFor(c)} color={g.color} size={34} />
                  <span>{c.name}</span>
                  <input type="checkbox" className="sel" checked={on.has(c.id)} onChange={(e) => set([c.id], e.target.checked)} aria-label={c.name} />
                </label>
              ))}
            </div>
          </div>
        );
      })}
      <button type="button" className="dashed" onClick={onCreate}><Ui k="plus" />Нова витрата</button>
    </Modal>
  );
}

/** Перенести або скопіювати вибрані витрати в інший період. */
export function MoveDialog({ ids, onClose, onDone }: { ids: string[]; onClose: () => void; onDone: () => void }) {
  const b = useBudget();
  const { period, movePlans, showToast, setPeriod } = b;
  const t = periodTotals(b, period);
  const rows = t.rows.filter((r) => ids.includes(r.cat.id));
  const next = shiftPeriod(period, 1);
  const prev = shiftPeriod(period, -1);
  const [target, setTarget] = useState<"next" | "prev" | "other">("next");
  const [other, setOther] = useState(periodRange(shiftPeriod(period, 2)).start);
  const [mode, setMode] = useState<MoveMode>("move");
  const [busy, setBusy] = useState(false);
  const otherPeriod = other ? periodOf(other) : period;
  const to = target === "next" ? next : target === "prev" ? prev : otherPeriod;
  const sumPlan = rows.reduce((s, r) => s + r.plan, 0);

  async function go() {
    if (to === period) return;
    setBusy(true);
    try {
      await movePlans(ids, period, to, mode);
      showToast(`${mode === "move" ? "Перенесено" : "Скопійовано"} в ${periodLabel(to)}: ${words(ids.length)}`, {
        label: "Відкрити", run: () => setPeriod(to),
      });
      onDone();
    } catch { setBusy(false); }
  }

  return (
    <Modal title="Перенести в інший період" sub={`Вибрано ${words(ids.length)} · план ${money(sumPlan)}`} onClose={onClose}
      footer={
        <>
          <span className="spacer" />
          <button type="button" className="btn" onClick={onClose}>Скасувати</button>
          <button type="button" className="btn pri" disabled={busy || to === period} onClick={go}>
            {mode === "move" ? "Перенести" : "Скопіювати"} {words(ids.length)}
          </button>
        </>
      }>
      <div style={{ borderRadius: 14, background: "var(--surf2)" }}>
        {rows.map((r, i) => (
          <div key={r.cat.id} className="row" style={{ padding: "10px 14px", borderTop: i ? "1px solid var(--line)" : 0, flexWrap: "nowrap" }}>
            <CatIcon k={iconFor(r.cat)} color={r.group.color} size={34} /><span className="spacer">{r.cat.name}</span><b className="num">{money(r.plan)}</b>
          </div>
        ))}
      </div>
      <fieldset className="field" style={{ gap: 8 }}>
        <legend className="lb">Куди</legend>
        <label className="pick"><input type="radio" name="to" checked={target === "next"} onChange={() => setTarget("next")} />
          <span>Наступний період<small>{periodLabel(next)}</small></span></label>
        <label className="pick"><input type="radio" name="to" disabled />
          <span>Поточний період<small>{periodLabel(period)} · вони вже тут</small></span></label>
        <label className="pick"><input type="radio" name="to" checked={target === "prev"} onChange={() => setTarget("prev")} />
          <span>Попередній період<small>{periodLabel(prev)}</small></span></label>
        <label className="pick"><input type="radio" name="to" checked={target === "other"} onChange={() => setTarget("other")} />
          <span>Інший період…<small>{target === "other" ? periodLabel(otherPeriod) : "вибрати дату в календарі"}</small></span>
          {target === "other" ? <input type="date" className="input" aria-label="Дата в потрібному періоді" style={{ width: 170 }} value={other} onChange={(e) => setOther(e.target.value)} /> : null}
        </label>
      </fieldset>
      <div className="seg dark grid2" role="radiogroup" aria-label="Що зробити">
        <button type="button" role="radio" aria-checked={mode === "move"} onClick={() => setMode("move")}>Перенести</button>
        <button type="button" role="radio" aria-checked={mode === "copy"} onClick={() => setMode("copy")}>Скопіювати</button>
      </div>
      <p className="lb" style={{ margin: 0, lineHeight: 1.5 }}>
        {mode === "move" ? "«Перенести» прибере витрати з цього періоду. План, факт і позначка «оплачено» перейдуть разом з ними."
          : "«Скопіювати» лишить витрати тут і додасть їх з тим самим планом у вибраний період."}
      </p>
    </Modal>
  );
}

/** «Перенести план» з іншого періоду в поточний. */
export function ImportDialog({ onClose }: { onClose: () => void }) {
  const b = useBudget();
  const { period, importPlan, showToast } = b;
  const same = samePeriodLastMonth(period);
  const options = [
    ...(same !== shiftPeriod(period, -1) ? [{ p: same, sub: "той самий період минулого місяця" }] : []),
    { p: shiftPeriod(period, -1), sub: "попередній період" },
    { p: shiftPeriod(period, -2), sub: "" },
    { p: shiftPeriod(period, -3), sub: "" },
    { p: shiftPeriod(period, -4), sub: "" },
  ].filter((o, i, all) => all.findIndex((x) => x.p === o.p) === i).slice(0, 4);
  const older = Array.from({ length: 24 }, (_, i) => shiftPeriod(period, -(i + 1))).filter((p) => !options.some((o) => o.p === p));
  const [from, setFrom] = useState(options[0].p);
  const [what, setWhat] = useState({ amounts: true, composition: true, incomes: true, paid: false });
  const [replace, setReplace] = useState(false);
  const [busy, setBusy] = useState(false);
  const info = (p: string) => { const t = periodTotals(b, p); return `${money(t.planned)} · ${words(t.rows.length)}`; };

  async function go() {
    setBusy(true);
    try {
      await importPlan({ from, to: period, ...what, replace });
      showToast(`План перенесено з ${periodLabel(from)}`);
      onClose();
    } catch { setBusy(false); }
  }

  const checks: [keyof typeof what, string, string][] = [
    ["amounts", "Суми плану витрат", "план кожної витрати"],
    ["composition", "Склад витрат періоду", "які витрати показувати"],
    ["incomes", "Очікувані доходи", "зарплата, аванс"],
    ["paid", "Позначки «Оплачено»", "зазвичай не потрібні"],
  ];

  return (
    <Modal title="Перенести план" sub={`у період ${periodLabel(period)}`} onClose={onClose}
      footer={
        <>
          <span className="spacer" />
          <button type="button" className="btn" onClick={onClose}>Скасувати</button>
          <button type="button" className="btn pri" disabled={busy || !Object.values(what).some(Boolean)} onClick={go}>Перенести план</button>
        </>
      }>
      <fieldset className="field" style={{ gap: 8 }}>
        <legend className="lb">З якого періоду</legend>
        {options.map((o) => (
          <label key={o.p} className="pick">
            <input type="radio" name="src" checked={from === o.p} onChange={() => setFrom(o.p)} />
            <span>{periodLabel(o.p)}{o.sub ? <small>{o.sub}</small> : null}</span>
            <span className="lb num" style={{ flex: "none", color: "#C9CBD1" }}>{info(o.p)}</span>
          </label>
        ))}
        <label className="search" style={{ height: 44, borderStyle: "dashed" }}>
          <Ui k="cal" />
          <select aria-label="Інший період" value={options.some((o) => o.p === from) ? "" : from} onChange={(e) => e.target.value && setFrom(e.target.value)}>
            <option value="">Інший період…</option>
            {older.map((p) => <option key={p} value={p}>{periodLabel(p)} · {info(p)}</option>)}
          </select>
        </label>
      </fieldset>
      <fieldset className="field" style={{ gap: 8 }}>
        <legend className="lb">Що перенести</legend>
        {checks.map(([k, t, h]) => (
          <label key={k} className="toggle" style={{ minHeight: 48 }}>
            <input type="checkbox" className="sel" checked={what[k]} onChange={(e) => setWhat({ ...what, [k]: e.target.checked })} />
            <span>{t}</span><span className="lb">{h}</span>
          </label>
        ))}
      </fieldset>
      <div className="field">
        <span className="lb">Якщо тут уже є план</span>
        <div className="seg dark grid2" role="radiogroup" aria-label="Якщо тут уже є план">
          <button type="button" role="radio" aria-checked={!replace} onClick={() => setReplace(false)}>Заповнити лише порожні</button>
          <button type="button" role="radio" aria-checked={replace} onClick={() => setReplace(true)}>Замінити все</button>
        </div>
      </div>
    </Modal>
  );
}
