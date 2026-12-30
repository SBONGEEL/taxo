"""**العددُ الحقيقيُّ لكلِّ قائمةٍ مرقَّمة في اللوحة** — ترويسةُ `X-Total-Count` (أمرُ المالك ٣٠/١٢/٢٠٢٦: «كلُّ القوائم تظهر كاملةً بالعدد الحقيقي»).

كانت اللوحةُ تعرض أوّلَ خمسين صفّاً ولا تقول إن وراءها مئات. **وبابٌ واحدٌ لا عشرون**: حين يحمل الطلبُ `offset` (أي أن صاحبَه يرقّم) يُعدّ
الاستعلامُ المرقَّمُ نفسُه — بمرشّحاته وضمّاته — بلا حدّه، فلا يفترق العددُ عن الصفوف يوماً. ومن لا يرسل `offset` لا يُزاد عليه استعلام.
"""

from __future__ import annotations

from contextvars import ContextVar
from dataclasses import dataclass

from fastapi import Request, Response
from sqlalchemy import Select, event, func, select
from sqlalchemy.orm import ORMExecuteState, Session

HEADER = "X-Total-Count"


@dataclass
class _Wanted:
    response: Response
    done: bool = False


_wanted: ContextVar[_Wanted | None] = ContextVar("list_total_wanted", default=None)


async def total_header(request: Request, response: Response) -> None:
    """اعتمادٌ على مسارات `/admin` كلِّها — ولا يفعل شيئاً إلا لقراءةٍ مرقَّمة."""
    paged = request.method == "GET" and "/admin/" in request.url.path and "offset" in request.query_params
    _wanted.set(_Wanted(response) if paged else None)


@event.listens_for(Session, "do_orm_execute")
def _count_the_page(state: ORMExecuteState) -> None:
    wanted = _wanted.get()
    if wanted is None or wanted.done or not state.is_select:
        return
    page = state.statement
    if not isinstance(page, Select) or page._offset_clause is None or page._limit_clause is None:
        return
    wanted.done = True
    whole = page.limit(None).offset(None).order_by(None).subquery()
    wanted.response.headers[HEADER] = str(state.session.scalar(select(func.count()).select_from(whole)) or 0)
