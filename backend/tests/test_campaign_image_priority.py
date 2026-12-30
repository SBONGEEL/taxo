"""**صورةُ الحملة تصل** (٣٠/١٢، مقيسٌ على S21): بأولويّةٍ عاديّةٍ والهاتفُ في توفير الطاقة يُرسم النصُّ بلا صورته؛ وبالعالية تصل."""

from __future__ import annotations

import inspect

from app.services import campaigns
from app.services.push.base import PushMessage
from app.services.push.fcm import _android


def test_a_message_with_an_image_goes_out_with_high_priority() -> None:
    image = "https://example.test/a.jpg"
    sent = _android(PushMessage(title="ع", body="ن", image_url=image, high_priority=True))
    assert (sent["priority"], sent["notification"]["image"]) == ("high", image)
    # **والحملةُ بلا صورةٍ تبقى عاديّة** — إعلانٌ لا يوقظ هاتفاً نائماً بلا حاجة
    assert "high_priority=image_url is not None" in inspect.getsource(campaigns)
