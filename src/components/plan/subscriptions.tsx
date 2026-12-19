"use client";

import { useRef, useState } from "react";
import { useBudget } from "@/components/budget";
import { money } from "@/lib/format";
import { isoDate, parseIso, periodLabel, periodRange, todayIso } from "@/lib/period";
import { chargesIn, domainOf, faviconUrl, guessSite, shrinkImage } from "@/lib/subscriptions";
import type { Every, Subscription } from "@/lib/types";
import { Ui } from "@/components/ui/icons";
import { Modal } from "@/components/ui/kit";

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
  const { period, subscriptions, today } = useBudget();
  const [edit, setEdit] = useState<Subscription | "new" | null>(null);
  const { start, end } = periodRange(period);

  const charges = subscriptions
    .flatMap((s) => chargesIn(s, start, end).map((date) => ({ s, date })))
    .sort((a, b) => a.date.localeCompare(b.date));
  const total = charges.reduce((sum, c) => sum + c.s.price, 0);
  // Решта підписок — з датою найближчого списання після цього періоду.
  const after = isoDate(new Date(parseIso(end).getFullYear(), parseIso(end).getMonth(), parseIso(end).getDate() + 1));
  const far = isoDate(new Date(parseIso(end).getFullYear() + 2, parseIso(end).getMonth(), parseIso(end).getDate()));
  const others = subscriptions
    .filter((s) => !charges.some((c) => c.s.id === s.id))
    .map((s) => ({ s, next: chargesIn(s, after, far)[0] ?? null }))
    .sort((a, b) => (a.next ?? "9").localeCompare(b.next ?? "9"));

  return (
    <section className="card pad" aria-labelledby="subs-title" style={{ gap: 4 }}>
      <div className="row" style={{ flexWrap: "nowrap", marginBottom: 4 }}>
        <div className="spacer" style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}>
          <h2 id="subs-title">Мої підписки</h2>
          <span className="lb">{periodLabel(period)}</span>
        </div>
        <button type="button" className="btn small" style={{ borderColor: "#4B3F8A", background: "var(--acc-bg)", color: "#E6E0FF", fontWeight: 600 }}
          aria-label="Додати підписку" onClick={() => setEdit("new")}>
          <Ui k="plus" size={16} stroke={2.4} />Додати
        </button>
      </div>
      {(
        <>
          {charges.length ? (
            <ul className="sub-list">
              {charges.map(({ s, date }) => (
                <li key={`${s.id}-${date}`}>
                  <Logo name={s.name} logo={s.logo} />
                  <div className="sub-what"><b>{s.name}</b><span>списання {dayLabel(date)}{date < today ? " · вже було" : ""}</span></div>
                  <b className="sub-price">{money(s.price)}</b>
                  <button type="button" className="ib small" aria-label={`Редагувати підписку ${s.name}`} onClick={() => setEdit(s)}>
                    <Ui k="pen" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="empty" style={{ padding: "8px 0" }}>У цьому періоді списань немає.</p>
          )}
          {charges.length ? (
            <div className="row" style={{ justifyContent: "space-between", padding: "12px 0 4px", borderTop: "1px solid var(--line)" }}><span className="lb">Разом за період</span><b className="num">{money(total)}</b></div>
          ) : null}
          {others.length ? (
            <details className="sub-others">
              <summary className="row" style={{ minHeight: 44 }}>
                <span className="spacer" style={{ fontSize: 14, color: "#C9CBD1" }}>Інші підписки ({others.length})<span className="lb"> · списуються в інші періоди</span></span>
                <span className="chev"><Ui k="chevron" /></span>
              </summary>
              <ul className="sub-list">
                {others.map(({ s, next }) => (
                  <li key={s.id}>
                    <Logo name={s.name} logo={s.logo} size={30} />
                    <div className="sub-what"><b>{s.name}</b><span>{next ? `наступне списання ${dayLabel(next)}${parseIso(next).getFullYear() !== parseIso(end).getFullYear() ? ` ${parseIso(next).getFullYear()}` : ""}` : "списань більше немає"}</span></div>
                    <span className="sub-price">{money(s.price)}</span>
                    <button type="button" className="ib small" aria-label={`Редагувати підписку ${s.name}`} onClick={() => setEdit(s)}><Ui k="pen" /></button>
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
            <span className="confirm">Видалити підписку?
              <button type="button" className="btn danger" disabled={busy}
                onClick={async () => { setBusy(true); try { await deleteSubscription(sub.id); showToast(`Підписку «${sub.name}» видалено`); onClose(); } catch { setBusy(false); } }}>Так</button>
              <button type="button" className="btn" onClick={() => setConfirmDel(false)}>Ні</button>
            </span>
          ) : <button type="button" className="btn danger" onClick={() => setConfirmDel(true)}><Ui k="trash" />Видалити</button>) : null}
          <span className="spacer" />
          <button type="button" className="btn" onClick={onClose}>Скасувати</button>
          <button type="submit" form="sub-form" className="btn pri" disabled={busy || !name.trim()}>Зберегти</button>
        </>
      }>
      <form id="sub-form" onSubmit={save} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <fieldset className="field">
          <legend className="lb">Іконка</legend>
          <div className="sub-logo-row">
            <Logo name={name || "?"} logo={logo} size={72} />
            <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 8, minWidth: 0 }}>
              <div style={{ display: "flex", gap: 8 }}>
                <input aria-label="Сайт сервісу" className="input" placeholder="Сайт сервісу, напр. netflix.com" value={site}
                  onChange={(e) => setSite(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); pull(); } }} />
                <button type="button" className="btn" onClick={() => pull()}>Підтягнути</button>
              </div>
              <div className="row">
                <button type="button" className="btn small" onClick={() => file.current?.click()}><Ui k="upload" size={14} />Завантажити своє</button>
                <button type="button" className="btn small" onClick={() => setLogo("")}>Без іконки — перша літера</button>
              </div>
              <input ref={file} type="file" accept="image/*" hidden onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) { try { setLogo(await shrinkImage(f)); } catch { showToast("Не вдалося прочитати картинку"); } }
                e.target.value = "";
              }} />
            </div>
          </div>
          <p className="lb" style={{ margin: "6px 0 0", fontSize: 12 }}>Для відомих сервісів логотип підтягнеться сам, щойно введете назву.</p>
        </fieldset>

        <div className="field">
          <label className="lb" htmlFor="sf-name">Назва підписки</label>
          <input id="sf-name" className="input" value={name} maxLength={60} autoFocus={!sub} placeholder="Наприклад, YouTube Premium"
            onChange={(e) => setName(e.target.value)}
            onBlur={() => { if (!site && !logo) { const g = guessSite(name); if (g) pull(g); } }} />
        </div>
        <div className="two">
          <div className="field">
            <label className="lb" htmlFor="sf-price">Ціна, ₴</label>
            <input id="sf-price" className="input" inputMode="decimal" placeholder="0" value={price}
              style={{ textAlign: "right", fontWeight: 700 }} onChange={(e) => setPrice(e.target.value)} />
          </div>
          <div className="field">
            <label className="lb" htmlFor="sf-date">Перше списання</label>
            <input id="sf-date" className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </div>
        </div>
        <fieldset className="field">
          <legend className="lb">Як часто</legend>
          <div className="seg dark grid3" role="group" aria-label="Як часто">
            {([["month", "Щомісяця"], ["week", "Щотижня"], ["year", "Щороку"]] as const).map(([v, l]) => (
              <button key={v} type="button" aria-pressed={every === v} onClick={() => setEvery(v)}>{l}</button>
            ))}
          </div>
        </fieldset>
        <p className="lb" style={{ margin: 0, lineHeight: 1.5 }} aria-live="polite">{repeatHint(date, every)} Списання з&apos;являються в кожному періоді, на який припадають, і додаються до плану витрати «Підписки».</p>
      </form>
    </Modal>
  );
}

const MONTHS_G = ["січня", "лютого", "березня", "квітня", "травня", "червня", "липня", "серпня", "вересня", "жовтня", "листопада", "грудня"];
const WEEKDAYS = ["неділі", "понеділка", "вівторка", "середи", "четверга", "пʼятниці", "суботи"];

/** «Щомісяця 25-го. Наступні: 25 січня, 25 лютого, 25 березня.» */
function repeatHint(date: string, every: Every): string {
  if (!date) return "";
  const d = parseIso(date);
  const far = isoDate(new Date(d.getFullYear() + 3, d.getMonth(), d.getDate()));
  const next = chargesIn({ start_date: date, every }, date, far).slice(1, 4)
    .map((x) => { const t = parseIso(x); return `${t.getDate()} ${MONTHS_G[t.getMonth()]}${t.getFullYear() !== d.getFullYear() ? ` ${t.getFullYear()}` : ""}`; });
  const how = every === "month" ? `Щомісяця ${d.getDate()}-го числа${d.getDate() > 28 ? " (у коротших місяцях — в останній день)" : ""}.`
    : every === "week" ? `Щотижня до ${WEEKDAYS[d.getDay()]}.` : `Щороку ${d.getDate()} ${MONTHS_G[d.getMonth()]}.`;
  return `${how} Наступні: ${next.join(", ")}.`;
}
