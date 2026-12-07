"""**نطاقُ الدولة** (أمرُ المالك ٢٠٢٦-١٢-٠٧ ليلاً — تطبيقُ المشرف، الأمرُ الثاني/١): من لا يملك صلاحيّةَ دولةٍ يرى الكلَّ كما كان،
ومن مُنح بعضَها **لا يُخدَم في غيرها** — في المبدّل وعلى كلِّ بابٍ يحمل الدولة."""

from __future__ import annotations

from sqlalchemy import select

from app.models.admin_permission import AdminPermissionGrant
from app.models.enums import AdminPermission
from app.models.user import User


async def _limit(session_factory, phone: str, permissions: list[AdminPermission]) -> None:
    async with session_factory() as session:
        user = await session.scalar(select(User).where(User.phone == phone))
        for permission in permissions:
            session.add(AdminPermissionGrant(user_id=user.id, permission=permission))
        await session.commit()


async def test_without_country_permissions_everything_is_as_before(client, support_headers):
    countries = (await client.get("/admin/countries", headers=support_headers)).json()["countries"]
    assert {row["country_code"] for row in countries} == {"JO", "LY", "DZ"}


async def test_scoped_staff_sees_and_reaches_only_their_country(client, admin_headers, session_factory):
    await _limit(
        session_factory,
        "+962790000001",
        [AdminPermission.READ_ONLY, AdminPermission.SETTINGS_WRITE, AdminPermission.COUNTRY_JO],
    )
    countries = (await client.get("/admin/countries", headers=admin_headers)).json()["countries"]
    assert [row["country_code"] for row in countries] == ["JO"]
    assert (await client.get("/admin/stats/overview", params={"country_code": "JO"}, headers=admin_headers)).status_code == 200
    refused = await client.get("/admin/stats/overview", params={"country_code": "DZ"}, headers=admin_headers)
    assert refused.status_code == 403
