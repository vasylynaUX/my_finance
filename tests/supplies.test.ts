// Логіка «Запасів»: прогноз, підказки, ціна за день, теги. Запуск: node --test tests/supplies.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { averagePerDay, days, dayText, hintDone, matchTags, supplyIcon, supplyState, things, toBuyIn, trend, type Pack, type Supply } from "../src/lib/supplies.ts";

const T = "2026-12-26"; // період 18 грудня – 3 січня
const supply = (x: Partial<Supply> = {}): Supply => ({
  id: "s", name: "Корм", size: "", price: null, tags: [], shelf_months: null, guess_days: null, spares: 0, remind_days: 7,
  category_id: null, paused: false, hint: null, created_at: "2026-01-01T00:00:00Z", ...x,
});
let n = 0;
const pack = (opened_on: string, finished_on: string | null = null, x: Partial<Pack> = {}): Pack =>
  ({ id: `p${++n}`, supply_id: "s", label: "", opened_on, finished_on, price: null, created_at: "2026-01-01T00:00:00Z", ...x });

test("перша упаковка без припущення: прогнозу немає", () => {
  const s = supplyState(supply(), [pack("2026-12-20")], T);
  assert.deepEqual([s.status, s.usual, s.end, s.buyOn, s.open[0].day], ["first", null, null, null, 7]);
});

test("припущення дає прогноз, історія його замінює", () => {
  const g = supplyState(supply({ guess_days: 30 }), [pack("2026-12-20")], T);
  assert.deepEqual([g.usual, g.known, g.end, g.status], [30, false, "2027-01-18", "ok"]);
  const h = supplyState(supply({ guess_days: 30 }), [pack("2026-12-20"), pack("2026-12-10", "2026-12-19")], T);
  assert.deepEqual([h.usual, h.known, h.end], [10, true, "2026-12-29"]);
});

test("перший і останній день рахуються; відкрито й закінчено того ж дня — 1 день", () => {
  assert.equal(supplyState(supply(), [pack("2026-12-01", "2026-12-30")], T).usual, 30);
  assert.equal(supplyState(supply(), [pack("2026-12-01", "2026-12-01")], T).usual, 1);
});

test("середнє лише за п'ятьма останніми упаковками", () => {
  const old = pack("2026-01-01", "2026-04-10"); // 100 днів
  const recent = [5, 6, 7, 8, 9].map((m) => pack(`2026-0${m}-01`, `2026-0${m}-10`));
  assert.equal(supplyState(supply(), [old, ...recent], T).usual, 10);
});

test("перехід на літній час не краде дня", () => {
  assert.equal(supplyState(supply(), [pack("2026-03-20", "2026-04-08")], T).usual, 20);
  assert.equal(supplyState(supply(), [pack("2026-10-20", "2026-11-08")], T).usual, 20);
});

test("підказка за 7 днів до закінчення; кількість днів можна змінити", () => {
  const at = (opened: string, remind = 7) => supplyState(supply({ guess_days: 10, remind_days: remind }), [pack(opened)], T);
  assert.deepEqual([at("2026-12-24").end, at("2026-12-24").buyOn, at("2026-12-24").status], ["2027-01-02", T, "buy"]);
  assert.deepEqual([at("2026-12-25").buyOn, at("2026-12-25").status], ["2026-12-27", "ok"]);
  assert.equal(at("2026-12-24", 0).buyOn, "2027-01-02");
});

test("прострочений прогноз і закінчена річ: купувати сьогодні", () => {
  const late = supplyState(supply({ guess_days: 10 }), [pack("2026-12-01")], T);
  assert.deepEqual([late.left, late.buyOn, late.status], [-16, T, "buy"]);
  const over = supplyState(supply(), [pack("2026-12-01", "2026-12-20")], T);
  assert.deepEqual([over.status, over.buyOn, over.open.length], ["buy", T, 0]);
});

test("запасна відсуває покупку на свій строк", () => {
  const s = supplyState(supply({ guess_days: 10, spares: 2 }), [pack("2026-12-24")], T);
  assert.deepEqual([s.end, s.buyOn, s.status], ["2027-01-02", "2027-01-15", "ok"]);
  assert.equal(supplyState(supply({ spares: 1 }), [pack("2026-12-01", "2026-12-20")], T).status, "idle");
});

test("«поки не купуватиму» і ще не відкрите: без підказок", () => {
  assert.equal(supplyState(supply({ paused: true }), [pack("2026-12-01", "2026-12-20")], T).status, "idle");
  assert.equal(supplyState(supply({ paused: true, guess_days: 10 }), [pack("2026-12-24")], T).buyOn, null);
  assert.equal(supplyState(supply(), [], T).status, "idle");
});

test("строк після відкриття: береться раніша дата", () => {
  const cream = supplyState(supply({ guess_days: 300, shelf_months: 6 }), [pack("2026-08-31")], T);
  assert.deepEqual([cream.end, cream.open[0].byShelf], ["2027-02-28", true]);
  assert.equal(supplyState(supply({ guess_days: 30, shelf_months: 6 }), [pack("2026-12-20")], T).open[0].byShelf, false);
  const only = supplyState(supply({ shelf_months: 3, spares: 1 }), [pack("2026-12-20")], T);
  assert.equal(only.end, "2027-03-20");
  assert.ok(only.buyOn! > only.end!);
});

test("кілька відкритих: купувати, коли закінчиться остання, і стільки ж", () => {
  const s = supplyState(supply({ guess_days: 20, price: 100 }), [pack("2026-12-20"), pack("2026-12-10")], T);
  assert.deepEqual([s.open.map((o) => o.pack.opened_on), s.end, s.qty, s.cost], [["2026-12-10", "2026-12-20"], "2027-01-08", 2, 200]);
});

test("покупка потрапляє в період, коли час купити", () => {
  const s = supplyState(supply({ guess_days: 30 }), [pack("2026-12-20")], T); // купити 11 січня
  assert.equal(s.buyOn, "2027-01-11");
  assert.deepEqual([toBuyIn([s], "2026-12-18").length, toBuyIn([s], "2027-01-04").length, toBuyIn([s], "2027-01-18").length], [0, 1, 0]);
});

test("підказка: у плані — назавжди для цієї упаковки, відкладена — лише цього періоду", () => {
  const p = pack("2026-12-01");
  const at = (hint: Supply["hint"], packs = [p]) => supplyState(supply({ guess_days: 10, hint }), packs, T);
  assert.equal(hintDone(at(null), "2026-12-18"), false);
  assert.equal(hintDone(at({ pack: p.id, state: "planned", period: "2026-12-04" }), "2026-12-18"), true);
  assert.equal(hintDone(at({ pack: p.id, state: "skipped", period: "2026-12-18" }), "2026-12-18"), true);
  assert.equal(hintDone(at({ pack: p.id, state: "skipped", period: "2026-12-04" }), "2026-12-18"), false);
  // Закінчилась та сама упаковка — вдруге не нагадуємо; відкрили нову — підказка знову працює.
  assert.equal(hintDone(at({ pack: p.id, state: "planned", period: "2026-12-18" }, [{ ...p, finished_on: "2026-12-25" }]), "2026-12-18"), true);
  assert.equal(hintDone(at({ pack: p.id, state: "planned", period: "2026-12-18" }, [{ ...p, finished_on: "2026-12-25" }, pack("2026-12-26")]), "2026-12-18"), false);
});

test("ціна за день: прогнозна і середня з історії", () => {
  const s = supplyState(supply({ price: 300 }), [pack("2026-11-01", "2026-11-10", { price: 100 }), pack("2026-11-11", "2026-11-30", { price: 500 }), pack("2026-12-01", "2026-12-30")], T);
  assert.equal(averagePerDay(s), 20);
  assert.equal(averagePerDay(supplyState(supply({ price: 300, guess_days: 30 }), [], T)), 10);
  assert.equal(averagePerDay(supplyState(supply(), [], T)), null);
});

test("зміна темпу: лише помітна й послідовна", () => {
  const of = (...ends: number[]) => trend(supplyState(supply(), ends.map((d, i) => pack(`2026-0${i + 1}-01`, `2026-0${i + 1}-${String(d).padStart(2, "0")}`)), T));
  assert.deepEqual(of(28, 24, 20), { faster: true, days: [28, 24, 20] });
  assert.deepEqual(of(10, 20), { faster: false, days: [10, 20] });
  assert.equal(of(28, 20, 24), null);
  assert.equal(of(20, 19), null);
  assert.equal(of(20), null);
});

test("теги, слова й дати", () => {
  assert.ok(matchTags({ tags: ["Коти"] }, []) && matchTags({ tags: ["Коти", "Їжа"] }, ["Собака", "Їжа"]) && !matchTags({ tags: [] }, ["Коти"]));
  assert.deepEqual([1, 2, 5, 11, 12, 21, 22, 111].map(days), ["1 день", "2 дні", "5 днів", "11 днів", "12 днів", "21 день", "22 дні", "111 днів"]);
  assert.deepEqual([things(1), things(3), things(14)], ["1 річ", "3 речі", "14 речей"]);
  assert.deepEqual([dayText("2027-01-05", T), dayText("2025-12-05", T)], ["5 січня", "5 грудня 2025"]);
  assert.deepEqual([supplyIcon("Корм для котів", []), supplyIcon("Крем для рук", []), supplyIcon("Шампунь", []), supplyIcon("Кава", [])], ["paw", "jar", "bottle", null]);
});
