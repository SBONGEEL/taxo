"""«اشحن محفظتك» في تطبيق الزبون — ما يعمل من الطرق، وإرسالُ مرجع الحوالة، وحالُ ما أُرسل."""

from __future__ import annotations

from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Response, status
from pydantic import BaseModel, Field, StringConstraints

from app.core import rate_limit
from app.core.currency import currency_for_country
from app.core.deps import CustomerUser, DbSession, RedisDep
from app.core.exceptions import RateLimited
from app.models.enums import Currency
from app.schemas.wallet import TopupRequestOut
from app.services import customer_topups

router = APIRouter(prefix="/market/wallet/topup", tags=["market"])


class TopupWaysOut(BaseModel):
    currency: Currency
    #: حسابُ TAXO على كليك — **و`null` = لا شحنَ الآن** فلا يظهر زرُّه
    cliq_alias: str | None
    #: آخرُ ما أُرسل وحالُه
    recent: list[TopupRequestOut]


class TopupIn(BaseModel):
    amount: Annotated[Decimal, Field(gt=0, max_digits=12, decimal_places=3)]
    #: رقمُ الحوالة كما يظهر في تطبيق البنك
    reference: Annotated[str, StringConstraints(strip_whitespace=True, min_length=4, max_length=120)]


@router.get("", response_model=TopupWaysOut)
async def topup_ways(customer: CustomerUser, session: DbSession) -> TopupWaysOut:
    return TopupWaysOut(
        currency=currency_for_country(customer.country_code),
        cliq_alias=await customer_topups.cliq_alias(session, customer),
        recent=[TopupRequestOut.model_validate(row) for row in await customer_topups.recent(session, customer)],
    )


@router.post("", response_model=TopupRequestOut, status_code=status.HTTP_201_CREATED)
async def send_topup(payload: TopupIn, customer: CustomerUser, session: DbSession, redis: RedisDep, response: Response) -> TopupRequestOut:
    limit = await rate_limit.hit(redis, f"market-topup:{customer.id}", limit=10, window_seconds=600)
    if not limit.allowed:
        raise RateLimited(retry_after=limit.retry_after)
    row, is_new = await customer_topups.send(session, customer=customer, amount=payload.amount, reference=payload.reference)
    await session.commit()
    if not is_new:
        response.status_code = status.HTTP_200_OK
    return TopupRequestOut.model_validate(row)
