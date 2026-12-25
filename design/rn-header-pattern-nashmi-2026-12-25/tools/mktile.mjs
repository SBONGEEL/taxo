// يصنع بلاطةَ نقش الصفحة لتطبيقَي React Native: PNG أبيضُ الخطوط على شفّاف بثلاث كثافات (‎@1x ‎@2x ‎@3x).
// اللونُ والشفافيّةُ يُضبطان في التطبيق (tintColor/opacity) — فالبلاطةُ واحدةٌ للنهاريّ والليليّ.
// المصدر: pattern-white.svg (264×264، من أيقونات taxo2/glyphs.ts وعلامة التقاطع) — يولّده build9.mjs pattern.
// الاستعمال: node mktile.mjs <مجلّد المخرج>
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync, statSync } from "node:fs";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const svgPath = [path.resolve(here, "..", "pattern-white.svg"), path.resolve(here, "..", "canvas9", "assets", "pattern-white.svg")].find(existsSync);
if (!svgPath) throw new Error("لا pattern-white.svg بجانب الأداة");
const outDir = path.resolve(process.argv[2] || path.join(here, "..", "tile-out"));
mkdirSync(outDir, { recursive: true });
const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const SIZE = 264;

const page = path.join(outDir, "_tile.html");
writeFileSync(
  page,
  `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:transparent;overflow:hidden}svg{display:block}</style></head><body>${readFileSync(svgPath, "utf8")}</body></html>`,
);

const shoot = (scale) =>
  new Promise((resolve) => {
    const out = path.join(outDir, scale === 1 ? "page-tile.png" : `page-tile@${scale}x.png`);
    const prof = path.join(outDir, "_prof" + scale);
    const args = ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run", `--user-data-dir=${prof}`, "--default-background-color=00000000", `--force-device-scale-factor=${scale}`, `--window-size=${SIZE},${SIZE}`, `--screenshot=${out}`, pathToFileURL(page).href];
    const c = spawn(EDGE, args, { stdio: "ignore" });
    const t = setTimeout(() => c.kill(), 60000);
    c.on("exit", () => {
      clearTimeout(t);
      try { rmSync(prof, { recursive: true, force: true }); } catch {}
      if (!existsSync(out)) { console.log("✗", out); return resolve(); }
      const b = readFileSync(out);
      // أبعادُ PNG من ترويسته (IHDR): العرضُ عند البايت 16 والارتفاعُ عند 20، ونوعُ اللون عند 25 (6 = ألوانٌ بقناة شفافيّة)
      console.log("✓", path.basename(out), `${b.readUInt32BE(16)}×${b.readUInt32BE(20)}`, "نوعُ اللون", b[25], statSync(out).size, "بايت");
      resolve();
    });
  });

for (const s of [1, 2, 3]) await shoot(s);
rmSync(page, { force: true });
