"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useBudget } from "@/components/budget";
import { Modal } from "@/components/ui/kit";
import { exportMyData } from "@/lib/export";
import { DEMO } from "@/lib/store";
import { createClient } from "@/lib/supabase/client";

export default function AccountPage() {
  const { showToast } = useBudget();
  const [email, setEmail] = useState("");
  // null — ще не знаємо: тоді не показуємо ні запрошень, ні видалення.
  const [owner, setOwner] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    if (DEMO) return;
    let live = true;
    const sb = createClient();
    sb.auth.getSession().then(({ data }) => { if (live) setEmail(data.session?.user.email ?? ""); });
    sb.from("app_owner").select("user_id").maybeSingle().then(({ data, error }) => { if (live && !error) setOwner(!!data); });
    return () => { live = false; };
  }, []);

  async function download() {
    setSaving(true);
    try {
      const url = URL.createObjectURL(await exportMyData());
      const a = document.createElement("a");
      a.href = url;
      a.download = `prostir-${new Date().toISOString().slice(0, 10)}.zip`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      showToast(`Не вдалося зібрати дані: ${(e as Error).message}`);
    } finally { setSaving(false); }
  }

  return (
    <main className="wrap narrow">
      <h1 className="subnav-title">Акаунт</h1>
      {email ? <p className="lb" style={{ margin: 0 }}>{email}</p> : null}
      {owner ? (
        <section className="card pad acc-card">
          <h2>Доступ для інших</h2>
          <p className="lb">Запросіть людину або дайте їй посилання для нового пароля.</p>
          <Link href="/access" className="btn pri">Керувати доступом</Link>
        </section>
      ) : null}
      <section className="card pad acc-card">
        <h2>Мої дані</h2>
        <p className="lb">Архів з усім, що ви внесли: таблиці для Excel, фото й файл data.json.</p>
        <button type="button" className="btn" disabled={saving || DEMO} onClick={download}>{saving ? "Збираю…" : "Завантажити мої дані"}</button>
      </section>
      <section className="card pad acc-card">
        <h2>Приватність</h2>
        <p className="lb">Що зберігає сайт, де саме і хто це може бачити.</p>
        <Link href="/privacy" className="btn">Політика приватності</Link>
      </section>
      {owner === false ? (
        <section className="card pad acc-card">
          <h2>Видалити акаунт</h2>
          <p className="lb">Зникнуть бюджет, запаси, цілі, вішліст, знахідки і фото. Відновити їх буде неможливо.</p>
          <button type="button" className="btn danger" onClick={() => setAsking(true)}>Видалити акаунт</button>
        </section>
      ) : null}
      {asking ? <DeleteDialog onClose={() => setAsking(false)} /> : null}
    </main>
  );
}

function DeleteDialog({ onClose }: { onClose: () => void }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      const r = await fetch("/api/account", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ password }) });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? "Щось пішло не так. Спробуйте ще раз.");
      // Користувача вже немає, тож лише прибираємо вхід із цього браузера.
      await createClient().auth.signOut({ scope: "local" });
      window.location.assign(new URL("/login", window.location.origin).href);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <Modal title="Видалити акаунт назавжди?" sub="Усі ваші записи й фото зникнуть. Якщо вони ще потрібні, спершу завантажте свої дані." width={460} onClose={onClose}
      footer={<><button type="button" className="btn" onClick={onClose}>Залишити</button><button form="del-acc" className="btn danger" disabled={busy}>{busy ? "Видаляю…" : "Видалити назавжди"}</button></>}>
      <form id="del-acc" onSubmit={submit} className="field">
        <label className="lb" htmlFor="del-pass">Ваш пароль</label>
        <input id="del-pass" className="input" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        {error ? <div className="warn" role="alert">{error}</div> : null}
      </form>
    </Modal>
  );
}
