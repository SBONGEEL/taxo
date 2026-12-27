// **الناقلُ — مرّةً واحدةً عند أوّل فتحٍ بعد الترقية** (docs/rn/PLAN.md §٦: «أخطرُ بندٍ في الدمج»).
//
// التطبيقُ الحاليُّ غلافٌ حول صفحة ويب: رمزُ التجديد في مخزنه الآمن القديم، وإعداداتُ المستخدم (≈٧٠ مفتاحاً) في `localStorage`
// الصفحة عند **نطاق الغلاف**. النسخةُ الجديدةُ تُثبَّت فوقه بالمعرّف والتوقيع نفسَيهما فترث ملفّاتِه — وهذا الملفُّ ينقلها إلى بيوتها:
//
//   · مفاتيحُ `localStorage` **بأسمائها** إلى `localStorage` الجديد (المنقولُ يقرؤها كما كان) — **ولا يُكتب فوق مفتاحٍ موجود**.
//   · ما في المخزن الآمن القديم (رمزُ التجديد وبيانُ دخول البصمة) إلى الجديد **بأسمائه** (`secure-refresh.ts`) — **إن لم يكن فيه رمز**.
//
// **يُنادى قبل تحميل أيِّ ملفٍّ منقول** (`lib/i18n` وعميلُ الخادم يقرآن `localStorage` لحظةَ تحميلهما) — من `index.ts` لكلِّ تطبيق.
// **ولا يمحو القديم**: النقلُ نسخٌ؛ ورمزُ التجديد في موضعه القديم يُجدَّد مع كلِّ تدويرٍ (`secure-refresh.ts`) فيبقى طريقُ التراجع. **ولا يُطبع رمزٌ ولا قيمة.**

import { requireOptionalNativeModule } from 'expo';

import { LEGACY_PREFIX, LEGACY_SECURE_KEYS, adoptNewerLegacy, refreshIsHeldSecurely, secureItems } from './secure-refresh';

interface LegacyNative {
  hasLegacyData(): boolean;
  readSecureItem(prefixedKey: string): Promise<string | null>;
  readLocalStorage(origin: string): Promise<string | null>;
}

const MARK = 'taxo.rn.legacy_migration';
const ATTEMPTS = 'taxo.rn.legacy_attempts';
const MAX_ATTEMPTS = 3;

export interface LegacyMigrationReport {
  at: string;
  /** أترك التطبيقُ الحاليُّ شيئاً على هذا الهاتف؟ */
  found: boolean;
  /** كم مفتاحَ إعدادٍ نُقل (ما كان موجوداً لا يُحسب) */
  keys: number;
  /** أنُقل رمزُ التجديد إلى المخزن الآمن الجديد؟ */
  refresh: boolean;
  /** أقُرئت الإعداداتُ فعلاً؟ — `false` يعني أن القراءةَ سقطت في كلِّ المحاولات */
  settingsRead: boolean;
}

export function legacyMigrationReport(): LegacyMigrationReport | null {
  try {
    const raw = localStorage.getItem(MARK);
    return raw ? (JSON.parse(raw) as LegacyMigrationReport) : null;
  } catch {
    return null;
  }
}

function settle(report: LegacyMigrationReport): LegacyMigrationReport {
  try {
    localStorage.setItem(MARK, JSON.stringify(report));
    localStorage.removeItem(ATTEMPTS);
  } catch {
    // بلا تخزين — يُعاد في الفتح التالي
  }
  return report;
}

function parseDump(raw: string | null): Record<string, string> | null {
  if (!raw) return null;
  try {
    // الأصليُّ يعيد نصَّ JSON لقيمةٍ هي نفسُها نصُّ JSON
    const once: unknown = JSON.parse(raw);
    const twice: unknown = typeof once === 'string' ? JSON.parse(once) : once;
    return twice && typeof twice === 'object' ? (twice as Record<string, string>) : null;
  } catch {
    return null;
  }
}

/** `origin`: نطاقُ غلاف التطبيق الحاليّ لهذه القناة (من `channels.json`، مخبوزٌ عند البناء). بلا نطاقٍ لا نقل. */
export async function migrateLegacyOnce(origin: string | undefined): Promise<LegacyMigrationReport> {
  const done = legacyMigrationReport();
  if (done) {
    // قد يكون رُجع إلى التطبيق الحاليّ بينهما — ولو كان الجديدُ أوّلَ ما ثُبّت على هذا الهاتف (الموضعُ القديمُ يُكتب للجميع)
    await adoptNewerLegacy();
    return done;
  }

  const now = new Date().toISOString();
  const nothing: LegacyMigrationReport = { at: now, found: false, keys: 0, refresh: false, settingsRead: false };
  const native = requireOptionalNativeModule<LegacyNative>('TaxoLegacy');
  if (!native || !origin) return settle(nothing);

  let found = false;
  try {
    found = native.hasLegacyData();
  } catch {
    found = false;
  }
  if (!found) return settle(nothing);

  // ---- رمزُ التجديد أوّلاً: هو ما يُبقي المستخدمَ داخلاً، وقراءتُه لا تعتمد على صفحة
  let refresh = false;
  try {
    // **لا يُكتب فوق رمزٍ موجود** — محاولةٌ سابقةٌ نقلته، أو دخولٌ جديدٌ سبق النقل
    if (!(await refreshIsHeldSecurely())) {
      for (const key of LEGACY_SECURE_KEYS) {
        const legacy = await native.readSecureItem(LEGACY_PREFIX + key);
        if (legacy) await secureItems.set(key, legacy);
      }
    }
    refresh = await refreshIsHeldSecurely();
  } catch {
    refresh = false;
  }

  // ---- الإعدادات
  let keys = 0;
  let dump: Record<string, string> | null = null;
  try {
    dump = parseDump(await native.readLocalStorage(origin));
  } catch {
    dump = null;
  }
  if (dump) {
    for (const [key, value] of Object.entries(dump)) {
      if (typeof value !== 'string' || key.startsWith('taxo.rn.')) continue;
      try {
        if (localStorage.getItem(key) === null) {
          localStorage.setItem(key, value);
          keys += 1;
        }
      } catch {
        // مفتاحٌ تعذّر حفظُه لا يوقف الباقي
      }
    }
  }

  const report: LegacyMigrationReport = { at: now, found: true, keys, refresh, settingsRead: dump !== null };
  if (dump !== null) return settle(report);

  // **الإعداداتُ لم تُقرأ** (صفحةٌ لم تُفتح في مهلتها): يُعاد في الفتح التالي، وبعد ثلاثٍ يُحسم بما نُقل — فلا يعلق الإقلاعُ أبداً
  let attempts = 1;
  try {
    attempts = Number(localStorage.getItem(ATTEMPTS) ?? '0') + 1;
    localStorage.setItem(ATTEMPTS, String(attempts));
  } catch {
    attempts = MAX_ATTEMPTS;
  }
  return attempts >= MAX_ATTEMPTS ? settle(report) : report;
}
