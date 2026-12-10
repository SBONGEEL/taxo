/** محرّكُ whatsapp-web.js — **بديلٌ بمكتبةٍ أخرى لا بنسخةٍ أخرى** (أمرُ المالك
 * ٢٠٢٦-١٢-٠٧، البند ٢).
 *
 * Baileys تكلّم بروتوكولَ واتساب مباشرة، فإذا غيّره واتساب سقطت نسخُها كلُّها
 * معاً (وهو ما وقع: ٦٫٧ رُفضت قبل أن تعرض رمزاً). وهذه تقود **واتساب ويب
 * نفسَه في متصفّحٍ بلا واجهة** — فسقوطُها لا يقع لسبب سقوط تلك، وهذا هو
 * معنى البديل.
 *
 * **وثمنُها ذاكرة**: متصفّحٌ كامل (~٢٥٠ MB حيّاً). فلا يُحمَّل ولا يُشغَّل إلا
 * حين يُختار من اللوحة، والمحرّكُ الآخر يُوقَف قبله.
 *
 * **والواجهةُ نفسُها حرفاً**: `start/stop/snapshot/qr/linked/checkNumber/
 * sendCode/logout` — فما عدا هذا الملفّ لا يعرف أيَّ مكتبةٍ تعمل.
 */

"use strict";

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const { logger, MESSAGE } = require("./session");

const ACK_TIMEOUT_MS = 15_000;
const QR_TTL_SECONDS = 60;
// مهلةُ ما بين سقوطٍ وإعادة — المتصفّحُ ثقيل، فلا يُعاد في ثانيتين
const RESTART_DELAY_MS = 15_000;

// **ملفُّ متصفّحٍ عالق** (عطبُ ٢٠٢٦-١٢-١٠): بعد فصل الجهاز بقي الملفُّ في «يفتح/يقترن» فلا تصل الصفحةُ إلى «غيرُ مقترن» ولا تعرض رمزاً،
// وسقط `initialize` بمهلته كلَّ ٤٥ ثانيةً ثلاثةَ أيام. فبعد هذا العدد المتتالي يُنقل الملفُّ جانباً (لا يُمحى) ويُبدأ نظيفاً
const FAILS_BEFORE_FRESH_PROFILE = 3;
// مهلةُ انتظار الصفحة: ٣٠ ث افتراضُ المكتبة، وخادمٌ مشغولٌ يتجاوزها في الإقلاع الأوّل
const AUTH_TIMEOUT_MS = 90_000;
const STALL_AFTER_MS = 180_000;
/** **أقفالُ Chromium البائتة** (أمرُ المالك ٢٠٢٦-١٢-١٠، البند ٣): المتصفّحُ يكتب في جذر الملفّ الشخصيّ ثلاثةَ روابطَ رمزيّة
 *  (`SingletonLock` = «المضيف-الرقم»، و`SingletonCookie`، و`SingletonSocket`) ويحذفها حين يُغلق **بسلام**. حاويةٌ أُعيد إنشاؤها
 *  أو متصفّحٌ قُتل يتركها، **فيرفض Chromium التالي البدءَ** («Code 21 … profile appears to be in use by another Chromium process on
 *  another computer») — وقع على الإنتاج والمحرّكُ لا يعمل.
 *
 *  **فتُزال الثلاثةُ وحدَها قبل كلِّ بدء** — لا الجلسةُ ولا ملفّاتُ الاعتماد (`Default/`، `Local State`… لا تُمسّ) — **إلا إذا
 *  أشار القفلُ إلى متصفّحٍ حيٍّ على هذا المضيف نفسِه**: حينها لا يُمسّ شيء. وهي روابطُ لا بيانات: حذفُها لا يُفقد ربطاً. */
const CHROMIUM_LOCKS = ["SingletonLock", "SingletonCookie", "SingletonSocket"];

function processAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error?.code === "EPERM";
  }
}

/** يعيد أسماءَ ما أُزيل — `[]` إن لم يكن شيءٌ أو كان القفلُ لمتصفّحٍ حيّ. */
function clearStaleChromiumLocks(profileDir, { hostname = os.hostname(), alive = processAlive } = {}) {
  let owner = null;
  try {
    owner = fs.readlinkSync(path.join(profileDir, "SingletonLock"));
  } catch {
    owner = null;
  }
  const match = owner ? /^(.*)-(\d+)$/.exec(owner) : null;
  if (match && match[1] === hostname && alive(Number(match[2]))) return [];
  const removed = [];
  for (const name of CHROMIUM_LOCKS) {
    const file = path.join(profileDir, name);
    try {
      fs.lstatSync(file);
    } catch {
      continue;
    }
    try {
      fs.unlinkSync(file);
      removed.push(name);
    } catch {
      // لا صلاحيةَ أو سباق — يبقى، ويقول Chromium ما يقول
    }
  }
  return removed;
}

class WebJsSession {
  constructor({ authDir }) {
    this.engine = "wwebjs";
    this._authDir = authDir;
    this._client = null;
    this._state = "awaiting_qr";
    this._qr = null;
    this._qrAt = null;
    this._phone = null;
    this._since = null;
    this._lastError = null;
    this._fatal = false;
    this._stopped = false;
    this._starting = false;
    this._acks = new Map();
    this._fails = 0;
    this._noQrSince = null;
  }

  /** **متوقّف**: سقوطٌ متتالٍ في البدء، أو «ينتظر رمزاً» بلا رمزٍ منذ ثلاث دقائق. */
  get stalled() {
    if (this._state === "linked" || this._state === "stopped") return false;
    if (this._fails >= FAILS_BEFORE_FRESH_PROFILE) return true;
    if (this._qr) {
      this._noQrSince = null;
      return false;
    }
    if (!this._noQrSince) this._noQrSince = Date.now();
    return Date.now() - this._noQrSince > STALL_AFTER_MS;
  }

  /** ينقل ملفَّ المتصفّح العالق جانباً بختمٍ زمنيّ في الحجم نفسِه — نقلٌ لا محو. */
  _retireProfile() {
    const dir = path.join(path.resolve(this._authDir), "session-taxo");
    try {
      if (!fs.existsSync(dir)) return;
      const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
      fs.renameSync(dir, `${dir}.retired-${stamp}`);
      logger.warn({ engine: this.engine, to: `session-taxo.retired-${stamp}` }, "نُقل ملفُّ المتصفّح العالق جانباً — يُبدأ نظيفاً");
    } catch (error) {
      logger.error({ engine: this.engine, err: String(error?.message || error) }, "تعذّر نقلُ ملفّ المتصفّح");
    }
  }

  snapshot() {
    return {
      engine: this.engine,
      state: this._state,
      phone: this._phone,
      since: this._since,
      last_error: this._lastError,
      needs_human: this._fatal || this._state === "awaiting_qr",
      stalled: this.stalled,
      qr_available: Boolean(this._qr),
      qr_age_seconds:
        this._qrAt === null ? null : Math.round((Date.now() - this._qrAt) / 1000),
    };
  }

  qr() {
    if (!this._qr) return null;
    return { qr: this._qr, ttl_seconds: QR_TTL_SECONDS };
  }

  get linked() {
    return this._state === "linked";
  }

  async start() {
    if (this._starting || this._client) return;
    this._stopped = false;
    this._starting = true;
    try {
      const { Client, LocalAuth } = require("whatsapp-web.js");
      fs.mkdirSync(this._authDir, { recursive: true });
      // **لا متصفّحَ لنا الآن** (`_client` فارغ) — فما بقي من أقفالٍ بائتةٌ إلا أن يكون لمتصفّحٍ حيٍّ على هذا المضيف
      const removed = clearStaleChromiumLocks(path.join(this._authDir, "session-taxo"));
      if (removed.length) logger.warn({ engine: this.engine, removed }, "أُزيلت أقفالُ Chromium بائتةٌ قبل البدء — الجلسةُ لم تُمسّ");
      const client = new Client({
        authStrategy: new LocalAuth({ dataPath: this._authDir, clientId: "taxo" }),
        authTimeoutMs: AUTH_TIMEOUT_MS,
        puppeteer: {
          headless: true,
          executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || undefined,
          args: [
            "--no-sandbox",
            "--disable-setuid-sandbox",
            "--disable-dev-shm-usage",
            "--disable-gpu",
            "--no-zygote",
          ],
        },
      });
      this._client = client;
      const mine = (fn) => (...args) => {
        if (this._client === client && !this._stopped) fn(...args);
      };

      client.on("qr", mine((qr) => {
        this._fails = 0;
        this._qr = qr;
        this._qrAt = Date.now();
        this._state = "awaiting_qr";
        // **رمزٌ جديد = المتصفّحُ بدأ وواتساب ويب أجاب** — فخطأُ بدءٍ سابقٍ لم يعد حالاً، وكانت اللوحةُ تعرضه بجانب رمزٍ صالح (١٠/١٢)
        this._lastError = null;
        logger.warn({ engine: this.engine }, "امسح رمزَ الربط من واتساب › الأجهزة المرتبطة");
      }));
      client.on("ready", mine(() => {
        this._fails = 0;
        this._state = "linked";
        this._qr = null;
        this._qrAt = null;
        this._fatal = false;
        this._lastError = null;
        this._since = new Date().toISOString();
        this._phone = client.info?.wid?.user || null;
        logger.info({ engine: this.engine, phone: this._phone }, "الجلسةُ مرتبطة");
      }));
      client.on("auth_failure", mine((message) => {
        this._fatal = true;
        this._state = "awaiting_qr";
        this._lastError = `فشلت المصادقة: ${message}`;
        logger.error({ engine: this.engine, err: this._lastError }, "فشلت المصادقة");
      }));
      client.on("disconnected", mine((reason) => {
        this._lastError = `انقطعت الجلسة: ${reason}`;
        const loggedOut = String(reason || "").toUpperCase().includes("LOGOUT");
        this._state = loggedOut ? "awaiting_qr" : "disconnected";
        if (loggedOut) {
          this._phone = null;
          this._since = null;
        }
        logger.warn({ engine: this.engine, reason }, "انقطعت الجلسة");
        void this._restartLater();
      }));
      // **إقرارُ الخادم** = `ack >= 1` (ACK_SERVER)، و`-1` رفض
      client.on("message_ack", (msg, ack) => {
        const id = msg?.id?._serialized;
        const waiter = id && this._acks.get(id);
        if (!waiter) return;
        if (ack === -1) waiter.reject("ACK_ERROR");
        else if (ack >= 1) waiter.resolve();
      });

      logger.info({ engine: this.engine }, "بدءُ جلسة واتساب");
      // `initialize` لا تعود إلا بعد الربط أو الفشل — فلا تُنتظَر هنا
      client.initialize().catch((error) => {
        if (this._client !== client) return;
        this._lastError = String(error?.message || error);
        this._state = "disconnected";
        this._fails += 1;
        logger.error({ engine: this.engine, err: this._lastError, fails: this._fails }, "تعذّر بدءُ الجلسة");
        void this._restartLater(this._fails % FAILS_BEFORE_FRESH_PROFILE === 0);
      });
    } catch (error) {
      this._lastError = String(error?.message || error);
      this._state = "disconnected";
      logger.error({ engine: this.engine, err: this._lastError }, "تعذّر بدءُ الجلسة");
    } finally {
      this._starting = false;
    }
  }

  async _restartLater(freshProfile = false) {
    const client = this._client;
    this._client = null;
    try {
      await client?.destroy();
    } catch {
      /* متصفّحٌ ساقطٌ أصلاً */
    }
    if (this._stopped) return;
    // **بعد إغلاق المتصفّح لا قبله**: الملفُّ مقفولٌ ما دام يعمل
    if (freshProfile) this._retireProfile();
    setTimeout(() => void (this._stopped || this.start()), RESTART_DELAY_MS);
  }

  async stop() {
    this._stopped = true;
    const client = this._client;
    this._client = null;
    try {
      await client?.destroy();
    } catch {
      /* لا شيء */
    }
    this._state = "stopped";
    this._qr = null;
    this._qrAt = null;
  }

  _requireLinked() {
    if (!this.linked || !this._client) {
      const error = new Error(this._fatal ? "الجلسةُ انتهت — يلزم ربطٌ جديد" : `الجلسةُ ${this._state}`);
      error.sessionState = this._state;
      throw error;
    }
  }

  async checkNumber(to) {
    this._requireLinked();
    const digits = String(to).replace(/[^0-9]/g, "");
    let id;
    try {
      id = await this._client.getNumberId(digits);
    } catch (cause) {
      const error = new Error("تعذّر سؤالُ واتساب عن الرقم — القناةُ لا تُجيب");
      error.cause = cause;
      throw error;
    }
    if (!id) {
      const error = new Error("هذا الرقم ليس على واتساب");
      error.notOnWhatsApp = true;
      throw error;
    }
    return { digits, jid: id._serialized };
  }

  async sendCode(to, code, ttlMinutes, text = null) {
    const { digits, jid } = await this.checkNumber(to);
    const msg = await this._client.sendMessage(jid, text || MESSAGE(code, ttlMinutes));
    const id = msg?.id?._serialized;
    if (!id) throw new Error("لم تُعِد المكتبةُ مُعرِّفَ الرسالة");
    if (typeof msg.ack === "number" && msg.ack >= 1) return id;
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this._acks.delete(id);
        const error = new Error("لم يُقرّ خادمُ واتساب باستلام الرسالة — القناةُ لا تنقل الآن");
        error.noAck = true;
        reject(error);
      }, ACK_TIMEOUT_MS);
      this._acks.set(id, {
        resolve: () => {
          clearTimeout(timer);
          this._acks.delete(id);
          resolve();
        },
        reject: (why) => {
          clearTimeout(timer);
          this._acks.delete(id);
          const error = new Error(`رفض واتساب الرسالة (${why})`);
          error.rejectedByServer = why;
          reject(error);
        },
      });
    });
    logger.info({ engine: this.engine, id, to: digits.slice(-4) }, "أقرّ الخادمُ بالرسالة");
    return id;
  }

  async logout() {
    const client = this._client;
    this._client = null;
    try {
      await client?.logout();
    } catch (error) {
      logger.warn({ err: String(error?.message || error) }, "تعذّر الفصلُ النظيف");
    }
    try {
      await client?.destroy();
    } catch {
      /* لا شيء */
    }
    try {
      fs.rmSync(path.resolve(this._authDir), { recursive: true, force: true });
      fs.mkdirSync(this._authDir, { recursive: true });
    } catch (error) {
      logger.error({ err: String(error?.message || error) }, "تعذّر محوُ الحالة");
    }
    this._state = "awaiting_qr";
    this._fatal = false;
    this._phone = null;
    this._since = null;
    this._qr = null;
    this._lastError = "فُصلت الجلسةُ بطلبٍ من الإدارة";
    await this.start();
  }
}

module.exports = { WebJsSession, clearStaleChromiumLocks };
