/** لقطاتُ الشاشات المنشورة بوضع العرض المبنيّ في التطبيقين — بلا حسابٍ وبلا كتابةٍ على الخادم.
 *
 *     node cdp-cap.mjs <profile-dir> <out-dir> <plan.json>
 *
 * متصفّحُ Edge بلا واجهة وCDP خامّ (بلا مكتبات). وضعُ العرض يُفعَّل بمفتاح `taxo.demo` في التخزين المحلّيّ،
 * فيُجاب كلُّ نداءٍ من محرّك العرض داخل الصفحة (`demo/engine.ts`) — لا `POST /guest/sessions` ولا غيرُه.
 */
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [prof, outDir, planFile] = process.argv.slice(2);
const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const PORT = 9377;
const plan = JSON.parse(readFileSync(planFile, "utf8"));
mkdirSync(outDir, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const child = spawn(
  EDGE,
  [
    "--headless=new",
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${prof}`,
    "--no-first-run",
    ...(process.env.CAP_GL === "soft" ? ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] : []),
    "--hide-scrollbars",
    "--mute-audio",
    "about:blank",
  ],
  { stdio: "ignore" },
);

let wsUrl = null;
for (let i = 0; i < 60 && !wsUrl; i++) {
  try {
    wsUrl = (await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json()).webSocketDebuggerUrl;
  } catch {
    await sleep(300);
  }
}
if (!wsUrl) {
  console.log("FAIL: browser did not start");
  child.kill();
  process.exit(2);
}

const sock = new WebSocket(wsUrl);
await new Promise((res, rej) => {
  sock.onopen = res;
  sock.onerror = rej;
});
let seq = 0;
const pending = new Map();
const notes = [];
sock.onmessage = (event) => {
  const msg = JSON.parse(event.data);
  if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params.exceptionDetails;
    notes.push("EXC " + String(d.exception?.description ?? d.text).slice(0, 220));
  } else if (msg.method === "Log.entryAdded" && msg.params.entry.level === "error") {
    notes.push("LOG " + String(msg.params.entry.text).slice(0, 160) + " " + String(msg.params.entry.url ?? "").slice(0, 90));
  } else if (msg.method === "Inspector.targetCrashed") {
    notes.push("CRASHED");
  } else if (msg.method === "Fetch.requestPaused") {
    void patchConfig(msg.params, msg.sessionId);
  }
  if (msg.id && pending.has(msg.id)) {
    const { res, rej } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) rej(new Error(msg.error.message));
    else res(msg.result);
  }
};
const send = (method, params = {}, sessionId) =>
  new Promise((res, rej) => {
    const id = ++seq;
    const timer = setTimeout(() => {
      pending.delete(id);
      rej(new Error(`timeout ${method}`));
    }, 25000);
    pending.set(id, {
      res: (v) => {
        clearTimeout(timer);
        res(v);
      },
      rej: (e) => {
        clearTimeout(timer);
        rej(e);
      },
    });
    sock.send(JSON.stringify({ id, method, params, sessionId }));
  });

/** **`/config` يُعدَّل داخل هذا المتصفّح وحدَه**: وضعُ العرض مطفأٌ في الإنتاج (`guest_mode`) فيخرج التطبيقُ منه بنفسه — والخادمُ لا يتغيّر فيه شيء. */
async function patchConfig(params, sessionId) {
  const { requestId, request, responseStatusCode, responseHeaders } = params;
  try {
    if (request.method === "GET" && responseStatusCode === 200) {
      const got = await send("Fetch.getResponseBody", { requestId }, sessionId);
      let text = got.base64Encoded ? Buffer.from(got.body, "base64").toString("utf8") : got.body;
      const data = JSON.parse(text);
      data.guest_mode = { ...(data.guest_mode ?? {}), rider: true, driver: true };
      text = JSON.stringify(data);
      await send(
        "Fetch.fulfillRequest",
        {
          requestId,
          responseCode: 200,
          responseHeaders: (responseHeaders ?? []).filter((h) => !/^content-(length|encoding)$/i.test(h.name)),
          body: Buffer.from(text, "utf8").toString("base64"),
        },
        sessionId,
      );
      notes.push("config patched");
      return;
    }
  } catch (error) {
    notes.push("patch failed " + String(error).slice(0, 80));
  }
  await send("Fetch.continueRequest", { requestId }, sessionId).catch(() => {});
}

const UA =
  "Mozilla/5.0 (Linux; Android 14; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

function initScript(shot) {
  const driver = shot.app === "driver";
  const store = {
    "taxo.demo": JSON.stringify({ token: "capture", started_at: new Date().toISOString() }),
    [driver ? "taxo.driver.access_token" : "taxo.access_token"]: "demo",
    [driver ? "taxo.driver.refresh_token" : "taxo.refresh_token"]: "demo",
    [driver ? "taxo.driver.theme" : "taxo.theme"]: shot.theme,
    "taxo.lang": shot.lang ?? "ar",
    ...(shot.store ?? {}),
  };
  return `(()=>{try{var s=${JSON.stringify(store)};for(var k in s){if(localStorage.getItem(k)===null||k.indexOf("theme")>=0||k==="taxo.lang")localStorage.setItem(k,s[k]);}}catch(e){}})();`;
}

try {
  for (const shot of plan) {
    const { browserContextId } = await send("Target.createBrowserContext");
    const { targetId } = await send("Target.createTarget", { url: "about:blank", browserContextId });
    const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
    const S = (method, params) => send(method, params, sessionId);
    await S("Page.enable");
    await S("Runtime.enable");
    await S("Log.enable");
    await S("Fetch.enable", { patterns: [{ urlPattern: "*/api/v1/config", requestStage: "Response" }, { urlPattern: "*/api/v1/config?*", requestStage: "Response" }] });
    notes.length = 0;
    await S("Emulation.setDeviceMetricsOverride", {
      width: shot.w ?? 412,
      height: shot.h ?? 915,
      deviceScaleFactor: shot.dpr ?? 2,
      mobile: true,
    });
    await S("Emulation.setUserAgentOverride", { userAgent: UA, acceptLanguage: shot.lang === "fr" ? "fr-FR" : "ar" });
    await S("Emulation.setTouchEmulationEnabled", { enabled: true });
    await S("Emulation.setEmulatedMedia", {
      features: [
        { name: "prefers-color-scheme", value: shot.theme },
        { name: "prefers-reduced-motion", value: shot.motion ?? "reduce" },
      ],
    });
    await S("Emulation.setGeolocationOverride", { latitude: 31.9539, longitude: 35.9106, accuracy: 12 });
    await send("Browser.grantPermissions", { permissions: ["geolocation"], browserContextId }).catch(() => {});
    await S("Page.addScriptToEvaluateOnNewDocument", { source: initScript(shot) });
    await S("Page.navigate", { url: shot.url });
    for (const step of shot.steps) {
      if (step.wait) await sleep(step.wait);
      if (step.notes) console.log(`[${shot.name}] notes: ${JSON.stringify([...new Set(notes)].slice(0, 12))}`);
      if (step.tap) {
        const [x, y] = step.tap;
        await S("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
        await S("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      }
      if (step.scroll) {
        await S("Input.synthesizeScrollGesture", { x: 206, y: 600, yDistance: -step.scroll, speed: 1600 }).catch((e) => notes.push("scroll " + e));
      }
      if (step.click) {
        const expr = `(()=>{const want=${JSON.stringify(step.click)};const all=[...document.querySelectorAll('button,a,[role=button],[role=switch]')];const bare=s=>s.replace(/[\\u064B-\\u0652\\u0670]/g,'').replace(/\\s+/g,' ');const el=all.find(e=>bare((e.innerText||'')+' '+(e.getAttribute('aria-label')||'')).includes(bare(want)));if(!el)return 'none: '+want;el.click();return 'clicked: '+want})()`;
        const r = await S("Runtime.evaluate", { expression: expr, returnByValue: true });
        console.log(`[${shot.name}] ${r.result?.value}`);
      }
      if (step.js) {
        const r = await S("Runtime.evaluate", { expression: step.js, awaitPromise: true, returnByValue: true });
        console.log(`[${shot.name}] ${step.label ?? "js"}: ${JSON.stringify(r.result?.value ?? r.exceptionDetails?.text ?? null)}`.slice(0, 1500));
      }
      if (step.shot) {
        const { data } = await S("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
        writeFileSync(join(outDir, step.shot), Buffer.from(data, "base64"));
        console.log(`[${shot.name}] saved ${step.shot}`);
      }
    }
    await send("Target.closeTarget", { targetId });
    await send("Target.disposeBrowserContext", { browserContextId });
  }
} catch (error) {
  console.log("FAIL:", String(error).slice(0, 300));
} finally {
  await send("Browser.close").catch(() => {});
  await sleep(500);
  child.kill();
  console.log("DONE");
  process.exit(0);
}
