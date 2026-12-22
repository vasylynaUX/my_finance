"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";
import { AuthError, AuthPage, EmailField, NewPasswordField } from "@/components/auth-form";
import { createClient } from "@/lib/supabase/client";

type Info = { kind: "invite" | "reset"; email: string };

async function call<T>(method: "PUT" | "POST", body: object): Promise<T> {
  const r = await fetch("/api/access/accept", { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? "Щось пішло не так. Спробуйте ще раз.");
  return j as T;
}

/** Одноразове посилання: запрошення створює вхід, посилання для пароля — змінює пароль. */
export function InviteView({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const [info, setInfo] = useState<Info | null>(null);
  const [gone, setGone] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [agree, setAgree] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    call<Info>("PUT", { token }).then((i) => { if (live) { setInfo(i); setEmail(i.email); } }, (e: Error) => { if (live) setGone(e.message); });
    return () => { live = false; };
  }, [token]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      const r = await call<{ email: string }>("POST", { token, email, password, agree });
      const { error } = await createClient().auth.signInWithPassword({ email: r.email, password });
      // Повне перезавантаження, щоб не лишилося даних того, хто був у цьому браузері раніше.
      window.location.assign(new URL(error ? "/login" : "/finance/plan", window.location.origin).href);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  if (gone) {
    return (
      <AuthPage title="Посилання не діє">
        <p className="lb" style={{ margin: 0, fontSize: 14, lineHeight: 1.5 }}>{gone}</p>
        <Link href="/login" className="btn">До входу</Link>
      </AuthPage>
    );
  }
  if (!info) return <AuthPage title="Хвилинку…"><p className="lb" style={{ margin: 0 }}>Перевіряю посилання</p></AuthPage>;

  const invite = info.kind === "invite";
  return (
    <AuthPage title={invite ? "Вас запрошено" : "Новий пароль"} onSubmit={submit}>
      <p className="lb" style={{ margin: 0, fontSize: 14, lineHeight: 1.5 }}>
        {invite ? "Створіть вхід до «Простору». У вас буде власний порожній бюджет: інші користувачі сайту його не бачать." : "Введіть новий пароль. Усі ваші дані лишаються на місці."}
      </p>
      <EmailField value={email} onChange={setEmail} readOnly={!invite} hint={invite ? "Перевірте, чи без помилок: з нею ви входитимете" : undefined} />
      <NewPasswordField value={password} onChange={setPassword} />
      {invite ? (
        <label className="consent">
          <input type="checkbox" required checked={agree} onChange={(e) => setAgree(e.target.checked)} />
          <span>Погоджуюся з <a href="/privacy" target="_blank">політикою приватності</a> і розумію, що власниця сайту має технічний доступ до бази</span>
        </label>
      ) : null}
      {error ? <AuthError>{error}</AuthError> : null}
      <button className="btn pri" disabled={busy}>{busy ? "Зберігаю…" : invite ? "Створити й увійти" : "Зберегти й увійти"}</button>
    </AuthPage>
  );
}
