from __future__ import annotations

import hashlib
from datetime import date, datetime
from decimal import Decimal
from typing import TYPE_CHECKING

import uuid

from sqlalchemy import (
    CheckConstraint,
    Boolean,
    Date,
    ForeignKey,
    DateTime,
    Index,
    Integer,
    String,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy import inspect
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.user_role_grant import UserRoleGrant  # noqa: F401
from app.models.wallet_freeze import WalletFreeze  # noqa: F401
from app.models.base import MONEY, Base, TimestampMixin, UUIDMixin, pg_enum
from app.models.enums import (
    AccountKind,
    CountryCode,
    Gender,
    GenderPreference,
    UserRole,
)

if TYPE_CHECKING:
    from app.models.driver import Driver


class User(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "users"

    # الهاتف هو مُعرّف الدخول — مخزّن بصيغة E.164
    # **يقبل `NULL` منذ 2026-08-20** — والفريدُ باقٍ: Postgres يسمح بعدّة
    # `NULL` في فهرسٍ فريد، فالرقمُ الحقيقيُّ ما زال لا يتكرر، والمشرفُ بلا
    # رقمٍ لا يزاحم أحداً. **ولا يعني هذا أن رقماً اختياريٌّ لكلِّ حساب**:
    # التسجيلُ الذاتيُّ يشترطه كما كان، والاستثناءُ حسابٌ إداريٌّ يُنشأ من
    # الخادم (`admin_credentials`).
    #
    # **والفريدُ صار مركّباً مع `account_kind`** (الترحيلة `0076`، 1-أ): الرقمُ
    # نفسُه يحمل حساباً من كلِّ نوع، ولا يحمل حسابين من نوعٍ واحد
    # (`uq_users_phone_account_kind` أدناه). والفهرسُ على الرقم وحده باقٍ للبحث.
    phone: Mapped[str | None] = mapped_column(String(20), index=True, nullable=True)
    #: **نصفُ مفتاح الحساب** — `taxo` لكلِّ حسابٍ قائمٍ وكلِّ ما تُنشئه الأبوابُ
    #: القائمة، بالافتراض في القاعدة لا بالتخمين في الشيفرة.
    account_kind: Mapped[AccountKind] = mapped_column(
        pg_enum(AccountKind, "account_kind"),
        nullable=False,
        default=AccountKind.TAXO,
        server_default=text("'taxo'"),
    )
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    #: **لغةُ الحساب** (SPEC §٧٣-هـ المرحلة ٥) — `ar` لكلِّ حسابٍ قائمٍ بالافتراض في القاعدة؛ بها تُكتب إشعاراتُه ورسائلُه،
    #: وتُضبط من لغة التطبيق عند الدخول (`token_service.issue_token_pair`) ومن الإعدادات (`PATCH /auth/me`)
    language: Mapped[str] = mapped_column(String(2), nullable=False, default="ar", server_default=text("'ar'"))
    role: Mapped[UserRole] = mapped_column(
        pg_enum(UserRole, "user_role"), nullable=False, default=UserRole.RIDER
    )
    country_code: Mapped[CountryCode] = mapped_column(
        pg_enum(CountryCode, "country_code"), nullable=False
    )
    is_blocked: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    #: **حظرُ دور الراكب وحدَه** (الترحيلة `0134`، SPEC §21.6) — الرقمُ نفسُه كبتنٌ أيضاً، وحظرُ الراكب لا يحظر الكبتن؛
    #: وحظرُ الكبتن وحدَه `drivers.status` موقوف، وحظرُ الشخص كلِّه `is_blocked`
    rider_blocked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    rider_block_reason: Mapped[str | None] = mapped_column(String(500), nullable=True)
    # ## **حسابُ تجربةٍ على الإنتاج** (SPEC §٦٥-ج، الترحيلة `0101`)
    #
    # **راكبٌ واحدٌ وكبتنٌ واحد يبقيان للاختبارات القادمة** — و`True` هنا تعني
    # ثلاثةَ أشياء معاً، **وكلُّها تُقرأ من `services/test_accounts.py` وحدَه**:
    #
    # ١. **عزلٌ في الاتجاهين**: طلبُ راكبِ التجربة لا يُعرض إلا على كبتن تجربة،
    #    وكبتنُ التجربة لا يُعرض عليه طلبٌ حقيقيّ ولا يُرى على خريطةِ أحد.
    # ٢. **خارجَ كلِّ عدٍّ وجمع**: النظرةُ العامّة والتقاريرُ والمستوياتُ
    #    والحملاتُ — **رحلةُ تجربةٍ في إيراد اليوم كذبةٌ في رقم المالك**.
    # ٣. **لا مالَ حقيقيٌّ يدخله أو يخرج منه**: لا سحبَ ولا شحنَ بقناةٍ حقيقيّة
    #    ولا سلفةَ ولا مكافأة؛ رصيدُه من **تصحيحٍ موسومٍ «تصحيحُ تجربة»** وحدَه.
    #
    # **ولا يكتبه بابٌ في التطبيقات ولا في اللوحة** — لا حقلَ له في أيِّ مخطَّط
    # طلب. **يكتبه سكربتُ الإنشاء على الخادم والقاعدةُ وحدَهما**: وسمٌ يملك
    # المستخدمُ رفعَه **بابٌ يخرج منه من الإحصاءات ومن حدود المال معاً**،
    # وتنزيلُه بيد مشرفٍ **يُدخل حسابَ تجربةٍ في التوزيع على ركّابٍ حقيقيّين**.
    #: **توأمُ حساب التجربة في سوقٍ آخر** (SPEC §٧٤-أ/١٠) — يشير إلى الحساب الأوّل، فيعرف مُختارُ السوق إخوتَه. **لا يكتبه بابٌ في
    #: التطبيقات ولا في اللوحة** — سكربتُ الإنشاء وحدَه، كوسم `is_test`
    test_twin_of: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    is_test: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default="false"
    )
    #: **لا تُعرض رحلاتُه** (أمرُ المالك ٢/١/٢٠٢٧ الثاني، البند ٥) — حسابٌ حقيقيٌّ يعمل كغيره، ورحلاتُه وحدَها تغيب من اللوحة كرحلات التجربة
    rides_hidden: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="false")
    #: **من أين جاء** (§١٤١، الترحيلة `0209`) — رمزُ رابط التتبّع الذي سجّل منه، **يُكتب مرّةً عند التسجيل ولا يتغيّر**.
    #: ورمزٌ لا رابطَ له لا يُكتب (لا يُسقط التسجيل)
    signup_source: Mapped[str | None] = mapped_column(String(16), nullable=True, index=True)
    # **إغلاقُ صاحبِ الحساب لحسابه** (الترحيلة `0075`) — **وليس `is_blocked`**.
    #
    # **والفرقُ ليس تسميةً**: ذاك **قرارُ مشرفٍ في شخصٍ بسبب**، وهذا **قرارُ
    # الشخص في نفسه**. **وعمودٌ واحدٌ لهما يجعل من أغلق حسابَه يُقرأ محظوراً**
    # في كلِّ شاشةٍ وتقريرٍ وتدقيق — **وهي تهمةٌ لا حال**، ولا يستطيع من قرأها
    # بعد شهرٍ أن يعرف أيَّهما كان.
    #
    # **ولا يُمحى صفّ**: القاعدةُ تمنع محوَ الدفتر وشواهد الرحلات، **فالحذفُ
    # تعطيلٌ وإخفاء** — وهو ما يقوله نصُّ التأكيد للمستخدم حرفاً، فلا يَعِد
    # النصُّ بما لا يقع.
    deactivated_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    # ── حذفُ الحساب بعد مهلة (SPEC §59، الترحيلة `0081`) ─────────────────────
    #
    # **حالُ الحساب لا جدولٌ بجانبه**: كلُّ بابٍ يسأل «أهو مجدولٌ للحذف؟»
    # (طلبُ رحلة · تسجيلُ جهاز · تسجيلُ رقم) **يقرأ الصفَّ الذي بيده أصلاً**.
    # والبابُ الوحيدُ الذي يكتبها `services/account_deletion.py`.
    deletion_requested_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    #: موعدُ التجهيل — والمهمّةُ الدوريةُ تسأل عنه، و`NULL` = لا طلب
    deletion_due_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    #: **ما أقرّ بضياعه من رصيد محفظة الراكب كما كتبه** — يُقارَن بالرصيد تحت
    #: القفل عند التأكيد وفي اليوم الثلاثين. **وليس قيداً**: الدفترُ لا يُمسّ.
    deletion_forfeit_amount: Mapped[Decimal | None] = mapped_column(
        MONEY, nullable=True
    )
    #: حالُ الكبتن قبل الطلب — **تعود إليها الاستعادةُ لا إلى افتراض**
    deletion_driver_status: Mapped[str | None] = mapped_column(
        String(32), nullable=True
    )
    #: **لماذا لم يُجهَّل في موعده** — رمزٌ لا جملة، والمشرفُ يُنبَّه عند تغيّره
    deletion_deferred_reason: Mapped[str | None] = mapped_column(
        String(64), nullable=True
    )
    deletion_deferred_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    #: **جُهِّل** — ومعه `deactivated_at` فتردّه كلُّ الأبواب القائمة بلا سطرٍ جديد
    deleted_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    # كلمة المرور هي طريقة الدخول **دائماً** (المرحلة 8-ب). تبقى nullable
    # لحساباتٍ أُنشئت قبل ذلك بـ OTP وحده، ولحسابٍ يُنشئه مسارٌ إداري ثم يضع
    # صاحبه كلمته — ولا يُفتح حسابٌ بلا كلمة مرور بكلمةٍ يخترعها أحد
    password_hash: Mapped[str | None] = mapped_column(String(255), nullable=True)
    #: **كلمةٌ مؤقّتةٌ وضعها المشرف** (الترحيلة `0198`، أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ٩) — يغيّرها صاحبُها عند أوّل دخول
    #: **مدينةُ الراكب** (§١٣١) — تُسأل مرّةً لمن لا مدينةَ له؛ ومدينةُ الكابتن في صفّه (`drivers.city_id`، §١٢٤)
    city_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("cities.id", ondelete="SET NULL", name="fk_users_city_id"), nullable=True
    )
    must_change_password: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )

    # لحظةُ إثبات ملكية الرقم (Firebase أو رمز SMS). **فارغة تعني رقماً غير
    # محقق**: يُنشأ الحساب هكذا فقط حين يُطفئ المشرف مفتاح
    # `otp_verification_enabled` للطوارئ، ويبقى موسوماً في اللوحة ويُطالَب
    # بالتحقق. ولا تُعتمد وثائق كبتنٍ قبل ملئها مهما كان المفتاح: رقمُ الكبتن
    # هو ما يستلم عليه حوالات كليك (SPEC القسم 6/9)
    phone_verified_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    @property
    def phone_verified(self) -> bool:
        return self.phone_verified_at is not None

    # --- البريدُ قناةً بديلة (قرارُ المالك 2026-08-31) ---
    #
    # **ثلاثةُ أعمدةٍ لا اثنان، والثالثُ هو الذي يجعل الأولين آمنَين.**
    #
    # `email` — **مُعرِّفُ تواصلٍ لا مُعرِّفُ دخول**: الدخولُ يبقى بالهاتف
    # وكلمة المرور. **وهو الفرقُ الذي يمنع بابين للدخول** — وهو بعينه ما
    # حُذفت لأجله `OtpAuthStrategy`: طريقتان تعنيان جوابين متناقضين لسؤال
    # «كيف أدخل»، وحساباتٍ تعمل تحت أحدهما ولا تعمل تحت الآخر.
    email: Mapped[str | None] = mapped_column(String(320), nullable=True)

    # لحظةُ إثبات ملكية البريد — **فارغةٌ تعني بريداً كُتب ولم يُثبَت**.
    # ولا يُقرأ البريدُ إثباتاً بغيرها: عنوانٌ يكتبه صاحبُ الحساب عن نفسه
    # ليس إثباتاً، **تماماً كما أن `gender` المعلَنَ ليس وسماً**.
    email_verified_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    # **الرقمُ محجوزٌ ولا يُملَك** (قرارُ المالك 2026-08-31).
    #
    # من سجّل ببريده كتب رقمَ هاتفه ولم يُثبته. **والرقمُ يُحجز**: لا يستطيع
    # غيرُه أن يسجّل به (الفهرسُ الفريدُ قائمٌ كما هو)، **ولا يملكه هو**.
    #
    # **ولمَ عمودٌ ولا يُشتقّ من `phone_verified_at IS NULL`**: الفراغُ هناك
    # له معنيان اليومَ لا معنى واحد — **حسابٌ أُنشئ والمفتاحُ مطفأٌ للطوارئ**
    # (وهو حسابٌ كاملُ الصلاحية موسومٌ للمتابعة)، **وحسابٌ سجّل ببريده**
    # (وهو محدودٌ عمداً). **وخلطُهما يفتح للثاني ما فُتح للأول**، أو يغلق على
    # الأول ما أُغلق على الثاني — وكلاهما عطبٌ صامت.
    phone_pending: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default="false"
    )

    @property
    def email_verified(self) -> bool:
        return self.email_verified_at is not None

    # **إيقافٌ آليٌّ لرقمٍ غير مؤكَّد** (حملةُ التأكيد، قرارُ المالك 2026-08-31).
    #
    # **وحقلٌ مستقلٌّ عن `is_blocked` بقصد**: ذاك قرارُ مشرفٍ في شخصٍ بسببٍ
    # مكتوب، **وهذا حالٌ آليّةٌ تشفي نفسَها** بتأكيد الرقم. وخلطُهما يجعل
    # ضغطةَ تأكيدٍ **تفكّ حظراً قرّره مشرفٌ لسببٍ آخر**.
    #
    # **ويُفكّ فوراً وآلياً بلا مشرف** — من بابِ إثباتِ الرقم نفسِه.
    verification_suspended_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    @property
    def verification_suspended(self) -> bool:
        return self.verification_suspended_at is not None

    @property
    def suspension(self) -> dict[str, str] | None:
        """**السببُ والطريقُ لمن أُوقف** — يقرؤه `UserOut` مباشرةً.

        **ويُبنى في الخلفية لا في الشاشة**: «التطبيقُ لا يكتب عربيّةً لخطأٍ
        سمّاه الخادم». **ومن بيته الواحد** في `models/verification_campaign`.
        """
        from app.models.verification_campaign import (
            SUSPENSION_CODE,
            SUSPENSION_MESSAGE,
        )

        if self.verification_suspended_at is None:
            return None
        return {"code": SUSPENSION_CODE, "message": SUSPENSION_MESSAGE}

    # إشعارات الحملات التسويقية وحدها (المرحلة 8). **لا أثر له على
    # المعاملاتي**: أحداث الرحلة وعرض الطلب وتنبيه الاشتراك جزءٌ من الخدمة
    # لا إعلان، فمن أطفأ الإعلانات لم يطفئ «وصل الكبتن». مفتوحٌ افتراضياً
    # وإطفاؤه بيد صاحبه من التطبيق
    marketing_push_enabled: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default="true"
    )
    # **«نغمة الإشعارات»** (ج/١، ٢٠٢٦-١١-١٧) — `NULL` الصوتُ الافتراضيُّ الحاليّ؛ وقيمُه في `push.channels.TONES`
    notification_tone: Mapped[str | None] = mapped_column(String(16), nullable=True)

    # --- صورةُ الراكب (قرارُ المالك 2026-08-22) ---
    #
    # **عمودان على `users` لا نوعُ مستندٍ جديد**: `driver_documents` جدولُ
    # **وثائق تُراجَع** مفتاحُه `driver_id` — وهذه **ليست وثيقةَ هوية ولا
    # تُراجَع**: الكبتنُ يبحث عن راكبه في مكانٍ مزدحم، فهي **اختياريةٌ
    # وتُنشر فور رفعها**. وإقحامُها هناك يورّثها مراجعةً لم يطلبها أحد،
    # ويجعل لراكبٍ صفّاً في جدولِ كباتن.
    #
    # **والمسارُ نسبيٌّ لجذر التخزين** كبقية الملفات — `core/storage` وحدَه
    # يعرف الجذر، فلا يخرج مسارٌ مطلقٌ في صفّ.
    photo_path: Mapped[str | None] = mapped_column(String(512), nullable=True)
    #: **تاريخُ الميلاد** (أمرُ المالك ٢٠٢٦-١٢-٠٩ الثالثَ عشر، SPEC §١٦١) — يُسأل في «بياناتك الشخصيّة»: **للكبتن الجديد إلزاميٌّ في
    #: تطبيقه، وللراكب اختياريّ**. والعقدُ يقبله غائباً بقصد: تطبيقٌ أقدمُ لا يرسله فلا يُرفض تسجيلُه، **ولا يُحجب كبتنٌ قائمٌ بغيابه أبداً**.
    #: ولا يُعاد في أيِّ ردٍّ عامّ — بيانٌ شخصيّ، والحدُّ الأدنى للعمر (`country_markets.min_captain_age`) يُقرأ عند الإنشاء وحدَه
    date_of_birth: Mapped[date | None] = mapped_column(Date, nullable=True)

    # **الحجبُ لحظيٌّ وقرارُه لاحق** (بلاغُ الكبتن): وقتُ الحجب لا رايةٌ
    # ثنائية — **فمن يقرأ الصفَّ يعرف متى حُجبت**، والفرقُ بين «لم تُحجب»
    # و«حُجبت ثم أُعيدت» يبقى مقروءاً في `user_photo_reports` لا هنا.
    photo_hidden_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    @property
    def photo_rev(self) -> str | None:
        """**بصمةُ الصورة الحاليّة** (أمرُ المالك ١٦/١٢ الثاني، «ثانياً») — لصاحبها وللّوحة وحدهما عبر `UserOut`: بها يعرف رأسُ «حسابي»
        ودائرةُ الرئيسيّة وملفُّ الراكب في اللوحة أنّ له صورةً، **ويعيدون تحميلَها حين تتغيّر** (رفعٌ يولّد اسماً جديداً، والحذفُ يجعلها `None`).
        **مشتقّةٌ من الاسم المولَّد لا المسارُ نفسُه** — فلا يخرج مسارُ تخزينٍ في ردّ. ولا تصل الطرفَ الآخر: بابُه `/rides/{id}/rider/photo`
        بطولٍ ثابتٍ كما هو."""
        if self.photo_path is None:
            return None
        return hashlib.sha256(self.photo_path.encode()).hexdigest()[:16]

    # ---------------------------------------------------- الخدمة النسائية

    # جنسُ صاحب الحساب (المرحلة 10-ج). `NULL` = غير معلن، وهو الحال الطبيعي
    # لكل حسابٍ أُنشئ قبل الميزة. **تُعلنه الراكبة عن نفسها عند التسجيل**،
    # **ويضبطه المشرف للكبتن من هويته** — ولا يكتبه مسارُ تسجيل الكبتن أبداً
    gender: Mapped[Gender | None] = mapped_column(
        pg_enum(Gender, "gender"), nullable=True, index=True
    )
    # لحظةُ ختم المشرف على جنس الكبتن من الهوية. **المطابقةُ تقرأ المختوم
    # وحده** في جانب الكبتن: بغير هذا الشرط يصير الحقلُ ادّعاءً، ويصير
    # «سائقة للنساء» شيئاً يكتبه المرء عن نفسه. ويبقى فارغاً للركاب: إعلانُ
    # الراكبة يقيّد رحلتَها هي، فلا معنى لختمه
    # **رمزُ الإحالة — على الحساب لا على الكبتن** (تعميمُ 12-ح): الإحالةُ
    # علاقةٌ بين حسابين، والدورُ يقرّر **البرنامج** لا **الأهلية للرمز**.
    # وكان عموداً على `drivers`، فنُقل بترحيلةٍ **تحمل الرموز القائمة كما هي** —
    # كبتنٌ نشر رمزَه في مجموعةٍ لا يجوز أن يُبطل رمزُه بترحيلةٍ داخلية.
    #
    # **وفريدٌ عالمياً لا per-country**: الرمزُ يُقال في مكالمة، وواحدٌ في
    # الأردن يطابق واحداً في ليبيا هو رمزٌ يذهب لصاحب الحساب الخطأ.
    # و`nullable` لأن الحسابات القائمة قبل الترحيلة تأخذه فيها.
    referral_code: Mapped[str | None] = mapped_column(
        String(16), nullable=True, unique=True, index=True
    )

    gender_verified_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    # تفضيلُ الراكبة الافتراضي — يُنسخ إلى الرحلة عند الطلب ولا يُقرأ بعده
    # (نفس منطق `commission_percent_at_ride`): تغييرُ التفضيل يحكم ما يأتي
    # لا رحلةً جاريةً الآن
    #: **تفضيلاتُ الرحلة المحفوظة** (SPEC §١٦٦، `0227`) — `{"keys": [...], "note": "..."}`؛ تُرسل مع كلِّ طلبٍ لا يذكرها
    trip_preferences: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    ride_gender_preference: Mapped[GenderPreference] = mapped_column(
        pg_enum(GenderPreference, "gender_preference"),
        nullable=False,
        default=GenderPreference.ANY,
        server_default=GenderPreference.ANY.value,
    )
    # عددُ بلاغات «الطرف ليس بالجنس المعلَن» على هذا الحساب. عدّادٌ لا راية:
    # الوسمُ سؤالٌ عن العدد (`services/rides.GENDER_MISMATCH_FLAG_THRESHOLD`)،
    # فتغييرُ الحدّ لا يترك حساباتٍ موسومةً بحدٍّ قديم
    gender_mismatch_reports: Mapped[int] = mapped_column(
        Integer, nullable=False, default=0, server_default="0"
    )

    # **الأدوارُ تُحمَّل مع الحساب** (`selectin`): `deps` يقرؤها في كل طلب،
    # وتحميلٌ كسولٌ هناك يعني استعلاماً في كل نداءٍ أو `MissingGreenlet` خارج
    # السياق. و`role` العمودُ باقٍ للتوافق ويُقرأ منه **الدورُ الأساسي** وحدَه.
    role_grants: Mapped[list["UserRoleGrant"]] = relationship(
        "UserRoleGrant",
        lazy="selectin",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )

    # **المحافظُ الموقوفةُ تُحمَّل مع الحساب** (`selectin`) — على غرار
    # `role_grants` بحرفه، وللعلّة نفسِها: كلُّ مسارِ مالٍ يسأل «أهذه المحفظةُ
    # مجمَّدة؟» قبل أن يكتب قيداً، وتحميلٌ كسولٌ هناك استعلامٌ في كلِّ مسارٍ أو
    # `MissingGreenlet` خارج السياق.
    #
    # **وهو ما يُبقي `require_not_frozen` متزامنة** (1-أ/6): دالّةُ فحصٍ
    # تُنسى `await`ها **لا تصيح — تمرّ صامتةً**، فيُنفَق من محفظةٍ مجمَّدةٍ ولا
    # يظهر شيء. وباباً أمنيّاً كهذا لا يُترك لسطرٍ يُنسى.
    wallet_freezes: Mapped[list["WalletFreeze"]] = relationship(
        "WalletFreeze",
        # **صاحبُ المحفظة لا من جمّدها**: للجدول مساران إلى `users`
        # (`user_id` و`frozen_by`)، فيُسمّى المقصودُ صراحةً
        foreign_keys="WalletFreeze.user_id",
        lazy="selectin",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )

    @property
    def roles(self) -> frozenset[UserRole]:
        """كلُّ ما يملكه من أدوار — **والعمودُ يُضمَّن حتى تُنقل كلُّ القراءات**.

        الترحيلةُ تنقل كلَّ حسابٍ بدوره، فالمجموعةُ والعمودُ متطابقان يومَها.
        وتضمينُ العمود يجعل صفّاً كُتب قبل الترحيلة أو في اختبارٍ قديم يظلّ
        مفهوماً بدل أن يصير بلا دورٍ أصلاً — وهو حارسٌ ضد الفقد لا مصدرٌ ثانٍ.
        """
        # **ولا IO هنا أبداً.** `role_grants` محمَّلةٌ مع كل استعلام
        # (`lazy="selectin"`)، فأيُّ حسابٍ جاء من القاعدة يحملها. والحالةُ
        # الوحيدةُ غيرُ المحمَّلة هي صفٌّ بُني في بايثون للتوّ — وهو لا يملك
        # منحاً غيرَ ما أُعطي في مُنشئه. وقراءةٌ كسولةٌ هنا تعني `MissingGreenlet`
        # في أيِّ مسارٍ يُنشئ حساباً ثم يسأل عن أدواره.
        state = inspect(self)
        granted = (
            ()
            if "role_grants" in state.unloaded
            else {grant.role for grant in self.role_grants}
        )
        return frozenset({self.role, *granted})

    @property
    def roles_list(self) -> list[UserRole]:
        """للتسلسل — **بترتيبٍ ثابت**: مجموعةٌ تُسلسَل بترتيبٍ يتبدّل بين طلبين
        تجعل كلَّ جوابٍ يبدو متغيّراً لمن يقارن."""
        return [role for role in UserRole if role in self.roles]

    def has_role(self, *roles: UserRole) -> bool:
        return bool(self.roles & frozenset(roles))

    driver: Mapped["Driver | None"] = relationship(
        back_populates="user", uselist=False, cascade="all, delete-orphan", foreign_keys="Driver.user_id"
    )

    # اعتمادُ دخولِ المشرف — `None` لكلِّ راكبٍ وكبتن (`models/admin_credential.py`)
    admin_credential: Mapped["AdminCredential | None"] = relationship(  # noqa: F821
        back_populates="user", uselist=False, cascade="all, delete-orphan"
    )

    # **فهرسٌ يُعلَن هنا لا في الترحيلة وحدَها** — وإلا اقترح `autogenerate`
    # إسقاطَه في أوّل مقارنة، **و`test_migrations_match_models` يحمرّ**.
    # وهو ما وقع مقيساً عند كتابة `0065`.
    #
    # **بلا حساسيةِ حالة** — `Ali@X.com` و`ali@x.com` صندوقٌ واحد؛
    # **وللمُثبَت وحدَه** — عنوانٌ كُتب ولم يُثبَت لا يحجز شيئاً، وإلا حجب من
    # كتب بريدَ غيره خطأً **صاحبَه الحقيقيَّ** عن التسجيل به.
    #
    # **والبريدُ المُثبَتُ فريدٌ لكلِّ نوعِ حساب** (`0076`) لا عالمياً: حسابُ
    # الزبون حسابٌ منفصلٌ تماماً، وله أن يُثبت البريدَ الذي أثبته راكبُه.
    __table_args__ = (
        Index(
            "uq_users_email_verified",
            func.lower(email),
            account_kind,
            unique=True,
            postgresql_where=text("email_verified_at IS NOT NULL"),
        ),
        UniqueConstraint("phone", "account_kind", name="uq_users_phone_account_kind"),
        # المهمّةُ تسأل «من حلّ موعدُه؟» كلَّ ساعة — ومن لم يطلب لا يدخل الفهرس
        Index(
            "ix_users_deletion_due_at",
            deletion_due_at,
            postgresql_where=text("deletion_due_at IS NOT NULL AND deleted_at IS NULL"),
        ),
        # **حسابا التجربة وحدَهما في الفهرس** (`0101`): السؤالُ الوحيد «من
        # الموسوم؟» وجوابُه صفّان — فلا تُحمل آلافُ `false` لا يسأل عنها أحد
        Index("ix_users_is_test", is_test, postgresql_where=text("is_test")),
        CheckConstraint("language IN ('ar', 'fr')", name="user_language_valid"),
    )

    def __repr__(self) -> str:  # pragma: no cover - تشخيصي
        return f"<User {self.phone or self.id} ({self.role})>"
