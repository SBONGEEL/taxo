// رمزُ QR نموذجيّ (شكلٌ لا يُقرأ — بياناتُ عرضٍ وحدها) ومسارُ الختم الدائريّ
function fakeQR(el, dark, light) {
  const n = 25, s = el.clientWidth / n;
  let seed = 1207;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const svg = [`<svg xmlns="http://www.w3.org/2000/svg" width="${el.clientWidth}" height="${el.clientWidth}"><rect width="100%" height="100%" fill="${light}"/>`];
  const finder = (x, y) => (x >= 0 && x < 7 && y >= 0 && y < 7);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const inF = finder(x, y) || finder(x - (n - 7), y) || finder(x, y - (n - 7));
    if (inF) continue;
    if (rnd() > 0.52) svg.push(`<rect x="${x * s}" y="${y * s}" width="${s + .3}" height="${s + .3}" fill="${dark}"/>`);
  }
  for (const [fx, fy] of [[0, 0], [n - 7, 0], [0, n - 7]]) {
    svg.push(`<rect x="${fx * s}" y="${fy * s}" width="${7 * s}" height="${7 * s}" fill="${dark}"/>`);
    svg.push(`<rect x="${(fx + 1) * s}" y="${(fy + 1) * s}" width="${5 * s}" height="${5 * s}" fill="${light}"/>`);
    svg.push(`<rect x="${(fx + 2) * s}" y="${(fy + 2) * s}" width="${3 * s}" height="${3 * s}" fill="${dark}"/>`);
  }
  svg.push("</svg>");
  el.innerHTML = svg.join("");
}
document.querySelectorAll("[data-qr]").forEach((el) => {
  const [d, l] = el.dataset.qr.split(",");
  fakeQR(el, d, l);
});
// خربشةُ التوقيع — لا تُقرأ اسماً
const SIG = "M6 44 C18 10 30 58 42 30 S60 6 70 34 S86 60 98 26 S118 14 124 38 S140 52 150 24 C156 12 164 18 160 34 S150 56 176 40 M40 52 C80 46 130 50 186 44";
document.querySelectorAll("[data-sig]").forEach((el) => {
  el.innerHTML = `<svg viewBox="0 0 192 60" width="${el.dataset.w || 170}" height="${(el.dataset.w || 170) * 60 / 192}"><path d="${SIG}" fill="none" stroke="${el.dataset.sig}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>` + el.innerHTML;
});
