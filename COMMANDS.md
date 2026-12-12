<!--جديد-->
# COMMANDS.md — الأوامرُ، وما يكسرها في هذه الحاويات

**مُلزِمٌ بشرطه في `CLAUDE.md`**: *قبل أن تشغّل أمراً أو تبنيَ حاويةً أو تفتح المجموعة — يُفتح هذا الملفّ.*

**نقلٌ لا تحرير.** كلُّ ما تحت هذا السطر منقولٌ من `CLAUDE.md` بحرفه — لا حرفَ تغيّر ولا سطرَ أُعيدت صياغتُه.
وفهرسُه في `CLAUDE.md` تحت «الفهرس — كلُّ ما نُقل».

## شجرةُ إعادة التصميم — التبديلُ بين مكدّسَي التطوير (قِيس ٢٠٢٦-١٠-٠٤)

**على فرع `redesign` وحدَه** (`~/prj/TAXO-redesign`). **ولا يعمل المكدّسان معاً**: الذاكرةُ لا
تحملهما (`STATE.md`)، **والخلفيّتان تنشران المنفذَ نفسَه (`8001`)**. فقبل كلِّ `up`:
`docker ps --filter name=taxo-`.

**من `master` إلى الفرع** — ما يوقفه `stop` يبقى بحاوياته وحجومه:

```bash
cd ~/prj/TAXO && docker compose --env-file .env.local stop
cd ~/prj/TAXO-redesign && docker compose --env-file .env.local up -d db redis backend
```

**ومن الفرع إلى `master`** — قِيس بالتشغيل: `taxo-rd-*` توقّفت، ثمّ قامت `taxo-db` و`taxo-redis`
**صحيحتين في ثوانٍ**، و`master` على إيداعه بلا تغيير:

```bash
cd ~/prj/TAXO-redesign && docker compose --env-file .env.local stop
cd ~/prj/TAXO && docker compose --env-file .env.local start db redis
```

**و`.env.local` الفرع هو ما يفصل**: سطراه يجعلان المشروعَ `taxo-rd` والحاوياتِ `taxo-rd-*`
والحجومَ `taxo-rd_*`. **وأيُّ أمرِ compose في شجرة الفرع بملفِّ بيئة `master` يعيد إنشاءَ حاويات
`master` على قاعدتها** — والخلفيةُ تُقلع بـ`alembic upgrade head`.

**والواجهاتُ على الفرع تُشغَّل على المضيف لا في حاوياتها**: حاوياتُ الواجهة في compose تحمل
`VITE_API_BASE_URL` **عنوانَ نفق `master`**، فتخاطب خلفيةً غيرَ خلفية الفرع. والمنافذُ الثلاثة في
`cors_origins`:

```bash
cd ~/prj/TAXO-redesign/customer-app && VITE_API_BASE_URL=http://localhost:8001 npx vite --port 5173 --strictPort
cd ~/prj/TAXO-redesign/driver-app   && VITE_API_BASE_URL=http://localhost:8001 npx vite --port 5174 --strictPort
cd ~/prj/TAXO-redesign/admin-panel  && VITE_API_BASE_URL=http://localhost:8001 npx vite --port 5175 --strictPort
```

**وفخٌّ قِيس**: خادمٌ يُطلق بـ`nohup … &` داخل `wsl -e bash -lc '…'` **يموت مع الجلسة** بلا
أثرٍ في سجلّه — يُشغَّل في مهمّةٍ تبقى، لا في جلسةٍ تُغلق.

**وقاعدةُ الفرع مستقلّة** (`taxo-rd_*`): بُذرت بـ`scripts.seed`، وحساباتُ التطوير فيها أُنشئت
**بباب الإنشاء نفسِه** (`create_account`) وأرقامُها أرقامُ الجدول أدناه، **فلا رمزَ تحقّقٍ ولا
رسالةَ تُرسل**. ومشرفُها المحلّيُّ `rd.mushrif` بكلمة الجدول.

**وحاويةُ المجموعة تُقتل حين تضيق الذاكرة** (٢٠٢٦-١٠-٠٤): أوقف Claude Code تشغيلَ المجموعة
الكاملة على الفرع عند ربعها لأن الجهازَ قارب نفادَ الذاكرة، **و`suite.sh` حذف حاويتَه في
`trap`** — فلا نتيجةَ ولا اسمَ لِما سقط، لأن pytest لا يسمّي الساقطَ إلا في آخر التشغيل.
**فلا يُعاد التشغيلُ إلا بإذن**، وبعد تخفيف الحِمل.

## Docker للخطوة وحدَها، ويُغلق بعدها فوراً (قرارُ المالك ٢٠٢٦-١١-١٨) — لكلِّ وكيلٍ على هذا الجهاز

**لا يُشغَّل Docker Desktop إلا لخطوةٍ تحتاجه الآن، وبعدها مباشرةً في الدورة نفسِها**: إيقافُ ما شُغّل ⇐ `docker desktop stop` ⇐
`wsl --shutdown` إن لم يعمل وكيلٌ داخل WSL. **والاختباراتُ والبناءُ في GitHub** لا هنا، **والإنتاجُ لا يعتمد على Docker هذا الجهاز**.
**و«البدءُ مع Windows» مطفأٌ** (`AutoStart: false` في `%APPDATA%\Docker\settings-store.json`) ولا يُعاد.

- **ووقع مقيساً ١٨/١١**: ٨٢ MB حرّةً من ١٢ GB، وDocker يعمل ٨ ساعاتٍ بلا حاويةٍ واحدة — بدأه وكيلُ التطبيقات لاختباراتٍ محلّيّة
  (00:42–02:13Z) ولم يغلقه؛ وبعد الإغلاق ٣٥٢٩ MB. **فالإغلاقُ جزءٌ من الخطوة لا عملٌ يُؤجَّل.**
- **و`check:compose` في خطّاف الإيداع يحتاج `docker`** (بلاه «لم يُقَس» فلا إيداع) — **فالإيداعاتُ تُجمع في نافذةٍ واحدة**: تشغيلٌ ⇐
  الإيداعاتُ كلُّها ⇐ إغلاقٌ فوراً. **ولا يُتخطّى الحارس.**


## هاتفُ المالك S21 بقفلٍ واحدٍ لكلِّ وكلاء كلِّ المشاريع (قرارُ المالك ٢٠٢٦-١١-١٨) — مشتركٌ مع وكيل Fawri

**القفل**: `C:\Users\loly3\.agent-locks\phone-R3CR90QYCBA.lock` = `<الوكيل> | <المشروع> | <الخطوة> | <البدء UTC>`.
**قبل أيِّ خطوةٍ على الهاتف**: القفلُ، **وأن لا أحدَ يستعمله** — في ويندوز (عمليّاتُ adb shell وscrcpy وlogcat) وفي الهاتف (`ps -A` لـscreenrecord
وuiautomator وinstrumentation، والنشاطُ في المقدّمة). حرٌّ ⇐ يُؤخذ **ويُحرَّر لحظةَ انتهاء الخطوة**؛ مشغولٌ ⇐ لا يُلمس، وتُكمل المهامُّ الأخرى ويُعاد
الفحصُ كلَّ دقائق. **أقدمُ من ٣٠ دقيقةً بلا نشاطٍ ميتٌ** يُحذف ويُكتب سطرٌ في HANDOFF.md.

- **على الهاتف**: لا حذفَ ولا تحديثَ ولا مسحَ بياناتٍ ولا تغييرَ لـFawri أو لأيِّ تطبيقٍ غيرِ TAXO؛ ما يتغيّر من الإعدادات يُعاد (يُحفظ الأصلُ قبل التغيير)؛
  لا قراءةَ لبيانات المالك الشخصيّة ولا رسائله ولا صوره؛ **لا كلمةَ مرورٍ ولا موافقةَ باسمه** — PIN أو بصمةٌ أو وجهٌ، أو موافقةٌ أو دخولٌ بحسابه ⇐ رسالةٌ قصيرة.
- **ولقطةُ الشاشة من Git Bash** (`adb exec-out screencap -p > ملف`): تحويلُ PowerShell يُفسد البايتات (قِيس ١٨/١١: ملفٌّ يبدأ بـBOM لا PNG).
- **ووقع في أوّل استعمال (١٨/١١)**: الراكبُ على موافقة سياسة الخصوصيّة المحدَّثة، والكبتنُ بلا دخول — **خطوتان للمالك**؛ فحُرِّر القفلُ وأُرسلت رسالةٌ ولم يُنتظر.
<!--/جديد-->

## Commands

Everything runs through Docker; there is no local venv. The compose project is named `taxo-app` and
the API is published on **8001** — an unrelated `taxo` stack and another service on 8000 exist on the
developer's machine. Never run `docker compose down --remove-orphans`; it would delete their containers.

```bash
docker compose up -d --build          # db + redis + backend + worker + beat (backend runs alembic upgrade head on boot)
docker compose logs -f backend
curl http://localhost:8001/health     # reports db + redis status; also the container healthcheck
```

**Two operational facts that bit this session.** A migration that adds an **ENUM value** needs the
running backend *recreated*, not just migrated — asyncpg caches the type per connection, so
`alembic upgrade head` alone leaves the live container answering `invalid input value for enum`. And a
migration that adds a **column with a default** leaves existing rows at that default while
`scripts/seed.py` (idempotent by design) skips them: after `0022` both countries' tip amounts are
zero, which reads as "not configured" and correctly hides the feature — so on an existing install the
amounts are set in the panel, not by re-seeding.

**A change to `requirements.txt` needs `docker compose build backend` *and then*
`docker compose up -d backend` — never `restart`.** The source tree is bind-mounted, so code edits are
picked up live and it is easy to assume dependencies are too; they are not. `restart` starts the same
container from the same image, so a newly declared package is simply absent. And **the test suite will
not catch it**: `docker compose run` builds a fresh container from the image each time, so tests pass
against the new dependency while the long-running service still crashes on it. This shipped once —
stage 9-ب added `python-multipart`, the suite went green, and the running backend answered every
request with `RuntimeError: Form data requires "python-multipart"` until the container was recreated.
Same rule for `worker` and `beat`: they run the same image.

**Run the suite through `scripts/suite.sh` and nowhere else** — it is the guard for this class, and it
exists because the written rule did not prevent the fault. It refuses to start while a previous run is
still alive (naming the container), refuses while anything still holds `taxo_test`, names its own
container so an interrupt can remove it, and writes the verdict into the bind-mounted tree so it
outlives the container.

**And one long-standing claim here was measured and is false**: a killed run does *not* restart itself
by policy — `RestartPolicy=no` on the run container, measured 2026-08-20. What actually happens is
simpler and worse: **killing the compose client does not kill the container it started**, so it keeps
running and keeps holding the test database, and every later run dies at setup with one error repeated
once per test (1076 of them), which reads as catastrophe and is dirt. The `-d` variant was never
re-measured; do not assert it either way.

<!--جديد-->
**ووجهٌ سادسٌ قِيس 2026-08-30، وهو أخفاها كلِّها**: **`restart` يعيد تشغيل
الأمرِ الذي أُنشئت به الحاويةُ لا الأمرَ المكتوبَ في `docker-compose.yml`.**
حاويةُ تطويرٍ أُقلعت مرّةً بـ`vite preview` ظلّت **تخدم `dist` شهراً** والملفُّ
يقول `vite dev` — **وكلُّ شيءٍ أخضر**: الخدمةُ «تعمل»، والملفُّ في الحاوية
صحيحٌ حرفاً، والصفحةُ تُرسم كاملةً — **صفحةَ ذلك اليوم**. **والسؤالُ ليس «أهي
تعمل؟» بل «أيَّ أمرٍ تشغّل؟»**، وجوابُه `ps` **داخلها**، لا ملفُّ compose.
**والعلاجُ `up -d --force-recreate`.**

> **⚠ وقبل أن «تُصلِح» حاويةً تخدم `dist`: اسأل بأيِّ طبقةٍ أُقلعت.**
> `docker-compose.tunnel.yml` **يستبدل `command:` قصداً** بـ`vite preview`،
> لأن حارسَي الواجهة يقرآن `backend/app` والحاويةُ لا تحمله — **فتبني أنت على
> المضيف وتخدم هي `dist`**. فـ`preview` في وضع النفق **هو الصحيح**، وإعادتُه
> إلى `dev` تكسر جولةَ الهاتف.
>
> **فالخللُ ليس في `preview` بل في أن تُقلَع الطبقةُ ثم تُنسى**: أمرُ compose
> **يذكر ملفاتِه كلَّها صراحةً** في الاتجاهين — من نسي `-f docker-compose.tunnel.yml`
> عند الإقلاع أقلع وضعَ التطوير، ومن نسيه عند الإصلاح ظنّ وضعَ النفق عطباً.

**ومعه على ويندوز**: `localhost` يُحلّ إلى `::1` أوّلاً. **فمنفذٌ يحمله Docker
على IPv4 وعمليةُ مضيفٍ على IPv6 خادمان لا خادم** — وقياسٌ على `localhost`
يذهب إلى الخطأ منهما صامتاً. **يُقاس على `127.0.0.1` صراحةً**، و`netstat -ano
| grep :المنفذ` يُقرأ **قبل** أن يُتَّهم الكود.

---

**وبناءُ أيِّ حزمةٍ أندرويد يحتاج JDK 21 لا 17** (قِيس 2026-09-01):
`capacitor-android` يعلن `sourceCompatibility JavaVersion.VERSION_21`،
و`JAVA_HOME` على جهاز التطوير 17 — **فالسقوطُ `error: invalid source
release: 21` عند `:capacitor-android:compileDebugJavaWithJavac`**، ولا يقول
اسمَ المتغيّر الذي يُصلحه.

    JAVA_HOME="/c/Program Files/Android/Android Studio/jbr"       TAXO_CHANNEL=public sh gradlew assemblePublicRelease --no-daemon -q

**و`sh gradlew` لا `./gradlew`** — صلاحيةُ التنفيذ لا يحفظها ويندوز.
**و`local.properties` غيرُ متعقَّبٍ بحقّ** (فيه مسارُ SDK لهذا الجهاز)،
فمشروعٌ أندرويد جديدٌ يحتاج نسخَه من مشروعٍ قائم قبل أوّل بناء.

**والقناةُ تُصرَّح ولا تُفترض** في الطرفين معاً — `build-channel.mjs` ثمّ
`cap sync` ثمّ `gradlew`؛ ومن نسيها في الأخير بنى نكهةً بغلافِ غيرها.
<!--/جديد-->

**These three are one family, and it is worth reading them together**: a `restart` that keeps the old
image (so a new dependency is missing), a bind mount that inotify cannot cross (so Vite serves the module
it read at startup), and a `run` that inherits a restart policy (so a finished test run starts again).
**Each one makes the container look like it did what you asked while it did something else**, and none of
them produces an error message — which is why every one of them was found by measuring the running
system, not by reading the compose file.

**وللعائلة وجهٌ رابعٌ قِيس 2026-08-24، وهو أخبثُها لأن الحاويةَ فيه سليمةٌ
تماماً**: `uvicorn --reload` **لا يعبر تجسيرَ ويندوز** — كما لا يعبره Vite.
فالعمليةُ الحيّةُ تبقى حاملةً وحدةً قُرئت يومَ إقلاعِها، **والشجرةُ تحتها
جديدة**. ووقع أن الخلفيةَ كانت تنشر **٢٢ مفتاحاً والتعدادُ ٢٤** — فبدا في
اللوحة أن مفتاحَي المال «غيرُ موجودَين»، وهما في الشجرة منذ يوم.

**وما يجعله فخّاً بعينه**: `docker exec … python -c` **عمليةٌ جديدةٌ تقرأ
القرصَ فتُجيب ٢٤** — فتشهد الحاويةُ لنفسها بالسلامة، **والخادمُ يجيب ٢٢**.
فيُسأل **الخادمُ** لا عمليةٌ تُولد بجانبه، وهي «اقرأ من الشيء الذي يحكم»
نفسُها. **والعلاجُ إعادةُ تشغيل، لا انتظارُ `--reload`.**

`customer-app` (stage 9) is the rider PWA on **5173** — a `node:22-alpine` container running Vite.
The **container** port is not interchangeable: it is in `settings.cors_origins` and
`settings.card_return_url` points at `/payments/card/return` on it. Only the host publish is
overridable, via `CUSTOMER_APP_PORT` (default 5173, and **5176** is the one documented fallback in
`cors_origins`) for machines where something else already holds 5173. Its `node_modules` lives in a
named volume because the host is Windows and the container is alpine. Frontend commands run on the
host (node 22+):

```bash
cd customer-app && npm install
npm run build     # check:scale + check:enums + check:config, then tsc -b, then a production build
npm run lint      # tsc --noEmit alone
npm run dev       # if you'd rather not use the container
```

Tests and Alembic run in one-off containers. `--no-deps` avoids restarting healthy services, and the
two env vars redirect the container from the `.env.local` localhost URLs to the compose hostnames:

```bash
DC_RUN='docker compose run --rm --no-deps
  -e DATABASE_URL=postgresql+asyncpg://taxo:taxo@db:5432/taxo
  -e REDIS_URL=redis://redis:6379/0 backend'

$DC_RUN pytest -q
$DC_RUN pytest tests/test_auth.py::test_refresh_rotates_and_invalidates_old_token   # single test
$DC_RUN alembic revision --autogenerate -m "message" --rev-id 0004                  # sequential rev ids
$DC_RUN alembic upgrade head
$DC_RUN alembic downgrade 0001
$DC_RUN python -m scripts.seed                                                     # dev settings + provider tokens
$DC_RUN python -m scripts.totp_reset --phone +962790000000 --release-enforcement   # 2FA escape hatch (12-د)
```

**`scripts/totp_reset.py` is not a convenience; it is the reason enforcement is allowed to exist.**
Once `admin_totp_required` is on, an admin who loses both the phone and the recovery sheet cannot
turn his own factor off from inside the panel (that refusal is what makes enforcement enforcement) —
so without a door outside the network this would be the one unrecoverable fault in the platform.
It writes an audit entry with **no actor** (the actor is a human on the server, and a row naming
someone who did not act is worse than a row naming nobody), revokes every session, and writes the
account's owner an inbox row. `--release-enforcement` also drops the global switch, for the case
where no admin holds a working factor any more.

### Five accounts exist on the dev stack, and the visual checks need them

These live in the local Postgres only, they are **never** to be created anywhere a browser other than
this machine's can reach, and the shared password `TaxoTest123` is written down here for exactly that
reason: it is worth nothing outside a container on one desk, and rebuilding four accounts by hand at
the start of every session costs an hour.

| phone | who | state |
| --- | --- | --- |
| `+962790000000` | مشرف التطوير | `admin` — the panel |
| `+962790000011` | زيد السائق | driver, `approved` (three documents), male |
| `+962790000012` | هناء السائقة | driver, `approved`, **female with `gender_verified_at` stamped** |
| `+962790000021` | عمر الراكب | rider, male |
| `+962790000022` | ليلى الراكبة | rider, **self-declared female** (the pink theme and privacy note) |

**⚠️ And a trap that is new since the self-hosted WhatsApp channel went live: these numbers are
fabricated for the dev database, but they are *shaped* like real Jordanian numbers — and some of them
are registered on WhatsApp by their real owners.** Passing one as `test_phone` to the WhatsApp contract's
test button **sends a real message to a real stranger**. It happened on 2026-08-16: `+962790000021`
(«عمر الراكب» in the table below) was assumed not to be on WhatsApp, `onWhatsApp` reported that it *was*,
and a code message went out with a real `wamid` returned. The guard worked exactly as designed — it just
found the number genuinely exists. **So `test_phone` on the WhatsApp contract takes a number you own and
nothing else**; to prove the wire without sending anything, leave it blank — the test then reports the
linked number and its link time, which is what the question usually is.

Two operational traps around them, both of which cost time this week. **Login is rate-limited per
phone, and polling it does not extend the window — it only keeps you locked out**; the limiter's Redis
key must be deleted **inside** the container (`docker compose exec redis redis-cli`), because a
Windows shell appends `\r` to the key name and deletes nothing. And **a 429 must never fall through to
a registration attempt**: that is how a session ends up creating a second account on a number that
already has one, with a password neither half remembers.

**The visual harness is worth rebuilding the same way each time**: Playwright driving the *installed*
Edge (`channel: "msedge"` — no browser download), with
`args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]` so `mapbox-gl`
renders headless. One helper that logs in and caches tokens into `localStorage`
(`taxo.access_token` / `taxo.refresh_token`, and `taxo.driver.*` for the captain app), one script per
package printing `✓/✗` per assertion, and screenshots in **both** themes. Keep it in the scratchpad,
not the repo: it asserts against a database state that only exists here.

**And read the API's actual shape before asserting on it.** Three of this week's "missing" features
were my probe's error, not the app's: `GET /rides/me` returns `{ride, has_open_dispute,
payment_methods, paid_amount}` with the ride **nested**, `RideOut` carries the captain as a nested
`driver` object rather than a `driver_id`, and `customer-app` has **no `arabicDigits` at all** (its
digits are Latin by convention). When a check reports "no data to test this", suspect the probe's
shape before believing the absence.

Postgres does not drop ENUM types with their tables, so every migration that creates one must
`DROP TYPE IF EXISTS` it in `downgrade()` (see `0002_users_drivers_vehicles.py`) or a re-upgrade fails.
Autogenerate also re-emits `CREATE TYPE` for enums an *earlier* migration already created; hand-edit
those references to `postgresql.ENUM(..., create_type=False)` as `0003` does, or `upgrade` fails with
"type already exists". Adding a *value* to an existing enum is `ALTER TYPE … ADD VALUE IF NOT EXISTS`
(`0009`), and Postgres forbids **using** that value later in the same transaction — so the check
constraint that pairs `provider_orders.plan_id` with `purpose = 'subscription'` compares
`purpose::text`, which never resolves the literal to the enum type and therefore ships in the same
migration as the column. Enum values cannot be removed on downgrade; the type itself is dropped by
whichever migration created it, so `IF NOT EXISTS` is what makes a partial downgrade re-upgradable. Because the downgrade/upgrade cycle gives the enums new OIDs,
`test_downgrade_then_upgrade_is_clean` ends with `engine.dispose()` — without it asyncpg's per-
connection type cache poisons every later test with "cache lookup failed for type".
`tests/test_migrations.py` enforces this: it runs the full `downgrade base → upgrade head` cycle, and
`test_migrations_match_models` fails whenever autogenerate finds a difference between the models and
the applied migrations — so a model change without a matching migration breaks the suite, and the
failure message names the drifting column.

Reflection in both `alembic/env.py` and that test goes through the shared
`app/core/migration_filters.py::include_object`; the postgis image puts `tiger` on the search_path, so
without it autogenerate proposes dropping the extension's own tables. Keep the two using one filter.

Tests create and drop a separate `taxo_test` database and use Redis db 15; `tests/conftest.py`
rewrites `DATABASE_URL`/`REDIS_URL` **before** importing the app, so any new import in conftest must
stay below that block. The test schema is built by `alembic upgrade head` (run via `asyncio.to_thread`
because `env.py` calls `asyncio.run`, which cannot nest inside the test event loop), never by
`create_all`.

<!--جديد-->
---

## ومن داخل WSL — أربعةُ فخاخٍ وقعت مقيسةً (٢٠٢٦-٠٩-٠٣)

**١) نداءان لـ`wsl.exe` في لحظةٍ واحدةٍ يُسقطان التوزيعة.** أُطلق أمران على
`Ubuntu-24.04` معاً فتسابقا على إقلاعها، والنتيجةُ
`Wsl/Service/CreateInstance/HCS_E_CONNECTION_TIMEOUT` — **ثمّ لم تقلع بعدها
أصلاً**، ولا `--terminate` أصلحها. **والعلاجُ الوحيدُ كان `wsl --shutdown`**،
وهو يُنزل `docker-desktop` معها فتسقط الحاوياتُ كلُّها. **ففعلٌ واحدٌ يمسّ WSL
في كلِّ مرّة** — وهي «لا فعلان يمسّان سطحاً واحداً» بعينها.

**٢) و`Set-Content -Encoding utf8` في PowerShell 5.1 يكتب BOM.** كُتب مفتاحُ
تكامل WSL في `settings-store.json` بهذه الطريقة، **فرفض Docker Desktop الملفَّ
وأعاده إلى الافتراضات**: بقي **٤ مفاتيحَ من ١٣**، ومنها
`UseContainerdSnapshotter` و`KubernetesEnabled`. **والكتابةُ الصحيحة**
`[IO.File]::WriteAllText($p,$s,(New-Object Text.UTF8Encoding($false)))` —
**وبها وقع التكاملُ من أوّل مرّة**. ونسخةٌ احتياطيةٌ قبل كلِّ كتابةٍ على إعدادِ
أداةٍ ليست لنا.

> **واسمُ المفتاح `IntegratedWslDistros`** — **قُرئ من ثنائيّات Docker Desktop
> نفسِها** (`EnabledDistros` **لا وجودَ له**)، ولم يُخمَّن.

**٣) وقياسٌ أطولُ من مهلة الأداة يُطلَق مفصولاً.** قُتلت المجموعةُ الكاملة
مرّتين عند العشر دقائق — **والحاويةُ لم تمت**، وهو الفخُّ المكتوبُ أعلاه.
**فالنمطُ**: `Start-Process … -RedirectStandardOutput` ثم مراقبٌ يسأل عن علامةِ
إتمامٍ **وعن موت العملية معاً**، فلا يُقرأ الصمتُ نجاحاً. **والزمنُ يُؤخذ من
`pytest` نفسِه** (`… in 2065.03s`) لا من ساعةِ حائطٍ تحمل إقلاعَ الحاوية.

**٤) و`$?` بعد أنبوبٍ يعطي حالةَ آخرِ عنصرٍ فيه.** طُبع `build rc=0` عن بناءٍ
سقط، لأن الحالةَ المقروءةَ كانت لـ`tail` لا للبناء — **ثمّ طُبع `ssh rc=0` عن
`Permission denied`** للسبب نفسِه. **فالمخرَجُ يُوجَّه إلى ملفٍّ وتُقرأ الحالةُ
من الأمر مباشرةً**، لا من ذيل أنبوب.

---

## ونقلُ الحاويات إلى شجرةٍ لينكسيّة — ثلاثةٌ تُقرأ قبل أوّل `up` (٢٠٢٦-٠٩-٠٣)

**١) الصلاحياتُ تُقاس حقّاً، وعلى drvfs لم تكن.** ويندوز يعرض كلَّ ملفٍّ
مربوطٍ `777` للحاوية، **فأيُّ حاويةٍ تقرأ أيَّ سرّ**. وفي لينكس: صورةُ
`cloudflared` تعمل بـ**65532**، واعتمادُ النفق `600` ومجلَّدُه `700` بملك
المستخدم — **فتخرج بـ`1` قائلةً «الملفُّ غيرُ موجود» وهو موجود**. **ولا تُرخى
صلاحيةُ سرٍّ لأجل حاوية**: يُصرَّح `user:` في الخدمة، واحتياطُه مستخدمُ الصورة
نفسُه.

**٢) و`${USERPROFILE}` متغيّرُ ويندوز وحدَه.** غيابُه في لينكس **لا يُخطئ
compose به** — يحلّه فارغاً فيصير المسارُ `/.cloudflared`. **وبحثٌ عن `C:\`
لا يمسكه**، فالافتراضُ يسكن في متغيّرٍ لا في حرف.

**٣) وكلُّ أمرِ compose يذكر ملفّيه.** طبقةُ النفق تعرّف خدمةَ `cloudflared`
وتستبدل `command:` للتطبيقات الثلاثة بـ`vite preview` على `dist`. **فمن أقلع
بالملفّ الأساس وحدَه** رأى النفقَ «حاويةً يتيمة» ولم تُعَد، **وخدمت الحاوياتُ
المصدرَ لا `dist`**. **ويُقاس بأيِّ أمرٍ أُقلعت فعلاً**:
`docker inspect <c> --format '{{join .Config.Cmd " "}}'` — لا بما يقوله الملفّ.
<!--/جديد-->

<!--جديد-->
## بعد كلِّ إقلاعٍ للآلة: النفقُ لا يعود وحدَه — **`docker start` لا `compose up`** (قرارُ المالك ٢٠٢٦-٠٩-٠٣)

```bash
docker start taxo-tunnel
```

**السياسةُ تبقى كما هي، ولا تُبدَّل**: `restart: "no"` في
`docker-compose.tunnel.yml` **مصرَّحةٌ بقصدٍ قائمٍ لم يزل سببُه** — النفقُ
**بابٌ عامٌّ** يشير من أربعة مضيفين على الإنترنت إلى جهازٍ شخصيٍّ فيه قاعدةُ
تطويرٍ وأسرار، **فبقاؤه مطفأً حتى يُطلب حالٌ آمنةٌ افتراضاً**. وإخوتُه
`unless-stopped` فيعودون وحدَه لا يعود.

**وكلفتُه مقيسةٌ لا مظنونة** (٢٠٢٦-٠٩-٠٣): خرج بـ`255` لحظةَ
`wsl --shutdown`، فأجاب المضيفون الأربعة **530** ساعةً ونصفاً، **وقُرئ
عطباً وليس به**. **وعلاجُ ذلك سطرٌ يُقرأ لا سياسةٌ تُبدَّل** — وهو هذا السطر.

### ⚠ و`docker start` لا `docker compose up` — **والعلّةُ مقيسة**

**الحاويةُ القائمةُ تحمل المتغيّرين محلولَين** كما حُلّا يومَ أُنشئت:

    TAXO_CLOUDFLARED_DIR → /home/loly3/.cloudflared
    TAXO_TUNNEL_USER     → 1000:1000

**و`compose up` يعيد إنشاءها ويحلّهما من جديد** — فمن لم يصدّرهما في صدفته
رجع إلى الاحتياطَين الويندوزيَّين: `${USERPROFILE}/.cloudflared` **وهو
`/.cloudflared` في لينكس لأن المتغيّرَ غيرُ موجود**، و`65532:65532` **الذي لا
يقرأ اعتماداً بصلاحية `600`**. **وهما بعينهما العطبان اللذان أُصلحا في
`7bf961a`** — فإعادةُ الإنشاء تُعيدهما لمن نسي التصدير.

**فإن لزم `compose up` حقّاً**، فبالمتغيّرين مصرَّحين وبالملفّين معاً:

```bash
TAXO_CLOUDFLARED_DIR=$HOME/.cloudflared TAXO_TUNNEL_USER="$(id -u):$(id -g)" \
  docker compose -f docker-compose.yml -f docker-compose.tunnel.yml \
  up -d --no-deps cloudflared
```

### والتحقّقُ ثلاثةُ أسطرٍ لا واحد

```bash
docker logs --since 1m taxo-tunnel 2>&1 | grep -c 'Registered tunnel connection'   # يجب أن يكون 4
for h in dev-api dev-app dev-driver dev-admin; do
  printf '%-12s ' "$h"; curl -s -o /dev/null -w '%{http_code}\n' "https://$h.tajora.ly/"
done
```

**و`dev-api` يجيب `404` على `/` لا `200` — وهي خضرةٌ لا نقص**: لا جذرَ في
FastAPI، و`localhost:8001/` يجيب `404` نفسَه. **فيُقاس `/health` منه لا `/`**.
<!--/جديد-->

<!--جديد-->
## أداتان تعملان على ويندوز والشجرةُ في WSL (٢٠٢٦-٠٩-٠٥)

**Chrome مركَّبٌ على ويندوز والشجرةُ في WSL**، **وPlaywright يقود المركَّب لا
متصفّحاً يُنزَّل** — فالأداتان تعيشان في الشجرة **وتُشغَّلان من جزيرةٍ فيها
`node_modules`**، ومعهما `TAXO_ROOT` يقول أين الشجرة. **ولا تُخمَّن**:

    TAXO_ROOT='\\wsl.localhost\Ubuntu-24.04\home\<you>\prj\TAXO'
    node tools/capture-screens/capture.mjs  <مجلَّد المخرَج>
    node tools/check-mobile/check-mobile.mjs [--negate]

| الأداة | تقيس | ولا تقيس — **وتقول ذلك** |
|---|---|---|
| `capture-screens` | **الحزمةُ المخدومةُ = `dist`** · **وعلامةٌ تخصّ الشاشة** · **وزوالُ الدوّارة** | **صحّةَ الشاشة بصرياً** — تقول إنها **التي طُلبت وقد اكتملت** لا إنها سليمة |
| `check-mobile` | ٤ مقاسات × ١٠ مسارات: تمريرٌ أفقيّ · عنصرٌ خارجَ الإطار · لمسٌ دون ٤٤ · تقاطعُ اثنين · محتوىً تحت شريطٍ ثابت · وأثرُ لوحة المفاتيح | **خلايا الجداول التي تُمرَّر أفقياً** — تُعدّ وتُقال **ولا تُسقط**، ورفعُها إلى ٤٤ إعادةُ تصميمٍ لا إصلاحُ تخطيط |

**وكلاهما يحتاج البيئةَ قائمةً**: التطبيقاتُ الثلاثةُ على `5176`/`5174`/`5175`
**من `docker port` لا من العُرف** — و`5173` منفذُ الحاوية **من داخلها**، ومن
قصده من المضيف أصاب خادماً أجنبيّاً.

**ولذلك ليسا في `npm run` ولا في CI**: حارسٌ يُشغَّل حيث لا يملك ما يقيسه
**يعلن «لم يُقس» لا «سليم»** — وCI بلا بيئةٍ حيّةٍ ولا Chrome.

**و`--negate` يحقن العطبَ المقيس** (ترويسةٌ لا تلتفّ وأزرارٌ ٣٤) **ويسقط إن
لم يصح الحارس** — فبابٌ يصمت دائماً ليس باباً.
<!--/جديد-->

<!--جديد-->
## الإصدارُ قنواتٌ خمس لا أربع — وتطبيقُ المشرف بابُه `scripts/admin-app-release.sh` (أمرُ المالك ٢٠٢٦-١٢-١٢، البند ٥ز)

**القائمة** — كلُّ إصدارٍ وكلُّ تغييرٍ في الأيقونات أو الغلاف الأصليّ:

1. **الراكبُ والكبتن**: الوسم ⇐ Play ⇐ `bash scripts/site-apks.sh <N>` — **وهو يختم بتطبيق المشرف** (الخطوة ٥: `admin-app-release.sh --if-stale`).
2. **تطبيقُ المشرف** (ليس على Play): CI يبني `taxo-admin-apk` **وحدَه** حين يمسّ إيداعٌ على `master` غلافَه (`admin-panel/android` ·
   `capacitor.config.ts` · `package.json`/القفل · `tools/channels.mjs`)، أو بـ`workflow_dispatch`. والنشرُ من Git Bash:
   `bash scripts/admin-app-release.sh` (يبني إن لزم، ويفحص مفتاحَ المشرف، وينشر، ويقرأ المنشور). **و`--if-stale` لا يفعل شيئاً إن لم يتأخّر.**
3. **الأيقونات**: `design/winter-icons-2026/pipeline/compose.py` يكتب للثلاثة (`APPS = supervisor, captain, rider`) — **والكتابةُ ليست نشراً**:
   بعد دمجها يُشغَّل البندان ١ و٢.
4. **التحقّق**: الرقمُ المنشورُ (`/admin-app` في اللوحة) = `git rev-list --count` لإيداعه، وشريطُ «إصدارٌ جديد» يظهر في التطبيق المثبَّت.

**ولمَ كُتب**: أيقوناتُ الشتاء دخلت `admin-panel/android` يومَ ١١/١٢ ونُشرت 1786 — **وصفحةُ التحديث في الغلاف المثبَّت كانت تسقط**
(`installPreloadReload` يُلغي `vite:preloadError` فيحلّ Vite الاستيرادَ بـ`undefined`)، فلم يتحدّث هاتفُ المالك عن 1638 قطّ.

## `scripts/deploy.sh` على هذا الجهاز — **يُشغَّل من Git Bash لا من WSL** (قِيس ٢٠٢٦-٠٩-١٠)

**والسببُ مقيسٌ لا مُقدَّر**: الشجرةُ في WSL، **و`ssh.exe` الخاصُّ بويندوز هو
العميلُ الوحيدُ الذي يملك المفتاح** (المفتاحان `taxo-contabo` و`taxo-deploy`
**كلاهما بعبارة مرور**، ووكيلُ WSL فارغ). **وجسرُ WSL→`ssh.exe` يموت في منتصف
تدفّقٍ ثنائيٍّ كبير** — أي في نقل `bundle.tar` بالبوّابة الثالثة.

**وثلاثةُ وجوهٍ لسقوطٍ واحد، وقعت كلُّها في جولةٍ واحدة:**

| ما ظهر | ما هو |
|---|---|
| تعلُّقٌ سبعَ دقائقَ على `SELECT version_num` بلا مهلةٍ تقطعه | `ssh.exe` بلا طرفيّةٍ (`setsid`) ينتظر وحدةَ تحكُّمٍ لا وجودَ لها |
| `bundle.tar` **بزيادةِ ١٫٨٤ ميغا** ثم «Skipping to next header» | حشوٌ في التدفّق — **لا بترة**، ولا قلبَ نهاياتِ أسطر (CR = 0.37% = المعدّلُ الطبيعيّ) |
| توقّفٌ عند 1,912,832 بايتاً **ولا عمليةَ `ssh` قائمة** | الجسرُ مات وترك `bash` ينتظر ابناً لن يعود |

**وعُزل المتغيّر**: وُجِّهت النسخةُ إلى ext4 داخل WSL (`TAXO_BACKUP_DEST`)
فسقطت كذلك — **فليست 9p على `/mnt/d`، بل الجسر**. ومن Git Bash تمَّ النقلُ
نفسُه **في دقيقتين**.

**وشرطان لا واحد** لتشغيله من Git Bash:

1. **`core.fileMode` يُعطَّل بالبيئة لا بتعديل إعداد** — Git Bash يقرأ شجرةَ
   WSL **«٥١ تغييراً» وهي نظيفة** (بتُّ التنفيذ وحدَه)، **والبوّابةُ الأولى
   تسقط بقراءةٍ كاذبة**. و`git -c` لا ينفع لأن السكربت ينادي `git` مباشرةً:

       export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.fileMode GIT_CONFIG_VALUE_0=false

2. **ويُطلق عمليةَ ويندوزَ مستقلّةً** خارج متتبِّع المهامّ — **وإلا قتله ضغطُ
   الذاكرة في منتصف البوّابة الخامسة** (وقع: متاحٌ ٥٩٧ ميغا من ١١,٩٩٢، والحالُ
   بعده **نصفُ مطبَّقة**: الخادمُ سحب، والحاوياتُ لم تُعَد).

       Start-Process bash.exe <ملفُّ مشغِّل>   # **ملفٌّ لا سطرٌ مقتبَس**

   **ووسائطُ `Start-Process` تُعاد اقتباسُها فتكسر السطر** — جُرِّب سطرٌ فيه
   `&&` و`>` فمات صامتاً بلا سجلّ.

**⚠ ولا تُمرَّر مسارات WSL من Git Bash إلى `wsl.exe`**: MSYS يحوّل
`/home/loly3/...` إلى `C:/Program Files/Git/home/loly3/...` — **فأنشأ مجلَّد
`C:` داخل الشجرة** وأوسخها. يُصرَّح المتغيّرُ **داخل** `bash -lc` لا خارجه.

**وهذه قواعدُ كانت تُتذكَّر — والتي تُتذكَّر تُنسى. فصارت شرطاً يُطبَّق**
(2026-09-11): **`scripts/deploy-here.sh`** يضبط الاثنين ويرفض ما عداهما، ثم
ينادي `deploy.sh` نفسَه.

    bash scripts/deploy-here.sh        # من Git Bash وحدَها

**ويرفض بنصِّه**: من WSL يخرج `1` بعلّة الجسر؛ وبشجرةٍ ليست نظيفة يخرج `1`
ويسرد الأسطر. **وأثرُ ضبطِه مقيس**: `git status --porcelain` من Git Bash على
شجرة WSL **بلا ضبطٍ ٥٣ سطراً، ومعه سطران**.

**⚠ ولم يُقَس رفعٌ كاملٌ خلاله بعد** — قِيست مساراتُ رفضِه وحدَها، والحدُّ
مكتوبٌ في رأس الملفّ.
<!--/جديد-->

<!--جديد-->
## ⚠ والعطبُ الثالثُ يقتل الرفعَ في **الوضعين معاً** — **تصحيحٌ يعلو ما فوقه** (قِيس ٢٠٢٦-٠٩-١٨)

**السطرُ الذي فوق هذا يقول**: «يُطلق عمليةَ ويندوزَ مستقلّةً خارج متتبِّع
المهامّ — **وإلا** قتله ضغطُ الذاكرة». **والقياسُ أسقط شِقَّ «وإلا»**:
**العمليةُ المستقلّةُ قُتلت ثلاثَ مرّاتٍ من أربع.** فالاستقلالُ **لا يحمي من
القتل**، وإنما يُخفي سببَه.

### الأربعُ، بأوقاتها ووضعِ إطلاقها

| السجلّ | الإطلاق | ما وقع |
|---|---|---|
| `deploy-20260918T010630Z` | مستقلّة | صمت بعد `01:09:23Z` — والبناءُ تمّ على الخادم `01:16Z` |
| `deploy-20260918T022746Z` | مستقلّة | **نجا، وخضّرت الستُّ كلُّها** |
| `deploy-20260918T025646Z` | مستقلّة | صمت بعد `03:19:16Z` — و`BUILT=4` على الخادم |
| `deploy-20260918T035753Z` | مستقلّة | صمت بعد `04:00:41Z` |
| مهمّةٌ يتتبّعها الهيكل | **متتبَّعة** | **قُتلت، وقيل السببُ بنصّه** |

**والموضعُ واحدٌ في الأربع**: بعد إطلاق بناء الواجهات، **في حلقة الاستطلاع**،
**والبوّاباتُ ١-٥ قد خضّرت** — فتسقط السادسةُ وحدَها.

### والفرقُ الحقيقيُّ بين الوضعين: **مَن يقول السبب**

**المستقلّةُ تموت صامتة**: السجلُّ يتوقّف عند آخر سطرٍ ولا رسالةَ ولا رمزَ
خروج، **فيُقرأ الصمتُ «ما زال يبني»** — وهو أخطرُ من سقوطٍ معلَن.
**والمتتبَّعةُ تموت ناطقة**، وبنصّها:

    Background command … was stopped because the system is running low on memory

**فالمتتبَّعةُ ليست الخطأ — هي التي كشفت الخطأ.** وثلاثُ جولاتٍ صامتةٍ سبقتها
ظُنَّ في كلٍّ منها ظنٌّ آخر.

### العلاجُ الحقيقيُّ: الذاكرةُ قبل الإطلاق

**المتاحُ لحظةَ القتل: ٦٦٧ ميغا من ١١,٩٩٢** — وفي الجولة المسجَّلة قبلها ٥٩٧.
**فالرقمُ الذي يُقاس قبل كلِّ رفع**، ويُفرَّغ ما يشغله:

    powershell -NoProfile -Command "(Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory/1KB"

**ولا يُقرأ الإطلاقُ المستقلُّ ضماناً**: هو شرطٌ لأسبابٍ أخرى مكتوبةٍ فوق
(اقتباسُ الوسائط وبيئةُ `git`)، **وليس درعاً أمام قاتل الذاكرة**.

### وحين تقع: **تُقاس السادسةُ بيدٍ، وتُقال «لم يطبعها السكربت» لا «خضراء»**

**والفرقُ ليس لفظاً**: البوّابةُ حكمٌ يُصدره البابُ، **وما قاسه إنسانٌ بيده
مقياسٌ لا حكم** — فيُسمّى باسمه (قاعدةُ «حارسٌ يُشغَّل حيث لا يملك ما يقيسه
يعلن *لم يُقس* لا *سليم*»). وما يُقاس، سبعةٌ:

1. **إيداعُ الخادم = الرأس** — `git -C ~/taxo rev-parse HEAD` مقابلَ المحلّيّ.
2. **الحاويات** — عددُها، **وصفرُ متوقّفة**.
3. **الصحّة على النطاقين** — `stg-api` و`api`، **ويُقرأ `"environment"` لا
   الرمزُ وحدَه**: الخادمُ يعلن `production` وجهازُ التطوير `development`.
4. **`alembic current`** = رأسُ الشجرة.
5. **صفحاتُ السياسة الأربع** — الطولُ فوق ٤٠٠٠ بايت، **ونسختُها المخبوزةُ
   مقابلَ المنشورة** (`data-policy-version` مقابل `/api/policy`).
6. **وكيلُ `/api/` يجيب من الأصل** — `‎/api/landing?country_code=JO`.
7. **مسحُ السجلّ** — `docker compose logs --since <مدّة>` على الخدمات السبع.

**وما لا يُقاس بهذا كلِّه فيبقى مقولاً**: **المسارُ الحيُّ من متصفّح**
و**الأعمدةُ الأربعةُ للثلاثة** — وهما مكتوبان في ذيل البوّابة نفسِها.
<!--/جديد-->

<!--جديد-->
## `scripts/dev-up.sh` — **يُشغَّل بعد كلِّ إعادة تشغيل** (قرارُ المالك ٢٠٢٦-٠٩-١٢)

    bash scripts/dev-up.sh

**هذا أوّلُ أمرٍ بعد إقلاع الجهاز أو إقلاع Docker Desktop** — قبل أيِّ بناءٍ
وقبل أيِّ قياسٍ على هاتف. **ولا يمسّ ما يعمل**: يُقيم الناقصَ ولا يُعيد القائم.

### ولمَ بابٌ لا أمرُ `up -d` عارياً

**سقطت الحزمةُ التجريبيةُ على الهاتف ثلاثَ مرّاتٍ في يومٍ واحد، بثلاثة وجوه
ولسببين عارضين وواحدٍ دائم** (قِيس ٢٠٢٦-٠٩-١١/١٢):

| ما ظهر | ما هو | أيعود وحدَه؟ |
|---|---|---|
| `dev-*` تردّ `530 · error code: 1033` | `taxo-tunnel` خرج `(255)` منذ ٤١ ساعة | **عارض** |
| `dev-*` تردّ `502` | حاويتا الواجهة `Restarting (127)` · `sh: npm: not found` بعد إقلاع Docker | **عارض** |
| «تعذّر الوصول إلى الخدمة · `ERR network_unreachable`» | `VITE_API_BASE_URL: http://127.0.0.1:8001` — **وهو الهاتفُ نفسُه** | **دائم — أُصلح في compose** |

**والثلاثةُ تُقرأ عَرَضاً واحداً على الشاشة**، فيُصلَح العارضُ ويُظنّ الأمرُ
انتهى — **ثمّ يعود المشهدُ نفسُه لأن الدائمَ لم يُمسّ**. وهذا بعينه ما جعله
يبدو «يتكرّر كلَّ مرّة».

> **ورسالةُ CORS التي ظهرت أوّلاً لم تكن CORS**: حافّةُ Cloudflare تردّ `530`
> **بلا ترويسة `Access-Control-Allow-Origin`** حين لا نفقَ خلفها، فيسمّي
> المتصفّحُ العطبَ بأقربِ عَرَضٍ يراه. **نصٌّ واحدٌ لعلّتين** — والتعليقُ في
> `backend/app/core/config.py` يوثّق العلّةَ الحقيقيةَ الأولى (٢٠٢٦-٠٩-٠٩)
> فيُقرأ تشخيصاً لغيرها.

### وما يقيسه — **الجوابُ لا السجلّ**

1. **حالُ كلِّ حاوية بعد ١٢ ثانية** لا لحظةَ الأمر — **ودورةُ السقوط لا تُقرأ
   في الثانية الأولى**.
2. **جوابُ النطاقات الأربعة** — `530` يُسمّى «النفقُ غيرُ متّصل» و`502` «النفقُ
   حيٌّ وما خلفه ساقط»، **فلا يُخلط العَرَضان**.
3. **وما يُخدَم للهاتف**: `VITE_API_BASE_URL` مقروءاً من الحاوية — **ويسقط
   الفحصُ إن كان `127.0.0.1`** ولو كان كلُّ شيءٍ آخرَ أخضر.

**ولا يُقرأ خروجُ `docker compose up -d` بصفرٍ حياةً**: يخرج بصفرٍ وحاويةٌ تدخل
دورةَ سقوطٍ بعده بثوانٍ. **فالدليلُ جوابُ النطاقات وحدَه.**

### ومُبدَّلٌ واحدٌ لمن يطوّر بلا نفق

    TAXO_DEV_API_BASE=http://127.0.0.1:8001 docker compose --env-file .env.local up -d

**ولا يُحرَّر `docker-compose.yml`** — تحريرُه يركب إيداعاً لا شأنَ له به.
<!--/جديد-->

<!--جديد-->
### الذاكرةُ على هذا الجهاز — حملٌ ثقيلٌ واحدٌ في كلِّ مرّة (أمرُ المالك ٢٠٢٦-١٠-٢٩)

**١٢GB لكلِّ شيء**: ويندوز وChrome وجلساتُ Claude (~٥GB وحدَها) وWSL وDocker Desktop والمحاكي وGradle. **وقِيس اليومَ ما يقع حين يُنسى**:
أوقف Claude Code بناءَ حزمتَي Play وانتظاراً «لضيق الذاكرة» (المتاحُ في ويندوز ٠٫٧GB والملتزَمُ ٢١٫٥GB على ١١٫٧).

1. **قبل أيِّ عملٍ ثقيل** (بناءُ Gradle · المحاكي · مجموعةُ الاختبارات · Docker Desktop): `(Get-Counter '\Memory\Available MBytes')` في ويندوز
   — **دون ٢٥٠٠MB لا يبدأ**؛ يُغلق ما لا يلزم أوّلاً (`memory/memory-pressure-close-anything.md`).
   **وعدّله المالك ٢٠٢٦-١٢-١٢**: يُبنى ولو قلّت الذاكرةُ عن ٢٥٠٠MB — بقفل `taxo-heavy.lock` كالعادة (لا يُكتب فوق قفلٍ ممسوك؛ يُنتظر)،
   وعملٌ ثقيلٌ واحدٌ بتوازٍ أقلّ (عمّالٌ وخيوطٌ أقلّ). **ولا يُغلق إلا ما شغّله الوكيلُ نفسُه** (بناءٌ قديم، خادمُ تطوير، مشغّلُ اختبار) — لا عملياتِ
   وكيلٍ آخر ولا عملَ Fawri ولا المحاكي ولا Chrome ولا شيئاً للمالك. وDocker/WSL يُوقفان عند الحاجة وحدَها بلا حذفِ حاويةٍ أو صورةٍ أو مجلّدِ بيانات.
   **وإن سقط بناءٌ لضيق الذاكرة: يُعاد مرّةً بتوازٍ أقلّ، فإن سقط ثانيةً يُقال للمالك ما يُغلق.**
2. **واحدٌ في كلِّ مرّة**: لا محاكي وبناءٌ معاً، ولا بناءان، ولا مجموعةٌ وبناء.
3. **وبعده يُطفأ**: الحاويات (`docker stop`)، والمحاكي، وDocker Desktop إن لم يلزم (`docker desktop stop`) — **وحلقاتُ المراقبة**: أداةُ
   Monitor تنتهي **ولا تقتل سكربتَها** (قِيس: أربعُ حلقاتٍ بقيت تعمل وتتّصل بالإنتاج مرّتين في الدقيقة فأغلقت منفذَ ssh ساعة).
4. **الحدودُ المضبوطة**: `C:/Users/loly3/.wslconfig` (السقفُ 6GB — وهو سقفُ Docker Desktop أيضاً —، والمبادلةُ 8GB، و`autoMemoryReclaim=gradual`)
   · `~/.gradle/gradle.properties` في WSL (`-Xmx1536m`، بلا خادمٍ يبقى، عاملان) · `NODE_OPTIONS=--max-old-space-size=2048` في `~/.profile`
   · **وحاوياتُ المشاريع الأخرى ومكدّساتُ TAXO القديمة `restart=no`** — تُقلع بيدٍ لا وحدَها.
<!--/جديد-->
