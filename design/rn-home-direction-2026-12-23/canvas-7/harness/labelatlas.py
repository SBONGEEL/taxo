# القرارُ الثامن (البند ٢ — الخريطة): يفكّ طبقةَ أسماء الخريطة إلى أسماءٍ مفردة، كلُّ اسمٍ بصندوقه،
# ويرصّها في «أطلس» واحدٍ لكلِّ مشهدٍ ولون، ليُخفى الاسمُ الذي تقطعه حافّةُ البطاقة كاملاً بدل أن يُقصّ.
# الاستعمال: python labelatlas.py <مجلّد صور m4-*-labels.png> <مجلّد المخرج>
# المخرج: atlas-<theme>-<scene>.png (بدقّة ٢×) و labels.json: لكلِّ مشهدٍ قائمةُ [x,y,w,h,u,v] ببكسلات CSS (430×600).
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

src = Path(sys.argv[1])
out = Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)

SCENES = ["card-0", "route-0", "route-1", "route-2"]
GROW = 9      # بكسلات (٢×) تُمدّ بها الحروفُ لتلتحم كلماتُ الاسم الواحد
PAD = 4       # هامشٌ حول كلِّ اسمٍ في الأطلس (٢×) — يحفظ الهالةَ ولا يدع جاراً يتسرّب
ATLAS_W = 860

result = {}
for scene in SCENES:
    ims = {th: np.array(Image.open(src / f"m4-{th}-{scene}-labels.png").convert("RGBA")) for th in ("light", "dark")}
    alpha = np.maximum(ims["light"][..., 3], ims["dark"][..., 3])
    solid = alpha > 24
    grown = ndimage.binary_dilation(solid, structure=np.ones((GROW * 2 + 1, GROW * 2 + 1), bool))
    lab, n = ndimage.label(grown)
    objs = ndimage.find_objects(lab)
    items = []
    for i, sl in enumerate(objs, start=1):
        own = (lab[sl] == i) & (alpha[sl] > 0)
        if own.sum() < 40:
            continue
        ys, xs = np.where(own)
        y0, y1 = sl[0].start + ys.min(), sl[0].start + ys.max() + 1
        x0, x1 = sl[1].start + xs.min(), sl[1].start + xs.max() + 1
        # حدودٌ زوجيّة ليبقى التحويلُ إلى بكسلات CSS صحيحاً
        x0 -= x0 % 2; y0 -= y0 % 2; x1 += x1 % 2; y1 += y1 % 2
        items.append((i, x0, y0, x1, y1))
    # رصٌّ على رفوف: الأطولُ أوّلاً
    order = sorted(items, key=lambda t: -(t[4] - t[2]))
    x = y = PAD
    shelf = 0
    place = {}
    for i, x0, y0, x1, y1 in order:
        w, h = x1 - x0, y1 - y0
        if x + w + PAD > ATLAS_W:
            x = PAD; y += shelf + PAD; shelf = 0
        place[i] = (x, y)
        x += w + PAD
        shelf = max(shelf, h)
    H = y + shelf + PAD
    H += H % 2
    for th in ("light", "dark"):
        atlas = np.zeros((H, ATLAS_W, 4), np.uint8)
        for i, x0, y0, x1, y1 in items:
            u, v = place[i]
            cut = ims[th][y0:y1, x0:x1].copy()
            cut[lab[y0:y1, x0:x1] != i] = 0
            atlas[v:v + (y1 - y0), u:u + (x1 - x0)] = cut
        Image.fromarray(atlas, "RGBA").save(out / f"atlas-{th}-{scene}.png", optimize=True)
    result[scene] = {"aw": ATLAS_W // 2, "ah": int(H) // 2,
                     "boxes": [[int(x0) // 2, int(y0) // 2, int(x1 - x0) // 2, int(y1 - y0) // 2, int(place[i][0]) // 2, int(place[i][1]) // 2] for i, x0, y0, x1, y1 in sorted(items, key=lambda t: (t[2], t[1]))]}
    print(scene, "أسماء:", len(items), "أطلس:", ATLAS_W, "x", H)

(out / "labels.json").write_text(json.dumps(result, separators=(",", ":")), encoding="utf-8")
