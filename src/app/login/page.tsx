"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { BrandLogo } from "@/components/ui/brand-logo";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    const { error } = await createClient().auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) return setError("Неправильна пошта або пароль");
    router.replace("/finance/plan");
    router.refresh();
  }

  return (
    <main style={{ minHeight: "100%", display: "grid", placeItems: "center", padding: 16 }}>
      <form onSubmit={submit} style={{ width: "100%", maxWidth: 400, display: "grid", gap: 16 }}>
        <div className="brand" style={{ fontSize: 18 }}><BrandLogo size={36} />ПРОСТІР</div>
        <h1 style={{ fontSize: 36, lineHeight: 1.05, letterSpacing: "-0.03em", margin: 0 }}>Вхід</h1>
        <div className="field">
          <label className="lb" htmlFor="email">Пошта</label>
          <input id="email" className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="field">
          <label className="lb" htmlFor="password">Пароль</label>
          <input id="password" className="input" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        {error ? <div className="warn" role="alert" style={{ marginTop: 0 }}>{error}</div> : null}
        <button className="btn pri" disabled={busy}>{busy ? "Входжу…" : "Увійти"}</button>
      </form>
    </main>
  );
}
