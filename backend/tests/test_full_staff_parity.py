"""**كاملُ الصلاحيّات نظيرُ المالك — في كلِّ بابٍ وكلِّ قسم** (أمرُ المالك ٢٠٢٦-١٢-١٢).

**العطبُ المقيس**: بطاقةُ المؤسس ورقمُه وشارتُه لم تظهر لمشرفٍ مُنح كلَّ ما في المصفوفة — المصفوفةُ لم تعرض `founders.export` قطّ
فحمل ٢٨ من ٢٩، وخمسةٌ وأربعون باباً وتسعةُ فحوصٍ تسأل «أهو المالك؟» بالدور.

**والقياسُ هنا بابٌ بابٌ لا قائمةٌ مكتوبة**: كلُّ مسارٍ تحت `/admin` بكلِّ أفعاله يُنادى بحساب المالك وبحسابٍ كامل، **وجسمُ الباب مُستبدَلٌ
بلا شيء** — فلا يجيب إلا الحارس، ولا يُكتب شيءٌ ولا يُنادى طرفٌ خارجيّ. **وجوابُ الحارس واحدٌ للاثنين في كلِّ باب، وبابٌ يُضاف غداً
يُقاس يومَ يُضاف.** ومعه الوجهُ الآخر من الأمر: **الأدوارُ الجزئيّةُ على ما تملك حرفاً** — لا توسيعَ لأحدٍ غيرِ الكامل.
"""

from __future__ import annotations

import inspect
import re
import typing
import uuid

import pytest
from fastapi import FastAPI, Response
from fastapi.routing import APIRoute
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import async_sessionmaker

from app.core.config import settings
from app.core.db import engine
from app.models.admin_permission import AdminPermissionGrant
from app.models.enums import AdminPermission, CountryCode, UserRole
from app.models.user import User
from app.models.user_role_grant import UserRoleGrant
from app.services import permissions

COUNTRIES = frozenset(permissions.COUNTRY_SCOPE.values())


# ═════════════════════════ القاعدة: من الكامل، ومن لا يتّسع


def test_the_full_core_is_every_permission_the_matrix_offered_but_countries() -> None:
    """الحدُّ = كلُّ صلاحيّةٍ سوى الدول وبطاقات المؤسس (الغائبة عن المصفوفة يومَ الأمر) — **مكتوبٌ بيدٍ لا مشتقّ**.

    **وما أُضيف بعده لا يدخله** (بقصده): «إعطاء هدايا التأثيرات والسيارات» (١٧/١٢) تصل الكاملَ لأنه يُقرأ `ALL` كالمالك."""
    assert permissions.FULL_CORE == permissions.ALL - COUNTRIES - {
        AdminPermission.FOUNDERS_EXPORT,
        AdminPermission.COSMETIC_GIFTS_GRANT,
        # «إرسال كابتن لراكب» (٣١/١٢) — بعد يوم الأمر، وتصل الكاملَ لأنه يُقرأ `ALL`
        AdminPermission.CAPTAIN_SEND,
    }


def test_full_means_the_whole_core_without_a_country_restriction() -> None:
    core = permissions.FULL_CORE
    assert permissions.is_full(core)
    assert permissions.is_full(core | COUNTRIES)  # الدولُ الثلاثُ كغيابها: كلُّ الدول
    assert permissions.is_full(permissions.ALL)
    assert not permissions.is_full(core | {AdminPermission.COUNTRY_JO})  # محصورٌ في دولة ليس كاملاً
    for missing in core:
        assert not permissions.is_full(core - {missing}), missing.value
    assert not permissions.is_full(permissions.DEFAULTS[UserRole.ADMIN])  # المشرفُ على افتراضه ليس كاملاً


async def _staff(roles: list[UserRole], grants: set[AdminPermission] | None = None, *, name: str) -> User:
    async with async_sessionmaker(bind=engine, expire_on_commit=False)() as session:
        user = User(
            phone=None,
            name=name,
            role=roles[0],
            country_code=CountryCode.JO,
            role_grants=[UserRoleGrant(role=role) for role in roles],
        )
        session.add(user)
        await session.flush()
        for permission in sorted(grants or (), key=lambda p: p.value):
            session.add(AdminPermissionGrant(user_id=user.id, permission=permission, granted_by=None))
        await session.commit()
        return user


async def _effective(user: User) -> tuple[frozenset[AdminPermission], bool]:
    async with async_sessionmaker(bind=engine, expire_on_commit=False)() as session:
        fresh = await session.scalar(select(User).where(User.id == user.id))
        return await permissions.for_user(session, fresh), await permissions.acts_as_owner(session, fresh)


@pytest.mark.asyncio
async def test_a_full_staff_account_holds_everything_the_owner_holds(_clean_state) -> None:
    """**العطبُ بعينه**: ٢٨ صفّاً بلا `founders.export` ⇐ الكلّ، ومعه بطاقاتُ المؤسس — كالمالك."""
    full = await _staff([UserRole.ADMIN], set(permissions.FULL_CORE | COUNTRIES), name="full-staff")
    owner = await _staff([UserRole.ADMIN, UserRole.OWNER], name="owner")
    full_held, full_owner_like = await _effective(full)
    owner_held, owner_like = await _effective(owner)
    assert full_held == owner_held == permissions.ALL
    assert AdminPermission.FOUNDERS_EXPORT in full_held
    assert full_owner_like and owner_like


@pytest.mark.asyncio
async def test_partial_accounts_keep_exactly_what_they_have(_clean_state) -> None:
    """**لا توسيعَ لدورٍ جزئيّ** — كلٌّ على ما كان يملكه قبل هذا الأمر حرفاً."""
    one_short = set(permissions.FULL_CORE - {AdminPermission.CAMPAIGNS_MONEY})
    cases = {
        "admin-default": ([UserRole.ADMIN], None, permissions.ALL - permissions.SENSITIVE),
        "one-short": ([UserRole.ADMIN], one_short, frozenset(one_short)),
        "jordan-only": (
            [UserRole.ADMIN],
            set(permissions.FULL_CORE | {AdminPermission.COUNTRY_JO}),
            frozenset(permissions.FULL_CORE | {AdminPermission.COUNTRY_JO}),
        ),
        # **الدعمُ لا يصير نظيرَ المالك ولو حمل الحدَّ كلَّه** — الكمالُ للمشرف
        "support-with-core": ([UserRole.SUPPORT], set(permissions.FULL_CORE), frozenset(permissions.FULL_CORE)),
        "support-default": ([UserRole.SUPPORT], None, permissions.SUPPORT_DEFAULT),
    }
    for name, (roles, grants, expected) in cases.items():
        user = await _staff(roles, grants, name=name)
        held, owner_like = await _effective(user)
        assert held == expected, name
        assert not owner_like, name


# ═════════════════════════ كلُّ بابٍ وكلُّ فعل: المالكُ والكاملُ جوابٌ واحد


def _flatten(routes):
    """**كلُّ بابٍ بمساره الكامل وحرّاسه** — والموجّهاتُ المضمَّنةُ تُفرَد كما يفردها FastAPI نفسُه (`_IncludedRouter` في ٠٫١٦٠+)."""
    for item in routes:
        if isinstance(item, APIRoute):
            yield item.path, set(item.methods), list(item.dependencies), item.endpoint
        elif hasattr(item, "effective_candidates"):
            yield from _flatten(item.effective_candidates())
        elif isinstance(getattr(item, "original_route", None), APIRoute):
            yield item.path, set(item.methods), list(item.dependencies), item.endpoint


def _stub_for(endpoint):
    """**جسمٌ لا يفعل شيئاً بتوقيع الباب نفسِه** — فتُحلّ حرّاسُه كما تُحلّ فيه (`OwnerUser`، `require_permission`…)، ولا يُكتب شيء."""
    hints = typing.get_type_hints(endpoint, include_extras=True)
    signature = inspect.signature(endpoint)
    parameters = [p.replace(annotation=hints.get(p.name, p.annotation)) for p in signature.parameters.values()]

    async def stub(**_: object) -> Response:
        return Response(status_code=204)

    stub.__signature__ = signature.replace(parameters=parameters, return_annotation=inspect.Signature.empty)  # type: ignore[attr-defined]
    return stub


def _guard_app(app):
    """**نسخةٌ من أبواب `/admin` بلا أجسامها** — الوسائطُ ومعالجاتُ الأخطاء نفسُها، فجوابُ الحارس هو جوابُه في الإنتاج."""
    prefix = f"{settings.api_v1_prefix}/admin"
    test_app = FastAPI()
    test_app.user_middleware = list(app.user_middleware)
    for kind, handler in app.exception_handlers.items():
        test_app.add_exception_handler(kind, handler)
    pairs: list[tuple[str, str]] = []
    for path, methods, dependencies, endpoint in _flatten(app.routes):
        if not path.startswith(prefix):
            continue
        verbs = sorted(methods - {"HEAD", "OPTIONS"})
        test_app.add_api_route(path, _stub_for(endpoint), methods=verbs, dependencies=dependencies)
        pairs.extend((verb, path) for verb in verbs)
    return test_app, pairs


def _url(path: str) -> str:
    def fill(match: re.Match[str]) -> str:
        name = match.group(1).split(":")[0]
        return "JO" if "country" in name else str(uuid.uuid4())

    return re.sub(r"\{([^}]+)\}", fill, path)


async def _full_headers() -> dict[str, str]:
    """**حسابُ طاقمٍ كاملٌ كما على الإنتاج**: مشرفٌ بكلِّ ما عرضته المصفوفةُ (٢٨: الحدُّ والدولُ الثلاث) — بلا `founders.export`."""
    from app.core.security import hash_password
    from app.services import token_service

    async with async_sessionmaker(bind=engine, expire_on_commit=False)() as session:
        user = User(
            phone="+962790000091",
            name="full-staff-under-test",
            role=UserRole.ADMIN,
            country_code=CountryCode.JO,
            password_hash=hash_password("StaffSecret123"),
            role_grants=[UserRoleGrant(role=UserRole.ADMIN)],
        )
        session.add(user)
        await session.flush()
        for permission in sorted(permissions.FULL_CORE | COUNTRIES, key=lambda p: p.value):
            session.add(AdminPermissionGrant(user_id=user.id, permission=permission, granted_by=None))
        await session.commit()
        tokens = await token_service.issue_token_pair(session, user)
    return {"Authorization": f"Bearer {tokens.access_token}"}


#: **أبوابُ المالك بدوره وحدَه — بأمرٍ مكتوبٍ لكلٍّ** (لا يُضاف إليها إلا بمثله):
#: موعدُ دفع الخادم — «للمالك وحده، ولا يراه أي مشرف آخر حتى لو كانت صلاحياته كاملة» (أمرُ المالك ٢٠٢٦-١٢-١٦، ٣أ)
OWNER_ONLY_PREFIXES = (f"{settings.api_v1_prefix}/admin/server-billing",)


def _owner_only(key: str) -> bool:
    return key.split(" ", 1)[1].startswith(OWNER_ONLY_PREFIXES)


async def _guard_answers(guarded, pairs, headers) -> dict[str, int]:
    answers: dict[str, int] = {}
    async with AsyncClient(transport=ASGITransport(app=guarded), base_url="http://test") as client:
        for method, path in pairs:
            response = await client.request(method, _url(path), headers=headers)
            answers[f"{method} {path}"] = response.status_code
    return answers


@pytest.mark.asyncio
async def test_every_admin_page_and_action_answers_the_full_account_as_it_answers_the_owner(
    owner_headers, admin_headers
) -> None:
    from app.main import app

    guarded, pairs = _guard_app(app)
    assert len(pairs) > 200, len(pairs)  # المسحُ يرى الأبوابَ كلَّها لا بعضَها

    full_headers = await _full_headers()
    owner = await _guard_answers(guarded, pairs, owner_headers)
    full = await _guard_answers(guarded, pairs, full_headers)
    plain = await _guard_answers(guarded, pairs, admin_headers)
    # **المالكُ يعبر كلَّ بابٍ للطاقم** — وإلا فالقياسُ نفسُه معطوب (رمزٌ ممحوٌّ، أو حارسٌ لم يُحلّ)
    assert not [key for key, code in owner.items() if code in (401, 500)], owner

    # **لا بابَ يُغلق على الكامل وهو مفتوحٌ للمالك — ولا العكس** — إلا ما سمّاه المالكُ له وحدَه بأمرٍ مكتوب
    differs = sorted(
        f"{key}: المالك {owner[key]} · الكامل {full[key]}"
        for key in owner
        if (owner[key] in (401, 403)) != (full[key] in (401, 403)) and not _owner_only(key)
    )
    assert not differs, "أبوابٌ يفترق فيها الكاملُ عن المالك:\n" + "\n".join(differs)

    # **وما للمالك وحدَه مغلقٌ على الكامل فعلاً** — لا استثناءٌ يُكتب ثمّ لا يُقاس
    only = sorted(key for key in owner if _owner_only(key))
    assert only, "الاستثناءُ لا يطابق باباً — اسمُه تغيّر؟"
    assert all(owner[key] not in (401, 403) and full[key] == 403 for key in only), {k: (owner[k], full[k]) for k in only}

    # **وبابُ بطاقة المؤسس — العطبُ بعينه — مفتوحٌ للكامل**
    founder = f"GET {settings.api_v1_prefix}/admin/drivers/{{driver_id}}/founder-card"
    assert founder in full and full[founder] not in (401, 403), full.get(founder)

    # **والمشرفُ على افتراضه لم يتّسع**: ما زالت أبوابُ المالك مغلقةً له (ومنها بطاقةُ المؤسس)
    assert plain[founder] == 403
    closed_to_plain = [key for key in owner if plain[key] == 403 and owner[key] not in (401, 403)]
    assert len(closed_to_plain) >= 40, closed_to_plain
