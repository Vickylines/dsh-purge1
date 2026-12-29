// Optional interaction checks. All data below is fictional and all actions are local.
import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium, firefox, webkit } from "playwright-core";

const [engine = "chromium", standalone] = process.argv.slice(2);
const url = standalone ? pathToFileURL(resolve(standalone)) : new URL("index.html", import.meta.url);
const browser = await ({ chromium, webkit, firefox })[engine].launch({
  executablePath: engine === "chromium" ? process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH : undefined,
});
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  const issues = [];
  page.on("pageerror", e => issues.push(e.message));
  page.on("console", m => { if (m.type() === "error") issues.push(m.text()); });
  await page.route(/^https?:/, route => {
    issues.push(route.request().url());
    return route.abort();
  });
  // Capture writes in memory so this test never replaces the system clipboard.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", { value: {
      async writeText(text) { window.lastWrite = text; },
    } });
  });
  await page.goto(url.href);
  const field = name => page.locator("#" + name);
  assert.ok(await field("copy").isDisabled());
  await field("story").fill("Aster failed. Contact dev@example.test.");
  await field("expected").fill("Aster should notify dev@example.test.");
  await field("story").focus();
  await field("story").evaluate(el => el.setSelectionRange(0, 5));
  await field("mask").click();
  await field("log").fill("HTTP/2 503 /home/tester/private\nETIMEDOUT ETIMEDOUT");
  await field("sample").click();
  await field("language").click();
  assert.match(await field("story").inputValue(), /Northbank/);
  await field("sample").click();
  assert.equal(await field("terms").inputValue(), "Aster");
  await field("peek").click();
  assert.ok(await field("source").isHidden());
  assert.equal(await field("preview").locator("mark").count(), 4);
  await field("copy").click();
  const clipboard = await page.evaluate(() => window.lastWrite);
  const saved = page.waitForEvent("download");
  await field("download").click();
  const downloaded = await readFile(await (await saved).path(), "utf8");
  assert.equal(downloaded, clipboard);
  assert.doesNotMatch(downloaded, /dev@|Aster|tester|private/);
  assert.equal(downloaded.match(/ETIMEDOUT/g).length, 1);
  assert.match(downloaded, /HTTP 503/);
  for (const width of [1366, 841, 840, 390, 320]) {
    await page.setViewportSize({ width, height: 700 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), width);
  }
  await field("peek").click();
  await field("reset").click();
  await field("confirm").click();
  assert.equal(await field("story").inputValue(), "");
  assert.equal(await field("log").inputValue(), "");
  assert.ok(await field("copy").isDisabled());
  assert.deepEqual(issues, []);
  console.log(engine, "local editing, example, clipboard, download, narrow layouts and reset passed");
} finally {
  await browser.close();
}
