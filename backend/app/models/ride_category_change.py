"""**سجلُّ تغييرات الفئات والتسعيرة** (أمرُ المالك ١٩/١٢ «فئات الأردن» §٢–٣، صفحةُ «الفئات والتسعيرة»).

صفٌّ لكلِّ تغييرٍ على فئةٍ في دولة — **من غيّر، وماذا، ومتى، والقيمُ قبل وبعد** — ومعه **المركباتُ التي نُقلت** (`moved`) ليعيدها «تراجع».
**يُكتب ولا يُعدَّل إلا ختمُ التراجع** (`undone_at` و`undone_by` و`undo_of` على صفِّ التراجع نفسِه)، **ولا يُحذف**.

الأنواع (`kind`):
- `prices` — أسعارُ الفئة (قبل/بعد للحقول التي تغيّرت)؛ والتراجعُ يكتب «قبل» بالباب نفسِه وحرّاسه.
- `prices_created` — أوّلُ أسعارٍ للفئة؛ **لا تراجعَ عنه** (التراجعُ حذفُ صفِّ أسعار، والحذفُ ممنوع — يُعدَّل بدلَه).
- `edited` — اسمٌ أو وصفٌ أو شروطٌ (قبل/بعد)؛ والتراجعُ يعيد «قبل».
- `retired` — إطفاءٌ ومعه المركباتُ المنقولةُ إلى فئةٍ أخرى؛ والتراجعُ يُشعلها (بأسعارٍ موجبة) ويعيد كلَّ مركبةٍ ما زالت حيث نُقلت.
- `restored` — إشعال؛ والتراجعُ يطفئها (بلا نقل).
- `vehicles` — قرارٌ جماعيٌّ لمجموعة «تنتظر قرار الفئة»؛ والتراجعُ يعيد فئةَ كلِّ مركبةٍ ويُرجعها إلى الانتظار.
- `created` — فئةٌ جديدة (تولد مطفأة)؛ لا تراجعَ عنه (لا حذف).
- `undo` — تراجعٌ عن صفٍّ آخر (`undo_of`).

**ليس جدولَ مال**: لا يحمل رصيداً ولا قيداً ولا دفعة، والأسعارُ فيه نسخةُ عرضٍ لما كُتب في `pricing_rules`.
"""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, Index, String, func, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.dialects.postgresql import UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, UUIDMixin, pg_enum
from app.models.enums import CountryCode

CHANGE_KINDS = ("prices", "prices_created", "edited", "retired", "restored", "vehicles", "created", "undo")
#: **ما يُتراجع عنه** — والباقي يُكتب للسجلّ وحدَه
UNDOABLE_KINDS = ("prices", "edited", "retired", "restored", "vehicles")


class RideCategoryChange(UUIDMixin, Base):
    __tablename__ = "ride_category_changes"
    __table_args__ = (
        CheckConstraint(
            "kind IN ('prices', 'prices_created', 'edited', 'retired', 'restored', 'vehicles', 'created', 'undo')",
            name="ride_category_change_kind_valid",
        ),
        Index("ix_ride_category_changes_country_key", "country_code", "category_key", "created_at"),
    )

    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), nullable=False)
    category_key: Mapped[str] = mapped_column(String(32), nullable=False)
    kind: Mapped[str] = mapped_column(String(24), nullable=False)
    #: **من غيّر** — المشرف؛ والفارغُ للترحيلة (`0254` كتبت إطفاءَ «اقتصادي» الأردنيّة)
    actor_id: Mapped[uuid.UUID | None] = mapped_column(PgUUID(as_uuid=True), nullable=True)
    summary: Mapped[str] = mapped_column(String(200), nullable=False)
    before: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict, server_default=text("'{}'::jsonb"))
    after: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict, server_default=text("'{}'::jsonb"))
    #: **المركباتُ المنقولة** — `[{"vehicle_id", "from", "to", "confirmed"}]`؛ و`confirmed` تأكيدُ المشرف قبل التغيير
    moved: Mapped[list] = mapped_column(JSONB, nullable=False, default=list, server_default=text("'[]'::jsonb"))
    undo_of: Mapped[uuid.UUID | None] = mapped_column(PgUUID(as_uuid=True), nullable=True)
    undone_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    undone_by: Mapped[uuid.UUID | None] = mapped_column(PgUUID(as_uuid=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
