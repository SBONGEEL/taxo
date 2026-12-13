/** **ذاكرةُ تطبيق المشرف دون اتّصال** (أمرُ المالك ٢٠٢٦-١٢-٠٨، البند ١) — آخرُ ما حُمِّل من القوائم يبقى مقروءاً حين تنقطع الشبكة.
 *
 * * **في الغلاف الأصليِّ وحدَه** (`Capacitor.isNativePlatform()`): حاسوبٌ مشتركٌ أو متصفّحٌ غريبٌ لا يحفظ صفوفَ اللوحة على قرصه.
 *   والهاتفُ مقفولٌ بالبصمة (`AppLock`) وتخزينُ التطبيق معزولٌ عن غيره.
 * * **قراءاتٌ وحدَها** (`GET` تحت `/admin/` و`/auth/me` و`/config` العامّ) — **ولا يُحفظ** ما يتقادم فيضلّل (الخريطةُ الحيّة) ولا ما يمسّ الأمانَ
 *   (التحقّقُ الثنائيّ، العقود، النسخ، الحزمة، الملفّات) — `DENY` أدناه.
 * * **ولا يُقرأ إلا حين تسقط الشبكة** — ردُّ الخادم هو الحقيقة دائماً، والمحفوظُ احتياطٌ يُعلَن بشريطٍ يقول «دون اتّصال» ووقتَه.
 * * **ويُمحى كلُّه** بالخروج وبسقوط الجلسة وحين يدخل حسابٌ غيرُ صاحبه (`setOwner`)، ولا يبقى منه ما تجاوز ٧ أيّامٍ أو ٢٠٠ مدخل.
 * * **والكتابةُ لا تُخزَّن لتُرسَل لاحقاً**: فعلٌ إداريٌّ يُرسل بعد ساعاتٍ على حالٍ تغيّرت أخطرُ من فعلٍ يُرفض الآن ويُعاد. */
import { Capacitor } from "@capacitor/core";

const DB = "taxo-admin-offline";
const STORE = "responses";
const OWNER_KEY = "taxo.admin.offline.owner";
const MAX_ENTRIES = 200;
const MAX_BYTES = 512 * 1024;
const MAX_AGE_MS = 7 * 24 * 3600 * 1000;

// **«الأرقام المقفلة» لا تُخبَّأ** (١٣/١٢): قفلٌ قديمٌ يُعرض حيّاً بعدٍّ تنازليٍّ كاذب، وفكٌّ يُطلب لقفلٍ انتهى
const DENY = /^\/admin\/(live|security|totp|providers|contracts|backups|admin-app|staff-devices|settings\/otp\/locks)|\/(file|apk|export|csv)(\/|$)|\.csv$/;

interface Entry {
  key: string;
  saved_at: number;
  body: string;
}

function forced(): boolean {
  // **للقياس في المتصفّح وحدَه** (لقطاتٌ بخادمٍ وهميّ) — لا يُشعَل في البناء المنشور
  try {
    return import.meta.env.DEV && localStorage.getItem("taxo.admin.offline.dev") === "1";
  } catch {
    return false;
  }
}

export function offlineEnabled(): boolean {
  return Capacitor.isNativePlatform() || forced();
}

export function cacheable(path: string): boolean {
  // **و`/config` العامُّ معها** — بلاه لا يُقلع التطبيقُ دون اتّصالٍ أصلاً (قِيس ٠٨/١٢: «تعذّر الوصول» قبل أيِّ صفحة)
  if (path === "/auth/me" || path === "/config") return true;
  return path.startsWith("/admin/") && !DENY.test(path);
}

let opening: Promise<IDBDatabase | null> | null = null;

function open(): Promise<IDBDatabase | null> {
  if (!offlineEnabled() || typeof indexedDB === "undefined") return Promise.resolve(null);
  opening ??= new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB, 1);
      request.onupgradeneeded = () => {
        const store = request.result.createObjectStore(STORE, { keyPath: "key" });
        store.createIndex("saved_at", "saved_at");
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return opening;
}

function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T> | void): Promise<T | null> {
  return open().then(
    (db) =>
      new Promise<T | null>((resolve) => {
        if (!db) return resolve(null);
        try {
          const tx = db.transaction(STORE, mode);
          const request = work(tx.objectStore(STORE));
          tx.oncomplete = () => resolve(request ? (request.result as T) : null);
          tx.onerror = () => resolve(null);
          tx.onabort = () => resolve(null);
        } catch {
          resolve(null);
        }
      }),
  );
}

export async function remember(key: string, data: unknown): Promise<void> {
  if (!offlineEnabled()) return;
  let body: string;
  try {
    body = JSON.stringify(data);
  } catch {
    return;
  }
  if (body.length > MAX_BYTES) return;
  await run("readwrite", (store) => store.put({ key, saved_at: Date.now(), body } satisfies Entry));
  void trim();
}

export async function recall<T>(key: string): Promise<{ data: T; savedAt: number } | null> {
  const entry = await run<Entry | undefined>("readonly", (store) => store.get(key) as IDBRequest<Entry | undefined>);
  if (!entry || Date.now() - entry.saved_at > MAX_AGE_MS) return null;
  try {
    return { data: JSON.parse(entry.body) as T, savedAt: entry.saved_at };
  } catch {
    return null;
  }
}

async function trim(): Promise<void> {
  const keys = await run<IDBValidKey[]>("readonly", (store) => store.index("saved_at").getAllKeys());
  if (!keys || keys.length <= MAX_ENTRIES) return;
  const drop = keys.slice(0, keys.length - MAX_ENTRIES);
  await run("readwrite", (store) => {
    for (const key of drop) store.delete(key);
  });
}

export async function wipe(): Promise<void> {
  await run("readwrite", (store) => store.clear());
  announce(null);
}

/** **حسابٌ آخرُ دخل** ⇐ يُمحى ما حفظه الأوّل — لا يرى موظّفٌ قوائمَ حُمّلت بصلاحيّات غيره */
export function setOwner(userId: string): void {
  if (!offlineEnabled()) return;
  try {
    const previous = localStorage.getItem(OWNER_KEY);
    if (previous && previous !== userId) void wipe();
    localStorage.setItem(OWNER_KEY, userId);
  } catch {
    // تخزينٌ محجوب — لا شيء
  }
}

// ── حالُ الاتّصال: `null` = متّصل، وإلا وقتُ أقدمِ ما عُرض من المحفوظ
type Listener = (savedAt: number | null) => void;
const listeners = new Set<Listener>();
let current: number | null = null;

export function announce(savedAt: number | null): void {
  if (savedAt === current) return;
  current = savedAt === null ? null : current === null ? savedAt : Math.min(current, savedAt);
  for (const listener of listeners) listener(current);
}

export function offlineSince(): number | null {
  return current;
}

export function onOfflineChange(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
