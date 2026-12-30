// Synthetic PNG plus an independent decoder for browser exports.
import { crc32, deflateSync, inflateSync } from "node:zlib";
import assert from "node:assert/strict";

const signature = Buffer.from("89504e470d0a1a0a", "hex");
function chunk(name, content = Buffer.alloc(0)) {
  const part = Buffer.alloc(12 + content.length);
  part.writeUInt32BE(content.length, 0);
  part.write(name, 4);
  content.copy(part, 8);
  part.writeUInt32BE(crc32(part.subarray(4, -4)), part.length - 4);
  return part;
}
export function fixture(w, h, hidden = "private-note") {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(w, 0);
  header.writeUInt32BE(h, 4);
  header[8] = 8;
  header[9] = 6;
  const stride = 4 * w + 1;
  const raw = Buffer.alloc(stride * h);
  const plain = Buffer.alloc(w * h * 4, 255);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const src = y * stride + x * 4 + 1, dst = (y * w + x) * 4;
    raw[src] = x % 256;
    raw[src + 1] = (y * 3) % 256;
    raw[src + 2] = (x + y) % 256;
    // Transparent pixels deliberately carry non-zero colour values.
    if ((x + 5 * y) % 9) {
      raw[src + 3] = 255;
      raw.copy(plain, dst, src, src + 3);
    }
  }
  const bytes = Buffer.concat([signature, chunk("IHDR", header), chunk("tEXt", Buffer.from("Comment\0" + hidden)),
    chunk("IDAT", deflateSync(raw, { level: 1 })), chunk("IEND")]);
  return { bytes, plain, w, h };
}

function paeth(a, b, c) {
  const p = a + b - c;
  const x = Math.abs(p - a), y = Math.abs(p - b), z = Math.abs(p - c);
  return x <= y && x <= z ? a : y <= z ? b : c;
}
export function decode(file) {
  assert.ok(file.subarray(0, 8).equals(signature));
  const parts = [];
  let w, h, channels, ended = false;
  for (let i = 8; i < file.length;) {
    const n = file.readUInt32BE(i), type = file.subarray(i + 4, i + 8).toString("ascii");
    const payload = file.subarray(i + 8, i + 8 + n);
    assert.equal(crc32(file.subarray(i + 4, i + 8 + n)), file.readUInt32BE(i + 8 + n));
    if (i === 8) {
      assert.equal(type, "IHDR");
      w = payload.readUInt32BE(0);
      h = payload.readUInt32BE(4);
      assert.equal(payload[8], 8);
      assert.ok([2, 6].includes(payload[9]));
      assert.equal(payload[12], 0);
      channels = payload[9] === 6 ? 4 : 3;
    } else if (type === "IDAT") parts.push(payload);
    else {
      assert.equal(type, "IEND");
      assert.equal(n, 0);
      assert.equal(i + 12, file.length);
      ended = true;
    }
    i += 12 + n;
  }
  assert.ok(ended);
  const unpacked = inflateSync(Buffer.concat(parts));
  const stride = w * channels;
  assert.equal(unpacked.length, h * (stride + 1));
  const rgba = Buffer.alloc(w * h * 4, 255);
  let i = 0, j = 0, prev = Buffer.alloc(stride), row = Buffer.alloc(stride);
  for (let y = 0; y < h; y++) {
    const filter = unpacked[i++];
    assert.ok(filter <= 4);
    for (let x = 0; x < stride; x++) {
      const a = x < channels ? 0 : row[x - channels];
      const b = prev[x], c = x < channels ? 0 : prev[x - channels];
      const ref = filter === 0 ? 0 : filter === 1 ? a : filter === 2 ? b
        : filter === 3 ? Math.floor((a + b) / 2) : paeth(a, b, c);
      rgba[j++] = row[x] = (unpacked[i++] + ref) & 255;
      if (channels === 3 && (x + 1) % 3 === 0) j++;
    }
    [prev, row] = [row, prev];
  }
  return { rgba, w, h };
}
export function inspect(file, source, boxes) {
  const { rgba, w, h } = decode(file);
  assert.equal(w, source.w);
  assert.equal(h, source.h);
  const expected = Buffer.from(source.plain);
  for (const r of boxes) for (let y = r.y; y < r.y + r.h; y++) {
    expected.fill(Buffer.from([38, 35, 70, 255]), (y * w + r.x) * 4, (y * w + r.x + r.w) * 4);
  }
  const error = rgba.findIndex((v, i) => v !== expected[i]);
  if (error !== -1) throw new Error("PNG at " + error + " was " + rgba[error] + ", expected " + expected[error]);
}
