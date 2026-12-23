// يحوّل الإحداثيّاتِ المُسقَطة (out/data2.json) إلى مساراتِ SVG مبسّطةٍ تُلصق في ملفّات اللوحة.
import { readFileSync, writeFileSync } from "node:fs";
const D = JSON.parse(readFileSync(new URL("./out/data2.json", import.meta.url), "utf8"));
function dp(pts, tol) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const st = [[0, pts.length - 1]];
  while (st.length) {
    const [a, b] = st.pop(); let mx = 0, mi = -1;
    const [x1, y1] = pts[a], [x2, y2] = pts[b], dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1;
    for (let i = a + 1; i < b; i++) { const d = Math.abs((pts[i][0] - x1) * dy - (pts[i][1] - y1) * dx) / L; if (d > mx) { mx = d; mi = i; } }
    if (mx > tol) { keep[mi] = 1; st.push([a, mi], [mi, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
const r1 = (n) => Math.round(n * 10) / 10;
const path = (pts, tol = 0.7) => dp(pts, tol).map((p, i) => (i ? "L" : "M") + r1(p[0]) + " " + r1(p[1])).join("");
// يبدأ المسارُ من آخر مرورٍ قريبٍ بنقطة الانطلاق — فتسقط لفّةُ الدوّار التي يضيفها الموجِّه في أوّله
const fromA = (pts, A) => { let m = 1e9; pts.forEach((p) => { m = Math.min(m, Math.hypot(p[0] - A[0], p[1] - A[1])); }); let k = 0; pts.forEach((p, i) => { if (Math.hypot(p[0] - A[0], p[1] - A[1]) < m + 4) k = i; }); return [A, ...pts.slice(k + 1)]; };
const out = {};
const c = D["light-card"];
const cp = fromA(c.pick, c.A);
out.card = { A: c.A, pickPt: cp[cp.length - 1], pick: path(cp), cars: c.cars.map((p) => path(p)) };
for (const k of [0, 1, 2]) {
  const r = D["light-route-" + k];
  const rp = fromA(r.pick, r.route[0]).reverse();
  out["route" + k] = { A: r.route[0], B: r.route[r.route.length - 1], route: path(r.route, 0.5), pick: path(rp, 0.4) };
  const s = D["light-scene-" + k];
  const sr = fromA(s.route, s.A);
  const sp = fromA(s.pick, s.A);
  out["scene" + k] = { HY: s.HY, A: s.A, end: sr[sr.length - 1], route: path(sr, 0.6), len: len(dp(sr, 0.6)), pickPt: sp[sp.length - 1], pick: path(sp, 0.6), pickRev: path([...sp].reverse(), 0.6), pickLen: len(sp), beads: s.cars.map((p) => path(p, 0.8)) };
  out["route" + k].len = len(r.route); out["route" + k].pickLen = len(rp);
}
out.card.pickLen = len(cp);
function len(pts) { let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return Math.ceil(L); }
writeFileSync(new URL("./out/paths.json", import.meta.url), JSON.stringify(out, null, 1));
for (const k in out) console.log(k, JSON.stringify(out[k]).length);
