// Compare two locally built HTML files. All inputs below are synthetic.
import { strict as assert } from "node:assert";
import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium, firefox, webkit } from "playwright-core";

const [engine, before, after, save] = process.argv.slice(2);
const browser = await ({ chromium, firefox, webkit })[engine].launch({
  executablePath: engine === "chromium" ? process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH : undefined,
});
try {
  const viewport = { width: 1280, height: 820 };
  const page = await browser.newPage({ viewport, reducedMotion: "reduce" });
  await page.route(/^https?:/, route => route.abort());
  const issues = [];
  page.on("pageerror", err => issues.push(err.message));
  const cases = {
    repeatedLog: { edits: 30, bytes: 524288, labels: 2 },
    denseText: { edits: 3, bytes: 0, labels: 5120 },
  };
  const entries = {};
  for (const [name, file] of Object.entries({ before, after })) {
    entries[name] = {
      sha256: createHash("sha256").update(await readFile(file)).digest("hex"),
      samples: [],
    };
  }
  const reference = {};
  for (let trial = 0; trial <= 6; trial++) {
    for (const key of (trial % 2 ? ["before", "after"] : ["after", "before"])) {
      const file = key === "before" ? before : after;
      await page.goto(pathToFileURL(resolve(file)).href);
      const result = {};
      for (const [scenario, config] of Object.entries(cases)) {
        const reading = await page.evaluate(({ edits, bytes, labels }) => {
          const id = name => document.getElementById(name);
          const fill = (name, value) => {
            id(name).value = value;
            id(name).dispatchEvent(new Event("input", { bubbles: true }));
          };
          const row = "fixture HTTP 503 ETIMEDOUT loading 42 EPIPE . . . . . .\n";
          const log = row.repeat(Math.ceil(bytes / row.length)).slice(0, bytes);
          const line = labels === 2 ? "Send Aster logs to pat@example.test " : "茶 ".repeat(labels);
          fill("log", log);
          fill("terms", labels === 2 ? "Aster" : "茶");
          fill("story", line + "0");
          const preview = id("preview");
          let height = preview.offsetHeight;
          const start = performance.now();
          for (let i = 1; i <= edits; i++) {
            fill("story", line + i);
            height += preview.offsetHeight;
          }
          const elapsed = performance.now() - start;
          return {
            ms: +elapsed.toFixed(2),
            nodes: preview.querySelectorAll("mark").length,
            preview: preview.textContent,
            height,
          };
        }, config);
        assert.ok(reading.height > 0);
        assert.equal(reading.preview.match(/〔/g).length, config.labels);
        if (config.bytes) assert.match(reading.preview, /HTTP 503.*ETIMEDOUT.*EPIPE/);
        reference[scenario] ??= reading.preview;
        assert.equal(reading.preview, reference[scenario], key + " preview changed");
        result[scenario] = { ms: reading.ms, marks: reading.nodes };
      }
      if (trial) entries[key].samples.push(result);
    }
  }
  assert.deepEqual(issues, []);
  for (const [name, entry] of Object.entries(entries)) {
    entry.medianMs = {};
    for (const scenario of Object.keys(cases)) {
      const sorted = entry.samples.map(s => s[scenario].ms).sort((a, b) => a - b);
      entry.medianMs[scenario] = +((sorted[2] + sorted[3]) / 2).toFixed(2);
    }
    console.log(engine, name, entry.medianMs);
  }
  if (save) await writeFile(save, JSON.stringify({
    engine, version: browser.version(), viewport, cases, warmups: 1, trials: 6, previewMatched: true, entries,
  }, null, 2) + "\n");
} finally {
  await browser.close();
}
