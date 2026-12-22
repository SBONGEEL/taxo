# خطّةُ ترتيب الحاسوب — المرحلة ١ (خطّةٌ فقط، لم يُنقل شيء) — أمرُ المالك ٢٢/١٢ البند ٣

**الحال**: تنتظر موافقةَ المالك. **لم يُنقل ولم يُحذف شيءٌ في هذه المرحلة.** المقاساتُ ٢٢/١٢ (`robocopy /L`، قراءةٌ فقط) في مسودة الجلسة `sizes.csv`.

## ⚠ أوّلاً — القرص D: شبهُ ممتلئ
**المتاح ٢ غ.ب من ٤٧٧** (تحت ٨٪ ⇐ يُبلَّغ فوراً، الأمر ١٤). والنقلُ داخل D: **إعادةُ تسميةٍ فوريّةٌ لا تحتاج مساحة**؛ أمّا النقلُ من C: إلى D: فمستحيلٌ
حتى يُفرَّغ D:. ولا يُحذف من D: شيءٌ إلا بقرار المالك من القائمة أدناه.

## الشكلُ المقترح (كلُّه على D: — إعادةُ تسمية، لا نسخ)
```
D:\Projects\<المشروع>\        الشيفرة والوثائق والتصاميم والوسائط لكلِّ مشروع
D:\Projects\_archive\         الأشجارُ القديمة والنسخُ السطحيّة والتجارب
D:\Backups\                   نسخُ TAXO ونسخُ الهاتف ونسخُ المشاريع
D:\Secrets\                   الأسرارُ والمفاتيح (بعد موافقة المالك وحدَها، بالصلاحيّات نفسِها)
D:\Media\                     ما يشترك فيه أكثرُ من مشروع (تصيير، أصوات، تحليلُ فيديو)
D:\Tools\                     الأدواتُ وحزمُ التطوير والمحاكيات (Android SDK، AVD، Gradle، Flutter)
D:\Personal\                  الملفّاتُ الشخصيّة (تُرتَّب بلا حذف، والمكرَّرُ يُبلَّغ فقط)
```
**ويبقى على C: كما هو**: قرصا WSL (‏40.8 غ.ب، وفيه أشجارُ TAXO الحيّة) وDocker (‏74.4 غ.ب)، وOneDrive (‏42.2 غ.ب، وفيه الخزنة)، و`.taxo-secrets`،
و`taxo-backups-c` و`taxo-deploy-logs` (يكتب فيهما الرفع).

## الجدول — المصدر ⇐ الموضع (الحجم غ.ب · القرص)
| المصدر | الموضعُ الجديد | الحجم | القرص |
|---|---|---|---|
| `D:\prj\<كلُّ مشروع>` (aqlim, araqa list, araqa-ta, Bassit, dro-gps, FALAQ, HU-01, Kizo, lawh-site, MADAD, Masari HR, miqat, OREN, Oro, qamra, raff, wisam-02, wsam-01, ZERO, حولاتي, A-01, GAH) | `D:\Projects\<الاسم>` | 0–15.1 | نفسُه |
| `D:\prj\FAWRI` + `D:\fawri-*` + `D:\fawri-server-*.tar.gz` | `D:\Projects\FAWRI\` (حين يكون وكيلُ Fawri ساكناً وحدَه) | 17.2 + 35.3 + 2.3 | نفسُه |
| `D:\prj\TAXO` (المؤشِّر، ووكيلُ التسويق يعمل فيه) | **يبقى** — أو `D:\Projects\TAXO` مع وصلة (junction) في المكان القديم | 10.1 | نفسُه |
| `D:\TAXO-marketing` `D:\TAXO-render` `D:\video-analysis` `D:\voice-tts` `D:\taxo-play` `D:\taxo-cars-*` `D:\taxo-map-data` `D:\taxo-widgets-apk` `D:\taxo-apks-1409` | `D:\Projects\TAXO\media\` و`…\builds\` | ≈ 25 | نفسُه |
| `D:\prj\TAXO-0` `TAXO-wt-*` `TAXO-deploy-*` `D:\taxo-v43` `D:\taxo-o1415` `D:\prj\_a3probe` `_ext` `New folder` `ZERO OT` `video-studio`(فارغ) | `D:\Projects\_archive\` | ≈ 5.5 | نفسُه |
| `D:\مشاريع\*` (٢٢ مشروعاً قديماً، آخرُ تعديل ٧/٨) | `D:\Projects\_archive\مشاريع-2026\` | 31.8 (منها `my` 17.5 شخصيّ ⇐ `D:\Personal`) | نفسُه |
| `D:\Baseet` `D:\Dron` `D:\mshoar` `D:\lawh-fieldwork` `D:\dev\baseet-install` | `D:\Projects\<الاسم>` | 1.8 · ? · 0.6 · 0.5 · 0.02 | نفسُه |
| `D:\taxo-backups` · `D:\نسخة احتياطية` | `D:\Backups\taxo` · `D:\Backups\…` | 65.5 · ? | نفسُه |
| `D:\هاتفي` | `D:\Personal\هاتفي` | 63.9 | نفسُه |
| `D:\taxo-secrets` `D:\taxo-keys` `D:\keys` | `D:\Secrets\` — **بموافقة المالك وحدَها** | صغيرة | نفسُه |
| `D:\taxo-tools` `D:\taxo-sdk` `D:\gradle-home` `D:\Odin3_v3.14.4` `D:\.pnpm-store` `D:\npm-cache` `D:\dev\cargo` `D:\dev\rustup` | `D:\Tools\…` | 19.1 · 3.0 · 1.5 · … | نفسُه |
| `D:\avd` `avd2`…`avd5` `avd-hw` `taxo-hw` | `D:\Tools\Android\avd\…` | ≈ 34.5 | نفسُه |
| `D:\مجلد جديد` (برامجُ محمولة ومثبِّتات + قوالبُ تصميم + TAXO قديم) | `D:\Tools\installers\` · `D:\Personal\تصاميم\` · `_archive` | 21.8 | نفسُه |
| `D:\New folder\ai` · `D:\ai` | `D:\Tools\ai-models\` | 15.6 | نفسُه |
| `D:\تصميم` `D:\تطبيقات` `D:\3مجلد جديد` `D:\مجلد جديد (2)` | `D:\Personal\…` | ≈ 5.9 | نفسُه |
| `D:\محذوفات` `D:\c-overflow-20261120` `D:\tmp*` `D:\taxo-tmp` `D:\taxo-scratch` `D:\pc-scan` `D:\d` | `D:\Personal\_مراجعة\` (قائمةُ حذفٍ للمالك) | ≈ 11 | نفسُه |
| `D:\taxo-stress` | `D:\Projects\TAXO\stress` | صغير | نفسُه |
| `C:\Users\loly3\AndroidStudioProjects` `CascadeProjects` `ZCodeProject` `my_first_win_app` `nova` `Marsa-Setup` `eqlem-signing` `taxo-apk-build` `taxo-places-local` `taxo-play*` `TAXO-BACKUP` | `D:\Projects\…` | ≈ 1 | **C: ⇐ D:** (نسخٌ ثمّ تحقّقٌ ثمّ حذفُ الأصل) — بعد تفريغ D: |

## ما ينكسر بكلِّ نقلٍ وكيف يُصلح
1. **`D:\taxo-backups`** — مكتوبٌ في `scripts/backup-fetch.sh` و`scripts/pitr/fetch-pc.sh` و`restore-test.sh` و`restore-files-test.sh` و`scripts/pull-backup.ps1`
   و`scripts/deploy.sh` و`deploy-targets/algeria.conf` و`tools/stress/*` و`tools/libya-launch/backup-now.sh`، وفي `CLAUDE.md` و`WORKTREE-DEVICES.md`
   و`SCHEDULED-CHECKS.md` و١٨ ملفَّ ذاكرة. **الإصلاح**: وصلةٌ `mklink /J D:\taxo-backups D:\Backups\taxo` فلا ينكسر شيء، ثمّ تغييرُ الافتراضيّ في
   الشيفرة بإيداعٍ وCI (لا رفعَ للخادم لأن الملفّاتِ تعمل على الحاسوب). **ويُنقل وجالبُ النسخ لا يعمل** (`backup-fetch-single-runner`).
2. **`D:\prj\TAXO`** — المؤشِّرُ ومجلّدُ وكيل التسويق (`video-studio/` يُكتب فيه)، **ومهمّتان مجدولتان** في ويندوز (`TAXO-FB-Stories` ⇐ `cron.cmd`،
   و`TAXO-fb-token-check`)، **ومفتاحُ ذاكرة Claude** (`.claude\projects\D--prj-TAXO` يُشتقّ من المسار — نقلُه يُنسي الذاكرةَ إلا إن نُقل مجلّدُها
   معه). **التوصية**: يبقى في مكانه؛ أو يُنقل آخراً مع وصلةٍ في القديم وتحديثِ المهمّتين ونسخِ مجلّد الذاكرة إلى المفتاح الجديد.
3. **المحاكيات** — `.android\avd\*.ini` فيها `path=D:\avd\…` و`D:\avd2..5` و`D:\prj\miqat\.avd\…` ⇐ يُعدَّل سطرُ `path=` لكلِّ واحد.
4. **أشجارُ git** — أشجارُ WSL الحيّة لا تتأثّر (داخل قرص WSL). والأشجارُ الويندوزيّة القديمة (`TAXO-wt-*` و`TAXO-deploy-*`) ملفُّ `.git` فيها يشير إلى
   `D:\prj\TAXO\.git\worktrees\…` ⇐ `git worktree repair` بعد النقل. والمستودعاتُ المستقلّة (miqat وغيرُه) تنتقل بلا إصلاح.
5. **اختصاراتُ سطح المكتب** — «بسيط» و«العودة إلى ويندوز» ⇐ `D:\dev\baseet-install\baseet.exe` ⇐ تُحدَّث. واختصارُ «القرص D» لا يتأثّر.
6. **مهمّةُ TaskbarX** تشير إلى `Downloads\taskbarx-1-7-8-0` **وهو غيرُ موجودٍ الآن** (المجلّدُ في `D:\مجلد جديد`) ⇐ **مكسورةٌ قبل أيِّ نقل**.
7. **Docker وWSL** — قرصاهما على C: ولا يُنقلان في هذه الخطّة. **والخادمُ لا يذكر مساراتِ الحاسوب** (النسخُ تُسحب من الحاسوب) ⇐ لا تغييرَ عليه.
8. **Gradle وpnpm وnpm على D:** (`D:\gradle-home` و`.pnpm-store` و`npm-cache`) — يُفحص أين ضُبطت (WSL أو المشاريع) قبل نقلها، أو تُنقل بوصلة.
9. **وكيلُ Fawri** — `D:\prj\FAWRI` و`fawri-avd` و`fawri-sdk` و`fawri-e2e` و`fawri-paytest` ⇐ لا تُمسّ وهو يعمل؛ ويُنسَّق معه.
10. **الخزنة والأسرار** — `OneDrive\Desktop\TAXO-VAULT.kdbx` و`.taxo-secrets` لا تُنقل؛ و`D:\taxo-secrets` وأخواتُها بموافقة المالك وحدَها.

## الترتيب (الأقلُّ خطراً أوّلاً، وTAXO آخراً)
١ الملفّاتُ الشخصيّة والتصاميم ⇐ ٢ مشاريعُ `D:\مشاريع` القديمة ⇐ ٣ مشاريعُ `D:\prj` المستقلّة (كلٌّ بعد التأكّد أن لا وكيلَ فيه) ⇐ ٤ الأدوات وSDK
⇐ ٥ المحاكيات ⇐ ٦ Fawri (بتنسيق) ⇐ ٧ النسخ (بوصلة) ⇐ ٨ TAXO. وبعد كلِّ نقل: فتحُ المشروع وبناؤه و`git status`/`fsck`، **وإن تعطّل شيءٌ يُرجَع فوراً**.

## قائمةُ قرارات المالك (لا يُحذف شيءٌ منها إلا بقوله)
| المرشّح | الحجم | ما هو |
|---|---|---|
| `D:\dev\target` | 46.6 | مخرجاتُ بناء Rust (تُعاد بالبناء) |
| `D:\avd` `avd2`–`avd5` `avd-hw` | ≈ 34.5 | محاكياتٌ قديمة (Taxo_A16 في avd5 حديث) |
| `D:\fawri-avd` `fawri-sdk` `fawri-server-*.tar.gz` | 37.6 | لوكيل Fawri — قرارُه معه |
| `C:\…\.cache\huggingface` | 33.4 | نماذجُ ذكاءٍ اصطناعيّ منزَّلة (تُعاد بالتنزيل) |
| صورُ Docker لمشاريعَ أخرى بلا حاوية | ≈ 15.4 | Fawri وoro وaraqa وtajora… + `taxosuper-app-api` (1.25، يوليو — قد يكون النسخةَ الوحيدة) |
| `D:\New folder\ai` | 15.6 | نماذج/ملفّات ذكاءٍ اصطناعيّ |
| `D:\محذوفات` · `D:\c-overflow-20261120` | 5.8 · 4.3 | ما نُقل سابقاً للحذف · فائضُ C: في ٢٠/١١ |
| Flutter مكرَّر (`Downloads\flutter-3-44-7` و`D:\مجلد جديد\flutter_windows_3.44.1`) | ≈ 6.5 | نسختان |
| `.gradle` و`ms-playwright` و`uv` على C: | 4.1 · 1.8 · 3.8 | ذاكرةٌ مؤقّتةٌ تُعاد (uv يستعمله خادمُ FreeCAD الآن) |
