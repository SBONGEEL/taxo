/** «الشروط والخصوصية» (R15، §٦١-ط/٣) — صفحةٌ بصفّين يفتحان صفحتي الموقع، **بلغة صفوف «حسابي»**.
 *
 * **لم تُرسم بعد** (`TAXO2-DESIGN-REQUESTS.md` §٤/٤) — فبُنيت من مفردات R15 نفسِها: الرأسُ بسهمه، وصفوفُ «حسابي». **ولا
 * `t2-day`**: تتبع المظهرَ القائم، فتُفتح من «حسابي» الليليّ بإسفلت العائلة نفسِها.
 */

import { useGoBack } from "@/lib/back";

import { legalPages, openLegal } from "@/lib/legal";
import { useSession } from "@/lib/session";

import "@/taxo2";
import { Icon } from "@/taxo2";
import "./t2.css"; import { language, tr } from "@/lib/i18n";

export function LegalT2Screen() {
  // **رجوعٌ بقاعدة الكابتن** (`useGoBack`، `design/TAXO-UI-RULES.md`): من حيث جئت، أو إلى «حسابي» إن فُتحت الصفحةُ مباشرةً — `navigate(-1)` لا يفعل شيئاً حينها
  const goBack = useGoBack("/account");
  const { user } = useSession();
  return (
    <div className="t2 t2-page t2-account pb-nav">
      <div className="t2-head">
        <button type="button" className="t2-back" aria-label={tr("رجوع")} onClick={goBack}>
          <Icon name="arrow_forward" />
        </button>
        <h1 className="t2-title">{tr("الشروط والخصوصية")}</h1>
      </div>
      <div className="t2-list t2-arows">
        {legalPages(user?.country_code, language).map((page) => (
          <button key={page.key} type="button" className="t2-arow" onClick={() => openLegal(page.url)}>
            <Icon name={page.key === "privacy" ? "shield" : "gavel"} />
            <span className="t2-arow-label">{page.key === "privacy" ? tr("سياسة الخصوصية") : tr("شروط الاستخدام")}</span>
            <Icon name="open_in_new" className="t2-chev" />
          </button>
        ))}
      </div>
      <p className="t2-legal-note">{tr("تُفتحان على موقع TAXO — النصُّ المنشورُ نفسُه الذي وافقتَ عليه عند التسجيل.")}</p>
    </div>
  );
}
