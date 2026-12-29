import test from "node:test";
import assert from "node:assert/strict";
import "./draft.js";

const { inspect, compose, session, limits } = globalThis.FeedbackDraft;
function check(data, expected, language) {
  const { sheet, locations } = inspect(data, language);
  assert.equal(sheet.replacements, expected.length);
  assert.deepEqual(locations.map(({ key, from, to }) => data[key].slice(from, to)), expected);
  for (const location of locations) {
    const { key, part } = location;
    assert.ok(sheet.blocks.find(b => b.key === key).parts[part].kind);
    assert.deepEqual(Object.keys(location).sort(), ["from", "key", "part", "to"]);
  }
  assert.deepEqual(compose(data, language), sheet);
  assert.equal(Object.hasOwn(sheet, "locations"), false);
  return sheet;
}

test("positions include leading whitespace, CRLF, code points and invisible characters", () => {
  const email = "lu\u200b@site.test";
  const data = {
    story: " \r\n  👩🏽‍💻 讨论\r\n请寄给 " + email + "。\n",
    expected: " \t🇨🇦 预览 lu@site.test。 \n",
  };
  const sheet = check(data, [email, "lu@site.test"]);
  assert.ok(sheet.markdown.includes("👩🏽‍💻 讨论\n    请寄给 〔邮箱 1〕。"));
  assert.ok(sheet.markdown.includes("🇨🇦 预览 〔邮箱 1〕。"));
  assert.doesNotMatch(JSON.stringify(sheet), /site\.test|\u200b/);
});

test("full-width punctuation in addresses and paths preserves sentence boundaries", () => {
  const data = {
    story: "送达 Ａ＠ＥＸＡＭＰＬＥ．ＴＥＳＴ，重试 Ｃ：＼Ｕｓｅｒｓ＼ｌｉｎ。再发给 A@EXAMPLE.TEST；完成。",
    expected: "请走 ｈｔｔｐｓ：／／ｄｅｍｏ．ｔｅｓｔ／ａ。谢谢",
  };
  const sheet = check(data, ["Ａ＠ＥＸＡＭＰＬＥ．ＴＥＳＴ", "Ｃ：＼Ｕｓｅｒｓ＼ｌｉｎ", "A@EXAMPLE.TEST",
    "ｈｔｔｐｓ：／／ｄｅｍｏ．ｔｅｓｔ／ａ"]);
  assert.match(sheet.markdown, /〔邮箱 1〕，重试 〔路径 1〕。再发给 〔邮箱 1〕；完成。/);
  assert.match(sheet.markdown, /〔链接 1〕。谢谢/);
});

test("partial matches never leave a broken grapheme or a detached combining mark", () => {
  const person = "👨‍👩‍👧‍👦";
  const data = { story: "  " + person + "，1️⃣ 转去 Cafe\u0301。", terms: "👧\n1\nCafé" };
  const sheet = check(data, [person, "1️⃣", "Cafe\u0301"]);
  assert.ok(sheet.markdown.includes("〔自选词 1〕，〔自选词 2〕 转去 〔自选词 3〕。"));
});

test("case matching is an explicit choice and consistent across both fields", () => {
  const data = { story: "Aster aster Ａｓｔｅｒ", expected: "ASTER", terms: "Aster" };
  check(data, ["Aster", "Ａｓｔｅｒ"]);
  const sheet = check({ ...data, fold: true }, ["Aster", "aster", "Ａｓｔｅｒ", "ASTER"], "en");
  assert.equal(sheet.markdown.match(/\[Custom 1\]/g).length, 4);
  assert.doesNotMatch(JSON.stringify(sheet), /aster/i);
});

test("overlapping custom words and email rules retain one source interval", () => {
  const sheet = check({ story: "Try demo@site.test now", terms: "Try demo\ntest now" }, ["Try demo@site.test now"]);
  assert.equal(sheet.counts[0].key, "email");
  assert.doesNotMatch(JSON.stringify(sheet), /Try|demo|test|now/);
});

test("the session keeps code counts separately from the selected hints", () => {
  const model = session();
  const log = "EPIPE EPIPE HTTP 404 with email a@b.test\nHTTP/2 404\nHTTP 503";
  const codes = model.readLog(log);
  assert.deepEqual(codes, [{ code: "EPIPE", count: 2 }, { code: "HTTP 404", count: 2 }, { code: "HTTP 503", count: 1 }]);
  const first = model.inspect({ omit: new Set(["HTTP 404", "EPIPE"]) });
  assert.strictEqual(first.diagnostics, codes);
  assert.deepEqual(first.sheet.hints, ["HTTP 503"]);
  assert.doesNotMatch(JSON.stringify(first.sheet), /404|EPIPE|@b|"count":/);
  const second = model.inspect({ story: "Test." }, "en");
  assert.strictEqual(second.diagnostics, codes);
  assert.deepEqual(second.sheet, compose({ story: "Test.", log }, "en"));
  assert.equal(second.sheet.markdown.match(/EPIPE/g).length, 1);
  model.readLog("");
  assert.equal(model.inspect({}).sheet.markdown, "");
});

test("all omitted codes leave no shareable draft even with a system selection", () => {
  const data = { system: "linux", log: "EPIPE", omit: ["EPIPE"] };
  const { sheet, diagnostics } = inspect(data);
  assert.equal(sheet.hasContent, false);
  assert.equal(sheet.markdown, "");
  assert.deepEqual(diagnostics, [{ code: "EPIPE", count: 1 }]);
});

test("dense replacements keep the last source positions across both fields", () => {
  const { locations, sheet } = inspect({
    story: "北".repeat(limits.story), expected: "南".repeat(limits.expected), terms: "北\n南",
  });
  assert.equal(sheet.replacements, limits.story + limits.expected);
  assert.deepEqual(locations.at(-1), { key: "expected", part: 3999, from: 3999, to: 4000 });
  assert.doesNotMatch(sheet.markdown, /北|南/);
});

test("source coordinates agree with an independent fixture over 1,000 variable sentences", () => {
  const prefixes = ["", " \n", "👨‍💻", "A\u0301", "🇭🇰", "衬衫", "\r\n\r", "古", "\u200b", "👩🏽‍🔬"];
  const terms = ["Mila", "Ｃａｆé", "Cafe\u0301", "M\u200di\u200bla", "星湾",
    "re@sample.test", "％ＵＳＥＲＰＲＯＦＩＬＥ％＼Ａ", "HTTP://sample.test", "北岸", "💻"];
  for (const prefix of prefixes) for (const left of terms) for (const right of terms) {
    const start = prefix + " 通知 ";
    const middle = "，然后到 ";
    const { locations } = inspect({ story: start + left + middle + right + "。", terms: "Mila\nCafé\n星湾\n北岸\n💻" });
    const a = start.length, b = a + left.length + middle.length;
    const offset = prefix.includes("💻") ? 1 : 0;
    assert.deepEqual(locations.slice(offset).map(m => [m.from, m.to]), [[a, a + left.length], [b, b + right.length]]);
  }
});
