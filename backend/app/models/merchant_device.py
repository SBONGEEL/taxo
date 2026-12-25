"""**أجهزةُ TAXO عند المتاجر** — `SPEC-DELIVERY.md` §D15.5، الترحيلة `0310`.

* **الجهازُ ملكُ TAXO لا المتجر**: له سجلٌّ وحالٌ وإبطالٌ عن بُعد.
* **ولا حسابَ على الجهاز**: مفتاحُه له وحدَه، يفتح طلباتِ فرعه ولا يفتح غيرَها — لا محفظةَ ولا قائمةَ ولا مستحقّات. وفي القاعدة بصمتُه لا هو.
* **الشروطُ تُسجَّل ولا تُنفَّذ**: لا خصمَ لإيجارٍ ولا استقطاعَ لتأمين.
"""

from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import Boolean, CheckConstraint, DateTime, ForeignKey, Index, SmallInteger, String, UniqueConstraint, text
from sqlalchemy.dialects.postgresql import UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import MONEY, Base, TimestampMixin, UUIDMixin, pg_enum
from app.models.enums import CountryCode
from app.models.merchant import sql_in

DEVICE_STATUSES = ("in_stock", "assigned", "returned", "lost", "revoked")
DEVICE_TERMS = ("gift", "deposit", "rent", "commission_deduction")


def _when() -> Mapped[datetime | None]:
    return mapped_column(DateTime(timezone=True), nullable=True)


class MerchantDevice(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "merchant_devices"
    __table_args__ = (
        UniqueConstraint("serial", name="uq_merchant_devices_serial"),
        CheckConstraint(sql_in("status", DEVICE_STATUSES), name="merchant_device_status_valid"),
        CheckConstraint("(merchant_id IS NULL) = (branch_id IS NULL)", name="merchant_device_store_and_branch"),
        CheckConstraint("status <> 'assigned' OR branch_id IS NOT NULL", name="merchant_device_assigned_has_branch"),
        # **الإبطالُ يُسقط المفتاح** — تحرسه القاعدةُ لا الخدمةُ وحدَها
        CheckConstraint("status = 'assigned' OR (secret_hash IS NULL AND pair_code_hash IS NULL)", name="merchant_device_only_assigned_opens"),
        CheckConstraint(f"terms IS NULL OR {sql_in('terms', DEVICE_TERMS)}", name="merchant_device_terms_valid"),
        CheckConstraint(
            "(deposit_amount IS NULL OR deposit_amount >= 0) AND (monthly_fee IS NULL OR monthly_fee >= 0)"
            " AND (min_term_months IS NULL OR min_term_months BETWEEN 1 AND 60)",
            name="merchant_device_terms_sane",
        ),
        Index("uq_merchant_devices_secret_hash", "secret_hash", unique=True, postgresql_where=text("secret_hash IS NOT NULL")),
        Index("uq_merchant_devices_pair_code_hash", "pair_code_hash", unique=True, postgresql_where=text("pair_code_hash IS NOT NULL")),
    )

    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), nullable=False)
    serial: Mapped[str] = mapped_column(String(60), nullable=False)
    model: Mapped[str] = mapped_column(String(60), nullable=False)
    status: Mapped[str] = mapped_column(String(12), nullable=False, default="in_stock", server_default=text("'in_stock'"))
    merchant_id: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("merchants.id", ondelete="RESTRICT"), nullable=True, index=True
    )
    branch_id: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("branches.id", ondelete="RESTRICT"), nullable=True, index=True
    )
    assigned_at: Mapped[datetime | None] = _when()
    #: رمزُ التجهيز لمرّةٍ واحدة — يُصرف عند الربط
    pair_code_hash: Mapped[str | None] = mapped_column(String(64), nullable=True)
    pair_expires_at: Mapped[datetime | None] = _when()
    paired_at: Mapped[datetime | None] = _when()
    secret_hash: Mapped[str | None] = mapped_column(String(64), nullable=True)
    last_seen_at: Mapped[datetime | None] = _when()
    app_version: Mapped[str | None] = mapped_column(String(20), nullable=True)
    android_version: Mapped[str | None] = mapped_column(String(20), nullable=True)
    #: فارغٌ حتى يقول الجهازُ شيئاً عن طابعته
    printer_ok: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    last_printed_at: Mapped[datetime | None] = _when()
    terms: Mapped[str | None] = mapped_column(String(24), nullable=True)
    deposit_amount: Mapped[Decimal | None] = mapped_column(MONEY, nullable=True)
    monthly_fee: Mapped[Decimal | None] = mapped_column(MONEY, nullable=True)
    min_term_months: Mapped[int | None] = mapped_column(SmallInteger, nullable=True)
    terms_note: Mapped[str | None] = mapped_column(String(300), nullable=True)
    notes: Mapped[str | None] = mapped_column(String(300), nullable=True)
