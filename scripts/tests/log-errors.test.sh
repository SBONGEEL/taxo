#!/usr/bin/env bash
# **البوّابةُ ٦ تعدّ الخطأَ الحقيقيَّ وحدَه** — `scripts/log-errors.sh` في الاتجاهين، بلا خادمٍ ولا شبكة.
# ١) البلاغُ الكاذبُ مُعادٌ إنتاجُه: النمطُ القديمُ يعدّ سطرَ `telemetry/errors` — والجديدُ لا.
# ٢) وكلُّ خطأٍ كان يُعدّ ما زال يُعدّ (uvicorn ERROR · Traceback · استثناءٌ مسمّى · CRITICAL)، **و5xx يُعدّ جديداً**.
set -uo pipefail
cd "$(dirname "$0")/../.."
F="bash scripts/log-errors.sh"
pass=0; fail=0
ok()  { printf '  ✓ %s\n' "$1"; pass=$((pass+1)); }
bad() { printf '  ✗ %s\n' "$1"; fail=$((fail+1)); }
count() { printf '%s\n' "$1" | $F | grep -c . || true; }
old() { printf '%s\n' "$1" | grep -icE 'traceback|ERROR|CRITICAL' || true; }

printf '\n  البوّابةُ ٦ — أسطرُ الخطأ الحقيقيّة\n\n'

TELE='backend-1  | INFO:     172.18.0.9:0 - "POST /api/v1/telemetry/errors HTTP/1.1" 204 No Content'
[ "$(old "$TELE")" = "1" ] && ok "النمطُ القديمُ يعدّ مسارَ telemetry/errors — البلاغُ الكاذبُ مُعادٌ إنتاجُه" || bad "لم يُعَد إنتاجُ البلاغ القديم"
[ "$(count "$TELE")" = "0" ] && ok "والجديدُ لا يعدّه" || bad "الجديدُ يعدّ مسارَ telemetry/errors"
Q='backend-1  | INFO:     10.0.0.1:0 - "GET /api/v1/rides?error=1&critical=0 HTTP/1.1" 200 OK'
[ "$(count "$Q")" = "0" ] && ok "استعلامٌ فيه error/critical ليس خطأً" || bad "استعلامٌ عُدّ خطأً"
INFO='backend-1  | INFO:     Application startup complete.'
[ "$(count "$INFO")" = "0" ] && ok "سطرُ INFO عاديٌّ لا يُعدّ" || bad "INFO عُدّ"

for line in \
  'backend-1  | ERROR:    Exception in ASGI application' \
  'backend-1  | Traceback (most recent call last):' \
  'backend-1  | sqlalchemy.exc.IntegrityError: duplicate key value' \
  'backend-1  | CRITICAL: worker timeout' \
  'backend-1  | error: something failed'; do
  [ "$(count "$line")" = "1" ] && ok "يُعدّ: ${line#*| }" || bad "فات: ${line#*| }"
done
S500='backend-1  | INFO:     10.0.0.1:0 - "POST /api/v1/rides HTTP/1.1" 500 Internal Server Error'
[ "$(count "$S500")" = "1" ] && ok "ردُّ 500 يُعدّ" || bad "ردُّ 500 فات"
S503='backend-1  | INFO:     10.0.0.1:0 - "GET /api/v1/config HTTP/1.1" 503 Service Unavailable'
[ "$(old "$S503")" = "0" ] && [ "$(count "$S503")" = "1" ] && ok "ردُّ 503 بلا كلمة خطأ: القديمُ يفوته والجديدُ يعدّه — البوّابةُ أشدّ" || bad "503 لم يُعدّ"
E500='backend-1  | INFO:     10.0.0.1:0 - "POST /api/v1/telemetry/errors HTTP/1.1" 502 Bad Gateway'
[ "$(count "$E500")" = "1" ] && ok "ومسارُ telemetry/errors نفسُه بردِّ 5xx يُعدّ" || bad "telemetry/errors بـ502 فات"
MIX="$TELE
backend-1  | Traceback (most recent call last):
$INFO
$S500"
[ "$(count "$MIX")" = "2" ] && ok "سجلٌّ مختلط: سطران من أربعة" || bad "السجلُّ المختلط: $(count "$MIX")"

printf '\n  %s ناجح · %s ساقط\n' "$pass" "$fail"
[ "$fail" -eq 0 ]
