<!--جديد-->
# قواعدُ الشيفرة: المراحل والأقفال والتزامن — منقولٌ من CLAUDE.md (٢٠٢٦-١٢-١٠)

> **يُفتح قبل أن تكتب مساراً يغيّر حالةَ صفٍّ أو يمسّ مالاً أو قفلاً، أو تبدأ عملاً من مراحل `SPEC.md`.** وثوابتُ المواصفة باقيةٌ في `CLAUDE.md`.
<!--/جديد-->
## Project rules that override defaults

**`SPEC.md` is the single source of truth.** It is written in Arabic and defines every table, flow,
and constraint. If a requirement is ambiguous, ask before implementing. Do not add features it does
not describe.

**When you deviate from `SPEC.md` for a justified reason, update `SPEC.md` in the same session,
before the commit.** A deviation that outlives its session stops being a decision and becomes a
discrepancy nobody can tell from a bug.

**Section 16 of SPEC.md is a strict, ordered 13-stage plan — one stage per session.** Stages 1
(infrastructure, FastAPI skeleton, Alembic, `users`/`drivers`/`vehicles`, phone+password auth with
JWT), 2 (per-country settings tables, encrypted `provider_credentials` with admin CRUD, seed
script, `GET /config`), 3 (`rides`, Mapbox Directions pricing, request/status endpoints), 4
(Redis GEO presence, dispatch algorithm, WebSocket tracking and ride events), 5 (the
`wallet_transactions` ledger, rider topup/transfer, driver wallet and withdrawals), **6-أ**
(`payments` with cash/manual-CliQ/wallet/mixed and disputes, `ride_route_points` with `final_fare`
recalculation, `ratings`), **6-ب** (Telr card integration — `provider_orders`, hosted payment
page, signed webhook, instant card wallet topup, `saved_cards` tokenization and one-tap pay,
provider-side refunds), **7** (`driver_subscriptions`, purchase over all four channels, the
dispatch subscription check, and the Celery sweep), **8** (the full contracts page with test
connection, unified provider interfaces with mocks, and the OTP/Push/automatic-CliQ/payout
integrations), **9** (`customer-app/` — the rider PWA, plus the in-app CliQ payment page and the
backend fields it needed) and **9-ب** (backend only: driver-document upload/review on the
long-dormant `driver_documents` table, `core/storage.py`, and the `user_notifications` inbox
written from both send doors) are complete. **Stage 11 (the admin panel, `admin-panel/`) has begun** — shell, login, live map, drivers/documents,
finance (withdrawals and CliQ topups), disputes, campaigns, per-country settings and the provider
contracts page. The overview sits on `services/stats.py`, where three rules live: **aggregation happens in
the backend, full stop** — the same reasoning §14 applies to money, because a panel that sums rows
itself shows a number that disagrees with the database the moment a page is truncated; **"today" is
the country's day**, computed in the timezone stored on `notification_settings` (a UTC server
otherwise clips three hours off the start of an Amman day and adds three from yesterday); and
**"online now" counts live presence keys in Redis, not `drivers.is_online`** — the column says "the
switch is up", not "he is here", so an app killed mid-shift keeps its column raised until the key
expires.
**Stage 10's screens (the driver PWA, `driver-app/`) are
complete** — login/recovery, three-step registration, home with the offer card and active ride,
collect/rate/subscription, the ride log with details and dispute, the wallet with its withdrawal
sheet and request list, the account tab with settings/vehicle/cards, the notifications inbox and
the CliQ confirmation card. Do not implement
anything from a later stage unless the user asks for that stage. When a later-stage concern
appears in current code (e.g. no Celery job sweeps stale
`provider_orders` yet, no retention sweep trims `user_notifications`, and the campaigns page in the
admin panel lands in stage 11 while its endpoints already exist), leave a comment naming the stage
rather than building ahead.

**Any path that changes a row's status locks that row with `for_update` *before* it checks the
transition.** Reading the row, validating `current → target`, then writing is not atomic on its own:
under Postgres' READ COMMITTED default, concurrent requests all read the same pre-commit status,
all pass the check, and all report success. Load the row with `select(...).with_for_update()
.execution_options(populate_existing=True)` — see `topups.get_request` / `withdrawals.get_request`
(`for_update=True`) and `rides.cancel_ride` (`session.refresh(..., with_for_update=True)`).

**Lock order is always: the ride row, then the request/payment row, then the provider-order row,
then the driver row, then the cancellation-charge row, then the wallet advisory lock.** Every mutating path takes them in that order,
which is why nothing deadlocks. **Two paths let the driver himself drop his own approval —
replacing a required document and editing a vehicle's identity fields — and both re-read
`drivers.status` under `drivers_service.lock` (a `refresh(..., with_for_update=True)`), never from
the object the router handed them.** What that lock owns is not duplicate work but a **cancelled
suspension**: an admin suspending a driver at the moment he changes his plate would otherwise have
`suspended` overwritten by a `pending` computed from an `approved` read before it, putting a
suspended driver back in the review queue — one approval away from working again.
`test_vehicle_update_concurrency.py` drives exactly that interleaving and fails when the lock is
deleted. In `documents.upload` the lock is taken **after** the document row's, not before, because
the driver row must not be held across an upload whose length the client dictates. Creating payments locks the ride (`payments._payable_ride`) so two
concurrent requests cannot both read the same outstanding amount; every status change locks its own
row (`topups`/`withdrawals.get_request`, `payments.get_payment` with `for_update=True`,
`rides.cancel_ride`); `card_payments._locked_order` locks the payment *before* the
`provider_orders` row, because the admin refund path starts from the payment and then needs its
provider order — reversing either side would deadlock the two against each other; buying a
subscription locks the driver row (`subscriptions._locked_driver`) before reading how far the
driver's coverage already extends, so two concurrent purchases produce consecutive periods rather
than two payments for one month — and the card path takes that lock *after* the provider-order row
because a webhook starts from the order; ledger writes take the wallet lock last. No path takes a
payment row lock and then a ride lock. When a single operation touches two wallets, their advisory
locks are taken in sorted UUID order (`wallet._lock_wallets`). Adding a new lock means fitting it
into this order, not inventing a second one.

<!--جديد-->
**والصفوفُ الحيّةُ لمكالمة الرحلة تلي صفَّ الرحلة** (`ride_calls` رنيناً أو جارية، SPEC §٦٦ — أُدخلت ٢٠٢٦-١٠-٠٨): الترتيبُ صار **الرحلة ← المكالمةُ الحيّة ←
الطلب/الدفع ← …**، ولا مسارَ يأخذ صفَّ مكالمةٍ حيّةٍ بعد قفلٍ تالٍ. **والاستثناءُ الوحيد** حذفُ الحساب: يكتب صفوفَ مكالماتٍ **منتهيةٍ ومسجَّلة** بعد قفلَي
المستخدم والمحفظة — ولا تنتظرها مكالمةٌ حيّة.
<!--/جديد-->

The cancellation-charge row sits between the driver row and the wallet locks, and **all three of its
paths enter from above it**: `collect_with_ride` from inside `payments.settle` (ride → payment →
charge → wallets), `on_wallet_funded` from a topup (no ride, no payment), and the panel's waive /
write-off from the charge itself. Its lock is taken **before** the status is checked, like every other
status change: without it two concurrent waives both read `pending` and one writes "waived" over a
collection that already moved money out of a rider's wallet.

<!--جديد-->
**Account deletion (SPEC §59) fits the same order**: the `users` row → the driver row → the wallet
lock, **as `FOR NO KEY UPDATE`** — every ledger insert takes `KEY SHARE` on the user row through its
foreign key, and `FOR UPDATE` deadlocked a topup against a deletion request (caught by the race test).
<!--/جديد-->

Stage 8 added two mutating paths and both fit the same order. `cliq_topups.apply_state` locks the
provider-order row and then takes the wallet advisory lock (no ride and no payment row exist on a
wallet topup), and asks the acquirer *before* any lock in `reconcile`. `withdrawals.pay_via_provider`
is the deliberate exception to "never hold a row lock across a provider call": the call itself moves
the money, so it cannot run first — two concurrent clicks without the lock are two transfers, and the
lock's scope is one withdrawal row with a capped timeout.

<!--جديد-->
**نقاطُ الهدايا** (أمرُ المالك ١٦/١٢ السادس، `gift_points.redeem`) تدخل الترتيبَ هكذا: **قفلُ نقاط المستخدم الاستشاريّ
(`gift_points:{user}`) ← قفلُ صندوق الدولة الاستشاريّ (`gift_fund:{country}`) ← صفُّ الهدية `FOR UPDATE` (كميّةُ الشهر) ← قفلُ رقم
دفعة البطاقات (`card_batch:{country}` داخل `taxo_cards.create_batch`)**. ولا محفظةَ في الاستبدال: شحنُ البطاقة بابُ البطاقات القائمُ
بعد ذلك في طلبٍ منفصل. **وقفلُ الصندوق هو الحارسُ الوحيد** لاستبدالين معاً من شخصين لهديتين مختلفتين — قِيس بحذفه فسقط
`test_spending_never_exceeds_the_country_fund_even_at_once` ثلاثاً من ثلاث (`[201, 201]`: صُرف ١٠ من ٦). **وإلغاءُ الطلب**
(`set_order_status`) يأخذ صفَّ الطلب ثمّ صفَّ البطاقة ولا يأخذ قفلَ الصندوق: الردُّ لا يزيد الصرف.
<!--/جديد-->

Note which guard actually protects what: the driver row lock is redundant on the wallet purchase
path (the wallet advisory lock already serialises it) and is the *only* guard on the manual and
card paths, which write no ledger entry at all. That is why the concurrency test for it fires two
`POST /admin/subscriptions` at once rather than two wallet purchases — deleting the lock leaves the
wallet test green and turns the manual one's two consecutive periods into two identical ones.

**Never hold a row lock across a provider HTTP call when the call can happen first.**
`card_payments.reconcile` asks the provider *before* taking any lock, then applies the answer under
it: two concurrent settlements each spend one harmless extra `check` instead of one waiting out the
other's 20s network round-trip. Where the call genuinely must run inside the lock (opening an order
under the ride row lock in `card_payments._start`), the lock scope is a single ride and the timeout
is capped in `card_gateway/base.py`.

Do not let an idempotency key stand in for either lock. It bounds the financial damage, but a guard
that only works because the guard behind it also fired is a guard that has already failed — and
this exact defect shipped in stage 5 and was caught only by a concurrency test. Verify the tests
you write for a new lock by deleting the lock and watching them fail: dropping `with_for_update()`
from payment confirmation turns `Counter({200: 1, 409: 2})` into `Counter({200: 3})` while the
ledger still shows one entry, which is precisely the failure a passing sequential test would hide.

**A stage that touches money or state transitions is not done without a concurrency test.**
Sequential request-then-assert tests never enter the code path the locks exist for, so they prove
nothing about them. And write the test against the invariant the lock actually owns. Three concurrent `GET
/wallet/me/topups/cliq/{cart}` calls credit the wallet once *even with the row lock deleted* — the
ledger idempotency key and the wallet advisory lock already cover that — so that assertion proves
nothing about the lock. What the row lock alone owns is the order's **status**: `test_stage8_
concurrency.py::test_two_provider_answers_at_once_leave_a_coherent_order` drives a paid and a failed
settlement into a deliberately ordered interleaving (the first holds its transaction open while the
second starts) and asserts `paid ⇔ exactly one ledger entry`, `failed ⇔ none`. Delete the
`for_update` and it fails with a `failed` order whose money was credited.

Fire the requests together with `asyncio.gather` against the `client` fixture
(same event loop, separate session and transaction per request, so one really waits on the other's
lock in Postgres) and assert the invariant, not the timing: exactly N of M succeed, the losers carry
the *specific* error code, the ledger sum read straight from the database matches, and no
`balance_after` is negative. For deadlock, wrap the gather in `asyncio.wait_for` — a deadlock hangs
rather than raising, so only a timeout can fail the test. `tests/test_wallet_concurrency.py` is the
model to copy.

**User-facing strings, comments, and docs are in Arabic.** Identifiers stay English. Match this.

