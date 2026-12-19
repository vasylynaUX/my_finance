// Розбір сторінок товарів і захист від запитів у внутрішню мережу.
// Запуск: node --test tests/link_preview.test.ts (Node 22.18+ сам прибирає типи TypeScript).
import { test } from "node:test";
import assert from "node:assert/strict";
import { isPrivateAddress, parsePreview, parsePrice } from "../src/lib/link-preview.ts";

test("JSON-LD Product: назва, фото, ціна й валюта", () => {
  const html = `<html><head><title>Магазин</title>
    <script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"BreadcrumbList"},
    {"@type":"Product","name":"Навушники Sony WH-1000XM5","image":["/img/sony.jpg"],
     "offers":{"@type":"Offer","price":"13999.00","priceCurrency":"UAH"}}]}</script></head></html>`;
  const p = parsePreview(html, "https://shop.example.com/p/1");
  // Назва товару з розмітки краща за заголовок сторінки (там часто назва магазину).
  assert.equal(p.title, "Навушники Sony WH-1000XM5");
  assert.equal(p.image, "https://shop.example.com/img/sony.jpg");
  assert.equal(p.price, 13999);
  assert.equal(p.currency, "UAH");
});

test("OG-теги мають перевагу для назви, ціна з product:price", () => {
  const html = `<meta property="og:title" content="Плед &amp; подушка" />
    <meta content="https://cdn.example.com/a.webp" property="og:image">
    <meta property="product:price:amount" content="2 450,50"><meta property="product:price:currency" content="EUR">`;
  const p = parsePreview(html, "https://shop.example.com/");
  assert.equal(p.title, "Плед & подушка");
  assert.equal(p.image, "https://cdn.example.com/a.webp");
  assert.equal(p.price, 2450.5);
  assert.equal(p.currency, "EUR");
});

test("мікророзмітка itemprop=price і запасна назва з <title>", () => {
  const p = parsePreview(`<title> Кавоварка   гейзерна </title><span itemprop="price" content="1850">1 850 грн</span>`, "https://x.ua/");
  assert.equal(p.title, "Кавоварка гейзерна");
  assert.equal(p.price, 1850);
  assert.equal(p.currency, "UAH");
  assert.equal(p.image, "");
});

test("без ціни валюта не вигадується, javascript: у фото відкидається", () => {
  const p = parsePreview(`<meta property="og:title" content="Книга"><meta property="og:image" content="javascript:alert(1)">`, "https://x.ua/");
  assert.equal(p.price, null);
  assert.equal(p.currency, null);
  assert.equal(p.image, "");
});

test("розбір цін у різних записах", () => {
  assert.equal(parsePrice("1.299,50"), 1299.5);
  assert.equal(parsePrice("1,299.50"), 1299.5);
  assert.equal(parsePrice("13 999 ₴"), 13999);
  assert.equal(parsePrice("1.299"), 1299);
  assert.equal(parsePrice(""), null);
  assert.equal(parsePrice(99.9), 99.9);
});

test("внутрішні адреси заблоковано, публічні — ні", () => {
  for (const ip of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "fd00::1", "fe80::1", "::ffff:127.0.0.1"]) {
    assert.equal(isPrivateAddress(ip), true, ip);
  }
  for (const ip of ["8.8.8.8", "185.10.10.10", "2a00:1450:4001:80b::200e"]) assert.equal(isPrivateAddress(ip), false, ip);
});
