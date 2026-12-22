"use client";

import { FindsList } from "@/components/finds/list";
import { FindsProvider } from "@/components/finds/provider";

export default function FindsPage() {
  return <FindsProvider><FindsList /></FindsProvider>;
}
