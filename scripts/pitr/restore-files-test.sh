#!/usr/bin/env bash
# **إثباتُ ما ليس القاعدةَ في النسخة** (قرارُ المالك الثالث/٦، ٢٠٢٦-١٢-٠٩) — على الحاسوب، بعد `fetch-pc.sh`، وقرينُ `restore-test.sh`:
#   bash scripts/pitr/restore-files-test.sh <بيانُ الوثائق الحيّة من الخادم> [<ختمُ الإعداد>]
# (١) **الوثائق**: تُستعاد من `D:\taxo-backups\pitr\docs` إلى مجلّدٍ مؤقّت (نسخاً فعليّاً لا قراءةً في مكانها)، وتُقارن ببيانٍ أُخذ من الحيّ
#     (`sha256  ./مسار` لكلِّ ملفّ): **كلُّ ملفٍّ حيٍّ موجودٌ ببصمته نفسِها** — والزائدُ في المرآة مسموحٌ ومعدود (المرآةُ لا تحذف).
# (٢) **الإعداد**: يُفكّ أحدثُ ملفٍّ (أو المسمّى) بعبارة الحاسوب، ويُثبَت أنّ فيه `.env` بأسطرٍ و`~/secrets` بملفّي النفق وجلسةَ واتساب.
# **ولا يطبع اسمَ ملفٍّ ولا محتوى**: أعدادٌ وبصمةٌ إجماليّةٌ وحدَها. والمؤقّتُ يُمحى في كلِّ حال.
set -Euo pipefail
PC="${TAXO_PITR_PC:-/mnt/d/taxo-backups/pitr}"
PASS="${TAXO_BACKUP_PASS:-/mnt/c/Users/loly3/.taxo-secrets/offsite-backup.passphrase}"
LIVE="${1:?بيانُ الوثائق الحيّة (sha256sum من /app/var/documents)}"
CFG="${2:-}"
T="$(mktemp -d "${TMPDIR:-/tmp}/taxo-files-restore.XXXXXX")"; chmod 700 "$T"
trap 'rm -rf "$T"' EXIT
ok=1

# ١) الوثائق
t0=$(date +%s)
mkdir -p "$T/docs"; cp -a "$PC/docs/." "$T/docs/"
( cd "$T/docs" && find . -type f -print0 | sort -z | xargs -0 -r sha256sum ) > "$T/restored.sha"
live_n=$(wc -l < "$LIVE"); rest_n=$(wc -l < "$T/restored.sha")
missing=$(comm -23 <(sort "$LIVE") <(sort "$T/restored.sha") | wc -l)
extra=$(comm -13 <(sort "$LIVE") <(sort "$T/restored.sha") | wc -l)
echo "docs_restore_seconds=$(( $(date +%s) - t0 )) live=$live_n restored=$rest_n missing_or_changed=$missing extra_in_mirror=$extra"
echo "docs_live_digest=$(sort "$LIVE" | sha256sum | cut -c1-16) docs_restored_digest_of_live_subset=$(comm -12 <(sort "$LIVE") <(sort "$T/restored.sha") | sha256sum | cut -c1-16)"
if [ "$missing" = 0 ] && [ "$live_n" -gt 0 ]; then echo "✓ الوثائقُ المستعادة: كلُّ ملفٍّ حيٍّ ($live_n) موجودٌ ببصمته"; else echo "✗ الوثائق: $missing ملفّاً حيّاً غائبٌ أو مختلف"; ok=0; fi

# ٢) الإعداد المشفَّر
[ -n "$CFG" ] || CFG="$(ls -1 "$PC/config" | grep -E '^20.*Z\.tar\.gz\.gpg$' | sort | tail -1)"; CFG="${CFG%.tar.gz.gpg}"
f="$PC/config/$CFG.tar.gz.gpg"
if [ ! -s "$f" ]; then echo "✗ لا إعدادَ مشفَّراً على الحاسوب ($CFG)"; ok=0
else
  mkdir -p "$T/cfg"
  if gpg --batch --quiet --pinentry-mode loopback --passphrase-file "$PASS" -d "$f" 2>/dev/null | tar -xzf - -C "$T/cfg"; then
    envl=$(tar -xOf "$T/cfg/env.tar" 2>/dev/null | grep -c '=' || true)
    tun=$(tar -tf "$T/cfg/secrets.tar" 2>/dev/null | grep -cE 'cloudflared/.*\.json$|tunnel-id$' || true)
    sec=$(tar -tf "$T/cfg/secrets.tar" 2>/dev/null | grep -vc '/$' || true)
    wa=$(tar -tf "$T/cfg/whatsapp.tar" 2>/dev/null | grep -c 'creds.json$' || true)
    echo "config=$CFG bytes=$(stat -c %s "$f") env_lines=$envl secrets_files=$sec tunnel_files=$tun wa_creds=$wa"
    if [ "$envl" -ge 5 ] && [ "$tun" -ge 2 ] && [ "$wa" -ge 1 ]; then echo "✓ الإعدادُ يُفكّ بعبارة الحاسوب وفيه .env والنفقُ وجلسةُ واتساب"
    else echo "✗ الإعدادُ المفكوكُ ناقص"; ok=0; fi
  else echo "✗ الإعدادُ لا يُفكّ بعبارة الحاسوب"; ok=0; fi
fi
[ "$ok" = 1 ] && echo "✓ files-restore" || { echo "✗ files-restore"; exit 1; }
