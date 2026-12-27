/** **«متصل» لا تُقال على مقبسٍ ميت** (أمرُ المالك ٢٠٢٦-١٢-٢٦ الثامن ٢/٢) — القرارُ يُقاس بحالاته، ووصلُه في `socket.ts` و`ride.tsx`
 * يُقرأ نصُّه: قرارٌ صحيحٌ لا يناديه أحدٌ بابٌ بلا زرّ. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  ANSWER_MS,
  HANDSHAKE_MS,
  QUIET_HIDDEN_MS,
  QUIET_VISIBLE_MS,
  liveness,
  renewsPresence,
  type Liveness,
} from "../src/lib/socket-liveness.ts";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const socket = read("../src/lib/socket.ts");
const ride = read("../src/lib/ride.tsx");
const home = read("../src/screens/t2/HomeT2.tsx");

const T = 1_000_000;
const alive: Liveness = {
  now: T,
  lastTickAt: T - 1_000,
  openedAt: T - 60_000,
  accepted: true,
  heardAt: T - 1_000,
  askedAt: null,
  unanswered: 0,
  answers: true,
  hidden: false,
};

test("الكابتنُ الواقفُ تصل نبضتُه في موعدها ولو سُئل الخادمُ كلَّ ربع دقيقة", () => {
  // خطُّ زمنٍ بثانيةٍ لكلِّ دورة: خادمٌ لا يتكلّم من نفسه ويجيب السؤالَ فوراً، وكابتنٌ لم يتحرّك — كما في `tick()` و`send()`
  const HEARTBEAT_MS = 60_000;
  let state: Liveness = { ...alive, now: 0, lastTickAt: 0, openedAt: 0, heardAt: 0 };
  let lastFrameAt = 0;
  let pings = 0;
  const beats: number[] = [];
  const send = (type: string, now: number) => {
    if (renewsPresence(type)) lastFrameAt = now;
  };
  for (let now = 1_000; now <= 300_000; now += 1_000) {
    state = { ...state, now };
    if (liveness(state) === "ping") {
      send("ping", now);
      pings += 1;
      state = { ...state, heardAt: now };
    }
    if (now - lastFrameAt >= HEARTBEAT_MS) {
      send("heartbeat", now);
      beats.push(now);
    }
    state = { ...state, lastTickAt: now };
  }
  assert.ok(pings >= 15, `سُئل ${pings}`);
  assert.deepEqual(beats, [60_000, 120_000, 180_000, 240_000, 300_000]);
});

test("ما يجدّد الحضورَ هو ما يجدّده الخادم — والمقبسُ يسأل قبل أن يعدّ الإطار", () => {
  for (const type of ["location", "locations", "heartbeat"]) assert.equal(renewsPresence(type), true, type);
  for (const type of ["ping", "visibility", "offer_seen", "missed_shown"]) assert.equal(renewsPresence(type), false, type);
  assert.match(socket, /if \(renewsPresence\(payload\.type\)\) this\.lastFrameAt = Date\.now\(\);/);
});

test("مقبسٌ يتكلّم لا يُسأل ولا يُسقط", () => {
  assert.equal(liveness(alive), "wait");
});

test("سكت الخادمُ ربعَ دقيقةٍ والشاشةُ أمامه ⇒ يُسأل؛ وفي الخلفية أبطأ", () => {
  assert.equal(liveness({ ...alive, heardAt: T - QUIET_VISIBLE_MS }), "ping");
  assert.equal(liveness({ ...alive, heardAt: T - QUIET_VISIBLE_MS, hidden: true }), "wait");
  assert.equal(liveness({ ...alive, heardAt: T - QUIET_HIDDEN_MS, hidden: true }), "ping");
});

test("سُئل ولم يُجب في المهلة ⇒ يُسقط", () => {
  const asked = { ...alive, heardAt: T - 40_000, unanswered: 1 };
  assert.equal(liveness({ ...asked, askedAt: T - ANSWER_MS + 1 }), "wait");
  assert.equal(liveness({ ...asked, askedAt: T - ANSWER_MS }), "drop");
});

test("**الكلمةُ لا تكذب أكثرَ من ٢٥ ثانية** والشاشةُ أمامه — من آخر خبرٍ إلى الإسقاط", () => {
  let state: Liveness = { ...alive, heardAt: T, lastTickAt: T };
  let droppedAt = 0;
  for (let now = T + 1_000; now < T + 120_000 && !droppedAt; now += 1_000) {
    state = { ...state, now };
    const verdict = liveness(state);
    if (verdict === "ping") state = { ...state, askedAt: now, unanswered: state.unanswered + 1 };
    if (verdict === "drop") droppedAt = now;
    state = { ...state, lastTickAt: now };
  }
  assert.ok(droppedAt > 0 && droppedAt - T <= 25_000, `أُسقط بعد ${droppedAt - T} مللي`);
});

test("خادمٌ أقدمُ لا يعرف السؤال ⇒ لا يُسقط أبداً (كما كان)", () => {
  const old = { ...alive, answers: false, heardAt: T - 600_000, unanswered: 5 };
  assert.equal(liveness({ ...old, askedAt: T - ANSWER_MS }), "wait");
  assert.equal(liveness({ ...old, askedAt: T - QUIET_VISIBLE_MS }), "ping");
});

test("نام الهاتفُ والسؤالُ معلَّق ⇒ يُسأل ثانيةً مرّةً ثمّ يُحكم — ومؤقّتٌ مخنوقٌ لا يُنجي مقبساً ميتاً", () => {
  const woke = { ...alive, lastTickAt: T - 60_000, heardAt: T - 90_000, askedAt: T - 60_000 };
  assert.equal(liveness({ ...woke, unanswered: 1 }), "ping");
  assert.equal(liveness({ ...woke, unanswered: 2 }), "drop");
});

test("فُتح المقبسُ ولم يقبلنا الخادمُ في المهلة ⇒ يُسقط", () => {
  const opening = { ...alive, accepted: false, answers: false };
  assert.equal(liveness({ ...opening, openedAt: T - HANDSHAKE_MS + 1 }), "wait");
  assert.equal(liveness({ ...opening, openedAt: T - HANDSHAKE_MS }), "drop");
});

test("«متصل» من قبول الخادم وحدَه — لا من فتح المقبس", () => {
  assert.doesNotMatch(socket, /socket\.onopen\s*=/);
  const onmessage = socket.slice(socket.indexOf("socket.onmessage = (message) => {"), socket.indexOf("socket.onclose = (event)"));
  assert.match(onmessage, /event\.type === "connected"\) \{[\s\S]*?this\.welcomed\(\);/);
  // و`onOpen` (= «متصل» على الشاشة) لا يُنادى إلا من القبول ومن وضع العرض
  assert.equal([...socket.matchAll(/this\.options\.onOpen\?\.\(\)/g)].length, 2);
});

test("الدورةُ تسأل القرارَ وتنفّذ الحكمين، والشبكةُ تُسمع", () => {
  const tick = socket.slice(socket.indexOf("private tick() {"), socket.indexOf("private checkAlive("));
  assert.match(tick, /this\.checkAlive\(now\);/);
  const check = socket.slice(socket.indexOf("private checkAlive("), socket.indexOf("private ask()"));
  assert.match(check, /verdict === "ping"\) this\.ask\(\);/);
  assert.match(check, /verdict === "drop"\) this\.lost\(\);/);
  assert.match(socket, /window\.addEventListener\("offline", this\.networkGone\);/);
  assert.match(socket, /window\.addEventListener\("online", this\.wake\);/);
  // ومن أُسقط يُفصل عن مستمعيه — فلا يُسقط بلاغُه المتأخّر المقبسَ الجديد
  const lost = socket.slice(socket.indexOf("private lost() {"), socket.indexOf("private dropped() {"));
  assert.match(lost, /socket\.onmessage = socket\.onclose = socket\.onerror = null;/);
});

test("الانقطاعُ يُرسم «نعيد الاتصال» والزرُّ يوقف — لا «غير متصل» بزرٍّ لا يفعل شيئاً", () => {
  assert.match(ride, /setReconnecting\(!permanent\);/);
  assert.match(home, /else if \(reconnecting\) goOffline\(\);/);
  assert.match(home, /reconnecting\s*\?\s*\{ title: tr\("نعيد الاتصال…"\), sub: tr\("لا تصلك طلبات الآن"\) \}/);
});

test("من أوقف بيده يُقال للخادم ولو بلا مقبس، ومن بدأ بعدها ينتظر وصولَ خروجه", () => {
  const goOffline = ride.slice(ride.indexOf("const goOffline = useCallback("));
  assert.match(goOffline.slice(0, 900), /goOfflineOverRest\(\)/);
  assert.match(ride, /if \(leaving\.current\) void leaving\.current\.finally\(open\);/);
});
