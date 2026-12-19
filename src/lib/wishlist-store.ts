"use client";

import { createClient } from "@/lib/supabase/client";
import { DEMO } from "@/lib/store";
import { hiddenBySurprise, type GuestList, type ReserveResult, type Wish, type WishGroup, type WishLink } from "@/lib/wishlist";

export type WishSnapshot = {
  groups: WishGroup[];
  wishes: Wish[];
  links: WishLink[];
  /** Бажання, які забронювали гості. Бронь у групах із сюрпризом сюди не потрапляє. */
  reserved: string[];
};

export type NewGroup = Omit<WishGroup, "id" | "share_token"> & { share_token?: string };
export type NewWish = Omit<Wish, "id">;

export interface WishStore {
  load(): Promise<WishSnapshot>;
  addGroup(row: NewGroup): Promise<WishGroup>;
  updateGroup(id: string, patch: Partial<Omit<WishGroup, "id">>): Promise<void>;
  removeGroups(ids: string[]): Promise<void>;
  addWish(row: NewWish): Promise<Wish>;
  updateWish(id: string, patch: Partial<NewWish>): Promise<void>;
  removeWishes(ids: string[]): Promise<void>;
  /** Задає повний набір груп бажання. */
  setLinks(wishId: string, groupIds: string[]): Promise<void>;
  /** Зберігає фото й повертає адресу для показу. */
  uploadImage(blob: Blob): Promise<string>;
  /** Сторінка гостя: група за ключем посилання; null — посилання недійсне або закрите. */
  guestLoad(token: string, guest: string): Promise<GuestList | null>;
  reserve(token: string, wishId: string, guest: string): Promise<ReserveResult>;
  cancel(token: string, wishId: string, guest: string): Promise<ReserveResult>;
}

export const WISHLIST_NEEDS_MIGRATION =
  "базу для вішліста ще не створено. Відкрийте Supabase → SQL Editor і виконайте файл supabase/migrations/20261223000000_wishlist.sql";

const G_COLS = "id,name,surprise,share_token,shared,sort";
const W_COLS = "id,title,url,description,notes,image_url,price,currency,priority,received_at,sort";
const normWish = (x: Record<string, unknown>) => ({
  ...x,
  price: x.price === null || x.price === undefined ? null : Number(x.price),
  sort: Number(x.sort ?? 0),
}) as Wish;
const normGroup = (x: Record<string, unknown>) => ({ ...x, sort: Number(x.sort ?? 0) }) as WishGroup;

function supabaseWishes(): WishStore {
  const sb = createClient();
  const check = <T,>(r: { data: T; error: { message: string } | null }) => {
    if (r.error) throw new Error(r.error.message);
    return r.data;
  };
  return {
    async load() {
      const [g, w, l, r] = await Promise.all([
        sb.from("wish_groups").select(G_COLS).order("sort"),
        sb.from("wishes").select(W_COLS).order("sort"),
        sb.from("wish_group_items").select("wish_id,group_id"),
        sb.from("wish_reservations").select("wish_id"),
      ]);
      if ([g, w, l, r].some((x) => x.error && /does not exist|schema cache|relation/i.test(x.error.message))) throw new Error(WISHLIST_NEEDS_MIGRATION);
      return {
        groups: ((check(g) ?? []) as Record<string, unknown>[]).map(normGroup),
        wishes: ((check(w) ?? []) as Record<string, unknown>[]).map(normWish),
        links: (check(l) ?? []) as WishLink[],
        reserved: ((check(r) ?? []) as { wish_id: string }[]).map((x) => x.wish_id),
      };
    },
    async addGroup(row) {
      return normGroup(check(await sb.from("wish_groups").insert(row).select(G_COLS).single()) as Record<string, unknown>);
    },
    async updateGroup(id, patch) { check(await sb.from("wish_groups").update(patch).eq("id", id)); },
    async removeGroups(ids) { if (ids.length) check(await sb.from("wish_groups").delete().in("id", ids)); },
    async addWish(row) {
      return normWish(check(await sb.from("wishes").insert(row).select(W_COLS).single()) as Record<string, unknown>);
    },
    async updateWish(id, patch) { check(await sb.from("wishes").update(patch).eq("id", id)); },
    async removeWishes(ids) { if (ids.length) check(await sb.from("wishes").delete().in("id", ids)); },
    async setLinks(wishId, groupIds) {
      const cur = ((check(await sb.from("wish_group_items").select("group_id").eq("wish_id", wishId)) ?? []) as { group_id: string }[]).map((x) => x.group_id);
      const add = groupIds.filter((g) => !cur.includes(g));
      const drop = cur.filter((g) => !groupIds.includes(g));
      if (add.length) check(await sb.from("wish_group_items").insert(add.map((group_id) => ({ wish_id: wishId, group_id }))));
      if (drop.length) check(await sb.from("wish_group_items").delete().eq("wish_id", wishId).in("group_id", drop));
    },
    async uploadImage(blob) {
      const { data } = await sb.auth.getUser();
      if (!data.user) throw new Error("Потрібно увійти");
      const path = `${data.user.id}/${crypto.randomUUID()}.webp`;
      check(await sb.storage.from("wishlist").upload(path, blob, { contentType: blob.type || "image/webp", upsert: false }));
      return sb.storage.from("wishlist").getPublicUrl(path).data.publicUrl;
    },
    async guestLoad(token, guest) {
      const r = await sb.rpc("wishlist_public", { p_token: token, p_guest: guest });
      if (r.error) throw new Error(r.error.message);
      if (!r.data) return null;
      const d = r.data as { name: string; items: Record<string, unknown>[] };
      return { name: d.name, items: d.items.map((x) => ({ ...normWish({ ...x, sort: 0 }), state: x.state })) } as GuestList;
    },
    async reserve(token, wishId, guest) {
      return check(await sb.rpc("wishlist_reserve", { p_token: token, p_wish: wishId, p_guest: guest })) as ReserveResult;
    },
    async cancel(token, wishId, guest) {
      return check(await sb.rpc("wishlist_cancel", { p_token: token, p_wish: wishId, p_guest: guest })) as ReserveResult;
    },
  };
}

// Демо-режим: усе в localStorage цього браузера, включно з бронюваннями гостей.
export const WISH_DEMO_KEY = "wishlist-demo-v1";
type DemoState = { groups: WishGroup[]; wishes: Wish[]; links: WishLink[]; res: { wish_id: string; guest: string }[] };

function demoWishes(): WishStore {
  const empty = (): DemoState => ({ groups: [], wishes: [], links: [], res: [] });
  const read = (): DemoState => {
    try { const s = localStorage.getItem(WISH_DEMO_KEY); if (s) return { ...empty(), ...JSON.parse(s) }; } catch {}
    return empty();
  };
  const write = (s: DemoState) => { try { localStorage.setItem(WISH_DEMO_KEY, JSON.stringify(s)); } catch { throw new Error("У демо-режимі закінчилось місце"); } };
  const mut = (f: (s: DemoState) => void) => { const s = read(); f(s); write(s); };
  const byToken = (s: DemoState, token: string) => s.groups.find((g) => g.share_token === token && g.shared);
  const inGroup = (s: DemoState, gid: string, wid: string) => s.links.some((l) => l.group_id === gid && l.wish_id === wid);
  return {
    async load() {
      const s = read();
      return {
        groups: s.groups, wishes: s.wishes, links: s.links,
        reserved: s.res.map((r) => r.wish_id).filter((id) => !hiddenBySurprise(id, s.links, s.groups)),
      };
    },
    async addGroup(row) {
      const g: WishGroup = { ...row, id: crypto.randomUUID(), share_token: row.share_token ?? crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "") };
      mut((s) => { s.groups.push(g); });
      return g;
    },
    async updateGroup(id, patch) { mut((s) => { const g = s.groups.find((x) => x.id === id); if (g) Object.assign(g, patch); }); },
    async removeGroups(ids) {
      mut((s) => { s.groups = s.groups.filter((g) => !ids.includes(g.id)); s.links = s.links.filter((l) => !ids.includes(l.group_id)); });
    },
    async addWish(row) {
      const w: Wish = { ...row, id: crypto.randomUUID() };
      mut((s) => { s.wishes.push(w); });
      return w;
    },
    async updateWish(id, patch) { mut((s) => { const w = s.wishes.find((x) => x.id === id); if (w) Object.assign(w, patch); }); },
    async removeWishes(ids) {
      mut((s) => {
        s.wishes = s.wishes.filter((w) => !ids.includes(w.id));
        s.links = s.links.filter((l) => !ids.includes(l.wish_id));
        s.res = s.res.filter((r) => !ids.includes(r.wish_id));
      });
    },
    async setLinks(wishId, groupIds) {
      mut((s) => { s.links = [...s.links.filter((l) => l.wish_id !== wishId), ...groupIds.map((group_id) => ({ wish_id: wishId, group_id }))]; });
    },
    async uploadImage(blob) {
      return new Promise<string>((ok, bad) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = bad; r.readAsDataURL(blob); });
    },
    async guestLoad(token, guest) {
      const s = read();
      const g = byToken(s, token);
      if (!g) return null;
      const items = s.wishes
        .filter((w) => inGroup(s, g.id, w.id) && !w.received_at)
        .sort((a, b) => a.sort - b.sort)
        .map((w) => {
          const r = s.res.find((x) => x.wish_id === w.id);
          const { received_at: _r, sort: _s, ...rest } = w; void _r; void _s;
          return { ...rest, state: !r ? "free" : r.guest === guest ? "mine" : "taken" } as const;
        });
      return { name: g.name, items };
    },
    async reserve(token, wishId, guest) {
      let out: ReserveResult = "gone";
      mut((s) => {
        const g = byToken(s, token);
        const w = s.wishes.find((x) => x.id === wishId);
        if (!g || !w || w.received_at || !inGroup(s, g.id, wishId) || guest.length < 20) return;
        const r = s.res.find((x) => x.wish_id === wishId);
        if (!r) { s.res.push({ wish_id: wishId, guest }); out = "ok"; } else out = r.guest === guest ? "ok" : "taken";
      });
      return out;
    },
    async cancel(token, wishId, guest) {
      let out: ReserveResult = "gone";
      mut((s) => {
        const g = byToken(s, token);
        if (!g || !inGroup(s, g.id, wishId)) return;
        const before = s.res.length;
        s.res = s.res.filter((r) => !(r.wish_id === wishId && r.guest === guest));
        if (s.res.length < before) out = "ok";
      });
      return out;
    },
  };
}

export const createWishStore = (): WishStore => (DEMO ? demoWishes() : supabaseWishes());

/** Випадковий ключ гостя: живе лише в його браузері й дозволяє скасувати власну бронь. */
export const GUEST_KEY = "wishlist-guest-key";
export function guestKey(): string {
  try {
    const k = localStorage.getItem(GUEST_KEY);
    if (k && k.length >= 20) return k;
    const b = new Uint8Array(24);
    crypto.getRandomValues(b);
    const made = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
    localStorage.setItem(GUEST_KEY, made);
    return made;
  } catch {
    // Без localStorage ключ живе до перезавантаження сторінки.
    return (globalThis as { __wishGuest?: string }).__wishGuest ??= crypto.randomUUID() + crypto.randomUUID();
  }
}
