import test from "node:test";
import assert from "node:assert/strict";
import "./draft.js";

const { compose, diagnose, words, limits } = globalThis.FeedbackDraft;
const report = (story, rest = {}) => compose({ story, ...rest });
const missing = (value, ...terms) => {
  const serialized = JSON.stringify(value);
  for (const term of terms) assert.ok(!serialized.includes(term), "unexpected source text " + term);
};

test("only known codes leave a log, in order, with repeats removed", () => {
  const log = [
    "account demo@example.test at /home/fixture/report",
    "HTTP/1.1 502 upstream",
    "GET https://example.invalid/path?name=confidential ETIMEDOUT",
    "ETIMEDOUT HTTP 502 HTTP/2 429 HTTP 201",
    "unknown EREDACTED ENOENT_BUT_SOMETHING_LONGER",
  ].join("\n");
  const sheet = compose({ log });
  assert.deepEqual(sheet.hints, ["HTTP 502", "ETIMEDOUT", "HTTP 429"]);
  assert.ok(sheet.hasContent);
  missing(sheet, "fixture", "demo@", "example.", "confidential", "ERE", "unknown", "201", "ENOENT");
});

test("an arbitrary log, category or environment cannot become output", () => {
  const sheet = compose({ log: "https://example.invalid", category: "constructor", system: "__proto__" });
  assert.equal(sheet.hasContent, false);
  assert.equal(sheet.markdown, "");
  assert.deepEqual(compose({ system: "mac" }).hints, []);
  assert.equal(compose({ system: "mac" }).markdown, "");
});

test("aliases are consistent across fields, scoped to one draft", () => {
  const sheet = report("A a@example.test  B b@example.test", {
    expected: "C a@example.test  D /Users/person/work", system: "windows",
  });
  assert.equal(sheet.replacements, 4);
  assert.deepEqual(sheet.counts.map(x => [x.key, x.count]), [["email", 3], ["path", 1]]);
  assert.equal(sheet.markdown.match(/〔邮箱 1〕/g).length, 2);
  assert.match(report("B b@example.test").markdown, /〔邮箱 1〕/);
  missing(sheet, "a@example", "b@example", "person");
});

test("replace only the chosen words and keep normal spelling", () => {
  const sheet = report("Northbank and NorthBank. Item a.b and axb, [C++] and 北岸。", {
    terms: " \nNorthbank\n北岸\nNorthbank\na.b\n[C++]\n",
  });
  missing(sheet, "Northbank", "a.b", "[C++]", "北岸");
  assert.match(sheet.markdown, /NorthBank/);
  assert.match(sheet.markdown, /axb/);
  assert.equal(sheet.replacements, 4);
});

test("overlapping rules cover the entire match without losing the next line", () => {
  const sheet = report("ababa x+demo@example.test\nDone", { terms: "aba\ndemo" });
  missing(sheet, "aba", "bab", "@example", "demo", "x+");
  assert.equal(sheet.replacements, 2);
  assert.match(sheet.markdown, /Done/);
});

test("credential lines keep neither values nor fragments", () => {
  for (const name of ["Authorization", "Cookie", "Set-Cookie", "X-Api-Key",
    "password", "secret", "api_key", "access_token", "sessionId",
    "refresh-token", "token", "client_secret", "密钥", "会话标识"]) {
    const sheet = report(name + ": value belonging to Pat; other data\nNext line");
    missing(sheet, "belonging", "Pat", "other data");
    assert.match(sheet.markdown, /Next line/);
  }
});

test("copied secrets span lines, and a private-key fixture can be truncated", () => {
  for (const story of [
    "prompt: first\nsecond\nthird",
    'requestBody: {\n"one": "entry",\n"two": "second"\n}',
    "聊天记录：\nsecond",
    "password:\nsecond",
    "-----BEGIN " + "PRIVATE KEY-----\nsecond",
    "-----BEGIN " + "PRIVATE KEY-----\nsecond\n-----END " + "PRIVATE KEY-----\nVisible",
  ]) missing(report(story), "second", "first", "entry");
  const after = report("-----BEGIN " + "PRIVATE KEY-----\nexample\n-----END " + "PRIVATE KEY-----\nVisible");
  assert.match(after.markdown, /Visible/);
});

test("email, query strings, paths and addresses are replaced in prose", () => {
  for (const [input, fragment] of [
    ["example@testing.invalid", "testing.invalid"],
    ["user+dev@sub.example.test", "user+dev"],
    ["https://user:demo@example.test/a?key=value#fragment", "fragment"],
    ["file:///home/Tester Name/file.txt", "Tester"],
    ["C:\\Users\\Tester Name\\note.txt", "Tester"],
    ["\\\\shared\\project\\account", "account"],
    ["/Users/Tester/Documents/草稿.txt", "Tester"],
    ["/home/jules/Raw data/run", "jules"],
    ["10.20.30.40:9090", "10.20"],
    ["2001:db8::123", "db8"],
    ["+86 131 0000 0000", "131"],
    ["@name_in_text", "name_in_text"],
    ["BearER fictitious-sample", "fictitious"],
  ]) {
    const sheet = report("Input " + input + "\nNext");
    missing(sheet, fragment);
    assert.match(sheet.markdown, /Next/);
  }
});

test("control characters cannot split a field name", () => {
  const result = report("To\u200bken: private value\r\nNext\rThird");
  missing(result, "private value", "\u200b");
  assert.match(result.markdown, /Next\n    Third/);
});

test("literal Markdown and HTML stay in indented code blocks", () => {
  const story = "~~~\n# extra heading\n\n<img src='x'>\n[press](action)\n~~~";
  const sheet = compose({ story, category: "docs" }, "en");
  assert.match(sheet.markdown, /^# Documentation feedback/);
  assert.match(sheet.markdown, /\n    # extra heading\n\n    <img/);
  assert.match(sheet.markdown, /\n    \[press\]\(action\)/);
});

test("normal incident details and non-sensitive version numbers survive", () => {
  const a = "v1.7.20 failed after 2 attempts at 09:41:32. CSV exports still work.";
  const b = "窗口宽度 390 像素。复现 3 次，重启后恢复。";
  assert.equal(report(a + "\n" + b).replacements, 0);
  assert.equal(report(b).blocks[0].parts[0].text, b);
  assert.deepEqual(diagnose("plain text 502 42 enotfound HTTP 200"), []);
});

test("length limits reject an entire oversized edit", () => {
  for (const k of ["story", "expected", "terms", "log"]) {
    assert.throws(() => compose({ [k]: "x".repeat(limits[k] + 1) }), RangeError);
  }
  assert.throws(() => words(Array.from({ length: 41 }, (_, i) => String(i)).join("\n")), RangeError);
  assert.deepEqual(words("Alex\n Alex  \n\n Alex\nKai"), ["Alex", "Kai"]);
});

test("large real-world logs retain a bounded set of hints", () => {
  const line = "EACCES EACCES test@example.test HTTP/2 401\n";
  const log = line.repeat(Math.floor(limits.log / line.length));
  assert.deepEqual(diagnose(log), ["EACCES", "HTTP 401"]);
  assert.ok(compose({ log }).markdown.length < 100);
});

test("a URL is not a drive path and separate links keep the text between them", () => {
  const text = "https://example.test/a failed but https://example.test/b succeeded";
  const result = compose({ story: text }, "en");
  assert.equal(result.replacements, 2);
  assert.match(result.markdown, /\[Link 1\] failed but \[Link 2\] succeeded/);
  assert.equal(report(" https://example.test ".repeat(500)).replacements, 500);
});

test("repeated and nested custom words stay bounded on a full draft", () => {
  const terms = Array.from({ length: limits.words }, (_, i) => "岸".repeat(i + 1)).join("\n");
  const result = compose({ story: "岸".repeat(limits.story), terms });
  assert.equal(result.replacements, 1);
  missing(result, "岸");
});

test("private data outside the language dictionary cannot replace a fixed heading", () => {
  const sheet = compose({ category: "private-name", system: "workstation-lab", story: "Observed a blank screen." }, "en");
  missing(sheet, "private-name", "workstation-lab");
  assert.equal(sheet.title, "General feedback");
});
