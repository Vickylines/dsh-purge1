// Look for identical image regions in the locally composited source.
// Row signatures select candidates. Only a full pixel comparison accepts one.
globalThis.FeedbackTwins = (() => {
  const factor = 65599;
  function row(pixels, index, width) {
    let value = 0;
    for (let end = index + width; index < end; index++) value = (Math.imul(value, factor) + pixels[index]) | 0;
    return value;
  }
  function identical(pixels, from, to, stride, w, h) {
    for (let y = 0; y < h; y++, from += stride, to += stride) {
      for (let x = 0; x < w; x++) if (pixels[from + x] !== pixels[to + x]) return false;
    }
    return true;
  }
  function covered(bands, x, y, w, h) {
    const bottom = y + h;
    for (const band of bands) {
      if (band.y + band.h <= y) continue;
      if (band.y > y || !band.runs.some(run => run.x <= x && x + w <= run.end)) return false;
      y = band.y + band.h;
      if (y >= bottom) return true;
    }
    return false;
  }
  function* rows(pixels, width, height, box, masks, limit) {
    const { w, h } = box;
    const from = box.y * width + box.x;
    const pattern = new Int32Array(h), prefix = new Uint16Array(h);
    const { bands } = FeedbackMarks.coverage(masks);
    const columns = width - w + 1;
    const state = new Uint16Array(columns);
    let scale = 1, flat = true;
    for (let i = 0; i < w; i++) scale = Math.imul(scale, factor);
    for (let y = 0; y < h; y++) {
      const start = from + y * width;
      pattern[y] = row(pixels, start, w);
      if (flat) {
        for (let x = 0; x < w; x++) if (pixels[start + x] !== pixels[from]) { flat = false; break; }
      }
    }
    if (flat) return { reason: "uniform", hits: [] };
    for (let y = 1, k = 0; y < h; y++) {
      while (k && pattern[k] !== pattern[y]) k = prefix[k - 1];
      if (pattern[k] === pattern[y]) k++;
      prefix[y] = k;
    }

    // Each possible left edge has a vertical KMP state. Scan one row at
    // a time so the auxiliary arrays scale with width and pattern height.
    const hits = [];
    for (let y = 0; y < height; y++) {
      const start = y * width;
      let value = row(pixels, start, w);
      for (let x = 0; x < columns; x++) {
        if (x) {
          const left = start + x - 1;
          value = (Math.imul(value, factor) - Math.imul(pixels[left], scale) + pixels[left + w]) | 0;
        }
        let k = state[x];
        while (k && value !== pattern[k]) k = prefix[k - 1];
        if (value === pattern[k]) k++;
        if (k === h) {
          const top = y + 1 - h;
          if (!covered(bands, x, top, w, h) && identical(pixels, from, top * width + x, width, w, h)) {
            if (hits.length === limit) return { reason: "dense", hits: [] };
            hits.push({ x, y: top, w, h });
          }
          k = prefix[h - 1];
        }
        state[x] = k;
      }
      if (y % 32 === 31) yield y;
    }
    return { reason: hits.length ? "found" : "none", hits };
  }

  // Sample the image to pick a less frequent colour in the selected region.
  // Only positions with that exact pixel can contain a copy. The sample
  // changes search order, never which pixels must agree.
  const bucket = p => ((p >>> 3) & 31) | ((p >>> 6) & 992) | ((p >>> 9) & 31744);
  function* anchors(pixels, width, height, box, masks, limit) {
    const { x, y, w, h } = box;
    const from = y * width + x;
    // Fixed-cost sampling keeps large two-colour screens inexpensive. A
    // prime sample count avoids walking a single column on common widths.
    const samples = 16381;
    const counts = new Uint16Array(32768);
    const step = pixels.length / samples;
    for (let i = 0; i < samples; i++) counts[bucket(pixels[Math.floor((i + 0.5) * step)])]++;
    let lowest = Infinity, pivot = 0, flat = true;
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        const delta = dy * width + dx;
        const value = pixels[from + delta];
        if (value !== pixels[from]) flat = false;
        const score = counts[bucket(value)];
        if (score < lowest) { lowest = score; pivot = delta; }
      }
      if (dy % 128 === 127) yield;
    }
    if (flat) return { reason: "uniform", hits: [] };
    if (lowest * 32 > samples) return;
    const hits = [];
    const { bands } = FeedbackMarks.coverage(masks);
    const end = (height - h) * width + width - w + pivot;
    const value = pixels[from + pivot];
    // A regularly spaced pattern can mislead the sample. Switch to scanning
    // rows if candidate checks alone would cost another pass over the image.
    let cost = 0, steps = 0;
    search: for (let start = pivot; start <= end;) {
      const i = pixels.indexOf(value, start);
      if (i < 0 || i > end) break;
      const pos = i - pivot;
      start = i + 1;
      if (++steps > 4096 || cost > pixels.length) return;
      if (pos === from || pos % width > width - w) continue;
      for (let dy = 0; dy < h; dy++) {
        const begin = dy * width;
        cost += w;
        for (let j = begin; j < begin + w; j++) {
          if (pixels[from + j] !== pixels[pos + j]) continue search;
        }
      }
      const left = pos % width, top = Math.floor(pos / width);
      if (covered(bands, left, top, w, h)) continue;
      if (hits.length === limit) return { reason: "dense", hits: [] };
      hits.push({ x: left, y: top, w, h });
    }
    return { reason: hits.length ? "found" : "none", hits };
  }

  function* locate(pixels, width, height, box, masks, limit) {
    if (pixels.length >= 65536) {
      const result = yield* anchors(pixels, width, height, box, masks, limit);
      if (result) return result;
    }
    return yield* rows(pixels, width, height, box, masks, limit);
  }

  function source(image) {
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext("2d", { alpha: false, willReadFrequently: true });
    try {
      FeedbackPicture.paint(ctx, image, []);
      const data = ctx.getImageData(0, 0, image.width, image.height).data;
      return new Uint32Array(data.buffer, data.byteOffset, data.length / 4);
    } finally {
      canvas.width = 0;
    }
  }
  async function search(image, box, masks, limit, signal) {
    const finder = locate(source(image), image.width, image.height, box, masks, limit);
    let start = performance.now();
    for (;;) {
      signal.throwIfAborted();
      const step = finder.next();
      if (step.done) return step.value;
      if (performance.now() - start >= 10) {
        await new Promise(done => setTimeout(done, 0));
        start = performance.now();
      }
    }
  }
  return { locate, rows, search };
})();
