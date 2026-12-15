"""**موعدُ دفع الخادم وتنبيهُ المالك** (أمرُ المالك ٢٠٢٦-١٢-١٥ الثاني، البند ٦ — لوحةُ KubDnocB7omqKhfhhWP6J2).

«حقلٌ في اللوحة، وتنبيهٌ لي قبل 7 أيام ثمّ 3 ثمّ يومٍ واحد، حتى أؤكّد الدفع». **فالتنبيهُ أيّامٌ محدّدةٌ ثمّ كلَّ يوم**: ٧ و٣ ثمّ ١ فما دون
(يومُ الموعد وما بعده) **مرّةً في اليوم** حتى يضغط المالكُ «دفعتُ» (فيتقدّم الموعدُ شهراً) أو يحفظ تاريخاً أبعد. **لا دفعَ من هنا ولا مبلغ** —
تاريخٌ يكتبه المالك، وتنبيهٌ في جرس اللوحة وهاتفه (`server_payment_due` في `admin_alerts`، للمالك وحدَه).
"""

from __future__ import annotations

import uuid
from calendar import monthrange
from dataclasses import dataclass
from datetime import UTC, date, datetime
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.server_billing import ServerBilling
from app.models.user import User

TZ = ZoneInfo("Asia/Amman")
#: **الأيّامُ التي يُنبَّه فيها قبل الموعد** — وما دون آخرِها (يومٌ فما دون، والتأخّرُ) كلَّ يوم
ALERT_DAYS = (7, 3, 1)
DAILY_FROM = 1
ALERT_KIND = "server_payment_due"


def today_local(now: datetime | None = None) -> date:
    return (now or datetime.now(UTC)).astimezone(TZ).date()


def add_month(day: date) -> date:
    """**شهرٌ بعده** — ٣١ يناير ⇐ ٢٨/٢٩ فبراير، لا يقفز إلى مارس."""
    year, month = (day.year + 1, 1) if day.month == 12 else (day.year, day.month + 1)
    return date(year, month, min(day.day, monthrange(year, month)[1]))


def days_left(paid_until: date | None, today: date) -> int | None:
    return None if paid_until is None else (paid_until - today).days


def due_today(row: ServerBilling, today: date) -> bool:
    """**أيُنبَّه اليوم؟** — في ٧ و٣، ثمّ كلَّ يومٍ من يومٍ قبل الموعد، ومرّةً في اليوم."""
    left = days_left(row.paid_until, today)
    if left is None or row.alerted_on == today:
        return False
    return left in ALERT_DAYS or left <= DAILY_FROM


def alert_text(row: ServerBilling, today: date) -> str:
    left = days_left(row.paid_until, today)
    stamp = row.paid_until.strftime("%d/%m/%Y") if row.paid_until else "—"
    if left is None:
        when = ""
    elif left > 1:
        when = f"بعد {left} أيام"
    elif left == 1:
        when = "غداً"
    elif left == 0:
        when = "اليوم"
    else:
        when = f"متأخّر {-left} يوم"
    return f"{row.label}: مدفوعٌ حتى {stamp} — {when}. ادفع من لوحة المزوِّد، ثمّ اضغط «دفعتُ» في الرئيسيّة."


@dataclass(frozen=True, slots=True)
class Due:
    provider: str
    days_left: int
    text: str


async def rows(session: AsyncSession) -> list[ServerBilling]:
    return list((await session.execute(select(ServerBilling).order_by(ServerBilling.provider))).scalars())


async def set_paid_until(session: AsyncSession, row: ServerBilling, value: date | None) -> None:
    row.paid_until = value
    # **تاريخٌ جديدٌ يُعيد الحساب**: لا يُمنع تنبيهُ اليوم بأنّ القديمَ نُبِّه فيه
    row.alerted_on = None


async def confirm_paid(session: AsyncSession, row: ServerBilling, actor: User, now: datetime | None = None) -> None:
    """**«دفعتُ — مدّد شهراً»** — شهرٌ بعد الموعد (أو بعد اليوم إن لم يكن موعد، أو كان قد مضى بأكثرَ من شهر)."""
    today = today_local(now)
    base = row.paid_until if row.paid_until is not None and add_month(row.paid_until) > today else today
    row.paid_until = add_month(base)
    row.confirmed_at = now or datetime.now(UTC)
    row.confirmed_by = actor.id
    row.alerted_on = None


async def check(session: AsyncSession, now: datetime | None = None) -> list[Due]:
    """**مهمّةُ الصباح** — ما يستحقّ تنبيهاً اليوم يُختم ويُعاد؛ والإرسالُ على المستدعي بعد الالتزام."""
    today = today_local(now)
    due: list[Due] = []
    for row in await rows(session):
        if not due_today(row, today):
            continue
        row.alerted_on = today
        due.append(Due(row.provider, days_left(row.paid_until, today) or 0, alert_text(row, today)))
    await session.commit()
    return due


def alert_id() -> uuid.UUID:
    return uuid.uuid4()
