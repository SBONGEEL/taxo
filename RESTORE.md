# RESTORE.md — إعادةُ الخادم من النسخة، وما لا يُنسخ وكيف يُعاد بناؤه

> **قرارُ المالك الثالث في النسخ (٢٠٢٦-١٢-٠٩)**، ونصُّه في `design/OWNER-2026-12-09-FOURTEENTH-ORDER.md`: يُنسخ **ثلاثةٌ لا رابعَ لها**،
> وكلُّ ما عداها **يُعاد بناؤه أو تنزيلُه** بالخطوات المكتوبة هنا. **فخطوةٌ غيرُ مكتوبةٍ هنا هي شيءٌ ضاع** — ومن أضاف مساراً إلى الخادم
> يضيف سطرَه إلى أحد الجدولين.

## ما يُنسخ (في كلِّ نسخة: نقطةِ الرفع، والليليّة، ونسخةِ الحاسوب، والخارجيّة)

| الجزء | ما فيه | على الخادم | على الحاسوب |
|---|---|---|---|
| **القاعدة** | كلُّ الجداول (المستخدمون والكباتن والمحافظ والدفتر والرحلات والاشتراكات والمؤسِّسون والحملات والتدقيق والإعدادات، و`map_places` أماكنُ المالك) | `/home/taxo/pitr/base/<STAMP>/` أساسٌ ليليّ + `/home/taxo/pitr/wal/` كلُّ مقطع | `D:\taxo-backups\pitr\base` و`\wal` |
| **الوثائقُ والصور** | المرفوعُ كلُّه (`taxo_documents` ⇐ `/app/var/documents`) — وفيه رسومُ المركبات المستوردة | `/home/taxo/pitr/docs/` مرآةٌ تزايديّة، **لا حذفَ فيها** | `D:\taxo-backups\pitr\docs` |
| **الإعدادُ الصغير — مشفَّراً** | `.env` · `~/secrets` كلُّه (وفيه `cloudflared/` و`tunnel-id` ملفّا النفق) عدا عبارةِ الفكّ وإذنِ Drive · جلسةُ واتساب (`taxo_wa_auth` ⇐ `/data`) عدا ذاكرةِ المتصفّح المؤقّتة | `/home/taxo/pitr/config/<STAMP>.tar.gz.gpg` | `D:\taxo-backups\pitr\config` |

**مفتاحُ الفكّ** (عبارةُ gpg) في موضعين لا ثالث: `/home/taxo/secrets/offsite-backup.passphrase` و`C:\Users\loly3\.taxo-secrets\offsite-backup.passphrase`
— **ولا يوضع في ما يفكّه**، ولا في Drive. والسكربتات: `scripts/pitr/base-backup.sh` (الخادم) · `fetch-pc.sh` (الحاسوب) · `restore-test.sh` (الإثبات).

## ما لا يُنسخ — وكيف يُعاد، **مقيساً لا مفترضاً**

| المستثنى | الحجم (٠٩/١٢) | يُعاد بـ | الإثبات أنه يُعاد |
|---|---:|---|---|
| **`/home/taxo/places`** — `places.sqlite` (البحث) · `places.mbtiles` (الخريطة) · `roads.sqlite` (الطرق) · `stats.json` · `arabic_stats.json` · `overture_release.txt` | 576 MB | سيرُ العمل **`.github/workflows/map-data.yml`** (OSM من Geofabrik + Overture، `places-search/build_index.py` ⇐ `postprocess.py` ⇐ `build_map_data.py` ⇐ tippecanoe) — ثمّ تنزيلُ الأثر `map-data` (يبقى ٤٠ يوماً) ونسخُ الملفّات إلى `/home/taxo/places/` | يعمل شهريّاً بالجدول (الثالث من كلِّ شهر)؛ آخرُ تشغيلٍ ناجح `47266091713` (٢٠٢٦-١٢-٠٤)، والملفّاتُ الحاليّة من `44688660319` (٢٠٢٦-١١-٢٠). **ولا تعديلَ لنا فيها**: أماكنُ المالك ومطاراتُه في جدول `map_places` — في القاعدة |
| واجهاتُ `dist/` الثلاث و`node_modules` (والمجلّداتُ المسمّاة `taxo_*_modules`) | ~1.3 GB | `docker compose … up -d --build` في البوّابة الرابعة | تُبنى من الإيداع **في كلِّ رفع** (الرفوع ٢٦–٢٨ مقيسة) |
| صورُ Docker | — | البناءُ نفسُه / السحبُ من السجلّ العامّ (`postgis/postgis:16-3.4` وغيرُها بإصدارها المثبَّت في compose) | كلُّ رفع |
| حزمُ الموقع `landing/downloads/*.apk` | 21 MB | `scripts/site-apks.sh` — من Google Play بتوقيعه | مقيسٌ في الرفوع (`check-apk.mjs`) |
| `.attic/` في الشجرة | 431 MB | **لا يُعاد ولا يُحتاج**: نسخٌ قديمةٌ لملفّاتٍ متتبَّعةٍ أزاحتها البوّابةُ الرابعة؛ أصلُها في تاريخ git | — |
| سكربتاتٌ عابرة `backend/taxo_*.py` وأخواتُها غيرُ المتتبَّعة | < 100 KB | لا تُحتاج للإعادة — أوامرُ تشغيلٍ لمرّةٍ واحدة | — |
| `backend/var/skin-seed/` | 7 MB | نسختُه في شجرة الحاسوب (`D:\prj\TAXO\backend\var\skin-seed`، ٣٧٠ ملفّاً)؛ **وما استُورد منه في الوثائق** (مُنسخ) | — |
| `backend/var/backups/` (نسخُ الواجهة القديمة) | 4 MB | حلّت محلَّها هذه النسخ | — |
| Redis (`taxo_redisdata`) | — | يبدأ فارغاً: حضورُ الكباتن ومفاتيحُ الحدود والطوابير — **لم يكن في أيِّ نسخةٍ قطّ** | — |
| السجلّات (`~/offsite-logs` · `~/pitr/logs` · سجلّاتُ الحاويات) والذاكرةُ المؤقّتة | — | لا تُعاد | — |
| ذاكرةُ متصفّح wwebjs (`Cache` · `Code Cache` · `GPUCache` · `CacheStorage` …) | ~20 MB | يملؤها المتصفّحُ وحدَه | — |

## الإعادةُ على خادمٍ جديد — بالترتيب

1. **الخادم**: مستخدمُ `taxo` وDocker، ثمّ `git clone` المستودع إلى `~/taxo` عند **الإيداع الذي كان على الخادم** (في آخر سجلِّ رفع: «إيداعُ الخادم»).
2. **من الحاسوب إلى الخادم**: `D:\taxo-backups\pitr\{base\<أحدث>,wal,docs,config\<أحدث>.tar.gz.gpg}` وعبارةُ الفكّ (بـ`scp` على OpenSSH ويندوز، فاصلُ ٧ ث).
3. **الإعداد**:
   ```bash
   gpg --batch --pinentry-mode loopback --passphrase-file ~/secrets/offsite-backup.passphrase -d <STAMP>.tar.gz.gpg | tar -xzf - -C /tmp/cfg
   tar -xf /tmp/cfg/secrets.tar -C ~            # ~/secrets كلُّه (النفق، taxo.env، مسؤولو اللوحة…)
   ln -sfn ~/secrets/taxo.env ~/taxo/.env       # ‎.env وصلةٌ إلى الأسرار، كما كانت (env.tar فيها نصُّه للمقارنة)
   ```
4. **القاعدة** إلى آخر لحظةٍ أو إلى دقيقةٍ بعينها — الآليّةُ نفسُها التي يقيسها `scripts/pitr/restore-test.sh`: يُفرد `base.tar.gz` و`pg_wal.tar.gz`
   في مجلّد `taxo_pgdata`، ويُكتب `recovery.signal` و`restore_command = 'gzip -dc /pitr/wal/%f.gz > %p'` (و`recovery_target_time` إن طُلبت دقيقة،
   مع `recovery_target_action = 'promote'`)، ثمّ تُشغَّل `db` وحدَها حتى `pg_is_in_recovery() = f`.
5. **الوثائق**: `docker run --rm -v taxo-app_taxo_documents:/d -v ~/pitr/docs:/m:ro alpine cp -a /m/. /d/`.
6. **جلسةُ واتساب**: `docker run --rm -v taxo-app_taxo_wa_auth:/data -v /tmp/cfg:/c:ro alpine tar -xf /c/whatsapp.tar -C /data`.
7. **الأماكن**: آخرُ أثرٍ لـ`map-data` (أو `gh workflow run map-data.yml` ثمّ تنزيلُه) ⇐ `/home/taxo/places/`.
8. **الرفع** بـ`scripts/deploy.sh` (البوّاباتُ كلُّها: تبني الواجهاتِ والصور، وتكتب مواعيدَ النسخ بـ`base-backup.sh setup`) ⇐ `scripts/site-apks.sh`.
9. **التحقّق**: العدُّ وبصماتُ الجداول كما يطبعها `restore-test.sh`، ومسارٌ حيٌّ من متصفّح.

## الإثبات

`restore-test.sh <أساس> <دقيقة UTC> <ملفُّ عدِّ الإنتاج وبصماته>` على الحاسوب، في حاويةٍ منفصلةٍ بلا منفذ: يطبع زمنَ الاستعادة والترحيلةَ والأعدادَ
وبصمةَ md5 لكلِّ جدولٍ من صفوفه كاملةً — ويسقط إن خالف شيءٌ الإنتاجَ عند تلك الدقيقة. **وسجلُّ آخرِ إثباتٍ في ملفِّ الأمر الرابعَ عشر**.
