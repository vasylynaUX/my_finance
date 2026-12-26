"use client";

import { useState } from "react";
import { useBudget } from "@/components/budget";
import { FinishDialog, ItemDialog, PackDialog } from "@/components/supplies/dialogs";
import { SupplyForm, type Preset } from "@/components/supplies/form";
import { useSupplies } from "@/components/supplies/provider";
import { TagChip, TagFilter } from "@/components/supplies/tags";
import { CatIcon, Ui, iconFor } from "@/components/ui/icons";
import { Menu } from "@/components/ui/kit";
import { usedTags } from "@/lib/finds";
import { money } from "@/lib/format";
import { sum } from "@/lib/logic";
import { periodLabel, periodOf, shiftPeriod } from "@/lib/period";
import { byEnd, days, dayText, hintDone, matchTags, packDays, supplyIcon, things, toBuyIn, type OpenPack, type Pack, type SupplyState } from "@/lib/supplies";
import { COLORS } from "@/lib/types";

type Dialog =
  | { kind: "form"; id?: string; preset?: Preset }
  | { kind: "filter" }
  | { kind: "item" | "finish" | "open"; id: string }
  | { kind: "pack"; id: string; pack: Pack };

const PRESETS: Preset[] = [
  { name: "Корм для собаки", tags: ["Собака"] },
  { name: "Корм для котів", tags: ["Коти"] },
  { name: "Крем для обличчя", tags: ["Косметика"] },
];

const colorOf = (tag: string | undefined) => (tag ? COLORS[[...tag].reduce((n, c) => (n * 31 + c.codePointAt(0)!) % 997, 7) % COLORS.length] : "#A48BFF");

export function SupplyIcon({ state, size }: { state: Pick<SupplyState, "supply">; size?: number }) {
  const { name, tags } = state.supply;
  return <CatIcon k={supplyIcon(name, tags) ?? iconFor({ icon: "", name: `${name} ${tags.join(" ")}` })} color={colorOf(tags[0])} size={size} />;
}

// Вибрані теги пам'ятає браузер: повернувшись на вкладку, бачите той самий список.
const PICKED = "supplies-tags";
function savedTags(): string[] {
  try { const x: unknown = JSON.parse(localStorage.getItem(PICKED) ?? "[]"); return Array.isArray(x) ? x.filter((t) => typeof t === "string") : []; } catch { return []; }
}

const leftText = (n: number) => (n < 0 ? "мало закінчитись" : n === 0 ? "сьогодні" : days(n));

function PackBar({ o, many }: { o: OpenPack; many: boolean }) {
  const { today } = useBudget();
  const total = o.end ? Math.max(1, packDays(o.pack, o.end)) : 0;
  const name = o.pack.label || (many ? `з ${dayText(o.pack.opened_on, today)}` : "");
  if (!o.end) return <span className="lb">{name ? `${name}: ` : ""}{o.day}-й день. Прогноз з’явиться, коли закінчиться перша упаковка.</span>;
  return (
    <div className="sp-pack">
      <div><span className="lb">{name || (o.day > total ? `${o.day}-й день` : `${o.day}-й день з ${total}`)}</span><b>{leftText(o.left!)}</b></div>
      <span className="sp-bar"><i style={{ width: `${Math.min(100, (o.day / total) * 100)}%` }} /></span>
      {o.byShelf ? <span className="sp-shelf">{o.left! < 0 ? "Строк після відкриття минув" : "Далі мине строк після відкриття"}</span> : null}
    </div>
  );
}

function Row({ s, onDialog }: { s: SupplyState; onDialog: (d: Dialog) => void }) {
  const { today } = useBudget();
  const { remove } = useSupplies();
  const { supply, open, done, end } = s;
  const id = supply.id;
  const now = periodOf(today);
  const sub = [
    supply.size,
    open.length > 1 ? `відкрито ${open.length}` : open.length ? `відкрито ${dayText(open[0].pack.opened_on, today)}` : done.length ? `закінчилось ${dayText(done[0].finished_on!, today)}` : "ще не відкрито",
  ].filter(Boolean).join(" · ");
  const planned = s.status === "buy" && supply.hint?.state === "planned" && hintDone(s, now);
  return (
    <li className={`sp-row ${s.status}`}>
      <div className="c-name">
        <SupplyIcon state={s} />
        <span><button type="button" className="sp-name" onClick={() => onDialog({ kind: "item", id })}>{supply.name}</button><small>{sub}</small></span>
      </div>
      <div className="c-left">
        {open.length ? open.map((o) => <PackBar key={o.pack.id} o={o} many={open.length > 1} />)
          : <span className="lb">{done.length ? `Вистачило на ${days(packDays(done[0], done[0].finished_on!))}` : "Позначте, коли відкриєте"}</span>}
      </div>
      <div className="c-end">
        <span className="sp-until">до </span><b>{open.length ? (end ? dayText(end, today) : "ще невідомо") : done.length ? "закінчилось" : "—"}</b>
        {supply.spares ? <small className="good">{s.status === "buy" ? `запасних: ${supply.spares}` : `є запасні: ${supply.spares}, не купувати`}</small>
          : planned ? <small className="good">уже в плані</small>
          : supply.paused ? <small>поки не купую</small>
          : open.length && s.usual ? <small>{s.known ? "зазвичай" : "приблизно"} {days(s.usual)}</small> : null}
      </div>
      <div className="c-day">{s.perDay != null ? <>{money(s.perDay)}<span> за день</span></> : <span className="lb">—</span>}</div>
      <div className="c-act">
        {open.length ? <button type="button" className={s.status === "buy" ? "btn main" : "btn"} aria-label={`Закінчилось: ${supply.name}`} onClick={() => onDialog({ kind: "finish", id })}><Ui k="check" />Закінчилось</button>
          : <button type="button" className={s.status === "buy" ? "btn main" : "btn"} aria-label={`Відкрити нову: ${supply.name}`} onClick={() => onDialog({ kind: "open", id })}><Ui k="plus" />Відкрити нову</button>}
      </div>
      <div className="c-more">
        <Menu label={`Інші дії: ${supply.name}`} items={[
          { label: "Історія", icon: "cal", run: () => onDialog({ kind: "item", id }) },
          ...(open.length ? [{ label: "Відкрити ще одну", icon: "plus" as const, run: () => onDialog({ kind: "open", id }) }] : []),
          { label: "Змінити", icon: "pen", run: () => onDialog({ kind: "form", id }) },
          "sep",
          { label: "Видалити з історією", icon: "trash", danger: true, run: () => { remove(id).catch(() => {}); } },
        ]} />
      </div>
    </li>
  );
}

function Section({ title, note, list, tone, onDialog }: { title: string; note: string; list: SupplyState[]; tone?: string; onDialog: (d: Dialog) => void }) {
  if (!list.length) return null;
  return (
    <section className={`card sp-sec ${tone ?? ""}`} aria-label={title}>
      <div className="sp-sec-head"><h2>{title}</h2><span className="lb">{note}</span></div>
      <div className="sp-cols" aria-hidden><span>Річ</span><span>Скільки лишилось</span><span>Вистачить до</span><span className="c-day">Ціна за день</span></div>
      <ul>{list.map((s) => <Row key={s.supply.id} s={s} onDialog={onDialog} />)}</ul>
    </section>
  );
}

/** Скільки закласти на покупки в цьому й двох наступних періодах. */
function BuyTiles({ states }: { states: SupplyState[] }) {
  const { today } = useBudget();
  const now = periodOf(today);
  return (
    <section className="sp-tiles" aria-label="Що доведеться купити">
      {[now, shiftPeriod(now, 1), shiftPeriod(now, 2)].map((p, i) => {
        const list = toBuyIn(states, p);
        const priced = list.filter((s) => s.cost != null);
        const names = list.map((s) => s.supply.name.toLocaleLowerCase("uk") + (s.qty > 1 ? ` × ${s.qty}` : "") + (s.cost == null ? " (без ціни)" : "")).join(", ");
        return (
          <div key={p} className={`card tile ${!i && list.length ? "hot" : ""}`}>
            <span className="k">{i ? periodLabel(p) : "Купити в цьому періоді"}</span>
            <span className="v">{list.length && !priced.length ? "—" : money(sum(priced.map((s) => s.cost!)))}</span>
            <span className="h">{names || "нічого купувати не треба"}</span>
          </div>
        );
      })}
    </section>
  );
}

function Loaded() {
  const { states } = useSupplies();
  const [picked, setPicked] = useState(savedTags);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const pick = (t: string[]) => { setPicked(t); try { localStorage.setItem(PICKED, JSON.stringify(t)); } catch {} };

  // Тег міг зникнути разом з останньою річчю.
  const tags = usedTags(states.map((s) => s.supply)).map((t) => t.tag);
  const on = picked.filter((t) => tags.includes(t));
  const shown = states.filter((s) => matchTags(s.supply, on)).sort(byEnd);
  const by = (k: SupplyState["status"]) => shown.filter((s) => s.status === k);
  const close = () => setDialog(null);
  const state = dialog && "id" in dialog && dialog.id ? states.find((s) => s.supply.id === dialog.id) : undefined;

  const head = (
    <div className="pbar">
      <div className="page-title"><h1>Запаси</h1><p>На скільки вистачає речей і коли знову доведеться їх купити</p></div>
      <div className="spacer" />
      {states.length ? <button type="button" className="btn pri" onClick={() => setDialog({ kind: "form" })}><Ui k="plus" />Додати річ</button> : null}
    </div>
  );
  return (
    <>
      {head}
      {!states.length ? (
        <section className="sp-start">
          <h2>Дізнайтеся, на скільки вистачає ваших речей</h2>
          <p>Позначте, коли відкрили упаковку і коли вона закінчилась. Далі сайт підкаже, коли купувати нову і скільки закласти в «План».</p>
          <span className="lb">З чого почати</span>
          <div className="sp-presets">
            {PRESETS.map((p) => (
              <button key={p.name} type="button" onClick={() => setDialog({ kind: "form", preset: p })}>
                <CatIcon k={supplyIcon(p.name, p.tags) ?? "tag"} color={colorOf(p.tags[0])} /><span>{p.name}</span><Ui k="plus" size={18} />
              </button>
            ))}
          </div>
          <button type="button" className="btn pri" onClick={() => setDialog({ kind: "form" })}><Ui k="plus" />Додати свою річ</button>
        </section>
      ) : (
        <>
          <BuyTiles states={states} />
          <div className="sp-filter">
            <div className="sp-picked" role="group" aria-label="Вибрані теги">
              <button type="button" className="sp-pill" aria-pressed={!on.length} onClick={() => pick([])}>Усі</button>
              {on.map((t) => <TagChip key={t} tag={t} onRemove={() => pick(on.filter((x) => x !== t))} />)}
            </div>
            <button type="button" className="sp-fbtn" aria-haspopup="dialog" title="Фільтр" aria-label={`Фільтр за тегами${on.length ? `, вибрано ${on.length}` : ""}`} onClick={() => setDialog({ kind: "filter" })}>
              <Ui k="filter" size={20} />{on.length ? <span>{on.length}</span> : null}
            </button>
          </div>
          <Section title="Час купити" note="скоро закінчиться або вже закінчилось" tone="hot" list={by("buy")} onDialog={setDialog} />
          <Section title="Ще вистачає" note={things(by("ok").length)} list={by("ok")} onDialog={setDialog} />
          <Section title="Перша упаковка" note="прогнозу ще немає" list={by("first")} onDialog={setDialog} />
          <Section title="Не відкрито" note="зараз не користуюся" list={by("idle")} onDialog={setDialog} />
        </>
      )}
      {dialog?.kind === "filter" ? <TagFilter states={states} picked={on} onChange={pick} onClose={close} /> : null}
      {dialog?.kind === "form" ? <SupplyForm key={dialog.id ?? "new"} supply={state?.supply} preset={dialog.preset} onClose={close} /> : null}
      {state && dialog?.kind === "finish" ? <FinishDialog state={state} onClose={close} /> : null}
      {state && dialog?.kind === "open" ? <PackDialog key="open" state={state} onClose={close} /> : null}
      {state && dialog?.kind === "pack" ? <PackDialog key={dialog.pack.id} state={state} pack={dialog.pack} onClose={() => setDialog({ kind: "item", id: dialog.id })} /> : null}
      {state && dialog?.kind === "item" ? <ItemDialog state={state} onClose={close} onFinish={() => setDialog({ kind: "finish", id: dialog.id })}
        onOpen={() => setDialog({ kind: "open", id: dialog.id })} onEdit={() => setDialog({ kind: "form", id: dialog.id })} onPack={(pack) => setDialog({ kind: "pack", id: dialog.id, pack })} /> : null}
    </>
  );
}

export function SuppliesList() {
  const { ready, error } = useSupplies();
  return (
    <main className="wrap supplies">
      {error ? <div className="warn" role="alert">Не вдалося завантажити «Запаси»: {error}</div> : ready ? <Loaded /> : <p className="lb">Завантажую запаси…</p>}
    </main>
  );
}
