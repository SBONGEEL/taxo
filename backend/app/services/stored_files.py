"""**كلُّ عمودٍ يحفظ مسارَ ملفٍّ تحت جذر التخزين — في قائمةٍ واحدة** (قِيس ٢٠٢٦-١٠-١٤).

**العلّةُ مقيسة**: كنسُ اليتامى الأسبوعيُّ (`maintenance.sweep_orphan_documents`) كان يعرف عمودين — الوثائقَ وتسجيلاتِ المكالمات — **وتسعةُ
مستدعين يكتبون تحت الجذر نفسِه**. فكان كلُّ ما عداهما «يتيماً» عنده: صورُ المستخدمين · صورُ أشكال المركبات (٧٣٨ ملفّاً على الإنتاج) ·
لافتاتُ المتجر · رموزُ QR · إيصالاتُ الدفع. **ولم يمحها بعدُ** (قِيس: صفرُ غائبٍ منها على قرص الإنتاج) **لأنها أحدثُ من آخر كنس** —
وكان الكنسُ التالي (الجمعة ٠٤:٢٠) سيمحوها كلَّها ويُبقي صفوفَها تَعِد بملفّات.

**فالقائمةُ هنا، والكنسُ يقرؤها، و`test_stored_files.py` يمسح النماذجَ كلَّها**: عمودٌ اسمُه `…_path` لا يدخلها يُسقط المجموعة —
**فعمودُ الملفّ العاشرُ لا يُنسى كما نُسيت السبعة**.
"""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import InstrumentedAttribute

from app.models.delivery_dispute import DeliveryOrderDispute
from app.models.delivery_report import DeliveryOrderReportPhoto
from app.models.driver import DriverDocument
from app.models.founder import BrandAsset
from app.models.feedback import AppFeedback
from app.models.menu import MenuItem
from app.models.merchant import Merchant, MerchantDocument
from app.models.payment_request import PayMethod, PaymentRequest
from app.models.payment_setting import PaymentSetting
from app.models.ride_call import RideCall
from app.models.storefront import PromoBanner
from app.models.support_ticket import SupportTicket
from app.models.user import User
from app.models.vehicle_skin import VehicleSkin

#: **الأعمدةُ التي تكتب فيها `storage.save` (أو `_write_svg`) مساراً نسبيّاً** — وأيُّ عمودٍ جديدٍ يُضاف هنا في الإيداع نفسِه
STORED_FILE_COLUMNS: tuple[InstrumentedAttribute, ...] = (
    DriverDocument.file_path,
    # **الصورةُ المعتمَدةُ السابقةُ ما دامت الجديدةُ تنتظر** (§١٠٩-هـ/٢، ٢٠٢٦-١١-٢٠) — بلا تسجيلها يمحوها الكنسُ فيرى الركّابُ الحرف
    DriverDocument.live_file_path,
    RideCall.recording_path,
    User.photo_path,
    VehicleSkin.store_image_path,
    # **«توقيع المالك»** (§١٤٩) — بلا تسجيله يمحوه الكنسُ فتعود القوالبُ إلى الخربشة؛ والقديمُ بعد الاستبدال يمحوه الكنسُ بقصد
    BrandAsset.file_path,
    VehicleSkin.map_image_path,
    PromoBanner.image_path,
    PayMethod.qr_image_path,
    PaymentRequest.receipt_path,
    PaymentSetting.cliq_qr_path,
    AppFeedback.screenshot_path,
    # **صورةُ الشكوى** (البند ٩، ٢٠٢٦-١١-١٠) — بلا تسجيلها هنا يقرؤها الكنسُ الأسبوعيُّ يتيمةً فيمحوها
    SupportTicket.photo_path,
    # **التوصيل** (الترحيلة 0300، ٢٥/١٢): شعارُ المتجر وغلافُه ووثائقُه وصورُ أصنافه
    Merchant.logo_path,
    Merchant.cover_path,
    MerchantDocument.file_path,
    MenuItem.image_path,
    # **صورةُ «تعذّر التسليم»** (الترحيلة 0306) — دليلُ القرار، فلا يُكنس
    DeliveryOrderDispute.photo_path,
    # **صورُ بلاغ الزبون عن طلبٍ وصله** (الترحيلة 0309)
    DeliveryOrderReportPhoto.photo_path,
)


async def referenced_paths(session: AsyncSession) -> set[str]:
    """كلُّ مسارٍ يشير إليه صفّ — **وما سواه تحت الجذر يتيم**."""
    known: set[str] = set()
    for column in STORED_FILE_COLUMNS:
        known |= {path for path in (await session.scalars(select(column).where(column.is_not(None)))) if path}
    return known
