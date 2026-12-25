/** **سجلُّ الأعطال على اللوحة الرئيسيّة** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ١٧، SPEC §١٣٥).
 *
 * كلُّ عطلٍ مفتوحٍ في آخر سبعة أيّام **بجملةٍ عربيّةٍ بسيطة**: أيُّ تطبيق، كم مستخدماً، منذ متى، وما خطورتُه — **والمكرَّرُ مجمَّعٌ أصلاً**
 * (`error_groups` بصمةٌ واحدةٌ لكلِّ شكل). **وما آخرُ ظهوره من بناءٍ أقدمَ من 1573** يُقال إنه من إصدارٍ قديم قد يكون أُصلح فيه.
 * والتفاصيلُ في «الأعطال» كما كانت — هذه لمحةٌ لا بديل. */

import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { listErrorGroups } from "@/api/endpoints";
import type { ClientApp, ErrorGroupRow, ErrorKind } from "@/api/types";
import { FIXED_BUILD, buildOf, severityOf, type Severity } from "@/lib/error-digest";
import { moment } from "@/lib/format";
import { digits } from "@/lib/utils";

const APP_LABEL: Record<ClientApp, string> = {
  rider: "تطبيق الراكب",
  driver: "تطبيق الكابتن",
  panel: "لوحة الإدارة",
  market: "تطبيق TAXO Market",
  merchant: "تطبيق TAXO MERCHANT",
};
const KIND_LABEL: Record<ErrorKind, string> = {
  error: "خطأٌ في الشاشة",
  rejection: "طلبٌ لم يكتمل في الخلفية",
  boundary: "شاشةٌ توقّفت وظهرت رسالةُ «حدث خطأ»",
  user_report: "بلاغٌ كتبه مستخدم",
};

const SEVERITY_LABEL: Record<Severity, string> = { high: "عالية", medium: "متوسّطة", low: "منخفضة" };

export function explain(row: ErrorGroupRow): string {
  const users = row.user_count === 1 ? "مستخدمٌ واحد" : `${digits(String(row.user_count))} مستخدمين`;
  const parts = [
    `${KIND_LABEL[row.kind]} في ${APP_LABEL[row.app]}`,
    `أصاب ${users} (${digits(String(row.event_count))} مرّة)`,
    `منذ ${moment(row.first_seen_at)}، وآخرُه ${moment(row.last_seen_at)}`,
    `الخطورة: ${SEVERITY_LABEL[severityOf(row)]}`,
  ];
  const build = buildOf(row.last_seen_release);
  if (build !== null && build < FIXED_BUILD) parts.push(`من إصدارٍ قديم (${digits(String(build))}) — قد يكون أُصلح في ${FIXED_BUILD}`);
  return parts.join(" · ");
}

export function ErrorsDigest() {
  const [rows, setRows] = useState<ErrorGroupRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    listErrorGroups({ status: "open", sort: "users", hours: 24 * 7, limit: 8 })
      .then(setRows)
      .catch(() => setFailed(true));
  }, []);
  if (failed) return null; // **لمن لا يملك صلاحيةَ الأعطال** — لا شيء، والشاشةُ تعمل
  return (
    <section className="mt-16 rounded-card border border-line bg-surface p-16" aria-labelledby="errors-digest-title" data-testid="errors-digest">
      <h2 id="errors-digest-title" className="text-15 font-bold text-ink">
        الأعطال المفتوحة — آخر 7 أيام
      </h2>
      {rows === null ? null : rows.length === 0 ? (
        <p className="mt-8 text-12 text-muted">لا أعطالَ مفتوحةً في آخر سبعة أيّام.</p>
      ) : (
        <ul className="mt-8 space-y-6 text-12">
          {rows.map((row) => (
            <li key={row.id}>
              <Link to={`/errors/${row.id}`} className="font-bold text-ink">
                {row.title.slice(0, 120)}
              </Link>
              <p className="text-11 text-muted">{explain(row)}</p>
            </li>
          ))}
        </ul>
      )}
      <Link to="/errors" className="mt-8 inline-block text-12">
        كلُّ الأعطال
      </Link>
    </section>
  );
}
