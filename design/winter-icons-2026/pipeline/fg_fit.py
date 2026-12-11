import json
import numpy as np
from PIL import Image
B = r"D:\taxo-scratch\1104703f\play-before"
F = {"rider-ar": r"ly.tajora.rider\ar\featureGraphic-0.png", "rider-fr": r"ly.tajora.rider\fr-FR\featureGraphic-0.png",
     "driver-ar": r"ly.tajora.driver\ar\featureGraphic-0.png", "driver-fr": r"ly.tajora.driver\fr-FR\featureGraphic-0.png"}
box = json.load(open(B + r"\logo-boxes.json"))
fit = {}
for k, f in F.items():
    im = np.asarray(Image.open(B + "\\" + f).convert("L")).astype(float) / 255
    x0, y0, x1, y1 = box[k]
    sub = im[y0 - 4:y1 + 5, x0 - 4:x1 + 5]
    # تغطيةٌ جزئيّة (حوافُّ مصقولة): الحافّةُ حيث تعبر الشدّةُ منتصفَ ما بين الخلفيّة والحرف
    bg = np.median(im[y0 - 12:y0 - 6, x0:x1]); fg = 0.93
    cov = np.clip((sub - bg) / (fg - bg), 0, 1)
    ox, oy = x0 - 4, y0 - 4
    # T: عمودُ الحافّة اليسرى = مجموعُ التغطية في صفوف عارضة T
    tw = int((37.204 - 12.745) * 1.8)
    rowsT = cov[:, 4:4 + tw]
    prof = rowsT.mean(1)                     # تغطيةُ كلِّ صفٍّ عبر عرض T
    # أعلى T: أوّلُ صفٍّ يبلغ 0.5 (مع الجزء)
    def edge(p, rising=True):
        idx = np.where(p >= 0.5)[0]
        i = idx[0] if rising else idx[-1]
        if rising and i > 0: return i - 1 + (0.5 - p[i - 1]) / (p[i] - p[i - 1])
        if not rising and i < len(p) - 1: return i + (p[i] - 0.5) / (p[i] - p[i + 1])
        return float(i)
    tTop = oy + edge(prof)
    # خطُّ القاعدة: ساقُ T (عرضُها 7.2 وحدة) — صفوفُ عمود الساق
    sx = int(((21.363 + 28.586) / 2 - 12.745) * 1.8) + 4
    stem = cov[:, sx - 3:sx + 4].mean(1)
    base = oy + edge(stem, rising=False) + 0.5
    colT = cov[int(tTop - oy) + 3:int(tTop - oy) + 8, :].mean(0)
    tLeft = ox + edge(colT)
    # O: أقصى اليمين — أعمدةُ وسط الـO
    oc = cov[int(cov.shape[0] / 2) - 3:int(cov.shape[0] / 2) + 4, :].mean(0)
    oRight = ox + edge(oc, rising=False) + 0.5
    kx = (oRight - tLeft) / (120.032 - 12.745); ky = (base - tTop) / (77.5 - 54.25)
    kk = (kx + ky) / 2
    tx = tLeft + (66.39 - 12.745) * kk; ty = tTop + (65.875 - 54.25) * kk
    fit[k] = {"k": round(kk, 4), "tx": round(tx, 2), "ty": round(ty, 2)}
    print(k, "tTop %.2f base %.2f tLeft %.2f oRight %.2f kx %.4f ky %.4f" % (tTop, base, tLeft, oRight, kx, ky), fit[k])
json.dump(fit, open(B + r"\logo-fit.json", "w"))
