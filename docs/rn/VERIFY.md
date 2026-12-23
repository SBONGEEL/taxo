# إثباتُ اكتمال الجرد بطريقةٍ ثانية

> يُولَّد بـ`node tools/rn-inventory-verify.mjs` — يبدأ من الخلفيّة وملفّات اللغات ويبحث في النصّ الخامّ، ولا يستعمل أداةَ الجرد.

**الحكم: لا شيءَ في الشيفرة خارج الجرد ✓**

## ١ — أبوابُ الخادم

### الراكب

- مساراتُ خلفيّةٍ ظهرت في شيفرته: **170** · في جرده: **170** مساراً (188 باباً بأفعالها)
- **في الشيفرة وليس في الجرد: 0** ✓
- في الجرد ولا يقابله مسارٌ بفعله في الخلفيّة: 0

### الكابتن

- مساراتُ خلفيّةٍ ظهرت في شيفرته: **217** · في جرده: **217** مساراً (237 باباً بأفعالها)
- **في الشيفرة وليس في الجرد: 0** ✓
- في الجرد ولا يقابله مسارٌ بفعله في الخلفيّة: 1
  - `POST /road-reports`

### مساراتٌ في الخلفيّة (لغير الإدارة) لا يناديها أيٌّ من التطبيقين: 37 من 349

> ليست نقصاً في الجرد: لا شيءَ في التطبيقين يناديها اليوم (صفحاتُ الموقع، أو الخادمُ لخادم، أو بابٌ لم يُبنَ له زرّ). تُذكر ليُعرف أنها رُئيت.

- `PUT /account/password` (account.py)
- `GET /agent/facebook/posts` (agent_facebook.py)
- `POST /agent/facebook/posts` (agent_facebook.py)
- `POST /agent/facebook/posts/record` (agent_facebook.py)
- `GET /agent/facebook/requests` (agent_facebook.py)
- `POST /auth/email/challenge` (auth.py)
- `POST /auth/register/email` (auth.py)
- `POST /auth/login/totp` (auth.py)
- `POST /auth/password-reset/challenge` (auth.py)
- `POST /auth/password-reset` (auth.py)
- `GET /auth/me/totp` (auth.py)
- `POST /auth/me/totp/enroll` (auth.py)
- `POST /auth/me/totp/confirm` (auth.py)
- `POST /auth/me/totp/recovery/verify` (auth.py)
- `DELETE /auth/me/totp` (auth.py)
- `POST /payments/card/webhook` (card_payments.py)
- `GET /drivers/me/documents/{document_id}/file` (drivers.py)
- `GET /drivers/me/broadcast` (drivers.py)
- `GET /map/tiles/{layer}/{z}/{x}/{y}.pbf` (map_community.py)
- `GET /payment-requests/receipt/{token}` (payment_requests.py)
- `POST /payment-requests/webhook/{integration}` (payment_requests.py)
- `GET /payment-requests/mock/{external_id}` (payment_requests.py)
- `POST /payment-requests/mock/{external_id}/{outcome}` (payment_requests.py)
- `GET /places/resolve` (place_search.py)
- `GET /places/providers` (place_search.py)
- `POST /places/learn` (place_search.py)
- `GET /offers/spotlight` (points_launch.py)
- `GET /reseller/me` (reseller.py)
- `POST /reseller/sell` (reseller.py)
- `GET /reseller/sales` (reseller.py)
- `GET /rides/{ride_id}/driver/photo/push` (rides.py)
- `GET /rides/{ride_id}/destination/changes` (rides.py)
- `PATCH /drivers/me/savings/goals/{goal_id}` (savings.py)
- `PUT /drivers/me/savings/reminders/{reminder_id}` (savings.py)
- `GET /subscriptions/cliq/qr` (subscriptions.py)
- `GET /trip-invoices/file/{token}` (trip_invoices.py)
- `GET /vehicle-skins/{skin_id}/art/{kind}` (vehicle_skins.py)

## ٢ — النصوص

### الراكب

- نصوصُ الجرد: **2340** · جردُ العربيّة المجمَّد: **2341** · مفاتيحُ الفرنسيّة: **2202**
- **في جرد العربيّة المجمَّد وليس في الجرد: 0** ✓
- **في ملفّ الفرنسيّة وفي الشيفرة وليس في الجرد: 0** ✓
- مفاتيحُ فرنسيّةٍ لا نصَّ لها في الشيفرة اليوم (يتيمة: 146 · في تعليقٍ وحدَه: 24) — ليست نقصاً، وتُذكر لتُنظَّف
- في الجرد وليس في جرد العربيّة المجمَّد: 0 (الأداةُ أوسع: تقرأ ما يستثنيه ذلك الحارس)

### الكابتن

- نصوصُ الجرد: **2694** · جردُ العربيّة المجمَّد: **2694** · مفاتيحُ الفرنسيّة: **2494**
- **في جرد العربيّة المجمَّد وليس في الجرد: 0** ✓
- **في ملفّ الفرنسيّة وفي الشيفرة وليس في الجرد: 0** ✓
- مفاتيحُ فرنسيّةٍ لا نصَّ لها في الشيفرة اليوم (يتيمة: 118 · في تعليقٍ وحدَه: 24) — ليست نقصاً، وتُذكر لتُنظَّف
- في الجرد وليس في جرد العربيّة المجمَّد: 0 (الأداةُ أوسع: تقرأ ما يستثنيه ذلك الحارس)

### الخادم

- نصوصُ الخادم في الجرد: **1036** · مفاتيحُ فرنسيّة الخادم: **1036** · ناقص: **0** ✓

## ٣ — الأحداثُ المباشرة

- **الراكب**: أحداثُ الخادم 43 · يظهر منها في شيفرته 21 · في جرده 26 · **في الشيفرة وليس في الجرد: 0** ✓
  - أحداثٌ يرسلها الخادمُ ولا ذكرَ لها في شيفرته: `ride_offer` · `offer_expired` · `stop_reached` · `stop_resumed` · `cliq_transfer_submitted` · `weekly_digest` · `quality_warning` · `goal_update` · `document_approved` · `document_rejected` · `document_expiring` · `document_expired` · `document_upload_requested` · `document_deadline_frozen` · `document_missing_reminder` · `document_clear_requested` · `savings_car_reminder` · `package_renew_reminder` · `subscription_expiring` · `subscription_expired` · `subscription_renewed` · `subscription_renewal_failed`
- **الكابتن**: أحداثُ الخادم 43 · يظهر منها في شيفرته 25 · في جرده 30 · **في الشيفرة وليس في الجرد: 0** ✓
  - أحداثٌ يرسلها الخادمُ ولا ذكرَ لها في شيفرته: `driver_connection_lost` · `driver_reconnected` · `stop_reached` · `stop_resumed` · `stop_wait_exceeded` · `driver_approaching` · `fare_counter` · `fare_counter_expired` · `document_expiring` · `document_expired` · `document_upload_requested` · `document_deadline_frozen` · `document_missing_reminder` · `document_clear_requested` · `savings_car_reminder` · `package_renew_reminder` · `subscription_renewed` · `subscription_renewal_failed`

## ٤ — مفاتيحُ الإدارة

- في الخلفيّة **139** · في الجرد **139** · ناقص: **0** · بلا أثرٍ مكتوب: **0** ✓
- يقرؤها الراكب 101 · الكابتن 102 · عبر الخادم وحدَه 17

