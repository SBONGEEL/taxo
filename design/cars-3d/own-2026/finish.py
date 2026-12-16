"""finish — من PNG التصيير إلى webp بمقاسات التطبيق (ويندوز: `C:\\Python314\\python.exe finish.py <out> <repo>`).

- المتجر ٦٤٠×٤٠٠ والخريطة ٢٥٦×٢٥٦ ⇐ `backend/app/assets/skins/<key>-store.webp` و`-map.webp`.
- «سيارتك» ⇐ `driver-app/public/cars/mine-34-{day,night}-{160,320,640}.webp` و`mine-paint-{day,night}.webp`.
"""

import sys
from pathlib import Path

from PIL import Image, ImageFilter

out, repo = Path(sys.argv[1]), Path(sys.argv[2])
skins = repo / "backend" / "app" / "assets" / "skins"
cars = repo / "driver-app" / "public" / "cars"


def trim_fit(img: Image.Image, size: tuple[int, int], pad: float) -> Image.Image:
    """يُقصّ الشفافُ حول السيارة ثمّ تُوضع وسطَ لوحةٍ بالمقاس — **بنسبة الأصل** (لا تمطيط)."""
    box = img.getchannel("A").point(lambda a: 255 if a > 8 else 0).getbbox()
    img = img.crop(box)
    w, h = size
    scale = min(w * (1 - pad) / img.width, h * (1 - pad) / img.height)
    img = img.resize((max(1, round(img.width * scale)), max(1, round(img.height * scale))), Image.LANCZOS)
    canvas = Image.new("RGBA", size, (0, 0, 0, 0))
    canvas.alpha_composite(img, ((w - img.width) // 2, (h - img.height) // 2))
    return canvas


for store in sorted(out.glob("c26-*-store.png")):
    key = store.name[: -len("-store.png")]
    s = Image.open(store).convert("RGBA").resize((640, 400), Image.LANCZOS)  # الجانبُ بإطاره الثابت: الأرضُ في موضعٍ واحدٍ لكلِّ سيارة
    s.save(skins / f"{key}-store.webp", "WEBP", quality=88, method=6)
    m = Image.open(out / f"{key}-map.png").convert("RGBA").resize((256, 256), Image.LANCZOS)
    # **قرارُ المالك ١٦/١٢: ظلٌّ ناعمٌ تحتها وحوافُّ نظيفة** — بدل الهالة الفاتحة العريضة:
    # ظلٌّ داكنٌ ضبابيٌّ متمركز (العلامةُ تدور مع الاتّجاه فلا إزاحة) يُعطيها عمقاً على الفاتحة،
    # وخيطٌ فاتحٌ رفيعٌ بعرض بكسلٍ يفصلها عن الداكنة دون أن يبدو ملصقاً
    alpha = m.getchannel("A")
    shadow = Image.new("RGBA", m.size, (8, 10, 14, 0))
    shadow.putalpha(alpha.filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.GaussianBlur(7)).point(lambda a: int(a * 0.55)))
    rim = Image.new("RGBA", m.size, (240, 238, 232, 0))
    rim.putalpha(alpha.filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(0.5)).point(lambda a: int(a * 0.70)))
    shadow.alpha_composite(rim)
    shadow.alpha_composite(m)
    shadow.save(skins / f"{key}-map.webp", "WEBP", quality=90, method=6)
    print("skin", key)

if not (out / "mine-34-day.png").exists():
    print("mine: لم يُعَد تصييرُها — تبقى كما هي")
    sys.exit(0)

for t in ("day", "night"):
    src = Image.open(out / f"mine-34-{t}.png").convert("RGBA")
    for w in (160, 320, 640):
        src.resize((w, w * 10 // 16), Image.LANCZOS).save(cars / f"mine-34-{t}-{w}.webp", "WEBP", quality=88, method=6)
mask = Image.open(out / "mine-paint.png").convert("RGBA").resize((640, 400), Image.LANCZOS)
for t in ("day", "night"):
    mask.save(cars / f"mine-paint-{t}.webp", "WEBP", quality=90, method=6)
print("mine ok")
