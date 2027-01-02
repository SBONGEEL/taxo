/** **ما لا يُشتقّ من الأنواع** — أجوبةُ الدخول، وسجلّاتٌ تُفتح برابطها، وما يُسمح به بعلّته. */
const ID = "00000000-0000-4000-8000-000000000001";

/** صفحاتٌ يفتح رابطُها سجلّاً أو لساناً — درجٌ أو لوحٌ لا يُرى من الصفحة وحدَها */
export const EXTRA_ROUTES = [
  `/waiting-rides?ride=${ID}`, `/rides?open=${ID}`, `/drivers?open=${ID}`, `/riders?open=${ID}`, `/finance?open=${ID}`, `/finance?tab=topups&open=${ID}`,
  `/payment-system?open=${ID}`, `/transfers?open=${ID}`, `/cliq?open=${ID}`, `/feedback?open=${ID}`, `/emergencies?open=${ID}`, `/chat-reports?open=${ID}`,
  `/photo-reports?open=${ID}`, `/support?open=${ID}`, `/errors?open=${ID}`, `/disputes?open=${ID}`, "/drivers?tab=approved", "/drivers?tab=review", "/drivers?view=operations",
];

/** **استثناءٌ بعلّةٍ مكتوبة** — لا لإسكات عطب */
export const ALLOWED = [];

export function override(path, body, variant) {
  if (path === "/auth/me") return { ...body, id: ID, name: "عبدالرحمن محمد عبدالفتاح الحوامدة الزعبي", role: "owner", roles: ["owner"], country_code: "JO", is_blocked: false, must_change_password: false };
  // **أسماءُ الدول والعملات كما هي** — قائمةٌ مغلقةٌ نكتبها نحن لا نصٌّ يكتبه مستخدم
  const COUNTRY = { JO: ["الأردن", "JOD", "دينار أردني"], LY: ["ليبيا", "LYD", "دينار ليبي"], DZ: ["الجزائر", "DZD", "دينار جزائري"] };
  const fix = (node) => {
    if (Array.isArray(node)) node.forEach(fix);
    else if (node && typeof node === "object") {
      const code = COUNTRY[node.code] ? node.code : COUNTRY[node.country_code] ? node.country_code : null;
      if (code) for (const key of ["name", "name_ar", "country_name", "currency", "currency_label"]) {
        if (typeof node[key] === "string" && (key !== "name" || COUNTRY[node.code])) node[key] = key.startsWith("currency") ? (key === "currency" ? COUNTRY[code][1] : COUNTRY[code][2]) : COUNTRY[code][0];
      }
      Object.values(node).forEach(fix);
    }
  };
  if (body && typeof body === "object") fix(body);
  if (path === "/public/app-version") return { ...body, state: "ok" };
  return body;
}
