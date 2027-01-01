/** **ما يملكه صاحبُ الجلسة من الصلاحيات** — للرسم لا للحراسة (SPEC §٦٥-د/٧ · §٦٦-ب/١٠، §39٫٥).
 *
 * **مصدرُه ما تقرؤه مصفوفةُ الصلاحيات نفسُها** (`GET /admin/permissions` — `for_user` في الخلفية، **أي المجموعةُ الفعّالة لا
 * الصفوف**): صفُّ صاحب الجلسة منها. **فلا بابَ ثانٍ ولا قاعدةٌ تُعاد هنا** — و«المشرفُ الكامل بلا صفوف» يُقرأ كما يُقرأ هناك:
 * الكلُّ **إلا الحسّاسة** (`permissions.SENSITIVE` — قراءةُ المحادثات والاستماعُ إلى التسجيلات والملخّصاتُ المالية، لا تُعطى إلا بالاسم).
 *
 * **والإخفاءُ راحةٌ لا حماية** (§21): بندُ الملخّصات في العمود، وتبويبُ المحادثة وصفحةُ البلاغات وزرُّ الاستماع تُرسم لمن يملكها،
 * **والخادمُ يردّ غيرَه** — والشاشةُ تقول الردَّ بنصِّه إن وقع (مصفوفةٌ تغيّرت بعد القراءة).
 *
 * **ومرّةً لكلِّ جلسة** — الإطارُ يُرسم مع كلِّ شاشة، ونداءٌ مع كلِّ رسمٍ يملأ السجلّ؛ **ويُعاد بعد كلِّ تعديلٍ في المصفوفة**
 * (`refreshMyPermissions`) فلا يبقى زرٌّ لمن نزع صلاحيتَه للتوّ. **وصار بيتاً واحداً لبابين** (الملخّصاتُ والمحادثة، دُمجا ٢٠٢٦-١٠-٠٨)
 * كانا قد كتب كلٌّ منهما نسختَه — **ونسختان لسؤالٍ واحدٍ تفترقان**.
 */

import { useEffect, useState } from "react";

import { listAdminPermissions } from "@/api/endpoints";
import { useSession } from "@/lib/session";

/** **قراءةُ محادثات الرحلات وبلاغاتها** — مرآةُ `AdminPermission.TRIP_CHATS_READ`. */
/** «مال الحملات» — للمالك ومن يعطيه إيّاها */
export const CAMPAIGNS_MONEY = "campaigns.money";
export const TRIP_CHATS_READ = "trip_chats.read";
/** **الأمان** — مرآةُ `AdminPermission.SECURITY_MANAGE`: سياسةُ الدخول، **وأجهزةُ الموظّفين** (تطبيقُ المشرف ٠٧/١٢، البند ٥). */
export const SECURITY_MANAGE = "security.manage";
/** **«منح هدية الحملة»** — مرآةُ `AdminPermission.LAUNCH_GIFT_GRANT` (الأمرُ الثاني/٢) */
export const LAUNCH_GIFT_GRANT = "drivers.launch_gift";
/** **«بطاقات المؤسس»** — مرآةُ `AdminPermission.FOUNDERS_EXPORT` (الأمرُ السابع/د، §١٤٩): معاينةٌ وتنزيلٌ مُسجَّل */
export const FOUNDERS_EXPORT = "founders.export";
/** **«إعطاء هدايا التأثيرات والسيارات»** — مرآةُ `AdminPermission.COSMETIC_GIFTS_GRANT` (أمرُ المالك ١٧/١٢ «ثالثاً»): حسّاسةٌ، بالاسم وحدَه */
export const COSMETIC_GIFTS_GRANT = "cosmetic_gifts.grant";
/** **«الخريطة الحيّة»** — مرآةُ `AdminPermission.LIVE_MAP_VIEW` (أمرُ المالك ٢٠٢٦-١٢-٠٧ ليلاً الثالث/٤): المالكُ ومن مُنحها وحدَهم */
export const LIVE_MAP_VIEW = "live_map.view";
/** **إدارةُ المستخدمين** — مرآةُ `AdminPermission.USERS_MANAGE`: ومعها تصحيحُ هويّة مركبة الكابتن (SPEC §١٤٢) */
export const USERS_MANAGE = "users.manage";
/** **«إرسال كابتن لراكب»** — مرآةُ `AdminPermission.CAPTAIN_SEND` (أمرُ المالك ٣١/١٢ الثاني، البند ٢): حسّاسةٌ، بالاسم وحدَه */
export const CAPTAIN_SEND = "captain.send";
/** **نطاقُ الدولة** — مرآةُ `AdminPermission.COUNTRY_*` (الأمرُ الثاني/١): لا شيءَ منها = كلُّ الدول */
export const COUNTRY_SCOPE: Record<string, string> = { JO: "country.jo", LY: "country.ly", DZ: "country.dz" };
/** **الاستماعُ إلى تسجيلات المكالمات** — مرآةُ `AdminPermission.CALL_RECORDINGS_LISTEN`. */
export const CALL_RECORDINGS_LISTEN = "call_recordings.listen";

interface Mine {
  held: ReadonlySet<string>;
  ownerLike: boolean;
}

let cached: { userId: string; answer: Promise<Mine> } | null = null;
const listeners = new Set<() => void>();

function loadMine(userId: string): Promise<Mine> {
  if (cached?.userId !== userId) {
    cached = {
      userId,
      answer: listAdminPermissions()
        .then((rows) => {
          const row = rows.find((item) => item.user_id === userId);
          return { held: new Set(row?.permissions ?? []), ownerLike: row?.owner_like === true };
        })
        // **تعذّرُ القراءة لا يَعِد بشيء** — بلا جوابٍ لا تُرسم أبوابُ الحسّاس، والخادمُ يحكم على ما سواها
        .catch(() => ({ held: new Set<string>(), ownerLike: false })),
    };
  }
  return cached.answer;
}

function load(userId: string): Promise<ReadonlySet<string>> {
  return loadMine(userId).then((mine) => mine.held);
}

/** **أيُرسم له ما يُرسم للمالك؟** (أمرُ المالك ٢٠٢٦-١٢-١٢) — المالكُ بدوره فوراً، **وكاملُ الصلاحيّات** بجواب الخادم (`owner_like`).
 *  **بيتُ السؤال الواحد في اللوحة وتطبيق المشرف** — كلُّ شاشةٍ كانت تسأل `roles.includes("owner")` تسأل هذا؛ والخادمُ يحرس الباب. */
export function useActsAsOwner(): boolean {
  const { user } = useSession();
  const owner = Boolean(user?.roles?.includes("owner"));
  const [ownerLike, setOwnerLike] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const bump = () => setVersion((value) => value + 1);
    listeners.add(bump);
    return () => {
      listeners.delete(bump);
    };
  }, []);

  useEffect(() => {
    if (!user || owner) {
      setOwnerLike(false);
      return;
    }
    let live = true;
    void loadMine(user.id).then((mine) => {
      if (live) setOwnerLike(mine.ownerLike);
    });
    return () => {
      live = false;
    };
  }, [user, owner, version]);

  return owner || ownerLike;
}

/** يُنادى بعد تعديل المصفوفة — فيُقرأ ما يملكه صاحبُ الجلسة من جديد. */
export function refreshMyPermissions(): void {
  cached = null;
  for (const listener of listeners) listener();
}

/** صلاحياتُ صاحب الجلسة — **`null` حتى تصل**: لا يُرسم ما ينتظرها، ولا يُرسم ثمّ يختفي. */
export function useMyPermissions(): ReadonlySet<string> | null {
  const { user } = useSession();
  const [held, setHeld] = useState<ReadonlySet<string> | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const bump = () => setVersion((value) => value + 1);
    listeners.add(bump);
    return () => {
      listeners.delete(bump);
    };
  }, []);

  useEffect(() => {
    if (!user) {
      setHeld(null);
      return;
    }
    let live = true;
    void load(user.id).then((answer) => {
      if (live) setHeld(answer);
    });
    return () => {
      live = false;
    };
  }, [user, version]);

  return held;
}

/** **أيملك صاحبُ الجلسة هذه الصلاحية؟** — `null` قبل الجواب، **و`false` إن تعذّر السؤال** (الخادمُ هو الحَكَم على أيِّ حال). */
export function useHolds(permission: string): boolean | null {
  const held = useMyPermissions();
  return held === null ? null : held.has(permission);
}
