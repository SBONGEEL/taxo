#!/bin/sh
# **أرشفةُ WAL** (الأمرُ الرابعَ عشر، `design/OWNER-2026-12-09-FOURTEENTH-ORDER.md`) — يُشغّله Postgres داخل حاويته (`archive_command`).
#   archive-wal.sh <%p> <%f>
# يضغط المقطعَ إلى `/pitr/wal/<f>.gz` **ذرّيّاً** (ملفٌّ مؤقّتٌ ثمّ `mv`)، فلا يرى الجالبُ نصفَ ملف.
# **وخروجٌ بغير صفرٍ يجعل Postgres يعيد المحاولة ولا يحذف المقطع** — فلا يضيع مقطعٌ بفشل قرصٍ أو امتلائه.
# وإن وُجد المقطعُ مؤرشفاً: صفرٌ إن طابق، وفشلٌ إن خالف (لا كتابةَ فوق أرشيفٍ مختلف — توصيةُ وثائق Postgres).
set -eu
p="$1"; f="$2"; d=/pitr/wal
[ -d "$d" ] || exit 1
if [ -f "$d/$f.gz" ]; then
  gzip -dc "$d/$f.gz" | cmp -s - "$p" && exit 0
  exit 1
fi
t="$d/.$f.tmp"
gzip -c "$p" > "$t"
gzip -t "$t"
sync "$t" 2>/dev/null || sync
chmod 0644 "$t"   # يقرؤه مستخدمُ الخادم فيجلبه الحاسوب؛ والجذرُ تحت /home/taxo لا يبلغه غيرُه
mv "$t" "$d/$f.gz"
