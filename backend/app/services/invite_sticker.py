"""**ملصقُ سيّارة الكابتن** (أمرُ المالك ٢٠٢٦-١٢-٢٢ البند ٢، لوحةُ Claude Design `7yu6tAsj1W5fLAuNkpsQrY` — «Main»).

A5 عموديّ (148×210 مم) **مطابقاً للّوحة**: علامةُ TAXO (الـX قضيبان، الثاني بالجمر) · «ركبت معي؟» · سطرا الدعوة بالأردنيّة ·
**لوحةُ الجمر ونصُّها داكنٌ دائماً** وفيها QR الرابط واسمُ الكابتن ورمزُه · ثلاثُ خطوات · الرابطُ مكتوباً.

**وQR يحمل `https://taxo.tajora.ly/i/<الرمز>`** — الرابطُ الذي يفتح تطبيقَ الراكب ورمزُه مكتوب (`customer-app/src/lib/invite.ts`)،
ومن ليس عنده التطبيقُ يذهب إلى المتجر والرمزُ في `referrer`. **ولا وعدَ بخصمٍ ولا بمبلغ**: العرضُ قرارُ المالك (البند ٥).

`stickers_pdf` صفحةٌ لكلِّ كابتن (لوحةُ الإدارة، «دفعةً واحدة»)، و`sticker_pdf` صفحةٌ واحدة (تطبيقُ الكابتن).
"""

from __future__ import annotations

from dataclasses import dataclass
from io import BytesIO

from app.models.enums import CountryCode
from app.services.captain_invites import invite_url
from app.services.card_exports import FONTS, PDF_MEDIA_TYPE

W, H = 148.0, 210.0
EMBER = (240, 90, 40)
INK = (20, 22, 26)
WHITE = (255, 255, 255)

#: الفاتحُ والداكنُ من `taxo2/tokens.css` حرفاً — **والنصُّ على الجمر حبرٌ في الاثنين**
THEMES = {
    "light": {"bg": (244, 241, 234), "text": INK, "muted": (92, 90, 85), "line": (224, 218, 208), "accent": (173, 59, 11), "soft": (253, 230, 219)},
    "dark": {"bg": (25, 27, 32), "text": (242, 239, 232), "muted": (185, 187, 191), "line": (58, 62, 70), "accent": (255, 138, 92), "soft": (61, 39, 25)},
}

HEADLINE = "ركبت معي؟"
LINES = ("امسح الكود ونزّل TAXO،", "وخلّي مشوارك الجاي معي")
STEPS = ("وجّه كاميرا جوّالك عالكود", "نزّل التطبيق — كودي بينكتب لحاله", "اطلب مشوارك من وين ما كنت")
#: **بدولة الكابتن** — كان «في الأردن» ثابتاً، وكباتنُ ليبيا والجزائر ينزّلون الملصقَ نفسَه (قِيس بعد الرفع ٩٣)
FOOTS = {
    CountryCode.JO: "تطبيق الرحلات في الأردن",
    CountryCode.LY: "تطبيق الرحلات في ليبيا",
    CountryCode.DZ: "تطبيق الرحلات في الجزائر",
}

__all__ = ["PDF_MEDIA_TYPE", "StickerCaptain", "sticker_pdf", "stickers_pdf"]


@dataclass(frozen=True)
class StickerCaptain:
    name: str
    code: str
    country: CountryCode
    city: str | None = None


def _qr_png(payload: str) -> BytesIO:
    import segno

    out = BytesIO()
    segno.make(payload, error="m").save(out, kind="png", scale=10, border=0, dark="#14161a", light="#ffffff")
    out.seek(0)
    return out


def _new_pdf():
    from fpdf import FPDF

    pdf = FPDF(orientation="P", unit="mm", format="A5")
    pdf.set_auto_page_break(False)
    pdf.set_margins(0, 0, 0)
    pdf.add_font("readex", "", str(FONTS / "ReadexPro-500.ttf"))
    pdf.add_font("readex", "B", str(FONTS / "ReadexPro-700.ttf"))
    pdf.add_font("unbounded", "B", str(FONTS / "Unbounded-800.ttf"))
    pdf.set_title("ملصق TAXO")
    pdf.set_creator("TAXO")
    return pdf


def _rtl(pdf, on: bool) -> None:
    if on:
        pdf.set_text_shaping(use_shaping_engine=True, direction="rtl", script="arab", language="ar")
    else:
        pdf.set_text_shaping(False)


def _wordmark(pdf, x: float, y: float, size: float, text_color, cross_color=EMBER) -> None:
    """**«TA» ثمّ الـX قضيبان ثمّ «O»** — نسبُ `taxo2/Wordmark.tsx` (حرفٌ ٣١ ⇐ صندوقُ X ‏٢٥×٢٤ وقضيبٌ ٣١×٧)."""
    _rtl(pdf, False)
    k = size / 31.0
    pt_mm = 0.3528
    pdf.set_font("unbounded", "B", size)
    pdf.set_text_color(*text_color)
    cap = size * pt_mm * 0.72
    pdf.set_xy(x, y)
    ta_w = pdf.get_string_width("TA")
    pdf.cell(ta_w, cap * 1.4, "TA")
    box_w, box_h = 25 * k * pt_mm, 24 * k * pt_mm
    cx, cy = x + ta_w + 2 * k * pt_mm + box_w / 2, y + cap * 0.7
    bar_w, bar_h = 31 * k * pt_mm, 7 * k * pt_mm
    for angle, color in ((50, text_color), (-50, cross_color)):
        pdf.set_fill_color(*color)
        with pdf.rotation(angle, cx, cy):
            pdf.rect(cx - bar_w / 2, cy - bar_h / 2, bar_w, bar_h, style="F", round_corners=True, corner_radius=bar_h / 2)
    pdf.set_xy(x + ta_w + 4 * k * pt_mm + box_w, y)
    pdf.cell(pdf.get_string_width("O"), cap * 1.4, "O")


def _page(pdf, captain: StickerCaptain, theme: dict) -> None:
    pdf.add_page()
    pdf.set_fill_color(*theme["bg"])
    pdf.rect(0, 0, W, H, style="F")
    margin = 11.0
    inner = W - 2 * margin

    _wordmark(pdf, margin, 11.0, 30, theme["text"])
    if captain.city:
        _rtl(pdf, True)
        pdf.set_font("readex", "B", 9)
        chip_w = pdf.get_string_width(captain.city) + 8
        pdf.set_draw_color(*theme["line"])
        pdf.set_line_width(0.5)
        pdf.rect(W - margin - chip_w, 13.0, chip_w, 8, style="D", round_corners=True, corner_radius=4)
        pdf.set_text_color(*theme["muted"])
        pdf.set_xy(W - margin - chip_w, 13.0)
        pdf.cell(chip_w, 8, captain.city, align="C")

    _rtl(pdf, True)
    pdf.set_text_color(*theme["text"])
    pdf.set_font("readex", "B", 30)
    pdf.set_xy(margin, 32.0)
    pdf.cell(inner, 15, HEADLINE, align="R")
    pdf.set_font("readex", "B", 17)
    pdf.set_text_color(*theme["accent"])
    for index, line in enumerate(LINES):
        pdf.set_xy(margin, 49.0 + index * 9.5)
        pdf.cell(inner, 9, line, align="R")

    panel_y, panel_h = 74.0, 64.0
    pdf.set_fill_color(*EMBER)
    pdf.rect(margin, panel_y, inner, panel_h, style="F", round_corners=True, corner_radius=6)
    qr_box = 54.0
    qr_x = W - margin - 5 - qr_box
    pdf.set_fill_color(*WHITE)
    pdf.rect(qr_x, panel_y + 5, qr_box, qr_box, style="F", round_corners=True, corner_radius=4)
    pdf.image(_qr_png(invite_url(captain.code)), x=qr_x + 4, y=panel_y + 9, w=qr_box - 8, h=qr_box - 8)

    text_w = qr_x - margin - 9
    pdf.set_text_color(*INK)
    pdf.set_font("readex", "", 10)
    pdf.set_xy(margin + 4, panel_y + 8)
    pdf.cell(text_w, 6, "كابتنك", align="R")
    pdf.set_font("readex", "B", 15)
    pdf.set_xy(margin + 4, panel_y + 15)
    pdf.multi_cell(text_w, 7.5, captain.name or "—", align="R", max_line_height=7.5)
    pdf.set_font("readex", "", 8.5)
    pdf.set_xy(margin + 4, panel_y + 36)
    pdf.cell(text_w, 6, "أو اكتب كودي وأنت بتسجّل:", align="R")
    _rtl(pdf, False)
    pdf.set_font("readex", "B", 15)
    pdf.set_char_spacing(1.2)
    pdf.set_xy(margin + 4, panel_y + 44)
    pdf.cell(text_w, 9, captain.code, align="R")
    pdf.set_char_spacing(0)

    _rtl(pdf, True)
    steps_y = panel_y + panel_h + 9
    for index, step in enumerate(STEPS):
        y = steps_y + index * 11
        pdf.set_fill_color(*theme["soft"])
        pdf.ellipse(W - margin - 9, y, 9, 9, style="F")
        pdf.set_text_color(*theme["accent"])
        pdf.set_font("readex", "B", 11)
        pdf.set_xy(W - margin - 9, y)
        pdf.cell(9, 9, str(index + 1), align="C")
        pdf.set_text_color(*theme["text"])
        pdf.set_font("readex", "", 11.5)
        pdf.set_xy(margin, y)
        pdf.cell(inner - 13, 9, step, align="R")

    pdf.set_draw_color(*theme["line"])
    pdf.set_line_width(0.5)
    pdf.line(margin, H - 19, W - margin, H - 19)
    pdf.set_text_color(*theme["muted"])
    pdf.set_font("readex", "", 9)
    # **النصفُ الأيمن** للعبارة والأيسرُ للرابط (اللوحة) — كانا معاً في الأيسر فتراكبا
    pdf.set_xy(margin + inner / 2, H - 16)
    pdf.cell(inner / 2, 8, FOOTS[captain.country], align="R")
    _rtl(pdf, False)
    pdf.set_font("readex", "B", 9)
    pdf.set_xy(margin, H - 16)
    pdf.cell(inner / 2, 8, invite_url(captain.code).removeprefix("https://"), align="L")


def stickers_pdf(captains: list[StickerCaptain], *, theme: str = "light") -> bytes:
    """**صفحةٌ لكلِّ كابتن** — والقائمةُ الفارغةُ تُرفض في الباب قبل هنا، فلا يُسلَّم ملفٌّ بلا صفحة."""
    colors = THEMES.get(theme, THEMES["light"])
    pdf = _new_pdf()
    for captain in captains:
        _page(pdf, captain, colors)
    return bytes(pdf.output())


def sticker_pdf(captain: StickerCaptain, *, theme: str = "light") -> bytes:
    return stickers_pdf([captain], theme=theme)
