globalThis.FeedbackScreenshots = ({ byId, t, english }) => {
  const id = name => byId("shot-" + name);
  const dialog = byId("shot");
  const slots = [null, null];
  const numbers = ["x", "y", "w", "h"];
  let current = 0, proof, matches, search, busy = false, version = 0;
  const slot = () => slots[current];
  const personal = () => slot() && !slot().suggestions;
  const title = () => { id("launch").textContent = t(personal() ? "shotPresent" : "shotLaunch"); };
  const say = (key, bad = false) => {
    id("status").textContent = t(key);
    id("status").classList.toggle("problem", bad);
  };
  const surface = FeedbackSurface({ byId, act, onPan(value) {
    id("help").textContent = t(value ? "shotScroll" : "shotHelp");
  } });
  const dimensions = () => ({ w: slot().image.width, h: slot().image.height });
  function practice() {
    return { ...FeedbackExample(english()), english: english(), editor: FeedbackMarks.history() };
  }
  function release(i) {
    const draft = slots[i];
    if (!draft) return;
    if (draft.suggestions) draft.image.width = 0;
    else draft.image.close();
    slots[i] = null;
  }
  function releaseProof() {
    proof?.bitmap.close();
    proof = undefined;
  }
  function label(index) { return t("shotMask") + " " + (index + 1); }
  function controls() {
    const { editor, suggestions } = slot(), r = editor.active;
    id("rect").hidden = !r;
    id("find").disabled = busy || !r || editor.boxes.length >= 100;
    id("undo").disabled = !editor.canUndo;
    id("redo").disabled = !editor.canRedo;
    id("add").disabled = editor.boxes.length >= 100;
    id("finish").disabled = !r || busy;
    if (suggestions) {
      for (const [i, name] of ["email", "name"].entries()) {
        const a = suggestions[i];
        id(name).disabled = editor.boxes.some(b => b.x === a.x && b.y === a.y && b.w === a.w && b.h === a.h);
      }
    }
    if (r) {
      const { w, h } = dimensions();
      const max = { x: w - r.w, y: h - r.h, w: w - r.x, h: h - r.y };
      for (const key of numbers) {
        id(key).max = max[key];
        id(key).value = r[key];
      }
      const list = id("list");
      if (list.options.length !== editor.boxes.length) {
        list.replaceChildren(...editor.boxes.map((_, i) => new Option(label(i), i)));
      }
      list.selectedIndex = editor.index;
    } else id("list").replaceChildren();
    if (!busy) {
      if (!r) say("shotIdle");
      else {
        const n = editor.boxes.length, k = FeedbackMarks.coverage(editor.boxes).pixels.toLocaleString("en-US");
        id("status").classList.remove("problem");
        id("status").textContent = english()
          ? label(editor.index) + " of " + n + ", " + k + " pixels covered"
          : "第 " + (editor.index + 1) + " 处，共 " + n + " 处。遮挡 " + k + " 个像素。";
      }
    }
  }
  function block(flag) {
    busy = flag;
    surface.lock(flag);
    id("open").disabled = id("clear").disabled = flag;
    id("find").disabled = flag || !slot()?.editor.active || slot().editor.boxes.length >= 100;
    id("edit").inert = flag;
    id("finish").disabled = flag || !slot()?.editor.active;
  }
  function display() {
    const { image, editor, suggestions } = slot();
    const sealed = Boolean(proof);
    title();
    id("found").hidden = id("all").hidden = id("stop").hidden = true;
    id("tag").hidden = !suggestions;
    id("clear").hidden = Boolean(suggestions) || sealed;
    id("practice").hidden = !suggestions;
    id("mode").textContent = t(sealed ? "shotReview" : "shotEdit");
    id("open").hidden = id("guide").hidden = id("edit").hidden = id("finish").hidden = sealed;
    id("find").hidden = sealed;
    id("proof").hidden = id("save").hidden = id("back").hidden = !sealed;
    id("size").textContent = image.width + " × " + image.height;
    dialog.scrollTop = id("body").scrollTop = 0;
    surface.show(proof?.bitmap ?? image, sealed ? null : editor, sealed ? null : slot().position);
    if (sealed) {
      const pixels = proof.pixels.toLocaleString("en-US");
      id("count").textContent = english()
        ? "Verified " + pixels + " opaque mask pixels."
        : "已逐点核对 " + pixels + " 个遮挡像素，全部为不透明纯色。";
      say("shotPreview");
    } else controls();
  }
  function act(action, value) {
    if (busy || proof || matches) return;
    surface.cancel();
    const { editor } = slot();
    if (action === "add" && editor.boxes.length >= 100) {
      surface.render();
      return say("shotMax");
    }
    editor[action](value);
    surface.render();
    controls();
  }
  function add(r) {
    surface.setPan(false);
    act("add", r);
    surface.reveal(slot().editor.active, true);
    surface.focus();
  }
  id("add").onclick = () => {
    const { w, h } = dimensions();
    add(FeedbackMarks.rectangle(dimensions(), { x: w * 0.34, y: h * 0.45 }, { x: w * 0.66, y: h * 0.55 }));
  };
  id("email").onclick = () => add(slot().suggestions[0]);
  id("name").onclick = () => add(slot().suggestions[1]);
  id("remove").onclick = () => {
    act("remove");
    if (!slot().editor.active) id("add").focus();
  };
  for (const command of ["undo", "redo"]) id(command).onclick = () => {
    act(command);
    if (id(command).disabled) surface.focus();
  };
  id("list").onchange = e => {
    act("select", e.target.selectedIndex);
    surface.reveal(slot().editor.active, true);
  };
  for (const key of numbers) {
    const input = id(key);
    input.onchange = () => {
      const r = slot().editor.active;
      if (!Number.isFinite(input.valueAsNumber)) { input.value = r[key]; return; }
      act("change", FeedbackMarks.resize(dimensions(), r, key, input.valueAsNumber));
      surface.reveal(slot().editor.active);
    };
    input.onkeydown = e => { if (e.key === "Enter") surface.focus(); };
  }
  dialog.addEventListener("keydown", e => {
    if (e.target.tagName === "INPUT" || proof || busy || matches) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
      e.preventDefault();
      act(e.shiftKey ? "redo" : "undo");
    }
  });

  function visit(index) {
    const { hits } = matches;
    matches.index = (index + hits.length) % hits.length;
    surface.highlight(hits, matches.index);
    const n = matches.index + 1, total = hits.length;
    id("matched").textContent = total === 1
      ? (english() ? "One more copy" : "另有一处相同内容")
      : (english() ? "Copy " + n + " of " + total : "第 " + n + " 处，共 " + total + " 处");
    const { x, y, w, h } = hits[matches.index];
    const crop = id("crop");
    const scale = Math.min(5, 720 / w, 320 / h);
    crop.width = Math.max(1, Math.round(w * scale));
    crop.height = Math.max(1, Math.round(h * scale));
    crop.getContext("2d").drawImage(id("canvas"), x, y, w, h, 0, 0, crop.width, crop.height);
    id("status").textContent = w + " × " + h + " px";
  }
  function endSearch(action) {
    const group = matches;
    search?.abort();
    search = matches = undefined;
    id("crop").width = id("crop").height = 0;
    block(false);
    surface.highlight();
    display();
    if (action === "all" || action === "one") {
      const taken = action === "all" ? group.hits : [group.hits[group.index]];
      act("addMany", taken);
      surface.reveal(taken[0], true);
      surface.focus();
    } else id("find").focus();
  }
  id("find").onclick = async () => {
    surface.cancel();
    const { image, editor } = slot();
    slot().position = surface.positionInView();
    search = new AbortController();
    const { signal } = search;
    block(true);
    id("finish").hidden = true;
    id("stop").hidden = false;
    id("stop").focus();
    say("shotSearching");
    let result;
    try {
      result = await FeedbackTwins.search(image, editor.active, editor.boxes, 100 - editor.boxes.length, signal);
    } catch {
      if (signal.aborted) return;
      endSearch();
      return say("shotScanError", true);
    }
    if (signal.aborted) return;
    const { reason, hits } = result;
    if (!hits.length) {
      endSearch();
      return say({ dense: "shotDense", uniform: "shotUniform", none: "shotNoMore" }[reason]);
    }
    matches = { hits, index: 0 };
    search = undefined;
    block(false);
    id("open").hidden = id("clear").hidden = id("guide").hidden = id("edit").hidden = true;
    id("find").hidden = true;
    id("found").hidden = id("all").hidden = false;
    id("visit").hidden = id("group-note").hidden = hits.length === 1;
    id("all").textContent = t(hits.length === 1 ? "shotSingle" : "shotEach");
    id("mode").textContent = t("shotFound");
    id("body").scrollTop = 0;
    visit(0);
    id("all").focus();
  };
  id("less").onclick = () => visit(matches.index - 1);
  id("more").onclick = () => visit(matches.index + 1);
  id("stop").onclick = () => endSearch();
  id("all").onclick = () => endSearch("all");
  id("one").onclick = () => endSearch("one");

  // A close, reset or draft switch invalidates outstanding decodes and encodes.
  async function read(file) {
    if (!file || busy || proof || matches) return;
    surface.cancel();
    const ticket = ++version;
    block(true);
    say("shotBusy");
    let image;
    try {
      image = await FeedbackPicture.open(file);
    } catch (e) {
      if (ticket === version) {
        block(false);
        say(e instanceof RangeError ? "shotIdle" : "shotInvalid", true);
      }
      return;
    }
    if (ticket !== version) { image.close(); return; }
    release(current);
    slots[current] = { image, editor: FeedbackMarks.history() };
    block(false);
    display();
    surface.focus();
  }
  id("open").onclick = () => id("file").click();
  id("file").onchange = e => {
    const file = e.target.files[0];
    e.target.value = "";
    read(file);
  };
  dialog.addEventListener("paste", e => {
    const [file] = e.clipboardData.files;
    if (!file) return;
    e.preventDefault();
    read(file);
  });
  id("clear").onclick = () => {
    surface.cancel();
    release(current);
    slots[current] = practice();
    display();
    id("open").focus();
  };
  id("finish").onclick = async () => {
    surface.cancel();
    const ticket = ++version;
    block(true);
    say("shotVerifying");
    let result;
    try {
      result = await FeedbackPicture.finish(slot().image, slot().editor.boxes);
    } catch {
      if (ticket === version) {
        block(false);
        say("shotProblem", true);
      }
      return;
    }
    if (ticket !== version) { result.bitmap.close(); return; }
    slot().position = surface.positionInView();
    proof = result;
    block(false);
    display();
    id("save").focus();
  };
  id("save").onclick = () => {
    const link = document.createElement("a");
    const url = URL.createObjectURL(proof.blob);
    link.href = url;
    link.download = english() ? "masked.png" : "遮挡截图.png";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    say("shotSaved");
  };
  id("back").onclick = () => {
    releaseProof();
    display();
    surface.focus();
  };
  function hide() {
    if (dialog.open && !proof && !matches && !search) slot().position = surface.positionInView();
    version++;
    search?.abort();
    search = matches = undefined;
    id("crop").width = id("crop").height = 0;
    surface.clear();
    releaseProof();
    block(false);
    if (dialog.open) dialog.close();
    id("status").textContent = "";
    id("count").textContent = "";
  }
  id("launch").onclick = () => {
    if (!slot()) slots[current] = practice();
    if (slot().suggestions && slot().english !== english()) {
      const { editor } = slot();
      release(current);
      slots[current] = { ...practice(), editor };
    }
    dialog.showModal();
    dialog.scrollTop = 0;
    display();
  };
  id("close").onclick = hide;
  dialog.addEventListener("cancel", e => {
    if (e.defaultPrevented) return;
    e.preventDefault();
    if (search || matches) endSearch();
    else hide();
  });
  return {
    switchDraft(sample) {
      id("list").replaceChildren();
      current = Number(sample);
      if (!sample) release(1);
      title();
    },
    clear() {
      hide();
      release(current);
      title();
    },
    clearAll() {
      hide();
      release(0);
      release(1);
      current = 0;
      title();
    },
  };
};
