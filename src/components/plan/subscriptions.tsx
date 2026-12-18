"use client";

import { useRef, useState } from "react";
import { useBudget } from "@/components/budget";
import { money } from "@/lib/format";
import { parseIso, periodLabel, periodRange, todayIso } from "@/lib/period";
import { chargesIn, domainOf, faviconUrl, guessSite, shrinkImage } from "@/lib/subscriptions";
import type { Every, Subscription } from "@/lib/types";
import { Ui } from "./icons";
import { Modal } from "./modal";

const MONTHS = ["січня", "лютого", "березня", "квітня", "травня", "червня", "липня", "серпня", "вересня", "жовтня", "листопада", "грудня"];
const dayLabel = (iso: string) => { const d = parseIso(iso); return `${d.getDate()} ${MONTHS[d.getMonth()]}`; };

export function Logo({ name, logo, size = 36 }: { name: string; logo: string; size?: number }) {
  const [broken, setBroken] = useState(false);
  return (
    <span className="sub-logo" style={{ width: size, height: size }}>
      {logo && !broken
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={logo} alt="" width={size} height={size} onError={() => setBroken(true)} />
        : <span aria-hidden>{(name.trim()[0] ?? "?").toUpperCase()}</span>}
    </span>
  );
}

/** Блок «Мої підписки»: що списується в поточному періоді. */
export function Subscriptions() {
  const { period, subscriptions, planTools } = useBudget();
  const [edit, setEdit] = useState<Subscription | "new" | null>(null);
  const { start, end } = periodRange(period);

  const charges = subscriptions
    .flatMap((s) => chargesIn(s, start, end).map((date) => ({ s, date })))
    .sort((a, b) => a.date.localeCompare(b.date));
  const total = charges.reduce((sum, c) => sum + c.s.price, 0);
  const others = subscriptions.filter((s) => !charges.some((c) => c.s.id === s.id));

  return (
    <section className="pl-card" aria-labelledby="subs-title">
      <div className="pl-card-head">
        <div style={{ flex: 1 }}>
          <h2 id="subs-title">Мої підписки</h2>
          <span className="note">{periodLabel(period)}</span>
        </div>
        <button type="button" className="pl-ib" aria-label="Додати підписку" onClick={() => setEdit("new")} disabled={!planTools}>
          <Ui k="plus" size={18} />
        </button>
      </div>

      {!planTools ? (
        <p className="note">Підписки з&apos;являться після оновлення бази (міграція 20261219000000_plan_tools.sql).</p>
      ) : (
        <>
          {charges.length ? (
            <ul className="sub-list">
              {charges.map(({ s, date }) => (
                <li key={`${s.id}-${date}`}>
                  <Logo name={s.name} logo={s.logo} />
                  <div className="sub-what"><b>{s.name}</b><span>списання {dayLabel(date)}{date < todayIso() ? " · вже було" : ""}</span></div>
                  <b className="sub-price">{money(s.price)}</b>
                  <button type="button" className="pl-ib small" aria-label={`Редагувати підписку ${s.name}`} onClick={() => setEdit(s)}>
                    <Ui k="pen" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="note">У цьому періоді списань немає.</p>
          )}
          <button type="button" className="pl-dashed" onClick={() => setEdit("new")}><Ui k="plus" />Додати підписку</button>
          {charges.length ? (
            <div className="pl-total"><span className="note">Разом за період</span><b>{money(total)}</b></div>
          ) : null}
          {others.length ? (
            <details className="sub-others">
              <summary>Інші підписки ({others.length}) — списуються в інші періоди</summary>
              <ul className="sub-list">
                {others.map((s) => (
                  <li key={s.id}>
                    <Logo name={s.name} logo={s.logo} size={30} />
                    <div className="sub-what"><b>{s.name}</b></div>
                    <span className="sub-price">{money(s.price)}</span>
                    <button type="button" className="pl-ib small" aria-label={`Редагувати підписку ${s.name}`} onClick={() => setEdit(s)}><Ui k="pen" /></button>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </>
      )}

      {edit ? <SubscriptionForm sub={edit === "new" ? undefined : edit} onClose={() => setEdit(null)} /> : null}
    </section>
  );
}

function SubscriptionForm({ sub, onClose }: { sub?: Subscription; onClose: () => void }) {
  const { period, addSubscription, updateSubscription, deleteSubscription, showToast } = useBudget();
  const [name, setName] = useState(sub?.name ?? "");
  const [price, setPrice] = useState(sub?.price ? String(sub.price) : "");
  const [date, setDate] = useState(sub?.start_date ?? (todayIso() >= periodRange(period).start ? todayIso() : periodRange(period).start));
  const [every, setEvery] = useState<Every>(sub?.every ?? "month");
  const [site, setSite] = useState(sub?.site ?? "");
  const [logo, setLogo] = useState(sub?.logo ?? "");
  const [busy, setBusy] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  const pull = (s = site) => { const d = domainOf(s); if (d) { setSite(d); setLogo(faviconUrl(d)); } };

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const n = name.trim();
    if (!n || !date) return;
    const row = { name: n, price: Number(price.replace(",", ".").replace(/\s/g, "")) || 0, start_date: date, every, site: domainOf(site), logo };
    setBusy(true);
    try {
      if (sub) await updateSubscription(sub.id, row); else await addSubscription(row);
      showToast(sub ? `Збережено: ${n}` : `Додано підписку «${n}»`);
      onClose();
    } catch { setBusy(false); }
  }

  return (
    <Modal title={sub ? "Підписка" : "Нова підписка"} sub="Назва, дата списання й ціна" onClose={onClose}
      footer={
        <>
          {sub ? (confirmDel ? (
            <span className="pl-confirm">Видалити підписку?
              <button type="button" className="pl-btn danger" disabled={busy}
                onClick={async () => { setBusy(true); try { await deleteSubscription(sub.id); showToast(`Підписку «${sub.name}» видалено`); onClose(); } catch { setBusy(false); } }}>Так</button>
              <button type="button" className="pl-btn" onClick={() => setConfirmDel(false)}>Ні</button>
            </span>
          ) : <button type="button" className="pl-btn danger" onClick={() => setConfirmDel(true)}><Ui k="trash" />Видалити</button>) : null}
          <span style={{ flex: 1 }} />
          <button type="button" className="pl-btn" onClick={onClose}>Скасувати</button>
          <button type="submit" form="sub-form" className="pl-btn pri" disabled={busy || !name.trim()}>Зберегти</button>
        </>
      }>
      <form id="sub-form" className="pl-form" onSubmit={save}>
        <fieldset className="pl-field">
          <legend className="label">Іконка</legend>
          <div className="sub-logo-row">
            <Logo name={name || "?"} logo={logo} size={72} />
            <div className="sub-logo-tools">
              <div style={{ display: "flex", gap: 8 }}>
                <input aria-label="Сайт сервісу" className="input" placeholder="Сайт сервісу, напр. netflix.com" value={site}
                  onChange={(e) => setSite(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); pull(); } }} />
                <button type="button" className="pl-btn" onClick={() => pull()}>Підтягнути</button>
              </div>
              <div className="pl-chips small">
                <button type="button" onClick={() => file.current?.click()}><Ui k="upload" size={14} />Завантажити своє</button>
                <button type="button" onClick={() => setLogo("")}>Без іконки — перша літера</button>
              </div>
              <input ref={file} type="file" accept="image/*" hidden onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) { try { setLogo(await shrinkImage(f)); } catch { showToast("Не вдалося прочитати картинку"); } }
                e.target.value = "";
              }} />
            </div>
          </div>
          <p className="note" style={{ margin: "6px 0 0", fontSize: 12 }}>Для відомих сервісів логотип підтягнеться сам, щойно введете назву.</p>
        </fieldset>

        <div className="pl-field">
          <label className="label" htmlFor="sf-name">Назва підписки</label>
          <input id="sf-name" className="input" value={name} maxLength={60} autoFocus={!sub} placeholder="Наприклад, YouTube Premium"
            onChange={(e) => setName(e.target.value)}
            onBlur={() => { if (!site && !logo) { const g = guessSite(name); if (g) pull(g); } }} />
        </div>
        <div className="pl-two">
          <div className="pl-field">
            <label className="label" htmlFor="sf-price">Ціна, ₴</label>
            <input id="sf-price" className="input" inputMode="decimal" placeholder="0" value={price}
              style={{ textAlign: "right", fontWeight: 700 }} onChange={(e) => setPrice(e.target.value)} />
          </div>
          <div className="pl-field">
            <label className="label" htmlFor="sf-date">Дата списання</label>
            <input id="sf-date" className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </div>
        </div>
        <fieldset className="pl-field">
          <legend className="label">Як часто</legend>
          <div className="seg pl-seg three" role="group" aria-label="Як часто">
            {([["month", "Щомісяця"], ["week", "Щотижня"], ["year", "Щороку"]] as const).map(([v, l]) => (
              <button key={v} type="button" aria-pressed={every === v} onClick={() => setEvery(v)}>{l}</button>
            ))}
          </div>
        </fieldset>
        <p className="note" style={{ margin: 0 }}>Підписка з&apos;являтиметься в кожному періоді, на який припадає списання.</p>
      </form>
    </Modal>
  );
}
