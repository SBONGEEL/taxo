// **دليلُ الآيفون وزرُّ الإشعارات** — ما كان في `customer-app/src/components/IphoneGuide.tsx` بنصوصه ومفاتيح تخزينه (أمرُ المالك ٣١/١٢، البنود ٥–٧):
// داخل فيسبوك أو واتساب ⇐ «افتحه في Safari» · في Safari ⇐ ثلاثُ خطوات، وتُغلق أسبوعاً · من أيقونته ⇐ زرُّ الإشعارات مرّةً (لا تُسأل إلا بلمسة).
(function () {
  var ua = navigator.userAgent;
  if (!(/iPhone|iPod|iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1))) return;
  var kept = function (key) { try { return localStorage.getItem(key); } catch (e) { return null; } };
  var keep = function (key) { try { localStorage.setItem(key, String(Date.now())); } catch (e) { /* تصفّحٌ خاصّ */ } };
  var recent = function (key) { return Date.now() - Number(kept(key) || 0) < 7 * 24 * 3600 * 1000; };
  var fr = kept("taxo.lang") === "fr";
  var say = function (ar, other) { return fr ? other : ar; };
  var add = function (name, html) { var box = document.createElement("div"); box.className = name; box.dir = fr ? "ltr" : "rtl"; box.setAttribute("role", "dialog"); box.innerHTML = html; document.body.appendChild(box); return box; };
  var inApp = /FBAN|FBAV|FB_IAB|Instagram|WhatsApp|Snapchat|Line\/|musical_ly|BytedanceWebview|TikTok|Twitter/i.test(ua) || !/Safari\//.test(ua);
  var installed = navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
  var link = location.origin + "/";

  if (!installed && inApp) {
    var out = add("ig", '<div class="ig-in"><h1>' + say("افتح TAXO في Safari", "Ouvrez TAXO dans Safari") + '</h1><p class="ig-lead">' +
      say("هذه الصفحة مفتوحة داخل تطبيق آخر، ولا يعمل منها كل شيء.", "Cette page est ouverte dans une autre application, et tout n’y fonctionne pas.") +
      '</p><a class="ig-main" href="x-safari-' + link + '">' + say("افتح في Safari", "Ouvrir dans Safari") + '</a><button type="button" class="ig-second">' + say("انسخ الرابط", "Copier le lien") +
      '</button><p class="ig-link" dir="ltr">' + link + "</p></div>");
    out.querySelector("button").onclick = function (event) {
      var button = event.currentTarget;
      if (navigator.clipboard) navigator.clipboard.writeText(link).then(function () { button.textContent = say("نُسخ الرابط. الصقه في Safari", "Lien copié. Collez-le dans Safari"); }, function () {});
    };
    return;
  }
  if (!installed && !recent("taxo.iphone.guide")) {
    var step = function (n, sign, text) { return '<li><span class="ig-sign">' + sign + "</span><p><b>" + n + "</b>" + text + "</p></li>"; };
    var share = '<svg viewBox="0 0 48 48"><rect x="11" y="19" width="26" height="22" rx="4"/><path d="M24 30V7M16.5 14L24 6.5 31.5 14"/></svg>';
    var plus = '<svg viewBox="0 0 48 48"><rect x="8" y="8" width="32" height="32" rx="8"/><path d="M24 16v16M16 24h16"/></svg>';
    var box = add("ig", '<div class="ig-in"><h1>' + say("ضع TAXO على شاشتك", "Ajoutez TAXO à votre écran") + '</h1><p class="ig-lead">' +
      say("يفتح بملء الشاشة، وتصلك إشعارات رحلتك.", "Il s’ouvre en plein écran et vous recevez les notifications.") + '</p><ol class="ig-steps">' +
      step(1, share, say("اضغط زر المشاركة في شريط Safari", "Touchez le bouton de partage de Safari")) +
      step(2, plus, say("اختر «إضافة إلى الشاشة الرئيسية» ثم «إضافة»", "Choisissez « Sur l’écran d’accueil » puis « Ajouter »")) +
      step(3, '<span class="ig-app"><img src="/icons/apple-touch-icon.png" alt="" width="44" height="44"></span>', say("افتح TAXO من أيقونته على شاشتك", "Ouvrez TAXO depuis son icône")) +
      '</ol><button type="button" class="ig-second">' + say("أكمل من المتصفح", "Continuer dans le navigateur") + "</button></div>");
    box.querySelector("button").onclick = function () { keep("taxo.iphone.guide"); box.remove(); };
    return;
  }
  // بعد الدخول من أيقونته: «فعّلها» من لمسةٍ — و`firebase.web.ts` ينتظر الحدثَ ويسجّل الهاتف
  var ask = function () {
    if (!installed || !("Notification" in window) || Notification.permission !== "default" || recent("taxo.iphone.push")) return;
    if (!kept("taxo.refresh_token")) return void setTimeout(ask, 5000);
    var card = add("ig-push", "<p>" + say("فعّل الإشعارات لنخبرك حين يصل الكابتن.", "Activez les notifications pour savoir quand le chauffeur arrive.") +
      '</p><div><button type="button" class="ig-main">' + say("فعّلها", "Activer") + '</button><button type="button" class="ig-second">' + say("لاحقاً", "Plus tard") + "</button></div>");
    var done = function () { keep("taxo.iphone.push"); card.remove(); };
    card.querySelector(".ig-main").onclick = function () {
      Notification.requestPermission().then(function (answer) { done(); if (answer === "granted") dispatchEvent(new Event("taxo:push-allowed")); }, done);
    };
    card.querySelector(".ig-second").onclick = done;
  };
  setTimeout(ask, 6000);
})();
