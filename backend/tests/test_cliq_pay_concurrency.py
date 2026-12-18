"""تزامنُ بطاقة كليك الأردن (أمرُ المالك ١٨/١٢ — `services/cliq_pay.py`).

**ما يملكه القفل** (`cliq_pay.method(for_update=True)` في `save_settings`): أن يقرأ الحفظُ الثاني ما ثبّته الأوّل قبل أن يكتب — فيقول التدقيقُ
الحقيقة: «كان اسمُ المستلم كذا فصار كذا» **بالترتيب الذي وقع**. بحذف القفل يقرأ الحفظان الصفَّ نفسَه قبل أيِّ تثبيت، فيكتب كلاهما «كان: الأصل»
— **وسجلُّ من غيّر معرّفَ تحويل المال يكذب** في أهمّ موضعٍ فيه: أين يذهب مالُ الناس.

والتداخلُ **مُرتَّبٌ عمداً لا متروكٌ للحظ** (كما في `test_driver_documents_concurrency.py`): الأوّلُ يكتب ولا يُثبّت، والثاني يبدأ وهو مفتوح.
"""

from __future__ import annotations

import asyncio

from sqlalchemy import select

from app.models.audit import AdminAuditLog
from app.models.enums import AuditAction
from app.models.user import User
from app.services import cliq_pay

DEADLOCK_TIMEOUT = 20
#: **قيمُ اختبارٍ لا بياناتُ أحد** — المعرّفُ والاسمُ يكتبهما المالكُ في الإنتاج من بطاقته
ALIAS = "TESTALIAS01"


async def _owner(session_factory) -> User:
    async with session_factory() as session:
        return await session.scalar(select(User).where(User.phone == "+962790000078"))


async def _save(session_factory, owner: User, recipient: str, *, hold: float = 0.0) -> None:
    async with session_factory() as session:
        await cliq_pay.save_settings(
            session, actor=owner, alias=ALIAS, recipient=recipient, min_amount=None, max_amount=None, enabled=False
        )
        if hold:
            await asyncio.sleep(hold)
        await session.commit()


async def test_two_saves_at_once_leave_an_audit_trail_in_the_order_they_happened(
    session_factory, owner_headers: dict
) -> None:
    owner = await _owner(session_factory)
    await _save(session_factory, owner, "TEST ONE")

    async def _second_meanwhile() -> None:
        await asyncio.sleep(0.05)
        await _save(session_factory, owner, "TEST THREE")

    await asyncio.wait_for(
        asyncio.gather(_save(session_factory, owner, "TEST TWO", hold=0.3), _second_meanwhile()),
        timeout=DEADLOCK_TIMEOUT,
    )

    async with session_factory() as session:
        provider = await cliq_pay.method(session)
        assert provider is not None and provider.account_holder == "TEST THREE"
        rows = (
            await session.scalars(
                select(AdminAuditLog)
                .where(AdminAuditLog.entity_id == provider.id, AdminAuditLog.action == AuditAction.UPDATE)
                .order_by(AdminAuditLog.created_at)
            )
        ).all()
    trail = [
        (row.details["changes"]["recipient"]["before"], row.details["changes"]["recipient"]["after"])
        for row in rows
        if row.details and "recipient" in row.details.get("changes", {})
    ]
    # بالقفل: «واحد ⇐ اثنان» ثمّ «اثنان ⇐ ثلاثة». وبلا قفل: «واحد ⇐ اثنان» و«واحد ⇐ ثلاثة» — والثاني كذب
    assert trail == [("TEST ONE", "TEST TWO"), ("TEST TWO", "TEST THREE")], trail
