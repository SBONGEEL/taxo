#!/usr/bin/env bash
# **الموقعُ المبنيُّ كما يخدمه نجينكس الإنتاج** (أمرُ المالك ٢٠٢٦-١٢-٢٢) — صورةُ الإنتاج نفسُها (`docker-compose.prod-tunnel.yml`) بإعدادها
# نفسِه على `landing/` المبنيّ، بلا خلفيّةٍ ولا شبكةٍ إلى الإنتاج. **إعدادٌ لا يقرؤه نجينكس يُسقط الموقعَ كلَّه، ولا حارسَ ساكنٌ يراه.**
#
#   ( cd site && npm ci && npm run build ) && bash scripts/tests/landing-serves.test.sh
#
# ١) `/download` بلا تشغيل JavaScript: الإصدارُ والبصمةُ والمعاينة، ولا «لم يُنشر» ولا أمرُ إدراجٍ باقٍ. ٢) بلا حقائق: «—» لا صفحةُ ٤٠٤.
# ٣) ملفّاتُ الحقائق لا تُطلب من الخارج. ٤) `/i/<الرمز>` والخلفيّةُ ساقطة: التحويلُ إلى المتجر نفسُه — ملصقٌ مطبوعٌ لا يتعطّل.
set -uo pipefail
cd "$(dirname "$0")/../.."
command -v docker >/dev/null 2>&1 || { echo "✗ landing-serves — لا docker هنا: لم يُقَس"; exit 1; }
[ -f landing/download.html ] || { echo "✗ landing-serves — landing/download.html غيرُ مبنيّ (npm run build في site/)"; exit 1; }
IMAGE="$(grep -A2 '^  landing:' docker-compose.prod-tunnel.yml | sed -n 's/^ *image: *//p')"
[ -n "$IMAGE" ] || { echo "✗ landing-serves — صورةُ landing غيرُ مقروءة من compose"; exit 1; }
pass=0; fail=0
ok()  { printf '  ✓ %s\n' "$1"; pass=$((pass+1)); }
bad() { printf '  ✗ %s\n' "$1"; fail=$((fail+1)); }
T="$(mktemp -d)"; NAME="taxo-landing-test-$$"; PORT="${LANDING_TEST_PORT:-18080}"
trap 'docker rm -f "$NAME" >/dev/null 2>&1; rm -rf "$T"' EXIT
cp -r landing "$T/html"; rm -rf "$T/html/downloads"; mkdir -p "$T/html/downloads"
chmod -R a+rX "$T"
docker run -d --name "$NAME" --add-host backend:127.0.0.1 -p "127.0.0.1:$PORT:80" \
  -v "$T/html:/usr/share/nginx/html:ro" -v "$PWD/landing/nginx.conf:/etc/nginx/conf.d/default.conf:ro" "$IMAGE" >/dev/null || exit 1
up=0; for _ in $(seq 1 20); do curl -fsS -o /dev/null "http://127.0.0.1:$PORT/" 2>/dev/null && { up=1; break; }; sleep 0.5; done
printf '\n  الموقعُ كما يخدمه نجينكس (%s)\n\n' "$IMAGE"
[ "$up" = 1 ] && ok "الإعدادُ يُقرأ والرئيسيّةُ تُخدم" || { bad "نجينكس لم يقم"; docker logs "$NAME" 2>&1 | tail -5; exit 1; }
get() { curl -sS "http://127.0.0.1:$PORT$1"; }
code() { curl -sS -o /dev/null -w '%{http_code}' "http://127.0.0.1:$PORT$1"; }

bare="$(get /download)"
[ "$(code /download)" = 200 ] && ok "/download بلا حقائق: 200" || bad "/download بلا حقائق: $(code /download)"
printf '%s' "$bare" | grep -qE 'data-field="version_name"[^>]*>—<' && ok "وخانتُها «—» لا صفحةُ ٤٠٤" || bad "خانةُ الإصدار بلا حقائق: $(printf '%s' "$bare" | grep -o 'data-field="version_name"[^/]*' | head -1)"

sha="$(printf taxo | sha256sum | cut -d' ' -f1)"
cat > "$T/html/downloads/manifest.json" <<JSON
{"apps":[{"key":"rider","file":"taxo-rider.apk","version_name":"9.8.7654","version_code":7654,"built_at":"2026-12-21T01:03:55Z","size_bytes":10485760,"sha256":"$sha"},
 {"key":"driver","file":"taxo-driver.apk","version_name":"9.8.7654","version_code":7654,"built_at":"2026-12-21T01:03:55Z","size_bytes":10485760,"sha256":"$sha"}]}
JSON
python3 scripts/download_facts.py "$T/html/downloads" >/dev/null; chmod -R a+rX "$T"
page="$(get /download)"
# **الراكبُ من Google Play وحدَه** (أمرُ المالك ٢٠٢٦-١٢-٢٨): زرُّه المخبوزُ إلى تطبيقه في المتجر، ولا ملفَّ له في الصفحة ولا رقمَ حزمةٍ في المعاينة
[ "$(printf '%s' "$page" | grep -c 'class="get" href="https://play.google.com/store/apps/details?id=ly.tajora.rider"')" = 1 ] && ok "زرُّ الراكب إلى Google Play" || bad "زرُّ الراكب ليس إلى المتجر"
! printf '%s' "$page" | grep -q 'taxo-rider.apk' && ok "ولا رابطَ لملفّ الراكب" || bad "رابطُ ملفّ الراكب ما زال في الصفحة"
[ "$(printf '%s' "$page" | grep -oE 'data-field="version_name"[^>]*>9\.8\.7654<' | wc -l)" = 1 ] && ok "الإصدارُ في نصِّ بطاقة الكبتن وحدَها بلا تشغيل" || bad "الإصدارُ ليس في نصِّ الصفحة"
[ "$(printf '%s' "$page" | grep -o ">$sha<" | wc -l)" = 1 ] && ok "والبصمةُ كاملةً فيها" || bad "البصمةُ ليست في نصِّ الصفحة"
printf '%s' "$page" | grep -E 'og:description' | grep -v 'الراكب 9.8' | grep -q 'الكبتن 9.8.7654 (7654)' && ok "ومعاينةُ الرابط (og:description) بالإصدار" || bad "og:description: $(printf '%s' "$page" | grep 'og:description')"
! printf '%s' "$page" | grep -q '<!--#' && ok "ولا أمرَ إدراجٍ يصل الزائر" || bad "أمرُ إدراجٍ وصل الزائر"
! printf '%s' "$page" | grep -q 'لم يُنشر ملفُّ\|تعذّرت قراءةُ بيانات' && ok "ولا «لم يُنشر» في النصّ" || bad "نصُّ «لم يُنشر» ما زال في الصفحة"
[ "$(code /downloads/facts/rider.version_name.txt)" = 404 ] && ok "ملفُّ الحقائق لا يُطلب من الخارج" || bad "ملفُّ الحقائق مكشوف: $(code /downloads/facts/rider.version_name.txt)"
[ "$(code /downloads/manifest.json)" = 200 ] && ok "والبيانُ كما كان" || bad "manifest.json: $(code /downloads/manifest.json)"

to="$(curl -sS -o /dev/null -w '%{http_code} %{redirect_url}' "http://127.0.0.1:$PORT/i/MDB7K2QX")"
case "$to" in "302 https://play.google.com/store/apps/details?id=ly.tajora.rider&referrer=taxo_ref%3DMDB7K2QX") ok "رابطُ الدعوة والخلفيّةُ ساقطة: إلى المتجر برمزه";; *) bad "رابطُ الدعوة: $to";; esac

printf '\n  %s ناجح · %s ساقط\n' "$pass" "$fail"
[ "$fail" -eq 0 ]
