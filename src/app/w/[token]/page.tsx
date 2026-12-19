import type { Metadata } from "next";
import { Suspense } from "react";
import { GuestView } from "@/components/wishlist/guest";

// Сторінка групи за посиланням: відкривається без входу, не індексується і не передає адресу сайтам магазинів.
export const metadata: Metadata = {
  title: "Список бажань",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function GuestPage({ params }: { params: Promise<{ token: string }> }) {
  return (
    <Suspense fallback={<p className="wl-guest lb">Завантажую список…</p>}>
      <GuestView params={params} />
    </Suspense>
  );
}
