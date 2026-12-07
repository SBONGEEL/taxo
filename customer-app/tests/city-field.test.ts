/** **مكوّنُ المدينة واحدٌ في التطبيقين** (أمرُ المالك ٢٠٢٦-١٢-٠٧، أعطالُ البند ١٩، ٤) — نسخةٌ بايتاً بايتاً، فلا يُصلح شكلٌ في تطبيقٍ
 *  ويبقى معطوباً في الآخر. **ولا `<select>` أصليّ** في أيِّ مكانٍ يُختار منه مدينة: هو ما رسم الصندوقَ الأبيضَ الفارغ على هاتف المالك. */
import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";

const read = (app: string, path: string) => readFileSync(new URL(`../../${app}/src/${path}`, import.meta.url), "utf8");

test("CityField.tsx وcity-field.css متطابقان في الراكب والكبتن", () => {
  for (const path of ["components/city/CityField.tsx", "components/city/city-field.css"]) {
    assert.equal(read("customer-app", path), read("driver-app", path), path);
  }
});

test("لا قائمةَ أصليّةً لاختيار المدينة — والقائمةُ الغائبةُ رسالةٌ وإعادة", () => {
  for (const [app, path] of [
    ["customer-app", "lib/city-gate.tsx"],
    ["driver-app", "screens/CityAsk.tsx"],
    ["driver-app", "screens/Register.tsx"],
  ] as const) {
    const source = read(app, path);
    assert.ok(source.includes("CityField"), `${app}/${path} لا يستعمل مكوّنَ المدينة`);
    assert.doesNotMatch(source, /<select[^>]*city/i, `${app}/${path} يرسم <select> للمدينة`);
  }
  const field = read("customer-app", "components/city/CityField.tsx");
  assert.match(field, /CitiesUnavailable/);
  assert.match(field, /reportCitiesProblem\("empty"/);
  assert.match(field, /reportCitiesProblem\("error"/);
});

test("نافذةُ السؤال فوق الشريط العائم وأزرارُها فوق المنطقة الآمنة", () => {
  const css = read("customer-app", "components/city/city-field.css");
  const block = (name: string) => css.slice(css.indexOf(`${name} {`), css.indexOf("}", css.indexOf(`${name} {`)));
  assert.match(block(".t2-city-ask"), /position: fixed/);
  assert.match(block(".t2-city-ask"), /z-index: 1000/);
  assert.match(block(".t2-city-ask-actions"), /safe-area-inset-bottom/);
  assert.match(block(".t2.t2-city-sheet"), /z-index: 1100/);
});
