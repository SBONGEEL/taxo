"""يقصّ البلاطات الثلاث من المرجع بهامشٍ (الثلجُ معها) ثمّ يكبّرها ×4 بـReal-ESRGAN محلّيّاً."""
import os, subprocess, cv2
REF = r"C:\Users\loly3\OneDrive\Desktop\TAXO-screens\refs\icons\winter-ref.png"
OUT = r"D:\taxo-scratch\1104703f\wref"
EXE = r"D:\taxo-tools\realesrgan\app\realesrgan-ncnn-vulkan.exe"
BOX = {"supervisor": (66, 196, 558, 700), "captain": (594, 196, 1086, 700), "rider": (1119, 196, 1611, 700)}
im = cv2.imread(REF, cv2.IMREAD_COLOR)
for name, (x0, y0, x1, y1) in BOX.items():
    raw = os.path.join(OUT, f"{name}-raw.png")
    cv2.imwrite(raw, im[y0:y1, x0:x1])
    up = os.path.join(OUT, f"{name}-x4.png")
    r = subprocess.run([EXE, "-i", raw, "-o", up, "-n", "realesrgan-x4plus", "-s", "4", "-f", "png"], capture_output=True, text=True, cwd=os.path.dirname(EXE))
    o = cv2.imread(up)
    print(name, "rc", r.returncode, "out", None if o is None else o.shape, (r.stderr or "")[-200:].replace("\n", " | "))
