// يستخرج نقشَ أيقونات TAXO (الفاتح والداكن) من icobg.css إلى ملفَّي SVG للّوحة التصميميّة.
import { readFileSync, writeFileSync } from "node:fs";
const css = readFileSync(new URL("./icobg.css", import.meta.url), "utf8");
const urls = [...css.matchAll(/url\("data:image\/svg\+xml,([^"]+)"\)/g)].map((m) => decodeURIComponent(m[1]));
writeFileSync(new URL("./out/pattern-light.svg", import.meta.url), urls[0]);
writeFileSync(new URL("./out/pattern-dark.svg", import.meta.url), urls[1]);
console.log(urls.length, urls[0].length, urls[1].length, urls[0].slice(0, 160));
