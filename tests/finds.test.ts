// Логіка «Знахідок»: адреси, «Поділитися», теги, фільтри; іконка сайту. Запуск: node --test tests/finds.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { filterSites, findUrl, sharedUrl, siteKey, siteUrl, tagChoices, usedTags, type Site } from "../src/lib/finds.ts";
import { parsePreview } from "../src/lib/link-preview.ts";

test("адреса: з протоколом і без, не адреси відхиляються", () => {
  assert.equal(siteUrl("shop.ua"), "https://shop.ua/");
  assert.equal(siteUrl(" http://shop.ua/a?b=1 "), "http://shop.ua/a?b=1");
  for (const bad of ["", "привіт", "два слова", "javascript:alert(1)", "file:///etc/passwd", "ftp://a.b", "https://u:p@shop.ua", "localhost"]) assert.equal(siteUrl(bad), "", bad);
});

test("адреса з тексту, яким діляться застосунки", () => {
  assert.equal(findUrl("Гарна сукня https://shop.ua/p/1?c=2."), "https://shop.ua/p/1?c=2");
  assert.equal(findUrl("Дивись:\nhttps://shop.ua/x\nклас"), "https://shop.ua/x");
  assert.equal(findUrl("просто текст"), "");
});

test("«Поділитися»: Android кладе адресу в url або text, iPhone — після #", () => {
  assert.equal(sharedUrl("?url=https%3A%2F%2Fshop.ua%2Fa", ""), "https://shop.ua/a");
  assert.equal(sharedUrl("?title=Shop&text=" + encodeURIComponent("Shop https://shop.ua/a?x=1&y=2"), ""), "https://shop.ua/a?x=1&y=2");
  assert.equal(sharedUrl("", "#https://shop.ua/a?x=1&y=2"), "https://shop.ua/a?x=1&y=2");
  assert.equal(sharedUrl("", "#https%3A%2F%2Fshop.ua%2Fa%3Fx%3D1"), "https://shop.ua/a?x=1");
  assert.equal(sharedUrl("", "#%"), "");
  assert.equal(sharedUrl("?utm_source=x", ""), "");
});

test("дублікати: www, скісна, якір і рекламні мітки не роблять сайт іншим", () => {
  const k = siteKey("https://shop.ua/a");
  for (const u of ["http://www.shop.ua/a/", "https://shop.ua/a#top", "https://shop.ua/a?utm_source=ig&fbclid=1"]) assert.equal(siteKey(u), k, u);
  assert.notEqual(siteKey("https://shop.ua/a?id=2"), siteKey("https://shop.ua/a?id=3"));
  assert.notEqual(siteKey("https://shop.ua/b"), k);
});

const site = (o: Partial<Site>): Site => ({ id: "1", url: "https://a.ua/", title: "A", icon_url: "", note: "", tags: [], opened_at: null, created_at: "2026-12-01T00:00:00Z", ...o });
test("фільтри діють разом, нові зверху", () => {
  const xs = [
    site({ id: "1", title: "Льон", note: "Сорочки", tags: ["Одяг"] }),
    site({ id: "2", title: "Лапи", note: "Корм", tags: ["Тварини"], opened_at: "2026-12-02T00:00:00Z", created_at: "2026-12-03T00:00:00Z" }),
    site({ id: "3", title: "Їжак", tags: ["Одяг", "Декор"], opened_at: "2026-12-02T00:00:00Z", created_at: "2026-12-04T00:00:00Z" }),
  ];
  const ids = (f: object) => filterSites(xs, { q: "", fresh: false, tag: null, ...f }).map((x) => x.id).join();
  assert.equal(ids({}), "3,2,1");
  assert.equal(ids({ tag: "Одяг" }), "3,1");
  assert.equal(ids({ tag: "Одяг", fresh: true }), "1");
  assert.equal(ids({ q: "СОРОЧ" }), "1");
  assert.equal(ids({ q: "їжак декор" }), "3");
  assert.equal(ids({ q: "a.ua" }), "3,2,1");
  assert.deepEqual(usedTags(xs)[0], { tag: "Одяг", n: 2 });
  assert.equal(tagChoices(xs)[0], "Одяг");
  assert.equal(tagChoices([site({ tags: ["одяг"] })]).filter((t) => t.toLowerCase() === "одяг").length, 1);
});

test("іконка: apple-touch-icon, далі найбільша, mask-icon не беремо", () => {
  const icon = (h: string) => parsePreview(h, "https://shop.ua/p/1").icon;
  assert.equal(icon(`<link rel="icon" sizes="32x32" href="/32.png"><link rel="apple-touch-icon" href="/apple.png">`), "https://shop.ua/apple.png");
  assert.equal(icon(`<link href='a.ico' rel='shortcut icon'><link rel="icon" sizes="192x192" href="//cdn.ua/192.png">`), "https://cdn.ua/192.png");
  assert.equal(icon(`<link rel="mask-icon" href="/m.svg"><link rel="stylesheet" href="/a.css">`), "");
  assert.equal(icon(`<link rel="icon" href="javascript:alert(1)">`), "");
  assert.equal(parsePreview(`<meta property="og:site_name" content="Льон &amp; Ко">`, "https://shop.ua/").site, "Льон & Ко");
});
