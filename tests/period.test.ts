// Поділ бюджету на періоди за правилами користувача.
// Запуск: node --test tests/period.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_RULES, normalizeKey, periodLabel, periodOf, periodRange, samePeriodLastMonth, setRules, shiftPeriod, withRule } from "../src/lib/period.ts";

test("за замовчуванням: 4–17 і 18–3", () => {
  setRules([]);
  assert.equal(periodOf("2026-12-19"), "2026-12-18");
  assert.equal(periodOf("2027-01-02"), "2026-12-18");
  assert.equal(periodOf("2027-01-04"), "2027-01-04");
  assert.deepEqual(periodRange("2026-12-18"), { start: "2026-12-18", end: "2027-01-03" });
  assert.equal(shiftPeriod("2026-12-18", 1), "2027-01-04");
  assert.equal(shiftPeriod("2026-12-18", -3), "2026-11-04");
  assert.equal(samePeriodLastMonth("2026-12-18"), "2026-11-18");
  assert.equal(periodLabel("2026-12-18"), "18 грудня – 3 січня");
});

test("старі ключі A/B", () => {
  assert.equal(normalizeKey("2026-12-A"), "2026-12-04");
  assert.equal(normalizeKey("2026-12-B"), "2026-12-18");
  assert.deepEqual(periodRange("2026-12-B", DEFAULT_RULES), { start: "2026-12-18", end: "2027-01-03" });
});

test("місяць від 4 числа з наступного періоду", () => {
  const r = withRule([], { kind: "month", day: 4 }, "2027-01-04");
  assert.deepEqual(periodRange("2026-12-18", r), { start: "2026-12-18", end: "2027-01-03" });
  assert.deepEqual(periodRange("2027-01-04", r), { start: "2027-01-04", end: "2027-02-03" });
  assert.equal(periodOf("2027-01-20", r), "2027-01-04");
  assert.equal(shiftPeriod("2026-12-04", 2, r), "2027-01-04");
  assert.equal(shiftPeriod("2027-02-04", -2, r), "2026-12-18");
});

test("перехід посеред періоду правила: перший період скорочений", () => {
  const r = withRule([], { kind: "month", day: 1 }, "2026-12-18");
  assert.deepEqual(periodRange("2026-12-18", r), { start: "2026-12-18", end: "2026-12-31" });
  assert.equal(shiftPeriod("2026-12-18", 1, r), "2027-01-01");
  assert.equal(shiftPeriod("2026-12-18", -1, r), "2026-12-04");
});

test("тиждень від понеділка", () => {
  const r = withRule([], { kind: "week", weekday: 1 }, "2026-12-21");
  assert.deepEqual(periodRange("2026-12-21", r), { start: "2026-12-21", end: "2026-12-27" });
  assert.equal(periodOf("2027-01-03", r), "2026-12-28");
  // останній період старого правила обрізаний початком нового
  assert.deepEqual(periodRange("2026-12-18", r), { start: "2026-12-18", end: "2026-12-20" });
  setRules(r);
  assert.equal(samePeriodLastMonth("2027-01-04"), "2026-12-28");
});

test("два тижні від дати", () => {
  const r = withRule([], { kind: "biweek", anchor: "2027-01-04" }, "2027-01-04");
  assert.deepEqual(periodRange("2027-01-18", r), { start: "2027-01-18", end: "2027-01-31" });
  assert.equal(periodOf("2027-02-10", r), "2027-02-01");
});

test("двічі на місяць з іншими числами; нове правило замінює пізніші", () => {
  const r1 = withRule([], { kind: "month", day: 1 }, "2027-02-01");
  const r2 = withRule(r1, { kind: "half", days: [1, 15] }, "2027-01-04");
  assert.equal(r2.length, 2);
  assert.deepEqual(periodRange("2027-01-04", r2), { start: "2027-01-04", end: "2027-01-14" });
  assert.deepEqual(periodRange("2027-01-15", r2), { start: "2027-01-15", end: "2027-01-31" });
  assert.equal(periodOf("2027-02-20", r2), "2027-02-15");
});

test("місяць від 28 і лютий", () => {
  const r = withRule([], { kind: "month", day: 28 }, "2027-01-28");
  assert.deepEqual(periodRange("2027-01-28", r), { start: "2027-01-28", end: "2027-02-27" });
});
