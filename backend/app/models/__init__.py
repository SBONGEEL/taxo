"""نماذج SQLAlchemy — كل النماذج تُستورد هنا ليراها Alembic autogenerate."""

from app.models.photo_report import UserPhotoReport  # noqa: F401
from app.models.destination_change import RideDestinationChange  # noqa: F401
from app.models.verification_campaign import (  # noqa: F401
    VerificationCampaign,
    VerificationEnforcement,
)
from app.models.booking import RideBooking
from app.models.ride_track import RideTrackToken  # noqa: F401
from app.models.facility import Facility  # noqa: F401
from app.models.ride_category import DriverCategoryAccess, RideCategory  # noqa: F401
from app.models.trip_preference import TripPreferenceOption  # noqa: F401
from app.models.learned_place import LearnedPlace  # noqa: F401
from app.models.map_place import MapPlace  # noqa: F401
from app.models.map_name_fix import MapNameFix  # noqa: F401
from app.models.catalog import City, VehicleMake, VehicleModel  # noqa: F401
from app.models.document_requirement import DocumentRequirement  # noqa: F401
from app.models.document_auto_rule import DocumentAutoRule  # noqa: F401
from app.models.otp_channel_setting import OtpChannelSetting  # noqa: F401  — قنواتُ الرمز لكلِّ دولة (§١٣٧)
from app.models.nav_bar_setting import NavBarSetting  # noqa: F401  — أزرارُ الشريط العائم لكلِّ تطبيقٍ ودولة (البند ٧، ٢٠٢٦-١٢-١٠)
from app.models.server_billing import ServerBilling  # noqa: F401  — موعدُ دفع الخادم (أمرُ المالك ٢٠٢٦-١٢-١٥ الثاني، ٦)
from app.models.seasonal_setting import SeasonalSetting  # noqa: F401  — المظهرُ الموسميّ: وضعُ الثلج (٢٠٢٦-١٢-١٠)
from app.models.app_rating import AppRatingEvent, AppRatingSetting, AppRatingState  # noqa: F401  — «تقييمك يهمّنا» (§١٦٢، ١١/١٢)
from app.models.notification_template import NotificationTemplate, NotificationTemplateSeed, NotificationTemplateTopic  # noqa: F401  — قوالبُ الإشعارات (ب/٥، ١٠/١٢)
from app.models.map_community import PlaceSuggestion, RoadReport, RoadReportVote  # noqa: F401
from app.models.service_setting import ServiceSetting  # noqa: F401
from app.models.trip_chat import RideMessage, RideMessageReport  # noqa: F401
from app.models.ride_call import RideCall  # noqa: F401
from app.models.driver_warning import DriverWarning  # noqa: F401
from app.models.rider_subscription import RiderSubscription  # noqa: F401
from app.models.intercity import IntercityBooking, IntercityPermit, IntercityRoute, IntercityTrip  # noqa: F401
from app.models.activity import DriverActivityDay, DriverActivityMonth  # noqa: F401
from app.models.cashback import CashbackStreak  # noqa: F401
from app.models.rounding import MoneyRounding  # noqa: F401
from app.models.advance import AdvanceSetting, DriverAdvance
from app.models.debt import DriverDebt  # noqa: F401
from app.models.dispatch_setting import DispatchSetting  # noqa: F401
from app.models.storefront import PromoBanner, ServiceTile  # noqa: F401
from app.models.audit import AdminAuditLog
from app.models.auth_session import AuthSession
from app.models.device_login import DeviceLogin  # noqa: F401
from app.models.site import SiteSettings  # noqa: F401
from app.models.cancellation import CancellationSetting, RideCancellationCharge
from app.models.map_setting import MapSetting
from app.models.vehicle_skin import (
    DriverVehicleSkin,
    VehicleSkin,
    VehicleSkinPrice,
)
from app.models.otp_setting import OtpSetting
from app.models.base import Base
from app.models.commission import CommissionSetting
from app.models.device import DeviceToken
from app.models.deactivation import DeactivationRequest
from app.models.driver import REQUIRED_DOCUMENT_TYPES, Driver, DriverDocument
from app.models.enums import (  # noqa: F401
    ErrorKind,
    ErrorPlatform,
    ErrorStatus,
    AdvanceStatus,
    AuditAction,
    CancellationChargeStatus,
    CampaignAudience,
    CampaignStatus,
    CommissionAppliesTo,
    CountryCode,
    Currency,
    DeliveryStatus,
    DevicePlatform,
    DisputeResolution,
    DocumentReviewStatus,
    DocumentType,
    DriverStatus,
    FeatureKey,
    PaymentConfirmedBy,
    PaymentMethod,
    PaymentProvider,
    PaymentStatus,
    PromoDiscountType,
    ProviderKey,
    ProviderOrderPurpose,
    ProviderOrderStatus,
    RatingRaterType,
    RideStatus,
    SubscriptionDurationType,
    SubscriptionStatus,
    TopupMethod,
    TopupRequestStatus,
    UnpaidCancellationOutcome,
    UserRole,
    VehicleCategory,
    WalletOwnerType,
    WalletTransactionType,
    WithdrawalMethod,
    WithdrawalStatus,
)
from app.models.feature_flag import FeatureFlag
from app.models.notification import (
    NotificationCampaign,
    NotificationDelivery,
    NotificationSetting,
    UserNotification,
)
from app.models.payment import Payment, SavedCard
from app.models.payment_setting import PaymentSetting
from app.models.pricing import PricingRule
from app.models.promo import PromoCode
from app.models.provider_credential import ProviderCredential
from app.models.provider_order import ProviderOrder
from app.models.rating import Rating
from app.models.backup import BackupRun, BackupSetting
from app.models.badge import Badge, DriverBadge
from app.models.pause import RidePause
from app.models.mission import LevelSetting, Mission
from app.models.referral import Referral, ReferralSetting
from app.models.place import SavedPlace
from app.models.security_setting import SecuritySetting
from app.models.totp import UserRecoveryCode, UserTotp
from app.models.ride import Ride, RideRoutePoint, RideStop
from app.models.sharing import RideSharingSetting
from app.models.subscription import DriverSubscription, SubscriptionPlan
from app.models.subscription_offer import SubscriptionOffer, SubscriptionOfferGrant
from app.models.tip import Tip
from app.models.user import User
from app.models.vehicle import Vehicle
from app.models.payment_request import PayMethod, PaymentRequest  # noqa: F401
from app.models.gateway_reconciliation import GatewayReconciliation  # noqa: F401
from app.models.cross_transfer import CrossTransfer, CrossTransferLimit, FxRate  # noqa: F401
from app.models.taxo_card import (  # noqa: F401
    CardBatch,
    CardDenomination,
    CardGuessAlert,
    CardShop,
    TaxoCard,
    TaxoCardSetting,
    CardGiftLink,
    CardShopStaff,
)
from app.models.wallet import (
    WalletTopupRequest,
    WalletTransaction,
    WithdrawalRequest,
)
from app.models.wallet_freeze import WalletFreeze
from app.models.wallet_setting import WalletSetting
from app.models.otp_template import OtpMessageTemplate, OtpTemplatePurpose
from app.models.admin_permission import AdminPermissionGrant
from app.models.app_release import AppRelease
from app.models.market import BorderAllowance, CountryMarket, MarketBorders
from app.models.broadcast import BroadcastChange, BroadcastSettings
from app.models.feedback import AppFeedback
from app.models.guest import GuestModeSetting, GuestSession
from app.models.gateway_customer import GatewayCustomer  # noqa: F401
from app.models.pricing_zone import PricingZone, ZonePricingRule
from app.models.exchange_rate import ExchangeRate
from app.models.user_role_grant import UserRoleGrant
from app.models.admin_credential import AdminCredential

__all__ = [
    "AdminPermissionGrant",
    "AppRelease",
    "BorderAllowance",
    "BroadcastChange",
    "BroadcastSettings",
    "AppFeedback",
    "CountryMarket",
    "MarketBorders",
    "PricingZone",
    "ExchangeRate",
    "ZonePricingRule",
    "UserRoleGrant",
    "OtpMessageTemplate",
    "OtpTemplatePurpose",
    "AdminAuditLog",
    "AuthSession",
    "AdvanceSetting",
    "AdvanceStatus",
    "DriverAdvance",
    "AuditAction",
    "CancellationChargeStatus",
    "CancellationSetting",
    "MapSetting",
    "VehicleSkin",
    "VehicleSkinPrice",
    "DriverVehicleSkin",
    "OtpSetting",
    "RideCancellationCharge",
    "UnpaidCancellationOutcome",
    "Base",
    "BookingStatus",
    "CampaignAudience",
    "CampaignStatus",
    "CommissionAppliesTo",
    "CommissionSetting",
    "CountryCode",
    "Currency",
    "DeliveryStatus",
    "DevicePlatform",
    "DeviceToken",
    "DisputeResolution",
    "DocumentReviewStatus",
    "DocumentType",
    "DeactivationRequest",
    "Driver",
    "DriverDocument",
    "BackupRun",
    "BackupSetting",
    "Badge",
    "RidePause",
    "DriverBadge",
    "LevelSetting",
    "Mission",
    "Referral",
    "DriverStatus",
    "DriverSubscription",
    "FeatureFlag",
    "FeatureKey",
    "Payment",
    "NotificationCampaign",
    "NotificationDelivery",
    "NotificationSetting",
    "PaymentConfirmedBy",
    "PaymentMethod",
    "PaymentProvider",
    "PaymentStatus",
    "PricingRule",
    "PromoCode",
    "PromoDiscountType",
    "ProviderCredential",
    "ProviderKey",
    "ProviderOrder",
    "ProviderOrderPurpose",
    "ProviderOrderStatus",
    "Rating",
    "RatingRaterType",
    "ReferralSetting",
    "REQUIRED_DOCUMENT_TYPES",
    "Ride",
    "RideBooking",
    "RideRoutePoint",
    "SavedPlace",
    "RideStop",
    "RideSharingSetting",
    "RideStatus",
    "SavedCard",
    "SecuritySetting",
    "SubscriptionDurationType",
    "SubscriptionPlan",
    "SubscriptionOffer",
    "SubscriptionOfferGrant",
    "SubscriptionStatus",
    "Tip",
    "TopupMethod",
    "TopupRequestStatus",
    "User",
    "UserNotification",
    "UserRecoveryCode",
    "ErrorEvent",
    "ErrorGroup",
    "ErrorGroupDevice",
    "ErrorKind",
    "ErrorPlatform",
    "ErrorStatus",
    "UserRole",
    "UserTotp",
    "Vehicle",
    "VehicleCategory",
    "WalletOwnerType",
    "PaymentSetting",
    "WalletFreeze",
    "WalletSetting",
    "WalletTopupRequest",
    "WalletTransaction",
    "WalletTransactionType",
    "WithdrawalMethod",
    "WithdrawalRequest",
    "WithdrawalStatus",
]
from app.models.privacy import (  # noqa: F401
    OrgProfile,
    PrivacyPolicy,
    UserPolicyConsent,
)
from app.models.error_report import (  # noqa: F401
    ErrorEvent,
    ErrorGroup,
    ErrorGroupDevice,
)
from app.models.admin_alert import (  # noqa: F401
    AdminAlert,
    AdminAlertRead,
    AdminAlertSettings,
)
from app.models.negotiation import (  # noqa: F401
    NegotiationSetting,
    RideFareOffer,
)

from app.models.facebook import FacebookPost, FacebookPostRequest  # noqa: F401  — قناةُ فيسبوك (SPEC §٩٤)
from app.models.signup_country import SignupAttemptDaily, SignupCountry  # noqa: F401  — مُنتقي الدول (البند ٥)
from app.models.document_setting import DocumentSetting  # noqa: F401  — متابعةُ الوثائق لكلِّ دولة (البندان ١ و٢)
from app.models.support import EmergencyAlert, QuickReplySetting, SupportSetting  # noqa: F401  — الطوارئُ وأرقامُ التواصل والردودُ السريعة
from app.models.eta_sample import EtaSample
from app.models.quality import DriverQualityScore, QualitySetting  # noqa: F401  — درجةُ الجودة (البند ٣)
from app.models.support_ticket import SupportMessage, SupportTicket  # noqa: F401  — التذاكر (البندان ٨ و٩)
from app.models.driver_goal import DriverGoal, DriverGoalAward  # noqa: F401  — أهدافُ الكبتن (البند ١٦)
from app.models.price_experiment import PriceExperiment  # noqa: F401
from app.models.rider_plan import RiderPlan, RiderPlanSubscription, RiderPlanUse  # noqa: F401
from app.models.rider_package import (  # noqa: F401  — باقاتُ الركّاب ومصاريفُ الحسابات (SPEC §١٦٧)
    AccountingExpense,
    RiderPackage,
    RiderPackageEntry,
    RiderPackagePlan,
    RiderPackageSetting,
)
from app.models.loyalty import LoyaltyEarning, LoyaltyRule  # noqa: F401
from app.models.gift_points import (  # noqa: F401
    GiftCategory,
    GiftOrder,
    GiftPointsAlert,
    GiftPointsEntry,
    GiftPointsFreeze,
    GiftPointsSetting,
    GiftProduct,
)
from app.models.invite_stats import InviteOpenDaily  # noqa: F401  — فتحاتُ رابط الدعوة (٢٢/١٢)
from app.models.first_ride import FirstRideSetting, FirstRideUse  # noqa: F401  — «رحلتك الأولى علينا» (٢٣/١٢)
from app.models.site_stats import (  # noqa: F401  — «الإحصاءات»
    PlayStatsDaily,
    SiteDaily,
    SiteDownloadDaily,
    StatsImport,
)
from app.models.commitment import (  # noqa: F401  — نقاطُ الالتزام (§١١٤-ب)
    CommitmentRule,
    DriverDutyDay,
    DriverPointsEntry,
    SubscriptionCreditEntry,
)
from app.models.launch_campaign import LaunchCampaign, LaunchCampaignGrant  # noqa: F401  — حملةُ الإطلاق (§١١٤-ج)
from app.models.captain_campaign import CaptainCampaign, CaptainCampaignGrant  # noqa: F401  — مُنشئُ حملات الكباتن (§١٤٨)
from app.models.founder import BrandAsset, Founder, FounderCertificate, FounderSettings  # noqa: F401  — «كابتن مؤسِّس» (§١٤٤)
from app.models.surcharge import CityPricingRule, SurchargeEvent, SurchargeRule  # noqa: F401  — التسعيرُ الإضافيّ (§١٤٥)
from app.models.savings import CarReminder, SavingsEntry, SavingsGoal, SavingsPrefs, SavingsSettings  # noqa: F401  — «حصّالة الكابتن» (§١٤٦)
from app.models.subscription_grant_batch import SubscriptionGrantBatch, SubscriptionGrantBatchItem  # noqa: F401  — أيّامٌ جماعيّة (§١٣٢)
from app.models.rider_offer import PartnerCoupon, RiderOfferEntitlement, RiderPerks  # noqa: F401  — عروضُ الركاب (§١١٤-د)
from app.models.offer import CaptainOfferPrefs, CaptainRewardGrant, Offer, WomenServiceInterest  # noqa: F401  — لوحةُ العروض (أمرُ المالك ١٢/١٢)
from app.models.live_heat import LivePresenceCell  # noqa: E402,F401 — الأمرُ الثالث ٠٧/١٢
from app.models.document_reminder import DocumentReminder, DocumentReminderSetting  # noqa: E402,F401 — أمرُ ٠٨/١٢
from app.models.tracking_link import TrackingLink  # noqa: E402,F401 — أمرُ ٠٨/١٢ الثاني
from app.models.social_link import SocialLink  # noqa: E402,F401 — «تابعنا» (§١٦٣، ١١/١٢)
from app.models.cosmetic_gift import CosmeticGift, CosmeticGiftRecipient  # noqa: E402,F401 — هدايا التأثيرات والسيارات (١٧/١٢)
from app.models.driver_online_session import DriverOnlineSession  # noqa: E402,F401 — فتراتُ الاتصال (١٩/١٢)
from app.models.demand_hourly import DemandHourly, SupplyHourly  # noqa: E402,F401 — ملخّصُ الطلب الساعيّ (١٩/١٢)
from app.models.trip_invoice import TripInvoice, TripInvoiceSettings  # noqa: E402,F401 — فاتورةُ الرحلة المفصّلة (١٩/١٢)
from app.models.city_boundary import CityBoundary  # noqa: E402,F401 — حدودُ المدن للإحصاءات (١٩/١٢)
from app.models.ride_category_change import RideCategoryChange  # noqa: E402,F401 — سجلُّ الفئات والتسعيرة وتراجعُها (١٩/١٢)
from app.models.merchant import Branch, Merchant, MerchantDocument, MerchantDocumentType  # noqa: E402,F401 — التوصيل: المتاجر (٢٥/١٢)
from app.models.delivery_order import CustomerAddress, DeliveryAssignment, DeliveryOrder, DeliveryOrderEvent, DeliveryOrderItem, DeliveryOrderRating  # noqa: E402,F401 — التوصيل: الطلب
from app.models.menu import BranchItemAvailability, ItemOption, ItemOptionGroup, MenuCategory, MenuItem  # noqa: E402,F401 — التوصيل: القائمة
from app.models.delivery_dispute import DeliveryCashBlock, DeliveryOrderDispute  # noqa: E402,F401 — التوصيل: التعذّرُ وقرارُه
from app.models.delivery_report import DeliveryOrderReport, DeliveryOrderReportPhoto, StoreOpenAlert  # noqa: E402,F401 — التوصيل: البلاغُ عن طلب
from app.models.delivery_payout import DriverDebtPayment, MerchantSettlement  # noqa: E402,F401 — التوصيل: السدادُ والتسويات
from app.models.delivery_shortage import DeliveryOrderShortage  # noqa: E402,F401 — التوصيل: قرارُ «المبلغ ناقص»
from app.models.delivery_call import DeliveryOrderCall  # noqa: E402,F401 — التوصيل: مكالمةُ الطلب
from app.models.delivery_setting import DeliverySetting  # noqa: E402,F401 — التوصيل: إعداداتُ الدولة
from app.models.merchant_device import MerchantDevice  # noqa: E402,F401 — التوصيل: أجهزةُ المتاجر
