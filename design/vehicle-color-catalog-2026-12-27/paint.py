"""سيارةُ TAXO (المريحة) بأربعةَ عشرَ طلاءً — قناعٌ دقيقٌ للهيكل: لا زجاجَ ولا عجلاتٍ ولا أضواء. مخرجٌ: صورةٌ لكلِّ لون."""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = Path(__file__).parent
CAR = HERE.parents[1] / "rn/packages/ui/assets/cars/comfort-34-day-640.webp"
PAINT = {
    "white": "#F4F4F2", "silver": "#BCC1C9", "gray": "#757B84", "black": "#1E2024", "navy": "#1D3158", "blue": "#2A62BC", "green": "#256B43",
    "maroon": "#6A1826", "red": "#C2232A", "orange": "#EA6A2A", "yellow": "#EDC22E", "gold": "#C29C52", "beige": "#D9C8A5", "brown": "#5F3F2B",
}
car = Image.open(CAR).convert("RGBA")
W, H = car.size
S = 4  # القناعُ يُرسم مكبَّراً ثمّ يُصغَّر فتنعم حوافُّه
hole = Image.new("L", (W * S, H * S), 0)
d = ImageDraw.Draw(hole)
k = S / 2  # النقاطُ مقيسةٌ على الصورة مكبَّرةً مرّتين
poly = lambda pts: d.polygon([(x * k, y * k) for x, y in pts], fill=255)
ell = lambda cx, cy, rx, ry: d.ellipse([(cx - rx) * k, (cy - ry) * k, (cx + rx) * k, (cy + ry) * k], fill=255)
poly([(384, 259), (438, 222), (560, 154), (640, 131), (760, 126), (935, 131), (850, 143), (806, 158), (762, 196), (700, 270), (560, 268)])
poly([(734, 270), (762, 232), (806, 186), (852, 157), (905, 150), (1000, 157), (1108, 199), (1094, 213), (944, 246), (850, 260)])
ell(556, 490, 90, 114)
ell(1146, 403, 53, 90)
hole = np.asarray(hole.filter(ImageFilter.GaussianBlur(S * 0.7)).resize((W, H), Image.LANCZOS), dtype=np.float32) / 255

rgba = np.asarray(car, dtype=np.float32)
rgb, alpha = rgba[..., :3], rgba[..., 3] / 255
lum = rgb @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
sat = (rgb.max(-1) - rgb.min(-1)) / np.maximum(rgb.max(-1), 1)
step = lambda x, a, b: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))
mask = step(lum, 62, 118) * (1 - step(sat, 0.16, 0.34)) * step(alpha, 0.86, 0.98) * (1 - hole)
mask = np.asarray(Image.fromarray((mask * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(0.5)), dtype=np.float32) / 255

out = Path(sys.argv[1]) if len(sys.argv) > 1 else HERE / "cars"
out.mkdir(exist_ok=True)
shade = np.clip(lum / 212, 0, 1.12)[..., None]
gloss = (np.clip(lum - 150, 0, 105) / 105) ** 2.2
made = []
for name, hexv in PAINT.items():
    paint = np.array([int(hexv[i : i + 2], 16) for i in (1, 3, 5)], dtype=np.float32)
    bright = float(paint @ np.array([0.299, 0.587, 0.114]) / 255)
    lift = (70 * (1 - bright) + 8) * gloss[..., None]  # لمعانُ الطلاء: أظهرُ على الداكن
    body = np.clip(paint * shade + lift, 0, 255)
    if name == "white":
        body = rgb
    mixed = rgb * (1 - mask[..., None]) + body * mask[..., None]
    image = Image.fromarray(np.dstack([mixed, rgba[..., 3]]).astype("uint8"), "RGBA")
    image.crop((0, 40, W, 340)).save(out / f"paint-{name}.webp", quality=88, method=6)
    made.append(image)
sheet = Image.new("RGB", (W * 4, 300 * 4), (238, 240, 244))
for i, image in enumerate(made):
    tile = Image.new("RGBA", (W, 300), (238, 240, 244, 255) if i % 2 == 0 else (24, 27, 33, 255))
    tile.alpha_composite(image.crop((0, 40, W, 340)))
    sheet.paste(tile.convert("RGB"), ((i % 4) * W, (i // 4) * 300))
sheet.resize((W * 2, 600)).save(HERE / "sheet.png")
print({p.name: p.stat().st_size for p in sorted(out.glob("*.webp"))})
