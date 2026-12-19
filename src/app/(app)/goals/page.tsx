"use client";

import { useEffect, useState } from "react";
import { useBudget } from "@/components/budget";
import { GoalLists } from "@/components/goals/goal-lists";
import { Habits } from "@/components/goals/habits";
import { Mandala } from "@/components/goals/mandala";
import { Moodboard } from "@/components/goals/moodboard";
import { GoalsProvider, useGoals } from "@/components/goals/provider";
import { Ui } from "@/components/ui/icons";
import { defaultYear } from "@/lib/goals";

type Tab = "mood" | "goals" | "mandala" | "habits";
const TABS: { key: Tab; label: string }[] = [
  { key: "mood", label: "Мудборд" },
  { key: "goals", label: "Список цілей" },
  { key: "mandala", label: "Мандала" },
  { key: "habits", label: "Трекер звичок" },
];
const TAB_KEY = "goals-tab";

export default function GoalsPage() {
  return <GoalsProvider><Goals /></GoalsProvider>;
}

function Goals() {
  const { today } = useBudget();
  const g = useGoals();
  const [year, setYear] = useState(() => defaultYear(today));
  const [tab, setTab] = useState<Tab>("mood");
  useEffect(() => {
    try {
      const t = sessionStorage.getItem(TAB_KEY) as Tab | null;
      // Вкладка, відкрита перед переходом на іншу сторінку, відкривається знову.
      if (t && TABS.some((x) => x.key === t)) setTab(t); // eslint-disable-line react-hooks/set-state-in-effect
    } catch {}
  }, []);
  const pick = (t: Tab) => { setTab(t); try { sessionStorage.setItem(TAB_KEY, t); } catch {} };

  return (
    <main className="wrap">
      <div className="pbar">
        <div className="page-title">
          <h1>Цілі на {year}</h1>
          <WordOfYear year={year} />
        </div>
        <div className="spacer" />
        <div className="row" style={{ flexWrap: "nowrap" }}>
        <button type="button" className="round" aria-label="Попередній рік" onClick={() => setYear(year - 1)}><Ui k="left" size={18} /></button>
        <span className="num" style={{ fontWeight: 600, minWidth: 44, textAlign: "center" }}>{year}</span>
        <button type="button" className="round" aria-label="Наступний рік" onClick={() => setYear(year + 1)}><Ui k="right" size={18} /></button>
        </div>
      </div>
      <div className="seg" role="tablist" aria-label="Вкладки цілей" style={{ alignSelf: "flex-start", flexWrap: "wrap" }}>
        {TABS.map((t) => (
          <button key={t.key} type="button" role="tab" id={`tab-${t.key}`} aria-controls="goals-panel" aria-selected={tab === t.key} onClick={() => pick(t.key)}>{t.label}</button>
        ))}
      </div>
      {g.error ? <div className="warn" role="alert">Не вдалося завантажити цілі: {g.error}</div>
        : !g.ready ? <p className="lb">Завантажую цілі…</p>
        : (
          <section id="goals-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
            {tab === "mood" ? <Moodboard year={year} />
              : tab === "goals" ? <GoalLists year={year} />
              : tab === "mandala" ? <Mandala year={year} />
              : <Habits year={year} />}
          </section>
        )}
    </main>
  );
}

/** Слово року: натиснути, щоб змінити. */
function WordOfYear({ year }: { year: number }) {
  const g = useGoals();
  const word = g.years.find((y) => y.year === year)?.word ?? "";
  const [edit, setEdit] = useState<string | null>(null);
  if (!g.ready || g.error) return null;
  const save = () => {
    if (edit === null) return;
    const w = edit.trim();
    setEdit(null);
    if (w !== word) g.setWord(year, w).catch(() => {});
  };
  return edit !== null ? (
    <p><label>Слово року: <input className="inline-name" autoFocus aria-label="Слово року" value={edit} maxLength={60} placeholder="Наприклад, «Сміливість»"
      onChange={(e) => setEdit(e.target.value)} onBlur={save}
      onKeyDown={(e) => { if (e.key === "Enter") save(); if (e.key === "Escape") setEdit(null); }} /></label></p>
  ) : (
    <p>
      <button type="button" className="word-btn" onClick={() => setEdit(word)} aria-label={word ? `Слово року: ${word}. Змінити` : "Додати слово року"}>
        {word ? <>Слово року: <b>{word}</b></> : "+ Додати слово року"}<Ui k="pen" size={13} />
      </button>
    </p>
  );
}
