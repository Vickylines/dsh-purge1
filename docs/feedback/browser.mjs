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
  const category = key => field("counts").locator('[data-kind="' + key + '"]');
  const pick = () => page.evaluate(() => {
    const box = document.activeElement;
    return [box.id, box.value.slice(box.selectionStart, box.selectionEnd)];
  });
  const chooseText = (word, first = true) => page.evaluate(({ word, first }) => {
    const body = document.querySelector("#preview p");
    const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
    let node = walker.nextNode();
    while (node) {
      if (node.data.includes(word) && (first || !node.parentElement.closest("mark"))) {
        const start = node.data.indexOf(word);
        const range = document.createRange();
        range.setStart(node, start);
        range.setEnd(node, start + word.length);
        getSelection().removeAllRanges();
        getSelection().addRange(range);
        return;
      }
      node = walker.nextNode();
    }
    throw new Error("Test phrase missing");
  }, { word, first });
  const clear = async () => { await field("reset").click(); await field("confirm").click(); };
  await page.setViewportSize({ width: 1120, height: 860 });
  const raw = " \n👩🏽‍💻 Green side. Ａ＠ＳＩＴＥ．ＴＥＳＴ sent to b@site.test. Aster log.";
  await field("story").fill(raw);
  await field("expected").fill("A@SITE.TEST expected green line.");
  await field("log").fill("EPIPE EPIPE private HTTP/2 410");
  await field("codes-panel").locator("summary").click();
  assert.equal(await field("signal-count").textContent(), "2 / 2");
  assert.equal(await field("signal-choices").locator("label").first().textContent(), "EPIPE (2)");
  await field("exclude").click();
  assert.equal(await field("signal-count").textContent(), "0 / 2");
  assert.equal(await field("preview").locator(".hints").count(), 0);
  await field("include").click();
  await field("signal-choices").locator("input").last().uncheck();
  assert.equal(await field("preview").locator(".hints").textContent(), "EPIPE");
  await field("terms-panel").locator("summary").click();
  await field("fold").check();
  await chooseText("Green");
  await field("mask-draft").click();
  assert.equal(await field("terms").inputValue(), "Green");
  assert.equal(await category("custom").textContent(), "Custom × 2");
  await chooseText("Email 1");
  await field("mask-draft").click();
  assert.equal(await field("terms").inputValue(), "Green");
  await chooseText("Aster", false);
  await field("mask-draft").click();
  assert.equal(await field("terms").inputValue(), "Green\nAster");
  await field("sample").click();
  await field("exclude").evaluate(el => el.click());
  await field("sample").click();
  assert.equal(await field("story").inputValue(), raw);
  assert.equal(await field("signal-count").textContent(), "1 / 2");
  assert.ok(await field("fold").isChecked());
  await field("undo").click();
  assert.equal(await field("terms").inputValue(), "Green");
  await field("peek").click();
  await category("email").click();
  assert.equal(await field("position").textContent(), "What happened  1 / 3");
  await field("peers").check();
  assert.equal(await field("preview").locator("mark.peer").count(), 1);
  await field("after").click();
  assert.equal(await field("position").textContent(), "Expected result  2 / 2");
  assert.equal(await field("preview").locator("mark.current").textContent(), "[Email 1]");
  await page.emulateMedia({ media: "print" });
  for (const id of ["inspect", "draft-edits", "source", "counts", "undo", "message"]) {
    assert.ok(await field(id).isHidden(), id + " must be excluded from printing");
  }
  assert.ok(await field("preview").isVisible());
  await page.emulateMedia({ media: "screen" });
  await field("copy").click();
  const output = await page.evaluate(() => window.lastWrite);
  assert.doesNotMatch(output, /green|410|ＳＩＴＥ|site\.test|private|1 \/ 2/i);
  assert.match(output, /Aster/);
  assert.match(output, /EPIPE/);
  await field("locate").click();
  assert.deepEqual(await pick(), ["expected", "A@SITE.TEST"]);
  await field("before").click();
  await field("locate").click();
  assert.deepEqual(await pick(), ["story", "Ａ＠ＳＩＴＥ．ＴＥＳＴ"]);
  await field("peers").uncheck();
  await field("after").press("ArrowRight");
  assert.equal(await field("position").textContent(), "What happened  2 / 3");
  await field("after").press("Escape");
  assert.ok(await field("inspect").isHidden());
  assert.equal(await page.evaluate(() => document.activeElement.dataset.kind), "email");
  await field("preview").locator("mark").first().press("Enter");
  assert.equal(await field("position").textContent(), "What happened  1 / 2");
  await field("undo").click();
  assert.equal(await field("terms").inputValue(), "");
  assert.ok(await field("undo").isHidden());
  await clear();
  const longName = "岸".repeat(2050);
  await field("story").fill(longName);
  await field("peek").click();
  await chooseText(longName);
  await field("mask-draft").click();
  assert.ok(await field("source").isHidden());
  assert.equal(await field("terms").inputValue(), "");
  await field("sample").click();
  await field("sample").click();
  assert.ok(await field("source").isHidden());
  assert.equal(await field("story").inputValue(), longName);
  await clear();
  await field("log").fill("EACCES");
  await field("codes-panel").locator("summary").click();
  await field("exclude").click();
  assert.ok(await field("copy").isDisabled());
  assert.ok(await field("download").isDisabled());
  await field("include").click();
  assert.ok(await field("copy").isEnabled());
  await clear();
  await field("terms-panel").locator("summary").click();
  await field("terms").fill("茶");
  await field("story").fill("茶 ".repeat(5120));
  await field("expected").fill("茶");
  assert.equal(await field("preview").locator("mark").count(), 96);
  await field("preview").locator("mark").last().click();
  await field("after").click();
  assert.equal(await field("preview").locator("mark.current").getAttribute("data-number"), "96");
  assert.equal(await field("preview").locator("mark").count(), 97);
  await category("custom").click();
  await field("before").click();
  await field("locate").click();
  assert.deepEqual(await pick(), ["expected", "茶"]);
  await field("before").click();
  await field("locate").click();
  assert.deepEqual(await pick(), ["story", "茶"]);
  assert.equal(await field("story").evaluate(el => el.selectionEnd), 10239);
  await page.waitForTimeout(120);
  const y = await field("story").evaluate(el => [el.scrollTop, el.scrollHeight, el.clientHeight]);
  assert.ok(y[0] + y[2] >= y[1] - 64, JSON.stringify(y));
  await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
  for (const id of ["story", "expected", "terms", "log", "manual"]) assert.equal(await field(id).inputValue(), "");
  for (const id of ["counts", "excerpt", "preview", "signal-choices"]) assert.equal(await field(id).textContent(), "");
  assert.ok(await field("undo").isHidden());
  assert.deepEqual(issues, []);
  console.log(engine, "local editing, example, review, clipboard, download, layouts, masks, dense positions and reset passed");
} finally {
  await browser.close();
}
