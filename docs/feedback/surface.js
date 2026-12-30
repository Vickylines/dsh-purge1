// The bitmap is the source of truth for scale and coordinates. Only the
// selection handles live outside the flattened preview.
globalThis.FeedbackSurface = ({ byId, act, onPan }) => {
  const { rectangle, move, corner, hit } = FeedbackMarks;
  const paper = byId("shot-paper"), frame = byId("shot-edge"), view = byId("shot-viewport");
  const canvas = byId("shot-canvas"), ctx = canvas.getContext("2d", { alpha: false });
  const zoom = byId("shot-zoom"), panButton = byId("shot-pan");
  let image, history, size, drag, previous, pan = false, locked = false;
  const hits = byId("shot-hits");
  let preview;
  const editable = () => history && !preview;
  function border(r) {
    frame.hidden = !r || Boolean(preview);
    if (r) place(frame, r);
  }
  function place(node, r) {
    const percent = a => (a * 100) + "%";
    node.style.left = percent(r.x / size.w);
    node.style.top = percent(r.y / size.h);
    node.style.width = percent(r.w / size.w);
    node.style.height = percent(r.h / size.h);
  }
  function paint(boxes, selected) {
    if (!previous) FeedbackPicture.paint(ctx, image, boxes);
    else if (boxes !== previous) {
      // Repaint only the old and new footprints. Draw intersecting marks in
      // their original order when one of two overlapping marks moves away.
      for (const r of previous) if (!boxes.includes(r)) FeedbackPicture.paint(ctx, image, boxes, r);
      for (const r of boxes) if (!previous.includes(r)) FeedbackPicture.paint(ctx, image, boxes, r);
    }
    previous = boxes;
    border(selected);
  }
  function render() {
    if (history) paint(history.boxes, history.active);
    else paint([], null);
  }
  function reveal(r, always = false) {
    if (!r || !size) return;
    const position = paper.getBoundingClientRect(), parent = view.getBoundingClientRect();
    const px = position.width / size.w, py = position.height / size.h;
    const x = position.left - parent.left + (r.x + r.w / 2) * px;
    const y = position.top - parent.top + (r.y + r.h / 2) * py;
    if (always || x < 12 || x > parent.width - 12) view.scrollLeft += x - parent.width / 2;
    if (always || y < 12 || y > parent.height - 12) view.scrollTop += y - parent.height / 2;
  }
  function setPan(value) {
    pan = value;
    panButton.setAttribute("aria-pressed", String(pan));
    view.classList.toggle("panning", pan);
    onPan(pan && Boolean(history));
  }
  function layout() {
    if (!size || !view.clientWidth) return;
    const fit = Math.min(1, (view.clientWidth - 24) / size.w, (view.clientHeight - 24) / size.h);
    const scale = Number(zoom.value) || fit;
    paper.style.width = Math.max(1, scale * size.w) + "px";
    paper.style.height = Math.max(1, scale * size.h) + "px";
    const fits = scale * size.w <= view.clientWidth && scale * size.h <= view.clientHeight;
    panButton.hidden = fits || !editable();
    if (pan && fits && editable()) setPan(false);
  }
  new ResizeObserver(layout).observe(view);
  zoom.onchange = () => {
    layout();
    if (preview) reveal(preview, true);
    else if (history?.active) reveal(history.active, true);
    else view.scrollTo(0, 0);
  };
  panButton.onclick = () => setPan(!pan);
  function position(e) {
    const d = paper.getBoundingClientRect();
    return { x: (e.clientX - d.left) * size.w / d.width, y: (e.clientY - d.top) * size.h / d.height };
  }
  function proposed(e) {
    const p = position(e);
    if (drag.kind === "move") {
      return move(size, drag.box, p.x - drag.start.x, p.y - drag.start.y);
    }
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 2) return;
    return rectangle(size, drag.start, p);
  }
  canvas.onpointerdown = e => {
    if (locked || drag || !e.isPrimary || e.button !== 0) return;
    canvas.focus({ preventScroll: true });
    canvas.setPointerCapture(e.pointerId);
    const base = { id: e.pointerId, x: e.clientX, y: e.clientY };
    if (pan || !editable()) {
      drag = { ...base, kind: "pan", left: view.scrollLeft, top: view.scrollTop };
      return;
    }
    const p = position(e);
    const halo = (e.pointerType === "touch" ? 16 : 8) * size.w / paper.getBoundingClientRect().width;
    const fixed = corner(history.active, p, halo);
    const at = hit(history.boxes, p);
    if (fixed) drag = { ...base, kind: "resize", start: fixed };
    else if (at >= 0) {
      act("select", at);
      drag = { ...base, kind: "move", start: p, box: history.active };
    } else drag = { ...base, kind: "draw", start: p };
  };
  canvas.onpointermove = e => {
    if (e.pointerId !== drag?.id) return;
    if (drag.kind === "pan") {
      view.scrollTo(drag.left + drag.x - e.clientX, drag.top + drag.y - e.clientY);
      return;
    }
    const r = proposed(e);
    if (!r) return render();
    const boxes = drag.kind === "draw" ? [...history.boxes, r] : history.boxes.with(history.index, r);
    paint(boxes, r);
  };
  canvas.onpointerup = e => {
    if (drag?.id !== e.pointerId) return;
    const kind = drag.kind;
    const r = kind === "pan" ? null : proposed(e);
    drag = undefined;
    if (r) act(kind === "draw" ? "add" : "change", r);
    else render();
  };
  function cancel() {
    if (!drag) return false;
    const id = drag.id;
    drag = undefined;
    if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
    render();
    return true;
  }
  canvas.onlostpointercapture = canvas.onpointercancel = e => {
    if (drag?.id === e.pointerId) cancel();
  };
  byId("shot").addEventListener("cancel", e => { if (cancel()) e.preventDefault(); });
  canvas.onkeydown = e => {
    if (locked || drag) return;
    const arrow = { ArrowLeft: [-1, 0], ArrowUp: [0, -1], ArrowRight: [1, 0], ArrowDown: [0, 1] }[e.key];
    if (arrow) {
      e.preventDefault();
      const [x, y] = arrow;
      if (pan || !editable() || !history.active) return view.scrollBy(x * 60, y * 60);
      const step = e.shiftKey ? 10 : 1;
      act("change", move(size, history.active, x * step, y * step));
      reveal(history.active);
    } else if (editable() && history.active && ["Backspace", "Delete"].includes(e.key)) {
      e.preventDefault();
      act("remove");
    }
  };
  function highlight(items = [], index = 0) {
    cancel();
    preview = items[index];
    hits.hidden = !preview;
    hits.replaceChildren(...items.map((r, i) => {
      const mark = document.createElement("div");
      place(mark, r);
      if (i === index) mark.className = "selected";
      return mark;
    }));
    setPan(Boolean(preview));
    layout();
    border(history?.active);
    reveal(preview, true);
  }
  function positionInView() {
    return { zoom: zoom.value, x: view.scrollLeft, y: view.scrollTop };
  }
  function show(source, editor, position) {
    cancel();
    image = source;
    history = editor;
    previous = undefined;
    size = { w: image.width, h: image.height };
    canvas.width = size.w;
    canvas.height = size.h;
    zoom.value = position?.zoom ?? "0";
    setPan(!history);
    layout();
    view.scrollTo(position?.x ?? 0, position?.y ?? 0);
    render();
  }
  function clear() {
    cancel();
    image = history = size = previous = preview = undefined;
    hits.replaceChildren();
    hits.hidden = true;
    canvas.width = canvas.height = 0;
    border(null);
  }
  return { show, render, clear, reveal, cancel, setPan, highlight, positionInView,
    lock(flag) { locked = flag; },
    focus() { canvas.focus({ preventScroll: true }); },
  };
};
