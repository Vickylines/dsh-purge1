// A classic script keeps the downloaded folder usable from file://.
globalThis.FeedbackDraft = (() => {
  const limits = { story: 12000, expected: 4000, log: 512 * 1024, terms: 2048, words: 40 };
  const categories = {
    other: ["使用反馈", "General feedback"],
    issue: ["问题报告", "Problem report"],
    idea: ["改进建议", "Suggestion"],
    docs: ["文档反馈", "Documentation feedback"],
  };
  const systems = {
    unspecified: "", windows: "Windows", mac: "macOS", linux: "Linux",
    mobile: "Android / iOS", browser: "Web",
  };
  const kinds = {
    credential: ["凭据", "Credential"],
    private: ["私密内容", "Private text"],
    link: ["链接", "Link"],
    email: ["邮箱", "Email"],
    path: ["路径", "Path"],
    network: ["网络地址", "Address"],
    contact: ["联系方式", "Contact"],
    custom: ["自选词", "Custom"],
  };
  const order = Object.keys(kinds);
  const labels = {
    story: ["实际情况", "What happened"],
    expected: ["期望结果", "Expected result"],
    codes: ["诊断线索", "Diagnostic hints"],
    system: ["使用环境", "Environment"],
  };

  // A log contributes only names from this vocabulary and explicit HTTP status
  // codes. Its lines, filenames, surrounding values and stack traces stay out.
  const signals = new Set([
    "EACCES", "EADDRINUSE", "ECONNABORTED", "ECONNREFUSED", "ECONNRESET",
    "EEXIST", "EHOSTUNREACH", "EINVAL", "EISDIR", "EMFILE", "ENETDOWN",
    "ENETUNREACH", "ENOENT", "ENOSPC", "ENOTDIR", "ENOTFOUND", "ENOTEMPTY",
    "EPERM", "EPIPE", "EROFS", "ETIMEDOUT", "EAI_AGAIN", "ABORT_ERR",
    "CERT_HAS_EXPIRED", "ERR_NETWORK", "ERR_INVALID_URL", "ERR_MODULE_NOT_FOUND",
    "ERR_CONNECTION_RESET", "ERR_CONNECTION_REFUSED", "ERR_TIMED_OUT",
    "ERR_NAME_NOT_RESOLVED", "ERR_CERT_DATE_INVALID", "ERR_INTERNET_DISCONNECTED",
  ]);
  function summarizeLog(log) {
    if (log.length > limits.log) throw new RangeError("log");
    const found = new Map();
    const pattern = /\bHTTP(?:\/\d(?:\.\d)?)?[\s:=]+([45]\d\d)\b|\b[A-Z][A-Z0-9_]{2,38}\b/gi;
    for (const hit of log.matchAll(pattern)) {
      const code = hit[1] ? "HTTP " + hit[1] : hit[0];
      if (hit[1] || signals.has(code)) found.set(code, (found.get(code) ?? 0) + 1);
    }
    return Array.from(found, ([code, count]) => ({ code, count }));
  }

  function diagnose(log) {
    return summarizeLog(log).map(item => item.code);
  }

  function clean(value) {
    return value.replace(/\r\n?|\u2028|\u2029/g, "\n")
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200b\u200c\u200e\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff]/gu, "");
  }
  // Compare common full-width spellings without changing how the original
  // sentence is printed. Keep Chinese punctuation as a phrase boundary.
  function canonical(value) {
    return value.normalize("NFC").replace(/[\u200d\ufe00-\ufe0f]/gu, "")
      .replace(/[！-＋－-：＜-～]/gu, ch => String.fromCharCode(ch.charCodeAt(0) - 0xfee0));
  }
  const lowerEnglish = value => value.replace(/[A-Z]/g, ch => ch.toLowerCase());
  const segmenter = new Intl.Segmenter("und", { granularity: "grapheme" });

  // Coordinates on the reading copy and the matching copy both point to
  // complete graphemes in the original textarea. Offsets use UTF-16 units.
  function project(raw) {
    const value = raw.trim();
    const padding = raw.length - raw.trimStart().length;
    if (/^[\t\n\x20-\x7e\u4e00-\u9fff，。；、：（）]*$/u.test(value)) {
      return {
        plain: value, matching: canonical(value),
        locate: hit => ({ ...hit, from: padding + hit.start, to: padding + hit.end }),
      };
    }
    let plain = "", matching = "";
    const cells = [];
    for (const { segment, index } of segmenter.segment(value)) {
      const visible = clean(segment);
      const piece = /\p{Extended_Pictographic}/u.test(visible) ? visible : visible.replace(/\u200d/g, "");
      const match = canonical(piece);
      const cell = { start: plain.length, end: plain.length + piece.length,
        from: padding + index, to: padding + index + segment.length };
      for (let i = 0; i < match.length; i++) cells.push(cell);
      matching += match;
      plain += piece;
    }
    function locate({ start, end, kind }) {
      const first = cells[start], last = cells[end - 1];
      return { kind, start: first.start, end: last.end, from: first.from, to: last.to };
    }
    return { plain, matching, locate };
  }
  function words(value) {
    if (value.length > limits.terms) throw new RangeError("terms");
    const list = [...new Set(clean(value).split("\n").map(t => t.trim()).filter(Boolean))];
    if (list.length > limits.words) throw new RangeError("words");
    return list;
  }

  const credentials = /(?:\b(?:proxy-authorization|authorization|set-cookie|cookie|x-api-key|api[-_ ]?key|auth[-_ ]?token|access[-_ ]?token|refresh[-_ ]?token|password|passwd|pwd|secret(?:[-_ ]?key)?|client[-_ ]?secret|token|session(?:[-_ ]?id)?|private[-_ ]?key)\b|密钥|密码|口令|令牌|凭据|会话标识)["'”]?[ \t]*(?:[:=：]|是|为)[ \t]*/giu;
  const privateFields = /(?:\b(?:system[-_ ]?prompt|prompt|messages|request[-_ ]?body|response[-_ ]?body|conversation|chat[-_ ]?history)\b|提示词|消息内容|请求正文|聊天记录|对话记录)["'”]?[ \t]*[:=：]/giu;
  const rules = [
    ["credential", /\b(?:bearer|basic)[ \t]+[A-Za-z0-9_+.=/~-]{8,}/gi],
    ["credential", /\b(?:sk[-_]|gh[pousr]_|github_pat_|xox[baprs]-)[A-Za-z0-9_-]{10,}/gi],
    ["credential", /\beyJ[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}\b/g],
    ["credential", /\b[A-Za-z0-9_+/=-]{32,}/g],
    ["link", /(?:\b[a-z][\w+.-]{0,20}:\/\/|www\.|mailto:|data:[a-z]+\/)[^\s<>"'，。；、）]+/gi],
    ["email", /[\p{L}\p{N}._%+-]{1,80}@[\p{L}\p{N}.-]{1,180}\.[\p{L}]{2,32}/gu],
    ["path", /(?:(?<![A-Za-z0-9_])[A-Za-z]:[\\/]|\\\\[^\\/\n]+\\|%USERPROFILE%[\\/]|~\/|\/(?:home|users|private|tmp|root|var|etc|opt|data|storage|workspace|mnt|volumes|srv|usr)\/)[^"\n<>|，。；]+/gi],
    ["network", /\b(?:\d{1,3}\.){3}\d{1,3}(?::\d{1,5})?\b/g],
    ["contact", /(?:\+?[0-9][ \t().-]*){9,18}[0-9X]/gi],
    ["contact", /@[\p{L}\p{N}_.-]{2,64}/gu],
  ];

  function ranges(text, extras, caseFold) {
    const spans = [];
    const add = (start, end, kind) => spans.push({ start, end, kind });
    for (const hit of text.matchAll(privateFields)) {
      // Copied request bodies can contain arbitrarily many continuation lines.
      add(hit.index, text.length, "private");
      break;
    }
    const begin = /-----BEGIN [A-Z0-9 ]*PRIVATE KEY(?: BLOCK)?-----/gi;
    for (let hit; (hit = begin.exec(text));) {
      const close = hit[0].replace(/BEGIN/i, "END");
      const end = text.indexOf(close, begin.lastIndex);
      begin.lastIndex = end === -1 ? text.length : end + close.length;
      add(hit.index, begin.lastIndex, "credential");
    }
    for (const hit of text.matchAll(credentials)) {
      const value = hit.index + hit[0].length;
      const end = text.indexOf("\n", value);
      const nested = /^[{[\n]/.test(text.slice(value, value + 1));
      add(hit.index, end === -1 || nested ? text.length : end, "credential");
    }
    for (const [kind, pattern] of rules) {
      for (const hit of text.matchAll(pattern)) add(hit.index, hit.index + hit[0].length, kind);
    }
    for (const hit of text.matchAll(/[0-9a-f:]{2,}/gi)) {
      const value = hit[0];
      if ((value.includes("::") && value.length > 2) || value.split(":").length >= 4) {
        add(hit.index, hit.index + value.length, "network");
      }
    }
    if (extras.length) {
      // Keep the longest literal at each offset. Thousands of overlapping
      // matches still take at most one span per character.
      const content = caseFold ? lowerEnglish(text) : text;
      const ends = new Uint16Array(content.length);
      for (const term of extras) {
        let from = 0;
        while ((from = content.indexOf(term, from)) >= 0) {
          ends[from] = Math.max(ends[from], from + term.length);
          from++;
        }
      }
      for (let i = 0; i < ends.length; i++) {
        if (!ends[i]) continue;
        const start = i;
        let end = ends[i];
        while (i + 1 < end) end = Math.max(end, ends[++i]);
        add(start, end, "custom");
      }
    }
    return merge(spans.sort((a, b) => a.start - b.start || b.end - a.end));
  }

  function merge(spans) {
    const merged = [];
    for (const span of spans) {
      const last = merged.at(-1);
      if (last && span.start < last.end) {
        last.end = Math.max(last.end, span.end);
        if (span.to !== undefined) last.to = Math.max(last.to, span.to);
        if (order.indexOf(span.kind) < order.indexOf(last.kind)) last.kind = span.kind;
      } else merged.push(span);
    }
    return merged;
  }

  function build(data, language, diagnostics) {
    const n = language === "en" ? 1 : 0;
    const title = (Object.hasOwn(categories, data.category) ? categories[data.category] : categories.other)[n];
    const fold = Boolean(data.fold);
    const norm = value => fold ? lowerEnglish(canonical(value)) : canonical(value);
    const extras = [...new Set(words(data.terms ?? "").map(norm).filter(Boolean))];
    const locations = [];
    const counters = {};
    const aliases = new Map();
    const blocks = [];
    let replacements = 0;
    const block = (key, parts) => blocks.push({ key, label: labels[key][n], parts });
    if (Object.hasOwn(systems, data.system) && systems[data.system]) {
      block("system", [{ text: systems[data.system] }]);
    }
    for (const key of ["story", "expected"]) {
      const raw = data[key] ?? "";
      if (raw.length > limits[key]) throw new RangeError(key);
      const { plain: source, matching, locate } = project(raw);
      if (!source.trim()) continue;
      const redactions = merge(ranges(matching, extras, fold).map(locate));
      const parts = [];
      let pos = 0;
      for (const { start, end, kind, from, to } of redactions) {
        if (pos < start) parts.push({ text: source.slice(pos, start) });
        const label = kinds[kind][n];
        let text = label;
        if (kind !== "credential" && kind !== "private") {
          if (!aliases.has(kind)) aliases.set(kind, new Map());
          const group = aliases.get(kind);
          const value = source.slice(start, end);
          const original = kind === "custom" ? norm(value) : canonical(value);
          if (!group.has(original)) group.set(original, group.size + 1);
          text += " " + group.get(original);
        }
        locations.push({ key, part: parts.length, from, to });
        parts.push({ text: n ? "[" + text + "]" : "〔" + text + "〕", kind });
        counters[kind] = (counters[kind] ?? 0) + 1;
        replacements++;
        pos = end;
      }
      if (pos < source.length) parts.push({ text: source.slice(pos) });
      block(key, parts);
    }
    const excluded = new Set(data.omit ?? []);
    const hints = diagnostics.filter(item => !excluded.has(item.code)).map(item => item.code);
    if (hints.length) block("codes", [{ text: hints.join("  /  ") }]);
    const hasContent = blocks.some(b => b.key !== "system");
    const lines = ["# " + title];
    for (const {label, parts} of blocks) {
      // Indented Markdown treats pasted HTML, links and headings as literal text.
      const content = parts.map(p => p.text).join("").split("\n").map(s => s ? "    " + s : "");
      lines.push("", "## " + label, "", ...content);
    }
    const counts = Object.entries(counters).map(([key, count]) => ({ key, label: kinds[key][n], count }));
    const sheet = { title, blocks, counts, replacements, hints, hasContent, markdown: hasContent ? lines.join("\n") + "\n" : "" };
    return { sheet, locations, diagnostics };
  }

  function inspect(data, language = "zh") {
    return build(data, language, summarizeLog(data.log ?? ""));
  }

  function compose(data, language = "zh") {
    return inspect(data, language).sheet;
  }

  // A log can dwarf both text fields. This closure holds only the current
  // list of known codes and counts. The raw log stays in its own input.
  function session() {
    let codes = [];
    return {
      readLog(value) { codes = summarizeLog(value); return codes; },
      inspect(data, language = "zh") { return build(data, language, codes); },
    };
  }
  return Object.freeze({ compose, inspect, session, diagnose, words, limits: Object.freeze(limits) });
})();
