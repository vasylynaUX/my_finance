"use client";

import { useState } from "react";
import { useBudget } from "@/components/budget";
import { PeriodBar } from "@/components/period-bar";
import { dayLabel } from "@/components/plan/debt-form";
import { CatIcon, Ui, iconFor } from "@/components/ui/icons";
import { Chip } from "@/components/ui/kit";
import { money, num } from "@/lib/format";
import { debtStatus, periodTotals, periodsBetween, periodsWithData, shortLabel, sum } from "@/lib/logic";
import { periodLabel, periodOf, shiftPeriod } from "@/lib/period";

type Mode = "one" | "many" | "all";
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);
const signed = (v: number) => (v > 0 ? `+${num(v)}` : v < 0 ? `−${num(-v)}` : "0");

/** Дашборд лише для перегляду: показники періоду й аналітика за вибраний проміжок. */
export default function OverviewPage() {
  const b = useBudget();
  const { period, groupsSorted, categories, debts, incomes, plans, today, debtGroup } = b;
  const t = periodTotals(b, period);

  const [mode, setMode] = useState<Mode>("one");
  const [many, setMany] = useState<string[]>(() => Array.from({ length: 6 }, (_, i) => shiftPeriod(period, i - 5)));
  const [topBy, setTopBy] = useState<"items" | "groups">("items");
  const [gid, setGid] = useState<string>(() => groupsSorted.find((g) => g.tag === "variable")?.id ?? groupsSorted[0]?.id ?? "");

  // «Весь час» — від першого періоду з даними до вибраного (або поточного), без майбутніх платежів.
  const last = period > periodOf(today) ? period : periodOf(today);
  const withData = periodsWithData(b).filter((p) => p <= last);
  const range: string[] = mode === "one" ? [period]
    : mode === "many" ? [...many].sort()
    : withData.length ? periodsBetween(withData[0], last) : [period];
  const inRange = new Set(range);
  const addable = Array.from({ length: 24 }, (_, i) => shiftPeriod(period, -i)).filter((p) => !many.includes(p));

  // ——— Борги ———
  // Лише чинні борги: видалена на «Категоріях» витрата-борг сюди не потрапляє.
  const debtCats = debtGroup ? categories.filter((c) => c.group_id === debtGroup.id && !c.archived) : [];
  const debtRows = debts.map((d) => {
    const c = categories.find((x) => x.id === d.category_id);
    const st = debtStatus(b, d, today);
    return { d, c, st, paidInRange: sum(plans.filter((p) => p.category_id === d.category_id && inRange.has(p.period)).map((p) => p.fact ?? 0)) };
  }).filter((x) => x.c && !x.c.archived && x.c.group_id === debtGroup?.id);
  const debtTotal = sum(debtRows.map((x) => x.d.total));
  const debtLeft = sum(debtRows.map((x) => x.st.remaining));
  const debtPaidRange = sum(plans.filter((p) => inRange.has(p.period) && debtCats.some((c) => c.id === p.category_id)).map((p) => p.fact ?? 0));
  const debtPaidAll = debtTotal - debtLeft;

  // ——— Доходи ———
  const incBars = range.map((p) => {
    const xs = incomes.filter((i) => i.period === p);
    return { p, expected: sum(xs.map((i) => i.expected ?? 0)), received: sum(xs.map((i) => i.received ?? 0)), any: xs.some((i) => i.received != null) };
  });
  const incMax = Math.max(1, ...incBars.map((x) => Math.max(x.expected, x.received)));
  const incTotal = sum(incBars.map((x) => x.received));

  // ——— Де найбільше витрачено ———
  const factOf = (catId: string) => sum(plans.filter((p) => p.category_id === catId && inRange.has(p.period)).map((p) => p.fact ?? 0));
  const items = categories.map((c) => ({ c, g: groupsSorted.find((g) => g.id === c.group_id), v: factOf(c.id) })).filter((x) => x.v > 0 && x.g).sort((a, z) => z.v - a.v);
  const groupsTop = groupsSorted.map((g) => ({ g, v: sum(items.filter((x) => x.g!.id === g.id).map((x) => x.v)) })).filter((x) => x.v > 0).sort((a, z) => z.v - a.v);
  const spentTotal = sum(groupsTop.map((x) => x.v));
  const top = topBy === "items" ? items.slice(0, 8).map((x) => ({ key: x.c.id, name: x.c.name, color: x.g!.color, icon: iconFor(x.c), v: x.v }))
    : groupsTop.map((x) => ({ key: x.g.id, name: x.g.name, color: x.g.color, icon: "", v: x.v }));
  const topMax = Math.max(1, ...top.map((x) => x.v));

  // ——— Аналітика категорії ———
  const group = groupsSorted.find((g) => g.id === gid) ?? groupsSorted[0];
  const gCats = group ? categories.filter((c) => c.group_id === group.id) : [];
  const gIds = new Set(gCats.map((c) => c.id));
  const gBars = range.map((p) => {
    const tp = periodTotals(b, p);
    const rs = tp.rows.filter((r) => gIds.has(r.cat.id));
    const facts = plans.filter((x) => x.period === p && gIds.has(x.category_id));
    return { p, plan: sum(rs.map((r) => r.plan)), fact: sum(facts.map((x) => x.fact ?? 0)), has: facts.some((x) => x.fact != null) };
  });
  const done = gBars.filter((x) => x.has);
  const gMax = Math.max(1, ...gBars.map((x) => Math.max(x.plan, x.fact)));
  const avg = done.length ? Math.round(sum(done.map((x) => x.fact)) / done.length) : 0;
  const over = done.filter((x) => x.fact > x.plan).length;
  const gItems = gCats.map((c) => {
    const ps = plans.filter((x) => x.category_id === c.id && inRange.has(x.period) && x.fact != null);
    const f = sum(ps.map((x) => x.fact ?? 0));
    return { c, f, avg: done.length ? Math.round(f / done.length) : 0 };
  }).filter((x) => x.f > 0 || !x.c.archived).sort((a, z) => z.f - a.f);

  return (
    <main className="wrap">
      <PeriodBar />

      <section className="tiles" aria-label="Показники періоду">
        <div className="card tile"><span className="k">Бюджет на період</span><span className="v">{money(t.received)}</span>
          <span className="h">отримано{t.pending > 0 ? ` · очікується ${money(t.pending)}` : ""}</span></div>
        <div className="card tile"><span className="k">Витрачено</span><span className="v">{money(t.spent)}</span><span className="h">сума фактів витрат</span></div>
        <div className="card tile"><span className="k">Заплановано</span><span className="v">{money(t.planned)}</span>
          <span className="h">{t.base > 0 ? `${pct(t.planned, t.base)}% ${t.byExpected ? "очікуваного доходу" : "доходу"}` : "дохід ще не вписано"}</span></div>
        <div className={`card tile ${t.free < 0 ? "over" : "free"}`}>
          <span className="k">Не розподілено{t.byExpected ? <Chip color={t.free < 0 ? "#FFB4A8" : "#8FD9B6"} bg={t.free < 0 ? "#3A2222" : "#1F3A2E"}>за очікуваним доходом</Chip> : null}</span>
          <span className="v">{t.free < 0 ? "−" : ""}{money(Math.abs(t.free))}</span>
          <span className="h">{t.free < 0 ? "план більший за дохід" : t.base > 0 ? `${pct(t.free, t.base)}% доходу вільні` : "додайте дохід на «Плані»"}</span></div>
      </section>

      <section className="card pad" aria-labelledby="an-title" style={{ gap: 16 }}>
        <div className="row" style={{ gap: 16 }}>
          <h2 id="an-title" style={{ fontSize: 20 }}>Аналітика</h2>
          <span className="spacer" />
          <div className="seg" role="group" aria-label="Проміжок аналітики">
            {([["one", "Цей період"], ["many", "Кілька періодів"], ["all", "Весь час"]] as const).map(([k, l]) => (
              <button key={k} type="button" aria-pressed={mode === k} onClick={() => setMode(k)}>{l}</button>
            ))}
          </div>
        </div>
        {mode === "many" ? (
          <div className="row" aria-label="Періоди в аналітиці">
            {[...many].sort().map((p) => (
              <button key={p} type="button" className="pchip" aria-label={`Прибрати період ${periodLabel(p)}`} disabled={many.length === 1}
                onClick={() => setMany(many.filter((x) => x !== p))}>{shortLabel(p)}<Ui k="close" size={12} /></button>
            ))}
            <label className="pchip add"><Ui k="plus" size={12} />
              <select aria-label="Додати період" value="" onChange={(e) => e.target.value && setMany([...many, e.target.value])}>
                <option value="">Період</option>
                {addable.map((p) => <option key={p} value={p}>{periodLabel(p)}</option>)}
              </select>
            </label>
          </div>
        ) : <p className="lb" style={{ margin: 0 }}>{mode === "one" ? periodLabel(period) : range.length > 1 ? `${periodLabel(range[0])} — ${periodLabel(range[range.length - 1])} · ${range.length} періодів` : periodLabel(range[0])}</p>}
      </section>

      <div className="an-grid">
        <section className="card pad" aria-labelledby="debts-title">
          <h3 id="debts-title">Борги</h3>
          {debtRows.length ? (
            <>
              <div className="three">
                <div className="stat"><span className="lb">Загальна сума</span><b>{money(debtTotal)}</b></div>
                <div className="stat good"><span className="lb">Погашено{mode === "one" ? " за період" : " за проміжок"}</span><b>{money(debtPaidRange)}</b></div>
                <div className="stat"><span className="lb">Лишилось</span><b>{money(debtLeft)}</b></div>
              </div>
              <div className="track" style={{ height: 8 }} role="img" aria-label={`Погашено ${pct(debtPaidAll, debtTotal)}% усіх боргів`}>
                <div style={{ width: `${pct(debtPaidAll, debtTotal)}%`, background: "var(--ok)" }} />
              </div>
              <details>
                <summary className="row" style={{ minHeight: 40 }}><span className="spacer" style={{ fontSize: 14 }}>Детально по боргах <span className="badge" style={{ display: "inline-grid", marginLeft: 6 }}>{debtRows.length}</span></span><span className="chev"><Ui k="chevron" /></span></summary>
                <ul className="sub-list">
                  {debtRows.map(({ d, c, st }) => (
                    <li key={d.id} style={{ flexDirection: "column", alignItems: "stretch", gap: 8 }}>
                      <div style={{ display: "flex", flexDirection: "column", gap: 2 }}><b style={{ fontWeight: 500 }}>{c!.name}</b>
                        <span className="lb">{st.done} з {d.payments} платежів{st.remaining > 0 && st.next ? ` · наступний платіж ${dayLabel(st.next)}` : ""}</span></div>
                      <div className="track" style={{ height: 6 }}><div style={{ width: `${pct(st.paid, d.total)}%`, background: debtGroup?.color }} /></div>
                      <div className="row lb debt-sums">
                        <span>погашено <b className="ok-t num">{money(st.paid)}</b> з {money(d.total)}</span>
                        <span>{st.remaining > 0 ? <>лишилось <b className="num">{money(st.remaining)}</b></> : "погашено повністю"}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              </details>
            </>
          ) : <p className="empty">Боргів із загальною сумою ще немає. Додайте борг на «Плані» кнопкою «Оплата частинами».</p>}
        </section>

        <section className="card pad" aria-labelledby="inc-an">
          <div className="row" style={{ alignItems: "flex-start" }}>
            <div className="spacer" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <h3 id="inc-an">Доходи</h3>
              <div className="legend"><span><i style={{ background: "#33353C" }} />очікувано</span><span><i style={{ background: "var(--ok)" }} />отримано</span></div>
            </div>
            <div style={{ textAlign: "right" }}><b className="num" style={{ fontSize: 22 }}>{money(incTotal)}</b><div className="lb">Отримано за проміжок</div></div>
          </div>
          <div className="bars" role="img" aria-label={incBars.map((x) => `${periodLabel(x.p)}: отримано ${money(x.received)} з ${money(x.expected)}`).join("; ")}>
            {incBars.map((x) => (
              <div key={x.p}>
                <div className="area" style={{ height: 120 }}>
                  <span style={{ width: 14, height: `${(x.expected / incMax) * 100}%`, background: "#33353C", borderRadius: 4 }} />
                  <span style={{ width: 14, height: `${(x.received / incMax) * 100}%`, background: "var(--ok)", borderRadius: 4 }} />
                </div>
                <span className="num" style={{ fontSize: 12, fontWeight: 600, color: x.any ? "var(--ok)" : "var(--muted)" }}>{x.any ? num(x.received) : "—"}</span>
                <span className="cap num">з {num(x.expected)}</span>
                <span className="cap">{shortLabel(x.p)}</span>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="card pad" aria-labelledby="top-title">
        <div className="row">
          <h3 id="top-title" className="spacer">На що найбільше витрачено</h3>
          <div className="seg small" role="group" aria-label="Показати">
            <button type="button" aria-pressed={topBy === "items"} onClick={() => setTopBy("items")}>Витрати</button>
            <button type="button" aria-pressed={topBy === "groups"} onClick={() => setTopBy("groups")}>Категорії</button>
          </div>
        </div>
        {spentTotal > 0 ? (
          <>
            <div className="dist" role="img" aria-label={groupsTop.map((x) => `${x.g.name} ${pct(x.v, spentTotal)}%`).join(", ")}>
              {groupsTop.map((x) => <div key={x.g.id} style={{ width: `${(x.v / spentTotal) * 100}%`, background: x.g.color }} />)}
            </div>
            <div className="legend">{groupsTop.map((x) => <span key={x.g.id}><i style={{ background: x.g.color }} />{x.g.name} {pct(x.v, spentTotal)}%</span>)}</div>
            <ol className="bar-list">
              {top.map((x, i) => (
                <li key={x.key}>
                  <span className="lb">{i + 1}</span>
                  {x.icon ? <CatIcon k={x.icon} color={x.color} size={32} /> : <span className="dot" style={{ background: x.color, margin: "0 11px" }} />}
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{x.name}</span>
                  <span className="track"><div style={{ width: `${(x.v / topMax) * 100}%`, background: x.color }} /></span>
                  <b className="num" style={{ textAlign: "right" }}>{money(x.v)}</b>
                </li>
              ))}
            </ol>
          </>
        ) : <p className="empty">За цей проміжок фактичних витрат ще немає. Факт вписується біля кожної витрати на «Плані».</p>}
      </section>

      <section className="card pad" aria-labelledby="cat-an">
        <div className="row">
          <h3 id="cat-an" className="spacer">Аналітика категорії</h3>
          <div className="legend"><span><i style={{ border: "1.5px dashed #6E7078", background: "transparent" }} />план</span><span><i style={{ background: group?.color }} />факт</span></div>
        </div>
        <div className="chips" role="group" aria-label="Категорія">
          {groupsSorted.map((g) => (
            <button key={g.id} type="button" aria-pressed={g.id === group?.id} style={{ ["--c" as string]: g.color }} onClick={() => setGid(g.id)}>
              <span className="dot" style={{ background: g.color, width: 8, height: 8 }} />{g.name}
            </button>
          ))}
        </div>
        <div className="three">
          <div className="stat"><span className="lb">Середнє за період</span><b>{money(avg)}</b></div>
          <div className="stat"><span className="lb">План / факт за проміжок</span><b style={{ fontSize: 18 }}>{money(sum(done.map((x) => x.plan)))} / {money(sum(done.map((x) => x.fact)))}</b></div>
          <div className="stat"><span className="lb">Перевищено план</span><b>{over} з {done.length} {done.length === 1 ? "періоду" : "періодів"}</b></div>
        </div>
        <div className="bars" role="img" aria-label={gBars.map((x) => `${periodLabel(x.p)}: план ${money(x.plan)}, факт ${x.has ? money(x.fact) : "немає"}`).join("; ")}>
          {gBars.map((x) => (
            <div key={x.p}>
              <span className="num" style={{ fontSize: 12, fontWeight: 600, color: !x.has ? "var(--muted)" : x.fact > x.plan ? "var(--bad)" : "var(--ok)" }}>{x.has ? signed(x.fact - x.plan) : "—"}</span>
              <div className="area" style={{ height: 120 }}>
                {x.plan > 0 ? <span style={{ width: 16, height: `${(x.plan / gMax) * 100}%`, border: "1.5px dashed #6E7078", borderRadius: 4, boxSizing: "border-box" }} /> : null}
                <span style={{ width: 16, height: `${(x.fact / gMax) * 100}%`, background: group?.color, borderRadius: 4 }} />
              </div>
              <span className="cap">{shortLabel(x.p)}</span>
            </div>
          ))}
        </div>
        {gItems.length ? (
          <table className="mini">
            <thead><tr><th className="l">Витрата</th><th>Середнє за період</th><th>Факт за проміжок</th></tr></thead>
            <tbody>
              {gItems.map((x) => (
                <tr key={x.c.id}><th className="l" scope="row">{x.c.name}{x.c.archived ? <span className="lb"> · видалена</span> : null}</th><td>{money(x.avg)}</td><td>{money(x.f)}</td></tr>
              ))}
            </tbody>
          </table>
        ) : <p className="empty">У цій категорії ще немає витрат.</p>}
      </section>
    </main>
  );
}
