"use client";

import { BrandLogo } from "@/components/ui/brand-logo";
import { MIN_PASSWORD } from "@/lib/password";

/** Спільний вигляд сторінок без входу: логотип, заголовок і форма по центру. */
export function AuthPage({ title, children, onSubmit }: { title: string; children: React.ReactNode; onSubmit?: (e: React.FormEvent) => void }) {
  const style = { width: "100%", maxWidth: 400, display: "grid", gap: 16 };
  const inner = (
    <>
      <div className="brand" style={{ fontSize: 18 }}><BrandLogo size={36} />ПРОСТІР</div>
      <h1 style={{ fontSize: 36, lineHeight: 1.05, letterSpacing: "-0.03em", margin: 0 }}>{title}</h1>
      {children}
    </>
  );
  return (
    <main style={{ minHeight: "100%", display: "grid", placeItems: "center", padding: 16 }}>
      {onSubmit ? <form onSubmit={onSubmit} style={style}>{inner}</form> : <div style={style}>{inner}</div>}
    </main>
  );
}

export function EmailField({ value, onChange, hint, readOnly }: { value: string; onChange?: (v: string) => void; hint?: string; readOnly?: boolean }) {
  return (
    <div className="field">
      <label className="lb" htmlFor="email">Пошта</label>
      <input id="email" className="input" type="email" autoComplete="username" required readOnly={readOnly} value={value} onChange={(e) => onChange?.(e.target.value)} />
      {hint ? <span className="lb">{hint}</span> : null}
    </div>
  );
}

export function NewPasswordField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="field">
      <label className="lb" htmlFor="password">Новий пароль</label>
      <input id="password" className="input" type="password" autoComplete="new-password" required minLength={MIN_PASSWORD} value={value} onChange={(e) => onChange(e.target.value)} />
      <span className="lb">Щонайменше {MIN_PASSWORD} символів</span>
    </div>
  );
}

export const AuthError = ({ children }: { children: React.ReactNode }) => <div className="warn" role="alert" style={{ marginTop: 0 }}>{children}</div>;
