"""**تحريرُ عرضٍ من لوحة العروض وتحريرٌ ثانٍ يتداخلان** (أمرُ المالك ٢٠٢٦-١٢-١٢ الثالث، البند ٤: «كلُّ تغييرٍ مسجَّل — من، ومتى،
والقيمةُ القديمةُ والجديدة»).

`offer_board.update` يأخذ قفلَ صفِّ العرض (`with_for_update`) قبل أن يقرأ القيمةَ القديمة. **ولمَ يلزم**: سجلُّ التغيير يقول
«من كذا إلى كذا»، وسقفُ ميزانيّة «TAXO تتحمّل» يُحرَّر من هنا — فتحريران متزامنان بلا قفلٍ يقرآن القيمةَ القديمةَ نفسَها،
**فيقول السجلُّ إن الثاني غيّر من قيمةٍ لم تكن قائمةً حين كتب**، وتضيع القيمةُ التي كتبها الأوّل من سلسلة السجلّ.

**والاختبارُ تداخلٌ مقصود لا تزامنٌ عبر HTTP**: الأوّلُ يحرّر ويُبقي معاملتَه مفتوحة، والثاني يبدأ قبل أن يلتزم. **بالقفل ينتظر
الثاني ثمّ يقرأ ما كتبه الأوّل؛ وبحذفه يقرأ القيمةَ القديمة** فيسقط الاختبار.

**وقِيس بحذفه (٢٠٢٦-١٢-١٢) فسقط بأثرٍ ثانٍ أشدّ**: الثاني لا يرى الرمزَ المرتبطَ الذي أنشأه الأوّلُ ولم يلتزم، فينشئ رمزاً ثانياً
بالاسم نفسِه ويسقط على `uq_promo_codes_country_code` —**فالقفلُ يحرس أيضاً رمزاً واحداً لكلِّ عرض**.
"""

from __future__ import annotations

import asyncio
import uuid

from httpx import AsyncClient
from sqlalchemy import select

from app.models.audit import AdminAuditLog
from app.models.user import User
from app.services import offer_board


async def test_two_interleaved_edits_chain_their_old_and_new_values(
    client: AsyncClient, jordan_settings: None, admin_headers: dict, session_factory
) -> None:
    board = await client.get("/admin/offer-board", params={"country_code": "JO"}, headers=admin_headers)
    assert board.status_code == 200, board.text
    offer = next(row for row in board.json()["offers"] if row["key"] == offer_board.STAMP_CARD)
    start = offer["per_user_limit"]

    async with session_factory() as session:
        actor_id = await session.scalar(select(User.id).where(User.phone == "+962790000001"))

    async def second() -> None:
        async with session_factory() as other:
            actor = await other.get(User, actor_id)
            await offer_board.update(other, offer_id=offer["id"], changes={"per_user_limit": 7}, actor=actor)
            await other.commit()

    async with session_factory() as first:
        actor = await first.get(User, actor_id)
        await offer_board.update(first, offer_id=offer["id"], changes={"per_user_limit": 5}, actor=actor)
        task = asyncio.create_task(second())
        await asyncio.sleep(0.6)
        # **بالقفل لم ينتهِ الثاني** — ينتظر التزامَ الأوّل
        assert not task.done()
        await first.commit()
    await asyncio.wait_for(task, timeout=15)

    async with session_factory() as session:
        rows = (
            await session.scalars(
                select(AdminAuditLog)
                .where(AdminAuditLog.entity_id == uuid.UUID(offer["id"]))
                .order_by(AdminAuditLog.created_at, AdminAuditLog.id)
            )
        ).all()
    changes = [row.details["changes"]["per_user_limit"] for row in rows if "per_user_limit" in (row.details or {}).get("changes", {})]
    assert changes == [{"old": start, "new": 5}, {"old": 5, "new": 7}], changes
