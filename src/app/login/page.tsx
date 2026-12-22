"use client";

import Link from "next/link";
import { useState } from "react";
import { AuthError, AuthPage, EmailField } from "@/components/auth-form";
import { createClient } from "@/lib/supabase/client";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    const { error } = await createClient().auth.signInWithPassword({ email: email.trim(), password });
    if (error) {
      setBusy(false);
      return setError(error.code === "invalid_credentials" ? "Неправильна пошта або пароль" : "Не вдалося увійти. Спробуйте ще раз за хвилину.");
    }
    // Після входу — на «План» або назад до «Знахідок», якщо людина саме зберігала сайт. Інших адрес не приймаємо.
    const next = new URLSearchParams(window.location.search).get("next") ?? "";
    const to = /^\/finds(\?|$)/.test(next) ? next + window.location.hash : "/finance/plan";
    window.location.assign(new URL(to, window.location.origin).href);
  }

  return (
    <AuthPage title="Вхід" onSubmit={submit}>
      <EmailField value={email} onChange={setEmail} />
      <div className="field">
        <label className="lb" htmlFor="password">Пароль</label>
        <input id="password" className="input" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      </div>
      {error ? <AuthError>{error}</AuthError> : null}
      <button className="btn pri" disabled={busy}>{busy ? "Входжу…" : "Увійти"}</button>
      <Link href="/forgot" className="linkbtn" style={{ justifyContent: "center" }}>Забули пароль чи пошту?</Link>
    </AuthPage>
  );
}
