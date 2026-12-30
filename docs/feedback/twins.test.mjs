import { test } from "node:test";
import assert from "node:assert/strict";
import "./marks.js";
import "./twins.js";

function locate(image, width, box, masks = [box], limit = 100) {
  const search = FeedbackTwins.locate(image, width, image.length / width, box, masks, limit);
  let step;
  do { step = search.next(); } while (!step.done);
  return step.value;
}
function direct(a, width, r, boxes) {
  const height = a.length / width;
  const sample = (x, y) => {
    const row = [];
    for (let j = y; j < y + r.h; j++) for (let i = x; i < x + r.w; i++) row.push(a[j * width + i]);
    return row;
  };
  const original = sample(r.x, r.y);
  if (original.every(pixel => pixel === original[0])) return { reason: "uniform", hits: [] };
  const hits = [];
  for (let y = 0; y <= height - r.h; y++) for (let x = 0; x <= width - r.w; x++) {
    const part = sample(x, y);
    if (part.some((color, i) => color !== original[i])) continue;
    const hidden = part.every((_, i) => {
      const px = x + i % r.w, py = y + Math.floor(i / r.w);
      return boxes.some(b => b.x <= px && px < b.x + b.w && b.y <= py && py < b.y + b.h);
    });
    if (!hidden) hits.push({ x, y, w: r.w, h: r.h });
  }
  return { reason: hits.length ? "found" : "none", hits };
}
test("all crops of all two-colour images on a 4 by 3 grid", () => {
  const crops = [];
  for (let x = 0; x < 4; x++) for (let y = 0; y < 3; y++) {
    for (let w = 1; w <= 4 - x; w++) for (let h = 1; h <= 3 - y; h++) crops.push({ x, y, w, h });
  }
  assert.equal(crops.length, 60);
  for (let bits = 0; bits < 4096; bits++) {
    const data = Uint32Array.from({ length: 12 }, (_, i) => bits & (1 << i) ? 0xff413223 : 0xfff7ffff);
    for (const r of crops) assert.deepEqual(locate(data, 4, r), direct(data, 4, r, [r]));
  }
});

test("overlaps in both directions and exclusion by the union of existing masks", () => {
  const w = 13, h = 15;
  const image = Uint32Array.from({ length: w * h }, (_, i) => (Math.floor(i / w) % 3) * 10 + (i % w) % 2);
  const box = { x: 1, y: 2, w: 4, h: 5 };
  const masks = [box, { x: 9, y: 8, w: 4, h: 2 }, { x: 9, y: 10, w: 4, h: 3 }];
  assert.deepEqual(locate(image, w, box, masks), direct(image, w, box, masks));
  assert.deepEqual(locate(image, w, box, masks, 2), { reason: "dense", hits: [] });
});

test("row selection is followed by a complete comparison", () => {
  const a = Uint32Array.from([17, 130000, 1, 18, 64401, 1, 17, 130000]);
  assert.deepEqual(locate(a, 8, { x: 0, y: 0, w: 2, h: 1 }).hits, [{ x: 6, y: 0, w: 2, h: 1 }]);
  const pixels = new Uint32Array(200 * 201);
  const r = { x: 3, y: 11, w: 92, h: 186 };
  for (let y = 0; y < 201; y++) for (let x = 0; x < 200; x++) pixels[y * 200 + x] = (x % 100) * 201 + y;
  assert.equal(locate(pixels, 200, r).hits.length, 1);
  pixels[196 * 200 + 194]++;
  assert.equal(locate(pixels, 200, r).reason, "none");
});

test("seeded colour patterns with copied regions and arbitrary previous masks", () => {
  let seed = 309723;
  function random(n) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((seed / 4294967296) * n);
  }
  for (let i = 0; i < 1800; i++) {
    const w = 3 + random(27), h = 4 + random(35);
    const image = Uint32Array.from({ length: w * h }, () => random(4294967296));
    const rect = () => {
      const x = random(w), y = random(h);
      return { x, y, w: 1 + random(w - x), h: 1 + random(h - y) };
    };
    const box = rect();
    const start = random(w - box.w + 1) + random(h - box.h + 1) * w;
    const mask = [box, rect(), rect()];
    const original = image.slice();
    for (let j = 0; j < box.h; j++) {
      const index = (box.y + j) * w + box.x;
      image.set(original.subarray(index, index + box.w), start + j * w);
    }
    assert.deepEqual(locate(image, w, box, mask), direct(image, w, box, mask));
  }
});

test("a group of matches can be reversed in a single edit", () => {
  const h = FeedbackMarks.history();
  const seed = { x: 9, y: 0, w: 80, h: 20 };
  h.add(seed);
  h.addMany([30, 60, 90, 120].map(y => ({ ...seed, y })));
  assert.equal(h.boxes.length, 5);
  assert.equal(h.index, 1);
  h.undo();
  assert.deepEqual(h.boxes, [seed]);
  h.redo();
  assert.equal(h.boxes[4].y, 120);
});

function exhaust(iterator) {
  let state;
  do { state = iterator.next(); } while (!state.done);
  return state.value;
}

test("large samples, copied stamps and misleading colour frequencies", () => {
  const w = 523, h = 319;
  const target = { x: 13, y: 47, w: 31, h: 19 };
  const points = [[13, 47], [222, 76], [16, 279], [492, 300]];
  for (let mode = 0; mode < 6; mode++) {
    const data = Uint32Array.from({ length: w * h }, (_, i) => [
      0xffffffff, i * 627717, i % 17 ? 0xff00ff00 : 0xffffffff,
      i % 2, i % 17 === 0 ? 0xff333999 : 0xff889924, Math.floor(i / w) % 2,
    ][mode]);
    const logo = new Uint32Array(target.w * target.h).fill(0xffeeeeee);
    logo[569] = 0xff996633;
    for (const [x, y] of points) for (let j = 0; j < target.h; j++) {
      data.set(logo.subarray(j * target.w, (j + 1) * target.w), (j + y) * w + x);
    }
    data[(76 + 18) * w + 222 + 30] ^= 1;
    const args = [data, w, h, target, [target], 99];
    const expected = [{ x: 16, y: 279, w: 31, h: 19 }, { x: 492, y: 300, w: 31, h: 19 }];
    assert.deepEqual(exhaust(FeedbackTwins.locate(...args)).hits, expected);
    assert.deepEqual(exhaust(FeedbackTwins.rows(...args)).hits, expected);
    assert.equal(locate(data, w, target, [target], 1).reason, "dense");
    assert.equal(locate(data, w, target, [target, ...expected]).hits.length, 0);
  }
});

test("a regular stride can miss frequent colours without changing the result", () => {
  const w = 510, h = 180;
  const data = Uint32Array.from({ length: w * h }, (_, i) => i % 17 === 0 ? 0xff112233 : 0xffaaffff);
  const box = { x: 1, y: 0, w: 4, h: 2 };
  data[w + 4] = 0xff116644;
  data[w * 91 + 4] = 0xff116644;
  const result = locate(data, w, box);
  assert.deepEqual(result.hits, [{ x: 1, y: 90, w: 4, h: 2 }]);
  assert.equal(locate(new Uint32Array(w * h), w, box).reason, "uniform");
});
