"""حمولاتُ تقارير التوصيل (`SPEC-DELIVERY.md` §D5) — كلُّ مبلغٍ مجموعُ أعمدةٍ مجمَّدةٍ على الطلبات، محسوبٌ في الخادم."""

from __future__ import annotations

import uuid
from datetime import date
from decimal import Decimal

from pydantic import BaseModel

from app.models.enums import Currency


class _Money(BaseModel):
    #: ما سُلّم
    orders: int
    #: أصنافُه بأسعارها
    subtotal: Decimal
    commission_amount: Decimal
    merchant_net: Decimal


class SliceOut(_Money):
    delivery_fee: Decimal
    service_fee: Decimal
    #: عمولةُ المتاجر ورسمُ الخدمة معاً
    taxo_revenue: Decimal


class DayOut(SliceOut):
    day: date
    #: ما أُرسل في اليوم — وصل بعدُ أم لم يصل
    placed: int
    #: طولُ شريطه من أعلى يومٍ مبيعاً
    bar_percent: int


class SectionsOut(BaseModel):
    taxoeat: SliceOut
    stores: SliceOut


class NotDeliveredOut(BaseModel):
    """ما انتهى بلا تسليم — بمن أنهاه. و`system`: لم يقبله المتجرُ في مهلته."""

    customer: int = 0
    merchant: int = 0
    driver: int = 0
    admin: int = 0
    system: int = 0


class TopStoreOut(SliceOut):
    id: uuid.UUID
    name: str
    #: من أعلاها مبيعاً
    bar_percent: int


class TopCaptainOut(BaseModel):
    id: uuid.UUID
    name: str
    orders: int
    delivery_fee: Decimal


class RefundsOut(BaseModel):
    store: Decimal
    taxo: Decimal
    total: Decimal


class DeliveryReportOut(BaseModel):
    currency: Currency
    first_day: date
    last_day: date
    totals: SliceOut
    sections: SectionsOut
    days: list[DayOut]
    not_delivered: NotDeliveredOut
    #: نسبةُ ما لم يُسلَّم ممّا انتهى — وفارغةٌ حين لم ينتهِ شيء
    not_delivered_percent: Decimal | None
    refunds: RefundsOut
    top_stores: list[TopStoreOut]
    top_captains: list[TopCaptainOut]


class StoreDayOut(_Money):
    day: date
    placed: int


class StoreReportTotalsOut(_Money):
    #: من الصافي ما قبضه نقداً من الكابتن
    received_cash: Decimal
    #: ومنه ما يصله في مستحقّاته
    to_settlements: Decimal
    #: ما رُدّ للزبائن من رصيده بقرارٍ في الفترة
    refunds_charged: Decimal


class SoldItemOut(BaseModel):
    name: str
    qty: int


class StoreSalesReportOut(BaseModel):
    currency: Currency
    first_day: date
    last_day: date
    totals: StoreReportTotalsOut
    #: متوسّطُ الطلب الواحد — وفارغٌ حين لم يُسلَّم شيء
    average_order: Decimal | None
    days: list[StoreDayOut]
    top_items: list[SoldItemOut]
    not_delivered: int
