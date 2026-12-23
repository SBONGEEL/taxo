// اللوحةُ الخامسة: نمطُ خريطة TAXO الحقيقيّ (lib/open-map-style.ts) بأسماءٍ أقلَّ وأكبر، ومساراتٌ حقيقيّةٌ للطريق والسيارات — للّوحة التصميميّة وحدَها.
import { writeFileSync } from "node:fs";
import { buildOpenStyle } from "./lib/open-map-style.ts";

const light = { land: "#E8EBF0", park: "#CFE5D2", water: "#C3D5E6", building: "#DCE1EA", road: "#FFFFFF", roadMinor: "#F5F7FA", label: "#22262C", labelMinor: "#4A515C", halo: "#F4F5F7" };
const dark = { land: "#0E1115", park: "#13261d", water: "#102a40", building: "#191d24", road: "#3A424F", roadMinor: "#232932", label: "#F0F2F5", labelMinor: "#C2C8D2", halo: "#0E1115" };

const A = [35.9106, 31.9539]; // الدوّار الثالث
const DEST = [[35.8672, 31.9722], [35.899, 31.971], [35.844, 31.9775]]; // البيت (خلدا) · العمل (الشميساني) · مكة مول
const PICK = [35.9052, 31.9568]; // نقطةُ ركوبٍ قريبة (طلبُ الكابتن)
const CARS = [[[35.9035, 31.9566], [35.9172, 31.9512]], [[35.913, 31.9592], [35.9086, 31.9492]], [[35.9168, 31.9562], [35.9052, 31.9522]], [[35.9075, 31.9585], [35.9148, 31.95]]];
const BEADS = [[[35.9098, 31.9532], [35.901, 31.9585]], [[35.9, 31.9575], [35.909, 31.951]], [[35.9082, 31.9562], [35.8985, 31.961]], [[35.904, 31.953], [35.9075, 31.96]], [[35.8975, 31.9625], [35.9068, 31.9548]]];

async function osrm(a, b) {
  try {
    const r = await fetch(`https://router.project-osrm.org/route/v1/driving/${a.join(",")};${b.join(",")}?overview=full&geometries=geojson`);
    const j = await r.json();
    const g = j.routes?.[0]?.geometry?.coordinates;
    if (g?.length > 2) return { c: g, km: j.routes[0].distance / 1000, min: j.routes[0].duration / 60 };
  } catch (e) { console.log("osrm fail", String(e)); }
  return { c: [a, b], km: 0, min: 0 };
}
function trimStart(route) { // المسارُ يبدأ شرقاً ثمّ يلتفّ عند الدوّار: يُقصّ ما قبل أقصى نقطةٍ شرقاً
  let k = 0;
  route.forEach((c, i) => { if (c[0] > route[k][0]) k = i; });
  return k > 0 && k < route.length * 0.4 ? route.slice(k) : route;
}
const routes = [];
for (const d of DEST) { const r = await osrm(A, d); routes.push(trimStart(r.c)); console.log("dest", r.km.toFixed(1), "km", r.min.toFixed(0), "min", r.c.length); }
const pick = (await osrm(A, PICK)).c;
const cars = []; for (const [a, b] of CARS) cars.push((await osrm(a, b)).c);
const beads = []; for (const [a, b] of BEADS) beads.push((await osrm(a, b)).c);

function calm(style, big) {
  for (const l of style.layers) {
    if (l.id === "poi-label" || l.id === "district-boundary" || l.id === "airport-label") l.layout = { ...(l.layout || {}), visibility: "none" };
    if (l.id === "road-label") { l.filter = ["match", ["get", "class"], ["motorway", "trunk", "primary", "secondary"], true, false]; l.layout["text-size"] = big; l.layout["text-font"] = ["Noto Sans Bold"]; l.layout["symbol-spacing"] = 520; l.minzoom = 12; }
    if (l.id === "settlement-subdivision-label") { l.layout["text-size"] = big + 3; l.layout["text-font"] = ["Noto Sans Bold"]; l.filter = ["match", ["get", "class"], ["suburb", "quarter"], true, false]; }
  }
  return style;
}
const out = { light: calm(buildOpenStyle(light, true), 12.5), dark: calm(buildOpenStyle(dark, true), 12.5), A, DEST, PICK, routes, pick, cars, beads, routeColor: { light: "#F05A28", dark: "#FF6A33" }, ext: { light: ["#FFFFFF", "#CBD2DD"], dark: ["#566072", "#232a34"] } };
writeFileSync(new URL("./out/styles2.js", import.meta.url), "window.TAXO_MAP=" + JSON.stringify(out) + ";");
console.log("ok layers", out.light.layers.length);
