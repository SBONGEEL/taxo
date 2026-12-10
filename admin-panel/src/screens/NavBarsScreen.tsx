/** **أزرارُ الشريط العائم** (أمرُ المالك ٢٠٢٦-١٢-١٠، البند ٧) — لكلِّ تطبيقٍ (الراكب · الكابتن · المشرف) في الدولة المختارة أعلى اللوحة.
 *
 * يُضاف زرٌّ ويُستبدل ويُحذف ويُرتّب، **من وجهاتٍ ثابتةٍ وحدَها** (شاشاتٌ حقيقيّةٌ لكلٍّ أيقونتُها واسمُها وأثرُ نقرها) — لا روابطَ حرّة.
 * **والرئيسيّةُ في الوسط دائماً** تعود إليه بعد كلِّ تعديل، **والعددُ ٣ أو ٥**، والخادمُ يفرض الشروطَ نفسَها (`services/nav_bars.py`).
 * **والمعاينةُ هي الشريطُ نفسُه** (`taxo2/FloatBar`) — ما يُرى هنا يُرى في التطبيق. **وكلُّ حفظٍ في سجلّ التدقيق** (من، ومتى، وماذا)،
 * **ويصل التطبيقاتِ في فتحتها التالية** كبقيّة الإعدادات الحيّة، والنسخُ القديمةُ تبقى على شريطها الافتراضيّ.
 */

import { useCallback, useEffect, useMemo, useState } from "react";

import { ApiError } from "@/api/client";
import { getNavBars, saveNavBar } from "@/api/endpoints";
import type { NavBarApp, NavBarAppRow, NavBars, NavDestination } from "@/api/types";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Shell } from "@/components/Shell";
import { useCountry } from "@/lib/country";
import { moment } from "@/lib/format";
import { Icon } from "@/taxo2";
import { FloatBar } from "@/taxo2/FloatBar";

const APP_LABEL: Record<NavBarApp, string> = {
  rider: "الراكب",
  captain: "الكابتن",
  supervisor: "المشرف",
};

/** أثرُ النقر لكلِّ وجهة — كما في التطبيق (`lib/nav-bar.ts` في كلٍّ منها)، للمعاينة وحدَها */
const FX: Record<string, string> = {
  home: "home",
  rides: "route",
  wallet: "wallet",
  offers: "tag",
  account: "person",
  loyalty: "star",
  notifications: "bell",
  places: "pin",
  referrals: "group",
  support: "help",
  earnings: "cash",
  missions: "medal",
  subscription: "card",
  garage: "route",
  drivers: "idcard",
  alerts: "bell",
  trips: "pin",
  menu: "menu",
  riders: "group",
  emergencies: "bell",
  rides_log: "route",
  numbers: "chart",
};

/** **الرئيسيّةُ إلى الوسط** بعد كلِّ تعديل — حين يكون العددُ فرديّاً */
function centreHome(items: string[]): string[] {
  if (!items.includes("home") || items.length % 2 === 0) return items;
  const rest = items.filter((k) => k !== "home");
  const mid = Math.floor(items.length / 2);
  return [...rest.slice(0, mid), "home", ...rest.slice(mid)];
}

function message(caught: unknown, fallback: string): string {
  return caught instanceof ApiError ? caught.message : fallback;
}

export function NavBarsScreen() {
  const { country } = useCountry();
  const [data, setData] = useState<NavBars | null>(null);
  const [app, setApp] = useState<NavBarApp>("rider");
  const [draft, setDraft] = useState<string[]>([]);
  const [active, setActive] = useState(2);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const row: NavBarAppRow | undefined = data?.apps.find((a) => a.app === app);
  const dests = useMemo(() => new Map((row?.destinations ?? []).map((d) => [d.key, d])), [row]);

  const load = useCallback(() => {
    setError(null);
    getNavBars(country)
      .then(setData)
      .catch((caught) => setError(message(caught, "تعذّر جلبُ الأزرار")));
  }, [country]);

  useEffect(load, [load]);
  useEffect(() => {
    setDraft(row?.items ?? []);
    setActive(Math.floor((row?.items.length ?? 5) / 2));
  }, [row]);

  const min = data?.min_items ?? 3;
  const max = data?.max_items ?? 5;
  const valid = draft.length >= min && draft.length <= max && draft.length % 2 === 1 && draft[Math.floor(draft.length / 2)] === "home";
  const dirty = JSON.stringify(draft) !== JSON.stringify(row?.items ?? []);
  const unused = (row?.destinations ?? []).filter((d) => !draft.includes(d.key));

  const edit = (next: string[]) => {
    setNotice(null);
    setDraft(centreHome(next));
  };
  const move = (from: number, to: number) => {
    const next = [...draft];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    edit(next);
  };

  const save = () => {
    setBusy(true);
    setError(null);
    saveNavBar(country, app, draft)
      .then((next) => {
        setData(next);
        setNotice(`حُفظ شريطُ ${APP_LABEL[app]} في ${country} — يصل التطبيقَ في فتحته التالية`);
      })
      .catch((caught) => setError(message(caught, "تعذّر الحفظ")))
      .finally(() => setBusy(false));
  };

  const preview = draft
    .map((key) => dests.get(key))
    .filter((d): d is NavDestination => Boolean(d))
    .map((d) => ({ key: d.key, label: d.label, icon: d.icon, fx: FX[d.key] ?? "home" }));
  const label = (key: string) => dests.get(key)?.label ?? key;
  const labelIn = (which: NavBarApp | null, key: string) =>
    data?.apps.find((a) => a.app === which)?.destinations.find((d) => d.key === key)?.label ?? key;

  return (
    <Shell title="أزرار الشريط العائم" subtitle={`لكلِّ تطبيقٍ أزرارُه في هذه الدولة: أضف وبدّل واحذف ورتّب من شاشات التطبيق الحقيقيّة وحدَها. الرئيسيّةُ في الوسط دائماً، والعددُ ${min} أو ${max}. الدولة: ${country} (من المبدّل أعلى اللوحة).`}>
      <div className="flex flex-col gap-16">
      {/* **داخل إطار اللوحة** (أمرُ المالك ١٠/١٢، البند ٢): كانت الشاشةُ تُرسم بلا `Shell` — بلا هوامشَ ولا قائمة، فالتصقت بالحوافّ وقُصّ ما فاض يساراً */}

      {error ? <p role="alert" className="rounded-12 border border-danger p-10 text-12 text-danger">{error}</p> : null}
      {notice ? <p className="rounded-12 border border-ok p-10 text-12 text-ok">{notice}</p> : null}

      <div role="radiogroup" aria-label="التطبيق" className="ad-seg flex gap-6">
        {(["rider", "captain", "supervisor"] as const).map((key) => (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={app === key}
            className={app === key ? "ad-seg-opt on" : "ad-seg-opt"}
            onClick={() => setApp(key)}
          >
            {APP_LABEL[key]}
          </button>
        ))}
      </div>

      <section className="rounded-16 border border-line bg-surface p-16">
        <div className="mb-10 flex flex-wrap items-center gap-10">
          <h2 className="flex-1 text-15 font-bold text-ink">المعاينة — شريطُ {APP_LABEL[app]} كما يراه</h2>
          {row?.is_default ? <Badge tone="muted">الافتراضيّ — لم يُحفظ شريطٌ بعد</Badge> : null}
          {row && !row.is_default && row.updated_at ? (
            <Badge tone="ok">
              آخرُ حفظ {moment(row.updated_at)}
              {row.updated_by ? ` · ${row.updated_by}` : ""}
            </Badge>
          ) : null}
        </div>
        <div className="ad-nb-preview" dir="rtl">
          {preview.length ? <FloatBar label={`معاينة شريط ${APP_LABEL[app]}`} items={preview} active={Math.min(active, preview.length - 1)} onPick={setActive} /> : null}
        </div>
        <p className="mt-8 text-11.5 text-muted">اضغط الأزرارَ في المعاينة لترى حركةَ كلٍّ منها وأثرَه — المعاينةُ لا تحفظ شيئاً.</p>
      </section>

      <section className="rounded-16 border border-line bg-surface p-16">
        <h2 className="mb-10 text-15 font-bold text-ink">الأزرارُ من اليمين</h2>
        <ol className="flex flex-col gap-8">
          {draft.map((key, index) => {
            const dest = dests.get(key);
            const home = key === "home";
            return (
              <li key={key} className="flex flex-wrap items-center gap-8 rounded-12 border border-line p-10">
                <span className="w-24 text-center text-13 font-bold text-muted">{index + 1}</span>
                <Icon name={dest?.icon ?? "menu"} />
                <span className="min-w-[96px] flex-1 text-13 text-ink">
                  {label(key)}
                  {home ? <span className="ms-6 text-11.5 text-muted">· في الوسط دائماً</span> : null}
                </span>
                {!home ? (
                  <>
                    <Button type="button" size="sm" variant="secondary" aria-label={`${label(key)} يميناً`} disabled={index === 0}
                      onClick={() => move(index, index - 1 === Math.floor(draft.length / 2) ? index - 2 : index - 1)}>
                      ▲
                    </Button>
                    <Button type="button" size="sm" variant="secondary" aria-label={`${label(key)} يساراً`} disabled={index === draft.length - 1}
                      onClick={() => move(index, index + 1 === Math.floor(draft.length / 2) ? index + 2 : index + 1)}>
                      ▼
                    </Button>
                    <label className="flex items-center gap-4 text-11.5 text-muted">
                      <span className="sr-only">استبدل {label(key)}</span>
                      <select
                        className="rounded-10 border border-line bg-surface px-8 py-6 text-12 text-ink"
                        value=""
                        onChange={(event) => {
                          const next = event.target.value;
                          if (next) edit(draft.map((k) => (k === key ? next : k)));
                        }}
                      >
                        <option value="">استبدال…</option>
                        {unused.map((d) => (
                          <option key={d.key} value={d.key}>
                            {d.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <Button type="button" size="sm" variant="secondary" disabled={dest?.required || draft.length <= min}
                      onClick={() => edit(draft.filter((k) => k !== key))}>
                      حذف
                    </Button>
                  </>
                ) : null}
              </li>
            );
          })}
        </ol>
        {draft.length < max ? (
          <label className="mt-10 flex flex-wrap items-center gap-8 text-12 text-muted">
            أضف زرّاً:
            <select
              className="rounded-10 border border-line bg-surface px-8 py-6 text-12 text-ink"
              value=""
              onChange={(event) => {
                const next = event.target.value;
                if (next) edit([...draft, next]);
              }}
            >
              <option value="">اختر شاشة…</option>
              {unused.map((d) => (
                <option key={d.key} value={d.key}>
                  {d.label}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {!valid ? (
          <p className="mt-10 text-12 text-danger" role="status">
            {draft.length % 2 === 0
              ? `العددُ ${draft.length} — أضف زرّاً أو احذف واحداً ليصير ${min} أو ${max} فتبقى الرئيسيّةُ في الوسط`
              : `العددُ ${min} أو ${max} والرئيسيّةُ في الوسط`}
            {app === "supervisor" && !draft.includes("menu") ? " · و«القائمة» لازمةٌ في تطبيق المشرف" : ""}
          </p>
        ) : null}
        <div className="mt-12 flex flex-wrap gap-8">
          <Button type="button" loading={busy} disabled={!dirty || !valid} onClick={save}>
            احفظ شريطَ {APP_LABEL[app]}
          </Button>
          <Button type="button" variant="secondary" disabled={!dirty} onClick={() => setDraft(row?.items ?? [])}>
            تراجع
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={!row || JSON.stringify(draft) === JSON.stringify(row.defaults)}
            onClick={() => row && setDraft(row.defaults)}
          >
            الافتراضيّ
          </Button>
        </div>
      </section>

      <section className="rounded-16 border border-line bg-surface p-16">
        <h2 className="mb-10 text-15 font-bold text-ink">سجلُّ التغييرات في {country}</h2>
        {data && data.history.length === 0 ? <p className="text-12 text-muted">لم يُغيَّر شريطٌ في هذه الدولة بعد.</p> : null}
        <ul className="flex flex-col gap-6">
          {(data?.history ?? []).map((change, index) => (
            <li key={`${change.at}-${index}`} className="rounded-10 border border-line p-8 text-12 text-ink">
              <b>{change.app ? APP_LABEL[change.app] : "—"}</b> · {moment(change.at)} · {change.by ?? "—"}
              <div className="mt-4 text-11.5 text-muted">
                {change.before.map((k) => labelIn(change.app, k)).join(" · ") || "—"} ← {change.after.map((k) => labelIn(change.app, k)).join(" · ")}
              </div>
            </li>
          ))}
        </ul>
      </section>
      </div>
    </Shell>
  );
}
