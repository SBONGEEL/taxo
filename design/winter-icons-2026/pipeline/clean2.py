"""الخلفيّةُ الرئيسة لكلِّ تطبيق: محوُ حروف المرجع (مع هالة البرتقاليّ)، قصُّ البلاطة على حدود زجاجها، تربيعٌ 2048، وملءُ ما خارج شكلها."""
import os, json
import cv2, numpy as np
D = r"D:\taxo-scratch\1104703f\wref"
BOX = {"supervisor": (54, 84, 1920, 1948), "captain": (52, 84, 1912, 1946), "rider": (58, 84, 1906, 1946)}
N = 2048
out_info = {}

def tile_mask():
    im = cv2.imread(os.path.join(D, "supervisor-x4.png"))
    lab = cv2.cvtColor(im, cv2.COLOR_BGR2LAB).astype(np.float32)
    bg = np.median(np.concatenate([lab[5:40, 5:40].reshape(-1, 3), lab[5:40, -40:-5].reshape(-1, 3)]), axis=0)
    dd = np.sqrt(((lab - bg) ** 2).sum(axis=2))
    m = (dd > 22).astype(np.uint8)
    m[1950:, :] = 0  # الانعكاسُ تحت القاعدة ليس من البلاطة
    n, cc, st, _ = cv2.connectedComponentsWithStats(m, 8)
    big = 1 + int(np.argmax(st[1:, cv2.CC_STAT_AREA]))
    m = (cc == big).astype(np.uint8)
    cnts, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    hull = cv2.convexHull(max(cnts, key=cv2.contourArea))
    full = np.zeros_like(m); cv2.fillPoly(full, [hull], 1)
    x0, y0, x1, y1 = BOX["supervisor"]
    c = cv2.resize(full[y0:y1, x0:x1].astype(np.float32), (N, N), interpolation=cv2.INTER_LINEAR)
    c = cv2.GaussianBlur(c, (0, 0), 1.5)
    return np.clip(c, 0, 1)

TM = tile_mask()
cv2.imwrite(os.path.join(D, "tile-mask2048.png"), (TM * 255).astype(np.uint8))

for name in ["supervisor", "captain", "rider"]:
    im = cv2.imread(os.path.join(D, f"{name}-x4.png"), cv2.IMREAD_COLOR)
    H, W = im.shape[:2]
    f = im.astype(np.float32)
    hsv = cv2.cvtColor(im, cv2.COLOR_BGR2HSV)
    Lc = cv2.cvtColor(im, cv2.COLOR_BGR2LAB)[:, :, 0].astype(np.float32)
    Hh, S, V = (hsv[:, :, i].astype(np.int32) for i in range(3))
    band = np.zeros((H, W), bool); band[740:1220, 200:1780] = True
    orange = (Hh >= 5) & (Hh <= 22) & (S > 120) & (V > 150)
    letters = ((Lc < 120) & (S > 40)) if name == "rider" else ((Lc > 205) & (S < 60))
    m = ((letters | orange) & band).astype(np.uint8)
    n, cc, st, _ = cv2.connectedComponentsWithStats(m, 8)
    keep = np.isin(cc, [i for i in range(1, n) if st[i, cv2.CC_STAT_AREA] > 4000]).astype(np.uint8)
    near = cv2.dilate(keep, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (181, 181))) > 0
    warm = ((Hh <= 24) | (Hh >= 165)) & (S > (18 if name == "rider" else 45)) & (V > 50)
    halo = (warm & near & band).astype(np.uint8)
    er = cv2.dilate(keep | halo, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (57, 57)))
    sm = cv2.resize(im, (W // 4, H // 4), interpolation=cv2.INTER_AREA)
    smm = cv2.dilate(cv2.resize(er, (W // 4, H // 4), interpolation=cv2.INTER_NEAREST), np.ones((3, 3), np.uint8))
    fill = cv2.inpaint(sm, smm * 255, 14, cv2.INPAINT_TELEA)
    fill = cv2.GaussianBlur(fill, (0, 0), 1.5)
    fill_up = cv2.resize(fill, (W, H), interpolation=cv2.INTER_CUBIC).astype(np.float32)
    a = np.clip(cv2.GaussianBlur(er.astype(np.float32), (0, 0), 6) * 1.6, 0, 1)[:, :, None]
    clean = f * (1 - a) + fill_up * a
    x0, y0, x1, y1 = BOX[name]
    sq = cv2.resize(clean[y0:y1, x0:x1], (N, N), interpolation=cv2.INTER_LANCZOS4)
    sq = np.clip(sq, 0, 255).astype(np.uint8)
    # ما خارج شكل البلاطة: امتدادُ حافّتها (ملءٌ ناعمٌ على ثُمن الدقّة)
    outside = cv2.dilate((TM < 0.98).astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (121, 121)))  # المصدرُ جسمُ الإطار لا حافّتُه اللامعة
    k = 8
    s8 = cv2.resize(sq, (N // k, N // k), interpolation=cv2.INTER_AREA)
    o8 = cv2.dilate(cv2.resize(outside, (N // k, N // k), interpolation=cv2.INTER_NEAREST), np.ones((3, 3), np.uint8))
    f8 = cv2.inpaint(s8, o8 * 255, 10, cv2.INPAINT_TELEA)
    f8 = cv2.GaussianBlur(f8, (0, 0), 2)
    fo = cv2.resize(f8, (N, N), interpolation=cv2.INTER_CUBIC).astype(np.float32)
    t = TM[:, :, None]
    full = sq.astype(np.float32) * t + fo * (1 - t)
    full += np.random.default_rng(5).uniform(-0.5, 0.5, full.shape).astype(np.float32)
    cv2.imwrite(os.path.join(D, f"{name}-bg2048.png"), np.clip(full, 0, 255).astype(np.uint8))
    # موضعُ نصِّ المرجع في إحداثيّات المربّع 0..1
    ys, xs = np.where(keep > 0)
    bx0, bx1, by0, by1 = xs.min(), xs.max(), ys.min(), ys.max()
    sx, sy = N / (x1 - x0), N / (y1 - y0)
    out_info[name] = {"text": [round((bx0 - x0) * sx / N, 4), round((by0 - y0) * sy / N, 4), round((bx1 - x0) * sx / N, 4), round((by1 - y0) * sy / N, 4)]}
    print(name, out_info[name])
json.dump(out_info, open(os.path.join(D, "text-boxes.json"), "w"), indent=1)
