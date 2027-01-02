/** **زائرُ الآيفون** (أمرُ المالك ٣١/١٢/٢٠٢٦، البند ٦) — بطاقةٌ مكانَ أزرار المتجر: «أنا راكب» و«أنا كابتن» (أمرُه ١/١/٢٠٢٧ ليلاً، SPEC §١٩٣)، ولكلٍّ رابطُه وثلاثُ خطواتٍ مرسومة.
 *
 * **وأندرويد كما هو**: أوّلُ سطرٍ يخرج. والتثبيتُ يقع من صفحة التطبيق نفسِها (أيقونةٌ من هنا أيقونةُ الموقع)، فالزرُّ يفتحها وفيها الدليلُ نفسُه.
 * **والكابتنُ يُقال له شرطُه**: الآيفونُ يوقف الصفحةَ حين تُقفل الشاشة، فتصله الطلباتُ وهي أمامه. */

const DOORS = {
  rider: { url: "https://app.tajora.ly/", share: "https://taxo.tajora.ly/app", name: "TAXO", pick: "أنا راكب", lead: "اطلب رحلتك من Safari، وضع TAXO على شاشتك بثلاث خطوات." },
  captain: { url: "https://driver.tajora.ly/", share: "https://driver.tajora.ly", name: "TAXO Captain", pick: "أنا كابتن", lead: "استقبل الطلبات من Safari، وضع TAXO Captain على شاشتك بثلاث خطوات. اترك التطبيق مفتوحاً على الشاشة حتى توصلك الطلبات." },
};

export function isIphone(agent = navigator.userAgent, touch = navigator.maxTouchPoints ?? 0) {
  return /iPhone|iPod|iPad/.test(agent) || (/Macintosh/.test(agent) && touch > 1);
}

export function isInApp(agent = navigator.userAgent) {
  return /FBAN|FBAV|FB_IAB|Instagram|WhatsApp|Snapchat|Line\/|musical_ly|BytedanceWebview|TikTok|Twitter/i.test(agent) || !/Safari\//.test(agent);
}

const SHARE = '<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="11" y="19" width="26" height="22" rx="4"/><path d="M24 30V7M16.5 14L24 6.5 31.5 14"/></svg>';
const ADD = '<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="8" y="8" width="32" height="32" rx="8"/><path d="M24 16v16M16 24h16"/></svg>';
const icon = (door) => `<img src="${door.url}icons/apple-touch-icon.png" alt="" width="40" height="40">`;

const CSS = `
.iph{direction:rtl;margin:18px auto;max-width:520px;padding:22px;border-radius:24px;background:#14161a;color:#f6f3ec;text-align:start}
.iph h2{margin:0 0 6px;font-size:23px;line-height:1.5;color:#f6f3ec}
.iph p{margin:0;font-size:16px;line-height:1.8;color:#d9d4c9}
.iph ol{list-style:none;margin:16px 0;padding:0;display:grid;gap:10px}
.iph li{display:flex;align-items:center;gap:12px;padding:12px;border-radius:16px;background:#23262d;font-size:15.5px;line-height:1.7}
.iph li>span:first-child{flex:none;width:54px;height:54px;display:grid;place-items:center;border-radius:14px;background:#14161a}
.iph svg{width:32px;height:32px;fill:none;stroke:#4aa3ff;stroke-width:3;stroke-linecap:round;stroke-linejoin:round}
.iph .iph-dots{font-size:28px;color:#4aa3ff}
.iph img{display:block;border-radius:10px}
.iph a,.iph button{box-sizing:border-box;display:flex;align-items:center;justify-content:center;width:100%;min-height:52px;margin-top:10px;border:0;border-radius:16px;font:inherit;font-size:17px;font-weight:700;text-decoration:none;cursor:pointer}
.iph a{background:#ff6b35;color:#14161a}
.iph button{background:transparent;color:#f6f3ec;box-shadow:inset 0 0 0 1.5px #4a4f59}
.iph .iph-who{display:flex;gap:10px;margin:14px 0}
.iph .iph-who button{margin:0}
.iph .iph-who button[aria-pressed=true]{background:#f6f3ec;color:#14161a;box-shadow:none}`;

/** يضع البطاقةَ قبل `anchor` ويُخفي ما لا يعمل على الآيفون — ويعيدها، و`false` على غيره */
export function iphoneCard(anchor, hide = [], first = "rider") {
  if (!anchor || !isIphone()) return false;
  const inApp = isInApp();
  const style = document.createElement("style");
  style.textContent = CSS;
  document.head.appendChild(style);
  const card = document.createElement("section");
  card.className = "iph";
  card.id = "iphone";
  card.setAttribute("aria-label", "TAXO على الآيفون");
  const draw = (key) => {
    const door = DOORS[key];
    const tabs = Object.entries(DOORS)
      .map(([each, { pick }]) => `<button type="button" data-door="${each}" aria-pressed="${each === key}">${pick}</button>`)
      .join("");
    const body = inApp
      ? `<p>هذه الصفحة مفتوحة داخل تطبيق آخر، ولا يُثبَّت ${door.name} منها.</p>
         <a href="x-safari-${door.url}">افتح ${door.name} في Safari</a>
         <ol><li><span class="iph-dots">⋯</span><span>إن لم يفتح: اضغط النقاط الثلاث ثم «فتح في متصفح خارجي»</span></li>
         <li><span>${SHARE}</span><span>في Safari اضغط زر المشاركة</span></li>
         <li><span>${ADD}</span><span>اختر «إضافة إلى الشاشة الرئيسية» ثم «إضافة»</span></li></ol>
         <button type="button" data-copy>انسخ الرابط</button>`
      : `<p>${door.lead}</p>
         <ol><li><span>${SHARE}</span><span>افتح ${door.name} من الزر، ثم اضغط زر المشاركة في شريط Safari</span></li>
         <li><span>${ADD}</span><span>اختر «إضافة إلى الشاشة الرئيسية» ثم «إضافة»</span></li>
         <li><span>${icon(door)}</span><span>افتح ${door.name} من أيقونته على شاشتك</span></li></ol>
         <a href="${door.url}">افتح ${door.name}</a>`;
    card.innerHTML = `<h2>${inApp ? "افتح TAXO في Safari" : "TAXO على الآيفون"}</h2><div class="iph-who" role="group">${tabs}</div>${body}`;
    for (const tab of card.querySelectorAll("[data-door]")) tab.addEventListener("click", () => draw(tab.dataset.door));
    card.querySelector("[data-copy]")?.addEventListener("click", async (event) => {
      const button = event.currentTarget;
      try {
        await navigator.clipboard.writeText(door.share);
        button.textContent = "نُسخ الرابط. الصقه في Safari";
      } catch {
        button.textContent = door.share;
      }
    });
  };
  draw(first);
  // **زرُّ «حمّل للكبتن» في الصفحة يفتح بابَ الكابتن** لا بابَ الراكب
  card.pick = draw;
  anchor.before(card);
  for (const node of hide) node.hidden = true;
  return card;
}
