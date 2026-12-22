"use client";

import { useCallback, useEffect, useState } from "react";
import { publicOrigin } from "@/lib/wishlist";

type Invite = { id: string; note: string; expires_at: string };
type User = { id: string; email: string; created_at: string; last_sign_in_at: string | null; me: boolean };
type State = { signupsOpen: boolean | null; invites: Invite[]; users: User[] };
type Made = { title: string; text: string; url: string };

async function api<T>(method: string, body?: object): Promise<T> {
  const r = await fetch("/api/access", { method, headers: body ? { "content-type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? "Щось пішло не так. Спробуйте ще раз.");
  return j as T;
}

const day = (iso: string) => new Date(iso).toLocaleDateString("uk-UA", { day: "numeric", month: "long" });

/** Запрошення й список користувачів. Сервер віддає ці дані лише власниці. */
export default function AccessPage() {
  const [state, setState] = useState<State | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<Made | null>(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(() => api<State>("GET").then(setState), []);
  useEffect(() => { load().catch((e: Error) => setError(e.message)); }, [load]);

  async function run(f: () => Promise<void>) {
    setBusy(true); setError(null);
    try { await f(); await load(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  const show = (token: string, title: string, text: string) => {
    setCopied(false);
    setMade({ title, text, url: `${publicOrigin(window.location.origin).replace(/\/+$/, "")}/invite/${token}` });
  };
  const invite = (e: React.FormEvent) => {
    e.preventDefault();
    run(async () => {
      const { token } = await api<{ token: string }>("POST", { action: "invite", note });
      show(token, note.trim() ? `Запрошення: ${note.trim()}` : "Запрошення готове", "Для однієї людини, діє 7 днів. Скопіюйте зараз: потім його не можна буде переглянути, лише створити нове.");
      setNote("");
    });
  };
  const reset = (u: User) => run(async () => {
    const { token } = await api<{ token: string }>("POST", { action: "reset", userId: u.id });
    show(token, `Новий пароль для ${u.email}`, "Надішліть саме цій людині: посилання відкриває доступ до її даних. Діє 24 години й один раз.");
  });
  async function copy() {
    if (!made) return;
    try { await navigator.clipboard.writeText(made.url); setCopied(true); } catch { setCopied(false); }
  }

  return (
    <main className="wrap narrow">
      <h1 className="subnav-title">Доступ</h1>
      {error ? <div className="warn" role="alert">{error}</div> : null}
      {!state ? (error ? null : <p className="lb">Завантажую…</p>) : (
        <>
          {state.signupsOpen ? (
            <div className="warn" role="alert">У Supabase відкрита вільна реєстрація, тож вхід можна створити й без запрошення. Вимкніть її: Authentication → Sign In / Providers → Allow new users to sign up.</div>
          ) : null}
          <section className="card pad">
            <h2>Запросити людину</h2>
            <p className="lb" style={{ margin: 0, lineHeight: 1.5 }}>Надішліть посилання в будь-якому месенджері. Людина сама вкаже пошту й пароль і почне з порожнього бюджету.</p>
            <form onSubmit={invite} className="acc-new">
              <input className="input" aria-label="Для кого запрошення" placeholder="Для кого, наприклад Оля" maxLength={60} value={note} onChange={(e) => setNote(e.target.value)} />
              <button className="btn pri" disabled={busy}>Створити посилання</button>
            </form>
          </section>
          {made ? (
            <section className="card pad" aria-live="polite">
              <h2>{made.title}</h2>
              <div className="acc-new">
                <input className="input" aria-label="Посилання" readOnly value={made.url} onFocus={(e) => e.target.select()} />
                <button type="button" className="btn acc" onClick={copy}>{copied ? "Скопійовано" : "Скопіювати"}</button>
              </div>
              <p className="lb" style={{ margin: 0, lineHeight: 1.5 }}>{made.text}</p>
            </section>
          ) : null}
          {state.invites.length ? (
            <section className="card pad">
              <h2>Ще не використані</h2>
              <ul className="acc-list">
                {state.invites.map((i) => (
                  <li key={i.id}>
                    <div><b>{i.note || "Без імені"}</b><span className="lb">Діє до {day(i.expires_at)}</span></div>
                    <button type="button" className="btn small" disabled={busy} aria-label={`Скасувати запрошення ${i.note}`} onClick={() => run(async () => { await api("DELETE", { id: i.id }); setMade(null); })}>Скасувати</button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          <section className="card pad">
            <h2>Користувачі</h2>
            <ul className="acc-list">
              {state.users.map((u) => (
                <li key={u.id}>
                  <div><b>{u.email}</b><span className="lb">{u.me ? "Це ви" : u.last_sign_in_at ? `Останній вхід ${day(u.last_sign_in_at)}` : "Ще не входили"}</span></div>
                  {u.me ? null : <button type="button" className="btn small" disabled={busy} aria-label={`Новий пароль для ${u.email}`} onClick={() => reset(u)}>Новий пароль</button>}
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </main>
  );
}
