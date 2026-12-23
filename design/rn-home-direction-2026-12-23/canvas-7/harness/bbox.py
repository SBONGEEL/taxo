# يطبع مقاسَ كلِّ صورةٍ وحدودَ ما ليس شفّافاً فيها (لوضع الظلّ تحت العجلات بدقّة).
import sys
from PIL import Image

for p in sys.argv[1:]:
    im = Image.open(p).convert("RGBA")
    w, h = im.size
    a = im.split()[3].point(lambda v: 255 if v > 40 else 0)
    bb = a.getbbox()
    print(p.replace("\\", "/").split("/")[-1], w, h, "bbox", bb, "bottom%", round(100 * bb[3] / h, 1), "left%", round(100 * bb[0] / w, 1), "right%", round(100 * bb[2] / w, 1))
