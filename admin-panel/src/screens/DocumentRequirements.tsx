/** «متطلّبات الوثائق والاعتماد الآليّ» (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ٨، SPEC §١٢٥؛ **وأُعيد رسمُها بأمر ٢٠٢٦-١٢-١٢، البند ٨ — اللوحةُ المعتمدة**
 *  https://claude.ai/artifact/VsfjSzGiAb6kH1akusF83w).
 *
 *  **العطبُ الذي أعادها**: على الهاتف عمودُ مفاتيحَ بلا اسمٍ ولا حال — لا يُعرف أيُّ مفتاحٍ لأيِّ وثيقة. فالآن كلُّ صفٍّ يقول **اسمَ الوثيقة**،
 *  و**ما يُطلب منها** (مطلوبة · اختياريّة · مخفيّة، والافتراضُ مكتوب)، و**اعتمادَها الآليّ** بمفتاحٍ يقول حالَه نصّاً (يعمل/مطفأ) لا لوناً وحدَه.
 *  ولكلِّ دولةٍ لسانُها (ليبيا · الأردن · الجزائر)، و«فحصُ المركبة» مفتاحُ الدولة (`vehicle_inspection`).
 *
 *  **والأخصُّ يغلب**: عمودُ الفئة فوق «كلّ الفئات» (الحاسوب). **ولا يسري بأثرٍ رجعيّ**، وكلُّ تغييرٍ مدقَّقٌ باسم المشرف. */
import { useCallback, useEffect, useState } from "react";

import { ApiError } from "@/api/client";
import {
  getDocumentAuto,
  getDocumentRequirements,
  listFeatureFlags,
  revokeDocumentAuto,
  setDocumentAuto,
  setDocumentRequirement,
  setFeatureFlag,
} from "@/api/endpoints";
import type { CountryCode, DocumentAutoRules, DocumentRequirements, DocumentType, RequirementMode } from "@/api/types";
import { Shell } from "@/components/Shell";
import { Button } from "@/components/ui/Button";
import { SwitchRow } from "@/components/ui/Field";
import { ErrorNote, SuccessNote } from "@/components/ui/Feedback";
import { useCountry } from "@/lib/country";
import { moment } from "@/lib/format";
import { DOC_LABEL } from "@/screens/Drivers";

type Choice = "default" | RequirementMode;

const COUNTRIES: { code: CountryCode; name: string }[] = [
  { code: "LY", name: "ليبيا" },
  { code: "JO", name: "الأردن" },
  { code: "DZ", name: "الجزائر" },
];
const MODE_NAME: Record<RequirementMode, string> = { required: "مطلوبة", optional: "اختياريّة", hidden: "مخفيّة" };
const MODES: RequirementMode[] = ["required", "optional", "hidden"];

export function DocumentRequirementsScreen() {
  const { country, setCountry } = useCountry();
  const countryName = COUNTRIES.find((c) => c.code === country)?.name ?? country;
  const [data, setData] = useState<DocumentRequirements | null>(null);
  const [auto, setAuto] = useState<DocumentAutoRules | null>(null);
  const [inspection, setInspection] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const fail = (caught: unknown, fallback: string) => setError(caught instanceof ApiError ? caught.message : fallback);
  const load = useCallback(async () => {
    try {
      const [requirements, rules, flags] = await Promise.all([
        getDocumentRequirements(country),
        getDocumentAuto(country),
        listFeatureFlags(),
      ]);
      setData(requirements);
      setAuto(rules);
      setInspection(flags.find((row) => row.country_code === country)?.flags.vehicle_inspection !== false);
    } catch (caught) {
      fail(caught, "تعذّر الاتصال بالخادم");
    }
  }, [country]);
  useEffect(() => {
    setData(null);
    setAuto(null);
    setInspection(null);
    void load();
  }, [load]);

  async function act(work: () => Promise<void>, message: string) {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      await work();
      setDone(message);
    } catch (caught) {
      fail(caught, "تعذّر الحفظ");
    } finally {
      setBusy(false);
    }
  }

  const rowOf = (category: string, doc: DocumentType) => data?.rows.find((r) => r.category === category && r.doc_type === doc);
  const defaultMode = (doc: DocumentType): RequirementMode => (data?.defaults.includes(doc) ? "required" : "optional");
  const effective = (doc: DocumentType): RequirementMode => rowOf("*", doc)?.mode ?? defaultMode(doc);
  const defaultText = (doc: DocumentType) =>
    defaultMode(doc) === "required" ? (doc === "profile_photo" ? "مطلوبة (عدا الكابتنات)" : "مطلوبة") : "اختياريّة";

  const choose = (category: string, doc: DocumentType, mode: Choice) =>
    act(
      async () => setData(await setDocumentRequirement({ country_code: country, category, doc_type: doc, mode })),
      `«${DOC_LABEL[doc]}» في ${countryName} — ${mode === "default" ? "عادت إلى الافتراض" : MODE_NAME[mode]}`,
    );
  const toggleAuto = (key: string, enabled: boolean, name: string) =>
    act(
      async () => setAuto(await setDocumentAuto({ country_code: country, doc_type: key, enabled })),
      `${name} — ${enabled ? "يعمل" : "مطفأ"}`,
    );
  const toggleInspection = (enabled: boolean) =>
    act(async () => {
      const answer = await setFeatureFlag({ country_code: country, feature_key: "vehicle_inspection", enabled });
      setInspection(answer.flags.vehicle_inspection !== false);
    }, `فحصُ المركبة في ${countryName} — ${enabled ? "يعمل" : "مطفأ: لا يظهر ولا يُطلب، والمواعيدُ محفوظة"}`);
  const revoke = (documentId: string) =>
    act(async () => {
      await revokeDocumentAuto(documentId, "إلغاءٌ من اللوحة");
      setAuto(await getDocumentAuto(country));
    }, "أُلغي الاعتمادُ الآليّ — عادت الوثيقةُ للمراجعة");

  const autoOn = (key: string) => Boolean(auto?.rules[key]);
  const docs = (data?.doc_types ?? []).filter((d) => d !== "vehicle_photo");
  const columns = data?.categories ?? [];

  const segmented = (doc: DocumentType) => (
    <div className="ad-rseg" role="radiogroup" aria-label={`ما يُطلب من «${DOC_LABEL[doc]}» في كلِّ الفئات`}>
      {MODES.map((mode) => (
        <button
          key={mode}
          type="button"
          role="radio"
          aria-checked={effective(doc) === mode}
          className={effective(doc) === mode ? "on" : undefined}
          disabled={busy}
          onClick={() => void choose("*", doc, mode)}
        >
          {MODE_NAME[mode]}
        </button>
      ))}
    </div>
  );
  const resetLink = (doc: DocumentType) =>
    rowOf("*", doc) ? (
      <button type="button" className="ad-req-reset" disabled={busy} onClick={() => void choose("*", doc, "default")}>
        ↺ الافتراض ({defaultText(doc)})
      </button>
    ) : (
      <span className="ad-req-note">الافتراض: {defaultText(doc)}</span>
    );
  const autoSwitch = (doc: DocumentType) => (
    <SwitchRow
      compact
      label="اعتمادٌ آليّ لهذه الوثيقة"
      ariaLabel={`اعتمادٌ آليّ — ${DOC_LABEL[doc]}`}
      checked={autoOn(doc)}
      disabled={busy || !autoOn("*")}
      onChange={(next) => void toggleAuto(doc, next, `الاعتمادُ الآليّ لـ«${DOC_LABEL[doc]}»`)}
    />
  );

  return (
    <Shell
      title="متطلّبات الوثائق والاعتماد الآليّ"
      subtitle="لكلِّ دولة — يُحفظ كلُّ تغييرٍ فوراً ويسري في تطبيق الكابتن واللوحة والخادم معاً، ويُسجَّل باسمك"
    >
      <div className="ad-rseg ad-req-tabs" role="tablist" aria-label="الدولة">
        {COUNTRIES.map((c) => (
          <button
            key={c.code}
            type="button"
            role="tab"
            aria-selected={country === c.code}
            className={country === c.code ? "on" : undefined}
            onClick={() => setCountry(c.code)}
          >
            {c.name}
          </button>
        ))}
      </div>
      <ErrorNote message={error} />
      <SuccessNote message={done} />

      <div className="ad-req-top">
        <section className="card ad-req-card">
          <SwitchRow
            label={`فحصُ المركبة في ${countryName}`}
            hint="موعدُ الفحص وخطوتُه في «طلبك قيد المراجعة» وبطاقتُه في ملفّ الكابتن. مطفأ: لا يظهر ولا يُطلب في أيِّ مكان — والمواعيدُ المسجَّلة تبقى وتعود عند التشغيل."
            checked={inspection === true}
            disabled={busy || inspection === null}
            onChange={(next) => void toggleInspection(next)}
          />
        </section>
        <section className="card ad-req-card">
          <SwitchRow
            label={`الاعتمادُ الآليُّ في ${countryName}`}
            hint="يقبل آليّاً الوثيقةَ المقروءة (صورةٌ ضلعُها 480 بكسل فأكثر أو PDF سليم) غيرَ المنتهية بحقولها — على الوثائق المفعَّلة أدناه وحدَها؛ وما فيه شكٌّ يبقى لك. ومطابقةُ الاسم لا تُفحص آليّاً."
            checked={autoOn("*")}
            disabled={busy || auto === null}
            onChange={(next) => void toggleAuto("*", next, `الاعتمادُ الآليُّ في ${countryName}`)}
          />
        </section>
      </div>

      <h2 className="ad-req-h">كلُّ وثيقة: ما يُطلب منها، واعتمادُها الآليّ</h2>
      {/* **الهاتف: بطاقةٌ لكلِّ وثيقة** باسمها وما يُطلب منها ومفتاحِها المسمّى */}
      <div className="ad-req-cards">
        {docs.map((doc) => (
          <section key={doc} className="card ad-req-doc">
            <div className="ad-req-doc-head">
              {/* **لا `h3`**: `Topics` يجعل خمسَ بطاقاتٍ بعناوينَ فأكثر ألسنةً تُعرض واحدةً واحدة — واللوحةُ المعتمدة قائمةٌ تُقرأ كلُّها */}
              <p className="ad-req-doc-name" role="heading" aria-level={3}>
                {DOC_LABEL[doc]}
              </p>
              {resetLink(doc)}
            </div>
            {segmented(doc)}
            {autoSwitch(doc)}
          </section>
        ))}
      </div>
      {/* **الحاسوب: جدول** — وعمودُ كلِّ فئةٍ يغلب «كلّ الفئات» */}
      <div className="card ad-req-table overflow-x-auto">
        <table className="w-full text-13">
          <thead>
            <tr>
              <th>الوثيقة</th>
              <th>كلُّ الفئات</th>
              {/* **بجانب «كلّ الفئات» لا آخرَ الصفّ**: ستُّ فئاتٍ تدفع العمودَ الأخيرَ خارج الشاشة فلا يُرى */}
              <th>الاعتمادُ الآليّ</th>
              {columns.map((c) => (
                <th key={c.key}>{c.name}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {docs.map((doc) => (
              <tr key={doc}>
                <td>
                  <b>{DOC_LABEL[doc]}</b>
                  <div>{resetLink(doc)}</div>
                </td>
                <td>{segmented(doc)}</td>
                <td>{autoSwitch(doc)}</td>
                {columns.map((c) => (
                  <td key={c.key}>
                    <select
                      aria-label={`${DOC_LABEL[doc]} — ${c.name}`}
                      className="ad-req-select"
                      value={rowOf(c.key, doc)?.mode ?? "default"}
                      disabled={busy}
                      onChange={(event) => void choose(c.key, doc, event.target.value as Choice)}
                    >
                      <option value="default">كالعامّ</option>
                      <option value="required">مطلوبة</option>
                      <option value="optional">اختياريّة</option>
                      <option value="hidden">مخفيّة</option>
                    </select>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <section className="card ad-req-card" aria-labelledby="doc-auto-recent">
        <h2 id="doc-auto-recent" className="ad-req-h">ما اعتُمد آليّاً</h2>
        {auto && auto.recent.length > 0 ? (
          <ul className="ad-mini-reset ad-req-recent">
            {auto.recent.map((row) => (
              <li key={row.document_id}>
                <span>
                  {row.driver_name ?? row.driver_id.slice(0, 8)} · {DOC_LABEL[row.doc_type]} · {moment(row.auto_reviewed_at)}
                </span>
                {row.review_status === "approved" ? (
                  <Button size="sm" variant="secondary" loading={busy} onClick={() => void revoke(row.document_id)}>
                    إلغاء الاعتماد الآليّ
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="ad-req-note">
            {auto === null
              ? "يُقرأ…"
              : autoOn("*")
                ? "لا شيءَ بعد — تظهر هنا كلُّ وثيقةٍ قُبلت آليّاً: الكابتن · الوثيقة · الوقت، ومعها «إلغاء الاعتماد الآليّ»."
                : `لا شيءَ بعد — لأن الاعتمادَ الآليَّ مطفأٌ في ${countryName}. حين يعمل تظهر هنا كلُّ وثيقةٍ قُبلت آليّاً، ومعها «إلغاء الاعتماد الآليّ».`}
          </p>
        )}
      </section>
    </Shell>
  );
}
