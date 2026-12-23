# يجمع أوراق المصوِّر جنباً إلى جنب في صورةٍ واحدة للمراجعة بالعين.
# الاستعمال: python montage.py <المخرج> <مقياس> <ورقة1> <ورقة2> ... (الأسماء بلا المجلّد وبلا .png)
import sys
from pathlib import Path
from PIL import Image

shots = Path(__file__).resolve().parent.parent / "shots"
out, scale, names = sys.argv[1], float(sys.argv[2]), sys.argv[3:]
ims = [Image.open(shots / (n + ".png")).convert("RGB") for n in names]
ims = [im.resize((round(im.width * scale), round(im.height * scale)), Image.LANCZOS) for im in ims]
w, h = sum(im.width for im in ims), max(im.height for im in ims)
sheet = Image.new("RGB", (w, h), (112, 120, 134))
x = 0
for im in ims:
    sheet.paste(im, (x, 0))
    x += im.width
sheet.save(shots / (out + ".png"))
print(out, sheet.size)
