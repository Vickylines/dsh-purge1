// Time the live controls, including image decode and the verified PNG preview.
import assert from "node:assert/strict";
import { writeFile, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium, firefox, webkit } from "playwright-core";
import { decode } from "./test-image.mjs";

const [engine = "chromium", file, report] = process.argv.slice(2);
const pageURL = file ? pathToFileURL(resolve(file)) : new URL("index.html", import.meta.url);
const browser = await ({ chromium, firefox, webkit })[engine].launch({
  executablePath: engine === "chromium" ? process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH : undefined,
});
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, reducedMotion: "reduce" });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.route(/^https?:/, route => {
    errors.push(route.request().url());
    return route.abort();
  });
  await page.goto(pageURL.href);
  const inputBytes = await page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 3840;
    canvas.height = 2160;
    const ctx = canvas.getContext("2d", { alpha: false });
    ctx.fillStyle = "#e9e7f7";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const example = FeedbackExample(false).image;
    for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) {
      ctx.drawImage(example, 100 + x * 1280, 32 + y * 720);
    }
    window.mosaic = await new Promise(done => canvas.toBlob(done, "image/png"));
    return window.mosaic.size;
  });
  const samples = [];
  for (let i = -1; i < 7; i++) {
    await page.click("#shot-launch");
    const result = await page.evaluate(async () => {
      const el = id => document.getElementById("shot-" + id);
      const act = id => el(id).click();
      const time = () => performance.now();
      const tick = () => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
      const wait = fn => new Promise((done, fail) => {
        const observer = new MutationObserver(() => {
          if (fn()) { observer.disconnect(); done(); }
          else if (el("status").classList.contains("problem")) {
            observer.disconnect();
            fail(new Error(el("status").textContent));
          }
        });
        if (fn()) done();
        else observer.observe(document.getElementById("shot"), { attributes: true, childList: true, subtree: true });
      });
      const paste = new Event("paste", { bubbles: true, cancelable: true });
      Object.defineProperty(paste, "clipboardData", { value: { files: [window.mosaic] } });
      await tick();
      const start = time();
      document.getElementById("shot").dispatchEvent(paste);
      await wait(() => el("size").textContent === "3840 × 2160");
      el("canvas").getBoundingClientRect();
      const open = time() - start;
      act("add");
      for (const [id, value] of Object.entries({ w: 300, h: 58, x: 418, y: 402 })) {
        el(id).value = value;
        el(id).dispatchEvent(new Event("change"));
      }
      await tick();
      const before = time();
      act("find");
      await wait(() => !el("all").hidden || !el("finish").hidden);
      el("hits").getBoundingClientRect();
      const find = time() - before;
      if (el("hits").children.length !== 17) throw new Error("Wrong number of copies");
      act("all");
      await tick();
      const checking = time();
      act("finish");
      await wait(() => !el("save").hidden);
      el("canvas").getBoundingClientRect();
      const preview = time() - checking;
      if (!el("count").textContent.includes("313,200")) throw new Error("Coverage mismatch");
      const ms = value => +value.toFixed(2);
      return { open: ms(open), find: ms(find), preview: ms(preview), total: ms(open + find + preview) };
    });
    if (i >= 0) samples.push(result);
    if (i === 6) break;
    await page.click("#shot-back");
    await page.click("#shot-clear");
    await page.click("#shot-close");
  }
  const [download] = await Promise.all([page.waitForEvent("download"), page.click("#shot-save")]);
  const bytes = await readFile(await download.path());
  const { w, h, rgba } = decode(bytes);
  assert.equal(w, 3840);
  assert.equal(h, 2160);
  let found = 0;
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) for (const offset of [402, 497]) {
    for (let y = 0; y < 58; y++) for (let x = 0; x < 300; x++) {
      const n = 4 * ((j * 720 + offset + y) * w + i * 1280 + 418 + x);
      if (rgba[n] === 38 && rgba[n + 1] === 35 && rgba[n + 2] === 70 && rgba[n + 3] === 255) found++;
    }
  }
  assert.equal(found, 313200);
  assert.deepEqual(errors, []);
  const median = Object.fromEntries(Object.keys(samples[0]).map(k => [k, samples.map(s => s[k]).sort((a, b) => a - b)[3]]));
  const all = { engine, version: browser.version(), w, h, inputBytes, outputBytes: bytes.length, masks: 18,
    verifiedPixels: found, unit: "ms", warmup: 1, runs: 7, median, samples };
  if (report) {
    await writeFile(report, JSON.stringify(all, null, 2) + "\n");
    console.log(engine, found, JSON.stringify(median));
  } else console.log(JSON.stringify(all, null, 2));
} finally {
  await browser.close();
}
