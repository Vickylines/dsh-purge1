// Measure only the two matching methods, after obtaining the opaque pixels.
import "./marks.js";
import "./twins.js";

function study() {
  const width = 3840, height = 2160;
  const box = { x: 143, y: 187, w: 311, h: 62 };
  const names = ["receipt", "varied", "stripes", "uniform"];
  const median = a => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
  const pixels = new Uint32Array(width * height);
  const rows = FeedbackTwins.rows, locate = FeedbackTwins.locate;
  function rect(x, y, w, h, color) {
    for (let j = y; j < y + h; j++) pixels.fill(color, j * width + x, j * width + x + w);
  }
  function scene(kind) {
    const dark = 0xff30302c, white = 0xffffffff;
    pixels.fill(white);
    if (kind === "uniform") return { reason: "uniform", hits: [] };
    if (kind === "varied") {
      for (let i = 0; i < pixels.length; i++) pixels[i] = 0xff000000 | Math.imul(i ^ i >>> 12, 12768769);
    }
    if (kind === "stripes") for (let j = 0; j < height; j += 2) rect(0, j, width, 1, dark);
    const hits = [];
    for (let y = box.y; y < height - 80; y += 314) for (let x = box.x; x < width - 340; x += 733) {
      const same = (x + y) % 3 === 0;
      rect(x, y, box.w, box.h, white);
      for (let i = 0; i < 27; i++) rect(x + 8 + i * 10, y + 16 + (i % 4) * 2, 6, 31 - (i % 4) * 2, dark);
      if (kind === "stripes") rect(x + 187, y + 8, 1, 1, same ? dark : white);
      else rect(x + 187, y + 8, 1, 1, same ? 0xff628345 : 0xff628344);
      if (same && (x !== box.x || y !== box.y)) hits.push({ x, y, w: box.w, h: box.h });
    }
    return { reason: "found", hits };
  }
  const data = {};
  for (const name of names) {
    const expected = scene(name);
    const samples = { rows: [], locate: [] };
    for (let i = -2; i < 11; i++) {
      for (const algorithm of i % 2 ? [rows, locate] : [locate, rows]) {
        const start = performance.now();
        const iter = algorithm(pixels, width, height, box, [box], 99);
        let answer;
        do { answer = iter.next(); } while (!answer.done);
        const elapsed = performance.now() - start;
        if (JSON.stringify(answer.value) !== JSON.stringify(expected)) throw new Error("Wrong positions for " + name);
        if (i >= 0) samples[algorithm === rows ? "rows" : "locate"].push(+elapsed.toFixed(3));
      }
    }
    data[name] = { matches: expected.hits.length, rows: median(samples.rows), locate: median(samples.locate), samples };
  }
  return { width, height, box, warmup: 2, runs: 11, unit: "ms", data };
}
const [engine = "node", file, output] = process.argv.slice(2);
let result;
if (engine === "node") result = { engine, version: process.versions.node, ...study() };
else {
  const { pathToFileURL } = await import("node:url");
  const { resolve } = await import("node:path");
  const { chromium, firefox, webkit } = await import("playwright-core");
  const browser = await ({ chromium, firefox, webkit })[engine].launch({
    executablePath: engine === "chromium" ? process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH : undefined,
  });
  try {
    const page = await browser.newPage();
    await page.goto(file ? pathToFileURL(resolve(file)).href : new URL("index.html", import.meta.url).href);
    result = { engine, version: browser.version(), ...await page.evaluate(study) };
  } finally {
    await browser.close();
  }
}
const json = JSON.stringify(result, null, 2);
if (output) {
  const { writeFile } = await import("node:fs/promises");
  await writeFile(output, json + "\n");
  for (const [name, item] of Object.entries(result.data)) console.log(engine, name, item.matches, item.rows, item.locate);
} else console.log(json);
