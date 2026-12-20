// **روابطُ `public/` ببصمة مجلّدها** (أمرُ المالك ٢٠٢٦-١٢-٢٠ أ٦): صورةٌ تتغيّر في مكانها تُغيّر الرابط، والمبصومُ يُحفظ سنة.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { carSrc, carTopSrc } from "../src/taxo2/cars.ts";
import { pub } from "../src/taxo2/public-url.ts";
import { publicVersions, VERSIONED } from "../src/taxo2/public-version/plugin.ts";

test("الرابطُ يحمل بصمةَ مجلّده، وبلا بصمةٍ يبقى كما كان", () => {
  const v = { cars: "abc123def0", sounds: "0011223344" };
  assert.equal(pub("cars/economy-34-day-320.webp", v, "/"), "/cars/economy-34-day-320.webp?v=abc123def0");
  assert.equal(pub("/sounds/alerts/alert_ride.mp3", v, "/"), "/sounds/alerts/alert_ride.mp3?v=0011223344");
  assert.equal(pub("icons/taxo.svg", v, "/"), "/icons/taxo.svg", "مجلّدٌ بلا بصمة: الرابطُ القديم");
  assert.equal(pub("map-glyphs/Noto/1536-1791.pbf", { "map-glyphs": "9" }, "https://x.tajora.ly"), "https://x.tajora.ly/map-glyphs/Noto/1536-1791.pbf?v=9");
  // **وفي الاختبار بلا البناء لا بصمة** — فروابطُ السيّارات كما كانت
  assert.equal(carSrc("economy", false), "/cars/economy-34-day-320.webp");
  assert.equal(carTopSrc(), "/cars/economy-top-white-96.webp");
});

test("صورةٌ تتغيّر في مكانها تُغيّر بصمةَ مجلّدها وحدَه", () => {
  const dir = mkdtempSync(join(tmpdir(), "pubv-"));
  mkdirSync(join(dir, "cars"));
  mkdirSync(join(dir, "sounds"));
  writeFileSync(join(dir, "cars", "economy.webp"), "A");
  writeFileSync(join(dir, "sounds", "beep.mp3"), "S");
  const before = publicVersions(dir);
  assert.match(before.cars, /^[0-9a-f]{10}$/);
  assert.deepEqual(publicVersions(dir), before, "ثابتةٌ ما لم يتغيّر شيء");

  writeFileSync(join(dir, "cars", "economy.webp"), "B"); // **رُسمت من جديدٍ بالاسم نفسِه**
  const after = publicVersions(dir);
  assert.notEqual(after.cars, before.cars);
  assert.equal(after.sounds, before.sounds, "المجلّدُ الآخر لا يتغيّر");

  writeFileSync(join(dir, "cars", "suv.webp"), "C"); // ملفٌّ جديد
  assert.notEqual(publicVersions(dir).cars, after.cars);
});

test("المجلّداتُ المبصومةُ هي نفسُها التي يحفظها الخادمُ طويلاً", async () => {
  const { readFileSync } = await import("node:fs");
  const conf = readFileSync(new URL("../../landing/spa.conf", import.meta.url), "utf8");
  const hit = /location ~ \^\/\(([^)]+)\)\//.exec(conf);
  assert.ok(hit, "قاعدةُ المجلّدات في spa.conf");
  assert.deepEqual(hit[1].split("|").sort(), [...VERSIONED].sort());
  assert.match(conf, /"~\^\(200\|304\):\."\s+"public, max-age=31536000, immutable"/);
  assert.match(conf, /default\s+"no-store"/, "الغائبُ لا يُحفظ");
});
