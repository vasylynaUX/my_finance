"use client";

import { useState } from "react";
import { useBudget } from "@/components/budget";
import { useGoals } from "@/components/goals/provider";
import { Ui } from "@/components/ui/icons";
import { ConfirmDelete, Modal } from "@/components/ui/kit";
import { byMonths, dayLabel, dayWord, DURATIONS, HABIT_COLORS, HABIT_IDEAS, habitDays, habitInYear, habitStats, sortByOrder, type Habit } from "@/lib/goals";

/** Довші звички показуються по місяцях на всю ширину. */
const LONG = 120;

/** Трекер звичок: у кожної звички своя тривалість і дата старту, один кружечок — один день. */
export function Habits({ year }: { year: number }) {
  const g = useGoals();
  const { today } = useBudget();
  const habits = sortByOrder(g.habits.filter((h) => habitInYear(h, year)));
  const short = habits.filter((h) => h.days <= LONG);
  const long = habits.filter((h) => h.days > LONG);
  const [edit, setEdit] = useState<Habit | null>(null);
  const [draft, setDraft] = useState("");
  const start = today.slice(0, 4) === String(year) ? today : `${year}-01-01`;

  return (
    <div className="habits-wrap">
      <div className="habits-main">
        {!habits.length ? (
          <div className="card pad" style={{ alignItems: "flex-start" }}>
            <h2>Звичок на {year} ще немає</h2>
            <p className="lb" style={{ margin: 0 }}>Створи першу звичку праворуч або вибери з готових ідей. Кожен день, коли звичку виконано, зафарбовуй кружечок.</p>
          </div>
        ) : null}
        {short.length ? <div className="habit-cols">{short.map((h) => <HabitCard key={h.id} habit={h} onEdit={() => setEdit(h)} />)}</div> : null}
        {long.map((h) => <HabitCard key={h.id} habit={h} onEdit={() => setEdit(h)} />)}
      </div>
      <aside className="habits-side">
        <NewHabit key={draft} draft={draft} start={start} />
        <div className="card pad">
          <div><h3>Готові ідеї</h3><p className="lb" style={{ margin: "4px 0 0" }}>Натисни, щоб підставити в форму</p></div>
          {HABIT_IDEAS.map((grp) => (
            <div key={grp.name} className="field" style={{ gap: 6 }}>
              <span className="lb">{grp.name}</span>
              <div className="chips">{grp.items.map((t) => <button key={t} type="button" onClick={() => setDraft(t)}>{t}</button>)}</div>
            </div>
          ))}
        </div>
      </aside>
      {edit ? <HabitForm habit={edit} onClose={() => setEdit(null)} /> : null}
    </div>
  );
}

function HabitCard({ habit, onEdit }: { habit: Habit; onEdit: () => void }) {
  const g = useGoals();
  const { today } = useBudget();
  const checks = new Set(g.checks.filter((c) => c.habit_id === habit.id).map((c) => c.day));
  const days = habitDays(habit, checks, today);
  const s = habitStats(habit, checks, today);
  const year = Number(habit.start_date.slice(0, 4));
  const dot = (d: (typeof days)[number], small = false) => (
    <button key={d.day} type="button" className={`hd${small ? " sm" : ""}${d.done ? " on" : ""}${d.today ? " today" : ""}`}
      style={d.done ? { background: habit.color } : undefined}
      disabled={d.future} aria-pressed={d.done} aria-label={`${habit.name}, ${dayLabel(d.day)}${d.today ? " (сьогодні)" : ""}`}
      title={dayLabel(d.day)}
      onClick={() => g.toggleCheck(habit.id, d.day).catch(() => {})} />
  );
  return (
    <article className={`card habit${habit.days > LONG ? " long" : ""}`} aria-label={habit.name}>
      <div className="row" style={{ flexWrap: "nowrap" }}>
        <span className="dot" style={{ background: habit.color }} />
        <h3 className="spacer">{habit.name}</h3>
        <button type="button" className="ib small" aria-label={`Змінити звичку «${habit.name}»`} onClick={onEdit}><Ui k="pen" /></button>
      </div>
      <span className="lb">з {dayLabel(habit.start_date, year)} · {habit.days} {dayWord(habit.days)}{s.finished ? " · завершено" : ""}</span>
      <div className="habit-stats">
        <span>Серія <b>{s.streak} {dayWord(s.streak)}</b></span>
        <span>Виконано <b>{s.pct}%</b></span>
        <span className="lb">{s.finished ? `${s.done} з ${habit.days}` : `ще ${s.left} ${dayWord(s.left)}`}</span>
      </div>
      {habit.days > LONG ? (
        <div className="hd-months">
          {byMonths(days).map((m) => (
            <div key={m.key} className="hd-month"><span className="lb">{m.label}</span><div>{m.days.map((d) => dot(d, true))}</div></div>
          ))}
        </div>
      ) : <div className="hd-grid">{days.map((d) => dot(d))}</div>}
    </article>
  );
}

function Duration({ days, setDays }: { days: number; setDays: (n: number) => void }) {
  const custom = !DURATIONS.includes(days);
  const [own, setOwn] = useState(custom);
  return (
    <fieldset className="field"><legend className="lb">Скільки днів</legend>
      <div className="chips">
        {DURATIONS.map((d) => <button key={d} type="button" aria-pressed={!own && days === d} onClick={() => { setOwn(false); setDays(d); }} style={{ "--c": "#7C5CFA" } as React.CSSProperties}>{d} {dayWord(d)}</button>)}
        <button type="button" aria-pressed={own} onClick={() => setOwn(true)} style={{ "--c": "#7C5CFA" } as React.CSSProperties}>Своя</button>
      </div>
      {own ? <input className="input" type="number" min={1} max={366} aria-label="Своя кількість днів" value={days} onChange={(e) => setDays(Math.max(1, Math.min(366, Number(e.target.value) || 1)))} /> : null}
    </fieldset>
  );
}

function Colors({ color, setColor }: { color: string; setColor: (c: string) => void }) {
  return (
    <fieldset className="field"><legend className="lb">Колір</legend>
      <div className="swatches">
        {HABIT_COLORS.map((c) => <button key={c} type="button" aria-label={`Колір ${c}`} aria-pressed={color === c} onClick={() => setColor(c)} style={{ background: c, width: 36, height: 36, borderRadius: 999 }} />)}
      </div>
    </fieldset>
  );
}

function NewHabit({ draft, start }: { draft: string; start: string }) {
  const g = useGoals();
  const [name, setName] = useState(draft);
  const [days, setDays] = useState(30);
  const [from, setFrom] = useState(start);
  const [color, setColor] = useState(HABIT_COLORS[0]);
  const [busy, setBusy] = useState(false);
  async function add() {
    if (!name.trim() || !from) return;
    setBusy(true);
    try { await g.addHabit({ name: name.trim(), days, start_date: from, color }); setName(""); } catch {} finally { setBusy(false); }
  }
  return (
    <form className="card pad" onSubmit={(e) => { e.preventDefault(); add(); }} aria-labelledby="new-habit">
      <h3 id="new-habit">Нова звичка</h3>
      <label className="field"><span className="lb">Назва</span>
        <input className="input" value={name} maxLength={60} autoFocus={!!draft} placeholder="Наприклад, «Без кави після 14:00»" onChange={(e) => setName(e.target.value)} /></label>
      <Duration days={days} setDays={setDays} />
      <label className="field"><span className="lb">Початок</span><input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
      <Colors color={color} setColor={setColor} />
      <button type="submit" className="btn pri" disabled={busy || !name.trim()}>Почати звичку</button>
    </form>
  );
}

function HabitForm({ habit, onClose }: { habit: Habit; onClose: () => void }) {
  const g = useGoals();
  const [name, setName] = useState(habit.name);
  const [days, setDays] = useState(habit.days);
  const [from, setFrom] = useState(habit.start_date);
  const [color, setColor] = useState(habit.color);
  async function save() {
    if (!name.trim() || !from) return;
    await g.updateHabit(habit.id, { name: name.trim(), days, start_date: from, color }).catch(() => {});
    onClose();
  }
  return (
    <Modal title="Звичка" onClose={onClose} width={480}
      footer={<><ConfirmDelete question="Видалити звичку разом з відмітками?" onYes={() => { onClose(); g.removeHabit(habit.id).catch(() => {}); }} />
        <span className="spacer" /><button type="button" className="btn" onClick={onClose}>Скасувати</button>
        <button type="button" className="btn pri" disabled={!name.trim()} onClick={save}>Зберегти</button></>}>
      <label className="field"><span className="lb">Назва</span><input className="input" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} /></label>
      <Duration days={days} setDays={setDays} />
      <label className="field"><span className="lb">Початок</span><input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
      <Colors color={color} setColor={setColor} />
    </Modal>
  );
}
