import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// المنطقُ خالصٌ في رأس الملفّ — يُقرأ بلا `@capacitor/core`
const source = readFileSync(new URL("../src/lib/iphone.ts", import.meta.url), "utf8");
const body = source.slice(source.indexOf("export function isIphoneAgent"), source.indexOf("export function isIphone()"));
const { isIphoneAgent, isInAppAgent } = await import(`data:text/javascript,${encodeURIComponent(body.replace(/: (string|number|boolean)/g, ""))}`);

const SAFARI = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const FACEBOOK = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21F90 [FBAN/FBIOS;FBAV/470.0]";
const ANDROID = "Mozilla/5.0 (Linux; Android 14; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36";

test("آيفون وآيباد يُعرفان، وأندرويد وماك لا", () => {
  assert.equal(isIphoneAgent(SAFARI, 5), true);
  assert.equal(isIphoneAgent("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 5), true);
  assert.equal(isIphoneAgent("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 0), false);
  assert.equal(isIphoneAgent(ANDROID, 5), false);
});

test("فيسبوك ونافذةُ تطبيقٍ ليسا Safari", () => {
  assert.equal(isInAppAgent(FACEBOOK), true);
  assert.equal(isInAppAgent("Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148"), true);
  assert.equal(isInAppAgent(SAFARI), false);
});
