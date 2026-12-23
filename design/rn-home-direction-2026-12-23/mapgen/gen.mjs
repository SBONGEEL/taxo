// يولّد نمطَ خريطة TAXO الحقيقيّ (lib/open-map-style.ts) بلوحتين: فاتحةٍ محايدة وداكنةٍ من الرموز — للّوحة التصميميّة وحدها.
import { writeFileSync } from "node:fs";
import { buildOpenStyle } from "./lib/open-map-style.ts";

const light = { land: "#E6E9EF", park: "#C5E0C9", water: "#BFD2E3", building: "#D6DCE6", road: "#FFFFFF", roadMinor: "#F6F8FA", label: "#30353C", labelMinor: "#5C636E", halo: "#F4F5F7" };
const dark = { land: "#13161b", park: "#17291f", water: "#143149", building: "#1a1e25", road: "#252a32", roadMinor: "#1e2229", label: "#c9c4ba", labelMinor: "#8d8a83", halo: "#13161b" };

const A = [35.9106, 31.9539]; // الدوّار الثالث — نقطةُ الانطلاق في العرض
const B = [35.8672, 31.9722]; // خلدا — «البيت» في العرض
let route = [A, B];
try {
  const r = await fetch(`https://router.project-osrm.org/route/v1/driving/${A.join(",")};${B.join(",")}?overview=full&geometries=geojson`);
  const j = await r.json();
  if (j.routes?.[0]?.geometry?.coordinates?.length > 2) route = j.routes[0].geometry.coordinates;
  console.log("route points", route.length, "km", (j.routes?.[0]?.distance / 1000).toFixed(1), "min", (j.routes?.[0]?.duration / 60).toFixed(0));
} catch (e) {
  console.log("route fallback", String(e));
}
// المسارُ يبدأ شرقاً ثمّ يلتفّ عند الدوّار: يُقصّ ما قبل أقصى نقطةٍ شرقاً فتصير نقطةُ الانطلاق عند الدوّار نفسِه.
let k = 0;
route.forEach((c, i) => { if (c[0] > route[k][0]) k = i; });
if (k > 0 && k < route.length * 0.4) route = route.slice(k);
const out = { light: buildOpenStyle(light, true), dark: buildOpenStyle(dark, true), A: route[0], B, route, routeColor: { light: "#D4460F", dark: "#FF6A33" } };
writeFileSync(new URL("./out/styles.js", import.meta.url), "window.TAXO_MAP=" + JSON.stringify(out) + ";");
console.log("layers", out.light.layers.length);
