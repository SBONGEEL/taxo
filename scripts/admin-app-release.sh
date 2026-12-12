#!/usr/bin/env bash
# **إصدارُ تطبيق المشرف بلا ذاكرة** (أمرُ المالك ٢٠٢٦-١٢-١٢، البند ٥ز) — القناةُ الخامسةُ لا تُنسى بعد اليوم.
#
#   scripts/admin-app-release.sh [--if-stale] [sha]
#
# **العلّةُ مقيسة**: أيقوناتُ الشتاء (`b1c8ac346`، ١١/١٢) دخلت `admin-panel/android` مع الراكب والكبتن — **وبقيت الحزمةُ المنشورةُ 1728**.
# الراكبُ والكبتنُ يمرّان بـPlay و`site-apks.sh`، وتطبيقُ المشرف خاصٌّ لا يذهب إلى Play: يُبنى **بتشغيلٍ يدويٍّ** في CI ثمّ
# `publish-admin-apk.sh` — **ولا شيءَ في طريق الإصدار كان يسأل عنه**. فهذا البابُ يسأل ويفعل:
#
#   ١. **أمتأخّرٌ هو؟** آخرُ إيداعٍ مسَّ غلافَه الأصليَّ (`SHELL_PATHS`) ⇐ رقمُه (`git rev-list --count`، وهو `versionCode` نفسُه)؛
#      والمنشورُ يُقرأ من الحاوية. **`--if-stale` يخرج بصفرٍ إن لم يتأخّر** — ولذلك يناديه `site-apks.sh` بعد كلِّ إصدار.
#   ٢. **حزمةُ CI لا حزمةُ جهاز** («ما يُنشر = ما بناه CI»): أثرُ `taxo-admin-apk` لإيداع الرأس — من تشغيلٍ أخضرَ كاملٍ
#      (يبنيه CI وحدَه حين يتغيّر الغلافُ على `master`، أو يُطلب هنا بـ`workflow_dispatch`).
#   ٣. **النشرُ بـ`publish-admin-apk.sh`** كما هو — يرفض حزمةً لا يوقّعها مفتاحُ المشرف، ويقيس البصمةَ في الحاوية.
#   ٤. **ثمّ يُقرأ المنشورُ ثانيةً** — لا نجاحَ يُعلن قبل قراءة ما كُتب.
#
# **ولا مفتاحَ يُنقل ولا يُغيَّر**: التوقيعُ في CI بسرِّ المستودع، وهنا تُقرأ الشهادةُ وحدَها.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
REPO="${TAXO_REPO:-SBONGEEL/taxo}"
HOST="${TAXO_DEPLOY_HOST:-taxo@169.58.207.123}"
KEY="${TAXO_SSH_KEY:-$HOME/.ssh/taxo-contabo}"
say() { printf '%s\n' "$*"; }
die() { printf '✗ %s\n' "$*" >&2; exit 1; }

IF_STALE=0
if [ "${1:-}" = "--if-stale" ]; then IF_STALE=1; shift; fi

# **ما يجعل الحزمةَ غيرَ الحزمة** — الشاشاتُ تأتي من الخادم (`server.url`) فلا تُحسب؛ هذا هو الغلافُ الأصليّ وحدَه:
# الأيقوناتُ والموارد (`android/`)، وإعدادُ Capacitor، وإضافاتُه (`package.json`/القفل)، وجدولُ القنوات.
SHELL_PATHS=(admin-panel/android admin-panel/capacitor.config.ts admin-panel/package.json admin-panel/package-lock.json tools/channels.mjs)

# ── عميلُ ssh: وكيلُ ويندوز يحمل المفتاح (ذاكرةُ «نشرُ حزمة المشرف»: ssh صدفة Git يجد وكيلاً فارغاً)
SSH="${TAXO_SSH:-}"; SCP="${TAXO_SCP:-}"
if [ -z "$SSH" ]; then
  for root in /c/Windows/System32/OpenSSH /mnt/c/Windows/System32/OpenSSH; do
    if [ -x "$root/ssh.exe" ]; then SSH="$root/ssh.exe"; SCP="$root/scp.exe"; break; fi
  done
  SSH="${SSH:-ssh}"; SCP="${SCP:-scp}"
fi
export TAXO_SSH="$SSH" TAXO_SCP="$SCP"

# ── رمزُ GitHub — من البيئة أو من ملفّه، **ولا يُطبع**
if [ -z "${GITHUB_TAXO_TOKEN:-}" ]; then
  [ -r "$HOME/.taxo-secrets/github-taxo.token" ] || die "لا رمزَ GitHub (\$GITHUB_TAXO_TOKEN أو ~/.taxo-secrets/github-taxo.token)"
  GITHUB_TAXO_TOKEN="$(tr -d '\r\n' < "$HOME/.taxo-secrets/github-taxo.token")"
fi
api() { curl -fsS -H "Authorization: Bearer $GITHUB_TAXO_TOKEN" -H "Accept: application/vnd.github+json" "$@"; }
# JSON بـnode لا python — `python3` يعلق في Git Bash (ذاكرةُ «python3 يعلق»)
js() { node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const j=JSON.parse(s);$1})"; }

git -C "$ROOT" fetch -q origin master
SHA="$(git -C "$ROOT" rev-parse "${1:-origin/master}")"
CODE="$(git -C "$ROOT" rev-list --count "$SHA")"
LAST_SHELL="$(git -C "$ROOT" log -1 --format=%H "$SHA" -- "${SHELL_PATHS[@]}")"
NEED="$(git -C "$ROOT" rev-list --count "$LAST_SHELL")"

say "── ١) أمتأخّرٌ تطبيقُ المشرف؟"
published="$("$SSH" -i "$KEY" -o BatchMode=yes -o ConnectTimeout=20 "$HOST" \
  'id=$(docker ps -q --filter label=com.docker.compose.service=backend | head -1); docker exec "$id" cat /app/var/documents/_admin_app/taxo-admin.json 2>/dev/null || echo "{}"' \
  < /dev/null | js 'process.stdout.write(String(j.version_code||0))')"
say "  المنشور: ${published} · آخرُ تغييرٍ في الغلاف: ${LAST_SHELL:0:9} (${NEED}) · الرأس: ${SHA:0:9} (${CODE})"
if [ "$published" -ge "$NEED" ]; then
  say "  ✓ المنشورُ يحمل الغلافَ الأخير — لا حاجةَ لحزمةٍ جديدة"
  [ "$IF_STALE" = 1 ] && exit 0
  say "  (بلا --if-stale: يُنشر الرأسُ على أيِّ حال)"
fi
[ "$CODE" -gt "$published" ] || die "رقمُ الرأس ($CODE) ليس أعلى من المنشور ($published) — لا يُنشر ما لا يُحدَّث إليه"
sleep 7   # حدُّ ssh على الإنتاج (ذاكرةُ «حدُّ ssh»): ستُّ ثوانٍ ونصف بين اتصالين

say "── ٢) حزمةُ CI لإيداع ${SHA:0:9}"
find_artifact() {
  local runs id
  runs="$(api "https://api.github.com/repos/$REPO/actions/runs?head_sha=$SHA&per_page=20")"
  for id in $(printf '%s' "$runs" | js 'for (const r of j.workflow_runs) if (r.status==="completed" && r.conclusion==="success") console.log(r.id)'); do
    api "https://api.github.com/repos/$REPO/actions/runs/$id/artifacts" |
      js 'const a=j.artifacts.find(x=>x.name==="taxo-admin-apk" && !x.expired); if (a) console.log(a.id)' && true
  done | head -1
}
ART="$(find_artifact)"
if [ -z "$ART" ]; then
  [ "$SHA" = "$(git -C "$ROOT" rev-parse origin/master)" ] || die "لا أثرَ لـ${SHA:0:9}، والطلبُ اليدويُّ يبني رأسَ master وحدَه"
  say "  لا أثرَ — يُطلب تشغيلُ CI على master (workflow_dispatch)"
  api -X POST "https://api.github.com/repos/$REPO/actions/workflows/ci.yml/dispatches" -d '{"ref":"master"}' > /dev/null
  for _ in $(seq 1 90); do   # حتى ٩٠ دقيقة — المجموعةُ الكاملةُ تجري معه ولا تُلغى (قاعدةُ CI)
    sleep 60
    state="$(api "https://api.github.com/repos/$REPO/actions/runs?head_sha=$SHA&event=workflow_dispatch&per_page=1" |
             js 'const r=j.workflow_runs[0]; console.log(r ? r.status+" "+(r.conclusion||"") : "none")')"
    say "  CI: $state"
    case "$state" in
      "completed success") break ;;
      completed*) die "تشغيلُ CI لم يخضرّ ($state) — لا يُنشر" ;;
    esac
  done
  ART="$(find_artifact)"
  [ -n "$ART" ] || die "خضر CI ولا أثرَ taxo-admin-apk — اقرأ وظيفةَ «حزمةُ تطبيق المشرف»"
fi
WORK="$(mktemp -d)"; trap 'rm -rf "$WORK"' EXIT
api -L "https://api.github.com/repos/$REPO/actions/artifacts/$ART/zip" -o "$WORK/a.zip"
unzip -q -o "$WORK/a.zip" -d "$WORK"
APK="$WORK/taxo-admin.apk"
[ -s "$APK" ] || die "الأثرُ بلا taxo-admin.apk"
say "  ✓ الحزمة: $(stat -c%s "$APK") بايت"

# apksigner: على ويندوز لا يوجد إلا `.bat` فيسقط نمطُ `publish-admin-apk.sh` صامتاً (ذاكرةُ «نشرُ حزمة المشرف») — شِمٌّ مؤقّتٌ يعالجه
if ! ls "${ANDROID_HOME:-$HOME/Android/Sdk}"/build-tools/*/apksigner >/dev/null 2>&1; then
  bat="$(ls "${LOCALAPPDATA:-/c/Users/$USER/AppData/Local}"/Android/Sdk/build-tools/*/apksigner.bat 2>/dev/null | sort -V | tail -1 || true)"
  [ -n "$bat" ] || die "لا apksigner — لا يُقاس التوقيعُ فلا يُنشر"
  mkdir -p "$WORK/sdk/build-tools/x"
  printf '#!/usr/bin/env bash\nexec cmd.exe //c "%s" "$@"\n' "$(cygpath -w "$bat")" > "$WORK/sdk/build-tools/x/apksigner"
  chmod +x "$WORK/sdk/build-tools/x/apksigner"
  export ANDROID_HOME="$WORK/sdk"
fi

say "── ٣) النشرُ إلى صفحته المحميّة (الإصدار ${CODE})"
bash "$ROOT/scripts/publish-admin-apk.sh" "$APK" "1.0 (${CODE})" "$CODE"

say "── ٤) قراءةُ المنشور"
sleep 7
after="$("$SSH" -i "$KEY" -o BatchMode=yes -o ConnectTimeout=20 "$HOST" \
  'id=$(docker ps -q --filter label=com.docker.compose.service=backend | head -1); docker exec "$id" cat /app/var/documents/_admin_app/taxo-admin.json' \
  < /dev/null | js 'process.stdout.write(String(j.version_code||0))')"
[ "$after" = "$CODE" ] || die "المنشورُ بعد النشر $after لا $CODE"
say "✓ تطبيقُ المشرف: ${published} ⇐ ${after} — يظهر شريطُ «إصدارٌ جديد» في التطبيق المثبَّت"
