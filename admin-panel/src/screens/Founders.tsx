/** **«الكباتن المؤسِّسون»** (أمرُ المالك ٢٠٢٦-١٢-٠٨ الثالث/أ/١٤ — SPEC §١٤٤؛ **ولكلِّ دولةٍ بأمره الخامس/ج** — §١٤٤-ب).
 *
 * القائمةُ بأرقامها ومرشِّحاتها وتصديرُها، وسفراءُ الأسابيع الماضية — **لكلِّ قارئ**. **ولكلِّ دولةٍ ترقيمُها وإعدادُها** (الحدُّ وتاريخُ النهاية).
 * **والترتيبُ للمالك وحده**: يلمس أيَّ مؤسِّسٍ فينقله فوق أو تحت أو إلى الموضع N، أو يزيله، أو يضيف كابتناً معتمداً في موضعٍ يختاره —
 * **أو يسحب الصفَّ ويُفلته** على الحاسوب. **والخادمُ يعيد الترقيمَ متّصلاً بعد كلِّ تغيير** ويدقّقه، والبطاقةُ والشهادةُ والشارةُ تتبعه.
 * **ولا مالَ هنا ولا اشتراك.**
 */
import { useEffect, useState } from "react";

import { ApiError } from "@/api/client";
import {
  addFounder,
  getFounderSettings,
  listDrivers,
  listFounderAmbassadors,
  listFounderCandidates,
  listFounders,
  moveFounder,
  removeFounder,
  runFounderInitial,
  saveFounderSettings,
  setFounderCarGift,
  setFoundersEnabled,
} from "@/api/endpoints";
import type {
  AdminDriverRow,
  CountryCode,
  FounderAmbassadorRow,
  FounderCandidate,
  FounderCarGiftMode,
  FounderRow,
  FounderSettings,
} from "@/api/types";
import { Shell } from "@/components/Shell";
import { Button } from "@/components/ui/Button";
import { DateInput, Field, Select, Switch } from "@/components/ui/Field";
import { ErrorNote, Spinner, SuccessNote } from "@/components/ui/Feedback";
import { Modal } from "@/components/ui/Modal";
import { useCountry } from "@/lib/country";
import { day } from "@/lib/format";
import { useActsAsOwner } from "@/lib/permissions";
import { digits } from "@/lib/utils";

const n = (value: number) => digits(String(value));
const failed = (caught: unknown, fallback: string) => (caught instanceof ApiError ? caught.message : fallback);

function exportCsv(rows: FounderRow[]) {
  const head = ["الرقم", "الاسم", "الدولة", "المدينة", "تاريخ الانضمام", "الجدار", "الحال"];
  const lines = rows.map((row) =>
    [String(row.number), row.name, row.country_code, row.city ?? "", row.founded_at.slice(0, 10), row.wall_opt_in ? "نعم" : "لا", row.driver_status]
      .map((cell) => `"${cell.replace(/"/g, '""')}"`)
      .join(","),
  );
  const blob = new Blob(["﻿" + [head.join(","), ...lines].join("\n")], { type: "text/csv;charset=utf-8" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "taxo-founders.csv";
  link.click();
}

export function FoundersScreen() {
  const { country } = useCountry();
  const isOwner = useActsAsOwner();
  const [rows, setRows] = useState<FounderRow[] | null>(null);
  const [settings, setSettings] = useState<FounderSettings | null>(null);
  const [ambassadors, setAmbassadors] = useState<FounderAmbassadorRow[]>([]);
  const [q, setQ] = useState("");
  const [scope, setScope] = useState<"country" | "all">("country");
  const [wall, setWall] = useState<"" | "yes" | "no">("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [acting, setActing] = useState<FounderRow | null>(null);
  const [adding, setAdding] = useState(false);
  const [dragged, setDragged] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = () => {
    listFounders({ country: scope === "country" ? country : undefined, q: q.trim() || undefined, wall: wall === "" ? undefined : wall === "yes" })
      .then(setRows)
      .catch((caught) => setError(failed(caught, "تعذّر التحميل")));
  };
  const loadSettings = () => {
    getFounderSettings(country).then(setSettings).catch(() => undefined);
  };
  useEffect(() => {
    const timer = window.setTimeout(load, 250);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [country, q, scope, wall]);
  useEffect(loadSettings, [country]);
  useEffect(() => {
    listFounderAmbassadors().then(setAmbassadors).catch(() => undefined);
  }, []);

  /** **التغييرُ يعود بقائمة الدولة مرقّمةً من الخادم** — وتُعاد القراءةُ بالمرشِّح القائم كي لا يُرسم ما لم يُطلب. */
  const changed = (message: string) => {
    setActing(null);
    setAdding(false);
    setDone(message);
    setError(null);
    load();
    loadSettings();
  };

  // **السحبُ للدولة كاملةً بلا مرشِّح** — في قائمةٍ مرشَّحةٍ لا يعني موضعُ الإفلات موضعاً في الدولة
  const canDrag = isOwner && scope === "country" && !q.trim() && wall === "" && !busy;
  const drop = async (target: FounderRow) => {
    const source = rows?.find((row) => row.driver_id === dragged);
    setDragged(null);
    setOver(null);
    if (!source || source.driver_id === target.driver_id) return;
    setBusy(true);
    try {
      await moveFounder(source.driver_id, target.number);
      changed(`نُقل ${source.name} إلى الموضع #${n(target.number)}.`);
    } catch (caught) {
      setError(failed(caught, "تعذّر النقل"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell title="الكباتن المؤسِّسون" subtitle="رقمٌ لكلِّ مؤسِّسٍ داخل دولته، يُعطى لحظةَ الاعتماد ويرتّبه المالك — بلا مالٍ ولا اشتراك">
      <ErrorNote message={error} />
      <SuccessNote message={done} />
      {settings ? (
        <FounderSettingsCard
          key={settings.country_code}
          settings={settings}
          isOwner={isOwner}
          onSaved={(value, message) => {
            setSettings(value);
            setDone(message);
            load();
          }}
          onError={setError}
        />
      ) : null}

      <section className="card mt-16 p-16">
        <div className="ad-fd-filters">
          <Field label="بحث بالاسم أو الرقم" value={q} maxLength={80} onChange={(event) => setQ(event.target.value)} />
          <Select label="الدولة" value={scope} onChange={(event) => setScope(event.target.value as "country" | "all")}>
            <option value="country">دولةُ الرأس ({country})</option>
            <option value="all">كلُّ الدول</option>
          </Select>
          <Select label="الجدار" value={wall} onChange={(event) => setWall(event.target.value as "" | "yes" | "no")}>
            <option value="">الكلّ</option>
            <option value="yes">ظاهرون</option>
            <option value="no">مخفيّون</option>
          </Select>
          <Button size="sm" variant="secondary" disabled={!rows?.length} onClick={() => rows && exportCsv(rows)}>
            تصدير CSV
          </Button>
          {isOwner ? (
            <Button size="sm" onClick={() => setAdding(true)} data-testid="founder-add">
              إضافة مؤسِّس
            </Button>
          ) : null}
        </div>
        {isOwner ? (
          <p className="ad-box-hint">
            المسْ أيَّ مؤسِّسٍ لتنقله فوق أو تحت أو إلى موضعٍ برقمه، أو لتزيله.{" "}
            {canDrag ? "وعلى الحاسوب: اسحب الصفَّ وأفلته على موضعه." : "والسحبُ لدولة الرأس كاملةً بلا بحثٍ ولا مرشِّح."} والترقيمُ يُعاد بعد كلِّ تغيير بلا
            فجوات.
          </p>
        ) : null}
        {rows === null ? (
          <Spinner />
        ) : rows.length === 0 ? (
          <p className="ad-box-hint">لا مؤسِّسين بهذا المرشِّح.</p>
        ) : (
          <div className="ad-mk-scroll">
            <table className="ad-mk-table" data-testid="founders-table">
              <thead>
                <tr>
                  <th>الرقم</th>
                  <th>الكابتن</th>
                  <th>المدينة</th>
                  <th>انضمّ</th>
                  <th>الجدار</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr
                    key={row.driver_id}
                    data-testid="founder-row"
                    className={over === row.driver_id ? "ad-open-focus" : undefined}
                    draggable={canDrag}
                    onDragStart={() => setDragged(row.driver_id)}
                    onDragEnd={() => {
                      setDragged(null);
                      setOver(null);
                    }}
                    onDragOver={(event) => {
                      if (!dragged) return;
                      event.preventDefault();
                      setOver(row.driver_id);
                    }}
                    onDrop={(event) => {
                      event.preventDefault();
                      void drop(row);
                    }}
                    onClick={isOwner ? () => setActing(row) : undefined}
                    style={isOwner ? { cursor: canDrag ? "grab" : "pointer" } : undefined}
                  >
                    <td className="ad-fd-num">
                      {row.country_code} #{n(row.number)}
                    </td>
                    <td>{row.name}</td>
                    <td>{row.city ?? "—"}</td>
                    <td>{day(row.founded_at)}</td>
                    <td>{row.wall_opt_in ? "ظاهر" : "مخفيّ"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card mt-16 p-16">
        <h3 className="ad-dh">سفيرُ المؤسِّسين — كلَّ أسبوع</h3>
        <p className="ad-box-hint">المؤسِّسُ الذي جاء بأكثر كباتن اعتُمدوا أوّلَ مرّةٍ في الأسبوع (من السبت) بالإحالة. لقبٌ في التطبيق — بلا مال.</p>
        {ambassadors.length === 0 ? (
          <p className="ad-box-hint">لا سفيرَ في الأسابيع الثمانية الماضية.</p>
        ) : (
          <ul className="ad-fd-amb">
            {ambassadors.map((row) => (
              <li key={row.week_start}>
                <span>أسبوع {day(row.week_start)}</span>
                <strong>
                  #{n(row.number)} {row.name}
                </strong>
                <span>{n(row.approved_referrals)} كابتن</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {acting ? (
        <FounderActions
          row={acting}
          total={settings?.country_code === acting.country_code ? settings.taken : null}
          onClose={() => setActing(null)}
          onDone={changed}
        />
      ) : null}
      {adding ? <AddFounder country={country} onClose={() => setAdding(false)} onDone={changed} /> : null}
    </Shell>
  );
}

function FounderSettingsCard({
  settings,
  isOwner,
  onSaved,
  onError,
}: {
  settings: FounderSettings;
  isOwner: boolean;
  onSaved: (value: FounderSettings, message: string) => void;
  onError: (message: string | null) => void;
}) {
  const [max, setMax] = useState(settings.max_founders === null ? "" : String(settings.max_founders));
  const [ends, setEnds] = useState(settings.ends_on);
  const [busy, setBusy] = useState(false);
  const [picker, setPicker] = useState(false);

  const enabled = settings.enabled !== false;
  const toggle = async (next: boolean) => {
    setBusy(true);
    onError(null);
    try {
      const value = await setFoundersEnabled(settings.country_code, next);
      onSaved(value, next ? `شُغِّل «كباتن المؤسِّسين» في ${settings.country_code}.` : `أُطفئ «كباتن المؤسِّسين» في ${settings.country_code}.`);
    } catch (caught) {
      onError(failed(caught, "تعذّر التغيير"));
    } finally {
      setBusy(false);
    }
  };

  const gift = settings.car_gift_mode ?? "off";
  const setGift = async (mode: FounderCarGiftMode) => {
    if (mode === gift) return;
    setBusy(true);
    onError(null);
    try {
      const value = await setFounderCarGift(settings.country_code, mode);
      const label = mode === "off" ? "أُطفئت" : mode === "test" ? "صارت لحسابات التجربة وحدَها" : "صارت لكلِّ المؤسِّسين";
      onSaved(value, `هديّةُ سيارة المؤسِّس ${label} في ${settings.country_code}.`);
    } catch (caught) {
      onError(failed(caught, "تعذّر التغيير"));
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    setBusy(true);
    onError(null);
    try {
      const value = await saveFounderSettings(settings.country_code, { max_founders: max.trim() ? Number(max) : null, ends_on: ends });
      onSaved(value, `حُفظت إعداداتُ مؤسِّسي ${settings.country_code}.`);
    } catch (caught) {
      onError(failed(caught, "تعذّر الحفظ"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card mt-16 p-16">
      <h3 className="ad-dh">مؤسِّسو {settings.country_code} — ترقيمُها وإعدادُها</h3>
      {/* **مفتاحُ «كباتن المؤسِّسين»** (أمرُ المالك ١٠/١٢ الثالث/أ/٣): مشغَّلٌ افتراضاً — يُظهر للمؤسِّسين الشارةَ والبطاقةَ والشهادةَ والملصقَ
          وسطرَ المقاعد. **لا يمسّ مالاً ولا اشتراكاً ولا عمولة ولا رقماً**، وكلُّ تغييرٍ في سجلّ التدقيق */}
      <div className="ad-fd-switch" data-testid="founders-enabled">
        <div className="ad-fd-switch-copy">
          <strong>كباتن المؤسِّسين</strong>
          <span>
            {enabled
              ? "مشغَّل — المؤسِّسون يرون الشارةَ والبطاقةَ والشهادةَ وملصقَ السيارة في التطبيق."
              : "مطفأ — تختفي أزرارُ المؤسِّس من تطبيق الكابتن، والأرقامُ والترتيبُ محفوظان."}
          </span>
        </div>
        <Switch checked={enabled} label="كباتن المؤسِّسين" disabled={!isOwner || busy} onChange={(next) => void toggle(next)} />
      </div>
      {/* **هديّةُ سيارة المؤسِّس** (أمرُ المالك ٢٠٢٦-١٢-١٦ الثاني، «ثالثاً/٤»): مطفأةٌ افتراضاً — «حسابات التجربة» للتجربة وحدَها،
          و«كلُّ المؤسِّسين» وحدَه يوصلها إلى كباتنٍ حقيقيّين. بطاقةٌ تُرسم عند فتح التطبيق، **بلا رسالةٍ ولا إشعار ولا مال** */}
      <div className="ad-fd-switch" data-testid="founders-car-gift">
        <div className="ad-fd-switch-copy">
          <strong>هديّةُ سيارة المؤسِّس</strong>
          <span>
            {gift === "all"
              ? "للجميع — كلُّ مؤسِّسٍ يرى بطاقةَ الهديّة عند فتح التطبيق ويستلم سيّارتَه المرقّمة."
              : gift === "test"
                ? "حسابات التجربة فقط — لا يراها أيُّ كابتنٍ حقيقيّ."
                : "مطفأة — لا يراها أحد."}
          </span>
        </div>
        <div className="ad-seg" role="radiogroup" aria-label="هديّةُ سيارة المؤسِّس">
          {(["off", "test", "all"] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              role="radio"
              aria-checked={gift === mode}
              className={gift === mode ? "ad-seg-opt on" : "ad-seg-opt"}
              disabled={!isOwner || busy}
              onClick={() => void setGift(mode)}
            >
              {mode === "off" ? "مطفأة" : mode === "test" ? "حسابات التجربة" : "كلُّ المؤسِّسين"}
            </button>
          ))}
        </div>
      </div>
      <dl className="ad-cap-reminder-stats">
        <div>
          <dt>المؤسِّسون</dt>
          <dd>{n(settings.taken)}</dd>
        </div>
        <div>
          <dt>المقاعدُ الباقية</dt>
          <dd>{settings.remaining === null ? "بلا حدّ" : n(settings.remaining)}</dd>
        </div>
        <div>
          <dt>الرقمُ التالي</dt>
          <dd>#{n(settings.taken + 1)}</dd>
        </div>
        <div>
          <dt>الحال</dt>
          <dd>{settings.open ? "مفتوح" : "مغلق"}</dd>
        </div>
      </dl>
      {isOwner ? (
        <>
          <div className="ad-fd-filters mt-16">
            <Field
              label="أقصى عددٍ لمؤسِّسي هذه الدولة (فارغ = بلا حدّ)"
              value={max}
              inputMode="numeric"
              dir="ltr"
              onChange={(event) => setMax(event.target.value.replace(/[^0-9]/g, ""))}
            />
            <DateInput label="لا رقمَ لمن يُعتمد من هذا اليوم" value={ends} onChange={(value) => setEnds(value)} />
            <Button size="sm" disabled={busy || !ends} onClick={() => void save()}>
              احفظ
            </Button>
          </div>
          {!settings.initial_done ? (
            <div className="ad-fd-initial">
              <p className="ad-box-hint">
                <strong>الترقيمُ الأوّليّ لهذه الدولة</strong> — كلُّ معتمدٍ حقيقيٍّ فيها اليوم بترتيب تسجيله، والأوّلُ من تختاره. مرّةً واحدة، ولكلِّ رقمٍ
                قيدُ تدقيق.
              </p>
              <Button size="sm" variant="secondary" onClick={() => setPicker(true)}>
                ابدأ الترقيم الأوّليّ
              </Button>
            </div>
          ) : null}
        </>
      ) : (
        <p className="ad-box-hint mt-16">الإعداداتُ والترقيمُ والترتيبُ للمالك وحده.</p>
      )}
      {picker ? (
        <InitialPicker
          country={settings.country_code}
          onClose={() => setPicker(false)}
          onDone={(value, message) => {
            setPicker(false);
            onSaved(value, message);
          }}
        />
      ) : null}
    </section>
  );
}

function InitialPicker({
  country,
  onClose,
  onDone,
}: {
  country: CountryCode;
  onClose: () => void;
  onDone: (value: FounderSettings, message: string) => void;
}) {
  const [q, setQ] = useState("");
  const [matches, setMatches] = useState<AdminDriverRow[]>([]);
  const [chosen, setChosen] = useState<AdminDriverRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (q.trim().length < 2) {
      setMatches([]);
      return;
    }
    const timer = window.setTimeout(() => {
      listDrivers({ q: q.trim(), status: "approved", limit: 8 })
        .then((rows) => setMatches(rows.filter((row) => !row.is_test && row.country_code === country)))
        .catch(() => setMatches([]));
    }, 300);
    return () => window.clearTimeout(timer);
  }, [q, country]);

  const run = async () => {
    if (!chosen) return;
    setBusy(true);
    setError(null);
    try {
      const value = await runFounderInitial(chosen.driver_id);
      onDone(value, `تمّ الترقيمُ الأوّليّ: ${n(value.taken)} مؤسِّساً، والأوّلُ #1.`);
    } catch (caught) {
      setError(failed(caught, "تعذّر الترقيم"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="الترقيمُ الأوّليّ" onClose={onClose}>
      <Field label="الكابتنُ رقم 1 — ابحث بالاسم" value={q} maxLength={80} onChange={(event) => setQ(event.target.value)} />
      <ul className="ad-fd-pick">
        {matches.map((row) => (
          <li key={row.driver_id}>
            <button type="button" className={chosen?.driver_id === row.driver_id ? "on" : ""} onClick={() => setChosen(row)}>
              {row.name}
              <span className="ad-mk-sub">{row.country_code}</span>
            </button>
          </li>
        ))}
      </ul>
      {chosen ? <p className="ad-box-hint">#1: {chosen.name} — ثمّ البقيّةُ بترتيب تاريخ التسجيل.</p> : null}
      <ErrorNote message={error} />
      <div className="ad-modal-actions">
        <Button variant="ghost" onClick={onClose} disabled={busy}>
          إلغاء
        </Button>
        <Button disabled={!chosen || busy} onClick={() => void run()}>
          رقّم الآن
        </Button>
      </div>
    </Modal>
  );
}

/** **لمسةٌ على مؤسِّس** — فوق · تحت · إلى الموضع N · إزالة. كلُّها للمالك، والخادمُ يرقّم ويدقّق. */
function FounderActions({
  row,
  total,
  onClose,
  onDone,
}: {
  row: FounderRow;
  /** عددُ دولته إن عُرف — يُطفئ «تحت» للأخير */
  total: number | null;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const [position, setPosition] = useState(String(row.number));
  const [removing, setRemoving] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (work: () => Promise<unknown>, message: string) => {
    setBusy(true);
    setError(null);
    try {
      await work();
      onDone(message);
    } catch (caught) {
      setError(failed(caught, "تعذّر التغيير"));
    } finally {
      setBusy(false);
    }
  };
  const moveTo = (target: number) => run(() => moveFounder(row.driver_id, target), `نُقل ${row.name} إلى الموضع #${n(target)}.`);
  const wanted = Number(position);

  return (
    <Modal title={`${row.country_code} #${n(row.number)} — ${row.name}`} onClose={onClose}>
      <div className="ad-modal-actions">
        <Button variant="secondary" disabled={busy || row.number <= 1} onClick={() => void moveTo(row.number - 1)} data-testid="founder-up">
          ↑ فوق
        </Button>
        <Button
          variant="secondary"
          disabled={busy || (total !== null && row.number >= total)}
          onClick={() => void moveTo(row.number + 1)}
          data-testid="founder-down"
        >
          ↓ تحت
        </Button>
      </div>
      <div className="ad-fd-filters mt-16">
        <Field label="إلى الموضع" value={position} inputMode="numeric" dir="ltr" onChange={(event) => setPosition(event.target.value.replace(/[^0-9]/g, ""))} />
        <Button size="sm" disabled={busy || !wanted || wanted < 1 || wanted === row.number} onClick={() => void moveTo(wanted)}>
          انقل
        </Button>
      </div>
      {removing ? (
        <div className="mt-16">
          <Field label="سببُ الإزالة" value={reason} maxLength={300} onChange={(event) => setReason(event.target.value)} />
          <p className="ad-box-hint">يُزال من المؤسّسين وحدَهم — الكابتنُ وحسابُه لا يُمسّان، ومن بعده يصعد موضعاً.</p>
          <Button
            variant="danger"
            disabled={busy || reason.trim().length < 3}
            onClick={() => void run(() => removeFounder(row.driver_id, reason.trim()), `أُزيل ${row.name} من المؤسّسين.`)}
          >
            أزِل من المؤسّسين
          </Button>
        </div>
      ) : (
        <Button variant="ghost" className="mt-16" disabled={busy} onClick={() => setRemoving(true)}>
          إزالة من المؤسّسين…
        </Button>
      )}
      <ErrorNote message={error} />
      <div className="ad-modal-actions">
        <Button variant="ghost" onClick={onClose} disabled={busy}>
          إغلاق
        </Button>
      </div>
    </Modal>
  );
}

/** **إضافةُ كابتنٍ معتمدٍ** من دولة الرأس في موضعٍ يختاره المالك (فارغ = آخرَها). */
function AddFounder({ country, onClose, onDone }: { country: CountryCode; onClose: () => void; onDone: (message: string) => void }) {
  const [q, setQ] = useState("");
  const [matches, setMatches] = useState<FounderCandidate[]>([]);
  const [chosen, setChosen] = useState<FounderCandidate | null>(null);
  const [position, setPosition] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (q.trim().length < 2) {
      setMatches([]);
      return;
    }
    const timer = window.setTimeout(() => {
      listFounderCandidates(country, q.trim())
        .then(setMatches)
        .catch(() => setMatches([]));
    }, 300);
    return () => window.clearTimeout(timer);
  }, [q, country]);

  const run = async () => {
    if (!chosen) return;
    setBusy(true);
    setError(null);
    try {
      const rows = await addFounder({ driver_id: chosen.driver_id, position: position ? Number(position) : null, reason: reason.trim() || null });
      const mine = rows.find((row) => row.driver_id === chosen.driver_id);
      onDone(`أُضيف ${chosen.name} مؤسِّساً${mine ? ` برقم #${n(mine.number)}` : ""}.`);
    } catch (caught) {
      setError(failed(caught, "تعذّرت الإضافة"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={`إضافةُ مؤسِّسٍ في ${country}`} onClose={onClose}>
      <Field label="الكابتنُ المعتمد — ابحث بالاسم أو الهاتف" value={q} maxLength={80} onChange={(event) => setQ(event.target.value)} />
      <ul className="ad-fd-pick">
        {matches.map((row) => (
          <li key={row.driver_id}>
            <button type="button" className={chosen?.driver_id === row.driver_id ? "on" : ""} onClick={() => setChosen(row)}>
              {row.name}
              <span className="ad-mk-sub">{row.city ?? "—"}</span>
            </button>
          </li>
        ))}
      </ul>
      <Field
        label="في الموضع (فارغ = آخرَ الدولة)"
        value={position}
        inputMode="numeric"
        dir="ltr"
        onChange={(event) => setPosition(event.target.value.replace(/[^0-9]/g, ""))}
      />
      <Field label="السبب (اختياريّ)" value={reason} maxLength={300} onChange={(event) => setReason(event.target.value)} />
      <p className="ad-box-hint">قرارُك فلا يحدّه أقصى العدد ولا تاريخُ النهاية — ومن عند موضعه ينزل موضعاً.</p>
      <ErrorNote message={error} />
      <div className="ad-modal-actions">
        <Button variant="ghost" onClick={onClose} disabled={busy}>
          إلغاء
        </Button>
        <Button disabled={!chosen || busy} onClick={() => void run()}>
          أضِف
        </Button>
      </div>
    </Modal>
  );
}
