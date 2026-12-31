"""**العنوانُ كما يفهمه الكابتن** (أمرُ المالك ٣١/١٢/٢٠٢٦، البند ٥).

رحلتان من «Hay Al Rasheed» وقال الكابتنُ إن الموقعَ غلط، وأخرى من «Royal Hospital» ذهب كابتنُها إلى مستشفى البشير. **والنقطةُ كانت صحيحة**
(مسارُه ينتهي عند الدبوس بفرق ٢٥ متراً)؛ **الاسمُ وحدَه بالإنجليزيّة وبلا مدينة** — و«الرشيد» في عمّان وفي الرصيفة.

فعنوانٌ بلا حرفٍ عربيٍّ يُستبدل باسم خادمنا العربيّ لنقطته ومعه المدينة: «حي الرشيد، قرب مسجد حيّ الرشيد، الرصيفة». **ولا يُسأل مزوّدٌ لعنوانٍ
عربيّ**، **ولا يسقط طلبٌ بعنوان**: ما تعذّر يبقى كما أرسله الراكب. والجزائرُ خارجها — عناوينُها بالفرنسيّة تُقرأ.
"""

from __future__ import annotations

import asyncio
import logging
import re

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.enums import CountryCode

logger = logging.getLogger(__name__)

COUNTRIES = frozenset({CountryCode.JO, CountryCode.LY})
TIMEOUT_SECONDS = 3.0
_ARABIC, _LATIN = re.compile(r"[ء-ي]"), re.compile(r"[A-Za-z]{2,}")


def needs_name(country: CountryCode, address: str | None) -> bool:
    return country in COUNTRIES and bool(address) and _ARABIC.search(address) is None and _LATIN.search(address) is not None


def join(area: str | None, label: str | None, street: str | None) -> str | None:
    """الحيُّ ثمّ المعلمُ ثمّ المدينة — وما تكرّر لا يُعاد."""
    from app.services.maps import ADMIN_PREFIXES, COUNTRY_NAMES

    pieces = [part.strip() for part in (street or "").split("،") if part.strip()]
    pieces = [part for part in pieces if part not in COUNTRY_NAMES and not part.startswith(ADMIN_PREFIXES)]
    city = pieces[-1] if len(pieces) > 1 else None
    known = [part.strip() for part in (label or "").split("،") if part.strip()]
    if not known and pieces:
        known = pieces[:1]
    ordered = [*([area] if area and area not in known else []), *known, *([city] if city else [])]
    out = list(dict.fromkeys(ordered))
    return "، ".join(out)[:255] if out else None


async def clear(session: AsyncSession, country: CountryCode, lat: float, lng: float, address: str | None) -> str | None:
    if not needs_name(country, address):
        return address
    from app.services import maps

    try:
        async with asyncio.timeout(TIMEOUT_SECONDS):
            near = await maps._open_nearby(country, lat, lng) or {}
            named = join(near.get("area"), near.get("label"), await maps._mapbox_reverse(session, country, lat, lng))
    except Exception:  # noqa: BLE001 — اسمٌ أوضحُ لا شرطُ طلب
        logger.warning("address stays as sent", exc_info=True)
        return address
    return named if named and _ARABIC.search(named) else address
