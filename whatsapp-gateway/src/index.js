/** بوابةُ واتساب الذاتية — خادمُ HTTP صغيرٌ **لا تكلّمه إلا الخلفية**.
 *
 * **ولا منفذَ منشور في compose**: لا `ports:` أصلاً، فالخدمةُ لا تُرى إلا من
 * شبكة المشروع الداخلية. والمفتاحُ المشترك (`WA_GATEWAY_KEY`) هو الحارسُ
 * الثاني — لأن «لا منفذ» شرطُ نشرٍ يمكن أن يُنقض بسطرٍ في ملفٍ آخر، والمفتاحُ
 * شرطٌ في الكود لا يُنقض بالنشر. حارسان لا واحد، كقاعدة الأقفال في الخلفية.
 *
 * **وأربعةُ أبوابٍ لا أكثر**، وكلُّ بابٍ منها سؤالٌ واحد:
 *
 * | الباب | السؤال |
 * |---|---|
 * | `POST /send` | أرسِل رمزاً لرقم |
 * | `GET /status` | ما حالُ الجلسة الآن |
 * | `GET /qr` | ما رمزُ الربط الحالي |
 * | `POST /logout` | افصِل وامحُ لأربط رقماً آخر |
 *
 * **ولا بابَ يقبل نصّاً**: `/send` يأخذ الرمزَ ورقمَه، والنصُّ يُصاغ في
 * `session.js`. فوعدُ «نصٌّ واحدٌ ثابتٌ بلا روابط» يحرسه من يملك السلك، لا من
 * يستدعيه — ووعدٌ يحرسه المستدعي يُنقض أوّلَ مسارٍ جديد.
 *
 * **ولا صحّةَ (`/health`) خلف المفتاح**: مراقبةُ الحياة سؤالٌ لا يكشف شيئاً،
 * وحارسٌ عليه يجعل فحصَ compose يحتاج سرّاً.
 */

"use strict";

const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");

const { Session, logger, MESSAGE, AUTH_DIR } = require("./session");
const template = require("./template");
const { plan, maskCode } = template;
const { SendQueue } = require("./queue");
const { catchStrayRejections } = require("./stray");

const PORT = Number(process.env.WA_PORT || 8080);
const KEY = String(process.env.WA_GATEWAY_KEY || "").trim();

// الجسمُ مسقوف: هذا الباب يقبل رقماً ورمزاً، وأيُّ حجمٍ أكبر خطأٌ أو عبث
const MAX_BODY_BYTES = 4096;

const BOOT = new Date().toISOString();

/** **المحرّكات البديلة** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ٢): مكتبتان مفتوحتا
 *  المصدر وثلاثةُ محرّكات، **ولكلٍّ مجلّدُ مصادقته** — فالتبديلُ لا يمسّ ربطَ
 *  غيره، ومن عاد إلى محرّكٍ وجد جلسته.
 *
 *  **وتعمل معاً لا واحدةً واحدة** (البند ٢-ب، الأمرُ نفسُه): لكلِّ مكتبةٍ
 *  تشغيلٌ وإطفاء، وحالُها، ورمزُ ربطها، وطابورُها — **والترتيبُ وحدَه يقول
 *  أيُّها الأولى**. والخلفيةُ تختار المكتبةَ لكلِّ رسالةٍ بترتيب دولة الرقم
 *  (`services/otp_channels.py`)، **والبوّابةُ لا تعرف الدول**: تنفّذ ما يُسمّى
 *  لها، وبلا اسمٍ ترسل بأوّل مكتبةٍ مرتبطةٍ في ترتيبها هي.
 *
 *  **ورقمٌ واحدٌ على مكتبتين** جهازان مرتبطان بالحساب نفسِه (واتساب يسمح
 *  بأربعة)، فلا تتصادمان. */
const DATA_DIR = path.dirname(path.resolve(AUTH_DIR));
const ENGINE_FILE = path.join(DATA_DIR, "engine.json");
const ENABLED_FILE = path.join(DATA_DIR, "engines.json");
// **و`/data/auth` يبقى لـ6.x** — هو مجلّدُ الربط الحيّ يومَ كُتب هذا (مرتبطٌ منذ
// ٦/١٢ ‏20:21Z)، فالرفعُ لا يكسره، والجديدةُ تبدأ في مجلّدها برمزٍ جديد
const ENGINES = {
  baileys: {
    label: "Baileys 7 (الأحدث)",
    make: () => new Session({ engine: "baileys", authDir: path.join(DATA_DIR, "auth-v7") }),
  },
  "baileys-legacy": {
    label: "Baileys 6 (القديمة)",
    make: () => new Session({ engine: "baileys-legacy", authDir: AUTH_DIR }),
  },
  wwebjs: {
    label: "whatsapp-web.js (متصفّح)",
    make: () => {
      const { WebJsSession } = require("./wwebjs");
      return new WebJsSession({ authDir: path.join(DATA_DIR, "wwebjs") });
    },
  },
};

function savedEngine() {
  try {
    const name = JSON.parse(fs.readFileSync(ENGINE_FILE, "utf8")).engine;
    if (ENGINES[name]) return name;
  } catch {
    /* لا ملف بعد */
  }
  const env = String(process.env.WA_ENGINE || "").trim();
  if (ENGINES[env]) return env;
  // **ربطٌ قائمٌ لا يُكسر بالترقية**: مفاتيحُ 6.x موجودةٌ ⇐ تبقى هي المحرّك
  return fs.existsSync(path.join(path.resolve(AUTH_DIR), "creds.json"))
    ? "baileys-legacy"
    : "baileys";
}

/** المشغَّلةُ بترتيبها — **والملفُّ القديمُ (محرّكٌ واحد) يُقرأ قائمةً من واحد**،
 *  فالترقيةُ لا تبدّل ما يعمل اليوم. */
function savedEnabled() {
  try {
    const list = JSON.parse(fs.readFileSync(ENABLED_FILE, "utf8")).enabled;
    if (Array.isArray(list)) {
      const clean = [...new Set(list.filter((name) => ENGINES[name]))];
      if (clean.length) return clean;
    }
  } catch {
    /* لا ملف بعد */
  }
  return [savedEngine()];
}

/** `id → {session, queue}` — **طابورٌ لكلِّ مكتبة**: مكتبةٌ بطيئةٌ لا تحبس رسائلَ
 *  غيرها، والتباعدُ حمايةُ رقمٍ على سلكٍ واحد. */
const running = new Map();
let order = savedEnabled();
let switching = false;

function persist() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(ENABLED_FILE, JSON.stringify({ enabled: order, at: new Date().toISOString() }));
  // **والقديمُ يبقى صادقاً**: من يقرأ `engine.json` (نسخةٌ أقدمُ عند الرجوع) يجد الأولى
  if (order.length) {
    fs.writeFileSync(ENGINE_FILE, JSON.stringify({ engine: order[0], at: new Date().toISOString() }));
  }
}

function boot(name) {
  if (running.has(name)) return running.get(name);
  const slot = { session: ENGINES[name].make(), queue: new SendQueue() };
  running.set(name, slot);
  void slot.session.start();
  return slot;
}

/** المكتبةُ لرسالة: **المسمّاةُ إن سُمّيت** (ولا بديلَ صامتاً عنها — الخلفيةُ هي
 *  التي تبدّل فتعدّ وتنبّه)، **وإلا أوّلُ مرتبطةٍ في الترتيب**، وإلا الأولى. */
function pick(name) {
  if (name) {
    const slot = running.get(name);
    if (!slot) {
      const error = new Error(ENGINES[name] ? `المكتبة «${name}» مطفأة` : `محرّكٌ غيرُ معروف: ${name}`);
      error.engineOff = true;
      throw error;
    }
    return { name, ...slot };
  }
  for (const id of order) {
    const slot = running.get(id);
    if (slot && slot.session.linked) return { name: id, ...slot };
  }
  const first = order.find((id) => running.has(id));
  if (!first) {
    const error = new Error("لا مكتبةَ واتساب مشغَّلة");
    error.engineOff = true;
    throw error;
  }
  return { name: first, ...running.get(first) };
}

function listEngines() {
  return Object.entries(ENGINES).map(([id, e]) => {
    const slot = running.get(id);
    const snap = slot ? slot.session.snapshot() : null;
    return {
      id,
      label: e.label,
      enabled: Boolean(slot),
      position: order.indexOf(id),
      state: snap ? snap.state : "off",
      phone: snap?.phone ?? null,
      since: snap?.since ?? null,
      last_error: snap?.last_error ?? null,
      needs_human: snap?.needs_human ?? false,
      stalled: snap?.stalled ?? false,
      qr_available: snap?.qr_available ?? false,
      queue_depth: slot ? slot.queue.depth : 0,
    };
  });
}

/** تشغيلٌ أو إطفاءٌ لمكتبةٍ واحدة — **والإطفاءُ لا يفصل ولا يمحو**: من أعاد
 *  تشغيلَها وجد ربطَها. و`first` يضعها أوّلَ الترتيب (سلوكُ الزرِّ القديم). */
async function setEngine(name, { enabled = true, first = false } = {}) {
  if (!ENGINES[name]) {
    const error = new Error(`محرّكٌ غيرُ معروف: ${name}`);
    error.badEngine = true;
    throw error;
  }
  if (switching) throw new Error("تبديلٌ جارٍ — انتظر ثوانيَ");
  switching = true;
  try {
    if (enabled) {
      order = first ? [name, ...order.filter((id) => id !== name)] : order.includes(name) ? order : [...order, name];
      boot(name);
    } else {
      const slot = running.get(name);
      running.delete(name);
      order = order.filter((id) => id !== name);
      if (slot) await slot.session.stop();
    }
    persist();
    logger.warn({ engine: name, enabled, first, order }, "تغيّرت مكتباتُ واتساب");
    return listEngines();
  } finally {
    switching = false;
  }
}

/** الترتيبُ كاملاً — **ولا يشغّل ولا يطفئ**: ما ليس مشغَّلاً يُتجاهَل. */
function setOrder(list) {
  const wanted = [...new Set((list || []).filter((id) => running.has(id)))];
  order = [...wanted, ...order.filter((id) => !wanted.includes(id))];
  persist();
  return listEngines();
}

const engineParam = (url, body) =>
  String((body && body.engine) || url.searchParams.get("engine") || "").trim() || null;

function send(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(payload),
    "Cache-Control": "no-store",
  });
  res.end(payload);
}

function authorized(req) {
  // **المقارنةُ بطولٍ ثابت لا تُبنى هنا**: المفتاحُ لا يعبر شبكةً عامةً أصلاً
  // (لا منفذ منشور)، وقياسُ الزمن يحتاج مهاجماً داخل الشبكة — ومن بلغها بلغ
  // ما هو أقصر. فالبساطةُ هنا صدقٌ لا كسل
  return KEY !== "" && req.headers["x-gateway-key"] === KEY;
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) {
      const error = new Error("الجسم أكبر من المسموح");
      error.tooLarge = true;
      throw error;
    }
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf-8"));
  } catch {
    const error = new Error("جسمٌ غير مقروء");
    error.badJson = true;
    throw error;
  }
}

async function handleSend(req, res) {
  let body;
  try {
    body = await readBody(req);
  } catch (error) {
    return send(res, 400, { error: String(error.message) });
  }

  const to = String(body.to || "").trim();
  const code = String(body.code || "").trim();
  let slot;
  try {
    slot = pick(String(body.engine || "").trim() || null);
  } catch (error) {
    return send(res, 503, { error: String(error.message), session: "off", engine_off: true });
  }
  const ttl = Number(body.ttl_minutes || 5);
  if (!/^\+?[0-9]{6,20}$/.test(to) || !/^[0-9]{4,10}$/.test(code)) {
    return send(res, 400, { error: "رقمٌ أو رمزٌ غير صالح" });
  }

  // **الفحصُ ثم السقوطُ إلى النصّ المدمج — ولا سقوطَ صامت.** قالبٌ معطوبٌ يعمل
  // شهراً ولا أحد يعلم هو أسوأُ من قالبٍ يُرفض بصوت، فكلُّ سقوطٍ يُسجَّل
  // بمستوى `warn` باسم القالب وبالشرط الذي خالفه.
  const decision = plan(body);
  if (decision.fellBack && !decision.silent) {
    // **ويُحفظ ليُقرأ في اللوحة** (قرارُ المالك 2026-08-19): سطرٌ في سجلِّ
    // حاويةٍ لا يقرؤه أحدٌ ليس أثراً مرئياً — وهو ما جعل هذا العطبَ نفسَه
    // يعمل شهراً. من يحرّر قالباً يجب أن يرى في شاشته أنه لا يخرج
    lastFallback = {
      purpose: decision.purpose,
      violations: decision.violations,
      at: new Date().toISOString(),
    };
    logger.warn(
      {
        purpose: decision.purpose,
        violations: decision.violations,
        at: new Date().toISOString(),
      },
      "قالبٌ مرفوضٌ عند الإرسال — يُستعمل النصُّ المدمج",
    );
  }

  // **ما وصل الباب** — بالرمز مُخفىً: السجلُّ يقول ماذا خرج لا ما هو الرمز
  const wire = decision.text || MESSAGE(code, ttl);
  logger.info(
    {
      to: `…${to.slice(-4)}`,
      purpose: decision.purpose,
      deliver: decision.deliver,
      from_backend: maskCode(
        typeof body.body === "string" ? body.body : "(بلا نصّ — تصوغ البوابة)",
        code,
      ),
      on_wire: maskCode(wire, code),
      bytes: Buffer.byteLength(wire, "utf8"),
    },
    decision.deliver ? "إرسالٌ حقيقي" : "تجربةٌ جافة — لا شيء يخرج على السلك",
  );

  // **والافتراضُ ألّا يخرج شيء.** بابٌ بابُه الافتراضيُّ الإرسال يُخرج رسائلَ
  // حقيقيةً لمن يقيس سقفَ جسمٍ أو يستكشف الواجهة — وقد وقع ذلك فعلاً.
  if (!decision.deliver) {
    return send(res, 200, {
      dry_run: true,
      would_send: wire,
      violations: decision.violations,
      fell_back: decision.fellBack,
      provider: slot.name,
    });
  }

  try {
    const reference = await slot.queue.run(() => slot.session.sendCode(to, code, ttl, decision.text));
    return send(res, 200, { reference, provider: slot.name });
  } catch (error) {
    // **حالُ الجلسة تُعاد مع الخطأ**: الخلفيةُ ترتدّ إلى القناة التالية في
    // الحالتين، لكنّ سجلَّها يجب أن يفرّق بين «الرقم ليس على واتساب» و«جلستُنا
    // ساقطة» — الأولُ يخصّ مستخدماً واحداً، والثاني يوقف التسجيل كلَّه
    // **و«لم يُقرّ الخادم» عطبُ قناةٍ لا عطبُ رقم**: ٥٠٣ فترتدّ الخلفيةُ إلى
    // القناة التالية، بخلاف ٤٢٢ التي تخصّ صاحبَ الرقم وحدَه
    const status = error.notOnWhatsApp ? 422 : 503;
    logger.warn(
      { err: String(error.message || error), to: to.slice(-4) },
      "تعذّر الإرسال",
    );
    return send(res, status, {
      error: String(error.message || error),
      session: slot.session.snapshot().state,
      provider: slot.name,
      not_on_whatsapp: Boolean(error.notOnWhatsApp),
      // **الثالثة**: لم يُجب واتساب عن هذا الرقم — لا هو نفيٌ ولا سقوطُ قناة
      number_unanswered: Boolean(error.numberUnanswered),
    });
  }
}

/** آخرُ سقوطٍ إلى النصِّ المدمج — في الذاكرة عمداً: هذا **حالٌ** لا سجلّ،
 *  والسجلُّ الدائمُ عند الخلفية التي ترفض الحفظَ بالشروط نفسِها. */
let lastFallback = null;

const server = http.createServer((req, res) => {
  const url = new URL(req.url || "/", "http://gateway");
  const route = `${req.method} ${url.pathname}`;

  if (route === "GET /health") {
    let state = "off";
    try {
      state = pick(null).session.snapshot().state;
    } catch {
      /* لا مكتبةَ مشغَّلة */
    }
    return send(res, 200, { ok: true, state });
  }

  if (!authorized(req)) {
    return send(res, 401, { error: "مفتاحُ البوابة مطلوب" });
  }

  if (route === "POST /send") return void handleSend(req, res);

  // **سؤالٌ بلا إرسال** (2026-08-31): «أهذا الرقم على واتساب؟» — **ولا بايتَ
  // يخرج**. **والرمزُ يفرّق كما يفرّق `/send`**: ٤٢٢ خبرٌ عن الرقم، و٥٠٣ عطبُ
  // قناة — والمكتبةُ تُسمّى كما في الإرسال.
  if (route === "GET /check") {
    const to = url.searchParams.get("to") || "";
    if (!/^[0-9+\s-]{6,20}$/.test(to)) {
      return send(res, 400, { error: "رقمٌ غيرُ صالح" });
    }
    let slot;
    try {
      slot = pick(engineParam(url));
    } catch (error) {
      return send(res, 503, { error: String(error.message), session: "off", engine_off: true });
    }
    return void slot.session
      .checkNumber(to)
      .then(() => send(res, 200, { on_whatsapp: true, provider: slot.name }))
      .catch((error) =>
        send(res, error.notOnWhatsApp ? 422 : 503, {
          error: String(error.message || error),
          session: slot.session.snapshot().state,
          provider: slot.name,
          not_on_whatsapp: Boolean(error.notOnWhatsApp),
          number_unanswered: Boolean(error.numberUnanswered),
        }),
      );
  }

  if (route === "GET /status") {
    let slot = null;
    try {
      slot = pick(engineParam(url));
    } catch {
      /* لا مكتبةَ مشغَّلة: الحالُ «off» صادقةٌ لا خطأ */
    }
    const snap = slot ? slot.session.snapshot() : { engine: null, state: "off", needs_human: true };
    return send(res, 200, {
      ...snap,
      engine: slot ? slot.name : null,
      queue_depth: slot ? slot.queue.depth : 0,
      engines: listEngines(),
      // **حالُ الشروط وآخرُ سقوطٍ إلى الاحتياط** — يقرؤهما المشرفُ في اللوحة
      template_rules: template.rulesState(),
      last_template_fallback: lastFallback,
    });
  }

  if (route === "GET /qr") {
    let slot;
    try {
      slot = pick(engineParam(url));
    } catch (error) {
      return send(res, 404, { error: String(error.message) });
    }
    const qr = slot.session.qr();
    if (!qr) return send(res, 404, { error: "لا رمزَ ربطٍ الآن" });
    return send(res, 200, { ...qr, engine: slot.name });
  }

  if (route === "GET /engines") {
    const current = (() => {
      try {
        return pick(null).name;
      } catch {
        return null;
      }
    })();
    // **وقتُ الإقلاع** — منه تعرف الخلفيةُ بوّابةً تسقط وتعود والحالُ في كلِّ قراءةٍ «مرتبطة» (٣١/١٢)
    return send(res, 200, { current, order, boot: BOOT, available: listEngines() });
  }

  // **تشغيلٌ وإطفاءٌ لكلِّ مكتبة** — و`{engine}` وحدَه (اللوحةُ الأقدم) يعني
  // «اجعلها الأولى وشغّلها»، فلا تنكسر شاشةٌ لم تُحدَّث بعد
  if (route === "POST /engine") {
    return void readBody(req)
      .then((body) => {
        const name = String(body.engine || "");
        const legacy = body.enabled === undefined;
        return setEngine(name, {
          enabled: legacy ? true : Boolean(body.enabled),
          first: legacy || Boolean(body.first),
        }).then(() => {
          const slot = running.get(name);
          return slot ? { ...slot.session.snapshot(), engine: name, engines: listEngines() } : { engine: name, state: "off", engines: listEngines() };
        });
      })
      .then((payload) => send(res, 200, payload))
      .catch((error) =>
        send(res, error.badEngine ? 400 : 409, { error: String(error.message || error) }),
      );
  }

  if (route === "POST /order") {
    return void readBody(req)
      .then((body) => send(res, 200, { order: (setOrder(body.order), order), available: listEngines() }))
      .catch((error) => send(res, 400, { error: String(error.message || error) }));
  }

  // **رمزٌ جديدٌ بلا فصل** (البند ١): دورةُ الرمز تتوقّف بعد مدّةٍ بلا مسح، ومن
  // يقف أمام هاتفه يحتاج رمزاً حيّاً الآن — والإعادةُ لا تمحو ربطاً قائماً
  if (route === "POST /restart") {
    return void readBody(req)
      .then(async (body) => {
        const slot = pick(engineParam(url, body));
        await slot.session.stop();
        void slot.session.start();
        return { ...slot.session.snapshot(), engine: slot.name, engines: listEngines() };
      })
      .then((payload) => send(res, 200, payload))
      .catch((error) => send(res, error.engineOff ? 409 : 500, { error: String(error.message || error) }));
  }

  if (route === "POST /logout") {
    return void readBody(req)
      .then(async (body) => {
        const slot = pick(engineParam(url, body));
        await slot.session.logout();
        return { ...slot.session.snapshot(), engine: slot.name, engines: listEngines() };
      })
      .then((payload) => send(res, 200, payload))
      .catch((error) => send(res, error.engineOff ? 409 : 500, { error: String(error.message || error) }));
  }

  return send(res, 404, { error: "لا مسار" });
});

// **والاحتياطُ يُعلَن عند الإقلاع لا عند أول رسالة** (2026-08-19): بوابةٌ بلا
// ملفِّ شروطٍ ترفض كلَّ قالبٍ محرَّرٍ وتُرسل نصَّها المدمج — **ولا شيءَ يفشل**.
// فسطرٌ صريحٌ هنا، والحالُ منشورةٌ في `/status` لتصل شاشةَ اللوحة.
{
  const rs = template.rulesState();
  if (!rs.loaded) {
    logger.error(
      { path: rs.path, err: rs.error },
      "شروطُ القالب غيرُ مقروءة — تُرفض كلُّ القوالب المحرَّرة ويُرسل النصُّ المدمج",
    );
  }
}

if (!KEY) {
  // **الرفضُ عند الإقلاع لا عند أول نداء**: بوابةٌ بلا مفتاحٍ ترفض كلَّ شيء
  // بصمتٍ فتُقرأ «واتساب لا يعمل»، والسببُ سطرٌ ناقصٌ في `.env.local`
  logger.error("WA_GATEWAY_KEY غير مضبوط — البوابةُ لا تعمل بلا مفتاح");
  process.exit(1);
}

catchStrayRejections(logger);

server.listen(PORT, "0.0.0.0", () => {
  logger.info({ port: PORT, engines: order }, "بوابةُ واتساب تستمع");
  for (const name of order) boot(name);
});

for (const signal of ["SIGTERM", "SIGINT"]) {
  process.on(signal, () => {
    logger.info({ signal }, "إيقافٌ نظيف");
    server.close(() => process.exit(0));
  });
}
