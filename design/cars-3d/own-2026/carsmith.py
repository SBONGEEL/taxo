"""carsmith — سياراتُ مجموعة TAXO ٢٠٢٦ **من صنعنا** (أمرُ المالك ٢٠٢٦-١٢-١٦ السادس).

كلُّ سيارةٍ تُبنى هنا من الصفر: خطُّ جانبٍ وخطُّ سقفٍ ومقطعٌ عرضيٌّ نكتبها أرقاماً، فتُنسج شبكةً، وتُقصّ أقواسُ العجلات، وتُركَّب العجلاتُ
والأضواءُ والمرايا — **لا نموذجَ منزَّلاً، ولا صورةَ Magnific، ولا تشفيفَ فوق شيء**. ولا شعارَ ولا شارةَ ولا شبكةَ ماركة.

التشغيل (ويندوز):
  blender.exe -b -P carsmith.py -- <مجلّد الإخراج> [مفتاح ...]
يخرج لكلِّ سيارة PNG شفّافاً: `<key>-store.png` (جانبٌ صرف، ١٢٨٠×٨٠٠) و`<key>-map.png` (من الأعلى، ٥١٢×٥١٢، المقدّمةُ إلى الأعلى)،
و«سيارتك» بثلاثة أرباع: `mine-34-day.png` و`mine-34-night.png` و`mine-paint.png` (قناعُ الطلاء).
والتصغيرُ إلى webp بمقاسات التطبيق في `finish.py`.
"""

from __future__ import annotations

import math
import os
import sys

import bpy
import numpy as np
from mathutils import Vector

# ───────────────────────── الأدوات ─────────────────────────


def pchip(points):
    """منحنى أحاديُّ الاتجاه بين النقاط (Fritsch–Carlson) — لا تموّجَ بين نقطتين."""
    xs = np.array([p[0] for p in points], float)
    ys = np.array([p[1] for p in points], float)
    h = np.diff(xs)
    d = np.diff(ys) / h
    m = np.zeros_like(ys)
    m[0], m[-1] = d[0], d[-1]
    for i in range(1, len(xs) - 1):
        if d[i - 1] * d[i] <= 0:
            m[i] = 0.0
        else:
            w1, w2 = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]
            m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i])

    def f(x):
        x = min(max(x, xs[0]), xs[-1])
        i = int(np.searchsorted(xs, x) - 1)
        i = min(max(i, 0), len(xs) - 2)
        t = (x - xs[i]) / h[i]
        h00 = 2 * t**3 - 3 * t**2 + 1
        h10 = t**3 - 2 * t**2 + t
        h01 = -2 * t**3 + 3 * t**2
        h11 = t**3 - t**2
        return h00 * ys[i] + h10 * h[i] * m[i] + h01 * ys[i + 1] + h11 * h[i] * m[i + 1]

    return f


def sgnpow(v, p):
    return math.copysign(abs(v) ** p, v)


def mat(name, color=(0.5, 0.5, 0.5), metallic=0.0, rough=0.4, clearcoat=0.0, ccr=0.03, emit=None, emit_strength=0.0, spec=0.5):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Metallic"].default_value = metallic
    b.inputs["Roughness"].default_value = rough
    b.inputs["Specular"].default_value = spec
    b.inputs["Clearcoat"].default_value = clearcoat
    b.inputs["Clearcoat Roughness"].default_value = ccr
    if emit is not None:
        b.inputs["Emission"].default_value = (*emit, 1)
        b.inputs["Emission Strength"].default_value = emit_strength
    return m


def hex2lin(h):
    h = h.lstrip("#")
    out = []
    for i in (0, 2, 4):
        c = int(h[i : i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return tuple(out)


def paint_material(name, color, cfg, metallic=0.55, rough=0.26):
    """طلاءٌ بطبقةٍ لامعة — **وخطوطُ الأبواب ومقابضُها وكسوةُ العجلات تُرسم بالموضع** (لا نسيجَ منقول)."""
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    paint = nt.nodes.new("ShaderNodeBsdfPrincipled")
    paint.inputs["Base Color"].default_value = (*color, 1)
    paint.inputs["Metallic"].default_value = metallic
    paint.inputs["Roughness"].default_value = rough
    paint.inputs["Clearcoat"].default_value = 1.0
    paint.inputs["Clearcoat Roughness"].default_value = 0.02
    plastic = nt.nodes.new("ShaderNodeBsdfPrincipled")
    plastic.inputs["Base Color"].default_value = (0.018, 0.019, 0.021, 1)
    plastic.inputs["Roughness"].default_value = 0.55
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["Object"], sep.inputs[0])

    def node(op, a, b=None, val=None):
        n = nt.nodes.new("ShaderNodeMath")
        n.operation = op
        nt.links.new(a, n.inputs[0]) if not isinstance(a, (int, float)) else n.inputs[0].__setattr__("default_value", a)
        if b is not None:
            if isinstance(b, (int, float)):
                n.inputs[1].default_value = b
            else:
                nt.links.new(b, n.inputs[1])
        return n.outputs[0]

    X, Z = sep.outputs[0], sep.outputs[2]
    # خطوطُ الأبواب: |x − xd| < 3.5 مم بين حدٍّ أدنى والخطِّ تحت الزجاج
    seam = None
    for xd in cfg["seams"]:
        d = node("ABSOLUTE", node("SUBTRACT", X, xd))
        line = node("LESS_THAN", d, 0.0035)
        seam = line if seam is None else node("MAXIMUM", seam, line)
    zmask = node("MULTIPLY", node("GREATER_THAN", Z, cfg["seam_z"][0]), node("LESS_THAN", Z, cfg["seam_z"][1]))
    seam = node("MULTIPLY", seam, zmask) if seam is not None else 0.0
    # الخطُّ الأفقيّ أسفلَ الباب (العتبة)
    sill = node(
        "MULTIPLY",
        node("LESS_THAN", node("ABSOLUTE", node("SUBTRACT", Z, cfg["seam_z"][0])), 0.003),
        node("MULTIPLY", node("GREATER_THAN", X, min(cfg["seams"]) - 0.001), node("LESS_THAN", X, max(cfg["seams"]) + 0.001)),
    ) if cfg["seams"] else 0.0
    seam = node("MAXIMUM", seam, sill) if not isinstance(sill, float) else seam
    mix_c = nt.nodes.new("ShaderNodeMixRGB")
    mix_c.inputs[1].default_value = (*color, 1)
    mix_c.inputs[2].default_value = (0.012, 0.012, 0.014, 1)
    if isinstance(seam, float):
        mix_c.inputs[0].default_value = 0.0
    else:
        nt.links.new(seam, mix_c.inputs[0])
    nt.links.new(mix_c.outputs[0], paint.inputs["Base Color"])
    # الكسوةُ السوداء: أسفلُ الجسم وحولَ أقواس العجلات (للـSUV)
    clad = node("LESS_THAN", Z, cfg.get("clad_z") or 0.235)
    # فتحةُ الهواء الأماميّة والناشرُ الخلفيّ: أسودان بالموضع
    grille = node("MULTIPLY", node("GREATER_THAN", X, cfg["x_front"] - 0.16), node("LESS_THAN", Z, cfg.get("grille_z", 0.46)))
    diff = node("MULTIPLY", node("LESS_THAN", X, cfg["x_rear"] + 0.14), node("LESS_THAN", Z, cfg.get("diff_z", 0.34)))
    clad = node("MAXIMUM", clad, node("MAXIMUM", grille, diff))
    for ax in cfg["axles"]:
        dx = node("SUBTRACT", X, ax)
        dz = node("SUBTRACT", Z, cfg["R"])
        dist = node("SQRT", node("ADD", node("MULTIPLY", dx, dx), node("MULTIPLY", dz, dz)))
        clad = node("MAXIMUM", clad, node("LESS_THAN", dist, cfg["clad_arch"]))
    mixs = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(clad, mixs.inputs[0])
    nt.links.new(paint.outputs[0], mixs.inputs[1])
    nt.links.new(plastic.outputs[0], mixs.inputs[2])
    nt.links.new(mixs.outputs[0], out.inputs[0])
    m["is_paint"] = True
    return m


def mesh_obj(name, verts, faces, mats=None, face_mats=None, smooth=True):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.update()
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    for m in mats or []:
        me.materials.append(m)
    if face_mats is not None:
        me.polygons.foreach_set("material_index", face_mats)
    if smooth:
        me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
        me.use_auto_smooth = True
        me.auto_smooth_angle = math.radians(50)
    me.update()
    return ob


def activate(ob):
    for o in bpy.context.selected_objects:
        o.select_set(False)
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)


# ───────────────────────── الجسم ─────────────────────────


class Car:
    def __init__(self, c):
        self.c = c
        self.L, self.W = c["L"], c["W"]
        self.zt = pchip(c["top"])
        self.zb = pchip(c["bottom"])
        self.zr = pchip(c["roof"])
        self.u_rw, self.u_ws = c["roof"][0][0], c["roof"][-1][0]
        of = c.get("front_overhang", 0.92)
        self.x_front_axle = self.L / 2 - of
        self.x_rear_axle = self.x_front_axle - c["wb"]
        self.R = c["R"]

    def x(self, u):
        return (u - 0.5) * self.L

    def u(self, x):
        return x / self.L + 0.5

    def hw(self, u):
        """نصفُ العرض في المسقط — مستطيلٌ مدوَّرُ الأطراف (أشدُّ استدارةً في المقدّمة)."""
        uc = self.c.get("plan_center", 0.5)
        if u >= uc:
            v, p = (u - uc) / (1 - uc), self.c.get("p_front", 2.8)
        else:
            v, p = (uc - u) / uc, self.c.get("p_rear", 3.4)
        v = min(max(v, 0.0), 1.0)
        return max(self.W / 2 * (1 - v**p) ** (1 / p), 0.004)

    def section_y(self, s):
        """عرضُ المقطع عند الارتفاع النسبيّ s ∈ [−1, 1] (١ = أعلى الجسم): انحناءٌ إلى الداخل في الأعلى وطيٌّ في الأسفل."""
        n = self.c.get("n_up", 7.5) if s >= 0 else self.c.get("n_lo", 9.0)
        y = (1 - abs(s) ** n) ** (1 / n)
        y *= 1 - self.c.get("tumble", 0.10) * max(0.0, s) ** 1.6
        y *= 1 - 0.07 * max(0.0, -s) ** 2.5
        # خطُّ الكتف: نتوءٌ ضيّقٌ على الجانب يلتقط الضوءَ خطّاً
        y *= 1 + self.c.get("crease", 0.012) * math.exp(-(((s - self.c.get("crease_s", 0.42)) / 0.05) ** 2))
        return y

    def body(self, paint, black):
        N, M = 150, 72
        us = [0.5 - 0.5 * math.cos(math.pi * i / (N - 1)) for i in range(N)]  # كثيفٌ عند الطرفين
        verts, faces = [], []
        for u in us:
            zt, zb, hw = self.zt(u), self.zb(u), self.hw(u)
            zc, hz = (zt + zb) / 2, max((zt - zb) / 2, 0.002)
            for j in range(M):
                t = 2 * math.pi * j / M
                s = sgnpow(math.sin(t), 2 / (self.c.get("n_up", 7.5) if math.sin(t) >= 0 else self.c.get("n_lo", 9.0)))
                y = hw * self.section_y(s) * (1 if math.cos(t) >= 0 else -1)
                verts.append((self.x(u), y, zc + hz * s))
        for i in range(N - 1):
            for j in range(M):
                a, b = i * M + j, i * M + (j + 1) % M
                faces.append((a, b, b + M, a + M))
        faces.append(tuple(range(M))[::-1])
        faces.append(tuple(range((N - 1) * M, N * M)))
        ob = mesh_obj("body", verts, faces, [paint])
        # أقواسُ العجلات: قصٌّ أسطوانيٌّ ثمّ بطانةٌ سوداء
        for ax in (self.x_front_axle, self.x_rear_axle):
            bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=self.R + self.c.get("arch_gap", 0.035), depth=self.W + 1, location=(ax, 0, self.R), rotation=(math.pi / 2, 0, 0))
            cut = bpy.context.active_object
            cut.data.materials.append(black)
            activate(ob)
            mod = ob.modifiers.new("arch", "BOOLEAN")
            mod.operation = "DIFFERENCE"
            mod.solver = "EXACT"
            mod.object = cut
            bpy.ops.object.modifier_apply(modifier=mod.name)
            bpy.data.objects.remove(cut, do_unlink=True)
        ob.data.auto_smooth_angle = math.radians(30)
        # **وجهُ القصّ أسود** (مراجعةُ المالك ١٦/١٢): كان يلتقط الضوءَ فيصير هالةً بيضاءَ حول العجلة — فكلُّ وجهٍ على أسطوانة القصّ يُطلى أسود
        ob.data.materials.append(black)
        gap = self.c.get("arch_gap", 0.035)
        idx = []
        for p in ob.data.polygons:
            k = 0
            for ax in (self.x_front_axle, self.x_rear_axle):
                if abs(math.hypot(p.center.x - ax, p.center.z - self.R) - (self.R + gap)) < 0.03 and abs(p.normal.y) < 0.7:
                    k = 1
            idx.append(k)
        ob.data.polygons.foreach_set("material_index", idx)
        ob.data.update()
        # بطانةُ القوس: نصفُ أسطوانةٍ سوداءُ داخلَ الجسم — فلا تُرى الخلفيّةُ من فتحة القوس
        ra = self.R + self.c.get("arch_gap", 0.035) - 0.004
        for ax in (self.x_front_axle, self.x_rear_axle):
            verts, faces = [], []
            angs = np.linspace(math.radians(-25), math.radians(205), 48)
            for a in angs:
                for y in (self.W / 2 - 0.06, -(self.W / 2 - 0.06)):
                    verts.append((ax + ra * math.cos(a), y, self.R + ra * math.sin(a)))
            for i in range(len(angs) - 1):
                a = 2 * i
                faces.append((a, a + 1, a + 3, a + 2))
            mesh_obj("liner", verts, faces, [black])
            # والنظرُ من الجانب يوازي محورَ البطانة فلا يصيبها — فقرصٌ أسودُ خلف العجلة يسدّ الفتحة
            for side in (1, -1):
                bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=ra, depth=0.01, location=(ax, side * (self.W / 2 - 0.36), self.R), rotation=(math.pi / 2, 0, 0))
                bpy.context.active_object.data.materials.append(black)
        return ob

    def y_surface(self, u, z):
        zt, zb, hw = self.zt(u), self.zb(u), self.hw(u)
        zc, hz = (zt + zb) / 2, max((zt - zb) / 2, 0.002)
        s = max(-1.0, min(1.0, (z - zc) / hz))
        return hw * self.section_y(s)

    def x_end(self, y, z, front=True):
        """أبعدُ نقطةٍ على سطح الجسم عند (y, z) — لتلتصق الأضواءُ بالوجه."""
        rng = np.linspace(1.0, 0.7, 600) if front else np.linspace(0.0, 0.3, 600)
        for u in rng:
            zt, zb = self.zt(u), self.zb(u)
            if zb <= z <= zt and self.y_surface(u, z) >= abs(y):
                return self.x(u)
        return None

    def cabin(self, glass, roofm, paint, black, chrome):
        c = self.c
        N, M = 110, 56
        us = [self.u_rw + (self.u_ws - self.u_rw) * (0.5 - 0.5 * math.cos(math.pi * i / (N - 1))) for i in range(N)]
        verts, faces, fm = [], [], []
        top_ratio = c.get("cabin_top", 0.80)
        rows = []
        for u in us:
            zt = self.zt(u)
            z0, z1 = zt - 0.06, max(self.zr(u), zt + 0.0005)
            # **العرضُ عند الكتف لا عند القمّة** — عند القمّة نصفُ العرض صفرٌ فتصير المقصورةُ زعنفة (قِيس بمنظر ثلاثة الأرباع)
            base = self.y_surface(u, zt - 0.06) - 0.055
            ring = []
            for j in range(M):
                t = 2 * math.pi * j / M
                s = sgnpow(math.sin(t), 2 / 6.0)  # حافّةُ سقفٍ حادّة: لا «قبّةَ» فوق النوافذ
                q = (s + 1) / 2
                w = base * (1 - q) + base * top_ratio * q
                y = sgnpow(math.cos(t), 2 / 6.0) * w
                ring.append((self.x(u), y, z0 + (z1 - z0) * q))
            rows.append((u, zt, z1))
            verts.extend(ring)
        for i in range(N - 1):
            for j in range(M):
                a, b = i * M + j, i * M + (j + 1) % M
                faces.append((a, b, b + M, a + M))
        ob = mesh_obj("cabin", verts, faces, [glass, roofm, paint, black, chrome])
        me = ob.data
        u_rr, u_rf = c["roof_flat"]
        ub = c.get("b_pillar")
        cp = c.get("c_pillar")
        idx = []
        for p in me.polygons:
            ctr, n = p.center, p.normal
            u = self.u(ctr.x)
            zt = self.zt(u)
            k = 0
            if u_rr - 0.012 <= u <= u_rf + 0.004 and n.z > 0.32:
                k = 1
            elif abs(n.y) > 0.45 and 0 <= ctr.z - zt <= 0.018:
                k = 4 if c.get("chrome", True) else 3
            elif cp and abs(n.y) > 0.4 and cp[0] <= u <= cp[1]:
                k = 2
            elif ub and abs(n.y) > 0.4 and any(abs(u - b) < 0.009 for b in (ub if isinstance(ub, (list, tuple)) else [ub])):
                k = 3
            idx.append(k)
        me.polygons.foreach_set("material_index", idx)
        me.update()
        return ob

    # ─────────── العجلات ───────────
    def wheel(self, x, side, rim, rubber, dark, disc, caliper, chrome):
        c = self.c
        R, tw, h = self.R, c.get("tire_w", 0.25), c.get("tire_h", 0.105)
        y0 = side * (self.W / 2 - tw / 2 - 0.035)
        parts = []
        bpy.ops.mesh.primitive_torus_add(major_radius=R - h / 2, minor_radius=h / 2, major_segments=96, minor_segments=24, location=(x, y0, R), rotation=(math.pi / 2, 0, 0))
        t = bpy.context.active_object
        t.scale = (1, 1, tw / h)
        t.data.materials.append(rubber)
        parts.append(t)
        rr = R - h + 0.01
        face = y0 + side * tw * 0.36
        bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=rr, depth=tw * 0.72, location=(x, y0, R), rotation=(math.pi / 2, 0, 0))
        barrel = bpy.context.active_object
        barrel.data.materials.append(dark)
        parts.append(barrel)
        bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=rr * 0.66, depth=0.02, location=(x, y0 + side * tw * 0.05, R), rotation=(math.pi / 2, 0, 0))
        d = bpy.context.active_object
        d.data.materials.append(disc)
        parts.append(d)
        ang0 = math.radians(c.get("caliper_angle", 35))
        bpy.ops.mesh.primitive_cube_add(size=1, location=(x - math.cos(ang0) * rr * 0.62, y0 + side * tw * 0.12, R + math.sin(ang0) * rr * 0.62), rotation=(0, ang0 - math.pi / 2, 0))
        cal = bpy.context.active_object
        cal.scale = (rr * 0.42, 0.06, 0.07)
        cal.data.materials.append(caliper)
        parts.append(cal)
        bpy.ops.mesh.primitive_torus_add(major_radius=rr - 0.006, minor_radius=0.012, major_segments=96, minor_segments=12, location=(x, face, R), rotation=(math.pi / 2, 0, 0))
        lip = bpy.context.active_object
        lip.data.materials.append(rim)
        parts.append(lip)
        n, style = c.get("spokes", 10), c.get("spoke_style", "split")
        for k in range(n):
            a = 2 * math.pi * k / n + math.radians(c.get("spoke_twist", 0))
            pairs = [a - 0.07, a + 0.07] if style == "split" else [a]
            for aa in pairs:
                L = rr * 0.9
                bpy.ops.mesh.primitive_cube_add(size=1, location=(x + math.cos(aa) * L / 2, face - side * 0.012, R + math.sin(aa) * L / 2), rotation=(0, -aa, 0))
                sp = bpy.context.active_object
                sp.scale = (L, 0.03, c.get("spoke_w", 0.034) * (0.7 if style == "split" else 1.0))
                bev = sp.modifiers.new("b", "BEVEL")
                bev.width, bev.segments = 0.006, 2
                sp.data.materials.append(rim)
                parts.append(sp)
        bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=rr * 0.17, depth=0.05, location=(x, face - side * 0.01, R), rotation=(math.pi / 2, 0, 0))
        hub = bpy.context.active_object
        hub.data.materials.append(rim)
        parts.append(hub)
        bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=rr * 0.09, depth=0.012, location=(x, face + side * 0.016, R), rotation=(math.pi / 2, 0, 0))
        cap = bpy.context.active_object
        cap.data.materials.append(dark)
        parts.append(cap)
        for p in parts:
            p.data.polygons.foreach_set("use_smooth", [True] * len(p.data.polygons))
            p.data.use_auto_smooth = True
            p.data.auto_smooth_angle = math.radians(40)
        return parts

    # ─────────── الأضواءُ والمرايا والمقابض ───────────
    def strip(self, name, z, half, h, m, front=True, depth=0.012, ys=None):
        verts, faces = [], []
        ys = ys or list(np.linspace(-half, half, 41))
        cols = []
        for y in ys:
            xe = self.x_end(y, z, front)
            if xe is None:
                continue
            # **الضوءُ لا يدخل القوس** (مراجعةُ المالك ١٦/١٢) — يقف قبل العجلة بقليل
            if self.c.get("lights_clear") and (
                (front and xe < self.x_front_axle + self.R + 0.12) or (not front and xe > self.x_rear_axle - self.R - 0.12)
            ):
                continue
            cols.append((xe, y))
        sgn = 1 if front else -1
        for xe, y in cols:
            verts.append((xe + sgn * 0.004, y, z - h / 2))
            verts.append((xe + sgn * 0.004, y, z + h / 2))
        for i in range(len(cols) - 1):
            a = 2 * i
            faces.append((a, a + 2, a + 3, a + 1) if front else (a, a + 1, a + 3, a + 2))
        ob = mesh_obj(name, verts, faces, [m], smooth=True)
        sol = ob.modifiers.new("s", "SOLIDIFY")
        sol.thickness = depth
        return ob

    def mirrors(self, m, arm):
        c = self.c
        u = self.u_ws - 0.045
        zt = self.zt(u)
        for side in (1, -1):
            y = side * (self.y_surface(u, zt - 0.06) + 0.03)
            bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=1, location=(self.x(u) - 0.03, y, zt + 0.09))
            o = bpy.context.active_object
            o.scale = (0.085, 0.085, 0.05)
            o.data.materials.append(m)
            o.data.polygons.foreach_set("use_smooth", [True] * len(o.data.polygons))
            bpy.ops.mesh.primitive_cube_add(size=1, location=(self.x(u) - 0.02, y - side * 0.07, zt + 0.06))
            a = bpy.context.active_object
            a.scale = (0.06, 0.09, 0.025)
            a.data.materials.append(arm)

    def handles(self, m):
        z = self.c["belt_handle"]
        for xd in self.c["seams"][:-1]:
            x = xd - 0.22
            u = self.u(x)
            for side in (1, -1):
                y = side * (self.y_surface(u, z) + 0.004)
                bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z))
                h = bpy.context.active_object
                h.scale = (0.16, 0.012, 0.022)
                bev = h.modifiers.new("b", "BEVEL")
                bev.width, bev.segments = 0.008, 3
                h.data.materials.append(m)

    # ─────────── مراجعةُ المالك ١٦/١٢: أقواسٌ وتفاصيلُ فئة ───────────
    def arch_lips(self, m):
        """**حافّةُ القوس** — إطارٌ مدوَّرٌ على سطح الجانب حول العجلة: فتبدو العجلةُ في قوسها من الجسم لا ملصقةً عليه."""
        gap = self.c.get("arch_gap", 0.035)
        ra = self.R + gap + 0.016
        tube = self.c.get("lip", 0.026)
        angs = np.linspace(math.radians(-6), math.radians(186), 72)
        for ax in (self.x_front_axle, self.x_rear_axle):
            for side in (1, -1):
                verts, faces = [], []
                K = 16
                for a in angs:
                    x, z = ax + ra * math.cos(a), self.R + ra * math.sin(a)
                    y = self.y_surface(self.u(x), z) - 0.004
                    for k in range(K):
                        t = 2 * math.pi * k / K
                        # المقطع: نصفُ دائرةٍ بارزةٌ إلى الخارج، مسطّحةُ الجانب الداخليّ
                        r_out = tube * math.cos(t)
                        verts.append((x + math.cos(a) * r_out, side * (y + max(0.0, tube * 0.8 * math.sin(t))), z + math.sin(a) * r_out))
                for i in range(len(angs) - 1):
                    for k in range(K):
                        a, b = i * K + k, i * K + (k + 1) % K
                        faces.append((a, b, b + K, a + K) if side > 0 else (a, a + K, b + K, b))
                mesh_obj("lip", verts, faces, [m])

    def tube(self, name, pts, radius, m):
        cu = bpy.data.curves.new(name, "CURVE")
        cu.dimensions = "3D"
        cu.bevel_depth = radius
        cu.bevel_resolution = 4
        sp = cu.splines.new("POLY")
        sp.points.add(len(pts) - 1)
        for p, q in zip(sp.points, pts):
            p.co = (*q, 1)
        ob = bpy.data.objects.new(name, cu)
        bpy.context.collection.objects.link(ob)
        cu.materials.append(m)
        return ob

    def roof_rails(self, m):
        c = self.c
        u0, u1 = self.u_rw + 0.03, self.u_ws - 0.09
        for side in (1, -1):
            pts = []
            for u in np.linspace(u0, u1, 40):
                zt = self.zt(u)
                w = (self.y_surface(u, zt - 0.06) - 0.055) * c.get("cabin_top", 0.80) * 0.82
                pts.append((self.x(u), side * w, self.zr(u) + 0.035))
            self.tube("rail", pts, 0.016, m)

    def spoiler(self, m):
        u = self.u_rw + 0.012
        zt = self.zt(u + 0.04)
        w = (self.y_surface(u + 0.04, zt - 0.06) - 0.055) * self.c.get("cabin_top", 0.80)
        bpy.ops.mesh.primitive_cube_add(size=1, location=(self.x(u) - 0.02, 0, self.zr(u + 0.03) + 0.005))
        s = bpy.context.active_object
        s.scale = (0.2, w * 1.9, 0.03)
        s.rotation_euler = (0, math.radians(-8), 0)
        bev = s.modifiers.new("b", "BEVEL")
        bev.width, bev.segments = 0.01, 3
        s.data.materials.append(m)

    def sill(self, m, z=None):
        """خطُّ العتبة اللامع بين القوسين — للفئة الذهبيّة."""
        z = z if z is not None else self.zb(0.5) + 0.07
        x0 = self.x_rear_axle + self.R + 0.09
        x1 = self.x_front_axle - self.R - 0.09
        for side in (1, -1):
            pts = [(x, side * (self.y_surface(self.u(x), z) + 0.003), z) for x in np.linspace(x0, x1, 30)]
            self.tube("sill", pts, 0.011, m)

    def grille(self, frame, inner):
        """فتحةٌ أماميّةٌ بإطارٍ لامع — بلا شعارٍ ولا شكلِ ماركة."""
        z = self.zt(0.975) - 0.15
        self.strip("grillef", z, self.W * 0.30, 0.13, frame, front=True, depth=0.01)
        self.strip("grillei", z, self.W * 0.28, 0.10, inner, front=True, depth=0.018)

    # ─────────── قرارُ المالك ١٦/١٢: برقُ الرياضيّة، وهيكلُ المؤسِّس، والمنظرُ العلويّ ───────────
    def _roof_top_u(self):
        """أوّلُ نقطةٍ من الخلف يبلغ فيها السقفُ قمّتَه تقريباً — هناك ينتهي الزجاجُ الخلفيّ ويُركَّب الجناحُ السقفيّ."""
        peak = max(z for _u, z in self.c["roof"])
        for u in np.linspace(self.u_rw, self.u_ws, 400):
            if self.zr(u) >= peak - 0.03:
                return u
        return self.u_rw

    def roof_spoiler(self, m):
        """**جناحُ السقف** — يمتدّ من حافّة السقف فوق الزجاج الخلفيّ ملتصقاً بها (كان الجناحُ القديمُ يطفو)."""
        u = self._roof_top_u()
        zt = self.zt(u)
        w = (self.y_surface(u, zt - 0.06) - 0.055) * self.c.get("cabin_top", 0.80)
        bpy.ops.mesh.primitive_cube_add(size=1, location=(self.x(u) - 0.11, 0, self.zr(u) - 0.004))
        s = bpy.context.active_object
        s.scale = (0.26, w * 1.85, 0.028)
        s.rotation_euler = (0, math.radians(7), 0)
        bev = s.modifiers.new("b", "BEVEL")
        bev.width, bev.segments = 0.012, 3
        s.data.materials.append(m)

    def side_intake(self, m):
        """**مدخلُ الهواء الجانبيّ** أمام العجلة الخلفيّة — صفيحةٌ داكنةٌ على سطح الجانب، أعلاها أطولُ من أسفلها."""
        x0 = self.x_rear_axle + self.R + 0.14
        x1 = self.c["seams"][-1] - 0.06
        rows = 10
        for side in (1, -1):
            verts, faces = [], []
            for i in range(rows):
                t = i / (rows - 1)
                z = 0.36 + 0.30 * t
                xa = x0 + (x1 - x0) * (0.55 - 0.55 * t)
                for x in np.linspace(xa, x1, 16):
                    y = self.y_surface(self.u(x), z) + 0.003
                    verts.append((x, side * y, z))
            for i in range(rows - 1):
                for j in range(15):
                    a, b = i * 16 + j, (i + 1) * 16 + j
                    faces.append((a, a + 1, b + 1, b) if side > 0 else (a, b, b + 1, a + 1))
            ob = mesh_obj("intake", verts, faces, [m])
            sol = ob.modifiers.new("s", "SOLIDIFY")
            sol.thickness = 0.008

    def wing(self, m, strut):
        """**جناحٌ خلفيٌّ على دعامتين** فوق سطح المحرّك — بصمةُ سيارة المؤسِّس من الجانب ومن فوق."""
        u = 0.07
        z0 = self.zt(u)
        x = self.x(u)
        span = self.W * 0.76  # داخلَ عرض المؤخّرة من فوق
        # **رفيعٌ منخفضٌ مائل** (قِيس ١٦/١٢: الأوّلُ بدا صندوقاً على عمود) — مقطعٌ نحيفٌ ودعامتان رفيعتان مائلتان
        bpy.ops.mesh.primitive_cube_add(size=1, location=(x - 0.03, 0, z0 + 0.12))
        w = bpy.context.active_object
        w.scale = (0.38, span, 0.022)
        w.rotation_euler = (0, math.radians(-9), 0)
        bev = w.modifiers.new("b", "BEVEL")
        bev.width, bev.segments = 0.01, 4
        w.data.materials.append(m)
        for side in (1, -1):
            bpy.ops.mesh.primitive_cube_add(size=1, location=(x + 0.04, side * span * 0.28, z0 + 0.055))
            s = bpy.context.active_object
            s.scale = (0.07, 0.014, 0.13)
            s.rotation_euler = (0, math.radians(18), 0)
            s.data.materials.append(strut)
        for side in (1, -1):  # صفيحتا الطرفين
            bpy.ops.mesh.primitive_cube_add(size=1, location=(x - 0.03, side * span / 2, z0 + 0.105))
            e = bpy.context.active_object
            e.scale = (0.40, 0.012, 0.07)
            bev = e.modifiers.new("b", "BEVEL")
            bev.width, bev.segments = 0.008, 3
            e.data.materials.append(m)

    def map_lights(self, head, tail):
        """**الأضواءُ تُرى من فوق** (قرارُ المالك ١٦/١٢): عدستان أماميّتان ومصباحان خلفيّان على حافّة السطح العلويّ — للمنظر العلويّ وحدَه."""
        for front in (True, False):
            # **داخلَ حدِّ الجسم من فوق** (قِيس ١٦/١٢: كانت العدساتُ تبرز عن زوايا المقدّمة المدوّرة) — موضعُها من عرض المسقط عندها
            u = 0.93 if front else 0.06
            half = self.hw(u)
            ly = min(self.W * 0.10, half * 0.22)
            for side in (1, -1):
                y = side * (half - ly - 0.07)
                bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, radius=1, location=(self.x(u), y, self.zt(u) + 0.002))
                o = bpy.context.active_object
                o.scale = (0.05, ly, 0.012) if front else (0.035, ly * 1.15, 0.012)
                o.data.materials.append(head if front else tail)
                o["maplight"] = True
                o.hide_render = True


# ───────────────────────── المشهد ─────────────────────────


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    for dev_type in ("OPTIX", "CUDA"):
        try:
            prefs.compute_device_type = dev_type
            prefs.get_devices()
            if any(d.type == dev_type for d in prefs.devices):
                for d in prefs.devices:
                    d.use = d.type == dev_type
                sc.cycles.device = "GPU"
                break
        except Exception:
            continue
    sc.cycles.samples = 160
    sc.cycles.use_denoising = True
    sc.cycles.denoiser = "OPENIMAGEDENOISE"
    sc.render.film_transparent = True
    sc.view_settings.view_transform = "Filmic"
    sc.view_settings.look = "Medium High Contrast"
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_mode = "RGBA"
    return sc


def world(strength=1.0, hdr="studio.exr", tint=(1, 1, 1)):
    w = bpy.data.worlds.new("w")
    bpy.context.scene.world = w
    w.use_nodes = True
    nt = w.node_tree
    bg = nt.nodes["Background"]
    base = os.path.join(os.path.dirname(bpy.app.binary_path), "3.1", "datafiles", "studiolights", "world")
    env = nt.nodes.new("ShaderNodeTexEnvironment")
    env.image = bpy.data.images.load(os.path.join(base, hdr))
    # **الانعكاسُ مدينةٌ والإضاءةُ استوديو**: الطلاءُ والزجاجُ يعكسان أفقاً حقيقيّاً، والظلالُ ناعمة
    refl = nt.nodes.new("ShaderNodeTexEnvironment")
    refl.image = bpy.data.images.load(os.path.join(base, "city.exr" if hdr == "studio.exr" else hdr))
    lp = nt.nodes.new("ShaderNodeLightPath")
    pick = nt.nodes.new("ShaderNodeMixRGB")
    pick.name = "pick"
    nt.links.new(lp.outputs["Is Glossy Ray"], pick.inputs[0])
    nt.links.new(env.outputs[0], pick.inputs[1])
    nt.links.new(refl.outputs[0], pick.inputs[2])
    mix = nt.nodes.new("ShaderNodeMixRGB")
    mix.blend_type = "MULTIPLY"
    mix.inputs[0].default_value = 1.0
    mix.inputs[2].default_value = (*tint, 1)
    nt.links.new(pick.outputs[0], mix.inputs[1])
    nt.links.new(mix.outputs[0], bg.inputs[0])
    bg.inputs[1].default_value = strength


def area(name, loc, rot, size, power, color=(1, 1, 1)):
    d = bpy.data.lights.new(name, "AREA")
    d.size, d.energy, d.color = size, power, color
    d.shape = "RECTANGLE"
    d.size_y = size * 0.5
    o = bpy.data.objects.new(name, d)
    bpy.context.collection.objects.link(o)
    o.visible_camera = False  # **الضوءُ لا يُرى** — كان المنظرُ العلويُّ يرى لوحةَ المصباح فوق السقف
    o.location = loc
    o.rotation_euler = rot
    return o


def look(cam, target):
    d = Vector(target) - cam.location
    cam.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()


def ground():
    bpy.ops.mesh.primitive_plane_add(size=40, location=(0, 0, 0))
    g = bpy.context.active_object
    g.is_shadow_catcher = True
    return g


# ───────────────────────── المجموعة ─────────────────────────

SEDAN = dict(
    L=4.78, W=1.87, wb=2.88, R=0.37, front_overhang=0.92,
    top=[(0, 0.80), (0.008, 0.93), (0.03, 0.985), (0.15, 1.0), (0.24, 1.0), (0.5, 0.985), (0.7, 0.965), (0.8, 0.93), (0.9, 0.88), (0.975, 0.84), (0.993, 0.79), (1.0, 0.66)],
    bottom=[(0, 0.42), (0.01, 0.33), (0.05, 0.27), (0.15, 0.19), (0.85, 0.185), (0.95, 0.24), (0.99, 0.29), (1.0, 0.36)],
    roof=[(0.20, 1.0), (0.25, 1.17), (0.32, 1.34), (0.40, 1.43), (0.47, 1.455), (0.56, 1.445), (0.63, 1.36), (0.68, 1.2), (0.72, 0.98)],
    roof_flat=(0.40, 0.58), b_pillar=0.505, c_pillar=(0.2, 0.33),
    seams=[0.55, -0.48, -1.38], seam_z=(0.27, 0.975), belt_handle=0.90, clad_z=0.0, clad_arch=0.0,
)


def variant(base, **kw):
    d = dict(base)
    d.update(kw)
    return d


SHAPES = {
    "sedan": SEDAN,
    # **مراجعةُ المالك ١٦/١٢: كلُّ سيارةٍ تُقرأ بنوعها من ظلّها وحده** — الطولُ والارتفاعُ والخلوصُ وشكلُ مؤخّرة السقف تفترق:
    # برق قصيرٌ بباب واحدٍ ومؤخّرةٍ قائمة · سحاب مرفوعٌ بسقفٍ ينحدر إلى الخلف · سراب طويلٌ واطئٌ بسقفٍ مستوٍ حتى آخره وثلاث نوافذ · جبل عالٍ صندوقيّ
    # **برق هاتشباك رياضيّة** (قرارُ المالك ١٦/١٢): منخفضةٌ عريضةُ الوقفة، زجاجٌ أماميٌّ مائل، سقفٌ ينحدر إلى جناحٍ خلفيّ،
    # وكتفٌ حادٌّ يلتقط الضوءَ خطّاً — لا عائليّةٌ قائمةُ المؤخّرة
    "hatch": variant(
        SEDAN, L=4.08, W=1.85, wb=2.62, R=0.35, front_overhang=0.80,
        # خطُّ الخصر يرتفع إلى الخلف (إسفين)، والسقفُ أخفضُ وأقصر بزجاجٍ أماميٍّ مائلٍ جدّاً ودعامةٍ خلفيّةٍ عريضة — نوافذُ نحيفةٌ رياضيّة
        top=[(0, 0.70), (0.01, 0.86), (0.04, 0.935), (0.15, 0.96), (0.3, 0.955), (0.5, 0.935), (0.66, 0.915), (0.78, 0.87), (0.9, 0.80),
             (0.97, 0.72), (1.0, 0.54)],
        bottom=[(0, 0.38), (0.015, 0.28), (0.05, 0.20), (0.14, 0.15), (0.86, 0.145), (0.94, 0.19), (0.985, 0.27), (1.0, 0.37)],
        roof=[(0.03, 0.937), (0.08, 1.08), (0.15, 1.21), (0.24, 1.285), (0.36, 1.30), (0.46, 1.27), (0.56, 1.14), (0.66, 0.915)],
        roof_flat=(0.24, 0.40), b_pillar=None, c_pillar=(0.03, 0.26), seams=[0.45, -0.85], seam_z=(0.23, 0.93), belt_handle=0.87,
        crease=0.03, crease_s=0.40, tumble=0.16, cabin_top=0.70, p_front=2.5, roof_spoiler=True, skirt=True,
    ),
    # **سيارةُ المؤسِّس هيكلٌ خاصٌّ بها** (قرارُ المالك ١٦/١٢): لا تشبه صقر ولا غيرها — محرّكٌ في الوسط ومقصورةٌ متقدّمة،
    # مقدّمةٌ واطئةٌ وأكتافٌ خلفيّةٌ مرتفعة، أعرضُ سيارةٍ في المجموعة وأخفضُها، مدخلُ هواءٍ جانبيّ، وجناحٌ خلفيٌّ على دعامتين
    "hyper": variant(
        SEDAN, L=4.62, W=2.04, wb=2.72, R=0.37, front_overhang=1.0,
        top=[(0, 0.80), (0.015, 0.94), (0.05, 1.00), (0.12, 1.02), (0.25, 1.00), (0.36, 0.95), (0.5, 0.90), (0.62, 0.87),
             (0.74, 0.855), (0.82, 0.845), (0.9, 0.79), (0.96, 0.69), (1.0, 0.50)],
        bottom=[(0, 0.40), (0.02, 0.28), (0.07, 0.19), (0.17, 0.125), (0.83, 0.12), (0.93, 0.16), (0.985, 0.24), (1.0, 0.34)],
        roof=[(0.30, 0.977), (0.36, 1.06), (0.44, 1.13), (0.52, 1.16), (0.60, 1.13), (0.68, 1.03), (0.76, 0.853)],
        roof_flat=(0.47, 0.56), b_pillar=None, c_pillar=(0.30, 0.40), seams=[1.0, -0.15], seam_z=(0.20, 0.86), belt_handle=0.76,
        tumble=0.22, cabin_top=0.55, p_front=2.2, p_rear=3.0, n_up=6.5, crease=0.02, intake=True, wing=True,
    ),
    "crossover": variant(
        SEDAN, L=4.45, W=1.88, wb=2.70, R=0.385, front_overhang=0.88,
        top=[(0, 0.88), (0.02, 1.0), (0.06, 1.05), (0.2, 1.07), (0.5, 1.06), (0.7, 1.04), (0.8, 1.0), (0.9, 0.94), (0.965, 0.86), (1.0, 0.70)],
        bottom=[(0, 0.56), (0.02, 0.44), (0.07, 0.34), (0.15, 0.29), (0.85, 0.285), (0.93, 0.33), (0.985, 0.42), (1.0, 0.54)],
        roof=[(0.07, 1.06), (0.14, 1.30), (0.24, 1.47), (0.36, 1.56), (0.5, 1.58), (0.6, 1.49), (0.715, 1.06)],
        roof_flat=(0.32, 0.56), b_pillar=0.47, c_pillar=(0.07, 0.2), seams=[0.5, -0.48], seam_z=(0.38, 1.04), belt_handle=0.98,
        clad_z=0.40, clad_arch=0.46, tumble=0.13, lip_black=True,
    ),
    "suv": variant(
        SEDAN, L=4.90, W=1.98, wb=2.92, R=0.415, front_overhang=0.90,
        top=[(0, 1.0), (0.01, 1.13), (0.03, 1.19), (0.2, 1.21), (0.5, 1.21), (0.72, 1.20), (0.85, 1.17), (0.93, 1.12), (0.975, 1.05), (1.0, 0.90)],
        bottom=[(0, 0.62), (0.02, 0.48), (0.06, 0.38), (0.13, 0.33), (0.87, 0.33), (0.94, 0.38), (0.985, 0.48), (1.0, 0.60)],
        roof=[(0.004, 1.21), (0.012, 1.70), (0.03, 1.86), (0.1, 1.89), (0.6, 1.89), (0.665, 1.76), (0.735, 1.21)],
        roof_flat=(0.05, 0.62), b_pillar=0.46, c_pillar=(0.004, 0.06), seams=[0.62, -0.38], seam_z=(0.42, 1.18), belt_handle=1.12,
        clad_z=0.45, clad_arch=0.52, tumble=0.06, n_up=10.0, p_front=4.5, p_rear=5.0, tire_h=0.13, cabin_top=0.86,
        grille_z=0.62, diff_z=0.55, rails=True, lip_black=True, lip=0.034,
    ),
    "wagon": variant(
        SEDAN, L=4.98, W=1.86, wb=2.95, R=0.355, front_overhang=0.92,
        top=[(0, 0.76), (0.02, 0.90), (0.06, 0.95), (0.2, 0.965), (0.5, 0.955), (0.7, 0.94), (0.8, 0.90), (0.9, 0.84), (0.965, 0.76), (1.0, 0.58)],
        bottom=[(0, 0.40), (0.01, 0.31), (0.05, 0.25), (0.15, 0.17), (0.85, 0.165), (0.95, 0.22), (0.99, 0.28), (1.0, 0.35)],
        roof=[(0.01, 0.96), (0.03, 1.26), (0.07, 1.39), (0.15, 1.42), (0.55, 1.425), (0.64, 1.31), (0.73, 0.95)],
        roof_flat=(0.08, 0.6), b_pillar=[0.52, 0.29], c_pillar=(0.01, 0.09), seams=[0.57, -0.46, -1.38], rails=True,
    ),
    "coupe": variant(
        SEDAN, L=4.62, W=1.90, wb=2.72, R=0.36, front_overhang=0.98,
        top=[(0, 0.66), (0.02, 0.86), (0.06, 0.94), (0.15, 0.97), (0.3, 0.97), (0.5, 0.95), (0.7, 0.92), (0.8, 0.88), (0.9, 0.81), (0.965, 0.72), (1.0, 0.54)],
        bottom=[(0, 0.46), (0.02, 0.32), (0.07, 0.24), (0.17, 0.17), (0.83, 0.165), (0.93, 0.21), (0.985, 0.30), (1.0, 0.42)],
        roof=[(0.12, 0.97), (0.22, 1.15), (0.32, 1.29), (0.43, 1.335), (0.52, 1.32), (0.6, 1.2), (0.69, 0.93)],
        roof_flat=(0.38, 0.52), b_pillar=None, c_pillar=(0.12, 0.27), seams=[0.42, -0.72], seam_z=(0.25, 0.94), belt_handle=0.86,
        tumble=0.14, cabin_top=0.66,
    ),
    "gt": variant(
        SEDAN, L=4.70, W=1.97, wb=2.70, R=0.365, front_overhang=1.0,
        top=[(0, 0.68), (0.02, 0.86), (0.07, 0.93), (0.2, 0.95), (0.35, 0.94), (0.55, 0.88), (0.7, 0.84), (0.8, 0.79), (0.9, 0.72), (0.965, 0.64), (1.0, 0.48)],
        bottom=[(0, 0.44), (0.02, 0.31), (0.07, 0.22), (0.17, 0.15), (0.83, 0.145), (0.93, 0.19), (0.985, 0.27), (1.0, 0.38)],
        roof=[(0.07, 0.95), (0.18, 1.06), (0.3, 1.18), (0.42, 1.245), (0.5, 1.235), (0.58, 1.13), (0.66, 0.86)],
        roof_flat=(0.4, 0.5), b_pillar=None, c_pillar=(0.07, 0.3), seams=[0.25, -0.9], seam_z=(0.23, 0.88), belt_handle=0.80,
        tumble=0.18, cabin_top=0.62, p_front=2.4,
    ),
    # **وقار ليست أفق بالفضّيّ** (مراجعةُ المالك): ليموزين بقاعدةٍ طويلةٍ جدّاً، وغطاءِ محرّكٍ طويلٍ وواجهةٍ قائمةٍ بفتحةٍ لامعة،
    # وستِّ نوافذَ بدعامةٍ خلفيّةٍ عريضةٍ رسميّة — والأفقُ سيدانٌ عاديٌّ بأربع
    "limo": variant(
        SEDAN, L=5.34, W=1.95, wb=3.32, R=0.385, front_overhang=0.92,
        top=[(0, 0.72), (0.02, 0.92), (0.06, 1.02), (0.15, 1.06), (0.3, 1.065), (0.5, 1.06), (0.7, 1.055), (0.8, 1.045), (0.9, 1.01), (0.965, 0.95), (1.0, 0.80)],
        bottom=[(0, 0.50), (0.02, 0.36), (0.07, 0.27), (0.17, 0.21), (0.83, 0.205), (0.93, 0.25), (0.985, 0.34), (1.0, 0.48)],
        roof=[(0.17, 1.06), (0.22, 1.31), (0.29, 1.51), (0.36, 1.565), (0.56, 1.56), (0.615, 1.43), (0.67, 1.06)],
        roof_flat=(0.34, 0.57), b_pillar=[0.47, 0.33], c_pillar=(0.17, 0.30), seams=[0.58, -0.36, -1.40], seam_z=(0.28, 1.04), belt_handle=0.97,
        tumble=0.07, p_front=4.0, grille=True,
    ),
    "coupesuv": variant(
        SEDAN, L=4.85, W=1.95, wb=2.90, R=0.39, front_overhang=0.95,
        top=[(0, 0.88), (0.02, 1.0), (0.06, 1.05), (0.2, 1.07), (0.5, 1.07), (0.7, 1.05), (0.8, 1.02), (0.9, 0.96), (0.965, 0.88), (1.0, 0.70)],
        bottom=[(0, 0.54), (0.02, 0.41), (0.07, 0.32), (0.15, 0.26), (0.85, 0.255), (0.93, 0.30), (0.985, 0.39), (1.0, 0.51)],
        roof=[(0.05, 1.07), (0.13, 1.30), (0.24, 1.50), (0.36, 1.60), (0.52, 1.60), (0.62, 1.48), (0.725, 1.05)],
        roof_flat=(0.34, 0.55), b_pillar=0.48, c_pillar=(0.05, 0.25), seams=[0.56, -0.44], seam_z=(0.35, 1.06), belt_handle=1.0,
        clad_z=0.34, clad_arch=0.44, tumble=0.14, cabin_top=0.68,
    ),
}

#: سياراتُ المجموعة — المفتاحُ، الاسم، الفئة، الهيكل، اللون، السقف، الحافّة، الكروم، لونُ الملقط
COLLECTION = [
    ("c26-rare-ofoq", "أفق", "rare", "sedan", "#2F6FB5", "paint", "silver", 5, "single", "#38BDF8"),
    ("c26-rare-sahab", "سحاب", "rare", "crossover", "#D9DEE3", "black", "graphite", 6, "single", "#38BDF8"),
    ("c26-rare-barq", "برق", "rare", "hatch", "#C8372D", "black", "silver", 5, "split", "#38BDF8"),
    ("c26-excellent-layl", "ليل", "excellent", "coupe", "#1B1F2A", "paint", "graphite", 10, "split", "#A78BFA"),
    ("c26-excellent-sarab", "سراب", "excellent", "wagon", "#5E6B57", "glass", "silver", 7, "single", "#A78BFA"),
    ("c26-excellent-jabal", "جبل", "excellent", "suv", "#3B3F45", "black", "graphite", 10, "split", "#A78BFA"),
    ("c26-golden-saqr", "صقر", "golden", "gt", "#E8A317", "black", "polished", 12, "split", "#F2C14E"),
    ("c26-golden-waqar", "وقار", "golden", "limo", "#ECE7DC", "glass", "polished", 14, "single", "#F2C14E"),
    ("c26-golden-najm", "نجم", "golden", "coupesuv", "#7A1F2B", "black", "gold", 10, "split", "#F2C14E"),
]

#: سيارةُ المؤسِّس — هيكلٌ واحدٌ بألوانٍ يختار منها المؤسِّس، ورقمُه يكتبه التطبيقُ على الباب
FOUNDER_COLORS = [
    ("orange", "برتقاليّ TAXO", "#F05A28"),
    ("black", "أسود ليليّ", "#15171C"),
    ("white", "أبيض لؤلؤيّ", "#EEF0F2"),
    ("silver", "فضّيّ", "#A9B0B8"),
    ("blue", "أزرق عميق", "#1F3F7A"),
    ("green", "أخضر زمرّديّ", "#1E5E4A"),
]

RIM = {
    "silver": ((0.80, 0.81, 0.83), 0.16),
    "graphite": ((0.10, 0.105, 0.11), 0.22),
    "gold": ((0.78, 0.58, 0.26), 0.18),
    "polished": ((0.94, 0.94, 0.95), 0.05),
}

#: **الفئةُ تُرى في السيارة نفسِها لا في لونها** (مراجعةُ المالك ١٦/١٢) — نادرة: بسيطةٌ بلا كروم وضوءٌ قصير؛ ممتازة: كرومُ النوافذ
#: وشريطُ ضوءٍ كامل؛ ذهبيّة: عجلاتٌ أكبر، أعرضُ وأخفض، طلاءٌ أعمق، عتبةٌ لامعة، ضوءٌ مزدوج، ومكابحُ ظاهرة
TIERS = {
    "rare": dict(chrome=False, light=0.30, dR=0.0, dW=0.0, sill=False, drl=False, metallic=0.45, rough=0.32),
    "excellent": dict(chrome=True, light=0.42, dR=0.012, dW=0.0, sill=False, drl=False, metallic=0.6, rough=0.22),
    "golden": dict(chrome=True, light=0.45, dR=0.028, dW=0.035, sill=True, drl=True, metallic=0.75, rough=0.14),
}


def build(shape, color_hex, roof, rim_style, spokes, spoke_style, caliper_hex, chrome=True, accent=None, tier=None):
    cfg = dict(SHAPES[shape])
    td = TIERS.get(tier) if tier else None
    if td:
        chrome = td["chrome"]
        cfg["R"] = cfg["R"] + td["dR"]
        cfg["W"] = cfg["W"] + td["dW"]
        cfg["arch_gap"] = 0.028
        cfg["lights_clear"] = True
        if td["dR"] >= 0.02:
            cfg["tire_h"] = cfg.get("tire_h", 0.105) - 0.012  # إطارٌ أنحفُ وحافّةٌ أكبر
    cfg["spokes"], cfg["spoke_style"], cfg["chrome"] = spokes, spoke_style, chrome
    car = Car(cfg)
    if td:
        # **القوسُ لا يقطع الغطاء**: في الجسم الواطئ (صقر وسيارةُ المؤسِّس) كانت العجلةُ الأكبرُ تشقّ الغطاءَ فتُرى فجوةً من فوق
        roof_room = min(car.zt(car.u(car.x_front_axle)), car.zt(car.u(car.x_rear_axle))) - cfg["arch_gap"] - 0.07
        if 2 * cfg["R"] > roof_room:
            cfg["R"] = roof_room / 2
            car = Car(cfg)
    cfg["axles"] = [car.x_front_axle, car.x_rear_axle]
    cfg["x_front"], cfg["x_rear"] = car.L / 2, -car.L / 2
    color = hex2lin(color_hex)
    paint = paint_material("paint", color, cfg, **({"metallic": td["metallic"], "rough": td["rough"]} if td else {}))
    black = mat("black", (0.012, 0.012, 0.014), rough=0.3, clearcoat=0.6)
    glass = mat("glass", (0.004, 0.005, 0.007), rough=0.13, spec=0.34, clearcoat=0.0)
    chrome_m = mat("chrome", (0.92, 0.92, 0.93), metallic=1.0, rough=0.07)
    rubber = mat("rubber", (0.022, 0.022, 0.024), rough=0.78)
    dark = mat("rimdark", (0.03, 0.03, 0.032), metallic=0.6, rough=0.35)
    disc = mat("disc", (0.35, 0.35, 0.36), metallic=1.0, rough=0.45)
    rc, rrough = RIM[rim_style]
    rim = mat("rim", rc, metallic=1.0, rough=rrough)
    cal = mat("caliper", hex2lin(caliper_hex), rough=0.3, clearcoat=0.8)
    head = mat("head", (0.9, 0.92, 0.95), rough=0.1, emit=(1.0, 0.98, 0.94), emit_strength=6.0)
    tail = mat("tail", (0.5, 0.02, 0.02), rough=0.15, emit=(1.0, 0.05, 0.03), emit_strength=4.0)
    roofm = {"paint": paint, "black": black, "glass": glass}[roof]
    accent_m = mat("accent", hex2lin(accent), rough=0.25, clearcoat=1.0) if accent else None
    car.body(paint, black)
    car.cabin(glass, roofm, paint, black, chrome_m)
    for x in (car.x_front_axle, car.x_rear_axle):
        for side in (1, -1):
            for p in car.wheel(x, side, rim, rubber, dark, disc, cal, chrome_m):
                p["wheel"] = True
    if not td:
        # «سيارتك» وما يُبنى بلا فئة: كما كان حرفاً (المالكُ أبقاها)
        zf = car.zt(0.975) - 0.06
        car.strip("headlight", zf, car.W * 0.38, 0.03, head, front=True)
        zr = car.zt(0.02) - 0.08 if car.zt(0.02) - car.zb(0.02) > 0.25 else car.zt(0.03) - 0.05
        car.strip("taillight", zr, car.W * 0.42, 0.035, tail, front=False)
        if accent_m:
            car.strip("accentbar", zf - 0.035, car.W * 0.36, 0.012, accent_m, front=True)
        car.mirrors(accent_m or paint, black)
        car.handles(chrome_m if chrome else black)
        return car, cfg
    car.arch_lips(black if cfg.get("lip_black") else paint)
    zf = car.zt(0.975) - 0.06
    car.strip("headlight", zf, car.W * td["light"], 0.03, head, front=True)
    zr = car.zt(0.02) - 0.08 if car.zt(0.02) - car.zb(0.02) > 0.25 else car.zt(0.03) - 0.05
    car.strip("taillight", zr, car.W * (td["light"] + 0.04), 0.035, tail, front=False)
    if td["drl"]:
        car.strip("drl", zf - 0.05, car.W * 0.40, 0.010, head, front=True)
        car.strip("tail2", zr - 0.05, car.W * 0.44, 0.010, tail, front=False)
    if td["sill"]:
        car.sill(chrome_m)
    if cfg.get("grille"):
        car.grille(chrome_m, black)
    if cfg.get("rails"):
        car.roof_rails(chrome_m if td["chrome"] else black)
    if cfg.get("spoiler"):
        car.spoiler(paint)
    if cfg.get("roof_spoiler"):
        car.roof_spoiler(black)
    if cfg.get("skirt") and not td["sill"]:
        car.sill(black)  # **تنّورةٌ جانبيّةٌ سوداء** — تُخفض الجسمَ بصريّاً (برق)
    if cfg.get("intake"):
        car.side_intake(black)
    if cfg.get("wing"):
        car.wing(black, chrome_m)
    car.map_lights(head, tail)
    car.mirrors(accent_m or paint, black)
    car.handles(chrome_m if chrome else black)
    return car, cfg


def lights_day():
    world(0.75, "studio.exr")
    area("key", (0, 0, 6), (0, 0, 0), 7, 700)
    area("fill", (1.5, 8, 4.5), (math.radians(-55), 0, math.radians(10)), 3, 220)
    area("rim", (-5, -4, 3), (math.radians(60), 0, math.radians(-130)), 4, 300)


def lights_night():
    world(0.22, "night.exr", tint=(0.75, 0.82, 1.0))
    area("key", (0, 0, 6), (0, 0, 0), 7, 260, (0.8, 0.86, 1.0))
    area("fill", (0, 7, 2.5), (math.radians(-70), 0, 0), 6, 140, (0.85, 0.9, 1.0))
    area("warm", (6, 3, 1.5), (math.radians(-80), 0, math.radians(60)), 3, 120, (1.0, 0.75, 0.5))


def render_side(car, path):
    sc = bpy.context.scene
    sc.render.resolution_x, sc.render.resolution_y = 1280, 800
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    bpy.context.collection.objects.link(cam)
    cam.data.type = "ORTHO"
    # **مقاسٌ واحدٌ لكلِّ السيارات في المتجر** (مراجعةُ المالك ١٦/١٢): كان كلٌّ يُكبَّر إلى عرض الصورة فتتساوى الأطوالُ —
    # والهاتشباكُ القصيرُ يُعرف بقِصَره
    cam.data.ortho_scale = 5.75
    h = cam.data.ortho_scale * 800 / 1280
    cam.location = (0, 20, 0.25 * h + 0.03)
    look(cam, (0, 0, 0.25 * h + 0.03))
    sc.camera = cam
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(cam)


def render_top(car, path, gr):
    sc = bpy.context.scene
    sc.render.resolution_x = sc.render.resolution_y = 512
    gr.hide_render = True
    # لوحةُ الإضاءة فوق السيارة تنعكس كمرآةٍ في السقف والزجاج حين يُنظر من فوق — فتُطفأ هنا ويضيء الجانبان والسماء
    key = bpy.data.objects.get("key")
    if key:
        key.hide_render = True
    # ومن فوق تعكس السماءُ الزجاجَ أبيضَ فيختفي — فالزجاجُ هنا داكنٌ بلا انعكاس مدينة، لتُقرأ السيارةُ صغيرةً على الخريطة
    pick = sc.world.node_tree.nodes.get("pick")
    links = [l for l in sc.world.node_tree.links if l.to_node == pick and l.to_socket == pick.inputs[0]] if pick else []
    for l in links:
        sc.world.node_tree.links.remove(l)
    if pick:
        pick.inputs[0].default_value = 0.0
    g = bpy.data.materials.get("glass")
    if g:
        g.node_tree.nodes["Principled BSDF"].inputs["Specular"].default_value = 0.06
    # **مراجعةُ المالك ١٦/١٢: «كتلةٌ داكنةٌ تقطعها أشرطةٌ سوداء»** — فالزجاجُ من فوق رماديٌّ مزرقٌّ فاتحٌ يُقرأ نوافذ،
    # والسقفُ الأسودُ رماديٌّ داكنٌ يفترق عنه، والعجلاتُ تحت الجسم لا تبرز عن جانبيه، والسيارةُ تملأ إطارَها
    if g:
        b = g.node_tree.nodes["Principled BSDF"]
        # **قرارُ المالك ١٦/١٢: زجاجٌ أوضح ولمعانٌ للسقف** — زجاجٌ أزرقُ رماديٌّ يلتقط بريقَ ضوءٍ مائلٍ واحد (لا مرآةَ مصباحٍ فوقه)
        b.inputs["Base Color"].default_value = (0.14, 0.20, 0.28, 1)
        b.inputs["Roughness"].default_value = 0.16
        b.inputs["Specular"].default_value = 0.30
    sheen = area("sheen", (-2.6, 1.2, 7.5), (math.radians(-12), math.radians(-24), 0), 5, 520)
    blk = bpy.data.materials.get("black")
    if blk:
        blk.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.05, 0.052, 0.058, 1)
    for ob in bpy.context.scene.objects:
        # العجلاتُ وبطانةُ الأقواس وأقراصُها وحافّاتُها: تحت الجسم أو على جانبه — من فوق تبرز أشرطةً سوداءَ عن الهيكل
        if ob.get("wheel") or ob.name.startswith(("liner", "Cylinder", "lip")):
            ob.hide_render = True
        if ob.get("maplight"):
            ob.hide_render = False
    sc.world.node_tree.nodes["Background"].inputs[1].default_value = 1.25
    cam = bpy.data.objects.new("camt", bpy.data.cameras.new("camt"))
    bpy.context.collection.objects.link(cam)
    cam.data.type = "ORTHO"
    # **السيارةُ تملأ إطارَها**: العلامةُ مربّعٌ ٣٤–٤١ بكسلاً، فكانت السيارةُ في إطار ٥٫٧٥ م ٢٨ بكسلاً طولاً و١١ عرضاً
    # ومن ١٦/١٢ هامشٌ حولها للظلّ الناعم الذي يرسمه `finish.py` (والعلامةُ كبرت إلى ٤٤ بكسلاً فبقي طولُ السيارة كما كان وأكثر)
    cam.data.ortho_scale = car.L * 1.22
    cam.location = (0, 0, 20)
    cam.rotation_euler = (0, 0, math.radians(-90))
    sc.camera = cam
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(cam)
    bpy.data.objects.remove(sheen)
    gr.hide_render = False
    if key:
        key.hide_render = False


def render_34(car, path):
    sc = bpy.context.scene
    sc.render.resolution_x, sc.render.resolution_y = 1280, 800
    cam = bpy.data.objects.new("cam34", bpy.data.cameras.new("cam34"))
    bpy.context.collection.objects.link(cam)
    cam.data.lens = 58
    cam.location = (6.6, 7.4, 2.35)
    look(cam, (0.25, 0, 0.62))
    sc.camera = cam
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(cam)


def paint_mask_pass():
    """قناعُ الطلاء: الطلاءُ أبيضُ صرف، وكلُّ ما عداه شفّاف — ليتلوّن بلون مركبة الكابتن (`mix-blend-mode: multiply`)."""
    white = bpy.data.materials.new("maskwhite")
    white.use_nodes = True
    nt = white.node_tree
    nt.nodes.clear()
    e = nt.nodes.new("ShaderNodeEmission")
    e.inputs[0].default_value = (1, 1, 1, 1)
    o = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(e.outputs[0], o.inputs[0])
    hold = bpy.data.materials.new("hold")
    hold.use_nodes = True
    nt = hold.node_tree
    nt.nodes.clear()
    h = nt.nodes.new("ShaderNodeHoldout")
    o = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(h.outputs[0], o.inputs[0])
    for ob in bpy.context.scene.objects:
        if ob.type != "MESH":
            continue
        if ob.is_shadow_catcher:
            ob.hide_render = True
            continue
        for slot in ob.material_slots:
            slot.material = white if (slot.material and slot.material.get("is_paint")) else hold
    sc = bpy.context.scene
    sc.view_settings.view_transform = "Standard"
    sc.view_settings.look = "None"
    sc.world.node_tree.nodes["Background"].inputs[1].default_value = 0.0
    sc.cycles.samples = 32


def main():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    out = argv[0] if argv else os.path.join(os.getcwd(), "out")
    only = set(argv[1:])
    os.makedirs(out, exist_ok=True)
    jobs = []
    for key, _name, tier, shape, color, roof, rimst, spokes, style, cal in COLLECTION:
        jobs.append((key, shape, color, roof, rimst, spokes, style, cal, None, tier))
    for ck, _cn, chex in FOUNDER_COLORS:
        jobs.append((f"c26-founder-{ck}", "hyper", chex, "black", "graphite" if ck != "black" else "gold", 10, "split", "#F05A28", None, "golden"))
    for key, shape, color, roof, rimst, spokes, style, cal, accent, tier in jobs:
        if only and key not in only:
            continue
        reset_scene()
        lights_day()
        gr = ground()
        car, _ = build(shape, color, roof, rimst, spokes, style, cal, accent=accent, tier=tier)
        render_side(car, os.path.join(out, f"{key}-store.png"))
        render_top(car, os.path.join(out, f"{key}-map.png"), gr)
    if "mine" in only:  # «سيارتك» لا تُعاد إلا بطلبها صراحةً (المالكُ أبقاها كما هي ١٦/١٢)
        for night in (False, True):
            reset_scene()
            lights_night() if night else lights_day()
            ground()
            car, _ = build("sedan", "#E9EBEE", "black", "graphite", 10, "split", "#F05A28", accent="#F05A28")
            if night:
                bpy.data.materials["head"].node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = 14.0
            render_34(car, os.path.join(out, f"mine-34-{'night' if night else 'day'}.png"))
            if not night:
                paint_mask_pass()
                render_34(car, os.path.join(out, "mine-paint.png"))


main()
