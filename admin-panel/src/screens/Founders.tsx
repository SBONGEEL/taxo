/** **«الكباتن المؤسِّسون»** (أمرُ المالك ٢٠٢٦-١٢-٠٨ الثالث/أ/١٤ — SPEC §١٤٤).
 *
 * القائمةُ بأرقامها ومرشِّحاتها وتصديرُها، وسفراءُ الأسابيع الماضية — **لكلِّ قارئ**. **والإعداداتُ (الحدُّ وتاريخُ النهاية) والترقيمُ الأوّليُّ
 * وتصحيحُ الرقم للمالك وحده**، وكلُّها مدقَّقةٌ في الخادم. **ولا مالَ هنا ولا اشتراك.**
 */
import { useEffect, useState } from "react";

import { ApiError } from "@/api/client";
import {
  fixFounderNumber,
  getFounderSettings,
  listDrivers,
  listFounderAmbassadors,
  listFounders,
  runFounderInitial,
  saveFounderSettings,
} from "@/api/endpoints";
import type { AdminDriverRow, FounderAmbassadorRow, FounderRow, FounderSettings } from "@/api/types";
import { Shell } from "@/components/Shell";
import { Button } from "@/components/ui/Button";
import { DateInput, Field, Select } from "@/components/ui/Field";
import { ErrorNote, Spinner, SuccessNote } from "@/components/ui/Feedback";
import { Modal } from "@/components/ui/Modal";
import { useCountry } from "@/lib/country";
import { day } from "@/lib/format";
import { useSession } from "@/lib/session";
import { digits } from "@/lib/utils";

const n = (value: number) => digits(String(value));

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
  const { user } = useSession();
  const isOwner = Boolean(user?.roles?.includes("owner"));
  const [rows, setRows] = useState<FounderRow[] | null>(null);
  const [settings, setSettings] = useState<FounderSettings | null>(null);
  const [ambassadors, setAmbassadors] = useState<FounderAmbassadorRow[]>([]);
  const [q, setQ] = useState("");
  const [scope, setScope] = useState<"country" | "all">("country");
  const [wall, setWall] = useState<"" | "yes" | "no">("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [fixing, setFixing] = useState<FounderRow | null>(null);

  const load = () => {
    listFounders({ country: scope === "country" ? country : undefined, q: q.trim() || undefined, wall: wall === "" ? undefined : wall === "yes" })
      .then(setRows)
      .catch((caught) => setError(caught instanceof ApiError ? caught.message : "تعذّر التحميل"));
  };
  useEffect(() => {
    const timer = window.setTimeout(load, 250);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [country, q, scope, wall]);
  useEffect(() => {
    getFounderSettings().then(setSettings).catch(() => undefined);
    listFounderAmbassadors().then(setAmbassadors).catch(() => undefined);
  }, []);

  return (
    <Shell title="الكباتن المؤسِّسون" subtitle="رقمٌ دائمٌ لكلِّ مؤسِّس يُعطى لحظةَ الاعتماد ولا يُعاد — بلا مالٍ ولا اشتراك">
      <ErrorNote message={error} />
      <SuccessNote message={done} />
      {settings ? (
        <FounderSettingsCard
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
            <option value="country">دولةُ الرأس</option>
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
        </div>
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
                  {isOwner ? <th /> : null}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.driver_id}>
                    <td className="ad-fd-num">#{n(row.number)}</td>
                    <td>
                      {row.name}
                      <span className="ad-mk-sub">{row.country_code}</span>
                    </td>
                    <td>{row.city ?? "—"}</td>
                    <td>{day(row.founded_at)}</td>
                    <td>{row.wall_opt_in ? "ظاهر" : "مخفيّ"}</td>
                    {isOwner ? (
                      <td>
                        <Button size="sm" variant="ghost" onClick={() => setFixing(row)}>
                          تصحيح الرقم
                        </Button>
                      </td>
                    ) : null}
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

      {fixing ? (
        <FixNumber
          row={fixing}
          onClose={() => setFixing(null)}
          onDone={(message) => {
            setFixing(null);
            setDone(message);
            load();
          }}
        />
      ) : null}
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

  const save = async () => {
    setBusy(true);
    onError(null);
    try {
      const value = await saveFounderSettings({ max_founders: max.trim() ? Number(max) : null, ends_on: ends });
      onSaved(value, "حُفظت إعداداتُ المؤسِّسين.");
    } catch (caught) {
      onError(caught instanceof ApiError ? caught.message : "تعذّر الحفظ");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card mt-16 p-16">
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
          <dd>#{n(settings.next_number)}</dd>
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
              label="أقصى عددٍ للمؤسِّسين (فارغ = بلا حدّ)"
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
                <strong>الترقيمُ الأوّليّ</strong> — كلُّ معتمدٍ حقيقيٍّ اليوم بترتيب تسجيله، والأوّلُ من تختاره. مرّةً واحدة، ولكلِّ رقمٍ قيدُ تدقيق.
              </p>
              <Button size="sm" variant="secondary" onClick={() => setPicker(true)}>
                ابدأ الترقيم الأوّليّ
              </Button>
            </div>
          ) : null}
        </>
      ) : (
        <p className="ad-box-hint mt-16">الإعداداتُ والترقيمُ وتصحيحُ الأرقام للمالك وحده.</p>
      )}
      {picker ? (
        <InitialPicker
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

function InitialPicker({ onClose, onDone }: { onClose: () => void; onDone: (value: FounderSettings, message: string) => void }) {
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
        .then((rows) => setMatches(rows.filter((row) => !row.is_test)))
        .catch(() => setMatches([]));
    }, 300);
    return () => window.clearTimeout(timer);
  }, [q]);

  const run = async () => {
    if (!chosen) return;
    setBusy(true);
    setError(null);
    try {
      const value = await runFounderInitial(chosen.driver_id);
      onDone(value, `تمّ الترقيمُ الأوّليّ: ${n(value.taken)} مؤسِّساً، والأوّلُ #1.`);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذّر الترقيم");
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

function FixNumber({ row, onClose, onDone }: { row: FounderRow; onClose: () => void; onDone: (message: string) => void }) {
  const [number, setNumber] = useState(String(row.number));
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      const out = await fixFounderNumber(row.driver_id, Number(number), reason.trim());
      onDone(`صار الرقمُ #${n(out.number)} — والقديمُ #${n(row.number)} لا يُعاد.`);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذّر التصحيح");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal title={`تصحيح رقم ${row.name}`} onClose={onClose}>
      <p className="ad-box-hint">لحالةٍ استثنائيّةٍ وحدَها. الرقمُ القديمُ يتقاعد ولا يُعطى لأحدٍ بعده، والتصحيحُ يُدقَّق.</p>
      <Field label="الرقمُ الجديد" value={number} inputMode="numeric" dir="ltr" onChange={(event) => setNumber(event.target.value.replace(/[^0-9]/g, ""))} />
      <Field label="السبب" value={reason} maxLength={300} onChange={(event) => setReason(event.target.value)} />
      <ErrorNote message={error} />
      <div className="ad-modal-actions">
        <Button variant="ghost" onClick={onClose} disabled={busy}>
          إلغاء
        </Button>
        <Button disabled={busy || !number || Number(number) < 1 || reason.trim().length < 3} onClick={() => void run()}>
          صحّح
        </Button>
      </div>
    </Modal>
  );
}
