# يقسم ورقةَ التصوير إلى مجموعاتٍ من الخلايا لتُقرأ بالعين خليّةً خليّة.
# الاستعمال: python cells.py <ورقة.png> <عرض الهاتف> <ارتفاعه> <عدد الحالات> <حجم المجموعة> <مجلّد المخرج>
import sys
from pathlib import Path

from PIL import Image

src, w, h, n, per, out = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4]), int(sys.argv[5]), Path(sys.argv[6])
out.mkdir(parents=True, exist_ok=True)
im = Image.open(src)
S = im.size[0] / (n * w + (n + 1) * 14)
rows = round((im.size[1] / S - 14) / (h + 18 + 14))
stem = Path(src).stem
for r in range(rows):
    y0 = 14 + r * (h + 18 + 14)
    for g, a in enumerate(range(0, n, per)):
        b = min(n, a + per)
        x0 = 14 + a * (w + 14)
        x1 = 14 + b * (w + 14) - 14
        box = tuple(round(v * S) for v in (x0 - 4, y0 - 2, x1 + 4, y0 + h + 18 + 4))
        im.crop(box).save(out / f"{stem}-row{r}-g{g}.png")
print(stem, "rows", rows, "scale", round(S, 2))
