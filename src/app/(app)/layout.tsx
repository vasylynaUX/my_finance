import { connection } from "next/server";
import { Suspense } from "react";
import { Shell } from "@/components/shell";

// Бюджет залежить від сьогоднішньої дати й даних користувача, тож рендериться лише на запит.
async function Dynamic({ children }: { children: React.ReactNode }) {
  await connection();
  return <Shell>{children}</Shell>;
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<p className="wrap note" style={{ paddingTop: 40 }}>Завантажую…</p>}>
      <Dynamic>{children}</Dynamic>
    </Suspense>
  );
}
