/**
 * **بياناتٌ طويلةٌ لكلِّ بابٍ تقرؤه اللوحة — تُولَّد من أنواعها، لا تُكتب بيد** (أمرُ المالك ٢/١/٢٠٢٧، SPEC §١٩٦).
 *
 * يقرأ `admin-panel/src/api/endpoints.ts` بمترجم TypeScript: كلُّ `api.get<T>("…")` ⇐ نمطُ مسارٍ ونوعُ جواب، ويملؤه بأسماءٍ وعناوينَ وأسبابٍ
 * **أطولَ ممّا يُتوقَّع**. **فبابٌ جديدٌ يُفحص يومَ يُكتب** بلا أن يتذكّره أحد — وهو بعينه ما فات حين خرج نصُّ صفحة المنتظرين عن شاشة المالك.
 *
 * وجهان (`variant`): `full` كلُّ حقلٍ مملوء، وكلُّ «نعم/لا» نعم؛ و`bare` الفارغُ فارغ، والحالُ الأخيرةُ من كلِّ اتّحاد.
 */
import { createRequire } from "node:module";
import { join } from "node:path";

const UUID = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const NAMES = ["عبدالرحمن محمد عبدالفتاح الحوامدة الزعبي", "قصي احمد محمد السليم", "Mohammad Abdelrahman Al-Hawamdeh"];
const PLACES = [
  "شارع الملك عبدالله الثاني بن الحسين، قرب دوار المدينة الرياضية، عمّان، محافظة العاصمة، الأردن",
  "مستشفى الأمير حمزة",
  "Queen Alia International Airport, Airport Road, Amman",
];
const LINES = [
  "تعذّر إكمال العملية لأن الحساب موقوف حتى يؤكّد المدفوعات التي وصلته خلال الأسبوع الماضي، راجع ملفه ثم أعد المحاولة",
  "نصٌّ قصير",
  "سيارته ليست من الفئة التي اختارها الراكب",
];
const PIXEL = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

function textFor(key, i) {
  const k = key.toLowerCase();
  if (/(^|_)ids?$/.test(k)) return UUID(i + 1);
  if (/(_at|^at|since|until|expires|deadline|last_seen|timestamp|_time|from|to)$/.test(k)) return new Date(Date.now() - (i * 7 + 1) * 3_600_000).toISOString();
  if (/(_on|date|day|^on|due|ends|starts|until_day)$/.test(k)) return new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10);
  if (/time_?zone|^tz$|zone_name/.test(k)) return "Asia/Amman";
  if (/month/.test(k)) return new Date().toISOString().slice(0, 7);
  if (/phone|mobile|whatsapp/.test(k)) return "+962791234567";
  if (/email/.test(k)) return "abdelrahman.long.address@example.com";
  if (/(url|href|link)$/.test(k)) return "https://taxo.example/p/very-long-path-that-does-not-break/2027";
  if (/(image|photo|avatar|icon|logo|thumb|picture)/.test(k)) return PIXEL;
  if (/colou?r/.test(k)) return "#FF6A00";
  if (/currency/.test(k)) return "JOD";
  if (/country/.test(k)) return ["JO", "LY", "DZ"][i % 3];
  if (/(amount|fare|price|balance|total|fee|cost|debt|net|gross|profit|revenue|commission|value|paid|due|sum|spent|earned|credit|cap|limit|percent|rate|ratio|share|minimum|maximum|min|max|per_|share|income|payout|refund|threshold|budget|cover)/.test(k)) return ["1234.500", "0.500", "7.250"][i % 3];
  if (/plate/.test(k)) return "70-1234567";
  if (/(code|reference|ref|token|key|slug|number|serial)$/.test(k)) return ["TAXO-2027-JO-000123456789", "AB12", "SAVE50"][i % 3];
  if (/name|title_by|actor|owner|sent_by|_by$|rider$|driver$|captain$/.test(k)) return NAMES[i % 3];
  if (/address|pickup|dropoff|place|city|area|route/.test(k)) return PLACES[i % 3];
  if (/version/.test(k)) return "3.0.2419";
  if (/category/.test(k)) return "economy";
  if (/(hour|clock|start|end)/.test(k)) return "08:30";
  return LINES[i % 3];
}

function numberFor(key, i) {
  const k = key.toLowerCase();
  if (/^lat|_lat|latitude/.test(k)) return 31.95 + i * 0.01;
  if (/^lng|_lng|longitude|^lon/.test(k)) return 35.91 + i * 0.01;
  if (/decimal|precision|digits|fraction/.test(k)) return 3;
  if (/stars|rating/.test(k)) return [4.9, 3, 1][i % 3];
  if (/percent|ratio|rate|share/.test(k)) return [87, 5, 40][i % 3];
  if (/width|height|size|radius|zoom/.test(k)) return 10;
  if (/year/.test(k)) return 2027;
  if (/month/.test(k)) return 1;
  if (/hour/.test(k)) return 8;
  return [1234, 7, 940][i % 3];
}

export function readDoors(panel) {
  const ts = createRequire(join(panel, "package.json"))("typescript");
  const config = ts.readConfigFile(join(panel, "tsconfig.app.json"), ts.sys.readFile).config;
  const options = ts.parseJsonConfigFileContent(config, ts.sys, panel).options;
  const program = ts.createProgram([join(panel, "src/api/endpoints.ts")], options);
  const checker = program.getTypeChecker();
  const file = program.getSourceFile(join(panel, "src/api/endpoints.ts").replace(/\\/g, "/"));
  const F = ts.TypeFlags;

  const make = (type, key, i, variant, depth, stack) => {
    if (depth > 9) return null;
    if (type.isUnion()) {
      const parts = type.types;
      const some = parts.filter((t) => !(t.flags & (F.Null | F.Undefined)));
      if (variant === "bare" && some.length < parts.length) return parts.some((t) => t.flags & F.Null) ? null : undefined;
      if (!some.length) return null;
      if (some.every((t) => t.flags & F.BooleanLiteral)) return variant === "full";
      const at = variant === "full" ? i % some.length : some.length - 1 - (i % some.length);
      return make(some[at], key, i, variant, depth, stack);
    }
    if (type.isStringLiteral() || type.isNumberLiteral()) return type.value;
    if (type.flags & F.BooleanLiteral) return type.intrinsicName === "true";
    if (type.flags & F.Boolean) return variant === "full";
    if (type.flags & F.String) return textFor(key, i);
    if (type.flags & F.Number) return numberFor(key, i);
    if (type.flags & (F.Null | F.Undefined | F.Void)) return null;
    if (type.flags & (F.Any | F.Unknown)) return LINES[i % 3];
    if (checker.isTupleType(type)) return checker.getTypeArguments(type).map((t, n) => make(t, key, n, variant, depth + 1, stack));
    if (checker.isArrayType(type) || checker.getIndexInfoOfType(type, ts.IndexKind.Number)) {
      const inner = checker.getIndexInfoOfType(type, ts.IndexKind.Number)?.type;
      if (!inner || stack.includes(inner)) return [];
      return [0, 1, 2].map((n) => make(inner, key.replace(/s$/, ""), n, variant, depth + 1, [...stack, type]));
    }
    if (type.flags & F.Intersection || type.flags & F.Object) {
      if (stack.includes(type)) return null;
      const out = {};
      for (const prop of checker.getPropertiesOfType(type)) {
        const inner = checker.getTypeOfSymbolAtLocation(prop, file);
        if (inner.getCallSignatures().length) continue;
        const value = make(inner, prop.name, i, variant, depth + 1, [...stack, type]);
        if (value !== undefined) out[prop.name] = value;
      }
      const index = checker.getIndexInfoOfType(type, ts.IndexKind.String);
      if (index && !Object.keys(out).length) {
        for (const name of ["JO", "LY", "DZ"]) out[name] = make(index.type, key, i, variant, depth + 1, [...stack, type]);
      }
      return out;
    }
    return LINES[i % 3];
  };

  const doors = [];
  const visit = (node) => {
    if (
      ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.expression.getText(file) === "api" &&
      ["get", "list", "pagedItems"].includes(node.expression.name.text) && node.typeArguments?.length && node.arguments.length
    ) {
      const kind = node.expression.name.text;
      const first = node.arguments[0];
      let pattern = null;
      if (ts.isStringLiteralLike(first)) pattern = first.text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      else if (ts.isTemplateExpression(first)) {
        pattern = first.head.text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        for (const span of first.templateSpans) pattern += "[^/?]+" + span.literal.text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      }
      if (pattern) {
        const typeNode = node.typeArguments[kind === "pagedItems" ? 1 : 0];
        doors.push({
          pattern: new RegExp(`^${pattern.split("\\?")[0]}$`), fixed: (pattern.match(/\[\^/g) ?? []).length,
          answer: (variant) => {
            const type = checker.getTypeFromTypeNode(typeNode);
            return kind === "list" ? [0, 1, 2].map((n) => make(type, "", n, variant, 1, [])) : make(type, "", 0, variant, 0, []);
          },
        });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  // الثابتُ قبل ما فيه معرّف: `/drivers/counts` قبل `/drivers/{id}`
  doors.sort((a, b) => a.fixed - b.fixed);
  if (doors.length < 200) throw new Error(`لم تُقرأ أبوابُ اللوحة (${doors.length}) — تغيّر شكلُ endpoints.ts؟`);
  const kept = new Map();
  return {
    count: doors.length,
    answer(path, variant) {
      const key = `${variant} ${path}`;
      if (kept.has(key)) return kept.get(key);
      const door = doors.find((d) => d.pattern.test(path));
      const body = door ? door.answer(variant) : undefined;
      kept.set(key, body);
      return body;
    },
  };
}
