/** **كلُّ جدولٍ خامٍ بطاقاتٌ على الهاتف** (أمرُ المالك ٢٠٢٦-١٢-٠٧ ليلاً — تطبيقُ المشرف، البند ٢: «القوائمُ بطاقاتٌ مضغوطة، ولا تمريرَ أفقيّ»).
 *
 * `Table` المشتركُ يفعلها منذ بُني؛ **وبقي ١٧ ملفّاً بـ`<table>` خامٍ** كان أعرضَ من الهاتف فيُزاح الإطارُ جانباً. **فالعلاجُ في موضعٍ واحدٍ
 * لا في ١٧**: الـCSS (`.ad-page table` في `t2/frame.css`) يرسم الصفَّ بطاقةً تحت ٦٤٠، **وهذا يكتب على كلِّ خليّةٍ اسمَ عمودها**
 * (`data-label` من رأس الجدول) فتُقرأ البطاقةُ بلا رأس. **ومن كتب `data-label` بيده لا يُكتب فوقه.**
 *
 * ويُراقب الصفحةَ (`MutationObserver`) لأن الصفوفَ تصل بعد الرسم الأوّل وتتغيّر بالترشيح والترقيم.
 */

function labelTable(table: HTMLTableElement): void {
  const head = table.tHead?.rows[0];
  if (!head) return;
  const labels = Array.from(head.cells, (cell) => (cell.textContent ?? "").trim());
  for (const body of Array.from(table.tBodies)) {
    for (const row of Array.from(body.rows)) {
      let index = 0;
      for (const cell of Array.from(row.cells)) {
        if (!cell.hasAttribute("data-label")) cell.setAttribute("data-label", labels[index] ?? "");
        index += cell.colSpan || 1;
      }
    }
  }
}

/** يبدأ المراقبة على `root` ويعيد ما يوقفها */
export function watchCardTables(root: HTMLElement): () => void {
  let frame = 0;
  const run = () => {
    frame = 0;
    root.querySelectorAll("table").forEach(labelTable);
  };
  run();
  const observer = new MutationObserver(() => {
    if (!frame) frame = window.requestAnimationFrame(run);
  });
  observer.observe(root, { childList: true, subtree: true });
  return () => {
    observer.disconnect();
    if (frame) window.cancelAnimationFrame(frame);
  };
}
