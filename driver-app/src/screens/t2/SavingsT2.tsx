/** **«حصّالة الكابتن»** (أمرُ المالك ٢٠٢٦-١٢-٠٨ الخامس — SPEC §١٤٦).
 *
 * **المالُ في محفظته ويفكّه متى شاء** — والشاشةُ تعرض ما تقوله الخلفيّة حرفاً (الحرُّ والمجمَّدُ وما عليه والتقدّمُ والباقي): لا حسابَ مالٍ هنا (§١٤).
 * أهدافٌ بشريط تقدّم · تجميدٌ وفكٌّ بمفتاح ضغطة · اقتراحٌ بعد الرحلة يطفئه · سلسلةٌ وشارة · بطاقةُ الأسبوع · احتفالٌ وبطاقةُ حالة عند بلوغ الهدف ·
 * تذكيراتُ الزيت والفحص والترخيص.
 */
import { Capacitor } from "@capacitor/core";
import { Share } from "@capacitor/share";
import { useCallback, useEffect, useState } from "react";

import { ApiError } from "@/api/client";
import {
  addCarReminder,
  archiveSavingsGoal,
  createSavingsGoal,
  doneCarReminder,
  freezeSavings,
  getMySavings,
  markSavingsSuggestionSeen,
  releaseSavings,
  setSavingsSuggestOff,
} from "@/api/endpoints";
import type { MySavings, SavingsBadge, SavingsGoal, SavingsReminderKind } from "@/api/types";
import { SAVINGS_REMINDER_KINDS } from "@/api/types";
import { useGoBack } from "@/lib/back";
import { pngBlob } from "@/lib/founder-art";
import { tr } from "@/lib/i18n";
import { CURRENCY_LABEL } from "@/lib/rideFormat";
import { drawGoalCard, drawWeekCard } from "@/lib/savings-art";
import { DISPLAY_LOCALE, digits, formatAmount } from "@/lib/utils";
import { Celebrate, DateField, Icon } from "@/taxo2";

import "./fields.css";
import "./money.css";
import "./payrequest.css";
import "./savings.css";
import "./account.css";

const DOWNLOAD_URL = "https://taxo.tajora.ly/download";
/** أيقوناتُ الهدف — من مقتطَع الخطّ وحدَه */
const GOAL_ICONS = ["flag", "directions_car", "home", "school", "smartphone", "favorite", "trophy", "account_balance_wallet"] as const;
const BADGE_LABEL: Record<SavingsBadge, string> = {
  bronze: tr("برونزيّة"),
  silver: tr("فضّيّة"),
  gold: tr("ذهبيّة"),
};
const REMINDER_LABEL: Record<SavingsReminderKind, string> = {
  oil: tr("تغيير الزيت"),
  inspection: tr("الفحص الدوري"),
  license: tr("تجديد الترخيص"),
};

function newKey(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

function iconOf(name: string): string {
  return (GOAL_ICONS as readonly string[]).includes(name) ? name : "flag";
}

function dateText(iso: string): string {
  return digits(new Date(`${iso}T12:00:00`).toLocaleDateString(DISPLAY_LOCALE, { month: "long", day: "numeric", year: "numeric" }));
}

async function share(canvas: HTMLCanvasElement, name: string, text: string, onShown: (url: string) => void) {
  const blob = await pngBlob(canvas);
  const file = new File([blob], name, { type: "image/png" });
  const nav = navigator as Navigator & { canShare?: (data: { files: File[] }) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text: `${text}\n${DOWNLOAD_URL}` });
      return;
    } catch {
      // أُغلقت الورقة — تُعرض الصورة
    }
  }
  onShown(URL.createObjectURL(blob));
  if (Capacitor.isPluginAvailable("Share")) {
    await Share.share({ text, url: DOWNLOAD_URL, dialogTitle: tr("شارك") }).catch(() => undefined);
  }
}

type Sheet = { kind: "freeze" | "release"; goal: SavingsGoal } | { kind: "new" } | { kind: "reminder" } | null;

export function SavingsScreen() {
  const goBack = useGoBack("/account");
  const [data, setData] = useState<MySavings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [amount, setAmount] = useState("");
  const [name, setName] = useState("");
  const [icon, setIcon] = useState<string>("flag");
  const [target, setTarget] = useState("");
  const [kind, setKind] = useState<SavingsReminderKind>("oil");
  const [due, setDue] = useState("");
  const [key, setKey] = useState(newKey);
  const [busy, setBusy] = useState(false);
  const [reached, setReached] = useState<SavingsGoal | null>(null);
  const [shown, setShown] = useState<string | null>(null);

  const load = useCallback(async () => {
    setData(await getMySavings());
  }, []);

  useEffect(() => {
    load().catch((caught) => setError(caught instanceof ApiError ? caught.message : tr("تعذّر التحميل — أعد المحاولة")));
  }, [load]);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      setSheet(null);
      setAmount("");
      setKey(newKey());
      await load();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr("تعذّر الحفظ — أعد المحاولة"));
    } finally {
      setBusy(false);
    }
  };

  if (data === null) {
    return (
      <div className="t2 t2-clq-page scr">
        <div className="t2-head">
          <button type="button" className="t2-back" aria-label={tr("رجوع")} onClick={goBack}>
            <Icon name="arrow_forward" />
          </button>
          <h1 className="t2-title">{tr("حصّالتي")}</h1>
        </div>
        {error ? <p className="t2-note danger">{error}</p> : <span className="t2-ax-spin" role="status" aria-label={tr("جارٍ التحميل")} />}
      </div>
    );
  }

  const label = CURRENCY_LABEL[data.currency];
  const money = (value: string) => `${formatAmount(value, data.currency)} ${label}`;
  const canFreeze = data.enabled;

  return (
    <div className="t2 t2-clq-page t2-sv scr">
      <div className="t2-head">
        <button type="button" className="t2-back" aria-label={tr("رجوع")} onClick={() => (sheet ? setSheet(null) : goBack())}>
          <Icon name="arrow_forward" />
        </button>
        <h1 className="t2-title">{tr("حصّالتي")}</h1>
      </div>

      <section className="t2-sv-hero" data-testid="savings-hero">
        <span className="t2-sv-hero-label">
          <Icon name="lock" /> {tr("المجمّد في حصّالتك")}
        </span>
        <span className="t2-sv-hero-num" dir="ltr">
          {formatAmount(data.frozen, data.currency)}
        </span>
        <span className="t2-sv-hero-cur">{label}</span>
        <p className="t2-sv-reassure">{tr("المبلغ المجمّد في محفظتك، وتقدر تفكّه بأي وقت")}</p>
        <div className="t2-sv-hero-row">
          <span>
            {tr("الحرّ للتجميد")} <b dir="ltr">{formatAmount(data.free, data.currency)}</b>
          </span>
          {data.owes ? (
            <span className="t2-sv-owed">
              {tr("عليك")} <b dir="ltr">{formatAmount(data.owed, data.currency)}</b>
            </span>
          ) : null}
        </div>
        {data.owes ? <p className="t2-sv-note">{tr("يُجمَّد ممّا يبقى بعد ما عليك — والمستحقُّ يبقى كما هو.")}</p> : null}
      </section>

      {!data.enabled ? <p className="t2-note">{tr("الحصّالة غير مفعّلة في دولتك الآن — ما جمّدتَه سابقاً تفكّه متى شئت.")}</p> : null}
      {error ? <p className="t2-note danger">{error}</p> : null}

      {data.suggestion && !sheet ? (
        <div className="t2-sv-suggest" data-testid="savings-suggestion">
          <Icon name="flag" />
          <span>{tr("أحسنت! جمّد {0} من هذه الرحلة لهدفك؟", { 0: money(data.suggestion.amount) })}</span>
          <div className="t2-sv-suggest-acts">
            <button
              type="button"
              className="t2-sv-chip on"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  const tip = data.suggestion!;
                  const moved = await freezeSavings(tip.goal_id, tip.amount, key);
                  await markSavingsSuggestionSeen(tip.rides);
                  if (moved.achieved_now) setReached(moved.goal);
                })
              }
            >
              {tr("جمّد")}
            </button>
            <button type="button" className="t2-sv-chip" onClick={() => void run(() => markSavingsSuggestionSeen(data.suggestion!.rides))}>
              {tr("ليس الآن")}
            </button>
          </div>
        </div>
      ) : null}

      <div className="t2-sv-stats">
        <div className="t2-sv-stat">
          <Icon name="local_fire_department" fill />
          <b>{digits(String(data.streak_weeks))}</b>
          <span>{tr("أسبوع متتالي")}</span>
        </div>
        <div className={data.badge ? `t2-sv-stat badge ${data.badge}` : "t2-sv-stat"}>
          <Icon name="workspace_premium" fill />
          <b>{data.badge ? BADGE_LABEL[data.badge] : "—"}</b>
          <span>{tr("شارتي")}</span>
        </div>
        <button
          type="button"
          className="t2-sv-stat"
          onClick={() =>
            void drawWeekCard(formatAmount(data.week_saved, data.currency), label, data.streak_weeks).then((canvas) =>
              share(canvas, "taxo-savings-week.png", tr("حصّالتي هذا الأسبوع في TAXO"), setShown),
            )
          }
        >
          <Icon name="share" />
          <b dir="ltr">{formatAmount(data.week_saved, data.currency)}</b>
          <span>{tr("بطاقة الأسبوع")}</span>
        </button>
      </div>

      <h2 className="t2-sv-h">{tr("أهدافي")}</h2>
      {data.goals.length === 0 ? <p className="t2-fld-hint">{tr("لا أهداف بعد — أضف هدفك الأول: إطارات، صيانة، أو أي شيء تحلم به.")}</p> : null}
      <ul className="t2-sv-goals">
        {data.goals.map((goal) => (
          <li key={goal.id} className={goal.achieved_at ? "t2-sv-goal done" : "t2-sv-goal"}>
            <div className="t2-sv-goal-top">
              <span className="t2-ax-tile" aria-hidden="true">
                <Icon name={iconOf(goal.icon)} />
              </span>
              <span className="t2-sv-goal-name">{goal.name}</span>
              <span className="t2-sv-goal-pct" dir="ltr">
                {digits(String(goal.progress))}%
              </span>
            </div>
            <div className="t2-sv-bar" role="progressbar" aria-valuenow={goal.progress} aria-valuemin={0} aria-valuemax={100}>
              <span style={{ width: `${goal.progress}%` }} />
            </div>
            <div className="t2-sv-goal-sub">
              <span>
                {money(goal.saved)} / {money(goal.target_amount)}
              </span>
              {goal.achieved_at ? <span className="ok">{tr("تحقّق 🏆")}</span> : <span>{tr("باقي {0}", { 0: money(goal.remaining) })}</span>}
            </div>
            <div className="t2-sv-goal-acts">
              <button type="button" className="t2-sv-chip on" disabled={!canFreeze} onClick={() => setSheet({ kind: "freeze", goal })}>
                <Icon name="lock" /> {tr("جمّد")}
              </button>
              <button type="button" className="t2-sv-chip" disabled={!goal.held} onClick={() => setSheet({ kind: "release", goal })}>
                <Icon name="account_balance_wallet" /> {tr("فكّ")}
              </button>
              {goal.achieved_at ? (
                <button
                  type="button"
                  className="t2-sv-chip"
                  onClick={() =>
                    void drawGoalCard(goal.name, formatAmount(goal.target_amount, data.currency), label).then((canvas) =>
                      share(canvas, "taxo-goal.png", tr("حقّقت هدفي مع TAXO 🏆"), setShown),
                    )
                  }
                >
                  <Icon name="share" /> {tr("حالة واتساب")}
                </button>
              ) : null}
              <button
                type="button"
                className="t2-sv-chip ghost"
                aria-label={tr("أرشفة الهدف")}
                onClick={() => void run(async () => void (await archiveSavingsGoal(goal.id, key)))}
              >
                <Icon name="delete" />
              </button>
            </div>
          </li>
        ))}
      </ul>
      {canFreeze && (data.max_goals === null || data.goals.length < data.max_goals) ? (
        <button type="button" className="t2-clq-cta t2-pr-gap" onClick={() => setSheet({ kind: "new" })}>
          <Icon name="add" /> {tr("هدف جديد")}
        </button>
      ) : null}

      <h2 className="t2-sv-h">{tr("تذكيرات السيارة")}</h2>
      <ul className="t2-sv-rem">
        {data.reminders.map((row) => (
          <li key={row.id}>
            <Icon name="event" />
            <span className="t2-sv-rem-main">
              <b>{REMINDER_LABEL[row.kind]}</b>
              <span>{dateText(row.due_on)}</span>
            </span>
            <button type="button" className="t2-sv-chip" onClick={() => void run(async () => void (await doneCarReminder(row.id)))}>
              <Icon name="check" /> {tr("تمّ")}
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="t2-sv-chip wide" onClick={() => setSheet({ kind: "reminder" })}>
        <Icon name="add" /> {tr("أضف تذكيراً: زيت · فحص · ترخيص")}
      </button>

      <label className="t2-sv-toggle">
        <input
          type="checkbox"
          checked={!data.suggest_off}
          onChange={(event) => void run(async () => void (await setSavingsSuggestOff(!event.target.checked)))}
        />
        <span>{tr("اقترح عليّ التجميد بعد الرحلات")}</span>
      </label>

      {sheet ? (
        <div className="t2-sv-sheet" role="dialog" aria-label={tr("الحصّالة")}>
          {sheet.kind === "freeze" || sheet.kind === "release" ? (
            <>
              <h3>{sheet.kind === "freeze" ? tr("جمّد في «{0}»", { 0: sheet.goal.name }) : tr("فكّ من «{0}»", { 0: sheet.goal.name })}</h3>
              <label className="t2-fld-label" htmlFor="savings-amount">
                {tr("المبلغ")} ({label})
              </label>
              <input
                id="savings-amount"
                className="t2-fld"
                dir="ltr"
                inputMode="decimal"
                value={amount}
                onChange={(event) => setAmount(event.target.value.replace(/[^0-9.]/g, ""))}
              />
              <p className="t2-fld-hint">
                {sheet.kind === "freeze"
                  ? tr("الحرّ للتجميد {0}", { 0: money(data.free) })
                  : tr("في الهدف {0} — اتركه فارغاً لفكّه كلّه", { 0: money(sheet.goal.saved) })}
              </p>
              <button
                type="button"
                className="t2-clq-cta t2-pr-gap"
                disabled={busy || (sheet.kind === "freeze" && !amount)}
                aria-busy={busy}
                onClick={() =>
                  void run(async () => {
                    if (sheet.kind === "freeze") {
                      const moved = await freezeSavings(sheet.goal.id, amount, key);
                      if (moved.achieved_now) setReached(moved.goal);
                    } else {
                      await releaseSavings(sheet.goal.id, amount || null, key);
                    }
                  })
                }
              >
                {sheet.kind === "freeze" ? tr("جمّد الآن") : tr("فكّ الآن")}
              </button>
            </>
          ) : sheet.kind === "new" ? (
            <>
              <h3>{tr("هدف جديد")}</h3>
              <label className="t2-fld-label" htmlFor="savings-name">
                {tr("اسم الهدف")}
              </label>
              <input id="savings-name" className="t2-fld" maxLength={60} value={name} onChange={(event) => setName(event.target.value)} />
              <div className="t2-sv-icons" role="radiogroup" aria-label={tr("أيقونة")}>
                {GOAL_ICONS.map((option) => (
                  <button
                    key={option}
                    type="button"
                    role="radio"
                    aria-checked={icon === option}
                    className={icon === option ? "t2-sv-icon on" : "t2-sv-icon"}
                    onClick={() => setIcon(option)}
                  >
                    <Icon name={option} />
                  </button>
                ))}
              </div>
              <label className="t2-fld-label" htmlFor="savings-target">
                {tr("المبلغ المستهدف")} ({label})
              </label>
              <input
                id="savings-target"
                className="t2-fld"
                dir="ltr"
                inputMode="decimal"
                value={target}
                onChange={(event) => setTarget(event.target.value.replace(/[^0-9.]/g, ""))}
              />
              <button
                type="button"
                className="t2-clq-cta t2-pr-gap"
                disabled={busy || !name.trim() || !target}
                onClick={() =>
                  void run(async () => {
                    await createSavingsGoal({ name: name.trim(), icon, target_amount: target });
                    setName("");
                    setTarget("");
                  })
                }
              >
                {tr("أضف الهدف")}
              </button>
            </>
          ) : (
            <>
              <h3>{tr("تذكير جديد")}</h3>
              <div className="t2-sv-icons" role="radiogroup" aria-label={tr("النوع")}>
                {SAVINGS_REMINDER_KINDS.map((option) => (
                  <button
                    key={option}
                    type="button"
                    role="radio"
                    aria-checked={kind === option}
                    className={kind === option ? "t2-sv-chip on" : "t2-sv-chip"}
                    onClick={() => setKind(option)}
                  >
                    {REMINDER_LABEL[option]}
                  </button>
                ))}
              </div>
              <DateField label={tr("الموعد")} value={due} onChange={setDue} />
              <button
                type="button"
                className="t2-clq-cta t2-pr-gap"
                disabled={busy || !due}
                onClick={() => void run(async () => void (await addCarReminder({ kind, due_on: due })))}
              >
                {tr("احفظ التذكير")}
              </button>
            </>
          )}
          <button type="button" className="t2-sv-chip ghost wide" onClick={() => setSheet(null)}>
            {tr("إلغاء")}
          </button>
        </div>
      ) : null}

      {reached ? (
        <div className="t2-sv-reached" role="dialog" aria-label={tr("حقّقت هدفك")} data-testid="savings-reached">
          <Celebrate />
          <Icon name="trophy" fill />
          <h3>{tr("مبروك! حقّقت هدفك")}</h3>
          <p>{reached.name}</p>
          <button
            type="button"
            className="t2-clq-cta"
            onClick={() =>
              void drawGoalCard(reached.name, formatAmount(reached.target_amount, data.currency), label).then((canvas) =>
                share(canvas, "taxo-goal.png", tr("حقّقت هدفي مع TAXO 🏆"), setShown),
              )
            }
          >
            <Icon name="share" /> {tr("شارك في حالة واتساب")}
          </button>
          <button type="button" className="t2-sv-chip ghost wide" onClick={() => setReached(null)}>
            {tr("إغلاق")}
          </button>
        </div>
      ) : null}

      {shown ? (
        <div className="t2-fd-shown" role="dialog" aria-label={tr("الصورة")} onClick={() => setShown(null)}>
          <img src={shown} alt="" />
          <span>{tr("احفظ الصورة بلقطة شاشة، ثم شاركها في حالة واتساب.")}</span>
        </div>
      ) : null}
    </div>
  );
}
