"""يركّب الخلفيّةَ (من صورة المالك) + طبقةَ الحروف المتّجهة لكلِّ مقاس، ويُخرج حزمَ أندرويد وPlay وصورةَ «علامتنا في المرجع» 100٪."""
import os, json
import cv2, numpy as np
W = r"D:\taxo-scratch\1104703f\wref"
O = r"D:\taxo-scratch\1104703f\wout"
LT = os.path.join(O, "letters")
REF = r"C:\Users\loly3\OneDrive\Desktop\TAXO-screens\refs\icons\winter-ref.png"
APPS = ["supervisor", "captain", "rider"]
DENS = [("mdpi", 48, 108), ("hdpi", 72, 162), ("xhdpi", 96, 216), ("xxhdpi", 144, 324), ("xxxhdpi", 192, 432)]
TM = cv2.imread(os.path.join(W, "tile-mask2048.png"), 0).astype(np.float32) / 255

def letters(app, geom, P):
    im = cv2.imread(os.path.join(LT, f"{app}-{geom}-{P}.png"), cv2.IMREAD_UNCHANGED).astype(np.float32)
    return im[:, :, :3], im[:, :, 3:4] / 255

def bg_at(bg, P):
    if P <= 96:  # المقاساتُ الصغيرة: تهدئةُ البريق الدقيق وحدَه قبل التصغير (لا إعادةَ رسم)
        big = cv2.resize(bg, (P * 4, P * 4), interpolation=cv2.INTER_AREA)
        big = cv2.bilateralFilter(big, 7, 26, 5)
        return cv2.resize(big, (P, P), interpolation=cv2.INTER_AREA).astype(np.float32)
    return cv2.resize(bg, (P, P), interpolation=cv2.INTER_AREA).astype(np.float32)

def comp(bg, app, P):
    rgb, a = letters(app, "sq", P)
    return bg_at(bg, P) * (1 - a) + rgb * a

def circle_alpha(P, ss=4):
    n = P * ss
    yy, xx = np.mgrid[0:n, 0:n] + 0.5
    m = (((xx - n / 2) ** 2 + (yy - n / 2) ** 2) <= (n / 2) ** 2).astype(np.float32)
    return cv2.resize(m, (P, P), interpolation=cv2.INTER_AREA)

def save(path, rgb, alpha=None):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    rgb = np.clip(rgb + 0.5, 0, 255).astype(np.uint8)
    if alpha is not None:
        rgb = np.dstack([rgb, np.clip(alpha * 255 + 0.5, 0, 255).astype(np.uint8)])
    cv2.imwrite(path, rgb, [cv2.IMWRITE_PNG_COMPRESSION, 9])

ref = cv2.imread(REF).astype(np.float32)
RECT = {"supervisor": (66 + 54 / 4, 196 + 84 / 4, 66 + 1920 / 4, 196 + 1948 / 4),
        "captain": (594 + 52 / 4, 196 + 84 / 4, 594 + 1912 / 4, 196 + 1946 / 4),
        "rider": (1119 + 58 / 4, 196 + 84 / 4, 1119 + 1906 / 4, 196 + 1946 / 4)}
ours = ref.copy()
for app in APPS:
    bg = cv2.imread(os.path.join(W, f"{app}-bg2048.png"))
    d = os.path.join(O, app)
    for P in (2048, 1024, 512, 192, 144, 96, 72, 48):
        save(os.path.join(d, f"full-{P}.png"), comp(bg, app, P))
    save(os.path.join(d, "play-store-512.png"), comp(bg, app, 512))
    for dn, LP, AP in DENS:
        c = comp(bg, app, LP)
        tm = cv2.resize(TM, (LP, LP), interpolation=cv2.INTER_AREA)
        save(os.path.join(d, "res", f"mipmap-{dn}", "ic_launcher.png"), c, tm)
        save(os.path.join(d, "res", f"mipmap-{dn}", "ic_launcher_round.png"), c, circle_alpha(LP))
        T, m = AP * 72 // 108, AP * 18 // 108
        tile = bg_at(bg, T)
        pad = cv2.copyMakeBorder(tile, m, m, m, m, cv2.BORDER_REFLECT_101)
        blur = cv2.GaussianBlur(pad, (0, 0), AP / 30)
        w = np.zeros((AP, AP), np.float32); w[m:m + T, m:m + T] = 1
        w = cv2.GaussianBlur(w, (0, 0), max(1, AP / 216))[:, :, None]
        w[m + 2:m + T - 2, m + 2:m + T - 2] = 1
        save(os.path.join(d, "res", f"mipmap-{dn}", "ic_launcher_background.png"), pad * w + blur * (1 - w))
        rgb, a = letters(app, "fg", AP)
        save(os.path.join(d, "res", f"mipmap-{dn}", "ic_launcher_foreground.png"), rgb, a[:, :, 0])
    # علامتُنا في صورة المالك نفسِها 100٪: البلاطةُ المركّبة في مستطيلها الأصليّ بقناع شكلها
    x0, y0, x1, y1 = RECT[app]
    X0, Y0, X1, Y1 = int(round(x0)), int(round(y0)), int(round(x1)), int(round(y1))
    full = cv2.imread(os.path.join(d, "full-2048.png")).astype(np.float32)
    piece = cv2.resize(full, (X1 - X0, Y1 - Y0), interpolation=cv2.INTER_AREA)
    pm = cv2.resize(TM, (X1 - X0, Y1 - Y0), interpolation=cv2.INTER_AREA)[:, :, None]
    ours[Y0:Y1, X0:X1] = piece * pm + ours[Y0:Y1, X0:X1] * (1 - pm)
    save(os.path.join(d, "ref100-tile.png"), ours[Y0:Y1, X0:X1])
    save(os.path.join(d, "refsrc100-tile.png"), ref[Y0:Y1, X0:X1])
save(os.path.join(O, "ours-on-ref-100.png"), ours)
print("done")
