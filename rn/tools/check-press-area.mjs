// **منطقةُ اللمس حيث يُرسم الزرّ** (٣١/١٢/٢٠٢٦): `Press` غلافان — الخارجيُّ يقيسه النظامُ منطقةَ لمس، والداخليُّ شكلُه. زرٌّ وُضع مكانُه
// (`position: 'absolute'`) على الداخليّ وحدَه مساحةُ خارجيِّه صفر: لمسةٌ آليّةٌ ثابتةٌ تنجح، وكلُّ إصبعٍ يتحرّك بكسلاتٍ تُلغى ضغطتُه بصمت.
// هكذا «لا تفتح اللعبة» عند الناس وهي تفتح في كلِّ اختبار. فموضعُ الزرّ على `outerStyle` دائماً.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const walk = (dir) =>
  readdirSync(dir).flatMap((name) => {
    if (name === 'node_modules') return [];
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : full.endsWith('.tsx') ? [full] : [];
  });
let seen = 0;
const bad = [];
for (const file of [...walk(join(root, 'apps')), ...walk(join(root, 'packages', 'ui', 'src'))]) {
  const text = readFileSync(file, 'utf8');
  const placed = new Set(['absoluteFill', ...[...text.matchAll(/^\s*(\w+):\s*\{[^}]*position:\s*'absolute'/gm)].map((hit) => hit[1])]);
  for (const hit of text.matchAll(/<Press\b/g)) {
    let at = hit.index + 6;
    let depth = 0;
    let quote = null;
    for (; at < text.length; at += 1) {
      const c = text[at];
      if (quote) quote = c === quote ? null : quote;
      else if (c === "'" || c === '"' || c === '`') quote = c;
      else if (c === '{') depth += 1;
      else if (c === '}') depth -= 1;
      else if (c === '>' && depth === 0 && text[at - 1] !== '=') break;
    }
    const tag = text.slice(hit.index, at);
    seen += 1;
    if (tag.includes('outerStyle')) continue;
    const style = tag.slice(Math.max(0, tag.search(/\bstyle=/)));
    if (!/\bstyle=/.test(tag)) continue;
    const names = [...style.matchAll(/(?:styles|StyleSheet)\.(\w+)/g)].map((name) => name[1]);
    if (names.some((name) => placed.has(name)) || style.includes("position: 'absolute'")) {
      bad.push(`${relative(root, file)}:${text.slice(0, hit.index).split('\n').length} — انقل الموضعَ إلى outerStyle`);
    }
  }
}
if (seen < 100) {
  console.error(`✗ لم يُعثر إلا على ${seen} زرّاً — المسحُ أعمى`);
  process.exit(1);
}
if (bad.length > 0) {
  console.error(`✗ أزرارٌ مساحةُ لمسها صفر:\n  ${bad.join('\n  ')}`);
  process.exit(1);
}
console.log(`✓ ${seen} زرّاً — منطقةُ اللمس حيث يُرسم الزرّ`);
