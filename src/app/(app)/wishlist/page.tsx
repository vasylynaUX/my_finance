"use client";

import { WishBoard } from "@/components/wishlist/board";
import { WishProvider } from "@/components/wishlist/provider";

export default function WishlistPage() {
  return <WishProvider><WishBoard /></WishProvider>;
}
