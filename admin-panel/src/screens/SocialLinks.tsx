/** **«تابعنا» — حساباتُ TAXO الرسميّة لكلِّ دولة** (أمرُ المالك ٢٠٢٦-١٢-١١، لوحةُ UU7a المعتمدة، SPEC §١٦٣).
 *
 * - **لكلِّ دولةٍ حساباتُها**: تبويبُ الدولة يعرض حساباتها وحدَها — إضافةٌ وتعديلٌ وإخفاءٌ وترتيب، ولكلِّ حسابٍ أين يظهر
 *   (الراكب · الكابتن · الموقع). **ودولةٌ بلا حسابٍ ظاهرٍ لا قسمَ «تابعنا» فيها** في التطبيقين ولا في موقعها.
 * - **الرابطُ يُفحص في الخادم**: `https` ونطاقُ منصّته وحدَه، **ولا واتساب** — روابطُ مجموعاته مرفوضةٌ بأمر المالك.
 * - **لا حذف**: الإخفاءُ يكفي ويُرجَع عنه. **وكلُّ تغييرٍ سطرٌ في «سجلّ التغييرات»** باسم المشرف ووقته.
 */

import { useCallback, useEffect, useState } from "react";

import { ApiError } from "@/api/client";
import {
  createSocialLink,
  listSocialLinkLog,
  listSocialLinks,
  reorderSocialLinks,
  updateSocialLink,
} from "@/api/endpoints";
import type { CountryCode, SocialLink, SocialLinkLogEntry, SocialNetwork } from "@/api/types";
import { Shell } from "@/components/Shell";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Field, Select, Switch } from "@/components/ui/Field";
import { ErrorNote, Spinner, SuccessNote } from "@/components/ui/Feedback";
import { Segmented } from "@/components/ui/Segmented";
import { moment } from "@/lib/format";

const COUNTRIES: { key: CountryCode; label: string }[] = [
  { key: "JO", label: "الأردن" },
  { key: "LY", label: "ليبيا" },
  { key: "DZ", label: "الجزائر" },
];
const COUNTRY_NAME: Record<string, string> = { JO: "الأردن", LY: "ليبيا", DZ: "الجزائر" };

/** أيقوناتُ المنصّات الرسميّة أحاديّةَ اللون (simple-icons، CC0) — **ولا واتساب** */
const NETWORKS: Record<SocialNetwork, { label: string; d: string; hint: string }> = {
  facebook: {
    label: "فيسبوك",
    hint: "https://www.facebook.com/…",
    d: "M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z",
  },
  instagram: {
    label: "إنستغرام",
    hint: "https://www.instagram.com/…",
    d: "M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077",
  },
  tiktok: {
    label: "تيك توك",
    hint: "https://www.tiktok.com/@…",
    d: "M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z",
  },
  x: {
    label: "X",
    hint: "https://x.com/…",
    d: "M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z",
  },
  youtube: {
    label: "يوتيوب",
    hint: "https://www.youtube.com/@…",
    d: "M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z",
  },
};
const NETWORK_KEYS = Object.keys(NETWORKS) as SocialNetwork[];
const APPS: { key: "show_rider" | "show_captain" | "show_site"; label: string }[] = [
  { key: "show_rider", label: "الراكب" },
  { key: "show_captain", label: "الكابتن" },
  { key: "show_site", label: "الموقع" },
];
const ACTION: Record<string, string> = {
  create: "أضاف",
  update: "عدّل",
  deactivate: "أخفى",
  activate: "أظهر",
};

interface Draft {
  id: string | null;
  network: SocialNetwork;
  label: string;
  url: string;
  show_rider: boolean;
  show_captain: boolean;
  show_site: boolean;
}

const EMPTY: Draft = { id: null, network: "instagram", label: "", url: "", show_rider: true, show_captain: true, show_site: true };

function message(caught: unknown, fallback: string): string {
  return caught instanceof ApiError ? caught.message : fallback;
}

function Glyph({ network, size = 18 }: { network: SocialNetwork; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d={NETWORKS[network].d} />
    </svg>
  );
}

function describe(entry: SocialLinkLogEntry): string {
  const d = entry.details ?? {};
  const after = (d.after ?? {}) as Record<string, unknown>;
  const country = COUNTRY_NAME[String(d.country_code ?? after.country_code ?? "")] ?? "";
  const label = String(d.label ?? after.label ?? "");
  const network = NETWORKS[String(d.network ?? after.network ?? "") as SocialNetwork]?.label ?? "";
  const order = d.order as { to?: string[] } | undefined;
  if (order?.to) {
    const names = order.to.map((item) => NETWORKS[item.split(":")[0] as SocialNetwork]?.label ?? item);
    return `رتّب ${country}: ${names.join(" ⇐ ")}`;
  }
  const changes = d.changes as Record<string, { to: unknown }> | undefined;
  const fields = changes ? Object.keys(changes).filter((key) => key !== "hidden") : [];
  const what = fields.length ? ` (${fields.map((key) => APPS.find((a) => a.key === key)?.label ?? key).join("، ")})` : "";
  return `${ACTION[entry.action] ?? entry.action} «${network} — ${label}»${what}${country ? ` · ${country}` : ""}`;
}

export function SocialLinksScreen() {
  const [country, setCountry] = useState<CountryCode>("JO");
  const [links, setLinks] = useState<SocialLink[] | null>(null);
  const [log, setLog] = useState<SocialLinkLogEntry[] | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(() => {
    setLinks(null);
    listSocialLinks(country)
      .then((body) => setLinks(body.links))
      .catch((caught) => setError(message(caught, "تعذّر جلبُ الحسابات")));
    listSocialLinkLog()
      .then((body) => setLog(body.entries))
      .catch(() => setLog([]));
  }, [country]);
  useEffect(load, [load]);

  const run = async (work: () => Promise<unknown>, done: string) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await work();
      setNotice(done);
      load();
    } catch (caught) {
      setError(message(caught, "تعذّر الحفظ"));
    } finally {
      setBusy(false);
    }
  };

  const move = (index: number, step: -1 | 1) => {
    if (!links) return;
    const ids = links.map((link) => link.id);
    const target = index + step;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target], ids[index]];
    void run(() => reorderSocialLinks({ country_code: country, ids }), "حُفظ الترتيب.");
  };

  const save = () => {
    if (!draft) return;
    const body = {
      network: draft.network,
      label: draft.label.trim(),
      url: draft.url.trim(),
      show_rider: draft.show_rider,
      show_captain: draft.show_captain,
      show_site: draft.show_site,
    };
    void run(
      () => (draft.id ? updateSocialLink(draft.id, body) : createSocialLink({ country_code: country, ...body })),
      draft.id ? "حُفظ الحساب." : "أُضيف الحساب.",
    ).then(() => setDraft(null));
  };

  const visible = (links ?? []).filter((link) => !link.hidden).length;
  const countryName = COUNTRY_NAME[country];

  return (
    <Shell
      title="تابعنا — حسابات TAXO الرسميّة"
      subtitle="لكلِّ دولةٍ حساباتُها: تظهر في «تابعنا» أسفل «حسابي» في التطبيقين وفي تذييل الموقع، ويصل التغييرُ حيّاً."
    >
      <div className="flex flex-col gap-16">
        <ErrorNote message={error} />
        <SuccessNote message={notice} />

        <section className="rounded-16 border border-line bg-surface p-16">
          <div className="flex flex-wrap items-center justify-between gap-12">
            <Segmented label="الدولة" value={country} options={COUNTRIES} onPick={(key) => { setDraft(null); setCountry(key); }} />
            <Button size="sm" disabled={busy} onClick={() => setDraft({ ...EMPTY })}>
              + إضافة حساب في {countryName}
            </Button>
          </div>
          <p className="mt-8 text-12 text-muted">
            {visible
              ? `يظهر «تابعنا» في ${countryName} بـ${visible} ${visible === 1 ? "حساب" : "حسابات"}.`
              : `لا حسابَ ظاهراً في ${countryName} — فقسمُ «تابعنا» مخفيٌّ فيها في التطبيقين والموقع.`}
          </p>
          {links === null ? (
            <div className="mt-12">
              <Spinner />
            </div>
          ) : links.length === 0 ? null : (
            <div className="mt-12 overflow-x-auto">
              <table className="w-full min-w-[760px] text-13">
                <thead>
                  <tr className="text-12 text-muted">
                    <th className="p-8 text-start font-medium">الترتيب</th>
                    <th className="p-8 text-start font-medium">الحساب</th>
                    <th className="p-8 text-start font-medium">الرابط</th>
                    {APPS.map((app) => (
                      <th key={app.key} className="p-8 text-center font-medium">
                        {app.label}
                      </th>
                    ))}
                    <th className="p-8 text-center font-medium">ظاهر</th>
                    <th className="p-8" />
                  </tr>
                </thead>
                <tbody>
                  {links.map((link, index) => (
                    <tr key={link.id} className={`border-t border-line ${link.hidden ? "opacity-60" : ""}`}>
                      <td className="p-8">
                        <div className="flex gap-4">
                          <Button size="sm" variant="secondary" aria-label="أعلى" disabled={busy || index === 0} onClick={() => move(index, -1)}>
                            ↑
                          </Button>
                          <Button size="sm" variant="secondary" aria-label="أسفل" disabled={busy || index === links.length - 1} onClick={() => move(index, 1)}>
                            ↓
                          </Button>
                        </div>
                      </td>
                      <td className="p-8">
                        <div className="flex items-center gap-8 text-ink">
                          <span className="flex h-32 w-32 items-center justify-center rounded-full bg-surface-2">
                            <Glyph network={link.network} />
                          </span>
                          <span>
                            <span className="block font-semibold">{NETWORKS[link.network].label}</span>
                            <span className="block text-12 text-muted">{link.label}</span>
                          </span>
                          {link.hidden ? <Badge tone="warn">مخفيّ</Badge> : null}
                        </div>
                      </td>
                      <td className="p-8">
                        <a dir="ltr" href={link.url} target="_blank" rel="noopener noreferrer" className="text-12 text-accent underline">
                          {link.url.replace(/^https:\/\/(www\.)?/, "")}
                        </a>
                      </td>
                      {APPS.map((app) => (
                        <td key={app.key} className="p-8 text-center">
                          <Switch
                            label={`${link.label} — ${app.label}`}
                            checked={link[app.key]}
                            disabled={busy}
                            onChange={(next) =>
                              void run(() => updateSocialLink(link.id, { [app.key]: next }), `${next ? "يظهر" : "لا يظهر"} في ${app.label}.`)
                            }
                          />
                        </td>
                      ))}
                      <td className="p-8 text-center">
                        <Switch
                          label={`${link.label} — ظاهر`}
                          checked={!link.hidden}
                          disabled={busy}
                          onChange={(next) => void run(() => updateSocialLink(link.id, { hidden: !next }), next ? "أُظهر الحساب." : "أُخفي الحساب.")}
                        />
                      </td>
                      <td className="p-8">
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={busy}
                          onClick={() =>
                            setDraft({
                              id: link.id,
                              network: link.network,
                              label: link.label,
                              url: link.url,
                              show_rider: link.show_rider,
                              show_captain: link.show_captain,
                              show_site: link.show_site,
                            })
                          }
                        >
                          تعديل
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="mt-12 text-12 leading-relaxed text-muted">
            المنصّات: فيسبوك · إنستغرام · تيك توك · X · يوتيوب — بأيقوناتها الرسميّة. <b>لا يُقبل رابطُ واتساب ولا مجموعاته</b>، ولا رابطٌ من غير
            نطاق المنصّة. لا حذف: أخفِ الحسابَ ويمكن إظهارُه لاحقاً.
          </p>
        </section>

        {draft ? (
          <section className="rounded-16 border border-line bg-surface p-16">
            <h2 className="text-15 font-bold text-ink">{draft.id ? "تعديل حساب" : `حسابٌ جديد في ${countryName}`}</h2>
            <div className="mt-12 grid gap-12 md:grid-cols-2">
              <Select
                label="المنصّة"
                name="network"
                value={draft.network}
                onChange={(event) => setDraft({ ...draft, network: event.target.value as SocialNetwork })}
              >
                {NETWORK_KEYS.map((key) => (
                  <option key={key} value={key}>
                    {NETWORKS[key].label}
                  </option>
                ))}
              </Select>
              <Field
                label="اسمُ الحساب"
                name="label"
                value={draft.label}
                maxLength={80}
                placeholder="TAXO Jordan"
                onChange={(event) => setDraft({ ...draft, label: event.target.value })}
              />
              <div className="md:col-span-2">
                <Field
                  label="الرابط (https فقط)"
                  name="url"
                  dir="ltr"
                  value={draft.url}
                  maxLength={300}
                  placeholder={NETWORKS[draft.network].hint}
                  onChange={(event) => setDraft({ ...draft, url: event.target.value })}
                />
              </div>
            </div>
            <div className="mt-12 flex flex-wrap items-center gap-16">
              <span className="text-13 text-muted">يظهر في:</span>
              {APPS.map((app) => (
                <span key={app.key} className="flex items-center gap-6 text-13 text-ink">
                  <Switch label={app.label} checked={draft[app.key]} onChange={(next) => setDraft({ ...draft, [app.key]: next })} />
                  {app.label}
                </span>
              ))}
            </div>
            <div className="mt-16 flex flex-wrap gap-8">
              <Button disabled={busy || !draft.label.trim() || !draft.url.trim()} onClick={save}>
                حفظ
              </Button>
              {draft.url.trim().startsWith("https://") ? (
                <a href={draft.url.trim()} target="_blank" rel="noopener noreferrer" className="ad-btn ad-btn-md ad-btn-secondary">
                  فتح الرابط للتحقّق
                </a>
              ) : null}
              <Button variant="secondary" disabled={busy} onClick={() => setDraft(null)}>
                إلغاء
              </Button>
            </div>
          </section>
        ) : null}

        <section className="rounded-16 border border-line bg-surface p-16">
          <h2 className="text-15 font-bold text-ink">سجلُّ التغييرات</h2>
          <p className="mt-4 text-12 text-muted">كلُّ إضافةٍ وتعديلٍ وإخفاءٍ وترتيبٍ — من فعله ومتى.</p>
          {log === null ? (
            <div className="mt-12">
              <Spinner />
            </div>
          ) : log.length === 0 ? (
            <p className="mt-12 text-13 text-muted">لا تغييرَ بعد.</p>
          ) : (
            <ul className="mt-12 flex flex-col divide-y divide-line text-13">
              {log.map((entry, index) => (
                <li key={`${entry.at}-${index}`} className="flex flex-wrap items-baseline justify-between gap-8 py-8">
                  <span className="text-ink">{describe(entry)}</span>
                  <span className="text-12 text-muted">
                    {entry.actor ?? "—"} · {moment(entry.at)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </Shell>
  );
}
