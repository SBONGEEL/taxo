"""**حسابُ تجربةٍ يولد موسوماً** (`services/test_signup.py`، أمرُ المالك ٢٠٢٦-١٢-١٥).

ما يُقاس، **وكلُّه بحذف ما يحرسه**:

* **رقمٌ أُعلن قبل التسجيل يولد حسابُه `is_test`** في معاملة الإنشاء — نزعُ `is_test=is_test` من `create_account` يُسقطه.
* **والإعلانُ لحسابٍ واحد**: يُمسح بعد الإنشاء — نزعُ `consume` يُسقطه.
* **ورقمٌ لم يُعلن يولد حقيقيّاً** — قراءةُ المفتاح بلا رقمه تُسقطه.
* **وإشعارُ «كابتنٌ جديد» لحساب التجربة موسومٌ فلا يُدفع إلى هاتف موظّف** — يُقرأ الوسمُ كما يقرؤه `admin_alerts`.
"""

from __future__ import annotations

from httpx import AsyncClient
from sqlalchemy import select

from app.core.phone import normalize_phone
from app.core.redis_client import get_redis_client
from app.models.driver import Driver
from app.models.user import User
from app.services import test_signup
from tests.helpers import DRIVER, RIDER, register


async def test_an_announced_number_is_born_a_test_account_once(client: AsyncClient, session_factory) -> None:
    redis = get_redis_client()
    phone = normalize_phone(DRIVER["phone"], DRIVER["country_code"])
    await test_signup.announce(redis, phone)

    body = await register(client, DRIVER)
    async with session_factory() as session:
        user = await session.get(User, body["user"]["id"])
        assert user is not None and user.is_test is True
        driver = await session.scalar(select(Driver).where(Driver.user_id == user.id))
        assert driver is not None

    # **لحسابٍ واحد**: الإعلانُ مُسح بالإنشاء
    assert await redis.exists(test_signup.TEST_SIGNUP_KEY.format(phone=phone)) == 0

    # **وإشعارُ «كابتنٌ جديد» يُقرأ موسوماً** — بالطريق الذي يبنيه `admin_alerts` من صفّ الكبتن
    from app.services import admin_alerts

    async with session_factory() as session:
        draft = await admin_alerts._resolve(  # noqa: SLF001
            session, {"k": "captain_signup", "m": "driver", "id": str(driver.id)}
        )
    assert draft is not None and draft.data.get("test") is True


async def test_an_unannounced_number_is_born_real(client: AsyncClient, session_factory) -> None:
    redis = get_redis_client()
    # إعلانٌ لرقمٍ آخر لا يمسّ هذا
    await test_signup.announce(redis, normalize_phone(DRIVER["phone"], DRIVER["country_code"]))
    body = await register(client, RIDER)
    async with session_factory() as session:
        user = await session.get(User, body["user"]["id"])
        assert user is not None and user.is_test is False
