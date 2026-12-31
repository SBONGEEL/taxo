/** **خطأٌ طائشٌ داخل مكتبة واتساب لا يُسقط البوّابة** (عطبُ ٢٠٢٦-١٢-٣١).
 *
 * رسالةٌ في مجموعةٍ لم تُفكّ ⇐ المكتبةُ تطلب إعادتَها ⇐ واتساب يردّ `bad-request` ⇐ وعدٌ مرفوضٌ لا يمسكه أحدٌ داخلها ⇐ Node ينهي العمليّة.
 * **ثمّ تُسلَّم الرسالةُ نفسُها عند الإقلاع فيتكرّر**: ٧٦ سقوطاً، واحدٌ كلَّ نحو ٣٥ ثانية، ومن طلب رمزَ الدخول في تلك اللحظة قيل له «تعذّر».
 *
 * **والوعدُ المرفوضُ وحدَه يُمسك**: يخصّ رسالةً واحدةً والمقبسُ سليم. **و`uncaughtException` يبقى ينهي العمليّة** — تلك حالٌ لا يُعرف ما بعدها.
 */
"use strict";

function catchStrayRejections(logger, target = process) {
  target.on("unhandledRejection", (reason) => {
    const error = reason instanceof Error ? reason : new Error(String(reason));
    // السطورُ الأولى وحدَها: تقول من أين، ولا محتوى رسالةٍ فيها
    logger.warn({ err: error.message, at: String(error.stack || "").split("\n").slice(1, 5).map((line) => line.trim()) }, "خطأٌ داخل مكتبة واتساب — أُمسك والبوّابةُ تعمل");
  });
}

module.exports = { catchStrayRejections };
