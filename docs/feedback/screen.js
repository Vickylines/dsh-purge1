(() => {
  const byId = id => document.getElementById(id);
  const { compose, limits, words } = globalThis.FeedbackDraft;
  const fields = ["category", "system", "story", "expected", "log", "terms"];
  const text = {
    title: ["反馈隐私检查", "Feedback privacy check"],
    subtitle: ["在本机整理。分享前，请读一遍草稿。", "Processed on this device. Read your draft before sharing."],
    tools: ["工具", "Tools"], sample: ["试用示例", "Try example"], back: ["返回我的原文", "Back to my text"],
    clear: ["清空", "Clear"], sampleInfo: ["虚构示例，返回后可继续编辑你的原文。", "You’re editing an example. Return to your text at any time."],
    source: ["原文", "Original"], hideSelection: ["隐藏选中文字", "Mask selection"],
    category: ["反馈类型", "Feedback type"], problem: ["问题报告", "Problem report"],
    idea: ["改进建议", "Suggestion"], docs: ["文档反馈", "Documentation feedback"],
    other: ["使用反馈", "General feedback"], system: ["使用环境", "Environment"], skip: ["省略", "Omit"],
    story: ["实际情况", "What happened"], storyHint: ["做了什么？在哪一步遇到了问题？", "What did you do? What happened next?"],
    expected: ["期望结果", "Expected result"], expectedHint: ["写下你希望看到的结果", "What should have happened?"],
    log: ["诊断日志", "Diagnostic log"], import: ["读入文件", "Read a file"],
    logHint: ["可选，粘贴相关日志片段", "Optional. Paste a short log excerpt."],
    logNote: ["只保留常见错误码和 HTTP 4xx、5xx 状态。文件上限 512 KiB。", "Only known error codes and HTTP 4xx or 5xx statuses are included. File limit 512 KiB."],
    custom: ["额外隐藏的词", "Custom words to mask"],
    termNote: ["每行一个，区分大小写，最多 40 个。适合姓名、项目名和内部编号。", "One per line, case sensitive, up to 40. Try names, projects or internal IDs."],
    termHint: ["例如，北岸项目", "For example, Northbank"],
    jump: ["查看草稿", "See draft"], result: ["分享草稿", "Shareable draft"],
    only: ["只看草稿", "Hide original"], edit: ["返回编辑", "Edit original"],
    blankTitle: ["写下经过，草稿会同步更新", "Your draft will appear here"],
    blankInfo: ["邮箱、链接和常见本机路径会换成代称。还可以自己选中要隐藏的文字。", "Email addresses, links and common local paths become labels. Select other words to mask them too."],
    try: ["用示例试一遍", "Try the example"], copy: ["复制草稿", "Copy draft"],
    download: ["保存 Markdown", "Save Markdown"],
    manual: ["选中文本后按系统复制键", "Use your system copy shortcut on this selection."],
    check: ["请再看一遍人名、单位和业务细节。复制和下载只包含草稿正文。", "Review names, organizations and business details. Copy and download include only the draft."],
    clearTitle: ["清空这一份原文和草稿？", "Clear this text and draft?"],
    clearInfo: ["这会清除本次输入、日志和隐藏词。", "This removes the current text, log and custom words."],
    keep: ["继续编辑", "Keep editing"], empty: ["可从实际情况或诊断日志开始。", "Start with a description or a log."],
    noHints: ["识别出 0 个常见错误码，请补充实际情况。", "No known codes found. Describe what happened."],
    noReplacement: ["原文照录，请检查专有名称。", "Text kept as written. Review any names."],
    copied: ["已复制草稿", "Draft copied"], saved: ["已生成草稿文件", "Draft file created"],
    selection: ["请先在实际情况或期望结果中选中文字。", "First select text in What happened or Expected result."],
    masked: ["已加入隐藏词，所有相同文字都会替换。", "Added to custom words. All exact matches are masked."],
    wordLimit: ["隐藏词最多 40 个，共 2,048 个字符。请缩短后再生成草稿。", "Use at most 40 terms and 2,048 characters to create a draft."],
    logLimit: ["请选取 512 KiB 以内的 UTF-8 文本文件。", "Choose a UTF-8 text file up to 512 KiB."],
    loaded: ["日志已读入，请查看诊断线索。", "Log loaded. Review the hints in your draft."],
    pending: ["正在读入日志", "Reading log"],
    over: ["请缩短本段后再粘贴，以保留完整内容。", "Shorten this text before pasting to keep it intact."],
    original: ["已返回原文", "Back to your text"],
    cleared: ["已清空这一份草稿", "This draft was cleared"],
  };

  let english = false;
  const t = key => text[key][Number(english)];
  const values = () => Object.fromEntries(fields.map(id => [id, byId(id).value]));
  let myText, sample = false, reading = false, version = 0, noticeTimer;
  let lastText = byId("story");
  function announce(message) {
    clearTimeout(noticeTimer);
    byId("message").textContent = message;
    noticeTimer = setTimeout(() => { byId("message").textContent = ""; }, 3800);
  }
  const empty = () => ({ category: "issue", system: "unspecified", story: "", expected: "", log: "", terms: "" });
  const example = () => english ? {
    category: "issue", system: "mac", terms: "Northbank",
    story: "I exported the Northbank notes to /Users/example/Notes.\nThe progress bar stopped halfway. The retry email went to pat@example.test.",
    expected: "Retry the Northbank export and send a single receipt to pat@example.test.",
    log: "2026-06-08 11:12 HTTP/2 503  replica=sample\nETIMEDOUT  https://local.example.test/jobs/4\nETIMEDOUT  retry=1",
  } : {
    category: "issue", system: "mac", terms: "北岸",
    story: "导出北岸的笔记时，保存位置选了 /Users/example/Notes。\n进度走到一半就停了。重试后，lin@example.test 收到两封提醒。",
    expected: "再次导出北岸的笔记，只给 lin@example.test 发一封完成提醒。",
    log: "2026-06-08 11:12 HTTP/2 503  replica=sample\nETIMEDOUT  https://local.example.test/jobs/4\nETIMEDOUT  retry=1",
  };
  function report() {
    return compose(values(), english ? "en" : "zh");
  }
  function node(name, value) {
    const el = document.createElement(name);
    el.textContent = value;
    return el;
  }
  function describe(sheet) {
    if (!sheet.hasContent) return byId("log").value.trim() ? t("noHints") : t("empty");
    const n = sheet.replacements, k = sheet.hints.length;
    if (!n && !k) return t("noReplacement");
    const details = [];
    if (n) details.push(english ? n + (n === 1 ? " replacement" : " replacements") : "已替换 " + n + " 处");
    if (k) details.push(english ? k + (k === 1 ? " code" : " codes") : "保留 " + k + " 个错误码");
    return details.join(english ? ", " : "，");
  }
  function render() {
    const preview = byId("preview");
    const status = byId("status");
    const counts = byId("counts");
    const count = byId("term-count");
    byId("manual").value = "";
    byId("manual").hidden = byId("manual-label").hidden = true;
    preview.replaceChildren();
    counts.replaceChildren();
    count.textContent = "";
    let sheet;
    try {
      sheet = report();
      status.className = "status";
      const length = words(byId("terms").value).length;
      count.textContent = length || "";
    } catch (e) {
      if (!(e instanceof RangeError)) throw e;
      status.className = "status error";
      status.textContent = t("wordLimit");
    }
    const ready = Boolean(sheet?.hasContent);
    byId("copy").disabled = byId("download").disabled = !ready;
    byId("blank").hidden = ready;
    byId("try").hidden = sample;
    byId("peek").disabled = !ready && !reading;
    preview.hidden = !ready;
    if (!sheet) return;
    status.textContent = describe(sheet);
    if (!ready) return;
    for (const { label, count } of sheet.counts) counts.append(node("span", label + " × " + count));
    preview.append(node("h3", sheet.title));
    for (const { key, label, parts } of sheet.blocks) {
      const body = document.createElement("p");
      body.dir = "auto";
      if (key === "codes") body.className = "hints";
      for (const part of parts) body.append(part.kind ? node("mark", part.text) : document.createTextNode(part.text));
      preview.append(node("h4", label), body);
    }
  }

  function refreshLabels() {
    document.documentElement.lang = english ? "en" : "zh-CN";
    document.title = t("title");
    for (const el of document.querySelectorAll("[data-t]")) el.textContent = t(el.dataset.t);
    for (const el of document.querySelectorAll("[data-hint]")) el.placeholder = t(el.dataset.hint);
    for (const el of document.querySelectorAll("[data-aria]")) el.setAttribute("aria-label", t(el.dataset.aria));
    byId("language").textContent = english ? "中文" : "English";
    byId("language").lang = english ? "zh-CN" : "en";
    byId("peek").textContent = t(reading ? "edit" : "only");
    byId("sample").textContent = t(sample ? "back" : "sample");
    byId("sample-info").hidden = !sample;
    byId("subtitle").hidden = sample;
    render();
  }
  function showDraft(only) {
    reading = only;
    document.body.classList.toggle("read", only);
    byId("source").hidden = only;
    byId("peek").setAttribute("aria-expanded", String(!only));
    byId("peek").textContent = t(only ? "edit" : "only");
    render();
  }
  function replaceForm(data) {
    version++;
    for (const id of fields) byId(id).value = data[id];
    byId("file").value = "";
    byId("terms-panel").open = false;
    lastText = byId("story");
    showDraft(false);
    refreshLabels();
  }
  function toggleSample(event) {
    if (!sample) myText = values();
    sample = !sample;
    replaceForm(sample ? example() : myText);
    if (!sample) {
      myText = undefined;
      announce(t("original"));
    }
    if (event?.target === byId("try")) byId("story").focus();
  }
  for (const id of fields) {
    const field = byId(id);
    field.addEventListener("input", () => {
      if (id === "log") version++;
      render();
    });
    if (field.tagName === "TEXTAREA") field.addEventListener("paste", event => {
      const insert = event.clipboardData.getData("text/plain").replace(/\r\n?/g, "\n");
      const retained = field.value.length - (field.selectionEnd - field.selectionStart);
      if (insert.length + retained > field.maxLength) {
        event.preventDefault();
        announce(t("over"));
      }
    });
  }
  for (const id of ["story", "expected"]) {
    byId(id).addEventListener("focus", event => { lastText = event.target; });
  }
  byId("sample").onclick = byId("try").onclick = toggleSample;
  byId("language").onclick = () => {
    const original = example();
    const pristineExample = sample && fields.every(id => byId(id).value === original[id]);
    english = !english;
    if (pristineExample) replaceForm(example());
    else refreshLabels();
  };
  byId("mask").onclick = () => {
    const item = lastText.value.slice(lastText.selectionStart, lastText.selectionEnd).trim();
    if (!item) { announce(t("selection")); lastText.focus(); return; }
    try {
      const all = words(byId("terms").value + "\n" + item);
      byId("terms").value = all.join("\n");
      render();
      announce(t("masked"));
    } catch (e) {
      if (!(e instanceof RangeError)) throw e;
      announce(t("wordLimit"));
      byId("terms-panel").open = true;
      byId("terms").focus();
    }
  };
  byId("peek").onclick = () => {
    showDraft(!reading);
    byId(reading ? "result-label" : "story").focus();
  };
  byId("jump").onclick = () => {
    byId("result-label").focus();
    byId("result").scrollIntoView({ block: "start" });
  };
  byId("import").onclick = () => byId("file").click();
  byId("file").onchange = async event => {
    const [file] = event.target.files;
    if (!file) return;
    event.target.value = "";
    const ticket = ++version;
    if (file.size > limits.log) return announce(t("logLimit"));
    announce(t("pending"));
    try {
      const data = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
      if (ticket !== version) return;
      if (data.includes("\0")) return announce(t("logLimit"));
      byId("log").value = data;
      render();
      announce(t("loaded"));
    } catch {
      if (ticket === version) announce(t("logLimit"));
    }
  };

  byId("copy").onclick = async () => {
    const { markdown } = report();
    try {
      await navigator.clipboard.writeText(markdown);
      announce(t("copied"));
    } catch {
      const fallback = byId("manual");
      if (byId("copy").disabled || report().markdown !== markdown) return;
      fallback.value = markdown;
      fallback.hidden = byId("manual-label").hidden = false;
      fallback.focus();
      fallback.select();
    }
  };
  byId("download").onclick = () => {
    const url = URL.createObjectURL(new Blob([report().markdown], { type: "text/markdown;charset=utf-8" }));
    const link = document.createElement("a");
    link.download = english ? "feedback.md" : "反馈草稿.md";
    link.href = url;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    announce(t("saved"));
  };
  const dialog = byId("clear-dialog");
  byId("reset").onclick = () => dialog.showModal();
  byId("keep").onclick = () => dialog.close();
  byId("confirm").onclick = () => {
    dialog.close();
    replaceForm(empty());
    byId("story").focus();
    announce(t("cleared"));
  };
  window.addEventListener("pagehide", () => {
    sample = false;
    myText = undefined;
    replaceForm(empty());
  });
  const initial = new URLSearchParams(location.hash.slice(1));
  english = initial.get("lang") === "en";
  replaceForm(empty());
  if (initial.has("example")) toggleSample();
})();
