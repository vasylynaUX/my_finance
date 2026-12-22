"use client";

import { useState } from "react";
import { useGoals } from "@/components/goals/provider";
import { CatIcon, Ui } from "@/components/ui/icons";
import { GOAL_IDEAS } from "@/lib/goals";
import { plural } from "@/lib/logic";

/** Початок року без списків: теми стають списками, ідеї — цілями в них. */
export function GoalIdeas({ year, onMade }: { year: number; onMade: (listId: string) => void }) {
  const g = useGoals();
  const [themes, setThemes] = useState<string[]>([]);
  const [goals, setGoals] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const n = themes.length, m = goals.length;

  function toggleTheme(t: (typeof GOAL_IDEAS)[number]) {
    if (themes.includes(t.name)) {
      setThemes(themes.filter((x) => x !== t.name));
      setGoals(goals.filter((x) => !t.items.includes(x)));
    } else setThemes([...themes, t.name]);
  }
  function toggleGoal(theme: string, goal: string) {
    if (goals.includes(goal)) setGoals(goals.filter((x) => x !== goal));
    else {
      setGoals([...goals, goal]);
      if (!themes.includes(theme)) setThemes([...themes, theme]);
    }
  }
  async function create() {
    setBusy(true);
    try {
      let first = "";
      for (const t of GOAL_IDEAS.filter((x) => themes.includes(x.name))) {
        const id = await g.addList(year, t.name);
        if (!first) { first = id; onMade(id); }
        for (const title of t.items.filter((x) => goals.includes(x))) await g.addGoal({ list_id: id, title, priority: "medium" });
      }
    } catch { setBusy(false); }
  }

  return (
    <div className="starter">
      <div>
        <h2>Що важливо цього року?</h2>
        <p>Обери теми, і для кожної з&apos;явиться список. Ідеї можна взяти одразу або написати свої цілі пізніше.</p>
      </div>
      <div className="idea-cols">
        {GOAL_IDEAS.map((t) => {
          const on = themes.includes(t.name);
          return (
            <section key={t.name} className={`card idea${on ? " on" : ""}`} aria-label={t.name} style={{ "--c": t.color } as React.CSSProperties}>
              <button type="button" className="idea-head" aria-pressed={on} onClick={() => toggleTheme(t)}>
                <CatIcon k={t.icon} color={t.color} size={40} />
                <span><b>{t.name}</b><small>{on ? "Список буде створено" : "Додати список"}</small></span>
                <Ui k={on ? "check" : "plus"} size={18} />
              </button>
              <div className="chips idea-items">
                {t.items.map((x) => (
                  <button key={x} type="button" aria-pressed={goals.includes(x)} onClick={() => toggleGoal(t.name, x)}>
                    <span>{x}</span><Ui k={goals.includes(x) ? "check" : "plus"} size={14} />
                  </button>
                ))}
              </div>
            </section>
          );
        })}
      </div>
      <div className="idea-bar">
        <button type="button" className="btn" disabled={busy} onClick={() => { setBusy(true); g.addList(year, `Головне у ${year}`).then(onMade).catch(() => setBusy(false)); }}>Створити порожній список</button>
        <button type="button" className="btn pri" disabled={busy || !n} onClick={create}>
          {n ? `Створити ${n} ${plural(n, "список", "списки", "списків")}${m ? ` і ${m} ${plural(m, "ціль", "цілі", "цілей")}` : ""}` : "Обери хоч одну тему"}
        </button>
      </div>
    </div>
  );
}
