"use client";

import Link from "next/link";
import { useState } from "react";
import { AuthPage, EmailField } from "@/components/auth-form";
import { createClient } from "@/lib/supabase/client";

export default function Forgot() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<"sent" | "failed" | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { error } = await createClient().auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/reset` });
    setBusy(false);
    setResult(error ? "failed" : "sent");
  }

  const text = { margin: 0, fontSize: 14, lineHeight: 1.5 };
  if (result) {
    return (
      <AuthPage title={result === "sent" ? "Перевірте пошту" : "Лист не надіслано"}>
        {result === "sent" ? <p className="lb" style={text}>Якщо вхід із поштою {email.trim()} існує, туди прийде лист із посиланням. Відкрийте його в цьому ж браузері. Перевірте й «Спам».</p> : null}
        <p className="lb" style={text}>{result === "sent" ? "Листа немає або не пам’ятаєте, яка була пошта?" : "Зараз сайт не може надіслати лист на цю адресу."} Напишіть людині, яка вас запросила: вона бачить вашу пошту й дасть посилання для нового пароля. Ваші дані нікуди не зникнуть.</p>
        <Link href="/login" className="btn">До входу</Link>
      </AuthPage>
    );
  }
  return (
    <AuthPage title="Забули пароль?" onSubmit={submit}>
      <p className="lb" style={text}>Вкажіть пошту, з якою входите. Надішлемо посилання, щоб задати новий пароль.</p>
      <EmailField value={email} onChange={setEmail} />
      <button className="btn pri" disabled={busy}>{busy ? "Надсилаю…" : "Надіслати посилання"}</button>
      <Link href="/login" className="linkbtn" style={{ justifyContent: "center" }}>Назад до входу</Link>
    </AuthPage>
  );
}
