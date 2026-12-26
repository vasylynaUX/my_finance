"use client";

import Link from "next/link";
import { useState } from "react";
import { useBudget } from "@/components/budget";
import { CategorySelect, useBuyCategories } from "@/components/supplies/form";
import { SupplyIcon } from "@/components/supplies/list";
import { useSupplies } from "@/components/supplies/provider";
import { Ui } from "@/components/ui/icons";
import { Modal } from "@/components/ui/kit";
import { money } from "@/lib/format";
import { parseMoney, planOf, visibleIn } from "@/lib/logic";
import { periodOf } from "@/lib/period";
import { dayText, hintDone, toBuyIn, type SupplyState } from "@/lib/supplies";

/** «Час купити в цьому періоді»: що із «Запасів» закінчиться і скільки на це закласти. free — нерозподілене в періоді. */
export function PlanHint({ free }: { free: number | null }) {
  const b = useBudget();
  const { period, today, showToast } = b;
  const { states, ready, error, setHint, save } = useSupplies();
  const cats = useBuyCategories().flatMap((x) => x.cats);
  const [ask, setAsk] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!ready || error || period < periodOf(today)) return null;
  const list = toBuyIn(states, period).filter((s) => s.lead && !hintDone(s, period));
  const asked = list.find((s) => s.supply.id === ask);
  if (!list.length) return null;

  async function addToPlan(s: SupplyState, catId: string, cost: number) {
    const cat = b.categories.find((c) => c.id === catId);
    if (!cat || busy) return;
    setBusy(true);
    const before = planOf(b, period, catId);
    const was = visibleIn(b, cat, period);
    const hint = s.supply.hint;
    try {
      await b.addToPeriod(period, catId, { amount: (before?.amount ?? 0) + cost, paid: false });
      await setHint(s.supply.id, { pack: s.lead!.id, state: "planned", period });
      setAsk(null);
      showToast(`Додано ${money(cost)} у «${cat.name}»`, {
        label: "Скасувати",
        run: () => {
          (async () => {
            await setHint(s.supply.id, hint);
            if (was) await b.setPlan(period, catId, { amount: before?.amount ?? 0, paid: before?.paid ?? false });
            else await b.removeFromPeriod(period, [catId]);
          })().catch(() => {});
        },
      });
    } catch {} finally { setBusy(false); }
  }
  function skip(s: SupplyState) {
    const hint = s.supply.hint;
    setHint(s.supply.id, { pack: s.lead!.id, state: "skipped", period })
      .then(() => showToast("Підказку прибрано до наступного періоду", { label: "Повернути", run: () => { setHint(s.supply.id, hint).catch(() => {}); } }), () => {});
  }

  return (
    <section className="sp-hint" aria-labelledby="sp-hint-t">
      <div className="sp-hint-head"><h2 id="sp-hint-t">Час купити в цьому періоді</h2><Link href="/finance/supplies" className="text-link">Відкрити «Запаси»</Link></div>
      <ul>
        {list.map((s) => {
          const cat = cats.find((c) => c.id === s.supply.category_id);
          const when = s.end ? (s.end < today ? `Мало закінчитись ${dayText(s.end, today)}.` : `Вистачить до ${dayText(s.end, today)}.`) : `Закінчилось ${dayText(s.done[0].finished_on!, today)}.`;
          const rest = s.cost == null || free == null ? "" : free - s.cost >= 0 ? ` Після покупки нерозподіленими лишаться ${money(free - s.cost)}.` : ` У плані бракуватиме ${money(s.cost - free)}.`;
          return (
            <li key={s.supply.id}>
              <SupplyIcon state={s} size={44} />
              <div className="what"><b>{[s.supply.name, s.supply.size].filter(Boolean).join(", ")}{s.qty > 1 ? ` × ${s.qty}` : ""}</b><span>{when}{rest}</span></div>
              {s.cost != null ? <b className="sum">{money(s.cost)}</b> : null}
              <div className="acts">
                <button type="button" className="btn pri" disabled={busy} onClick={() => (cat && s.cost != null ? addToPlan(s, cat.id, s.cost) : setAsk(s.supply.id))}>
                  <Ui k="plus" /><span>{cat ? `Додати в «${cat.name}»` : "Додати в план"}</span></button>
                <button type="button" className="btn" disabled={busy} onClick={() => skip(s)}>Не зараз</button>
              </div>
            </li>
          );
        })}
      </ul>
      {asked ? <AskDialog s={asked} busy={busy} category={cats.some((c) => c.id === asked.supply.category_id) ? asked.supply.category_id! : ""} onClose={() => setAsk(null)}
        onSave={async (catId, price) => {
          try { await save(asked.supply.id, { category_id: catId, price }); } catch { return; }
          await addToPlan(asked, catId, price * asked.qty);
        }} /> : null}
    </section>
  );
}

/** Коли в речі ще немає витрати або ціни. */
function AskDialog({ s, category, busy, onClose, onSave }: { s: SupplyState; category: string; busy: boolean; onClose: () => void; onSave: (catId: string, price: number) => void }) {
  const [cat, setCat] = useState(category);
  const [price, setPrice] = useState(s.supply.price != null ? String(s.supply.price) : "");
  const v = parseMoney(price);
  return (
    <Modal title="Додати в план" sub={s.supply.name} width={460} className="sheet" onClose={onClose}
      footer={<button type="submit" form="sp-ask" className="btn pri fn-save" disabled={busy || !cat || v == null}>Додати</button>}>
      <form id="sp-ask" className="sp-form" onSubmit={(e) => { e.preventDefault(); if (cat && v != null) onSave(cat, v); }}>
        <div className="field"><label className="lb" htmlFor="ask-cat">Витрата в «Плані»</label><CategorySelect id="ask-cat" value={cat} onChange={setCat} /></div>
        <div className="field"><label className="lb" htmlFor="ask-price">Ціна упаковки, ₴</label>
          <input id="ask-price" className="input" inputMode="decimal" placeholder="0" value={price} onChange={(e) => setPrice(e.target.value)} /></div>
        <p className="lb" style={{ margin: 0 }}>Запам’ятаємо для наступного разу.</p>
      </form>
    </Modal>
  );
}
