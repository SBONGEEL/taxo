/** **زائرُ الآيفون** (أمرُ المالك ٣١/١٢/٢٠٢٦، البند ٦) — بطاقةٌ واحدةٌ مكانَ أزرار المتجر: رابطُ الراكب وثلاثُ خطواتٍ مرسومة.
 *
 * **وأندرويد كما هو**: أوّلُ سطرٍ يخرج. والتثبيتُ يقع من صفحة التطبيق نفسِها (أيقونةٌ من هنا أيقونةُ الموقع)، فالزرُّ يفتحها وفيها الدليلُ نفسُه.
 * **وتطبيقُ الكابتن لا رابطَ له هنا**: الآيفونُ يوقف صفحةَ المتصفّح حين تُقفل الشاشة، فلا يصل الكابتنَ طلبٌ ولا يُرسَل موقعُه. */

const APP = "https://app.tajora.ly/";

export function isIphone(agent = navigator.userAgent, touch = navigator.maxTouchPoints ?? 0) {
  return /iPhone|iPod|iPad/.test(agent) || (/Macintosh/.test(agent) && touch > 1);
}

export function isInApp(agent = navigator.userAgent) {
  return /FBAN|FBAV|FB_IAB|Instagram|WhatsApp|Snapchat|Line\/|musical_ly|BytedanceWebview|TikTok|Twitter/i.test(agent) || !/Safari\//.test(agent);
}

const SHARE = '<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="11" y="19" width="26" height="22" rx="4"/><path d="M24 30V7M16.5 14L24 6.5 31.5 14"/></svg>';
const ADD = '<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="8" y="8" width="32" height="32" rx="8"/><path d="M24 16v16M16 24h16"/></svg>';
const OPEN = '<img src="https://app.tajora.ly/icons/apple-touch-icon.png" alt="" width="40" height="40">';

const CSS = `
.iph{direction:rtl;margin:18px auto;max-width:520px;padding:22px;border-radius:24px;background:#14161a;color:#f6f3ec;text-align:start}
.iph h2{margin:0 0 6px;font-size:23px;line-height:1.5;color:#f6f3ec}
.iph p{margin:0;font-size:16px;line-height:1.8;color:#d9d4c9}
.iph ol{list-style:none;margin:16px 0;padding:0;display:grid;gap:10px}
.iph li{display:flex;align-items:center;gap:12px;padding:12px;border-radius:16px;background:#23262d;font-size:15.5px;line-height:1.7}
.iph li>span:first-child{flex:none;width:54px;height:54px;display:grid;place-items:center;border-radius:14px;background:#14161a}
.iph svg{width:32px;height:32px;fill:none;stroke:#4aa3ff;stroke-width:3;stroke-linecap:round;stroke-linejoin:round}
.iph img{display:block;border-radius:10px}
.iph a,.iph button{box-sizing:border-box;display:flex;align-items:center;justify-content:center;width:100%;min-height:52px;margin-top:10px;border:0;border-radius:16px;font:inherit;font-size:17px;font-weight:700;text-decoration:none;cursor:pointer}
.iph a{background:#ff6b35;color:#14161a}
.iph button{background:transparent;color:#f6f3ec;box-shadow:inset 0 0 0 1.5px #4a4f59}
.iph .iph-cap{margin-top:14px;font-size:14px}`;

/** يضع البطاقةَ قبل `anchor` ويُخفي ما لا يعمل على الآيفون — ويعيد أوُضعت؟ */
export function iphoneCard(anchor, hide = []) {
  if (!anchor || !isIphone()) return false;
  const inApp = isInApp();
  const style = document.createElement("style");
  style.textContent = CSS;
  document.head.appendChild(style);
  const card = document.createElement("section");
  card.className = "iph";
  card.id = "iphone";
  card.setAttribute("aria-label", "TAXO على الآيفون");
  card.innerHTML = inApp
    ? `<h2>افتح TAXO في Safari</h2><p>هذه الصفحة مفتوحة داخل تطبيق آخر، ولا يُثبَّت TAXO منها.</p>
       <a href="x-safari-${APP}">افتح في Safari</a><button type="button">انسخ الرابط</button>`
    : `<h2>TAXO على الآيفون</h2><p>اطلب رحلتك من Safari، وضع TAXO على شاشتك بثلاث خطوات.</p>
       <ol><li><span>${SHARE}</span><span>افتح TAXO من الزر، ثم اضغط زر المشاركة في شريط Safari</span></li>
       <li><span>${ADD}</span><span>اختر «إضافة إلى الشاشة الرئيسية» ثم «إضافة»</span></li>
       <li><span>${OPEN}</span><span>افتح TAXO من أيقونته على شاشتك</span></li></ol>
       <a href="${APP}">افتح TAXO</a>`;
  if (!inApp) {
    const captain = document.createElement("p");
    captain.className = "iph-cap";
    captain.textContent = "تطبيق الكابتن يعمل على أندرويد الآن.";
    card.appendChild(captain);
  }
  card.querySelector("button")?.addEventListener("click", async (event) => {
    const button = event.currentTarget;
    try {
      await navigator.clipboard.writeText(APP);
      button.textContent = "نُسخ الرابط. الصقه في Safari";
    } catch {
      button.textContent = APP;
    }
  });
  anchor.before(card);
  for (const node of hide) node.hidden = true;
  return true;
}
