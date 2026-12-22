"""**أزرارُ الشريط العائم من اللوحة** (أمرُ المالك ٢٠٢٦-١٢-١٠، البند ٧).

لكلِّ تطبيقٍ (الراكب · الكابتن · المشرف) ولكلِّ دولةٍ قائمةُ أزرارٍ مرتّبةٌ من اليمين، يضيف المشرفُ منها ويبدّل ويحذف ويرتّب.

## القواعد — هنا تُفرض لا في اللوحة وحدَها
- **الوجهاتُ قائمةٌ ثابتة** (`REGISTRY`): شاشاتٌ حقيقيّةٌ موجودةٌ في التطبيق، لكلٍّ أيقونتُها واسمُها العربيّ؛ وأثرُ النقر يرسمه
  التطبيقُ من المفتاح نفسِه. **لا روابطَ حرّةٌ ولا شاشاتٌ وهميّة** — مفتاحٌ خارج القائمة يُردّ ٤٢٢.
- **الرئيسيّةُ حاضرةٌ دائماً وفي الوسط**، **والعددُ ٣ أو ٥** (فرديٌّ ليبقى لها وسط)، وبلا تكرار. **والقائمةُ في تطبيق المشرف لازمة**:
  بها يُفتح الدرجُ على الهاتف، فشريطٌ بلاها يحبس المشرفَ في خمس صفحات.
- **غيابُ الصفِّ = الشريطُ الافتراضيّ** (`DEFAULTS`)، **والتطبيقُ القديمُ لا يقرأ الحقلَ أصلاً** فيبقى على شريطه، **والجديدُ يتجاهل
  مفتاحاً لا يعرفه** — فلا يسقط شريطٌ بإعدادٍ لم يصل إليه إصدارُه.
- **كلُّ حفظٍ بقيد تدقيق** (من، ومتى، والقديمُ والجديد) في الراوتر.
"""

from __future__ import annotations

import uuid
from typing import Any

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import InvalidInput
from app.models.audit import AdminAuditLog
from app.models.enums import CountryCode
from app.models.nav_bar_setting import NavBarSetting
from app.models.user import User

APPS = ("rider", "captain", "supervisor")
HOME = "home"
MENU = "menu"
MIN_ITEMS = 3
MAX_ITEMS = 5
ENTITY = "nav_bar_settings"

#: **الوجهاتُ المسموحة لكلِّ تطبيق** — المفتاحُ والاسمُ والأيقونةُ (Material Symbols) والمسار. التطبيقُ يحمل النسخةَ نفسَها
#: (`lib/nav-bar.ts`) ومنها أثرُ النقر؛ وهذه تُعرض في اللوحة وبها يُتحقّق
REGISTRY: dict[str, list[dict[str, str]]] = {
    "rider": [
        {"key": "home", "label": "الرئيسية", "icon": "home", "to": "/"},
        {"key": "rides", "label": "رحلاتي", "icon": "route", "to": "/rides"},
        {"key": "wallet", "label": "المحفظة", "icon": "account_balance_wallet", "to": "/wallet"},
        {"key": "offers", "label": "عروضي", "icon": "sell", "to": "/offers"},
        {"key": "account", "label": "حسابي", "icon": "person", "to": "/account"},
        {"key": "loyalty", "label": "نقاطي", "icon": "star", "to": "/loyalty"},
        {"key": "notifications", "label": "الإشعارات", "icon": "notifications", "to": "/account/notifications"},
        {"key": "places", "label": "أماكني", "icon": "location_on", "to": "/account/places"},
        {"key": "referrals", "label": "الدعوات", "icon": "group", "to": "/account/referrals"},
        {"key": "support", "label": "المساعدة", "icon": "support", "to": "/support"},
    ],
    "captain": [
        {"key": "home", "label": "الرئيسية", "icon": "home", "to": "/"},
        {"key": "earnings", "label": "الأرباح", "icon": "payments", "to": "/wallet"},
        {"key": "rides", "label": "رحلاتي", "icon": "route", "to": "/rides"},
        {"key": "missions", "label": "المستوى", "icon": "workspace_premium", "to": "/account/missions"},
        {"key": "account", "label": "حسابي", "icon": "person", "to": "/account"},
        {"key": "notifications", "label": "الإشعارات", "icon": "notifications", "to": "/notifications"},
        {"key": "subscription", "label": "الاشتراك", "icon": "card_membership", "to": "/subscription"},
        {"key": "garage", "label": "المرآب", "icon": "garage", "to": "/account/garage"},
        # **«ادعُ واربح»** — اسمُ صفحة الدعوة الوحيدة في تطبيق الكابتن (قرارُ المالك ٢٢/١٢)، كـ`driver-app/src/lib/nav-bar.ts`
        {"key": "referrals", "label": "ادعُ واربح", "icon": "group", "to": "/account/referrals"},
        {"key": "support", "label": "المساعدة", "icon": "support", "to": "/support"},
    ],
    "supervisor": [
        {"key": "home", "label": "الرئيسيّة", "icon": "home", "to": "/overview"},
        {"key": "drivers", "label": "الكباتن", "icon": "badge", "to": "/drivers"},
        {"key": "alerts", "label": "الإشعارات", "icon": "notifications", "to": "/alerts"},
        {"key": "trips", "label": "الرحلات", "icon": "map", "to": "/live-map"},
        {"key": "menu", "label": "القائمة", "icon": "menu", "to": ""},
        {"key": "riders", "label": "الركّاب", "icon": "group", "to": "/riders"},
        {"key": "support", "label": "الطلبات", "icon": "support_agent", "to": "/support"},
        {"key": "emergencies", "label": "الطوارئ", "icon": "warning", "to": "/emergencies"},
        {"key": "rides_log", "label": "السجلّ", "icon": "route", "to": "/rides"},
        {"key": "numbers", "label": "الأرقام", "icon": "space_dashboard", "to": "/numbers"},
    ],
}

#: **البدايةُ**: خمسةُ أزرارٍ والرئيسيّةُ في الوسط (لوحةُ الشريط العائم v3) — والخامسُ من ميزةٍ قائمة: «عروضي» للراكب، «رحلاتي»
#: للكابتن (سجلُّ الرحلات C16)، «القائمة» للمشرف
DEFAULTS: dict[str, list[str]] = {
    "rider": ["rides", "wallet", "home", "offers", "account"],
    "captain": ["earnings", "rides", "home", "missions", "account"],
    "supervisor": ["drivers", "alerts", "home", "trips", "menu"],
}


def keys_of(app: str) -> set[str]:
    return {entry["key"] for entry in REGISTRY[app]}


def clean_items(app: str, items: list[Any]) -> list[str]:
    """يتحقّق من القائمة ويعيدها كما هي — أو يرفضها بسببٍ يُقرأ."""
    if app not in REGISTRY:
        raise InvalidInput("تطبيقٌ غيرُ معروف")
    keys = [str(item) for item in items]
    allowed = keys_of(app)
    unknown = [key for key in keys if key not in allowed]
    if unknown:
        raise InvalidInput("وجهةٌ ليست من شاشات التطبيق")
    if len(set(keys)) != len(keys):
        raise InvalidInput("الزرُّ الواحدُ لا يتكرّر")
    if not MIN_ITEMS <= len(keys) <= MAX_ITEMS or len(keys) % 2 == 0:
        raise InvalidInput(f"عددُ الأزرار {MIN_ITEMS} أو {MAX_ITEMS} لتبقى الرئيسيّةُ في الوسط")
    if keys[len(keys) // 2] != HOME:
        raise InvalidInput("الرئيسيّةُ في الوسط دائماً")
    if app == "supervisor" and MENU not in keys:
        raise InvalidInput("زرُّ «القائمة» لازمٌ في تطبيق المشرف — به يُفتح الدرج")
    return keys


async def stored(session: AsyncSession, country: CountryCode) -> dict[str, NavBarSetting]:
    rows = await session.scalars(select(NavBarSetting).where(NavBarSetting.country_code == country))
    return {row.app: row for row in rows}


async def for_country(session: AsyncSession, country: CountryCode) -> dict[str, list[str]]:
    """ما يُنشر في `/config` لكلِّ تطبيق — المحفوظُ إن صحّ، وإلا الافتراضيّ."""
    rows = await stored(session, country)
    out: dict[str, list[str]] = {}
    for app in APPS:
        row = rows.get(app)
        items = list(row.items or []) if row is not None else []
        try:
            out[app] = clean_items(app, items) if items else list(DEFAULTS[app])
        except InvalidInput:
            # **صفٌّ لم يعد يصحّ** (وجهةٌ أُزيلت من القائمة بعد حفظه) — الافتراضيُّ لا شريطٌ مكسور
            out[app] = list(DEFAULTS[app])
    return out


async def save(
    session: AsyncSession, country: CountryCode, app: str, items: list[Any], *, admin_id: uuid.UUID | None
) -> tuple[list[str], list[str]]:
    """يحفظ ويعيد (القديم، الجديد) للتدقيق — والـcommit للراوتر."""
    clean = clean_items(app, items)
    # **صفٌّ غائبٌ لا يُقفل** — يُكتب فارغاً بلا تعارضٍ ثمّ يُقفل (كقنوات الرمز في `otp_channels.save_plan`)
    await session.execute(
        pg_insert(NavBarSetting)
        .values(app=app, country_code=country, items=[], updated_by=admin_id)
        .on_conflict_do_nothing(index_elements=["app", "country_code"])
    )
    row = await session.get(NavBarSetting, (app, country), with_for_update=True, populate_existing=True)
    assert row is not None
    before = list(row.items or []) or list(DEFAULTS[app])
    row.items = clean
    row.updated_by = admin_id
    await session.flush()
    return before, clean


async def overview(session: AsyncSession, country: CountryCode) -> dict[str, Any]:
    """ما تعرضه صفحةُ اللوحة: لكلِّ تطبيقٍ أزرارُه والوجهاتُ المسموحةُ والافتراضيُّ وآخرُ التغييرات."""
    rows = await stored(session, country)
    live = await for_country(session, country)
    names: dict[uuid.UUID, str] = {}
    logs = list(
        await session.scalars(
            select(AdminAuditLog)
            .where(AdminAuditLog.entity_type == ENTITY, AdminAuditLog.details["country"].astext == country.value)
            .order_by(AdminAuditLog.created_at.desc())
            .limit(12)
        )
    )
    ids = {log.actor_id for log in logs if log.actor_id} | {row.updated_by for row in rows.values() if row.updated_by}
    if ids:
        for user in await session.scalars(select(User).where(User.id.in_(ids))):
            names[user.id] = user.name
    apps = []
    for app in APPS:
        row = rows.get(app)
        apps.append(
            {
                "app": app,
                "items": live[app],
                "is_default": row is None or not row.items,
                "updated_at": row.updated_at if row is not None and row.items else None,
                "updated_by": names.get(row.updated_by) if row is not None and row.updated_by else None,
                "defaults": list(DEFAULTS[app]),
                "destinations": [dict(entry, required=entry["key"] in (HOME,) or (app == "supervisor" and entry["key"] == MENU)) for entry in REGISTRY[app]],
            }
        )
    history = [
        {
            "at": log.created_at,
            "by": names.get(log.actor_id) if log.actor_id else None,
            "app": (log.details or {}).get("app"),
            "before": (log.details or {}).get("before") or [],
            "after": (log.details or {}).get("after") or [],
        }
        for log in logs
    ]
    return {"country_code": country, "min_items": MIN_ITEMS, "max_items": MAX_ITEMS, "apps": apps, "history": history}
