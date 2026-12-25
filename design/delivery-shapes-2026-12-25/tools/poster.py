# صورةٌ واحدةٌ لكلِّ شكل: ستُّ شاشاتٍ في صفَّين، ثمّ عرضُ الكابتن والكاشير
import os
from PIL import Image as I, ImageDraw as D
b = os.path.dirname(os.path.abspath(__file__))
def rnd(im, r):
    m = I.new('L', im.size, 0); D.Draw(m).rounded_rectangle((0, 0, im.width - 1, im.height - 1), r, fill=255); return m
for s in '123':
    f = I.open(f'{b}/full{s}.png').convert('RGB'); p = I.open(f'{b}/fp{s}.png').convert('RGB').crop((12, 12, 1292, 812))
    sc = [f.crop((12 + i * 406, 12, 402 + i * 406, 856)) for i in range(8) if 402 + i * 406 <= f.width]
    G = 30; W = 390 * 3 + G * 4; H = 844 * 3 + G * 4
    c = I.new('RGB', (W, H), '#23262C')
    # من اليمين إلى اليسار
    for i, im in enumerate(sc[:7]):
        r, k = divmod(i, 3); x = W - G - 390 - k * (390 + G); y = G + r * (844 + G); c.paste(im, (x, y), rnd(im, 34))
    w = 390 * 2 + G; q = p.resize((w, round(w * 800 / 1280)), I.LANCZOS); c.paste(q, (G, G + 2 * (844 + G) + (844 - q.height) // 2), rnd(q, 22))
    c.save(f'{b}/shape-{s}.png'); print(s, len(sc), c.size)
