/** **ما تقرؤه «نظرة عامة» و«السجل»** في ملفِّ الحساب (الأمرُ السادسَ عشر/A٣) — **من الأبواب القائمة وحدَها، قراءةً بلا كتابة**.
 *
 * * **الرحلات**: `GET /admin/rides` بسقفه (٢٠٠) — عددُ ما رجع، و«+٢٠٠» إن بلغ السقف: **لا عدَّ يُخترع فوق ما قيس**.
 * * **الرصيد**: `GET /admin/wallets/{id}` بجانبه — كما يكتبه الدفتر نصّاً (§14).
 * * **أيّامُ الاشتراك**: من نهاية الاشتراك الساري (`daysUntil` كما في قسم «الاشتراك») — تاريخٌ لا مال.
 * * **نقاطُ الالتزام**: درجةُ الجودة (`GET /admin/quality/drivers/{id}`).
 * * **آخرُ النشاط والسجلّ**: `GET /admin/settings/audit-logs` على معرّف الحساب ومعرّف الكبتن معاً — **ولا تُعرض التفاصيل**: فيها نصُّ رسائلَ
 *   وبياناتٌ قبل وبعد، ومكانُها شاشةُ «سجل التدقيق» لمن يقصدها.
 * **وما لا بابَ له لا يُرسم**: «الدخلُ/الإنفاقُ» مجموعاً لا بابَ يقرؤه للّوحة اليوم، وحسابُه هنا ممنوع (§14) — فلا مربّعَ له (بندٌ في `STATE.md`).
 */
import { useEffect, useState } from "react";

import { driverDocumentBlob, userPhotoBlob, getDriverQuality, getFounderCard, getUser, getWallet, listAdminCities, listAuditLogs, listRides, listSubscriptions } from "@/api/endpoints";
import type { AuditLog, CountryCode, User, WalletOwnerType } from "@/api/types";
import { StatTiles } from "@/components/profile/ProfileShell";
import { Badge } from "@/components/ui/Badge";
import { Spinner } from "@/components/ui/Feedback";
import { currencyLabel, days, daysUntil, moment } from "@/lib/format";
import { digits } from "@/lib/utils";
import { ACTION_LABEL, ENTITY_LABEL } from "@/screens/Audit";

const RIDES_CAP = 200;

function useSafe<T>(load: () => Promise<T>, deps: unknown[]): T | null | undefined {
  // undefined = يُحمَّل، null = تعذّر (أو لا صلاحيّة)
  const [value, setValue] = useState<T | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    setValue(undefined);
    load()
      .then((found) => alive && setValue(found))
      .catch(() => alive && setValue(null));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return value;
}

function shown<T>(value: T | null | undefined, render: (value: T) => string): string {
  if (value === undefined) return "…";
  if (value === null) return "—";
  return render(value);
}

export function OverviewStats({
  side,
  userId,
  driverId,
}: {
  side: WalletOwnerType;
  userId: string;
  driverId?: string;
}) {
  const rides = useSafe(
    () => listRides(side === "driver" && driverId ? { driver_id: driverId, limit: RIDES_CAP } : { rider_id: userId, limit: RIDES_CAP }),
    [side, userId, driverId],
  );
  const wallet = useSafe(() => getWallet(userId, side), [userId, side]);
  const subscription = useSafe(
    () => (side === "driver" && driverId ? listSubscriptions({ driver_id: driverId, limit: 5 }) : Promise.resolve(null)),
    [side, driverId],
  );
  const quality = useSafe(() => (side === "driver" && driverId ? getDriverQuality(driverId) : Promise.resolve(null)), [side, driverId]);

  const tiles = [
    {
      label: "الرحلات",
      value: shown(rides, (rows) => (rows.length >= RIDES_CAP ? `+${digits(String(RIDES_CAP))}` : digits(String(rows.length)))),
      hint: side === "driver" ? "كابتناً" : "راكباً",
    },
    {
      label: "الرصيد",
      value: shown(wallet, (found) => `${digits(found.balance)} ${currencyLabel(found.currency)}`),
      hint: wallet && wallet.frozen ? "مجمّدة" : undefined,
    },
  ];
  if (side === "driver") {
    tiles.push({
      label: "الاشتراك",
      value: shown(subscription, (rows) => {
        const live = (rows ?? []).filter((row) => row.status === "active").map((row) => daysUntil(row.expires_at));
        const left = live.length ? Math.max(...live) : 0;
        return left > 0 ? days(left) : "لا اشتراك";
      }),
      hint: "الباقي",
    });
    tiles.push({
      label: "نقاط الالتزام",
      value: shown(quality, (found) => (found && found.enabled ? digits(String(found.score)) : "—")),
      hint: "درجةُ الجودة",
    });
  }
  return <StatTiles tiles={tiles} />;
}

function useAudit(ids: string[], limit: number) {
  const key = ids.join(",");
  return useSafe(async () => {
    const lists = await Promise.all(ids.map((id) => listAuditLogs({ entity_id: id, limit })));
    const seen = new Set<string>();
    return lists
      .flat()
      .filter((row) => (seen.has(row.id) ? false : (seen.add(row.id), true)))
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, limit);
  }, [key, limit]);
}

function AuditRows({ rows }: { rows: AuditLog[] }) {
  return (
    <ul className="ad-pf-log">
      {rows.map((row) => (
        <li key={row.id}>
          <span className="ad-pf-log-main">
            <b>{ENTITY_LABEL[row.entity_type] ?? row.entity_type}</b>
            <Badge tone="ink">{ACTION_LABEL[row.action] ?? row.action}</Badge>
          </span>
          <span className="ad-pf-log-meta">
            {row.actor_name ?? "النظام"} · {moment(row.created_at)}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** **آخرُ ٥ أنشطة** على الحساب — «نظرة عامة» */
export function RecentActivity({ ids }: { ids: string[] }) {
  const rows = useAudit(ids, 5);
  return (
    <section className="ad-pf-card">
      <h3 className="ad-pf-card-title">آخر النشاط</h3>
      {rows === undefined ? <Spinner /> : rows === null ? <p className="ad-mini-empty">لا يُقرأ السجلّ بصلاحيّتك.</p> : rows.length === 0 ? <p className="ad-mini-empty">لا نشاطَ مسجَّلاً بعد.</p> : <AuditRows rows={rows} />}
    </section>
  );
}

/** **«السجل»**: تاريخُ التدقيق على الحساب (٥٠ قيداً) — والتفاصيلُ في شاشة «سجل التدقيق». */
export function AuditHistory({ ids }: { ids: string[] }) {
  const rows = useAudit(ids, 50);
  return (
    <section className="ad-pf-card ad-pf-span">
      <h3 className="ad-pf-card-title">سجلّ التدقيق</h3>
      <p className="ad-pf-card-hint">
        كلُّ فعلٍ على هذا الحساب باسم من فعله — والقيمُ قبل وبعد في شاشة «سجل التدقيق». الملاحظاتُ الداخليّةُ لا جدولَ لها بعد.
      </p>
      {rows === undefined ? <Spinner /> : rows === null ? <p className="ad-mini-empty">لا يُقرأ السجلّ بصلاحيّتك.</p> : rows.length === 0 ? <p className="ad-mini-empty">لا قيدَ بعد.</p> : <AuditRows rows={rows} />}
    </section>
  );
}

/** **صورةُ الكابتن** في الرأس — وثيقةُ الصورة الشخصيّة نفسُها التي تعرضها قائمةُ «الكباتن» (`photo_document_id`)، وتُغلق عند الخروج. */
export function useDriverPhoto(driverId: string, documentId: string | null | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!documentId) return;
    let alive = true;
    let made: string | null = null;
    driverDocumentBlob(driverId, documentId)
      .then((blob) => {
        if (!alive || !blob.type.startsWith("image/")) {
          URL.revokeObjectURL(blob.url);
          return;
        }
        made = blob.url;
        setUrl(blob.url);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [driverId, documentId]);
  return url;
}

/** **صورةُ الراكب** في رأس ملفّه (أمرُ المالك ١٦/١٢ الثاني) — تُطلب حين يقول الحسابُ إن له صورة (`photo_rev`)، **وتُعاد حين تتغيّر البصمة**
 *  (رفعٌ جديدٌ أو حذف)، وتُغلق عند الخروج. وبلا بصمةٍ: الحرفُ كما كان. */
export function useUserPhoto(userId: string, rev: string | null | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    setUrl(null);
    if (!rev) return;
    let alive = true;
    let made: string | null = null;
    userPhotoBlob(userId)
      .then((value) => {
        if (!value) return;
        if (!alive) {
          URL.revokeObjectURL(value);
          return;
        }
        made = value;
        setUrl(value);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [userId, rev]);
  return url;
}

/** **رقمُ المؤسِّس** لشارة «مؤسس #N» — من باب بطاقات المؤسس، **لمن يملك صلاحيّتَها وحدَه** (`founders.export`)؛ ولغيره لا شارة. */
export function useFounderNumber(driverId: string, allowed: boolean): number | null {
  const card = useSafe(() => (allowed ? getFounderCard(driverId) : Promise.resolve(null)), [driverId, allowed]);
  return card && card.founder && card.number !== null ? card.number : null;
}

/** **اسمُ المدينة** للرأس — من قائمة مدن السوق التي يقرؤها محرّرُ المدينة نفسُه. */
export function useCityName(country: CountryCode, cityId: string | null | undefined): string | null {
  const cities = useSafe(() => (cityId ? listAdminCities(country) : Promise.resolve(null)), [country, cityId]);
  return cities?.find((city) => city.id === cityId)?.name_ar ?? null;
}

/** **الحسابُ نفسُه** للرأس (الحظرُ والأدوار) — صفُّ الكبتن لا يحمله. */
export function useAccount(userId: string, known?: User, round = 0): User | null {
  const user = useSafe(() => (known ? Promise.resolve(known) : getUser(userId)), [userId, known, round]);
  return user ?? null;
}
