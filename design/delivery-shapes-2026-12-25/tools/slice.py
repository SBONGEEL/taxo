# يقصّ الأوراق إلى قطعٍ منفصلة (webp) بالمكوّنات المتّصلة، ويصنع ورقةَ فحص.
import os, cv2, numpy as np
from PIL import Image
here = os.path.dirname(os.path.abspath(__file__))
raw = os.path.join(here, "raw"); out = os.path.join(here, "a")
os.makedirs(out, exist_ok=True)

def cut(sheet, cols, rows, names, maxside, clean=24):
    im = np.array(Image.open(os.path.join(raw, sheet + ".png")).convert("RGBA"))
    h, w = im.shape[:2]
    a = im[..., 3]
    n, lab, st, cen = cv2.connectedComponentsWithStats((a > clean).astype("uint8"), connectivity=8)
    cw, ch = w / cols, h / rows
    cell = {}
    for i in range(1, n):
        if st[i, 4] < 60: continue
        k = min(cols - 1, int(cen[i][0] / cw)) + cols * min(rows - 1, int(cen[i][1] / ch))
        cell.setdefault(k, []).append(i)
    for k, name in enumerate(names):
        if name == "-" or k not in cell: continue
        m = np.isin(lab, cell[k])
        m2 = cv2.dilate(m.astype("uint8"), np.ones((3, 3), "uint8")) > 0
        ys, xs = np.where(m2)
        y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
        p = im[y0:y1, x0:x1].copy()
        p[..., 3] = np.where(m2[y0:y1, x0:x1], p[..., 3], 0)
        q = Image.fromarray(p)
        s = maxside / max(q.size)
        if s < 1: q = q.resize((round(q.width * s), round(q.height * s)), Image.LANCZOS)
        q.save(os.path.join(out, name + ".webp"), quality=90, method=6)

cut("dishes", 5, 3, ["d-grill","-","d-hummus","d-falafel","-","d-burger","-","d-knafeh","d-baklava","-","d-coffee","d-juice","d-veg","d-fruit","d-grocery"], 400)
cut("dishes2", 3, 2, ["d-mansaf","d-shawarma","d-manakish","d-croissant","d-fattoush","bag"], 620)
cut("build", 3, 2, ["b-grill","b-bakery","b-cafe","b-sweets","b-grocery","b-produce"], 600)
o = ["cloche","cup","loaf","cake","bag","apple","basket","box","receipt","pin","timer","shop"]
cut("icons", 6, 6, [f"{f}-{x}" for f in "123" for x in o], 270)
im = Image.open(os.path.join(raw, "shops.png")).convert("RGB")
nm = ["s-grill","s-bakery","s-cafe","s-sweets","s-grocery","s-produce"]
xs = [(0, 676), (688, 1361), (1372, 2048)]; ys = [(0, 674), (685, 1360)]
for j, (t, b) in enumerate(ys):
    for i, (l, r) in enumerate(xs):
        im.crop((l, t, r, b)).save(os.path.join(out, nm[j * 3 + i] + ".webp"), quality=86, method=6)

files = sorted(f for f in os.listdir(out) if f.endswith(".webp"))
C = 11; S = 170
sheet = Image.new("RGB", (C * S, ((len(files) + C - 1) // C) * S), (255, 255, 255))
for i, f in enumerate(files):
    t = Image.open(os.path.join(out, f)).convert("RGBA"); t.thumbnail((S - 14, S - 14))
    x, y = (i % C) * S, (i // C) * S
    if (i // C + i) % 2: sheet.paste((9, 10, 12), (x, y, x + S, y + S))
    sheet.paste(t, (x + 7, y + 7), t)
sheet.save(os.path.join(here, "check.png"))
print(len(files), sum(os.path.getsize(os.path.join(out, f)) for f in files) // 1024, "KB", [f[:-5] for f in files])
