# APPROVALS-2026-12-07 — ما ينتظر كلمةَ المالك من أمر ٢٠٢٦-١٢-٠٧ العاجل

> **المطلقةُ الثانية والقاعدةُ ٤ من «هذا نظامٌ يحمل مالَ الناس»**: كلُّ أمرٍ على قاعدة الإنتاج يُعرض قبل تنفيذه **ولو كان قراءةً محضة**،
> وكلُّ رفعٍ يمسّ جدولَ مالٍ يقف عند بوّابة المال. فهذه الأربعة مكتوبةٌ هنا بنصّها، **ولا يُنفَّذ منها شيءٌ قبل «نعم» من المالك**.

## ١) بوّابةُ المال — البنود ١٥ و١٦ و٢١ (`TAXO_MONEY_OK`)

- **١٥**: منحُ اشتراكٍ من ملفّ الكابتن (خطّة أو أيّام، بلا عمولةٍ اختياريّاً، وسببٌ اختياريّ) — `record_manual` نفسُه، بلا مالٍ يتحرّك.
- **١٦**: أيّامٌ مجّانيّةٌ جماعيّة بمعاينةٍ وتأكيدٍ وإلغاءٍ للدفعة كلِّها — ترحيلة `0201` (جدولان جديدان يشيران إلى `driver_subscriptions`).
- **٢١**: نهايةُ الحملة بتاريخ — ترحيلة `0202` (عمودُ تاريخٍ فارغٌ في `launch_campaigns`)، **ولا يُكتب شيءٌ في الاشتراكات إلا حين يضغط المالكُ
  «تأكيدُ المحاذاة»** في اللوحة بعد المعاينة (للمالك وحدَه).
- **الرجوع**: `alembic downgrade 0200` يحذف الجدولين والعمود، والنسخةُ في البوّابة ٣.

## ٢) التجربةُ الجافّة للبند ٢١ — قراءةٌ محضةٌ على الإنتاج

```sql
BEGIN READ ONLY;
WITH c AS (
  SELECT launch_date,
         (launch_date::timestamp AT TIME ZONE 'Asia/Amman') AS launch_at,
         ('2027-02-01'::timestamp AT TIME ZONE 'Asia/Amman') AS target
  FROM launch_campaigns WHERE country_code = 'JO'
)
SELECT c.launch_date,
  (SELECT count(*) FROM drivers d JOIN users u ON u.id = d.user_id
     WHERE u.country_code = 'JO' AND d.status::text ILIKE 'approved'
       AND d.first_approved_at IS NOT NULL AND d.first_approved_at < c.launch_at) AS approved_before_launch,
  (SELECT count(*) FROM launch_campaign_grants g
     WHERE g.country_code = 'JO' AND g.kind = 'pre' AND g.ends_at <  c.target) AS grants_to_extend,
  (SELECT count(*) FROM launch_campaign_grants g
     WHERE g.country_code = 'JO' AND g.kind = 'pre' AND g.ends_at >= c.target) AS grants_kept
FROM c;
ROLLBACK;
```

أعدادٌ وحدها، بلا اسمٍ ولا رقم. **والنتيجةُ نفسُها يعرضها زرُّ «معاينة» في اللوحة للمالك** بعد رفع البند ٢١ — فإن شاء ضغطه بنفسه بدل هذا الأمر.

## ٣) سجلُّ الأعطال للبند ١٧ — قراءةٌ محضةٌ مجمَّعة

```sql
BEGIN READ ONLY;
SELECT app, kind, status, left(name, 80) AS name, left(title, 160) AS title,
       event_count, user_count, first_seen_at, last_seen_at, first_seen_release, last_seen_release
FROM error_groups
WHERE last_seen_at > now() - interval '30 days'
ORDER BY last_seen_at DESC
LIMIT 40;
ROLLBACK;
```

لا يمسّ `error_events` (فيها الرسائلُ والمسارات)، ولا معرّفَ مستخدم. **ومنه يُكتب الشرحُ بالعربيّة ويُصلح ما يُصلح.**

## ٤) قراءةُ شكوى الكابتن للبند ٢٠ — اختياريّة

السببُ مقيسٌ في الشيفرة ومُصلَح (§١٣٣). وإن أراد المالكُ تأكيدَه على حالة الشاكي بعينها: رقمُ تذكرته أو اسمُه، ثمّ قراءةُ تقاريره في
`error_groups` وحالُه في `drivers` (`is_online`, `last_seen`) — تُكتب هنا بنصّها قبل التنفيذ.

## القرار — ٢٠٢٦-١٢-٠٧

**المالك: «نعم، ارفع ١٥ و١٦ و٢١ و٨ عبر بوّابة المال»** ⇐ `TAXO_MONEY_OK=1` لهذا الرفع وحدَه (الترحيلات 0201 ← 0202 ← 0203)، **ومعه ١٧** في الإيداع نفسِه.
والبندان ٢ و٣ أعلاه (قراءتا الإنتاج) **لم يُؤذن بهما** فلا تُنفَّذان: معاينةُ البند ٢١ يضغطها المالكُ بنفسه في اللوحة، **والكتابةُ بزرّ «تأكيد المحاذاة» له وحدَه**.

## قرارٌ ثانٍ — ٢٠٢٦-١٢-٠٧

**المالك**: «موافَق (قراءةً فقط): اقرأ مجموعات الأعطال المجمَّعة من الإنتاج للبند ١٧، واشرح كلَّ عطلٍ بالعربيّة البسيطة، وأصلح ما يُصلح — بلا كتابة،
ولا تطبع رموزاً ولا بياناتٍ شخصيّة». **والبند ٢١: المالكُ يضغط «معاينة» ثمّ «تأكيد المحاذاة» بنفسه** — فقراءةُ البند ٢ أعلاه لا تُنفَّذ.
**والترتيبُ بعده**: ١ (إعادةُ ربط واتساب بـQR من اللوحة) ⇐ ٢-ب و٥-ب و٦ (مكتباتُ واتساب لكلِّ دولة بترتيبٍ وتبديل) ⇐ ٣ (قناةُ SMS) ⇐ ١٨-ب (الخريطةُ بالمحافظة والمنطقة).
