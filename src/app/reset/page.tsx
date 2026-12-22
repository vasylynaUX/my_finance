"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AuthError, AuthPage, EmailField, NewPasswordField } from "@/components/auth-form";
import { createClient } from "@/lib/supabase/client";

// Сюди веде лист «Забули пароль?». Клієнт Supabase сам обмінює код з адреси на вхід.
export default function Reset() {
  const [email, setEmail] = useState<string | null | undefined>(undefined);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    (async () => {
      const auth = createClient().auth;
      // Помилка обміну означає, що лист застарів. Тоді не показуємо форму, навіть якщо в браузері є інший вхід.
      const { error } = await auth.initialize();
      // Після вдалого обміну клієнт прибирає code з адреси; якщо code лишився, лист відкрили в іншому браузері.
      const q = new URLSearchParams(window.location.search);
      const failed = !!error || q.has("error") || q.has("code");
      const { data } = await auth.getSession();
      if (live) setEmail(failed ? null : data.session?.user.email ?? null);
    })().catch(() => { if (live) setEmail(null); });
    return () => { live = false; };
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    const { error } = await createClient().auth.updateUser({ password });
    if (error) {
      setBusy(false);
      return setError(error.code === "same_password" ? "Це ваш теперішній пароль. Введіть інший."
        : error.code === "weak_password" ? "Пароль заслабкий. Зробіть його довшим, додайте цифри й великі літери."
        : "Не вдалося змінити пароль. Спробуйте ще раз або запросіть новий лист.");
    }
    window.location.assign(new URL("/finance/plan", window.location.origin).href);
  }

  if (email === undefined) return <AuthPage title="Хвилинку…"><p className="lb" style={{ margin: 0 }}>Перевіряю посилання</p></AuthPage>;
  if (email === null) {
    return (
      <AuthPage title="Посилання не діє">
        <p className="lb" style={{ margin: 0, fontSize: 14, lineHeight: 1.5 }}>Воно застаріло, вже використане або відкрите в іншому браузері, ніж той, де ви його замовляли.</p>
        <Link href="/forgot" className="btn pri">Надіслати нове</Link>
      </AuthPage>
    );
  }
  return (
    <AuthPage title="Новий пароль" onSubmit={submit}>
      <EmailField value={email} readOnly />
      <NewPasswordField value={password} onChange={setPassword} />
      {error ? <AuthError>{error}</AuthError> : null}
      <button className="btn pri" disabled={busy}>{busy ? "Зберігаю…" : "Зберегти"}</button>
    </AuthPage>
  );
}
