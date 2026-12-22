/** **نقرةٌ في نافذةٍ لا تغلق ما تحتها** (`src/lib/backdrop.ts`) — بلاغُ المالك ٢٠٢٦-١٢-٢٣: لمسُ خانة «رسالة إلى الراكب» كان يخرجه من صفحة الراكب.
 *
 * شجرةٌ صغيرةٌ كشجرة الصفحة: **ملفُّ الراكب** (ظلٌّ فيه لوح) **وفيه نافذةُ «رسالة»** (ظلٌّ فيه خانةٌ وزرّ) — والنقرةُ تصعد من الهدف إلى الجذر كما تصعد
 * في React (ومنها ما رُسم بـ`createPortal`). **ويسقط بحذف `stopPropagation`** أو بحذف فحص الهدف.
 */
import { strict as assert } from "node:assert";
import { test } from "node:test";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const { backdrop, escapeTop, pushEscape } = await import(join(here, "../src/lib/backdrop.ts"));

type Handlers = { onPointerDown?: (event: unknown) => void; onClick?: (event: unknown) => void };
interface Node {
  name: string;
  parent: Node | null;
  on: Handlers;
}

function fire(kind: "onPointerDown" | "onClick", target: Node): void {
  let stopped = false;
  for (let at: Node | null = target; at && !stopped; at = at.parent) {
    at.on[kind]?.({ target, currentTarget: at, stopPropagation: () => (stopped = true) });
  }
}
function tap(target: Node, releasedOn: Node = target): void {
  fire("onPointerDown", target);
  fire("onClick", releasedOn);
}

function page() {
  const closed: string[] = [];
  const node = (name: string, parent: Node | null, on: Handlers = {}): Node => ({ name, parent, on });
  const profile = node("ظلّ الملفّ", null, backdrop(() => closed.push("الملفّ"), { inside: false }));
  const panel = node("لوح الملفّ", profile);
  // **النافذةُ ابنةُ ظلِّ الملفّ لا ابنةُ لوحه** — وهو الموضعُ الذي وقع فيه العطب (`ProfileShell`)
  const sheet = node("ظلّ النافذة", profile, backdrop(() => closed.push("النافذة"), { inside: false }));
  const box = node("النافذة", sheet);
  const field = node("خانة العنوان", box);
  const close = node("زرّ الإغلاق", box, { onClick: () => closed.push("النافذة") });
  return { closed, profile, panel, sheet, field, close };
}

test("لمسُ خانةٍ في النافذة لا يغلقها ولا يغلق الصفحة", () => {
  const p = page();
  tap(p.field);
  tap(p.field);
  assert.deepEqual(p.closed, []);
});

test("الضغطُ خارج النافذة أو زرُّ إغلاقها يغلقها وحدَها", () => {
  const p = page();
  tap(p.sheet);
  assert.deepEqual(p.closed, ["النافذة"]);
  tap(p.close);
  assert.deepEqual(p.closed, ["النافذة", "النافذة"]);
});

/** **وأبٌ يغلق بأيِّ نقرةٍ تصله** (غلافٌ قديمٌ أو صفٌّ يُنقر): النافذةُ وحدَها تمنعها عنه — وهذا ما يسقط بحذف `stopPropagation`. */
test("نقرةٌ في النافذة لا تصل أباً يسمع كلَّ نقرة", () => {
  const closed: string[] = [];
  const old: Node = { name: "غلافٌ قديم", parent: null, on: { onClick: () => closed.push("الصفحة") } };
  const sheet: Node = { name: "ظلّ النافذة", parent: old, on: backdrop(() => closed.push("النافذة"), { inside: false }) };
  const field: Node = { name: "خانة", parent: sheet, on: {} };
  tap(field);
  assert.deepEqual(closed, []);
  tap(sheet);
  assert.deepEqual(closed, ["النافذة"]);
});

test("والضغطُ خارج الملفّ يغلق الملفّ، وداخلَه لا", () => {
  const p = page();
  tap(p.panel);
  assert.deepEqual(p.closed, []);
  tap(p.profile);
  assert.deepEqual(p.closed, ["الملفّ"]);
});

test("تحديدُ نصٍّ بدأ في الخانة وانتهى خارجها لا يغلق شيئاً — والضغطةُ بعده تغلق", () => {
  const p = page();
  tap(p.field, p.sheet);
  assert.deepEqual(p.closed, []);
  tap(p.sheet);
  assert.deepEqual(p.closed, ["النافذة"]);
});

test("Esc للعليا وحدَها، ثمّ لما تحتها", () => {
  const closed: string[] = [];
  const key = () => ({ key: "Escape", defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } });
  const dropProfile = pushEscape(() => closed.push("الملفّ"));
  const dropSheet = pushEscape(() => closed.push("النافذة"));
  assert.equal(escapeTop(key()), true);
  assert.deepEqual(closed, ["النافذة"]);
  dropSheet();
  escapeTop(key());
  assert.deepEqual(closed, ["النافذة", "الملفّ"]);
  dropProfile();
  assert.equal(escapeTop(key()), false);
  assert.equal(escapeTop({ key: "a", defaultPrevented: false, preventDefault() {} }), false);
});
