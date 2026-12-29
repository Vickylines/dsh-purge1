// All visible strings here come from the masked sheet. The editor alone
// can use a numeric source position to select the corresponding raw text.
globalThis.FeedbackReview = ({ byId, t, english, locate, mask, announce }) => {
  const preview = byId("preview"), panel = byId("inspect"), counts = byId("counts");
  const editing = byId("mask-draft");
  const fields = new Map();
  const limit = 96;
  let entries = [], group = [], index = -1, kind, chosen, capture;
  function element(tag, text) {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  }

  // Dense drafts retain every label in the text. Give frequently visited
  // marks individual controls, plus the active one anywhere in the draft.
  function paint(line) {
    const fragment = document.createDocumentFragment();
    let pos = 0;
    for (const item of line.items) {
      if (item.number >= limit && item !== chosen) {
        // Give the line breaker small runs of text. A single long run of
        // CJK labels in pre-wrap costs far more to lay out in Chromium.
        if ((item.number + 1 - limit) % 64 === 0) {
          fragment.append(line.value.slice(pos, item.end), document.createElement("wbr"));
          pos = item.end;
        }
        continue;
      }
      if (pos < item.start) fragment.append(line.value.slice(pos, item.start));
      const mark = element("mark", item.label);
      mark.dataset.number = item.number;
      mark.setAttribute("role", "button");
      mark.tabIndex = -1;
      fragment.append(mark);
      pos = item.end;
    }
    if (pos < line.value.length) fragment.append(line.value.slice(pos));
    line.body.replaceChildren(fragment);
  }

  function decorate(former) {
    if (former && former.number >= limit) paint(former.line);
    if (chosen && chosen.number >= limit && (former?.line !== chosen.line || former.number < limit)) paint(chosen.line);
    for (const mark of preview.querySelectorAll("mark")) {
      const entry = entries[Number(mark.dataset.number)];
      const current = entry === chosen;
      mark.classList.toggle("current", current);
      mark.classList.toggle("peer", Boolean(chosen?.numbered && entry.label === chosen.label && !current));
      mark.tabIndex = current || (!chosen && entry.number === 0) ? 0 : -1;
      mark.setAttribute("aria-pressed", String(current));
    }
    for (const button of counts.children) {
      button.setAttribute("aria-pressed", String(Boolean(chosen && button.dataset.kind === kind)));
    }
  }

  // Neither the next label nor a family emoji should be cut in half
  // at a snippet boundary. Work in the same UTF-16 units as a DOM range.
  const glyphs = new Intl.Segmenter("und", { granularity: "grapheme" });
  function nearby({ line, start, end }) {
    const value = line.value;
    let left = Math.max(0, start - 25), right = Math.min(end + 25, value.length);
    if (left > 0 || right < value.length) {
      const segments = glyphs.segment(value);
      if (left > 0) left = segments.containing(left).index;
      if (right < value.length) {
        const last = segments.containing(right - 1);
        right = last.index + last.segment.length;
      }
      for (const item of line.items) {
        if (item.start >= right) break;
        if (item.start < left && item.end > left) left = item.start;
        if (item.start < right && item.end > right) right = item.end;
      }
    }
    return [
      (left ? "…" : "") + value.slice(left, start),
      value.slice(end, right) + (right < value.length ? "…" : ""),
    ];
  }

  function walk(position) {
    const former = chosen;
    index = (position + group.length) % group.length;
    chosen = group[index];
    const { block, label } = chosen;
    const prefix = english() ? "  " : "　";
    byId("position").textContent = block.label + prefix + (index + 1) + " / " + group.length;
    const excerpt = byId("excerpt");
    const [left, right] = nearby(chosen);
    excerpt.replaceChildren(left, element("mark", label), right);
    byId("before").disabled = byId("after").disabled = group.length < 2;
    byId("link-label").hidden = !chosen.numbered || !entries.some(e => e !== chosen && e.label === label);
    panel.hidden = false;
    decorate(former);
  }

  function choose(key, selected) {
    kind = key;
    byId("peers").checked = false;
    group = entries.filter(e => e.kind === kind);
    walk(selected ? group.indexOf(selected) : 0);
    byId(group.length > 1 ? "after" : "locate").focus({ preventScroll: true });
    panel.scrollIntoView({ block: "nearest" });
  }
  function hide() {
    const former = chosen;
    group = [];
    chosen = undefined;
    index = -1;
    panel.hidden = true;
    byId("peers").checked = false;
    byId("excerpt").replaceChildren();
    byId("position").textContent = "";
    if (former) decorate(former);
  }
  function dismiss() {
    hide();
    counts.querySelector('[data-kind="' + kind + '"]')?.focus();
  }
  byId("dismiss").onclick = dismiss;
  byId("before").onclick = () => walk(index - 1);
  byId("after").onclick = () => walk(index + 1);
  byId("peers").onchange = event => {
    group = entries.filter(entry => event.target.checked ? entry.label === chosen.label : entry.kind === kind);
    walk(group.indexOf(chosen));
  };
  byId("locate").onclick = () => locate(chosen.location);
  panel.onkeydown = event => {
    if (event.key === "Escape") { event.preventDefault(); dismiss(); }
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      walk(index + (event.key === "ArrowLeft" ? -1 : 1));
    }
  };
  function activate(event) {
    const number = event.target.closest("mark")?.dataset.number;
    if (number === undefined) return;
    const entry = entries[Number(number)];
    choose(entry.kind, entry);
  }
  preview.onclick = event => {
    if (getSelection().isCollapsed) activate(event);
  };
  preview.onkeydown = event => {
    if (event.key === "Enter" || event.key === " ") { event.preventDefault(); activate(event); }
  };

  function selection() {
    const selected = getSelection();
    if (!selected.rangeCount || selected.isCollapsed) return;
    const range = selected.getRangeAt(0);
    for (const line of fields.values()) {
      if (!line.body.contains(range.commonAncestorContainer)) continue;
      const before = document.createRange();
      before.selectNodeContents(line.body);
      before.setEnd(range.startContainer, range.startOffset);
      const from = before.toString().length;
      const to = from + range.toString().length;
      if (line.items.some(m => m.start < to && m.end > from)) return;
      return { line, from, to };
    }
  }
  editing.onpointerdown = () => { capture = selection(); };
  editing.onpointercancel = () => { capture = undefined; };
  editing.onmousedown = event => event.preventDefault();
  editing.onclick = event => {
    const selected = event.detail && capture ? capture : selection();
    capture = undefined;
    const value = selected?.line.value.slice(selected.from, selected.to).trim();
    if (value) mask(value);
    else announce(t("pickDraft"));
  };

  function render(result) {
    capture = chosen = undefined;
    hide();
    fields.clear();
    entries = [];
    preview.replaceChildren();
    counts.replaceChildren();
    const sheet = result?.sheet;
    const enabled = Boolean(sheet?.hasContent);
    preview.hidden = !enabled;
    byId("draft-edits").hidden = !enabled || !sheet.blocks.some(b => b.key === "story" || b.key === "expected");
    if (!enabled) return;
    for (const { key, label, count } of sheet.counts) {
      const button = element("button", label + " × " + count);
      button.type = "button";
      button.dataset.kind = key;
      button.setAttribute("aria-label", t("review") + "　" + label + " " + count);
      button.setAttribute("aria-controls", "inspect");
      button.onclick = () => choose(key);
      counts.append(button);
    }
    preview.append(element("h3", sheet.title));
    for (const block of sheet.blocks) {
      const body = document.createElement("p");
      body.dir = "auto";
      preview.append(element("h4", block.label), body);
      if (block.key !== "story" && block.key !== "expected") {
        body.textContent = block.parts[0].text;
        if (block.key === "codes") body.className = "hints";
        continue;
      }
      const line = { body, items: [], value: block.parts.map(p => p.text).join("") };
      fields.set(block.key, line);
      let start = 0;
      for (const part of block.parts) {
        const end = start + part.text.length;
        if (part.kind) {
          const item = {
            line, block, start, end, number: entries.length, label: part.text, kind: part.kind,
            numbered: !["credential", "private"].includes(part.kind), location: result.locations[entries.length],
          };
          entries.push(item);
          line.items.push(item);
        }
        start = end;
      }
      paint(line);
    }
    decorate();
  }
  return { render };
};
