import json
import numpy as np
from PIL import Image
B = r"D:\taxo-scratch\1104703f\play-before"
F = {"rider-ar": r"ly.tajora.rider\ar\featureGraphic-0.png", "rider-fr": r"ly.tajora.rider\fr-FR\featureGraphic-0.png",
     "driver-ar": r"ly.tajora.driver\ar\featureGraphic-0.png", "driver-fr": r"ly.tajora.driver\fr-FR\featureGraphic-0.png"}
out = {}
for k, f in F.items():
    im = np.asarray(Image.open(B + "\\" + f).convert("RGB")).astype(int)
    R, G, Bl = im[:, :, 0], im[:, :, 1], im[:, :, 2]
    cream = (R > 200) & (G > 190) & (Bl > 170) & (np.abs(R - Bl) < 70)
    orange = (R > 215) & (G > 70) & (G < 150) & (Bl < 100)
    m = cream | orange
    x0, x1 = (500, 1000) if k.endswith("ar") else (30, 520)
    m[:, :x0] = False; m[:, x1:] = False; m[260:, :] = False
    rows = np.where(m.sum(1) > 0)[0]
    # أوّلُ شريطٍ متّصلٍ من الأعلى = الشعار
    top = rows[0]; bot = top
    for r in rows[1:]:
        if r - bot > 4: break
        bot = r
    cols = np.where(m[top:bot + 1].sum(0) > 0)[0]
    out[k] = [int(cols[0]), int(top), int(cols[-1]), int(bot)]
    print(k, out[k], "w", cols[-1] - cols[0] + 1, "h", bot - top + 1)
json.dump(out, open(r"D:\taxo-scratch\1104703f\play-before\logo-boxes.json", "w"))
