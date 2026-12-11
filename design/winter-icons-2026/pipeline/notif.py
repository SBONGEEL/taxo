"""أيقونةُ الإشعار الشتويّة: العلامةُ البيضاء نفسُها (ic_stat_taxo حرفاً) + ندفةٌ صغيرةٌ فوق الـO كندفة المرجع — أبيضُ وشفافيّةٌ فقط."""
import json, math, os
S = r"C:\Users\loly3\AppData\Local\Temp\claude\2cccde71cb918853\1104703f-4a1a-4dac-af7f-96422682038a\scratchpad\winter4"
O = r"D:\taxo-scratch\1104703f\wout\notification"
os.makedirs(O, exist_ok=True)
logo = json.load(open(os.path.join(S, "logo.json")))
CX, CY, R, SW = 107.0, 33.0, 13.5, 3.4  # مركزُ الندفة ونصفُ قطرها وسُمكُ خطّها (وحداتُ شبكة 132)
segs = []
for k in range(6):
    a = math.radians(90 + 60 * k)
    ex, ey = CX + R * math.cos(a), CY - R * math.sin(a)
    segs.append(f"M{CX:.2f} {CY:.2f}L{ex:.2f} {ey:.2f}")
    bx, by = CX + 0.58 * R * math.cos(a), CY - 0.58 * R * math.sin(a)
    for s in (-1, 1):
        b = a + s * math.radians(42)
        segs.append(f"M{bx:.2f} {by:.2f}L{bx + 5.2 * math.cos(b):.2f} {by - 5.2 * math.sin(b):.2f}")
FLAKE = "".join(segs)
xml = f'''<?xml version="1.0" encoding="utf-8"?>
<!-- أيقونةُ شريط الحالة الشتويّة: العلامةُ البيضاء نفسُها (ic_stat_taxo حرفاً) وندفةٌ صغيرةٌ فوق الـO كندفة صورة المالك المرجعيّة.
     أبيضُ وشفافيّةٌ وحدَهما (الشريطُ لا يرى إلا القناةَ الشفّافة). تُستبدل بـic_stat_taxo بعد الشتاء بالرجوع إلى الأصل. -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="117.04"
    android:viewportHeight="117.04">
    <group
        android:translateX="-7.868"
        android:translateY="-7.48">
        <path
            android:fillColor="#FFFFFFFF"
            android:pathData="{logo['LETTERS']}" />
        <group android:pivotX="76.516" android:pivotY="66" android:rotation="-50">
            <path android:fillColor="#FFFFFFFF" android:pathData="{logo['BAR']}" />
        </group>
        <group android:pivotX="76.516" android:pivotY="66" android:rotation="50">
            <path android:fillColor="#FFFFFFFF" android:pathData="{logo['BAR']}" />
        </group>
        <path
            android:strokeColor="#FFFFFFFF"
            android:strokeWidth="{SW}"
            android:strokeLineCap="round"
            android:pathData="{FLAKE}" />
    </group>
</vector>
'''
open(os.path.join(O, "ic_stat_taxo.xml"), "w", encoding="utf-8").write(xml)
svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="7.868 7.48 117.04 117.04" width="{{W}}" height="{{W}}"><g fill="#fff"><path d="{logo['LETTERS']}"/><path transform="rotate(-50 76.516 66)" d="{logo['BAR']}"/><path transform="rotate(50 76.516 66)" d="{logo['BAR']}"/></g><path d="{FLAKE}" stroke="#fff" stroke-width="{SW}" stroke-linecap="round" fill="none"/></svg>'''
open(os.path.join(S, "notif-svg.txt"), "w", encoding="utf-8").write(svg)
print("ok", len(xml), len(svg))
