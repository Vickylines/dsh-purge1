import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium, firefox, webkit } from "playwright-core";
import { decode } from "./test-image.mjs";

async function checkOrientation(page) {
  const jpeg = Buffer.from(await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 480;
    c.height = 320;
    const ctx = c.getContext("2d");
    ["#ff0000", "#00ff00", "#0000ff", "#ffff00"].forEach((color, i) => {
      ctx.fillStyle = color;
      ctx.fillRect((i % 2) * 240, Math.floor(i / 2) * 160, 240, 160);
    });
    return c.toDataURL("image/jpeg", .96).split(",")[1];
  }), "base64");
  const color = (r, g) => r > 220 ? (g > 200 ? "Y" : "R") : g > 200 ? "G" : "B";
  const order = ["RGBY", "GRYB", "YBGR", "BYRG", "RBGY", "BRYG", "YGBR", "GYRB"];
  for (let i = 1; i <= 8; i++) {
    // The single EXIF entry specifies orientation. The four colour samples
    // must be in the corresponding corners after the entry has gone.
    const info = Buffer.from("ffe100224578696600004d4d002a00000008000101120003000000010000000000000000", "hex");
    info.writeUInt16BE(i, 28);
    const bytes = Buffer.concat([jpeg.subarray(0, 2), info, jpeg.subarray(2)]);
    const data = await page.evaluate(async input => {
      const bytes = Uint8Array.from(atob(input), c => c.charCodeAt(0));
      const image = await FeedbackPicture.open(new Blob([bytes], { type: "image/jpeg" }));
      const proof = await FeedbackPicture.finish(image, [{ x: 77, y: 32, w: 80, h: 44 }]);
      image.close();
      proof.bitmap.close();
      const png = new Uint8Array(await proof.blob.arrayBuffer());
      return btoa(Array.from(png, b => String.fromCharCode(b)).join(""));
    }, bytes.toString("base64"));
    const { rgba, w, h } = decode(Buffer.from(data, "base64"));
    assert.equal(w, i >= 5 ? 320 : 480);
    assert.equal(h, i >= 5 ? 480 : 320);
    let corners = "";
    for (const y of [5, h - 6]) for (const x of [5, w - 6]) corners += color(...rgba.subarray(4 * (y * w + x), 4 * (y * w + x) + 3));
    assert.equal(corners, order[i - 1]);
  }
}
const [engine = "chromium", file] = process.argv.slice(2);
const url = file ? pathToFileURL(resolve(file)) : new URL("index.html", import.meta.url);
const browser = await ({ chromium, firefox, webkit })[engine].launch({
  executablePath: engine === "chromium" ? process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH : undefined,
});
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, reducedMotion: "reduce" });
  page.setDefaultTimeout(20000);
  const problems = [];
  page.on("pageerror", e => problems.push(e.message));
  page.on("console", message => { if (message.type() === "error") problems.push(message.text()); });
  await page.route(/^https?:/, route => {
    problems.push(route.request().url());
    return route.abort();
  });
  await page.goto(url.href);
  await checkOrientation(page);
  console.log("Eight JPEG orientations, dimensions and colour order");
  const at = id => page.locator("#shot-" + id);
  const click = id => at(id).click();
  const count = () => at("list").locator("option").count();
  const wait = id => at(id).waitFor({ state: "visible" });
  await click("launch");
  await page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 1137;
    canvas.height = 719;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, 1137, 719);
    for (let i = 0; i < 12; i++) {
      const x = 20 + 241 * (i % 4), y = 42 + 285 * Math.floor(i / 4);
      ctx.fillStyle = "#114360";
      ctx.fillRect(x + 2, y + 3, 94, 8);
      ctx.fillStyle = i === 6 ? "#8c3d23" : "#8c3d22";
      ctx.fillRect(x + 58, y + 12, 1, 1);
    }
    const blob = await new Promise(done => canvas.toBlob(done, "image/png"));
    const paste = new Event("paste", { bubbles: true, cancelable: true });
    Object.defineProperty(paste, "clipboardData", { value: { files: [blob] } });
    document.querySelector("#shot").dispatchEvent(paste);
  });
  await page.waitForFunction(() => document.querySelector("#shot-size").textContent.startsWith("1137 "));
  await click("add");
  for (const [key, value] of Object.entries({ w: 117, h: 17, x: 20, y: 42 })) {
    await at(key).fill(String(value));
    await at(key).press("Enter");
  }
  await at("zoom").selectOption("2");
  await click("find");
  await wait("all");
  assert.equal(await at("hits").locator("div").count(), 10);
  assert.equal(await at("zoom").inputValue(), "2");
  await click("less");
  assert.match(await at("matched").innerText(), /第 10 处/);
  await click("more");
  assert.match(await at("matched").innerText(), /第 1 处/);
  await click("one");
  assert.equal(await count(), 2);
  assert.equal(await at("x").inputValue(), "261");
  await click("find");
  await wait("all");
  assert.equal(await at("hits").locator("div").count(), 9);
  await click("all");
  assert.equal(await count(), 11);
  await click("undo");
  assert.equal(await count(), 2);
  await click("redo");
  await click("find");
  await page.waitForFunction(() => document.querySelector("#shot-status").textContent.includes("差别"));
  assert.equal(await count(), 11);
  assert.equal(await at("zoom").inputValue(), "2");
  await click("finish");
  await wait("save");
  const [saved] = await Promise.all([page.waitForEvent("download"), click("save")]);
  const { rgba, w } = decode(await readFile(await saved.path()));
  for (let i = 0; i < 12; i++) {
    const x = 78 + 241 * (i % 4), y = 54 + 285 * Math.floor(i / 4);
    const start = 4 * (x + y * w);
    assert.deepEqual([...rgba.subarray(start, start + 4)], i === 6 ? [140, 61, 35, 255] : [38, 35, 70, 255]);
  }
  await click("back");
  assert.equal(await at("zoom").inputValue(), "2");
  console.log("Eleven identical regions, one single-pixel change, visible copies, group undo and zoom");
  await click("close");
  await page.click("#reset");
  await page.click("#confirm");
  for (const width of [320, 360, 390, 768, 801, 912, 1024, 1366, 1920]) {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 805 });
    for (const locale of ["zh-CN", "en"]) {
      if (await page.locator("html").getAttribute("lang") !== locale) await page.click("#language");
      await click("launch");
      await click("email");
      await click("find");
      await wait("all");
      assert.equal(await at("hits").locator("div").count(), 1);
      for (const step of ["all", "finish", "back"]) {
        await wait(step);
        assert.equal(await page.evaluate(() => ["shot", "shot-body"].every(id => {
          const el = document.getElementById(id);
          return el.scrollWidth <= el.clientWidth + 1;
        })), true, [width, locale, step].join(" "));
        await click(step);
      }
      await click("close");
      await page.click("#reset");
      await page.click("#confirm");
    }
  }
  console.log("54 edit, review and readback layouts from 320 to 1920 pixels");
  assert.deepEqual(problems, []);
} finally {
  await browser.close();
}
