(() => {
  const byId = id => document.getElementById(id);
  const { session, limits, words } = globalThis.FeedbackDraft;
  const fields = ["category", "system", "story", "expected", "log", "terms"];
  const text = globalThis.FeedbackStrings;

  let english = false;
  const t = key => text[key][Number(english)];
  const model = session();
  const screenshots = FeedbackScreenshots({ t, english: () => english, byId });
  const review = FeedbackReview({ byId, t, english: () => english, locate, mask: maskValue, announce });
  let undoMasks = [], omitted = new Set(), codes = [], markdown = "", revision = 0;
  const values = () => ({
    ...Object.fromEntries(fields.map(id => [id, byId(id).value])),
    fold: byId("fold").checked, undoMasks, omitted, reading,
  });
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
  function readLog() {
    codes = model.readLog(byId("log").value);
    const box = byId("signal-choices");
    const fragment = document.createDocumentFragment();
    for (const { code, count } of codes) {
      const label = document.createElement("label");
      label.className = "toggle";
      const input = document.createElement("input");
      input.type = "checkbox";
      input.checked = !omitted.has(code);
      input.value = code;
      input.onchange = () => {
        if (input.checked) omitted.delete(code);
        else omitted.add(code);
        render();
      };
      label.append(input, code + " (" + count + ")");
      fragment.append(label);
    }
    box.replaceChildren(fragment);
    byId("codes-panel").hidden = !codes.length;
  }
  function selectCodes(include) {
    for (const item of byId("signal-choices").querySelectorAll("input")) {
      item.checked = include;
      if (include) omitted.delete(item.value);
      else omitted.add(item.value);
    }
    render();
  }
  byId("include").onclick = () => selectCodes(true);
  byId("exclude").onclick = () => selectCodes(false);
  byId("fold").onchange = render;

  function report() {
    return model.inspect({
      story: byId("story").value, expected: byId("expected").value,
      system: byId("system").value, category: byId("category").value,
      terms: byId("terms").value, fold: byId("fold").checked, omit: omitted,
    }, english ? "en" : "zh");
  }
  function describe(sheet) {
    if (!sheet.hasContent) {
      if (codes.length) return t("omitted");
      return byId("log").value.trim() ? t("noHints") : t("empty");
    }
    const n = sheet.replacements, k = sheet.hints.length;
    if (!n && !k) return t("noReplacement");
    const details = [];
    if (n) details.push(english ? n + (n === 1 ? " replacement" : " replacements") : "已替换 " + n + " 处");
    if (k) details.push(english ? k + (k === 1 ? " code" : " codes") : "保留 " + k + " 个错误码");
    return details.join(english ? ", " : "，");
  }
  function render() {
    revision++;
    const status = byId("status");
    const count = byId("term-count");
    byId("manual").value = "";
    byId("manual").hidden = byId("manual-label").hidden = true;
    byId("undo").hidden = !undoMasks.length;
    const included = codes.filter(item => !omitted.has(item.code)).length;
    byId("signal-count").textContent = codes.length ? included + " / " + codes.length : "";
    count.textContent = "";
    let result;
    try {
      result = report();
      status.className = "status";
      status.textContent = describe(result.sheet);
      count.textContent = words(byId("terms").value).length || "";
    } catch (e) {
      if (!(e instanceof RangeError)) throw e;
      status.className = "status error";
      status.textContent = t("wordLimit");
    }
    const ready = Boolean(result?.sheet.hasContent);
    markdown = result?.sheet.markdown ?? "";
    byId("copy").disabled = byId("download").disabled = !ready;
    byId("blank").hidden = ready;
    byId("try").hidden = sample;
    byId("peek").disabled = !ready && !reading;
    review.render(result);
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
    screenshots.switchDraft(sample);
    render();
  }
  function showDraft(only) {
    reading = only;
    document.body.classList.toggle("read", only);
    byId("source").hidden = only;
    byId("peek").setAttribute("aria-expanded", String(!only));
    byId("peek").textContent = t(only ? "edit" : "only");
  }
  function replaceForm(data) {
    version++;
    for (const id of fields) byId(id).value = data[id];
    byId("file").value = "";
    byId("fold").checked = data.fold ?? false;
    omitted = data.omitted ?? new Set();
    undoMasks = data.undoMasks ?? [];
    byId("terms-panel").open = byId("codes-panel").open = false;
    readLog();
    lastText = byId("story");
    showDraft(Boolean(data.reading));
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
      if (id === "log") { version++; readLog(); }
      if (id === "terms") undoMasks = [];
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
    const pristineExample = sample && !byId("fold").checked && !omitted.size && !undoMasks.length && fields.every(id => byId(id).value === original[id]);
    english = !english;
    if (pristineExample) replaceForm(example());
    else refreshLabels();
  };
  function locate({ key, from, to }) {
    if (reading) showDraft(false);
    const field = byId(key);
    field.focus({ preventScroll: true });
    field.setSelectionRange(from, to);
    // WebKit selects the text without scrolling a long textarea. Measure
    // a prefix at the same width so soft wrapping counts as well as newlines.
    if (field.scrollHeight > field.clientHeight) {
      const ruler = document.createElement("textarea");
      ruler.className = "ruler";
      ruler.tabIndex = -1;
      ruler.autocomplete = "off";
      ruler.spellcheck = false;
      ruler.setAttribute("aria-hidden", "true");
      ruler.style.width = field.getBoundingClientRect().width + "px";
      ruler.value = field.value.slice(0, from + 1);
      field.after(ruler);
      field.scrollTop = ruler.scrollHeight - field.clientHeight / 2;
      ruler.remove();
    }
    field.scrollIntoView({ block: "center" });
    announce(t("shown"));
  }
  byId("mask").onclick = () => {
    const item = lastText.value.slice(lastText.selectionStart, lastText.selectionEnd).trim();
    if (!item) { announce(t("selection")); lastText.focus(); return; }
    maskValue(item);
  };
  function maskValue(item) {
    const previous = byId("terms").value;
    try {
      const current = words(previous);
      const all = words([...new Set(current.concat(words(item)))].join("\n"));
      if (all.length === current.length) return announce(t("repeat"));
      undoMasks.push(previous);
      byId("terms").value = all.join("\n");
      render();
      announce(t("masked"));
    } catch (e) {
      if (!(e instanceof RangeError)) throw e;
      announce(t("wordLimit"));
      if (reading) return;
      byId("terms-panel").open = true;
      byId("terms").focus();
    }
  }
  byId("undo").onclick = () => {
    byId("terms").value = undoMasks.pop();
    render();
    if (!undoMasks.length) byId("mask-draft").focus();
    announce(t("undone"));
  };
  byId("peek").onclick = () => {
    showDraft(!reading);
    render();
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
      readLog();
      render();
      announce(t("loaded"));
    } catch {
      if (ticket === version) announce(t("logLimit"));
    }
  };

  byId("copy").onclick = async () => {
    const current = revision;
    try {
      await navigator.clipboard.writeText(markdown);
      if (current === revision) announce(t("copied"));
    } catch {
      const fallback = byId("manual");
      if (current !== revision) return;
      fallback.value = markdown;
      fallback.hidden = byId("manual-label").hidden = false;
      fallback.focus();
      fallback.select();
    }
  };
  byId("download").onclick = () => {
    const url = URL.createObjectURL(new Blob([markdown], { type: "text/markdown;charset=utf-8" }));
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
    screenshots.clear();
    replaceForm(empty());
    byId("story").focus();
    announce(t("cleared"));
  };
  window.addEventListener("pagehide", () => {
    sample = false;
    screenshots.clearAll();
    clearTimeout(noticeTimer);
    byId("message").textContent = "";
    myText = undefined;
    replaceForm(empty());
  });
  const initial = new URLSearchParams(location.hash.slice(1));
  english = initial.get("lang") === "en";
  replaceForm(empty());
  if (initial.has("example")) toggleSample();
  if (initial.has("image")) {
    byId("shot-launch").focus();
    byId("shot-launch").click();
  }
})();
