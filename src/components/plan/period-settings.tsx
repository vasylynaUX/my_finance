"use client";

import { useState } from "react";
import { useBudget } from "@/components/budget";
import { Modal } from "@/components/ui/kit";
import {
  getRules, parseIso, periodLabel, periodOf, periodRange, ruleLabel, ruleOf, shiftPeriod, withRule,
  type PeriodRule,
} from "@/lib/period";
import { plural } from "@/lib/logic";

type Kind = PeriodRule["kind"];

const KINDS: { kind: Kind; title: string; sub: string }[] = [
  { kind: "month", title: "Місяць", sub: "один бюджет на місяць, від вибраного числа" },
  { kind: "half", title: "Двічі на місяць", sub: "два періоди: наприклад, від зарплати й від авансу" },
  { kind: "week", title: "Тиждень", sub: "бюджет на кожен тиждень" },
  { kind: "biweek", title: "Два тижні", sub: "для виплат раз на два тижні" },
];

const DAYS = Array.from({ length: 28 }, (_, i) => i + 1);
const WEEKDAY_NOM = ["Понеділок", "Вівторок", "Середа", "Четвер", "Пʼятниця", "Субота", "Неділя"];
const DATE_FMT = new Intl.DateTimeFormat("uk-UA", { day: "numeric", month: "long" });
const dayName = (iso: string) => DATE_FMT.format(parseIso(iso));

/** Налаштування: як ділити бюджет на періоди. */
export function PeriodSettings({ onClose }: { onClose: () => void }) {
  const { today, setPeriodRule, showToast, setPeriod } = useBudget();
  const current = periodOf(today);
  const next = shiftPeriod(current, 1);
  const now = ruleOf(current);

  const [kind, setKind] = useState<Kind>(now.kind);
  const [day, setDay] = useState(now.kind === "month" ? now.day : now.kind === "half" ? now.days[0] : 1);
  const [days, setDays] = useState<[number, number]>(now.kind === "half" ? now.days : [4, 18]);
  const [weekday, setWeekday] = useState(now.kind === "week" ? now.weekday : 1);
  const [when, setWhen] = useState<"next" | "current">("next");
  const from = when === "next" ? next : current;
  const [anchor, setAnchor] = useState<string | null>(now.kind === "biweek" ? now.anchor : null);
  const [busy, setBusy] = useState(false);

  const [a, b] = [...days].sort((x, y) => x - y);
  const rule: PeriodRule =
    kind === "month" ? { kind, day }
      : kind === "half" ? { kind, days: [a, b] }
        : kind === "week" ? { kind, weekday }
          : { kind, anchor: anchor || from };
  const badHalf = kind === "half" && a === b;
  const same = JSON.stringify({ ...now, from: undefined }) === JSON.stringify({ ...rule, from: undefined });

  // Як виглядатимуть найближчі періоди.
  const rules = withRule(getRules(), rule, from);
  const preview: string[] = [];
  if (!badHalf) {
    let k = periodOf(from, rules);
    for (let i = 0; i < 4; i++) {
      preview.push(k);
      k = shiftPeriod(k, 1, rules);
    }
  }
  const len = (k: string) => {
    const { start, end } = periodRange(k, rules);
    const n = Math.round((parseIso(end).getTime() - parseIso(start).getTime()) / 86400000) + 1;
    return `${n} ${plural(n, "день", "дні", "днів")}`;
  };

  async function save() {
    setBusy(true);
    try {
      await setPeriodRule(rule, from);
      setPeriod(periodOf(today));
      showToast(`Тепер бюджет: ${ruleLabel(rule)}. Діє з ${dayName(from)}`);
      onClose();
    } catch { setBusy(false); }
  }

  return (
    <Modal title="Налаштування періодів" sub={`Зараз: ${ruleLabel(now)}`} onClose={onClose}
      footer={
        <>
          <span className="spacer" />
          <button type="button" className="btn" onClick={onClose}>Скасувати</button>
          <button type="button" className="btn pri" disabled={busy || badHalf || (same && when === "next")} onClick={save}>Зберегти</button>
        </>
      }>
      <fieldset className="field" style={{ gap: 8 }}>
        <legend className="lb">На який період планувати бюджет</legend>
        {KINDS.map((k) => (
          <label key={k.kind} className="pick">
            <input type="radio" name="kind" checked={kind === k.kind} onChange={() => setKind(k.kind)} />
            <span>{k.title}<small>{k.sub}</small></span>
          </label>
        ))}
      </fieldset>

      {kind === "month" ? (
        <label className="field">
          <span className="lb">Місяць починається з числа</span>
          <select className="input" value={day} onChange={(e) => setDay(Number(e.target.value))}>
            {DAYS.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
        </label>
      ) : null}

      {kind === "half" ? (
        <div className="row" style={{ gap: 12, alignItems: "flex-end" }}>
          <label className="field" style={{ flex: 1 }}>
            <span className="lb">Перший період з числа</span>
            <select className="input" value={days[0]} onChange={(e) => setDays([Number(e.target.value), days[1]])}>
              {DAYS.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </label>
          <label className="field" style={{ flex: 1 }}>
            <span className="lb">Другий період з числа</span>
            <select className="input" value={days[1]} onChange={(e) => setDays([days[0], Number(e.target.value)])}>
              {DAYS.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </label>
        </div>
      ) : null}
      {badHalf ? <p className="lb" role="alert" style={{ margin: 0, color: "var(--red, #FF6B6B)" }}>Числа мають бути різними.</p> : null}

      {kind === "week" ? (
        <label className="field">
          <span className="lb">Тиждень починається з</span>
          <select className="input" value={weekday} onChange={(e) => setWeekday(Number(e.target.value))}>
            {WEEKDAY_NOM.map((w, i) => <option key={w} value={i + 1}>{w}</option>)}
          </select>
        </label>
      ) : null}

      {kind === "biweek" ? (
        <label className="field">
          <span className="lb">Один з періодів починається</span>
          <input type="date" className="input" value={anchor || from} onChange={(e) => setAnchor(e.target.value || null)} />
        </label>
      ) : null}

      <fieldset className="field" style={{ gap: 8 }}>
        <legend className="lb">З якого періоду застосувати</legend>
        <label className="pick">
          <input type="radio" name="when" checked={when === "next"} onChange={() => setWhen("next")} />
          <span>З наступного періоду<small>від {dayName(next)} · поточний {periodLabel(current)} лишиться як є</small></span>
        </label>
        <label className="pick">
          <input type="radio" name="when" checked={when === "current"} onChange={() => setWhen("current")} />
          <span>З поточного періоду<small>від {dayName(current)} · план і доходи цього періоду перерахуються</small></span>
        </label>
      </fieldset>

      {preview.length ? (
        <div className="field" style={{ gap: 6 }}>
          <span className="lb">Найближчі періоди</span>
          <div style={{ borderRadius: 14, background: "var(--surf2)" }}>
            {preview.map((k, i) => (
              <div key={k} className="row" style={{ padding: "10px 14px", borderTop: i ? "1px solid var(--line)" : 0, flexWrap: "nowrap" }}>
                <span className="spacer">{periodLabel(k, rules)}</span><span className="lb num">{len(k)}</span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <p className="lb" style={{ margin: 0, lineHeight: 1.5 }}>
        Минулі періоди не зміняться. Плани, доходи й платежі за боргами з {dayName(from)} розкладуться по нових періодах:
        якщо кілька старих періодів потрапляють в один новий, їхні суми додаються.
      </p>
    </Modal>
  );
}
