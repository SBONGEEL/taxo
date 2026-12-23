// @taxo-shim-of customer-app/src/lib/breadcrumbs.ts
// **بديلٌ بالأنواع وحدَها**: الأصلُ يجمع الفُتاتَ من صفحة الويب (متصفّح)، فلا يُنقل كما هو. ما يحتاجه عقدُ الخادم منه شكلُ `Crumb` —
// وهو هنا **حرفاً كما في الأصل**، ويقيس ذلك `rn/tools/check-ported.mjs`. الجامعُ نفسُه يُعاد بناؤه للأصليّ في خطوته.

export type Crumb = {
  /** ISO **بالثانية** — انظر رأسَ الملفّ */
  at: string;
  kind: "route" | "api";
  route?: string;
  method?: string;
  path?: string;
  status?: number;
};
