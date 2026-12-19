"use client";

import { use, useCallback, useEffect, useMemo, useState } from "react";
import { BrandLogo } from "@/components/ui/brand-logo";
import { Ui } from "@/components/ui/icons";
import { Thumb } from "@/components/wishlist/ui";
import { PRIORITY_RANK, price, prioOf, safeHref, type GuestList, type GuestWish } from "@/lib/wishlist";
import { createWishStore, guestKey } from "@/lib/wishlist-store";

const ORDER = { free: 0, mine: 1, taken: 2 } as const;
const POLL_MS = 15_000;

export function GuestView({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const store = useMemo(() => createWishStore(), []);
  const [key, setKey] = useState("");
  const [list, setList] = useState<GuestList | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Ключ гостя з'являється лише в браузері.
  useEffect(() => { setKey(guestKey()); }, []); // eslint-disable-line react-hooks/set-state-in-effect

  const load = useCallback(async () => {
    if (!key) return;
    try { setList(await store.guestLoad(token, key)); setError(null); }
    catch (e) { setError((e as Error).message); }
  }, [store, token, key]);

  useEffect(() => {
    load(); // eslint-disable-line react-hooks/set-state-in-effect
    // Поки сторінка відкрита, оновлюємо її, щоб бачити, що забрали інші.
    const t = setInterval(() => { if (document.visibilityState === "visible") load(); }, POLL_MS);
    const onShow = () => { if (document.visibilityState === "visible") load(); };
    document.addEventListener("visibilitychange", onShow);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", onShow); };
  }, [load]);

  async function act(w: GuestWish, kind: "take" | "cancel") {
    setBusy(w.id);
    setNotice(null);
    try {
      const r = kind === "take" ? await store.reserve(token, w.id, key) : await store.cancel(token, w.id, key);
      if (kind === "take" && r === "taken") setNotice(`«${w.title}» хтось щойно забронював. Обери інший подарунок.`);
      else if (r === "gone") setNotice("Цього бажання вже немає в списку.");
    } catch (e) {
      setNotice(`Не вдалося: ${(e as Error).message}`);
    } finally {
      await load();
      setBusy(null);
    }
  }

  if (error && list === undefined) return <GuestShell><div className="warn" role="alert">Не вдалося відкрити список: {error}</div></GuestShell>;
  if (list === undefined) return <GuestShell><p className="lb">Завантажую список…</p></GuestShell>;
  if (list === null) {
    return (
      <GuestShell>
        <div className="card pad">
          <h1 className="wl-guest-h1">Список недоступний</h1>
          <p className="lb" style={{ margin: 0, lineHeight: 1.5 }}>Посилання застаріло або власниця тимчасово закрила доступ. Попроси в неї нове посилання.</p>
        </div>
      </GuestShell>
    );
  }

  const items = [...list.items].sort((a, b) => ORDER[a.state] - ORDER[b.state] || PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]);
  const free = items.filter((x) => x.state === "free").length;
  return (
    <GuestShell>
      <h1 className="wl-guest-h1">{list.name}</h1>
      <p className="lb" style={{ margin: 0, lineHeight: 1.5, fontSize: 14 }}>Обери подарунок і натисни «Беру». Інші одразу побачать, що його зайнято. Імен ніхто не бачить.</p>
      {items.length ? <p className="lb" style={{ margin: 0 }}>Вільно: {free} · Зайнято: {items.length - free}</p> : null}
      {notice ? <div className="wl-notice" role="status">{notice}</div> : null}
      {error ? <div className="warn" role="alert">Не вдалося оновити: {error}</div> : null}
      {items.length ? (
        <ul className="wl-guest-list">
          {items.map((w) => <GuestCard key={w.id} w={w} busy={busy === w.id} onTake={() => act(w, "take")} onCancel={() => act(w, "cancel")} />)}
        </ul>
      ) : <p className="empty">У цьому списку поки немає бажань.</p>}
      <p className="lb" style={{ textAlign: "center", margin: "8px 0 0" }}>Скасувати бронь можна лише з цього браузера.</p>
    </GuestShell>
  );
}

function GuestShell({ children }: { children: React.ReactNode }) {
  return (
    <main className="wl-guest">
      <div className="row lb" style={{ gap: 8 }}><BrandLogo />Список бажань</div>
      {children}
    </main>
  );
}

function GuestCard({ w, busy, onTake, onCancel }: { w: GuestWish; busy: boolean; onTake: () => void; onCancel: () => void }) {
  const p = prioOf(w.priority);
  const href = safeHref(w.url);
  return (
    <li className={`card wl-gcard${w.state === "taken" ? " taken" : ""}`}>
      <div className="row" style={{ flexWrap: "nowrap", alignItems: "flex-start", gap: 12 }}>
        <Thumb src={w.image_url} size={72} />
        <div className="wl-card-body">
          <h2 className="wl-card-title">{w.title}</h2>
          <span className="row" style={{ gap: 6 }}>
            {w.price != null ? <b className="num">{price(w.price, w.currency)}</b> : null}
            <span className="chip" style={{ color: p.color, background: p.bg }}>{p.label}</span>
          </span>
          {w.notes ? <small>{w.notes}</small> : null}
          {w.description ? <small>{w.description}</small> : null}
        </div>
      </div>
      <div className="row" style={{ justifyContent: "space-between", flexWrap: "nowrap" }}>
        {href ? <a className="wl-shop" href={href} target="_blank" rel="noopener noreferrer">У магазині<Ui k="ext" size={12} /></a> : <span />}
        {w.state === "free" ? <button type="button" className="btn pri" disabled={busy} onClick={onTake} aria-label={`Беру: ${w.title}`}>{busy ? "Бронюю…" : "Беру"}</button>
          : w.state === "mine" ? (
            <span className="row" style={{ flexWrap: "nowrap" }}>
              <span className="ok-t" style={{ fontSize: 13, fontWeight: 600 }}>Ти береш це</span>
              <button type="button" className="btn" disabled={busy} onClick={onCancel} aria-label={`Скасувати бронь: ${w.title}`}>Скасувати</button>
            </span>
          ) : <span className="wl-taken"><Ui k="lock" size={14} />Зайнято</span>}
      </div>
    </li>
  );
}
