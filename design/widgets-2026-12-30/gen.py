"""لوحةُ ودجات TAXO (أمرُ المالك ٣٠/١٢/٢٠٢٦) — يولّد ملفّات اللوحة الثابتة من دوالّ الودجات. الفكرة: «سيارتك على الطريق»."""
import json
import os
import sys

ROOT = os.path.dirname(os.path.abspath(__file__)) + "/out/project"
os.makedirs(ROOT, exist_ok=True)
B = json.load(open(os.path.dirname(os.path.abspath(__file__)) + "/blobs.json", encoding="utf-8"))

INK = "#14161A"
LIGHT = dict(name="light", card="#FFFFFF", sunk="#EEF0F4", line="#DDE1E8", tx=INK, mu="#5B616B", ac="#F05A28", act="#B8400F", on=INK, h=("#FF9A5C", "#F05A28", "#D9440F"), oh=INK,
             cap="#14161A", capt="#FFFFFF", chip="rgba(20,22,26,.13)", good="#186F4A", goodbg="#DCEEE4", dot="#1E9E63", road="#2A2E37", wall="linear-gradient(165deg,#DCE6EE 0%,#EFE7DC 55%,#E6D3C2 100%)", lab=INK, car="sedan", capi="#FF7A45", warn="#8A5700", warnbg="#FBEFD9")
DARK = dict(name="dark", card="#181B21", sunk="#252A33", line="#2F343E", tx="#F3F4F6", mu="#A9B0BB", ac="#FF6A33", act="#FF8A5C", on=INK, h=("#A8461A", "#84300F", "#521C07"), oh="#FFF3EA",
            cap="#0E0F12", capt="#FFFFFF", chip="rgba(0,0,0,.28)", good="#57D095", goodbg="#1F3A2C", dot="#2BD07F", road="#0B0C0F", wall="linear-gradient(165deg,#1B2430 0%,#141519 55%,#2A1A12 100%)", lab="#F3F4F6", car="sedan", capi="#FF7A45", warn="#F0B95A", warnbg="#3A2E18")
WOMEN = {**LIGHT, "name": "women", "ac": "#9C2C6E", "act": "#9C2C6E", "on": "#FFFFFF", "h": ("#B5478A", "#9C2C6E", "#741B50"), "oh": "#FFFFFF", "chip": "rgba(20,22,26,.26)", "wall": "linear-gradient(165deg,#F3E3EE 0%,#EFE7EC 50%,#E3C9DA 100%)", "car": "women", "capi": "#F08CC0"}
WOMEND = {**DARK, "name": "womendark", "ac": "#F08CC0", "act": "#F08CC0", "h": ("#7D2C5C", "#5C1D43", "#360F27"), "oh": "#FFECF6", "wall": "linear-gradient(165deg,#241828 0%,#151318 55%,#321528 100%)", "car": "women", "capi": "#F08CC0"}

NUM = "font-family:Unbounded,'Readex Pro',sans-serif;font-weight:700;unicode-bidi:isolate"


def ic(d, c, s=22, w=2.1, fill="none"):
    return f'<svg width="{s}" height="{s}" viewBox="0 0 24 24" fill="{fill}" stroke="{c}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none;display:block">{d}</svg>'


I = dict(
    home='<path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z"/>', work='<rect x="3" y="8" width="18" height="12" rx="2.5"/><path d="M9 8V6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18"/>',
    last='<path d="M4 12a8 8 0 1 0 2.6-5.9L4 8.5M4 4v4.500h4.500M12 8v4.500l3 1.800"/>', search='<circle cx="11" cy="11" r="6.500"/><path d="M16 16l4.500 4.500"/>', go='<path d="M20 12H4M10 5.500L3.500 12l6.500 6.500"/>',
    pin='<path d="M12 21s7-6.200 7-11.500A7 7 0 0 0 5 9.500C5 14.800 12 21 12 21z"/><circle cx="12" cy="9.500" r="2.600"/>', cal='<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M8.500 3v4M15.500 3v4"/>',
    power='<path d="M12 3.500v8M6.300 6.800a8 8 0 1 0 11.400 0"/>', eye='<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="3"/>', eyeoff='<path d="M4 4l16 16M9.900 5.800A9.700 9.700 0 0 1 12 5.500c6 0 9.500 6.500 9.500 6.500a17 17 0 0 1-3 3.700M6.200 7.800A16.400 16.400 0 0 0 2.500 12S6 18.500 12 18.500c1.500 0 2.800-.4 4-1"/>',
    nav='<path d="M12 3l7.500 17-7.500-4-7.500 4z"/>', ticket='<path d="M4 7h16v3.500a1.800 1.800 0 0 0 0 3.500V17H4v-3a1.800 1.800 0 0 0 0-3.500z"/><path d="M14 7.500v9" stroke-dasharray="1.500 2.500"/>', off='<path d="M3 3l18 18M8.500 15.500a5 5 0 0 1 5.500-1M5.500 12a9.500 9.500 0 0 1 4-2.400M2.500 8.500A14 14 0 0 1 6 6.300M12 5a14 14 0 0 1 9.500 3.500M15.500 10.300A9.500 9.500 0 0 1 18.500 12"/><circle cx="12" cy="19" r=".8"/>',
    user='<circle cx="12" cy="8" r="4"/><path d="M4.500 20.500a7.500 7.500 0 0 1 15 0"/>', flame='<path d="M12 21c4 0 6.500-2.600 6.500-6 0-4.500-4-6-4.500-11-3.500 2-5 5-4.500 8-1-.5-1.700-1.500-2-2.700C6 11 5.500 13 5.500 15c0 3.400 2.500 6 6.500 6z"/>', check='<path d="M5 12.500l4.500 4.500L19 7.500"/>', bell='<path d="M6 16V11a6 6 0 0 1 12 0v5l1.500 2h-15zM10 20.500h4"/>',
)


def t(txt, size, color, weight=600, extra="", num=False, tag="div"):
    f = NUM if num else f"font-weight:{weight}"
    return f'<{tag} style="font-size:{size}px;line-height:1.35;color:{color};{f};{extra}">{txt}</{tag}>'


def box(w, h, T, body, bg=None, pad="14px 16px", extra="", label=""):
    bg = bg or T["card"]
    shadow = "0 8px 22px rgba(20,22,26,.14)" if T["name"] in ("light", "women") else "0 8px 24px rgba(0,0,0,.45)"
    lab = f' aria-label="{label}"' if label else ""
    return f'<section{lab} style="width:{w}px;height:{h}px;box-sizing:border-box;border-radius:30px;background:{bg};padding:{pad};box-shadow:{shadow};position:relative;overflow:hidden;display:flex;flex-direction:column;{extra}">{body}</section>'


def brand(T):
    a, b, c = T["h"]
    return f"linear-gradient(200deg,{a} 0%,{b} 48%,{c} 100%)"


def wm(c, x, s=17):
    """TAXO بحرف X بخطّين كما في التطبيق"""
    k = s / 17
    return (f'<div role="img" aria-label="TAXO" style="display:flex;align-items:center;gap:{1.5*k:.1f}px;direction:ltr;{NUM};font-weight:800;font-size:{s}px;line-height:1;color:{c}">TA'
            f'<svg width="{16*k:.0f}" height="{13*k:.0f}" viewBox="0 0 16 13" aria-hidden="true"><path d="M2.500 2L13.500 11" stroke="{x}" stroke-width="3.800" stroke-linecap="round"/><path d="M13.500 2L2.500 11" stroke="{c}" stroke-width="3.800" stroke-linecap="round"/></svg>O</div>')


def car(T, w):
    src, ratio = (B["women"], .625) if T["car"] == "women" else (B["sedan"], .35)
    return f'<img src="{src}" alt="" style="width:{w}px;height:auto;display:block">', w * ratio


def road(T, w, pct, cw=66, end="pin", dark=None, dash=None, up=True):
    """الطريق: من اليمين إلى اليسار؛ `pct` كم قُطع. السيّارةُ فوقه، والهدفُ في آخره."""
    r = dark or T["road"]
    cwid = cw * (.86 if T["car"] == "women" else 1)
    img, ih = car(T, cwid)
    x = (w - cw - 30) * pct / 100
    ends = {"pin": ic(I["pin"], T["ac"], 24, 2.4), "gift": f'<img src="{B["gift"]}" alt="" style="width:34px;height:34px;display:block">', "flag": ic('<path d="M6 21V4M6 5h11l-2.500 4L17 13H6"/>', T["ac"], 24, 2.4), "none": ""}[end]
    drop = 6 if T["car"] == "women" else 1
    return (f'<div aria-hidden="true" style="position:relative;width:{w}px;height:44px;flex:none">'
            f'<div style="position:absolute;right:0;left:0;bottom:3px;height:13px;border-radius:7px;background:{r}"></div>'
            f'<div style="position:absolute;right:8px;left:8px;bottom:8.500px;height:0;border-top:2px dashed rgba(255,255,255,.55)"></div>'
            f'<div style="position:absolute;right:0;bottom:3px;width:{x + cw * .5 + 6:.0f}px;height:13px;border-radius:7px;background:{T["ac"]}"></div>'
            f'<div style="position:absolute;right:{x + 4:.0f}px;bottom:{8 - drop}px">{img}</div>'
            f'<div style="position:absolute;left:0;bottom:{14 if end != "gift" else 10}px">{ends}</div></div>')


def pill(txt, bg, fg, icon="", h=44, extra="", size=15, tag="button"):
    return f'<{tag} type="button" style="height:{h}px;border:0;border-radius:{h // 2}px;background:{bg};color:{fg};font:600 {size}px/1.2 \'Readex Pro\',sans-serif;display:flex;align-items:center;justify-content:center;gap:8px;padding:0 14px;white-space:nowrap;{extra}">{icon}{txt}</{tag}>'


def rnd(icon, bg, label, s=48):
    return f'<button type="button" aria-label="{label}" style="width:{s}px;height:{s}px;flex:none;border:0;border-radius:50%;background:{bg};display:grid;place-items:center;padding:0">{icon}</button>'


def chip(txt, bg, fg, dot=None, size=13):
    d = f'<span style="width:8px;height:8px;border-radius:50%;background:{dot};flex:none"></span>' if dot else ""
    return f'<span style="display:inline-flex;align-items:center;gap:6px;background:{bg};color:{fg};border-radius:13px;padding:4px 10px;font-size:{size}px;line-height:1.35;font-weight:600;white-space:nowrap">{d}{txt}</span>'


def plate(txt, size=14):
    return f'<span style="background:#FFFFFF;color:{INK};border:1.500px solid {INK};border-radius:8px;padding:3px 9px;font-size:{size}px;line-height:1.2;{NUM};direction:ltr;white-space:nowrap">{txt}</span>'


def row(*a, gap=8, extra=""):
    return f'<div style="display:flex;align-items:center;gap:{gap}px;{extra}">{"".join(a)}</div>'


def col(*a, gap=2, extra=""):
    return f'<div style="display:flex;flex-direction:column;gap:{gap}px;min-width:0;{extra}">{"".join(a)}</div>'


SP = '<div style="flex:1"></div>'

# ═════════ الراكب


def ask42(T):
    img, ih = car(T, 96)
    top = (f'<div style="height:42px;position:relative;flex:none"><div style="position:absolute;right:0;top:6px">{wm(T["oh"], "#FFFFFF" if T["name"] in ("light", "women") else T["ac"], 19)}</div>'
           f'<div style="position:absolute;left:0;right:104px;bottom:0;border-top:2px dashed {T["oh"]};opacity:.45"></div><div style="position:absolute;left:6px;bottom:{-6 if T["car"] == "women" else 0}px">{img}</div></div>')
    cap = f'<button type="button" style="height:48px;border:0;border-radius:24px;background:{T["cap"]};color:#fff;display:flex;align-items:center;gap:10px;padding:0 16px 0 5px;font:600 18px/1.2 \'Readex Pro\',sans-serif;margin:7px 0 8px;flex:none">{ic(I["search"], "#fff", 21)}<span>إلى أين؟</span><span style="margin-right:auto;width:38px;height:38px;border-radius:50%;background:{T["ac"]};display:grid;place-items:center">{ic(I["go"], T["on"], 20, 2.4)}</span></button>'
    b = lambda i, x, f=1: f'<button type="button" style="flex:{f} 1 0;min-width:0;height:44px;border:0;border-radius:22px;background:{T["card"]};color:{T["tx"]};display:flex;align-items:center;justify-content:center;gap:6px;font:600 15px/1.2 \'Readex Pro\',sans-serif;padding:0 8px;white-space:nowrap">{ic(I[i], T["act"], 19)}<span>{x}</span></button>'
    return box(358, 173, T, top + cap + row(b("home", "البيت"), b("work", "العمل"), b("last", "الجامعة", 1.15), gap=7), brand(T), "12px 14px", label="اطلب مشواراً")


def ask41(T):
    cap = f'<button type="button" style="flex:1;min-width:0;height:52px;border:0;border-radius:26px;background:{T["cap"]};color:#fff;display:flex;align-items:center;gap:9px;padding:0 15px;font:600 17px/1.2 \'Readex Pro\',sans-serif">{ic(I["search"], "#fff", 20)}<span>إلى أين؟</span></button>'
    c = lambda i, l: rnd(ic(I[i], T["act"], 22), T["card"], l, 52)
    return box(358, 80, T, row(cap, c("home", "إلى البيت"), c("work", "إلى العمل"), c("last", "آخر وجهة"), extra="height:100%"), brand(T), "0 14px", label="اطلب مشواراً، سطر واحد")


def ask22(T, which="home", title="إلى البيت"):
    return box(173, 173, T, row(rnd(ic(I[which], T["act"], 25), T["card"], title, 50), f'<div style="margin-right:auto">{wm(T["oh"], "#FFFFFF" if T["name"] in ("light", "women") else T["ac"], 13)}</div>')
               + SP + t(title, 21, T["oh"], 700) + t("تؤكّد الطلب أنت", 13, T["oh"], 500, "margin-bottom:5px") + road(T, 145, 0, 62, dark="rgba(20,22,26,.55)" if T["name"] in ("light", "women") else "rgba(0,0,0,.45)").replace(T["ac"], "#FFFFFF"),
               brand(T), "13px 14px 8px", label=title)


def ride42(T, state="way"):
    st = {"way": ("الكابتن في الطريق إليك", "4", "دقائق", 66), "arrived": ("وصل الكابتن. هو بانتظارك", "", "", 100), "in": ("في الطريق إلى الجامعة", "8:52", "الوصول", 45)}[state]
    big = (f'<div style="width:74px;height:74px;border-radius:50%;background:{T["dot"]};display:grid;place-items:center;flex:none">{ic(I["check"], "#fff" if T["name"] in ("light", "women") else INK, 40, 3)}</div>' if state == "arrived"
           else f'<div style="min-width:78px;height:78px;border-radius:26px;background:{T["ac"]};color:{T["on"]};display:flex;flex-direction:column;align-items:center;justify-content:center;flex:none;padding:0 10px;box-sizing:border-box">{t(st[1], 34 if state == "way" else 20, T["on"], num=True, extra="line-height:1.1")}{t(st[2], 13, T["on"], 600)}</div>')
    info = col(t(st[0], 17, T["tx"], 700, "white-space:nowrap"), t("محمد · تويوتا كورولا بيضاء", 14, T["mu"], 500, "white-space:nowrap"), row(plate("22-48153"), gap=6, extra="margin-top:5px"), gap=1, extra="flex:1")
    return box(358, 173, T, row(info, big, gap=10) + SP + road(T, 326, st[3], 82), pad="15px 16px 10px", label="رحلتي الآن")


def ride22(T):
    return box(173, 173, T, row(chip("في الطريق", T["goodbg"], T["good"], T["dot"]), extra="justify-content:space-between") + SP
               + row(t("4", 42, T["tx"], num=True, extra="line-height:1"), t("دقائق", 16, T["mu"], 600), gap=8) + f'<div style="margin:7px 0 4px">{plate("22-48153", 13)}</div>' + road(T, 145, 60, 60), pad="13px 14px 8px", label="رحلتي الآن، مربّع")


def ride41(T):
    return box(358, 80, T, row(f'<div style="width:56px;height:56px;border-radius:20px;background:{T["ac"]};color:{T["on"]};display:flex;flex-direction:column;align-items:center;justify-content:center;flex:none">{t("4", 24, T["on"], num=True, extra="line-height:1")}{t("د", 13, T["on"], 600, "line-height:1.1")}</div>',
                               col(t("الكابتن في الطريق", 16, T["tx"], 700, "white-space:nowrap"), row(plate("22-48153", 12), t("كورولا بيضاء", 13, T["mu"], 500, "white-space:nowrap"), gap=7), gap=4, extra="flex:1"),
                               f'<div aria-hidden="true">{car(T, 84)[0]}</div>', gap=11, extra="height:100%"), pad="0 12px", label="رحلتي الآن، سطر واحد")


def sched22(T, cap=False):
    return box(173, 173, T, row(f'<img src="{B["sched"]}" alt="" style="width:46px;height:46px;display:block">', col(t("غداً", 14, T["act"], 700), t("موعدك", 13, T["mu"], 500), gap=0), gap=8) + SP
               + t("7:30", 34, T["tx"], num=True, extra="line-height:1.05;direction:rtl") + t("صباحاً", 13, T["mu"], 500) + row(ic(I["pin"], T["ac"], 17, 2.4), t("مطار الملكة علياء" if not cap else "من مرج الحمام", 14, T["tx"], 600, "white-space:nowrap;overflow:hidden;text-overflow:ellipsis"), gap=5, extra="margin-top:4px"),
               pad="13px 14px 13px", label="رحلتي المجدولة")


def sched41(T, cap=False):
    return box(358, 80, T, row(f'<img src="{B["sched"]}" alt="" style="width:50px;height:50px;display:block;flex:none">', col(t("غداً 7:30 صباحاً", 17, T["tx"], 700, "white-space:nowrap"), t("إلى مطار الملكة علياء" if not cap else "من مرج الحمام إلى المطار", 14, T["mu"], 500, "white-space:nowrap"), gap=1, extra="flex:1"),
                               chip("بعد 11 ساعة", T["sunk"], T["tx"]), gap=11, extra="height:100%"), pad="0 14px", label="رحلتي المجدولة، سطر واحد")


def gift22(T):
    return box(173, 173, T, row(t("هديتي", 15, T["mu"], 600), extra="justify-content:space-between") + SP + row(t("35", 38, T["act"], num=True, extra="line-height:1.05"), t("نقطة", 15, T["tx"], 600), gap=7) + t("وتصل هديتك", 15, T["tx"], 600, "margin-bottom:4px") + road(T, 145, 62, 56, "gift"),
               pad="13px 14px 8px", label="نقاط الهدايا")


def gift42(T):
    return box(358, 173, T, row(col(t("بقي 35 نقطة على هديتك", 19, T["tx"], 700, "white-space:nowrap"), t("معك 115 من 150 نقطة", 14, T["mu"], 500), gap=2, extra="flex:1"), f'<img src="{B["gift"]}" alt="" style="width:66px;height:66px;display:block;flex:none">', gap=10) + SP
               + road(T, 326, 76, 82, "flag") , pad="14px 16px 10px", label="نقاط الهدايا، عريض")


def offer42(T):
    hole = lambda s: f'<div aria-hidden="true" style="position:absolute;{s}:118px;transform:translateX(-50%);left:118px;width:26px;height:26px;border-radius:50%;background:WALLHOLE"></div>'
    cut = f'<div aria-hidden="true" style="position:absolute;left:118px;top:20px;bottom:20px;border-left:2.500px dashed {T["oh"]};opacity:.5"></div>'
    return box(358, 173, T, cut + f'<div style="display:flex;height:100%"><div style="flex:1;display:flex;flex-direction:column;padding:16px 18px 14px 12px"><div>{chip("عرضك", T["chip"], T["oh"])}</div><div style="flex:1"></div>{t("على رحلتك القادمة", 18, T["oh"], 700)}{t("ينتهي الخميس 11 مساءً", 14, T["oh"], 500)}'
               f'{pill("استعمله الآن", T["cap"], "#fff", ic(I["go"], T["capi"], 19, 2.5), 46, "margin-top:10px;align-self:flex-start;flex-direction:row-reverse", 16)}</div>'
               f'<div style="width:118px;display:flex;flex-direction:column;align-items:center;justify-content:center">{t("20%", 29, T["oh"], num=True, extra="line-height:1.1")}{t("خصم", 17, T["oh"], 700)}</div></div>', brand(T), "0", label="عرضي")


def offer22(T):
    return box(173, 173, T, row(chip("عرضك", T["chip"], T["oh"]), extra="justify-content:space-between") + SP + t("خصم 20%", 25, T["oh"], 700, "line-height:1.2") + t("حتى الخميس", 14, T["oh"], 500, "margin-bottom:9px") + pill("استعمله", T["cap"], "#fff", "", 44, "width:100%", 16), brand(T), "13px 14px", label="عرضي، مربّع")


# ═════════ الكابتن


def status22(T, on=False):
    r = (f'<div style="width:66px;height:66px;border-radius:50%;background:{T["dot"]};display:grid;place-items:center">{ic(I["power"], "#fff" if T["name"] == "light" else INK, 32, 2.8)}</div>' if on else f'<div style="width:66px;height:66px;border-radius:50%;background:{T["ac"]};display:grid;place-items:center">{ic(I["power"], T["on"], 32, 2.8)}</div>')
    return box(173, 173, T, row(chip("متصل" if on else "غير متصل", "rgba(255,255,255,.14)", "#fff", "#2BD07F" if on else "#A9B0BB"), extra="") + f'<div style="flex:1;display:grid;place-items:center">{r}</div>' + t("تستقبل الطلبات" if on else "ابدأ العمل", 18, "#fff", 700, "text-align:center"), "linear-gradient(160deg,#2A2E37,#0C0D10)", "13px 14px 13px", label="حالي")


def status41(T, on=False):
    return box(358, 80, T, row(f'<span style="width:12px;height:12px;border-radius:50%;background:{"#2BD07F" if on else "#A9B0BB"};flex:none;margin-right:4px"></span>', col(t("متصل منذ 2:10" if on else "غير متصل", 18, "#fff", 700), t("تستقبل الطلبات الآن" if on else "لا تصلك طلبات الآن", 14, "#C6CBD4", 500), gap=0, extra="flex:1"),
                               pill("افتح" if on else "ابدأ العمل", T["ac"], T["on"], ic(I["power"], T["on"], 20, 2.6), 50, "", 17), gap=11, extra="height:100%"), "linear-gradient(160deg,#2A2E37,#0C0D10)", "0 14px", label="حالي، سطر واحد")


def earn22(T, hide=False):
    amount = '<span style="letter-spacing:4px">••••</span>' if hide else "24.50"
    return box(173, 173, T, row(t("أرباح اليوم", 15, T["mu"], 600), f'<div style="margin-right:auto">{rnd(ic(I["eyeoff" if hide else "eye"], T["tx"], 21), T["sunk"], "إظهار المبلغ" if hide else "إخفاء المبلغ", 44)}</div>') + SP
               + row(t(amount, 30, T["tx"], num=True, extra="line-height:1.1"), t("" if hide else "د.أ", 15, T["mu"], 600), gap=6) + t("7 رحلات", 16, T["act"], 700) + t("حتى 2:14 مساءً", 13, T["mu"], 500, "margin-top:3px"), pad="11px 14px 13px", label="أرباح اليوم")


def earn42(T):
    m = lambda n, l: f'<div style="flex:1;background:{T["sunk"]};border-radius:20px;padding:8px 12px">{t(n, 18, T["tx"], num=True, extra="line-height:1.25;white-space:nowrap")}{t(l, 13, T["mu"], 500)}</div>'
    return box(358, 173, T, row(col(t("أرباح اليوم", 15, T["mu"], 600), row(t("24.50", 34, T["tx"], num=True, extra="line-height:1.1"), t("د.أ", 17, T["mu"], 600), gap=7), gap=1, extra="flex:1"), f'<img src="{B["earn"]}" alt="" style="width:62px;height:62px;display:block;flex:none">', rnd(ic(I["eye"], T["tx"], 21), T["sunk"], "إخفاء المبلغ", 44), gap=8)
               + SP + row(m("7", "رحلات"), m("4:30", "ساعات العمل"), m("3.50", "معدّل الرحلة"), gap=8), pad="13px 16px 14px", label="أرباح اليوم، عريض")


def cride42(T):
    return box(358, 173, T, row(col(t("إلى الراكب", 14, T["mu"], 600), t("مرج الحمام، شارع التلال", 18, T["tx"], 700, "white-space:nowrap"), t("3 دقائق · 1.2 كم", 15, T["act"], 700), gap=0, extra="flex:1"), extra="") + SP
               + row(road(T, 158, 55, 70), pill("الملاحة", T["ac"], T["on"], ic(I["nav"], T["on"], 21, 2.4), 56, "flex:1", 19), gap=12, extra="align-items:flex-end"), pad="14px 16px 14px", label="رحلتي الآن")


def cride41(T):
    return box(358, 80, T, row(col(t("إلى الراكب · 3 دقائق", 17, T["tx"], 700, "white-space:nowrap"), t("مرج الحمام، شارع التلال", 14, T["mu"], 500, "white-space:nowrap"), gap=0, extra="flex:1"), pill("الملاحة", T["ac"], T["on"], ic(I["nav"], T["on"], 20, 2.4), 52, "", 17), gap=11, extra="height:100%"), pad="0 14px", label="رحلتي الآن، سطر واحد")


def sub22(T):
    return box(173, 173, T, t("اشتراكي", 15, T["mu"], 600) + SP + row(t("12", 40, T["tx"], num=True, extra="line-height:1.05"), t("يوماً", 16, T["tx"], 600), gap=7) + t("باقية، حتى 11/1", 14, T["mu"], 500, "margin-bottom:4px") + road(T, 145, 60, 58, "flag"), pad="13px 14px 8px", label="اشتراكي")


def sub41(T):
    return box(358, 80, T, row(col(t("بقي 12 يوماً من اشتراكك", 17, T["tx"], 700, "white-space:nowrap"), t("حتى 11/1/2027", 14, T["mu"], 500), gap=0, extra="flex:1"), road(T, 112, 60, 50, "none"), gap=10, extra="height:100%"), pad="0 16px", label="اشتراكي، سطر واحد")


# ═════════ اقتراحات
def s_smart(T):
    return box(358, 173, T, row(chip("يبدّل نفسه", T["chip"], T["oh"]), f'<div style="margin-right:auto">{wm(T["oh"], "#FFFFFF" if T["name"] == "light" else T["ac"], 15)}</div>') + SP + t("صباح الخير، إلى العمل؟", 21, T["oh"], 700) + t("7:40 · وقتك المعتاد للخروج", 14, T["oh"], 500, "margin-bottom:10px")
               + row(pill("إلى العمل", T["cap"], "#fff", ic(I["work"], T["capi"], 20), 48, "flex:1", 17), pill("مكان آخر", T["card"], T["tx"], "", 48, "flex:1", 16)), brand(T), "14px 16px", label="الودجت الذكي")


def s_price(T):
    return box(358, 80, T, row(rnd(ic(I["work"], T["act"], 23), T["sunk"], "إلى العمل", 50), col(t("البيت إلى العمل", 16, T["tx"], 700), t("السعر الآن، 7:40", 13, T["mu"], 500), gap=0, extra="flex:1"), row(t("2.40", 22, T["tx"], num=True), t("د.أ", 14, T["mu"], 600), gap=5), rnd(ic(I["go"], T["on"], 21, 2.5), T["ac"], "اطلب", 46), gap=10, extra="height:100%"), pad="0 14px", label="السعر الآن")


def s_family(T):
    return box(358, 173, T, row(col(t("أمّي في الطريق", 19, T["tx"], 700), t("تصل إلى البيت 8:52 مساءً", 14, T["mu"], 500), gap=1, extra="flex:1"), plate("22-48153")) + SP + road(T, 326, 58, 82), pad="15px 16px 10px", label="أهلي في الطريق")


def s_hot(T):
    return box(358, 80, T, row(f'<div style="width:50px;height:50px;border-radius:50%;background:{T["warnbg"]};display:grid;place-items:center;flex:none">{ic(I["flame"], T["act"], 27, 2.2)}</div>', col(t("الطلب الآن في خلدا", 17, T["tx"], 700, "white-space:nowrap"), t("على بعد 3 كم · حتى 2:14", 14, T["mu"], 500), gap=0, extra="flex:1"), pill("اذهب", T["ac"], T["on"], ic(I["nav"], T["on"], 19, 2.4), 50, "", 16), gap=11, extra="height:100%"), pad="0 14px", label="أين الطلب الآن")


def s_goal(T):
    return box(358, 173, T, row(col(t("بقي 5.50 د.أ على هدفك", 19, T["tx"], 700, "white-space:nowrap"), t("24.50 من 30 د.أ اليوم", 14, T["mu"], 500), gap=1, extra="flex:1")) + SP + road(T, 326, 82, 82, "flag"), pad="15px 16px 10px", label="هدف اليوم")


def s_wait(T):
    return box(358, 80, T, row(f'<div style="width:50px;height:50px;border-radius:50%;background:{T["warnbg"]};color:{T["warn"]};display:grid;place-items:center;flex:none;font-size:22px;{NUM}">2</div>', col(t("دفعتان بانتظار تأكيدك", 17, T["tx"], 700, "white-space:nowrap"), t("المجموع 4.75 د.أ", 14, T["mu"], 500), gap=0, extra="flex:1"), pill("أكّد", T["cap"] if T["name"] == "light" else T["ac"], "#fff" if T["name"] == "light" else T["on"], "", 50, "", 16), gap=11, extra="height:100%"), pad="0 14px", label="ينتظر تأكيدك")


# ═════════ حالات
def weak(T):
    return box(173, 173, T, row(t("أرباح اليوم", 15, T["mu"], 600), f'<div style="margin-right:auto">{ic(I["off"], T["warn"], 21)}</div>') + SP + row(t("24.50", 30, T["mu"], num=True, extra="line-height:1.1"), t("د.أ", 15, T["mu"], 600), gap=6) + t("7 رحلات", 16, T["mu"], 700) + f'<div style="margin-top:6px">{chip("آخر تحديث 1:20", T["warnbg"], T["warn"])}</div>', pad="13px 14px 13px", label="شبكة ضعيفة")


def weakr(T):
    return box(173, 173, T, row(t("هديتي", 15, T["mu"], 600), f'<div style="margin-right:auto">{ic(I["off"], T["warn"], 21)}</div>') + SP + row(t("35", 34, T["mu"], num=True, extra="line-height:1.1"), t("نقطة", 15, T["mu"], 600), gap=6) + t("وتصل هديتك", 15, T["mu"], 600) + f'<div style="margin-top:6px">{chip("آخر تحديث 1:20", T["warnbg"], T["warn"])}</div>', pad="13px 14px 13px", label="شبكة ضعيفة")


def out(T, rider=True):
    return box(173, 173, T, wm(T["oh"], "#FFFFFF" if T["name"] in ("light", "women") else T["ac"], 16) + SP + t("ادخل إلى حسابك", 17, T["oh"], 700) + t("لترى " + ("رحلاتك ونقاطك" if rider else "أرباحك ورحلاتك"), 13, T["oh"], 500, "margin-bottom:9px") + pill("دخول", T["cap"], "#fff", ic(I["user"], T["capi"], 19), 44, "width:100%", 16), brand(T), "14px 14px", label="بعد تسجيل الخروج")


def empty(T, icon, title, sub, btn, w=358):
    return box(358, 80, T, row(f'<div style="width:50px;height:50px;border-radius:50%;background:{T["sunk"]};display:grid;place-items:center;flex:none">{ic(I[icon], T["mu"], 25)}</div>', col(t(title, 16, T["tx"], 700, "white-space:nowrap"), t(sub, 13, T["mu"], 500, "white-space:nowrap"), gap=0, extra="flex:1"), pill(btn, T["cap"] if T["name"] == "light" else T["ac"], "#fff" if T["name"] == "light" else T["on"], "", 46, "", 15), gap=10, extra="height:100%"), pad="0 14px", label=title)


# ═════════ الصفحات
def wrap(title, w, h, body, bg):
    return f'''<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<title>{title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Readex+Pro:wght@500;600;700&family=Unbounded:wght@700;800&display=swap">
<style>
body{{margin:0}}
button{{cursor:pointer}}
</style>
</helmet>
<div style="width:{w}px;height:{h}px;box-sizing:border-box;direction:rtl;font-family:'Readex Pro',sans-serif;background:{bg};position:relative;overflow:hidden">
{body}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":{w},"height":{h}}}}}'>
class Component extends DCLogic {{
renderVals() {{ return {{}}; }}
}}
</script>
</body>
</html>
'''


def two(a, b):
    return f'<div style="display:flex;gap:12px">{a}{b}</div>'


H = 924


def phone(T, items, title, bar=True):
    dock = "".join(f'<div style="width:58px;height:58px;border-radius:18px;background:{c}"></div>' for c in (["rgba(255,255,255,.5)"] * 2 if T["name"] in ("light", "women") else ["rgba(255,255,255,.1)"] * 2))
    app = f'<div style="width:58px;height:58px;border-radius:18px;background:#14161A;display:grid;place-items:center">{wm("#fff", "#F05A28", 13)}</div>'
    one = dock[: len(dock) // 2]
    d = f'<div aria-hidden="true" style="position:absolute;right:16px;left:16px;bottom:22px;height:86px;border-radius:32px;background:{"rgba(255,255,255,.35)" if T["name"] in ("light", "women") else "rgba(255,255,255,.07)"};display:flex;align-items:center;justify-content:space-evenly">{one}{app}{one}{one}</div>'
    return wrap(title, 390, H, f'<div style="display:flex;flex-direction:column;gap:12px;padding:34px 16px 0">{"".join(items)}</div>{d if bar else ""}', T["wall"])


def sheet(T, w, h, title, blocks):
    return wrap(title, w, h, f'<div style="padding:28px 16px;display:flex;flex-direction:column;gap:20px">{"".join(blocks)}</div>', T["wall"])


def note(T, title, line, *w):
    return f'<div style="display:flex;flex-direction:column;gap:9px">{t(title, 18, T["lab"], 700)}{"".join(w)}{t(line, 15, T["lab"], 500) if line else ""}</div>'


pages = {}
r1 = lambda T: [ask42(T), ride42(T), two(sched22(T), gift22(T)), offer42(T).replace("WALLHOLE", "transparent")]
r2 = lambda T: [ask41(T), ride41(T), two(ask22(T), ride22(T)), two(ask22(T, "work", "إلى العمل"), offer22(T)), sched41(T), gift42(T)]
r3 = lambda T: [ride42(T, "arrived"), ride42(T, "in"), sched41(T), gift42(T)]
c1 = lambda T: [status41(T), cride42(T), two(earn22(T), sub22(T)), two(status22(T, True), sched22(T, True))]
c2 = lambda T: [status41(T, True), earn42(T), cride41(T), sched41(T, True), two(status22(T), earn22(T, True)), sub41(T)]
X = 390 + 80
boards, order = {}, []


def put(name, title, html, x, y, w=390, h=H):
    open(f"{ROOT}/{name}.dc.html", "w", encoding="utf-8", newline="\n").write(html)
    boards[f"{name}.dc.html"] = dict(x=x, y=y, w=w, h=h, title=title)
    order.append(f"{name}.dc.html")


for k, (T, nm) in enumerate([(LIGHT, "فاتح"), (DARK, "داكن"), (WOMEN, "الوضع النسائي"), (WOMEND, "النسائي الداكن")]):
    put(f"Rider1-{T['name']}", f"الراكب · {nm}", phone(T, r1(T), f"ودجات الراكب {nm}"), X * k, 0)
    put(f"Rider2-{T['name']}", f"الراكب · مقاسات أخرى · {nm}", phone(T, r2(T), f"مقاسات الراكب {nm}", False), X * k, H + 120)
for k, (T, nm) in enumerate([(LIGHT, "فاتح"), (DARK, "داكن")]):
    put(f"Captain1-{T['name']}", f"الكابتن · {nm}", phone(T, c1(T), f"ودجات الكابتن {nm}"), X * k, 2440)
    put(f"Captain2-{T['name']}", f"الكابتن · مقاسات أخرى · {nm}", phone(T, c2(T), f"مقاسات الكابتن {nm}"), X * (k + 2), 2440)
for k, (T, nm) in enumerate([(LIGHT, "فاتح"), (DARK, "داكن")]):
    put(f"Ideas-rider-{T['name']}", f"اقتراحاتي للراكب · {nm}", sheet(T, 390, 800, "اقتراحات الراكب", [
        note(T, "1. الودجت الذكي", "يعرف وقتك: صباحاً العمل، ومساءً البيت، وأثناء الرحلة حال الكابتن. ودجت واحد يكفي.", s_smart(T)),
        note(T, "2. السعر الآن", "ترى سعر مشوارك اليومي قبل أن تفتح التطبيق، ومعه وقته.", s_price(T)),
        note(T, "3. أهلي في الطريق", "تتابع رحلة طلبتها لأهلك من شاشتك، بلا اتصال ولا سؤال.", s_family(T))]), X * k, 3830, 390, 800)
    put(f"Ideas-captain-{T['name']}", f"اقتراحاتي للكابتن · {nm}", sheet(T, 390, 800, "اقتراحات الكابتن", [
        note(T, "1. أين الطلب الآن؟", "أقرب منطقة عليها طلب، فيذهب إليها بدل أن ينتظر بلا فائدة.", s_hot(T)),
        note(T, "2. هدف اليوم", "سيارته تقترب من الهدف الذي وضعه بنفسه، فيعرف كم بقي له.", s_goal(T)),
        note(T, "3. ينتظر تأكيدك", "لا ينسى دفعة وصلته ولم يؤكدها، فلا يبقى مال معلّقاً.", s_wait(T))]), X * (k + 2), 3830, 390, 800)
for k, (T, nm) in enumerate([(LIGHT, "فاتح"), (DARK, "داكن")]):
    put(f"States-{T['name']}", f"الحالات الأخرى · {nm}", sheet(T, 390, 1240, "الحالات الأخرى", [
        note(T, "شبكة ضعيفة: آخر رقم ومعه وقته", "", two(weak(T), weakr(T))),
        note(T, "بعد تسجيل الخروج: لا بيانات", "", two(out(T), out(T, False))),
        note(T, "الرحلة: وصل الكابتن، ثم في الطريق", "", ride42(T, "arrived"), ride42(T, "in")),
        note(T, "لا شيء بعد: يقول ذلك ويدلّ على الخطوة", "", empty(T, "cal", "لا موعد لك بعد", "احجز مشوار الغد من الآن", "احجز"), empty(T, "ticket", "لا عرض لك الآن", "نخبرك حين يصلك واحد", "عروضي"), empty(T, "nav", "لا رحلة الآن", "تظهر هنا حين تقبل طلباً", "افتح"))]), X * k, 5080, 390, 1240)
# ═════════ الصفحةُ التي يُفتح عليها الرابط: على الهاتف بحجمها الحقيقيّ — الراكبُ أو الكابتن، والمظهر
def inner(name):
    h = open(f"{ROOT}/{name}.dc.html", encoding="utf-8").read()
    return h.split("</helmet>")[1].split("</x-dc>")[0].strip()


def seg(items, cur):
    return '<div style="display:flex;gap:6px;background:#1F2229;border-radius:26px;padding:4px">' + "".join(
        f'<button type="button" onClick="{{{{ {fn} }}}}" aria-pressed="{{{{ {on}P }}}}" style="flex:1 1 0;min-width:0;height:46px;border:0;border-radius:23px;font:600 15px/1.2 \'Readex Pro\',sans-serif;white-space:nowrap;background:{{{{ {on}B }}}};color:{{{{ {on}C }}}}">{x}</button>' for x, fn, on in items) + "</div>"


def block(flag, title, line, name):
    return f'<sc-if value="{{{{ {flag} }}}}" hint-placeholder-val="{{{{ true }}}}"><section style="display:flex;flex-direction:column;gap:10px;width:{{{{ w }}}}px"><h2 style="margin:0;padding:0 14px;font-size:21px;line-height:1.4;font-weight:700">{title}</h2><p style="margin:0 0 4px;padding:0 14px;font-size:15px;line-height:1.6;color:#C6CBD4">{line}</p><div style="zoom:{{{{ z }}}}">{inner(name)}</div></section></sc-if>'


bl = []
for T, nm in ((LIGHT, "light"), (DARK, "dark"), (WOMEN, "women"), (WOMEND, "womendark")):
    bl += [block(f"r_{nm}", "على شاشتك", "اطلب، ورحلتك الآن، وموعدك، وهديتك، وعرضك.", f"Rider1-{nm}"), block(f"r_{nm}", "مقاسات أخرى", "كل ودجت بأكثر من مقاس، فتختار ما يناسب شاشتك.", f"Rider2-{nm}")]
for nm in ("light", "dark"):
    bl += [block(f"c_{nm}", "على شاشتك", "حالك، ورحلتك، وأرباح اليوم، واشتراكك، وموعدك.", f"Captain1-{nm}"), block(f"c_{nm}", "مقاسات أخرى", "ومعها متصلاً، والمبلغ مخفيّاً.", f"Captain2-{nm}")]
for nm in ("light", "dark"):
    bl += [block(f"ri_{nm}", "من عندي: ثلاث أفكار", "اختر منها ما يعجبك.", f"Ideas-rider-{nm}"), block(f"ci_{nm}", "من عندي: ثلاث أفكار", "اختر منها ما يعجبك.", f"Ideas-captain-{nm}"), block(f"s_{nm}", "حين لا شبكة، أو بلا حساب", "لا فراغ ولا رقم قديم كأنه جديد.", f"States-{nm}")]
page = f"""<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<title>ودجات TAXO</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Readex+Pro:wght@500;600;700&family=Unbounded:wght@700;800&display=swap">
<style>
body{{margin:0;background:#101216}}
button{{cursor:pointer}}
button:focus-visible{{outline:3px solid #FF7A45;outline-offset:2px}}
</style>
</helmet>
<div style="min-height:100vh;box-sizing:border-box;direction:rtl;font-family:'Readex Pro',sans-serif;background:#101216;color:#F3F4F6;padding:22px 0 60px">
<header style="max-width:760px;margin:0 auto;padding:0 14px 16px;display:flex;flex-direction:column;gap:8px">
{wm("#FFFFFF", "#FF7A45", 22)}
<h1 style="margin:4px 0 0;font-size:27px;line-height:1.35;font-weight:700">ودجات جديدة: سيارتك على الطريق</h1>
<p style="margin:0;font-size:16px;line-height:1.7;color:#C6CBD4">موضع السيارة هو الرقم نفسه: كم بقي ليصل الكابتن، ولهديتك، ولاشتراكك. الأرقام والأسماء هنا أمثلة للعرض.</p>
</header>
<nav aria-label="اختر ما تراه" style="position:sticky;top:0;z-index:5;background:#101216;padding:8px 10px 10px"><div style="max-width:560px;margin:0 auto;display:flex;flex-direction:column;gap:6px">
{seg([("الراكب", "rider", "ri"), ("الكابتن", "captain", "ca")], 0)}
{seg([("فاتح", "tl", "tl"), ("داكن", "td", "td"), ("نسائي", "tw", "tw"), ("نسائي داكن", "twd", "twd")], 0)}
</div></nav>
<main style="display:flex;flex-wrap:wrap;gap:34px 24px;justify-content:center;align-items:flex-start;padding-top:14px">
{"".join(bl)}
</main>
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":1280,"height":1500}}}}'>
class Component extends DCLogic {{
constructor(p) {{ super(p); this.state = {{ app: 'r', th: 'light', w: 390 }}; this.fit = () => this.setState({{ w: Math.min(390, document.documentElement.clientWidth || 390) }}); }}
componentDidMount() {{ this.fit(); window.addEventListener('resize', this.fit); }}
componentWillUnmount() {{ window.removeEventListener('resize', this.fit); }}
renderVals() {{
const s = this.state, women = s.th.startsWith('women'), base = s.th.endsWith('dark') ? 'dark' : 'light';
const out = {{ w: s.w, z: s.w / 390 }};
for (const n of ['light', 'dark', 'women', 'womendark']) out['r_' + n] = s.app === 'r' && s.th === n;
for (const n of ['light', 'dark']) {{ out['c_' + n] = s.app === 'c' && base === n; out['ri_' + n] = s.app === 'r' && base === n; out['ci_' + n] = s.app === 'c' && base === n; out['s_' + n] = base === n; }}
const mark = (k, on) => {{ out[k + 'P'] = on ? 'true' : 'false'; out[k + 'B'] = on ? '#F05A28' : 'transparent'; out[k + 'C'] = on ? '#14161A' : '#E6E8EC'; }};
mark('ri', s.app === 'r'); mark('ca', s.app === 'c'); mark('tl', s.th === 'light'); mark('td', s.th === 'dark'); mark('tw', s.th === 'women'); mark('twd', s.th === 'womendark');
const top = (n) => () => {{ this.setState(n); }};
out.rider = top({{ app: 'r' }}); out.captain = () => this.setState((q) => ({{ app: 'c', th: q.th.endsWith('dark') ? 'dark' : 'light' }}));
out.tl = top({{ th: 'light' }}); out.td = top({{ th: 'dark' }}); out.tw = top({{ th: 'women', app: 'r' }}); out.twd = top({{ th: 'womendark', app: 'r' }});
return out;
}}
}}
</script>
</body>
</html>
"""
for name in list(boards):
    boards[name]["page"] = "all"
open(f"{ROOT}/Main.dc.html", "w", encoding="utf-8", newline="\n").write(page)
boards["Main.dc.html"] = dict(x=0, y=0, w=1280, h=1500, title="ودجات TAXO: كلها في صفحة واحدة", page="view", expand="fill", is_interactive=True)
order.insert(0, "Main.dc.html")
W4 = X * 4 - 80
canvas = dict(v=3, createdOnFiles=dict(v=1, at="2026-12-30T00:10:00Z"), title="TAXO — ودجات الشاشة الرئيسية", launch=dict(view="focused", file="Main.dc.html"), pages=[dict(id="view", name="للاطلاع"), dict(id="all", name="اللوحات مفردة")], boards=boards, order=order, designSystems=[], notes={
    "t1": dict(x=0, y=-320, text="ودجات الراكب", kind="title1", maxW=W4, page="all"), "t2": dict(x=0, y=2110, text="ودجات الكابتن", kind="title1", maxW=W4, page="all"),
    "t3": dict(x=0, y=3500, text="من عندي: ثلاث أفكار لكل تطبيق", kind="title1", maxW=W4, page="all"), "t4": dict(x=0, y=4760, text="حين لا شبكة، أو لا رحلة، أو بلا حساب", kind="title1", maxW=W4, page="all")})
json.dump(canvas, open(f"{ROOT}/canvas.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(len(order), "لوحاً", sum(os.path.getsize(f"{ROOT}/{f}") for f in order) // 1024, "ك.ب")
