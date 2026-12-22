#!/usr/bin/env bash
# **الخطّافُ يرفض اسماً خاصّاً ويمرّر السليم** (قرارُ المالك ٢٠٢٦-١٢-٢٢) — مستودعٌ مؤقّتٌ وقائمةٌ وهميّة، بلا اسمٍ حقيقيٍّ هنا.
set -uo pipefail
# **الخطّافُ يورّث `GIT_DIR` و`GIT_INDEX_FILE`** (قِيس ٢٠٢٦-١٢-٢٢): بلا هذا السطر كتب `git init` و`git add` هنا في المستودع الحقيقيّ
# (`core.bare=true` وملفٌّ غريبٌ في الفهرس) لا في المؤقّت. فيُنزع كلُّ متغيّرٍ لـgit أوّلاً
unset $(git rev-parse --local-env-vars)
HOOK="$(cd "$(dirname "$0")/.." && pwd)/pre-commit"
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
pass=0; fail=0
ok()  { printf '  ✓ %s\n' "$1"; pass=$((pass+1)); }
bad() { printf '  ✗ %s\n' "$1"; fail=$((fail+1)); }
printf '# تعليق\nsecretbird\nمشروعسرّي\n' > "$T/names.txt"
export TAXO_PRIVATE_NAMES="$T/names.txt" TAXO_SKIP_GUARDS=1   # الحرّاسُ الساكنون لا يُقاسون هنا — مستودعٌ فارغٌ مؤقّت
git init -q "$T/r"; cd "$T/r" || exit 1
[ "$(git rev-parse --show-toplevel)" = "$(pwd -P)" ] || { echo "✗ private-names — git يشير إلى مستودعٍ آخر: وقوف"; exit 1; }
git config user.email t@example.com; git config user.name t
hook() { bash "$HOOK" >/dev/null 2>"$T/err"; }
printf '\n  الأسماءُ الخاصّة\n\n'
echo "نصٌّ عاديّ" > a.md; git add a.md; hook && ok "السليمُ يمرّ" || bad "السليمُ أُمسك: $(cat "$T/err")"
echo "عن SecretBird" > a.md; git add a.md; hook && bad "الاسمُ مرّ" || ok "الاسمُ يُرفض ولو تغيّرت حالةُ الحرف"
grep -qi secretbird "$T/err" && bad "الخطّافُ طبع الاسم" || ok "ويُطبع موضعُه لا هو"
echo "عن مشروعسرّي" > a.md; git add a.md; hook && bad "العربيُّ مرّ" || ok "والعربيُّ يُرفض"
echo "نصٌّ عاديّ" > a.md; echo x > secretbird.txt; git add a.md secretbird.txt; hook && bad "اسمُ الملفّ مرّ" || ok "واسمُ الملفّ يُفحص"
git rm -q --cached secretbird.txt
TAXO_PRIVATE_NAMES="$T/none.txt" hook && ok "وبلا قائمةٍ لا يُفحص (CI)" || bad "بلا قائمةٍ سقط"
printf '\n  %s ناجح · %s ساقط\n' "$pass" "$fail"
[ "$fail" -eq 0 ]
