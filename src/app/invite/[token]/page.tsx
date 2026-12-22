import type { Metadata } from "next";
import { Suspense } from "react";
import { InviteView } from "@/components/invite";

export const metadata: Metadata = {
  title: "Запрошення",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  return (
    <Suspense fallback={<p className="wrap lb">Завантажую…</p>}>
      <InviteView params={params} />
    </Suspense>
  );
}
