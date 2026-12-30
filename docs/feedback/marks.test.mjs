import { test } from "node:test";
import assert from "node:assert/strict";
import "./marks.js";
import "./picture.js";
const { rectangle, resize, corner, move, hit, coverage, history } = FeedbackMarks;
const { dimensions, sizeOK, imageChunks, checkPixels } = FeedbackPicture;

test("selection rounds outwards regardless of drag direction or zoom", () => {
  const size = { w: 3000, h: 1999 };
  for (const scale of [0.133, 0.75, 1, 2, 4, 6.25]) {
    const a = { x: 7.01 / scale, y: 15.7 / scale }, b = { x: 180.88 / scale, y: 222.01 / scale };
    const r = rectangle(size, a, b);
    assert.deepEqual(rectangle(size, b, a), r);
    assert.ok(r.x <= a.x && r.x + r.w >= b.x && r.y <= a.y && r.y + r.h >= b.y);
  }
  assert.deepEqual(rectangle(size, { x: 3000, y: 1999 }, { x: 4000, y: 2500 }), { x: 2999, y: 1998, w: 1, h: 1 });
  assert.deepEqual(rectangle(size, { x: -1, y: -5 }, { x: 3000, y: 1999 }), { x: 0, y: 0, ...size });
});

test("one-pixel marks, movement, handles and hit order", () => {
  const box = { x: 0, y: 0, w: 100, h: 50 }, size = { w: 200, h: 90 };
  assert.deepEqual(move(size, box, 230, 124), { x: 100, y: 40, w: 100, h: 50 });
  assert.deepEqual(move(size, box, -2, -4), box);
  for (const x of [0, 100]) for (const y of [0, 50]) {
    assert.deepEqual(corner(box, { x, y }, 10), { x: 100 - x, y: 50 - y });
  }
  assert.equal(corner(box, { x: 50, y: 25 }, 1000), undefined);
  assert.deepEqual(resize(size, box, "x", 201), { ...box, x: 100 });
  assert.deepEqual(resize(size, box, "w", 0), { ...box, w: 1 });
  assert.deepEqual(resize(size, box, "h", 120), { ...box, h: 90 });
  const items = [box, { x: 1, y: 0, w: 1, h: 1 }];
  assert.equal(hit(items, { x: 1, y: 0 }), 1);
  assert.equal(hit(items, { x: 2, y: 0 }), 0);
  assert.equal(hit(items, { x: 100, y: 1 }), -1);
});

test("every ordered pair on a 5 by 5 grid covers exactly the same pixels as direct drawing", () => {
  const all = [];
  for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) {
    for (let h = 1; h <= 5 - y; h++) for (let w = 1; w <= 5 - x; w++) all.push({ x, y, w, h });
  }
  assert.equal(all.length, 225);
  for (const a of all) for (const b of all) {
    const expected = new Uint8Array(25), actual = new Uint8Array(25);
    for (const box of [a, b]) {
      for (let y = box.y; y < box.y + box.h; y++) expected.fill(1, y * 5 + box.x, y * 5 + box.x + box.w);
    }
    const { bands, pixels } = coverage([a, b]);
    for (const { y, h, runs } of bands) for (let j = y; j < y + h; j++) {
      for (const { x, end } of runs) for (let i = x; i < end; i++) actual[5 * j + i]++;
    }
    assert.deepEqual(actual, expected);
    assert.equal(pixels, expected.reduce((sum, n) => sum + n, 0));
  }
});

test("three-way overlaps, touching boundaries and disconnected bands", () => {
  const boxes = [
    { x: 0, y: 0, w: 100, h: 25 }, { x: 100, y: 0, w: 200, h: 25 },
    { x: 50, y: 0, w: 200, h: 25 }, { x: 80, y: 0, w: 100, h: 25 },
    { x: 500, y: 0, w: 1, h: 25 }, { x: 0, y: 900, w: 1, h: 1 },
  ];
  const union = coverage(boxes);
  assert.equal(union.pixels, 7526);
  assert.deepEqual(union.bands[0].runs, [{ x: 0, end: 300 }, { x: 500, end: 501 }]);
  assert.equal(union.bands.length, 2);
  assert.deepEqual(coverage(boxes.reverse()), union);
});

test("editing after undo clears redo and preserves the earlier selection", () => {
  const h = history(), a = { x: 0, y: 0, w: 20, h: 30 }, b = { ...a, x: 10 };
  h.add(a);
  h.add(b);
  h.select(0);
  h.change({ ...a, y: 6 });
  h.remove();
  assert.equal(h.active, b);
  h.undo();
  h.undo();
  assert.equal(h.active, a);
  h.redo();
  assert.equal(h.active.y, 6);
  h.change(b);
  assert.equal(h.canRedo, false);
  for (let i = 1; i <= 110; i++) h.change({ ...a, x: i });
  for (let i = 0; i < 100; i++) h.undo();
  assert.equal(h.canUndo, false);
  assert.equal(h.active.x, 10);
});

const dataView = buf => new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
const fakeChunk = (name, value = "") => {
  const content = Buffer.from(value);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(content.length);
  return Buffer.concat([length, Buffer.from(name), content, Buffer.alloc(4)]);
};
const header = Buffer.concat([
  Buffer.from("89504e470d0a1a0a", "hex"), fakeChunk("IHDR", Buffer.from("000001e0000001900806000000", "hex")),
]);

test("dimension limits apply before decoding PNG, baseline and progressive JPEG", () => {
  assert.deepEqual(dimensions(dataView(header)), [480, 400]);
  for (const marker of [0xc0, 0xc1, 0xc2]) {
    const jpeg = Buffer.from([255,216,255,224,0,6,255,192,1,1,255,255,marker,0,8,8,2,23,3,0,1]);
    assert.deepEqual(dimensions(dataView(jpeg)), [768, 535]);
    for (let len = 0; len < jpeg.length; len++) {
      assert.throws(() => dimensions(dataView(jpeg.subarray(0, len))));
    }
  }
  for (const pair of [[8193, 1], [0, 10], [4000, 3001], [1, 8193]]) assert.equal(sizeOK(...pair), false);
  assert.equal(sizeOK(4000, 3000), true);
  assert.throws(() => dimensions(dataView(Buffer.from("<svg></svg>"))));
});

test("the PNG container keeps ordered IDAT chunks and drops all ancillary data and trailing bytes", async () => {
  const one = fakeChunk("IDAT", "first"), two = fakeChunk("IDAT", "second"), end = fakeChunk("IEND");
  const pieces = [header, fakeChunk("eXIf", "hidden"), fakeChunk("iTXt", "hidden"), one, two, fakeChunk("tEXt", "hidden"), end];
  const file = Buffer.concat([...pieces, Buffer.from("trailing")]);
  const clean = imageChunks(dataView(file));
  assert.equal(clean.type, "image/png");
  assert.deepEqual(Buffer.from(await clean.arrayBuffer()), Buffer.concat([header, one, two, end]));
  for (const parts of [[header], [header, end], [header, one], [header, one, end.subarray(0, 11)]]) {
    assert.throws(() => imageChunks(dataView(Buffer.concat(parts))));
  }
});

test("a single colour or opacity error in a covered pixel fails the readback", () => {
  const sample = new Uint8ClampedArray(8 * 4);
  const runs = [{ x: 8, end: 10 }, { x: 11, end: 12 }];
  for (const i of [0, 1, 3, 4, 5, 7]) sample.set([38, 35, 70, 255], i * 4);
  const check = () => checkPixels(sample, 4, 8, 2, runs);
  check();
  for (let i = 0; i < sample.length; i++) {
    sample[i] ^= 1;
    if (i % 16 >= 8 && i % 16 < 12) check();
    else assert.throws(check);
    sample[i] ^= 1;
  }
});
