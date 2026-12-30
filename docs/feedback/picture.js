globalThis.FeedbackPicture = (() => {
  const ink = "#262346";
  const pixel = new Uint32Array(new Uint8Array([38, 35, 70, 255]).buffer)[0];
  const sizeOK = (w, h) => w > 0 && h > 0 && w <= 8192 && h <= 8192 && w * h <= 12000000;
  const png = d => d.byteLength >= 33 && d.getUint32(0) === 0x89504e47 && d.getUint32(4) === 0x0d0a1a0a
    && d.getUint32(8) === 13 && d.getUint32(12) === 0x49484452;

  // Inspect the encoded dimensions before allocating an image surface.
  function dimensions(d) {
    if (png(d)) return [d.getUint32(16), d.getUint32(20)];
    if (d.byteLength < 4 || d.getUint16(0) !== 0xffd8) throw new Error("PNG or JPEG required");
    let i = 2;
    while (i < d.byteLength && d.getUint8(i) === 0xff) {
      while (i < d.byteLength && d.getUint8(i) === 0xff) i++;
      if (i + 2 >= d.byteLength) break;
      const marker = d.getUint8(i++);
      const length = d.getUint16(i);
      if (length < 2 || i + length > d.byteLength) break;
      if (marker === 0xda || marker === 0xd9) break;
      if ([0xc0, 0xc1, 0xc2].includes(marker) && length >= 8) return [d.getUint16(i + 5), d.getUint16(i + 3)];
      i += length;
    }
    throw new Error("Missing frame dimensions");
  }
  async function open(file) {
    if (file.size > 24 * 1024 * 1024) throw new RangeError("File size");
    const bytes = new DataView(await file.arrayBuffer());
    if (!sizeOK(...dimensions(bytes))) throw new RangeError("Image dimensions");
    const image = await createImageBitmap(file);
    if (!sizeOK(image.width, image.height)) {
      image.close();
      throw new RangeError("Image dimensions");
    }
    return image;
  }

  // The encoder receives a fresh opaque canvas. Rebuild from true-colour image
  // chunks alone, leaving out optional fields such as comments and timestamps.
  function imageChunks(d) {
    if (!png(d) || d.getUint8(24) !== 8 || ![2, 6].includes(d.getUint8(25))) throw new Error("PNG format");
    const pieces = [new Uint8Array(d.buffer, d.byteOffset, 33)];
    for (let i = 33; i + 12 <= d.byteLength;) {
      const length = d.getUint32(i);
      const type = d.getUint32(i + 4);
      if (length > d.byteLength - i - 12) break;
      if (type === 0x49444154 || type === 0x49454e44) {
        pieces.push(new Uint8Array(d.buffer, d.byteOffset + i, length + 12));
        if (type === 0x49454e44) {
          if (pieces.length < 3 || length !== 0) break;
          return new Blob(pieces, { type: "image/png" });
        }
      }
      i += length + 12;
    }
    throw new Error("Incomplete PNG");
  }
  function paint(ctx, image, boxes, region) {
    ctx.save();
    // All transfers here are 1:1. Filtering introduced one-level channel
    // differences between identical text blocks on Android WebView 124.
    ctx.imageSmoothingEnabled = false;
    if (region) {
      ctx.beginPath();
      ctx.rect(region.x, region.y, region.w, region.h);
      ctx.clip();
    }
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, image.width, image.height);
    ctx.drawImage(image, 0, 0);
    ctx.fillStyle = ink;
    for (const r of boxes) ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.restore();
  }
  function checkPixels(data, stride, x, rows, runs) {
    const words = new Uint32Array(data.buffer, data.byteOffset, data.byteLength / 4);
    for (let row = 0; row < rows; row++) {
      const start = row * stride - x;
      for (const run of runs) {
        const end = start + run.end;
        for (let i = start + run.x; i < end; i++) {
          if (words[i] !== pixel) throw new Error("Mask pixel mismatch");
        }
      }
    }
  }

  // Read back the actual download, not the editing surface. Reuse one small
  // canvas strip even when checking a full-screen rectangle at high resolution.
  function verify(bitmap, bands) {
    const scratch = document.createElement("canvas");
    scratch.width = bitmap.width;
    scratch.height = Math.min(bitmap.height, 128);
    const ctx = scratch.getContext("2d", { willReadFrequently: true });
    ctx.imageSmoothingEnabled = false;
    try {
      for (const { y, h, runs } of bands) {
        const x = runs[0].x, span = runs.at(-1).end - x;
        for (let offset = 0; offset < h; offset += scratch.height) {
          const rows = Math.min(scratch.height, h - offset);
          ctx.clearRect(0, 0, span, rows);
          ctx.drawImage(bitmap, x, y + offset, span, rows, 0, 0, span, rows);
          checkPixels(ctx.getImageData(0, 0, span, rows).data, span, x, rows, runs);
        }
      }
    } finally {
      scratch.width = 0;
    }
  }
  async function finish(image, boxes) {
    const { pixels, bands } = FeedbackMarks.coverage(boxes);
    if (!pixels) throw new Error("Select an area first");
    const surface = document.createElement("canvas");
    surface.width = image.width;
    surface.height = image.height;
    let encoded;
    try {
      paint(surface.getContext("2d", { alpha: false }), image, boxes);
      encoded = await new Promise(resolve => surface.toBlob(resolve, "image/png"));
    } finally {
      surface.width = 0;
    }
    const blob = imageChunks(new DataView(await encoded.arrayBuffer()));
    const bitmap = await createImageBitmap(blob);
    try {
      if (bitmap.width !== image.width || bitmap.height !== image.height) throw new Error("PNG dimensions");
      verify(bitmap, bands);
      return { bitmap, blob, pixels };
    } catch (error) {
      bitmap.close();
      throw error;
    }
  }
  return { dimensions, sizeOK, open, paint, imageChunks, checkPixels, verify, finish };
})();
