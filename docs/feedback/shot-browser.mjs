// Run with playwright-core and a local browser. All attachments are synthetic.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium, firefox, webkit } from "playwright-core";
import { fixture, inspect, decode } from "./test-image.mjs";

const [engine = "chromium", file] = process.argv.slice(2);
const url = file ? pathToFileURL(resolve(file)) : new URL("index.html", import.meta.url);
const browser = await ({ chromium, firefox, webkit })[engine].launch({
  executablePath: engine === "chromium" ? process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH : undefined,
});
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  page.setDefaultTimeout(18000);
  const problems = [];
  page.on("pageerror", e => problems.push(e.message));
  page.on("console", message => { if (message.type() === "error") problems.push(message.text()); });
  await page.route(/^https?:/, route => {
    problems.push(route.request().url());
    return route.abort();
  });
  await page.goto(url.href);
  const el = id => page.locator("#shot-" + id);
  const click = id => el(id).click();
  const visible = id => el(id).waitFor({ state: "visible" });
  const text = id => el(id).textContent();
  const fields = ["x", "y", "w", "h"];
  const read = async () => Object.fromEntries(await Promise.all(fields.map(async k => [k, Number(await el(k).inputValue())])));
  const edit = async (field, n) => {
    await el(field).fill(String(n));
    await el(field).press("Enter");
  };
  const set = async box => {
    for (const k of ["w", "h", "x", "y"]) await edit(k, box[k]);
    assert.deepEqual(await read(), box);
  };
  const item = fixture(347, 233, "Northbank private metadata");
  const upload = { name: "northbank-private.png", mimeType: "image/png", buffer: item.bytes };
  async function load() {
    await el("file").setInputFiles(upload);
    await page.waitForFunction(() => document.querySelector("#shot-size").textContent === "347 × 233");
    assert.equal(await el("finish").isDisabled(), true);
  }
  async function download(name) {
    await click("finish");
    await visible("save");
    const [download] = await Promise.all([page.waitForEvent("download"), click("save")]);
    assert.equal(download.suggestedFilename(), name);
    const result = await readFile(await download.path());
    assert.equal(result.includes("Northbank"), false);
    return result;
  }
  await click("launch");
  await click("email");
  await click("find");
  await visible("all");
  assert.equal(await el("hits").locator("div").count(), 1);
  assert.ok(await el("finish").isHidden());
  assert.equal(await text("status"), "300 × 58 px");
  await page.keyboard.press("Escape");
  assert.equal(await el("list").locator("option").count(), 1);
  assert.equal(await el("crop").evaluate(canvas => canvas.width), 0);
  await click("find");
  await click("all");
  assert.equal(await el("list").locator("option").count(), 2);
  assert.deepEqual(await read(), { x: 318, y: 465, w: 300, h: 58 });
  await click("undo");
  assert.equal(await el("list").locator("option").count(), 1);
  await click("redo");
  await click("name");
  const demo = decode(await download("遮挡截图.png"));
  assert.equal(demo.w, 1080);
  assert.equal(demo.h, 656);
  assert.match(await text("count"), /52,160/);
  await click("back");
  await load();
  await click("add");
  const first = { x: 11, y: 7, w: 72, h: 12 };
  await set(first);
  await click("add");
  const second = { x: 63, y: 12, w: 211, h: 16 };
  await set(second);
  await click("add");
  const last = { x: 346, y: 232, w: 1, h: 1 };
  await set(last);
  const signed = await download("遮挡截图.png");
  inspect(signed, item, [first, second, last]);
  assert.match(await text("count"), /4,101/);
  await click("back");
  await click("remove");
  await click("undo");
  assert.deepEqual(await read(), last);
  await click("redo");
  assert.deepEqual(await read(), second);
  await el("canvas").focus();
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Shift+ArrowRight");
  assert.deepEqual(await read(), { x: 73, y: 11, w: 211, h: 16 });
  await page.keyboard.press("Control+z");
  assert.deepEqual(await read(), { ...second, y: 11 });
  await page.keyboard.press("Control+Shift+z");
  assert.deepEqual(await read(), { ...second, y: 11, x: 73 });
  await el("list").selectOption("0");
  await click("remove");
  await click("remove");
  assert.ok(await el("finish").isDisabled());
  console.log("Synthetic alpha pixels, overlapping rectangles, edge pixel, metadata, keys and history");

  // Map a drag through the visible, scrolled DOM rectangle at each zoom level.
  const canvas = el("canvas");
  async function drag(a, b) {
    const box = await canvas.boundingBox();
    const point = ([x, y]) => [box.x + x * box.width / item.w, box.y + y * box.height / item.h];
    await page.mouse.move(...point(a));
    await page.mouse.down();
    await page.mouse.move(...point(b), { steps: 4 });
    await page.mouse.up();
  }
  function near(r, want) {
    for (const k of fields) assert.ok(Math.abs(r[k] - want[k]) <= 2, k + ": " + JSON.stringify({ r, want }));
  }
  for (const zoom of ["0", "1", "2", "4"]) {
    await el("zoom").selectOption(zoom);
    await drag([111, 61], [42, 17]);
    near(await read(), { x: 42, y: 17, w: 69, h: 44 });
    await drag([78, 38], [90, 48]);
    const moved = await read();
    near(moved, { x: 54, y: 27, w: 69, h: 44 });
    await drag([moved.x, moved.y], [18, 12]);
    const resized = await read();
    near(resized, { x: 18, y: 12, w: 105, h: 59 });
    await click("remove");
  }
  await click("pan");
  await drag([162, 88], [20, 20]);
  const offset = await el("viewport").evaluate(node => [node.scrollLeft, node.scrollTop]);
  assert.ok(offset[0] > 100 && offset[1] > 50);
  await click("pan");
  await drag([181, 101], [230, 137]);
  const position = await read();
  near(position, { x: 181, y: 101, w: 49, h: 36 });
  inspect(await download("遮挡截图.png"), item, [position]);
  await click("back");
  await click("close");
  assert.equal(await el("canvas").evaluate(c => c.width), 0);
  console.log("Drag, move and resize at fit, 100%, 200%, 400%, pan and export");

  await page.click("#sample");
  await click("launch");
  assert.equal(await text("size"), "1080 × 656");
  assert.ok(await el("finish").isDisabled());
  await click("name");
  await page.keyboard.press("Escape");
  await page.locator("#shot").waitFor({ state: "hidden" });
  await page.click("#sample");
  await page.click("#language");
  await click("launch");
  assert.deepEqual(await read(), position);
  assert.equal(await el("list").locator("option").textContent(), "Mask 1");
  inspect(await download("masked.png"), item, [position]);
  await click("back");
  await el("file").setInputFiles({ name: "empty.png", mimeType: "image/png", buffer: Buffer.alloc(0) });
  await page.waitForFunction(() => document.querySelector("#shot-status").classList.contains("problem"));
  assert.deepEqual(await read(), position);
  assert.equal(await text("size"), "347 × 233");
  await click("clear");
  assert.equal(await text("size"), "1080 × 656");
  await page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 800;
    canvas.height = 256;
    const blob = await new Promise(done => canvas.toBlob(done, "image/jpeg"));
    const paste = new Event("paste", { bubbles: true, cancelable: true });
    Object.defineProperty(paste, "clipboardData", { value: { files: [new File([blob], "Example.jpg", { type: blob.type })] } });
    document.querySelector("#shot").dispatchEvent(paste);
    if (!paste.defaultPrevented) throw new Error("Paste was not consumed");
  });
  await page.waitForFunction(() => document.querySelector("#shot-size").textContent === "800 × 256");
  await click("add");
  const jpeg = decode(await download("masked.png"));
  assert.equal(jpeg.w, 800);
  assert.equal(jpeg.h, 256);
  await click("close");
  await page.click("#reset");
  await page.click("#confirm");
  await click("launch");
  assert.equal(await text("size"), "1080 × 656");
  assert.ok(await el("finish").isDisabled());
  console.log("Draft isolation, language, failed read, JPEG paste, clear and reset");

  // Resolve a slow file read only after closing and reopening the dialog.
  await page.evaluate(() => {
    const readFile = File.prototype.arrayBuffer;
    File.prototype.arrayBuffer = async function () {
      File.prototype.arrayBuffer = readFile;
      await new Promise(done => { window.resumeRead = done; });
      const result = await readFile.call(this);
      window.readReturned = true;
      return result;
    };
  });
  await el("file").setInputFiles(upload);
  await page.waitForFunction(() => Boolean(window.resumeRead));
  await click("close");
  await click("launch");
  await page.evaluate(() => window.resumeRead());
  await page.waitForFunction(() => window.readReturned);
  await click("email");
  assert.equal(await text("size"), "1080 × 656");

  // Hold a generated PNG while the user returns to a different source.
  await page.evaluate(() => {
    const encode = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function (done, type) {
      HTMLCanvasElement.prototype.toBlob = encode;
      encode.call(this, blob => { window.resumeEncode = () => done(blob); }, type);
    };
  });
  await click("finish");
  await page.waitForFunction(() => Boolean(window.resumeEncode));
  await click("close");
  await click("launch");
  await load();
  await page.evaluate(() => window.resumeEncode());
  await click("add");
  const added = await read();
  inspect(await download("masked.png"), item, [added]);
  await click("back");

  // A changed pixel in the masked region must keep the download action hidden.
  await page.evaluate(({ x, y }) => {
    const encode = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function (done, type) {
      HTMLCanvasElement.prototype.toBlob = encode;
      const context = this.getContext("2d");
      context.fillStyle = "#272346";
      context.fillRect(x, y, 1, 1);
      encode.call(this, done, type);
    };
  }, added);
  await click("finish");
  await page.waitForFunction(() => document.querySelector("#shot-status").classList.contains("problem"));
  assert.ok(await el("save").isHidden());
  inspect(await download("masked.png"), item, [added]);
  await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
  await click("launch");
  assert.equal(await text("size"), "1080 × 656");
  assert.ok(await el("finish").isDisabled());
  await click("close");
  console.log("Pending file read, stale download, pixel corruption and page reset");
  assert.deepEqual(problems, []);
} finally {
  await browser.close();
}
