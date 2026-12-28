// مولَّدٌ من driver-app/src/lib/invite-sticker.ts — لا يُحرَّر باليد (rn/tools/device-art.mjs)
let QR_CELLS = [];
const QRCode = {
  create() {
    const size = Math.round(Math.sqrt(QR_CELLS.length));
    return { modules: { size, get: (row, col) => QR_CELLS[row * size + col] } };
  },
};
/** أرقامٌ لاتينيّةٌ دائماً — كما في lib/utils.ts */
const digits = (value) =>
  String(value ?? '').replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
const K = 10;
const W = 148;
const H = 210;
const PT = 0.3528;
const EMBER = "#f05a28";
const INK = "#14161a";
const UI = '"Readex Pro", "IBM Plex Sans Arabic", system-ui, sans-serif';
const BRAND = '"Unbounded", "Readex Pro", system-ui, sans-serif';
const THEMES = {
    light: { bg: "#f4f1ea", text: INK, muted: "#5c5a55", line: "#e0dad0", accent: "#ad3b0b", soft: "#fde6db" },
    dark: { bg: "#191b20", text: "#f2efe8", muted: "#b9bbbf", line: "#3a3e46", accent: "#ff8a5c", soft: "#3d2719" },
};
const HEADLINE = "ركبت معي؟";
const LINES = ["امسح الكود ونزّل TAXO،", "وخلّي مشوارك الجاي معي"];
const STEPS = ["وجّه كاميرا جوّالك عالكود", "نزّل التطبيق — كودي بينكتب لحاله", "اطلب مشوارك من وين ما كنت"];
const FOOTS = {
    JO: "تطبيق الرحلات في الأردن",
    LY: "تطبيق الرحلات في ليبيا",
    DZ: "تطبيق الرحلات في الجزائر",
};
function font(weight, pt, family = UI) {
    return `${weight} ${pt * PT * K}px ${family}`;
}
function roundRect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
}
function cell(c, text, x, y, w, h, align, rtl = true) {
    c.save();
    c.direction = rtl ? "rtl" : "ltr";
    c.textAlign = align;
    c.textBaseline = "middle";
    const at = align === "right" ? x + w : align === "left" ? x : x + w / 2;
    c.fillText(text, at * K, (y + h / 2) * K, w * K);
    c.restore();
}
function wordmark(c, x, y, size, color) {
    const k = size / 31;
    c.save();
    c.direction = "ltr";
    c.textAlign = "left";
    c.textBaseline = "middle";
    c.font = font(800, size, BRAND);
    c.fillStyle = color;
    const cap = size * PT * 0.72;
    const mid = (y + cap * 0.7) * K;
    c.fillText("TA", x * K, mid);
    const ta = c.measureText("TA").width / K;
    const boxW = 25 * k * PT;
    const cx = x + ta + 2 * k * PT + boxW / 2;
    const barW = 31 * k * PT;
    const barH = 7 * k * PT;
    for (const [angle, fill] of [[-50, color], [50, EMBER]]) {
        c.save();
        c.translate(cx * K, mid);
        c.rotate((angle * Math.PI) / 180);
        c.fillStyle = fill;
        roundRect(c, (-barW / 2) * K, (-barH / 2) * K, barW * K, barH * K, (barH / 2) * K);
        c.fill();
        c.restore();
    }
    c.fillText("O", (x + ta + 4 * k * PT + boxW) * K, mid);
    c.restore();
}
function qr(c, text, x, y, size) {
    const code = QRCode.create(text, { errorCorrectionLevel: "M" });
    const n = code.modules.size;
    const cellSize = (size * K) / n;
    c.fillStyle = INK;
    for (let row = 0; row < n; row += 1) {
        for (let col = 0; col < n; col += 1) {
            if (code.modules.get(row, col)) {
                c.fillRect(x * K + col * cellSize, y * K + row * cellSize, Math.ceil(cellSize), Math.ceil(cellSize));
            }
        }
    }
}
async function fontsReady() {
    try {
        await Promise.all(['700 40px "Readex Pro"', '500 40px "Readex Pro"', '800 40px "Unbounded"'].map((f) => document.fonts.load(f, "ركبت TAXO 2")));
        await document.fonts.ready;
    }
    catch {
    }
}
async function stickerPng(input, theme = "light") {
    await fontsReady();
    const t = THEMES[theme];
    const canvas = document.createElement("canvas");
    canvas.width = W * K;
    canvas.height = H * K;
    const c = canvas.getContext("2d");
    const margin = 11;
    const inner = W - 2 * margin;
    c.fillStyle = t.bg;
    c.fillRect(0, 0, canvas.width, canvas.height);
    wordmark(c, margin, 11, 30, t.text);
    if (input.city) {
        c.font = font(700, 9);
        const chip = c.measureText(input.city).width / K + 8;
        c.strokeStyle = t.line;
        c.lineWidth = 0.5 * K;
        roundRect(c, (W - margin - chip) * K, 13 * K, chip * K, 8 * K, 4 * K);
        c.stroke();
        c.fillStyle = t.muted;
        cell(c, input.city, W - margin - chip, 13, chip, 8, "center");
    }
    c.fillStyle = t.text;
    c.font = font(700, 30);
    cell(c, HEADLINE, margin, 32, inner, 15, "right");
    c.fillStyle = t.accent;
    c.font = font(700, 17);
    LINES.forEach((line, index) => cell(c, line, margin, 49 + index * 9.5, inner, 9, "right"));
    const panelY = 74;
    const panelH = 64;
    c.fillStyle = EMBER;
    roundRect(c, margin * K, panelY * K, inner * K, panelH * K, 6 * K);
    c.fill();
    const box = 54;
    const qrX = W - margin - 5 - box;
    c.fillStyle = "#ffffff";
    roundRect(c, qrX * K, (panelY + 5) * K, box * K, box * K, 4 * K);
    c.fill();
    qr(c, input.url, qrX + 4, panelY + 9, box - 8);
    const textW = qrX - margin - 9;
    c.fillStyle = INK;
    c.font = font(500, 10);
    cell(c, "كابتنك", margin + 4, panelY + 8, textW, 6, "right");
    c.font = font(700, 15);
    cell(c, input.name || "—", margin + 4, panelY + 15, textW, 15, "right");
    c.font = font(500, 8.5);
    cell(c, "أو اكتب كودي وأنت بتسجّل:", margin + 4, panelY + 36, textW, 6, "right");
    c.font = font(700, 15);
    c.save();
    c.letterSpacing = `${1.2 * K}px`;
    cell(c, input.code, margin + 4, panelY + 44, textW, 9, "right", false);
    c.restore();
    const stepsY = panelY + panelH + 9;
    STEPS.forEach((step, index) => {
        const y = stepsY + index * 11;
        c.fillStyle = t.soft;
        c.beginPath();
        c.arc((W - margin - 4.5) * K, (y + 4.5) * K, 4.5 * K, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = t.accent;
        c.font = font(700, 11);
        cell(c, String(index + 1), W - margin - 9, y, 9, 9, "center", false);
        c.fillStyle = t.text;
        c.font = font(500, 11.5);
        cell(c, step, margin, y, inner - 13, 9, "right");
    });
    c.strokeStyle = t.line;
    c.lineWidth = 0.5 * K;
    c.beginPath();
    c.moveTo(margin * K, (H - 19) * K);
    c.lineTo((W - margin) * K, (H - 19) * K);
    c.stroke();
    c.fillStyle = t.muted;
    c.font = font(500, 9);
    cell(c, FOOTS[input.country], margin + inner / 2, H - 16, inner / 2, 8, "right");
    c.font = font(700, 9);
    cell(c, input.url.replace(/^https:\/\//, ""), margin, H - 16, inner / 2, 8, "left", false);
    return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("png"))), "image/png"));
}
async function qrSvg(url) {
    const svg = await QRCode.toString(url, { type: "svg", errorCorrectionLevel: "M", margin: 0, color: { dark: INK, light: "#ffffff" } });
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
