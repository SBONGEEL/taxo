# أوصافُ مجموعة TAXO الرسميّة — السياراتُ الأربعُ والعشرون الباقية (لـChatGPT أو Gemini)

أمرُ المالك ٢٠٢٦-١٢-١٧ («أولاً»): «جرّب أداةً محلّيّةً مجّانيّة… فإن لم تكن الجودةُ مطابقةً فجهّز ملفَّ أوصافٍ لكلِّ سيارة لأصنعها بـChatGPT أو Gemini».
**جُرّبت المحلّيّةُ ولم تطابق** (التفصيلُ في «التجربة» أسفل) — **فهذا الملفّ**. الأساسُ نصُّ حزمة المالك نفسِها
(`design/cars-reference/TAXO_vehicle_production_pack.zip` ‏`prompts/vehicle_prompts.txt`) لم يُغيَّر منه حرف، وزيدت عليه السياراتُ الجديدة.

## المجموعة: ثلاثون سيارة

| الفئة | المعتمدةُ (موجودة، لا تُعاد) | الجديدة هنا | المجموع |
|---|---|---|---|
| نادرة | برق، أفق، سحاب | ٧ | ١٠ |
| ممتازة | ليل | ٩ | ١٠ |
| ذهبية | صقر، **المؤسِّس** (بستّة ألوان) | ٨ | ١٠ |

**ولكلِّ سيارةٍ صورتان**: المتجرُ (٢٠٤٨×١٢٨٠) والخريطةُ (١٠٢٤×١٠٢٤). فالمطلوبُ **٤٨ صورة**. وكلُّ صورةٍ تُولَّد **وحدَها** (لا لوحةً مجمَّعة).

## طريقةُ الاستعمال (خطوةً خطوة)

1. افتح محادثةً جديدةً في ChatGPT (أو Gemini) **لكلِّ سيارة**، وأرفق صورةَ «برق» المعتمدة مرجعاً للأسلوب
   (`design/cars-reference/processed/tx-rare-barq-store.png`).
2. الصق **الوصفَ الأساسيّ** ثمّ **وصفَ السيارة** ثمّ **إضافةَ المتجر** — صورةٌ واحدة.
3. في الرسالة التالية في المحادثة نفسِها: «الآن السيارةُ نفسُها بالضبط» + **إضافةَ الخريطة** — صورةٌ ثانية.
4. احفظ الصورتين باسم السيارة (`tx-<الفئة>-<المفتاح>-store.png` و`-map.png`) في `design/cars-reference/new/` — **وأنا أُكمل الباقي**: القصّ بالشفافيّة،
   ومحوُ أيِّ هالة، والظلّ، والمقياسُ الموحَّد، والفحصُ على ٤٠ بكسل، والترحيلةُ والمتجر — كما صُنع بالستِّ المعتمدة.
5. **إن ظهر في صورةٍ نصٌّ أو شعارٌ أو شارةُ ماركة**: أعِد توليدَها، أو اتركها لي فأمحوها إن كانت صغيرة.

## الوصفُ الأساسيّ (يُلصق أوّلاً في كلِّ سيارة — نصُّ الحزمة)

```text
Studio product render of an original TAXO concept car, premium modern design, clean surfaces, realistic automotive paint with soft reflections, thin orange (#F05A28) LED light strip across the front, one small orange accent line under the doors or on the mirror edge, high-end automotive studio lighting, softbox reflections, soft contact shadow, isolated on transparent background, ultra-detailed photorealistic CGI, no logos, no text, no watermark, no brand emblems, not resembling any real car brand or identifiable production vehicle.
```

**ما يُتجنَّب** (يُلصق في Gemini حقلاً سلبيّاً، أو في آخر الوصف في ChatGPT بعد «Avoid:»):

```text
logo, text, letters, numbers, watermark, brand emblem, recognizable real car, cartoon, toy, low poly, plastic look, distorted wheels, floating objects, extra wheels, background scenery, people, taxi roof sign.
```

**إضافةُ المتجر:**

```text
Front three-quarter view, camera slightly below beltline, entire vehicle fully inside frame with comfortable padding, consistent studio camera and scale, 2048x1280 PNG, genuine transparent alpha background.
```

**إضافةُ الخريطة:**

```text
Perfectly top-down orthographic view, nose pointing up, no perspective, clear readable light glazing, visible front and rear lights, glossy roof highlight, crisp clean silhouette, very soft contact shadow, designed to read clearly at 40 pixels, 1024x1024 PNG, genuine transparent alpha background.
```

**لمسةُ كلِّ فئة** (من الحزمة، وتبقى واحدةً داخل الفئة): **النادرةُ** بلا كروم ولمسةٌ سماويّةٌ خفيفة · **الممتازةُ** طلاءٌ لؤلؤيٌّ وإطارُ نوافذَ كروميٌّ رفيع وشريطٌ
أماميٌّ كامل ولمسةٌ بنفسجيّةٌ باهتة · **الذهبيّةُ** عجلاتٌ أكبرُ مصقولة وضوءان أماميّان مزدوجان وخطٌّ لامعٌ أسفل الأبواب وتفاصيلُ ذهبيّةٌ هادئة.

## السياراتُ الجديدة — وصفُ كلِّ واحدة (يُلصق ثانياً)

### نادرة (٧)

| # | الاسم | المفتاح | الوصف |
|---|---|---|---|
| 1 | نسيم | `nasim` | `Rare: compact rounded city hatchback, short overhangs, friendly short headlights, restrained sky-blue accent detail, no chrome, light and nimble proportions.` |
| 2 | شهاب | `shihab` | `Rare: small sporty four-door sedan with a short tail, narrow slanted headlights, restrained sky-blue accent detail, no chrome, crisp shoulder line.` |
| 3 | ريم | `reem` | `Rare: compact soft-edged crossover, slightly raised ride height, short front light signature, subtle sky-blue detail, no chrome, gentle rounded roof.` |
| 4 | موج | `mawj` | `Rare: compact family people-carrier (MPV) with a tall glasshouse and sliding rear door line, short front light signature, subtle sky-blue detail, no chrome.` |
| 5 | واحة | `waha` | `Rare: compact estate/wagon, flat roofline extending to an upright tailgate, short front light signature, subtle sky-blue detail, no chrome, practical proportions.` |
| 6 | سنا | `sana` | `Rare: small five-door fastback with a smoothly sloping rear, slim headlights, restrained sky-blue accent detail, no chrome, clean aerodynamic surfaces.` |
| 7 | ندى | `nada` | `Rare: tiny two-door city car, very short length, tall cabin, round-cornered body, short front light signature, subtle sky-blue detail, no chrome.` |

### ممتازة (٩)

| # | الاسم | المفتاح | الوصف |
|---|---|---|---|
| 8 | سراب | `sarab` | `Premium: long low estate/wagon, roof remains level to the rear, pearl paint, fine chrome window surround, full-width front light strip, faint violet accent.` |
| 9 | جبل | `jabal` | `Premium: tall squared powerful SUV, pearl paint, fine chrome window surround, full-width front light strip, faint violet accent.` |
| 10 | بحر | `bahr` | `Premium: long elegant executive sedan with a calm horizontal body line, pearl paint, fine chrome window surround, full-width front light strip, faint violet accent.` |
| 11 | أثير | `athir` | `Premium: sleek electric four-door fastback, flush door handles, closed smooth front, pearl paint, fine chrome window surround, full-width front light strip, faint violet accent.` |
| 12 | رعد | `raad` | `Premium: muscular mid-size crossover with pronounced wheel arches and a strong shoulder, pearl paint, fine chrome window surround, full-width front light strip, faint violet accent.` |
| 13 | نخيل | `nakheel` | `Premium: spacious premium MPV with three rows of windows and a long flat roof, pearl paint, fine chrome window surround, full-width front light strip, faint violet accent.` |
| 14 | فجر | `fajr` | `Premium: shooting-brake — a long two-door sporty wagon with a sloping glass tail, pearl paint, fine chrome window surround, full-width front light strip, faint violet accent.` |
| 15 | قمر | `qamar` | `Premium: four-door coupe with frameless windows and a smooth arched roof, pearl paint, fine chrome window surround, full-width front light strip, faint violet accent.` |
| 16 | سهيل | `suhail` | `Premium: mid-size coupe-crossover with a sloping rear window and raised stance, pearl paint, fine chrome window surround, full-width front light strip, faint violet accent.` |

### ذهبيّة (٨)

| # | الاسم | المفتاح | الوصف |
|---|---|---|---|
| 17 | وقار | `waqar` | `Gold: exceptionally long limousine, upright front, exactly six side windows, wider stance, large polished wheels, dual front light elements, bright lower-door trim line, deep paint with restrained gold details.` |
| 18 | نجم | `najm` | `Gold: luxurious coupe-SUV with sloping roof and broad stance, larger polished wheels, dual front light elements, bright lower-door trim line, deep paint with restrained gold details.` |
| 19 | ماس | `mas` | `Gold: very low wide mid-engine hypercar with a cab-forward canopy and sculpted side intakes, larger polished wheels, dual front light elements, bright lower-door trim line, deep black paint with restrained gold details.` |
| 20 | عنبر | `anbar` | `Gold: stately full-size luxury sedan with a long wheelbase and formal upright rear window, larger polished wheels, dual front light elements, bright lower-door trim line, deep paint with restrained gold details.` |
| 21 | نسر | `nasr` | `Gold: front-engine super grand tourer with a very long hood and short tail, larger polished wheels, dual front light elements, bright lower-door trim line, deep paint with restrained gold details.` |
| 22 | ياقوت | `yaqout` | `Gold: ultra-luxury lounge van with a tall sleek body, privacy rear glass and a sliding door line, larger polished wheels, dual front light elements, bright lower-door trim line, deep paint with restrained gold details.` |
| 23 | زمرّد | `zumurrud` | `Gold: commanding full-size luxury SUV with a long flat roof and upright tail, larger polished wheels, dual front light elements, bright lower-door trim line, deep paint with restrained gold details.` |
| 24 | بدر | `badr` | `Gold: elegant two-door grand coupe with a long flowing roofline and wide hips, larger polished wheels, dual front light elements, bright lower-door trim line, deep paint with restrained gold details.` |

> **السياراتُ ٨ و٩ و١٧ و١٨ نصُّ الحزمة كما هو** (سراب، جبل، وقار، نجم)؛ والعشرون الباقيةُ مكتوبةٌ هنا بالأسلوب نفسِه وبلمسة فئتها.
> **والأسماءُ والمفاتيحُ مقترحةٌ** — يغيّرها المالكُ بكلمة، ولا شيءَ منها في القاعدة بعد.

## التجربةُ المحلّيّة (١٧/١٢) — ولماذا لم تُعتمد

- **الأداة**: Stable Diffusion 1.5 (‏`stable-diffusion-v1-5/stable-diffusion-v1-5`، رخصة CreativeML OpenRAIL-M — الاستعمالُ التجاريُّ للمخرَج مسموحٌ بشروطها)،
  عبر `diffusers` على RTX 3050 (٦ GB)، **صورةٌ إلى صورة** من السيارات المعتمدة (برق ⇐ نسيم، ليل ⇐ جبل، صقر ⇐ نجم) بقوّتين (٠٫٤٥ و٠٫٦). صفرُ تكلفة.
- **النتيجة** (`design/cars-3d/trial-2026-12-17/`): الشكلُ العامُّ قريب، **لكنّها ليست مطابقة**:
  1. **لافتةُ تاكسي على السقف بنصٍّ مشوّه** في أربعٍ من ستّ — والنصُّ ممنوع؛
  2. **شاراتٌ مخترعةٌ** على الشبك والأنف (تُشبه شعاراتِ ماركات) — ممنوعة؛
  3. **الدقّةُ ٧٦٨×٤٨٠** والمطلوبُ ٢٠٤٨×١٢٨٠: التفاصيلُ (العجلات، الأضواء) مطموسةٌ والتكبيرُ لا يعيدها؛
  4. **خلفيّةٌ رماديّةٌ مائلةٌ بانعكاس** لا بيضاءُ صافية — قصُّها يترك هالة؛
  5. **النسبُ والزاويةُ تتغيّر** بين السيارات، والمطلوبُ كاميرا ومقياسٌ واحد.
- **فالطريقُ ChatGPT أو Gemini** بهذا الملفّ — كما صُنعت الستُّ المعتمدة بأداة المالك (ChatGPT، بحسب ملفّ الحزمة).
