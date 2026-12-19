"""**صفحةُ «الفئات والتسعيرة»** (أمرُ المالك ١٩/١٢ «فئات الأردن» §٢–٣، المعاينة WnSHxDoyLNz3JYaHteAMyp بموافقته).

بيتٌ واحدٌ لما تقرؤه الصفحةُ وتكتبه فوق ما بُني:
- **اللوحةُ** (`board`): لكلِّ فئةٍ في الدولة حالُها، وأسعارُها نهاراً وليلاً، وعددُ كباتنها ومركباتها (حقيقيّةً وتجربةً منفصلَين)، والطُّرزُ
  المقترحةُ لها، وآخرُ تغييرٍ يُتراجع عنه.
- **السجلُّ** (`record`/`history`): كلُّ تغييرٍ — من أيِّ باب: هذه الصفحة، أو بابُ الأسعار، أو بابُ الفئة — **بقيمه قبل وبعد**.
- **الأثرُ قبل التغيير** (`retire_impact`/`undo_impact`): كم كابتناً ومركبةً ينتقل، وإلى أين، والسعرُ قبل وبعد.
- **الإطفاءُ بنقل** (`retire`) **والإشعال** (`restore`) **والتراجع** (`undo`) — والتراجعُ يعيد الأسعارَ والظهورَ والمركباتِ المنقولة.
- **«تنتظر قرار الفئة» مجمّعةً** (`pending_groups`/`decide_group`) بالطراز والسنة، **والتجربةُ مخفيّةٌ إلا للمالك**.

**لا حذفَ في أيٍّ منها**: الإطفاءُ إخفاء، والتراجعُ عن «أوّل أسعار» أو «فئةٍ جديدة» يُرفض (لا يُحذف صفٌّ — يُعدَّل أو يُطفأ). **وكتابةُ الأسعار
تمرّ بحارس التسعير نفسِه** (`money_guards.require_pricing_writes`) **وقيدِ التدقيق نفسِه** كما في «التسعيرة».
"""

from __future__ import annotations

import uuid
from datetime import UTC, date, datetime, time
from decimal import Decimal
from enum import Enum
from typing import Any

from sqlalchemy import and_, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import InvalidInput, NotFound
from app.models.driver import Driver
from app.models.enums import AuditAction, CountryCode, DriverStatus
from app.models.pricing import PricingRule
from app.models.ride_category import RideCategory
from app.models.ride_category_change import UNDOABLE_KINDS, RideCategoryChange
from app.models.user import User
from app.models.vehicle import Vehicle
from app.schemas.category import RideCategoryUpdate
from app.schemas.settings import PricingRuleUpdate
from app.services import audit, categories, money_guards

#: **أعمدةُ الأسعار التي يكتبها «تعديل»** — هي نفسُها ما يقبله بابُ «التسعيرة»
PRICE_FIELDS: tuple[str, ...] = tuple(PricingRuleUpdate.model_fields)
DAY_FIELDS = ("base_fare", "price_per_km", "price_per_min", "stop_price_per_min", "minimum_fare")
NIGHT_FIELDS = ("night_start", "night_end", "night_base_fare", "night_price_per_km", "night_price_per_min",
                "night_wait_price_per_min", "night_minimum_fare")


def plain(value: Any) -> Any:
    """قيمةٌ تُكتب في JSONB كما تُقرأ — المالُ نصٌّ بخاناته (لا عددٌ عشريٌّ يُقرّب)، والوقتُ «HH:MM»."""
    if isinstance(value, Decimal):
        return str(value)
    if isinstance(value, time):
        return value.strftime("%H:%M")
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    if isinstance(value, Enum):
        return value.value
    if isinstance(value, uuid.UUID):
        return str(value)
    if isinstance(value, (list, tuple)):
        return [plain(item) for item in value]
    if isinstance(value, dict):
        return {key: plain(item) for key, item in value.items()}
    return value


def _split(changed: dict[str, dict]) -> tuple[dict, dict]:
    return ({field: plain(pair["before"]) for field, pair in changed.items()},
            {field: plain(pair["after"]) for field, pair in changed.items()})


async def record(
    session: AsyncSession,
    *,
    country: CountryCode,
    key: str,
    kind: str,
    actor: User | None,
    summary: str,
    before: dict | None = None,
    after: dict | None = None,
    moved: list | None = None,
    undo_of: uuid.UUID | None = None,
) -> RideCategoryChange:
    row = RideCategoryChange(
        id=uuid.uuid4(), country_code=country, category_key=key, kind=kind, actor_id=actor.id if actor else None,
        summary=summary[:200], before=plain(before or {}), after=plain(after or {}), moved=moved or [], undo_of=undo_of,
        created_at=datetime.now(UTC),
    )
    session.add(row)
    await session.flush()
    return row


async def record_prices(session, *, rule: PricingRule, changed: dict[str, dict], actor: User | None) -> None:
    """**كلُّ تعديل أسعارٍ يُكتب في سجلّ فئته** — من «التسعيرة» القديمة أو من «تعديل» في الصفحة الجديدة."""
    if not changed:
        return
    before, after = _split(changed)
    await record(session, country=rule.country_code, key=str(rule.vehicle_category), kind="prices", actor=actor,
                 summary=f"تعديلُ أسعار {await _name(session, rule.country_code, str(rule.vehicle_category))}",
                 before=before, after=after)


async def record_category_edit(session, *, row: RideCategory, changed: dict[str, dict], actor: User | None) -> None:
    """**تعديلُ الفئة من بابها** — والإشعالُ والإطفاءُ منه يُكتبان بنوعهما (بلا نقل مركبات: ذاك بابُ «إطفاء» في الصفحة)."""
    if not changed:
        return
    before, after = _split(changed)
    if set(changed) == {"is_active"}:
        kind = "restored" if after["is_active"] else "retired"
        summary = ("إشعالُ «" if after["is_active"] else "إطفاءُ «") + row.name + "»"
    else:
        kind, summary = "edited", f"تعديلُ «{row.name}»"
    await record(session, country=row.country_code, key=row.key, kind=kind, actor=actor, summary=summary,
                 before=before, after=after)


async def _name(session, country: CountryCode, key: str) -> str:
    return categories.public_face(key, await categories.get(session, country, key)).name


def _prices(rule: PricingRule | None) -> dict | None:
    if rule is None:
        return None
    out = {"rule_id": str(rule.id), "currency_fields": {}}
    out["day"] = {field: plain(getattr(rule, field)) for field in DAY_FIELDS}
    out["night"] = {field: plain(getattr(rule, field)) for field in NIGHT_FIELDS}
    out["economy_premium_percent"] = plain(rule.economy_premium_percent)
    del out["currency_fields"]
    return out


async def _counts(session, country: CountryCode, key: str) -> dict[str, int]:
    """**كباتنُ الفئة ومركباتُها** — **فئتُهم هي نفسُها** (`_own_clause`: المدمجةُ بفئة المركبة، والجديدةُ بشروطها ومنحها)،
    المعتمدون وحدَهم، حقيقيّةً وتجربةً منفصلَين. **لا `driver_clause`**: ذاك «من يأخذ طلباتها»، فيعدّ لـ«اقتصادي» المطفأة كباتنَ «مريح»
    الذين يأخذون طلباتها — قِيس على قاعدة التطوير (٢ لفئةٍ بلا مركبة)."""
    clause = await categories._own_clause(session, country, key)
    rows = await session.execute(
        select(User.is_test, func.count(func.distinct(Driver.id)))
        .select_from(Driver).join(User, User.id == Driver.user_id)
        .where(User.country_code == country, Driver.status == DriverStatus.APPROVED, clause)
        .group_by(User.is_test)
    )
    captains = {bool(test): int(count) for test, count in rows.all()}
    vehicles = await _vehicle_counts(session, country, key)
    return {"captains_real": captains.get(False, 0), "captains_test": captains.get(True, 0),
            "vehicles_real": vehicles.get(False, 0), "vehicles_test": vehicles.get(True, 0)}


async def _vehicle_counts(session, country: CountryCode, key: str) -> dict[bool, int]:
    rows = await session.execute(
        select(User.is_test, func.count(Vehicle.id))
        .select_from(Vehicle).join(Driver, Driver.id == Vehicle.driver_id).join(User, User.id == Driver.user_id)
        .where(User.country_code == country, Vehicle.category == key)
        .group_by(User.is_test)
    )
    return {bool(test): int(count) for test, count in rows.all()}


async def _undoable(session, country: CountryCode, key: str) -> RideCategoryChange | None:
    """**آخرُ تغييرٍ على الفئة يُتراجع عنه** — الأحدثُ الذي لم يُتراجع عنه، ومن نوعٍ له تراجع."""
    return await session.scalar(
        select(RideCategoryChange)
        .where(RideCategoryChange.country_code == country, RideCategoryChange.category_key == key,
               RideCategoryChange.kind.in_(UNDOABLE_KINDS), RideCategoryChange.undone_at.is_(None))
        .order_by(RideCategoryChange.created_at.desc())
        .limit(1)
    )


async def board(session: AsyncSession, country: CountryCode) -> dict:
    rows = await categories.for_country(session, country)
    by_key = {row.key: row for row in rows}
    keys = [key for key in categories.BUILTIN_KEYS if key not in by_key]
    keys = sorted(keys) + [row.key for row in rows]
    requestable = await categories.requestable_keys(session, country)
    base = await categories.base_key(session, country)
    rules = {str(rule.vehicle_category): rule for rule in await session.scalars(
        select(PricingRule).where(PricingRule.country_code == country))}
    out = []
    for key in keys:
        row = by_key.get(key)
        face = categories.public_face(key, row)
        last = await _undoable(session, country, key)
        out.append({
            "key": key, "id": str(row.id) if row else None, "name": face.name, "icon": face.icon,
            "description": face.description, "is_builtin": categories.is_builtin(key),
            "is_active": key in requestable, "is_base": key == base and key in requestable,
            "sort_order": row.sort_order if row else -1,
            "prices": _prices(rules.get(key)),
            **await _counts(session, country, key),
            "suggest_models": list(row.suggest_models or []) if row else [],
            "guidance": row.guidance if row else None,
            "last_change": _change_out(last) if last else None,
        })
    pending = await session.execute(
        select(User.is_test, func.count(Vehicle.id))
        .select_from(Vehicle).join(Driver, Driver.id == Vehicle.driver_id).join(User, User.id == Driver.user_id)
        .where(User.country_code == country, Vehicle.category_confirmed_at.is_(None))
        .group_by(User.is_test)
    )
    waiting = {bool(test): int(count) for test, count in pending.all()}
    return {"country_code": country.value, "base_key": base, "categories": out,
            "pending_real": waiting.get(False, 0), "pending_test": waiting.get(True, 0)}


def _change_out(row: RideCategoryChange) -> dict:
    return {
        "id": str(row.id), "category_key": row.category_key, "kind": row.kind, "summary": row.summary,
        "actor_id": str(row.actor_id) if row.actor_id else None, "before": row.before, "after": row.after,
        "moved_count": len(row.moved or []), "undo_of": str(row.undo_of) if row.undo_of else None,
        "undone_at": row.undone_at.isoformat() if row.undone_at else None, "created_at": row.created_at.isoformat(),
        "undoable": row.kind in UNDOABLE_KINDS and row.undone_at is None,
    }


async def history(session: AsyncSession, country: CountryCode, key: str, limit: int = 100) -> list[dict]:
    rows = list(await session.scalars(
        select(RideCategoryChange)
        .where(RideCategoryChange.country_code == country, RideCategoryChange.category_key == key)
        .order_by(RideCategoryChange.created_at.desc()).limit(limit)
    ))
    actors = {row.actor_id for row in rows if row.actor_id}
    names: dict[uuid.UUID, str] = {}
    if actors:
        names = {user_id: name for user_id, name in (await session.execute(
            select(User.id, User.name).where(User.id.in_(actors)))).all()}
    out = []
    for row in rows:
        item = _change_out(row)
        item["actor_name"] = names.get(row.actor_id) if row.actor_id else "النظام"
        out.append(item)
    return out


async def _require_target(session, country: CountryCode, key: str, target: str) -> None:
    if target == key:
        raise InvalidInput("انقل المركباتِ إلى فئةٍ أخرى غيرِ التي تُطفأ", field="move_to")
    if target not in await categories.requestable_keys(session, country):
        raise InvalidInput("الفئةُ التي تُنقل إليها مطفأة — أشعِلها أوّلاً", field="move_to")
    await categories.require_assignable(session, country, target)


async def retire_impact(session: AsyncSession, country: CountryCode, key: str, move_to: str | None) -> dict:
    """**ما سيحدث قبل الإطفاء** — كم كابتناً ومركبةً تنتقل، وإلى أين، والسعرُ قبل وبعد لمن كان يطلبها."""
    if key not in await categories.requestable_keys(session, country):
        raise InvalidInput("هذه الفئةُ مطفأةٌ أصلاً")
    counts = await _counts(session, country, key)
    vehicles = counts["vehicles_real"] + counts["vehicles_test"]
    rules = {str(rule.vehicle_category): rule for rule in await session.scalars(
        select(PricingRule).where(PricingRule.country_code == country))}
    others = [k for k in await categories.requestable_keys(session, country) if k != key]
    if not others:
        raise InvalidInput("لا تُطفأ آخرُ فئةٍ تُطلب في الدولة — أشعِل غيرَها أوّلاً")
    if categories.is_builtin(key) and not [k for k in others if categories.is_builtin(k)]:
        raise InvalidInput("لا تُطفأ الفئةُ الأساسيّةُ وحدَها — أشعِل «اقتصادي» أو «مريح» الأخرى أوّلاً")
    target = move_to or (await categories.base_key(session, country) if categories.is_builtin(key) else None)
    if target == key:
        target = next((k for k in others if categories.is_builtin(k)), None)
    return {
        "action": "retire", "category_key": key, "name": await _name(session, country, key),
        "move_to": target if categories.is_builtin(key) else None,
        "move_to_name": await _name(session, country, target) if target and categories.is_builtin(key) else None,
        "moves_vehicles": categories.is_builtin(key) and vehicles > 0,
        **counts,
        "price_before": _prices(rules.get(key)),
        "price_after": _prices(rules.get(target)) if target else None,
        "choices": [k for k in others if categories.is_builtin(k)] if categories.is_builtin(key) else [],
    }


async def _locked_row(session, country: CountryCode, key: str) -> RideCategory:
    row = await session.scalar(
        select(RideCategory).where(RideCategory.country_code == country, RideCategory.key == key)
        .with_for_update().execution_options(populate_existing=True)
    )
    if row is None and categories.is_builtin(key):
        face = categories.public_face(key, None)
        row = RideCategory(country_code=country, key=key, name=face.name, icon=face.icon, description=face.description,
                           seats=face.seats, is_active=True, is_builtin=True,
                           sort_order=0 if key == "economy" else 1)
        session.add(row)
        await session.flush()
    if row is None:
        raise NotFound("لا فئةَ بهذا المفتاح في هذه الدولة")
    return row


async def retire(session: AsyncSession, country: CountryCode, key: str, move_to: str | None, actor: User) -> dict:
    """**إطفاءٌ لا حذف** — والمدمجةُ تنقل مركباتِها إلى فئةٍ مدمجةٍ مشتعلةٍ أخرى، وفئةُ كلِّ مركبةٍ السابقةُ تُحفظ ليعيدها «تراجع».

    والجديدةُ تُطفأ بلا نقل: كباتنُها يأخذونها بشروطها لا بفئة مركبتهم، ففئةُ مركباتهم لا تتغيّر.
    """
    impact = await retire_impact(session, country, key, move_to)
    target = impact["move_to"]
    if impact["moves_vehicles"]:
        if not target:
            raise InvalidInput("اختر الفئةَ التي تنتقل إليها المركبات", field="move_to")
        await _require_target(session, country, key, target)
    row = await _locked_row(session, country, key)
    now = datetime.now(UTC)
    moved: list[dict] = []
    if impact["moves_vehicles"] and target:
        vehicles = list(await session.scalars(
            select(Vehicle).join(Driver, Driver.id == Vehicle.driver_id).join(User, User.id == Driver.user_id)
            .where(User.country_code == country, Vehicle.category == key).with_for_update(of=Vehicle)
        ))
        for vehicle in vehicles:
            moved.append({"vehicle_id": str(vehicle.id), "from": key, "to": target,
                          "confirmed": vehicle.category_confirmed_at is not None})
            vehicle.previous_category = key
            vehicle.category = target
            vehicle.category_moved_at = now
    row.is_active = False
    row.updated_at = now
    change = await record(
        session, country=country, key=key, kind="retired", actor=actor,
        summary=f"إطفاءُ «{row.name}»" + (f" ونقلُ {len(moved)} مركبةٍ إلى «{impact['move_to_name']}»" if moved else ""),
        before={"is_active": True}, after={"is_active": False, "move_to": target if moved else None}, moved=moved,
    )
    await audit.record(session, actor=actor, action=AuditAction.UPDATE, entity_type="ride_category", entity_id=row.id,
                       details={"country_code": country.value, "key": key, "move_to": target, "moved": len(moved),
                                "change_id": str(change.id)},
                       changes={"is_active": {"before": True, "after": False}})
    return _change_out(change)


async def restore(session: AsyncSession, country: CountryCode, key: str, actor: User) -> dict:
    """**إشعال** — بأسعارٍ موجبةٍ وحدَها (`require_priced`)، بلا نقل مركبات: إرجاعُ المنقولة هو «تراجع» عن إطفائها."""
    row = await _locked_row(session, country, key)
    if row.is_active:
        raise InvalidInput("هذه الفئةُ مشتعلةٌ أصلاً")
    await categories.require_priced(session, country, key)
    row.is_active = True
    row.updated_at = datetime.now(UTC)
    change = await record(session, country=country, key=key, kind="restored", actor=actor,
                          summary=f"إشعالُ «{row.name}»", before={"is_active": False}, after={"is_active": True})
    await audit.record(session, actor=actor, action=AuditAction.UPDATE, entity_type="ride_category", entity_id=row.id,
                       details={"country_code": country.value, "key": key, "change_id": str(change.id)},
                       changes={"is_active": {"before": False, "after": True}})
    return _change_out(change)


async def _change(session, change_id: uuid.UUID, *, lock: bool = False) -> RideCategoryChange:
    stmt = select(RideCategoryChange).where(RideCategoryChange.id == change_id)
    if lock:
        stmt = stmt.with_for_update().execution_options(populate_existing=True)
    row = await session.scalar(stmt)
    if row is None:
        raise NotFound("لا تغييرَ بهذا المعرّف")
    return row


async def _still_moved(session, change: RideCategoryChange, *, lock: bool = False) -> list[Vehicle]:
    """**المركباتُ التي ما زالت حيث نقلها التغيير** — ومن غيّر المشرفُ فئتَها بعده لا تُعاد (قرارُه الأحدثُ يحكم)."""
    ids = [uuid.UUID(item["vehicle_id"]) for item in change.moved or []]
    if not ids:
        return []
    to = {item["vehicle_id"]: item["to"] for item in change.moved}
    stmt = select(Vehicle).where(Vehicle.id.in_(ids))
    if lock:
        stmt = stmt.with_for_update()
    return [vehicle for vehicle in await session.scalars(stmt) if vehicle.category == to.get(str(vehicle.id))]


async def undo_impact(session: AsyncSession, change_id: uuid.UUID) -> dict:
    change = await _change(session, change_id)
    if change.kind not in UNDOABLE_KINDS:
        raise InvalidInput("هذا التغييرُ لا تراجعَ عنه — " + (
            "التراجعُ عن أوّل أسعارٍ حذفٌ لصفّها، والحذفُ ممنوع: عدّلها بدلاً من ذلك" if change.kind == "prices_created"
            else "الفئةُ الجديدةُ لا تُحذف: أطفئها بدلاً من ذلك" if change.kind == "created" else "تراجعٌ عن تراجع: عدّل من جديد"))
    if change.undone_at is not None:
        raise InvalidInput("تُرُوجع عن هذا التغيير من قبل")
    vehicles = await _still_moved(session, change)
    tests = set()
    if vehicles:
        tests = {vid for vid, test in (await session.execute(
            select(Vehicle.id, User.is_test).join(Driver, Driver.id == Vehicle.driver_id).join(User, User.id == Driver.user_id)
            .where(Vehicle.id.in_([v.id for v in vehicles])))).all() if test}
    rule = await session.scalar(select(PricingRule).where(
        PricingRule.country_code == change.country_code, PricingRule.vehicle_category == change.category_key))
    out = {
        "action": "undo", "change": _change_out(change), "name": await _name(session, change.country_code, change.category_key),
        "vehicles_back_real": len([v for v in vehicles if v.id not in tests]), "vehicles_back_test": len(tests),
        "vehicles_skipped": len(change.moved or []) - len(vehicles),
        "back_to": (change.moved or [{}])[0].get("from") if change.moved else None,
        # **اسمُ الفئة لا مفتاحُها** في شاشة التأكيد — «إلى «economy»» قِيس على المكدّس المحلّيّ
        "back_to_name": await _name(session, change.country_code, change.moved[0]["from"]) if change.moved else None,
        "price_now": _prices(rule), "prices_back": change.before if change.kind == "prices" else None,
        "visibility_back": change.before.get("is_active") if change.kind in ("retired", "restored") else None,
    }
    if change.kind == "retired":
        out["needs_prices"] = rule is None
    return out


async def undo(session: AsyncSession, change_id: uuid.UUID, actor: User) -> dict:
    """**التراجع** — يعيد ما غيّره التغيير: الأسعار، أو الظهور، أو الاسمَ والشروط، أو المركباتِ المنقولة. ويُكتب تراجعاً في السجلّ."""
    # **القفلُ قبل فحص «تُرُوجع عنه»** — نقران معاً يكتبان تراجعاً واحداً (`test_category_board_concurrency.py`)
    change = await _change(session, change_id, lock=True)
    await undo_impact(session, change_id)
    country, key = change.country_code, change.category_key
    moved_back: list[dict] = []
    now = datetime.now(UTC)
    if change.kind == "prices":
        rule = await session.scalar(select(PricingRule).where(
            PricingRule.country_code == country, PricingRule.vehicle_category == key).with_for_update())
        if rule is None:
            raise InvalidInput("صفُّ أسعار هذه الفئة غيرُ موجود — لا يُتراجع عن أسعارٍ لا صفَّ لها")
        await money_guards.require_pricing_writes(session, actor=actor, country_code=country, entity_id=rule.id)
        values = PricingRuleUpdate.model_validate(change.before).model_dump(include=set(change.before))
        changed = audit.apply_changes(rule, values)
        if (rule.night_start is None) != (rule.night_end is None):
            raise InvalidInput("نافذةُ الليل تُضبط بدايتُها ونهايتُها معاً — لا يُتراجع إلى نصفها")
        row = await categories.get(session, country, key)
        if row is not None and row.is_active and not row.is_builtin:
            await session.flush()
            await categories.require_priced(session, country, key)
        await audit.record(session, actor=actor, action=AuditAction.UPDATE, entity_type="pricing_rule", entity_id=rule.id,
                           details={"undo_of": str(change.id)}, changes=changed)
        before, after = _split(changed)
    elif change.kind == "edited":
        row = await _locked_row(session, country, key)
        values = RideCategoryUpdate.model_validate(change.before).model_dump(include=set(change.before))
        changed = audit.apply_changes(row, {field: plain(value) for field, value in values.items()})
        await audit.record(session, actor=actor, action=AuditAction.UPDATE, entity_type="ride_category", entity_id=row.id,
                           details={"undo_of": str(change.id)}, changes=changed)
        before, after = _split(changed)
    elif change.kind in ("retired", "restored"):
        row = await _locked_row(session, country, key)
        back = bool(change.before.get("is_active"))
        if back and not row.is_active:
            await categories.require_priced(session, country, key)
        if row.is_active != back:
            row.is_active = back
            row.updated_at = now
        for vehicle in await _still_moved(session, change, lock=True):
            item = next(i for i in change.moved if i["vehicle_id"] == str(vehicle.id))
            moved_back.append({"vehicle_id": str(vehicle.id), "from": vehicle.category, "to": item["from"],
                               "confirmed": vehicle.category_confirmed_at is not None})
            vehicle.previous_category = vehicle.category
            vehicle.category = item["from"]
            vehicle.category_moved_at = now
        await audit.record(session, actor=actor, action=AuditAction.UPDATE, entity_type="ride_category", entity_id=row.id,
                           details={"undo_of": str(change.id), "moved_back": len(moved_back)},
                           changes={"is_active": {"before": not back, "after": back}})
        before, after = {"is_active": not back}, {"is_active": back}
    else:  # vehicles — قرارٌ جماعيّ
        for vehicle in await _still_moved(session, change, lock=True):
            item = next(i for i in change.moved if i["vehicle_id"] == str(vehicle.id))
            moved_back.append({"vehicle_id": str(vehicle.id), "from": vehicle.category, "to": item["from"],
                               "confirmed": True})
            vehicle.category = item["from"]
            if not item.get("confirmed"):
                vehicle.category_confirmed_at = None
                vehicle.category_confirmed_by = None
        await audit.record(session, actor=actor, action=AuditAction.UPDATE, entity_type="vehicle_category", entity_id=None,
                           details={"undo_of": str(change.id), "country_code": country.value, "moved_back": len(moved_back)})
        before, after = {}, {}
    change.undone_at = now
    change.undone_by = actor.id
    undo_row = await record(
        session, country=country, key=key, kind="undo", actor=actor,
        summary=f"تراجعٌ عن: {change.summary}"[:200], before=before, after=after, moved=moved_back, undo_of=change.id,
    )
    return _change_out(undo_row)


async def pending_groups(session: AsyncSession, country: CountryCode, *, include_test: bool) -> list[dict]:
    """**«تنتظر قرار الفئة» مجمّعةً** — سطرٌ لكلِّ طرازٍ وسنة بعدده، بدل تكرار «Toyota Corolla 2020» عشرات المرّات.
    **والتجربةُ لا تُعدّ ولا تُعرض إلا بطلب المالك** (`include_test`)."""
    conditions = [User.country_code == country, Vehicle.category_confirmed_at.is_(None)]
    if not include_test:
        conditions.append(User.is_test.is_(False))
    make = func.lower(func.btrim(Vehicle.make))
    model = func.lower(func.btrim(Vehicle.model))
    rows = await session.execute(
        select(func.min(Vehicle.make), func.min(Vehicle.model), Vehicle.year, func.count(Vehicle.id),
               func.count(Vehicle.id).filter(User.is_test.is_(True)), func.min(Vehicle.category),
               func.max(Vehicle.category), func.array_agg(Vehicle.id))
        .select_from(Vehicle).join(Driver, Driver.id == Vehicle.driver_id).join(User, User.id == Driver.user_id)
        .where(and_(*conditions))
        .group_by(make, model, Vehicle.year)
        .order_by(func.count(Vehicle.id).desc(), func.min(Vehicle.make))
    )
    out = []
    for make_name, model_name, year, count, tests, low, high, ids in rows.all():
        sample = await session.get(Vehicle, ids[0])
        suggested, reason = await categories.suggest(session, country, sample) if sample else (None, "")
        out.append({
            "make": make_name, "model": model_name, "year": year, "count": int(count), "test": int(tests),
            "category": low if low == high else None, "suggested": suggested, "reason": reason,
            "year_check": categories.year_needs_check(year),
        })
    return out


async def decide_group(
    session: AsyncSession, country: CountryCode, *, make: str, model: str, year: int, category: str,
    include_test: bool, actor: User,
) -> dict:
    """**قرارٌ واحدٌ لمجموعة** — كلُّ مركبةٍ منتظرةٍ بهذا الطراز والسنة تأخذ الفئةَ ويؤكَّد تعيينُها، والقرارُ صفٌّ واحدٌ في السجلّ يعيده «تراجع»."""
    await categories.require_assignable(session, country, category)
    if category not in await categories.requestable_keys(session, country):
        raise InvalidInput("هذه الفئةُ مطفأة — لا تُعيَّن لمركبات", field="category")
    conditions = [User.country_code == country, Vehicle.category_confirmed_at.is_(None), Vehicle.year == year,
                  func.lower(func.btrim(Vehicle.make)) == make.strip().lower(),
                  func.lower(func.btrim(Vehicle.model)) == model.strip().lower()]
    if not include_test:
        conditions.append(User.is_test.is_(False))
    vehicles = list(await session.scalars(
        select(Vehicle).join(Driver, Driver.id == Vehicle.driver_id).join(User, User.id == Driver.user_id)
        .where(and_(*conditions)).with_for_update(of=Vehicle)
    ))
    if not vehicles:
        raise InvalidInput("لا مركبةَ منتظرةً بهذا الطراز والسنة")
    now = datetime.now(UTC)
    moved = []
    for vehicle in vehicles:
        moved.append({"vehicle_id": str(vehicle.id), "from": vehicle.category, "to": category, "confirmed": False})
        vehicle.category = category
        vehicle.category_confirmed_at = now
        vehicle.category_confirmed_by = actor.id
    label = f"{vehicles[0].make} {vehicles[0].model} {year}".strip()
    change = await record(
        session, country=country, key=category, kind="vehicles", actor=actor,
        summary=f"قرارٌ جماعيّ: {label} × {len(vehicles)} ⇐ «{await _name(session, country, category)}»",
        before={}, after={"make": make, "model": model, "year": year, "category": category}, moved=moved,
    )
    await audit.record(session, actor=actor, action=AuditAction.UPDATE, entity_type="vehicle_category", entity_id=None,
                       details={"country_code": country.value, "group": label, "count": len(vehicles), "category": category,
                                "change_id": str(change.id)})
    return _change_out(change)
