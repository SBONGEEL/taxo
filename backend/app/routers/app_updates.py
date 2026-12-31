"""**التحديثُ المباشر** (أمرُ المالك ٣١/١٢/٢٠٢٦ الرابع) — ما يسأله الهاتف. والقواعدُ في `services/app_updates.py`."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Header, Response, status
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from app.core.deps import CurrentUser, DbSession
from app.services import app_updates

router = APIRouter(prefix="/app-updates", tags=["app-updates"])

_HEADERS = {"expo-protocol-version": "1", "expo-sfv-version": "0", "cache-control": "private, max-age=0"}
_BOUNDARY = "taxo-live-update"


@router.get("/assets/{name}")
async def asset(name: str) -> FileResponse:
    """ملفٌّ باسم بصمته — **لا يتغيّر أبداً**، فتحمله شبكةُ التوزيع ولا يعود إلينا."""
    path, kind = app_updates.asset_path(name)
    return FileResponse(path, media_type=kind, headers={"Cache-Control": "public, max-age=31536000, immutable"})


@router.get("/{app}/manifest")
async def manifest(
    app: str,
    session: DbSession,
    expo_runtime_version: str = Header(default=""),
    expo_current_update_id: str | None = Header(default=None),
    expo_extra_params: str | None = Header(default=None),
) -> Response:
    found = await app_updates.answer(
        session, app=app, runtime=expo_runtime_version, current=(expo_current_update_id or "").lower() or None, extra=expo_extra_params
    )
    if found is None:
        return Response(status_code=status.HTTP_204_NO_CONTENT, headers=_HEADERS)
    if found.kind == "manifest":
        return Response(content=found.body, media_type="application/expo+json", headers=_HEADERS | {"expo-signature": found.signature})
    # **الأمرُ لا يُقبل إلا جزءاً مسمّىً** (مواصفةُ البروتوكول) — وتوقيعُه في ترويسة جزئه
    part = (
        f"--{_BOUNDARY}\r\ncontent-disposition: form-data; name=\"directive\"\r\ncontent-type: application/json\r\n"
        f"expo-signature: {found.signature}\r\n\r\n{found.body}\r\n--{_BOUNDARY}--\r\n"
    )
    return Response(content=part, media_type=f"multipart/mixed; boundary={_BOUNDARY}", headers=_HEADERS)


class RunningIn(BaseModel):
    update_id: uuid.UUID | None = None
    bundle: int = Field(ge=0, le=10_000_000)
    build: int = Field(ge=0, le=10_000_000)
    device_id: str = Field(min_length=8, max_length=100)


@router.post("/{app}/running", status_code=status.HTTP_204_NO_CONTENT)
async def running(app: str, payload: RunningIn, user: CurrentUser, session: DbSession) -> Response:
    """**«من وصله التحديث»** — يقولها الهاتفُ مرّةً لكلِّ نسخةٍ عملت عليه."""
    await app_updates.running(
        session, app=app, user=user, device_id=payload.device_id, update_id=payload.update_id, bundle=payload.bundle, build=payload.build
    )
    await session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
