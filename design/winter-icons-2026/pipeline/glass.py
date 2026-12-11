"""تخفيفُ لمعان إطار الزجاج قليلاً (قرارُ المالك على v19): ضغطُ البريق المرآويّ وحدَه في حلقة الإطار، والثلجُ وقطراتُه مستثناة.
الدخل: {app}-bg2048.png المعتمَدة (بلا حروف) ⇐ الخرج: {app}-bg2048-g.png. والحروفُ تُركَّب بعدها كما هي."""
import os, sys
import cv2, numpy as np
W = r"D:\taxo-scratch\1104703f\wref"
K = float(sys.argv[1]) if len(sys.argv) > 1 else 0.45
TM = cv2.imread(os.path.join(W, "tile-mask2048.png"), 0)
dist = cv2.distanceTransform(cv2.copyMakeBorder((TM > 128).astype(np.uint8), 1, 1, 1, 1, cv2.BORDER_CONSTANT, value=0), cv2.DIST_L2, 5)[1:-1, 1:-1]  # حافّةُ الصورة حافّةٌ أيضاً
ring = np.clip((190 - dist) / 70, 0, 1)            # 1 حتى ~120 بكسلاً من الحافّة، ويتلاشى إلى 190
ring[TM < 10] = 1                                   # ما خارج الشكل (الزوايا) يتبع الإطار
for app in ["supervisor", "captain", "rider"]:
    im = cv2.imread(os.path.join(W, f"{app}-bg2048.png"))
    H = im.shape[0]
    hsv = cv2.cvtColor(im, cv2.COLOR_BGR2HSV)
    snow = ((hsv[:, :, 1] < 30) & (hsv[:, :, 2] > 226)).astype(np.uint8)  # الثلجُ أبيضُ ناصع؛ وجهُ الفاتحة أزرقُ فاتح
    snow[int(H * 0.36):] = 0
    snow = cv2.morphologyEx(snow, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (41, 41)))  # الحافّةُ اللامعة رقيقة فتسقط، والغطاءُ سميكٌ فيبقى
    n, cc, st, _ = cv2.connectedComponentsWithStats(snow, 8)
    snow = np.isin(cc, [i for i in range(1, n) if st[i, cv2.CC_STAT_AREA] > 6000]).astype(np.uint8)
    snow = cv2.dilate(snow, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (45, 45)))
    snow = cv2.dilate(snow, np.ones((260, 9), np.uint8), anchor=(4, 0))   # القطراتُ تحت الغطاء
    keep = cv2.GaussianBlur(snow.astype(np.float32), (0, 0), 10)
    w = ring * (1 - np.clip(keep * 1.5, 0, 1))
    lab = cv2.cvtColor(im, cv2.COLOR_BGR2LAB).astype(np.float32)
    L = lab[:, :, 0]
    m = cv2.GaussianBlur(L, (0, 0), 22)
    spec = np.maximum(0, L - m)
    lab[:, :, 0] = L - K * w * spec
    out = cv2.cvtColor(np.clip(lab, 0, 255).astype(np.uint8), cv2.COLOR_LAB2BGR)
    cv2.imwrite(os.path.join(W, f"{app}-bg2048-g.png"), out)
    cv2.imwrite(os.path.join(W, f"{app}-glassmask.png"), (w * 255).astype(np.uint8))
    d = np.abs(out.astype(int) - im.astype(int)).sum(axis=2)
    print(app, "pixels changed >6:", int((d > 6).sum()), "max", int(d.max()))
