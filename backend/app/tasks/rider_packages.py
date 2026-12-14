"""**باقاتُ الكيلومترات — كلَّ ربع ساعة** (SPEC §١٦٧): تذكيرُ التجديد قبل يوم، ثمّ لكلِّ باقةٍ انتهت: **تجديدٌ تلقائيٌّ إن شغّله الراكبُ بيده**،
فترحيلُ الباقي بسقف الإعداد إلى باقة التجديد، **وما فوقه ينتهي فيصير دخلاً**. كلُّ باقةٍ في معاملتها وتحت قفل صفّها — فعطبُ واحدةٍ لا يوقف غيرَها."""

from __future__ import annotations

import logging
from datetime import UTC, datetime
from typing import Any

from app.core.db import SessionLocal
from app.core.redis_client import get_redis_client
from app.models.rider_package import RiderPackage
from app.services import notifications, rider_packages
from app.services.push import PushMessage
from app.tasks.celery_app import celery_app, run_async
from app.ws.events import PackageEvent

log = logging.getLogger(__name__)


async def _remind() -> int:
    sent = 0
    redis = get_redis_client()
    async with SessionLocal() as session:
        now = datetime.now(UTC)
        due = await rider_packages.due_for_reminder(session, now)
        targets = []
        for package in due:
            package.renew_reminded_at = now
            targets.append((package.rider_id, package.price, package.currency))
        await session.commit()
        for rider_id, price, currency in targets:
            await notifications._safe_notify(
                session,
                redis,
                user_id=rider_id,
                message=PushMessage(
                    title="تجديدُ باقتك غداً",
                    body=f"ستُجدَّد باقتُك تلقائيّاً غداً بـ {price:f} {currency.value} من محفظتك. يمكنك إيقافُ التجديد من شاشة الباقات.",
                    data={"type": PackageEvent.RENEW_REMINDER.value},
                ),
            )
            sent += 1
    return sent


async def _expire() -> int:
    closed = 0
    async with SessionLocal() as session:
        ids = await rider_packages.due_for_expiry(session, datetime.now(UTC))
    for package_id in ids:
        async with SessionLocal() as session:
            try:
                package = await session.get(RiderPackage, package_id, with_for_update=True)
                if package is None or package.closed_at is not None:
                    continue
                now = datetime.now(UTC)
                await rider_packages.auto_renew(session, package)
                await rider_packages.close_expired(session, package, now)
                await session.commit()
                closed += 1
            except Exception:  # noqa: BLE001 — باقةٌ تسقط تُسجَّل وتُعاد في الدورة التالية، ولا توقف غيرَها
                await session.rollback()
                log.exception("rider package expiry failed", extra={"package_id": str(package_id)})
    return closed


async def _week_losses(now: datetime | None = None) -> list[dict[str, str]]:
    """**تنبيهُ المالك إن خسرت باقةٌ فعلاً في الأسبوع الماضي** (أمرُ المالك ١٤/١٢ مساءً، البند ٢) — لكلِّ خطّةٍ ربحُها سالب: تنبيهٌ في صندوق
    اللوحة وعلى هاتفه، بالدولة والخسارة وعدد الرحلات. **قراءةٌ لا كتابةَ في مال**، والأسبوعُ سبعةُ أيّامٍ تنتهي بلحظة التشغيل."""
    import uuid
    from datetime import timedelta

    from app.models.rider_package import RiderPackagePlan
    from app.services import alert_capture

    end = now or datetime.now(UTC)
    losses: list[dict[str, str]] = []
    async with SessionLocal() as session:
        for row in await rider_packages.week_profits(session, end - timedelta(days=7), end):
            if row.profit >= 0:
                continue
            plan = await session.get(RiderPackagePlan, row.plan_id)
            name = plan.name if plan is not None else str(row.plan_id)
            text = f"{name}: خسارة {-row.profit:f} {row.currency} في {row.rides} رحلة هذا الأسبوع"
            losses.append({"country": row.country_code.value, "plan": name, "profit": f"{row.profit:f}", "rides": str(row.rides)})
            alert_capture.ship_after_commit(
                None, "package_loss", "signal", uuid.uuid4(), country=row.country_code.value, provider=text,
            )
            log.warning("package weekly loss", extra={"plan_id": str(row.plan_id), "profit": f"{row.profit:f}"})
    return losses


@celery_app.task(name="app.tasks.rider_packages.week_losses", ignore_result=True)
def week_losses() -> list[dict[str, str]]:
    return run_async(_week_losses())


@celery_app.task(name="app.tasks.rider_packages.cycle", ignore_result=True)
def cycle() -> dict[str, Any]:
    return {"reminded": run_async(_remind()), "closed": run_async(_expire())}
