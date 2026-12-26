/** **«فاتك طلب» مرّةً، ولمن لم يره وحدَه** (أمرُ المالك ٢٠٢٦-١٢-٢٦ السابع/٢ والثامن ٢/٣). */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { GLIMPSE_MS, MissedOffers } from "../src/lib/missed-offer.ts";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const socket = read("../src/lib/socket.ts");
const ride = read("../src/lib/ride.tsx");

test("طلبٌ لم تظهر بطاقتُه ⇒ يُقال مرّةً ولا يُعاد", () => {
  const missed = new MissedOffers();
  assert.deepEqual(missed.toTell(["a"], 10_000), ["a"]);
  assert.deepEqual(missed.toTell(["a"], 20_000), []);
});

test("من رأى البطاقةَ وتركها لا يُقال له «فاتك»", () => {
  const missed = new MissedOffers();
  missed.shown("a", 10_000);
  assert.deepEqual(missed.toTell(["a"], 10_000 + GLIMPSE_MS), []);
});

test("بطاقةٌ وصلت مع انقضائها لم تُرَ ⇒ تُقال", () => {
  const missed = new MissedOffers();
  missed.shown("a", 10_000);
  assert.deepEqual(missed.toTell(["a"], 10_200), ["a"]);
});

test("إعادةُ إرسال العرض نفسِه بعد وصلٍ لا تصفّر ظهورَه الأوّل", () => {
  const missed = new MissedOffers();
  missed.shown("a", 10_000);
  missed.shown("a", 20_000);
  assert.deepEqual(missed.toTell(["a"], 20_100), []);
});

test("عدّةُ طلباتٍ تُقال معاً، وما قيل منها لا يعود", () => {
  const missed = new MissedOffers();
  assert.deepEqual(missed.toTell(["a", "b"], 10_000), ["a", "b"]);
  assert.deepEqual(missed.toTell(["b", "c"], 20_000), ["c"]);
});

test("موصولٌ من طرفيه: يُقَرّ بالبطاقة، ويُقال من البابين، ويُبلَّغ الخادمُ بما قيل", () => {
  assert.match(socket, /event\.type === "ride_offer"\) \{\s*this\.send\(\{ type: "offer_seen", ride_id:/);
  assert.match(socket, /this\.send\(\{ type: "missed_shown", ride_ids: rideIds \}\)/);
  assert.match(ride, /event\.missed_offers\?\.length\) tellMissed\(event\.missed_offers\)/);
  assert.match(ride, /if \(event\.missed\) tellMissed\(\[event\.ride_id\]\)/);
  assert.match(ride, /missed\.current\.shown\(event\.ride\.id, Date\.now\(\)\)/);
  // خلف الشاشة يُؤجَّل ولا يُبلَع — `presentNotice` لا يرسم شيئاً حينها
  assert.match(ride, /if \(document\.hidden \|\| untold\.current\.length === 0\) return;/);
});
