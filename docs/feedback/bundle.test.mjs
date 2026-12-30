import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, unlink, rmdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import "./draft.js";

const source = async file => (await readFile(new URL(file, import.meta.url), "utf8")).replaceAll("\r\n", "\n");
const build = promisify(execFile);

test("standalone file includes exactly the local assets with a matching policy", async t => {
  const folder = await mkdtemp(join(tmpdir(), "feedback-test-"));
  const output = join(folder, "feedback.html");
  const builder = fileURLToPath(new URL("bundle.mjs", import.meta.url));
  await build(process.execPath, [builder, output]);
  t.after(async () => { await unlink(output); await rmdir(folder); });
  const html = await readFile(output, "utf8");
  await build(process.execPath, [builder, output]);
  assert.equal(await readFile(output, "utf8"), html);
  assert.doesNotMatch(html, /<(script|link|img|iframe)\b[^>]*(src|href)=/i);
  const policy = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
  for (const directive of ["default-src 'none'", "connect-src 'none'", "form-action 'none'", "base-uri 'none'"]) {
    assert.ok(policy.includes(directive));
  }
  assert.doesNotMatch(policy, /unsafe-inline|unsafe-eval/);
  const pieces = Array.from(html.matchAll(/<(style|script)>([\s\S]*?)<\/\1>/g), m => m[2]);
  assert.deepEqual(pieces, await Promise.all(["screen.css", "draft.js", "strings.js", "review.js", "marks.js", "picture.js", "twins.js", "example.js", "surface.js", "screenshot.js", "screen.js"].map(source)));
  for (const piece of pieces) {
    const hash = createHash("sha256").update(piece).digest("base64");
    assert.ok(policy.includes("'sha256-" + hash + "'"));
  }
});

test("each form field uses the same input limit as the draft engine", async () => {
  const html = await source("index.html");
  for (const id of ["story", "expected", "terms", "log"]) {
    const field = html.match(new RegExp('<textarea id="' + id + '"[^>]*>'))[0];
    assert.ok(field.includes('maxlength="' + globalThis.FeedbackDraft.limits[id] + '"'));
    assert.ok(field.includes('autocomplete="off"'));
    assert.ok(field.includes('spellcheck="false"'));
  }
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(tag => tag[1]);
  assert.equal(new Set(ids).size, ids.length);
  for (const [, id] of html.matchAll(/\s(?:for|aria-controls|aria-labelledby|aria-describedby)="([^"]+)"/g)) {
    assert.ok(ids.includes(id), id);
  }
});
