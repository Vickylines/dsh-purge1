// All bounds are source pixels. Left and top are inclusive, right and bottom exclusive.
globalThis.FeedbackMarks = (() => {
  const clamp = (value, lo, hi) => Math.min(hi, Math.max(lo, value));
  function span(a, b, limit) {
    const from = clamp(Math.floor(Math.min(a, b)), 0, limit - 1);
    return [from, clamp(Math.ceil(Math.max(a, b)), from + 1, limit) - from];
  }
  function rectangle(size, a, b) {
    const [x, w] = span(a.x, b.x, size.w);
    const [y, h] = span(a.y, b.y, size.h);
    return { x, y, w, h };
  }
  function move(size, box, dx, dy) {
    return { ...box, x: clamp(box.x + Math.round(dx), 0, size.w - box.w),
      y: clamp(box.y + Math.round(dy), 0, size.h - box.h) };
  }
  function resize(size, box, key, value) {
    const limit = { x: size.w - box.w, y: size.h - box.h, w: size.w - box.x, h: size.h - box.y };
    return { ...box, [key]: clamp(Math.round(value), key === "x" || key === "y" ? 0 : 1, limit[key]) };
  }
  function hit(boxes, point) {
    return boxes.findLastIndex(r => point.x >= r.x && point.x < r.x + r.w && point.y >= r.y && point.y < r.y + r.h);
  }
  function corner(r, p, halo) {
    if (!r) return;
    const right = r.x + r.w, bottom = r.y + r.h;
    const leftSide = p.x < r.x + r.w / 2, topSide = p.y < r.y + r.h / 2;
    const dx = Math.abs(p.x - (leftSide ? r.x : right));
    const dy = Math.abs(p.y - (topSide ? r.y : bottom));
    if (dx <= Math.min(halo, r.w / 3) && dy <= Math.min(halo, r.h / 3)) {
      return { x: leftSide ? right : r.x, y: topSide ? bottom : r.y };
    }
  }

  // Between two consecutive horizontal edges the union is constant.
  // Adjacent spans can be checked in a single pass over the decoded pixels.
  function coverage(boxes) {
    const edges = [...new Set(boxes.flatMap(r => [r.y, r.y + r.h]))].sort((a, b) => a - b);
    const ordered = [...boxes].sort((a, b) => a.x - b.x);
    const bands = [];
    let pixels = 0;
    for (let i = 1; i < edges.length; i++) {
      const y = edges[i - 1], h = edges[i] - y, runs = [];
      for (const r of ordered) {
        if (y < r.y || y >= r.y + r.h) continue;
        const prev = runs.at(-1);
        if (prev && r.x <= prev.end) prev.end = Math.max(prev.end, r.x + r.w);
        else runs.push({ x: r.x, end: r.x + r.w });
      }
      if (runs.length) {
        bands.push({ y, h, runs });
        for (const run of runs) pixels += h * (run.end - run.x);
      }
    }
    return { bands, pixels };
  }

  function history() {
    let now = { boxes: [], index: -1 };
    const past = [], future = [];
    function save(boxes, index) {
      past.push(now);
      if (past.length > 100) past.shift();
      future.length = 0;
      now = { boxes, index };
    }
    return {
      get boxes() { return now.boxes; },
      get index() { return now.index; },
      get active() { return now.boxes[now.index]; },
      get canUndo() { return past.length > 0; },
      get canRedo() { return future.length > 0; },
      select(index) { now = { ...now, index }; },
      add(r) { this.addMany([r]); },
      addMany(items) { save([...now.boxes, ...items], now.boxes.length); },
      change(r) {
        const box = this.active;
        if (r.x === box.x && r.y === box.y && r.w === box.w && r.h === box.h) return;
        save(now.boxes.with(now.index, r), now.index);
      },
      remove() {
        const boxes = now.boxes.toSpliced(now.index, 1);
        save(boxes, Math.min(now.index, boxes.length - 1));
      },
      undo() {
        if (!past.length) return;
        future.push(now);
        now = past.pop();
      },
      redo() {
        if (!future.length) return;
        past.push(now);
        now = future.pop();
      },
    };
  }
  return { rectangle, move, resize, corner, hit, coverage, history };
})();
