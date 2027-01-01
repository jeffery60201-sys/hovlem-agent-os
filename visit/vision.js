// Local difference screening for a fixed camera and a known-good reference.
// Thresholds are illustrative at 384 x 256. No model or training data is used.
(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.VisitVision = factory();
})(typeof globalThis === "undefined" ? this : globalThis, function () {
  "use strict";

  function features(rgba, w, h) {
    const n = w * h;
    const gray = new Uint8Array(n);
    let sum = 0, square = 0, transparent = 0, sharpness = 0;
    for (let i = 0; i < n; i++) {
      const p = 4 * i;
      const y = (77 * rgba[p] + 150 * rgba[p + 1] + 29 * rgba[p + 2]) >> 8;
      gray[i] = y;
      sum += y;
      square += y * y;
      if (rgba[p + 3] < 240) transparent++;
    }
    for (let i = w + 1; i < n - w - 1; i++) {
      if (i % w === 0 || i % w === w - 1) continue;
      const laplace = 4 * gray[i] - gray[i - w] - gray[i + w] - gray[i - 1] - gray[i + 1];
      sharpness += Math.min(10000, laplace * laplace);
    }
    const mean = sum / n;
    const sd = Math.sqrt(Math.max(0, square / n - mean * mean));
    return { gray, mean, sd, sharpness: sharpness / n,
      poor: mean < 14 || mean > 246 || sd < 10 || transparent > n * 0.01 || sharpness < n * 5 };
  }

  // Find the sample translation on a sparse grid. Cap individual errors so a
  // damaged component cannot easily pull registration away from the other edges.
  function register(a, b, w, h, gain, bias) {
    const radius = 8;
    let best = Infinity, dx = 0, dy = 0;
    for (let v = -radius; v <= radius; v++) {
      for (let u = -radius; u <= radius; u++) {
        const offset = v * w + u;
        let cost = Math.abs(u) + Math.abs(v);
        for (let y = radius; y < h - radius; y += 4) {
          for (let x = radius + (y >> 2) % 4; x < w - radius; x += 4) {
            const i = y * w + x;
            cost += Math.min(42, Math.abs(a[i] - (gain * b[i + offset] + bias)));
          }
        }
        if (cost < best) { best = cost; dx = u; dy = v; }
      }
    }
    return { dx, dy };
  }

  function components(mask, w, h) {
    const boxes = [];
    const queue = new Int32Array(mask.length);
    for (let start = 0; start < mask.length; start++) {
      if (!mask[start]) continue;
      let left = w, top = h, right = 0, bottom = 0, count = 1;
      const votes = [0, 0, 0, 0];
      queue[0] = start;
      votes[mask[start]]++;
      mask[start] = 0;
      for (let k = 0; k < count; k++) {
        const i = queue[k], x = i % w, y = Math.floor(i / w);
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
        for (let v = Math.max(0, y - 1); v <= Math.min(h - 1, y + 1); v++) {
          for (let u = Math.max(0, x - 1); u <= Math.min(w - 1, x + 1); u++) {
            const j = v * w + u;
            if (!mask[j]) continue;
            votes[mask[j]]++;
            mask[j] = 0;
            queue[count++] = j;
          }
        }
      }
      if (count < 20) continue;
      const kind = ["", "dark", "light", "color"][votes.indexOf(Math.max(...votes))];
      boxes.push({ x: left, y: top, w: right - left + 1, h: bottom - top + 1, kind, area: count });
    }
    return boxes.sort((a, b) => b.area - a.area);
  }

  function compare(referenceRGBA, sampleRGBA, width, height) {
    const w = width, h = height, n = w * h;
    if (!Number.isInteger(w) || !Number.isInteger(h) || w < 32 || h < 32 ||
        !referenceRGBA || !sampleRGBA || referenceRGBA.length !== n * 4 || sampleRGBA.length !== n * 4) {
      throw new RangeError("Expected equally sized RGBA images of at least 32 by 32 pixels");
    }
    const a = features(referenceRGBA, w, h), b = features(sampleRGBA, w, h);
    const result = { status: "retake", reason: "quality", dx: 0, dy: 0, boxes: [], changedRatio: 0 };
    if (a.poor || b.poor || b.sharpness < a.sharpness * 0.12) return result;
    const gain = Math.max(0.82, Math.min(1.22, a.sd / b.sd));
    const bias = a.mean - b.mean * gain;
    if (Math.abs(a.mean - b.mean) > 46) return result;
    const { dx, dy } = register(a.gray, b.gray, w, h, gain, bias);
    Object.assign(result, { dx, dy, reason: "alignment" });
    const mask = new Uint8Array(n);
    const overlap = (w - Math.abs(dx)) * (h - Math.abs(dy));
    let error = 0, edges = 0, matched = 0, raw = 0;
    for (let y = Math.max(0, -dy); y < Math.min(h, h - dy); y++) {
      for (let x = Math.max(0, -dx); x < Math.min(w, w - dx); x++) {
        const i = y * w + x, j = i + dy * w + dx;
        const luma = b.gray[j] * gain + bias - a.gray[i];
        error += Math.abs(luma);
        if (x && y && x + dx && y + dy) {
          const ax = a.gray[i] - a.gray[i - 1], ay = a.gray[i] - a.gray[i - w];
          const bx = b.gray[j] - b.gray[j - 1], by = b.gray[j] - b.gray[j - w];
          if (Math.abs(ax) + Math.abs(ay) >= 38) {
            edges++;
            if (ax * bx + ay * by > 0.18 * (ax * ax + ay * ay)) matched++;
          }
        }
        const dr = sampleRGBA[j * 4] * gain + bias - referenceRGBA[i * 4];
        const dg = sampleRGBA[j * 4 + 1] * gain + bias - referenceRGBA[i * 4 + 1];
        const db = sampleRGBA[j * 4 + 2] * gain + bias - referenceRGBA[i * 4 + 2];
        const chroma = Math.max(dr, dg, db) - Math.min(dr, dg, db);
        if (Math.abs(luma) < 36 && chroma < 60) continue;
        raw++;
        mask[j] = chroma >= 60 && chroma > 1.65 * Math.abs(luma) ? 3 : luma < 0 ? 1 : 2;
      }
    }
    // Reject a poor match before generating any defect claims.
    if (error / overlap > 18 || raw / overlap > 0.15 || edges < 24 || matched < edges * 0.48) return result;
    const boxes = components(mask, w, h);
    if (boxes.length > 16) return result;
    result.boxes = boxes;
    result.changedRatio = boxes.reduce((sum, box) => sum + box.area, 0) / overlap;
    result.reason = "";
    result.status = boxes.length ? "suspect" : "clear";
    return result;
  }

  // Original procedural fixture. Draw at twice the resolution and box-filter
  // the result so the same sample can be used in a browser and in Node tests.
  function lantern(damaged) {
    const W = 768, H = 512;
    const rgb = new Uint32Array(W * H);
    const sq = t => t * t;
    function mix(a, b, t) {
      t = Math.max(0, Math.min(1, t));
      const r = (a >> 16) * (1 - t) + (b >> 16) * t;
      const g = ((a >> 8) & 255) * (1 - t) + ((b >> 8) & 255) * t;
      const blue = (a & 255) * (1 - t) + (b & 255) * t;
      return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(blue);
    }
    function paint(x0, y0, x1, y1, color) {
      for (let y = Math.max(0, Math.floor(2 * y0)); y < Math.min(2 * y1, H); y++) {
        for (let x = Math.max(0, Math.floor(2 * x0)); x < Math.min(2 * x1, W); x++) {
          const i = x + W * y;
          rgb[i] = color(x / 2 + 0.25, y / 2 + 0.25, rgb[i]);
        }
      }
    }
    function oval(cx, cy, rx, ry, color) {
      paint(cx - rx, cy - ry, cx + rx, cy + ry, (x, y, bg) =>
        sq((x - cx) / rx) + sq((y - cy) / ry) <= 1 ? color : bg);
    }
    function stroke(x1, y1, x2, y2, r, color) {
      const u = x2 - x1, v = y2 - y1;
      paint(Math.min(x1, x2) - r, Math.min(y1, y2) - r,
        Math.max(x1, x2) + r, Math.max(y1, y2) + r, (x, y, bg) => {
          const t = Math.max(0, Math.min(1, ((x - x1) * u + (y - y1) * v) / (u * u + v * v)));
          return sq(x - x1 - u * t) + sq(y - y1 - v * t) < r * r ? color : bg;
        });
    }
    function brass(t) {
      const stripes = [0x472016, 0xbd702a, 0xffd885, 0xe6a640, 0xa85923, 0xf6bf5b, 0x8f451e, 0x50261a, 0xdb9249, 0x542418];
      const i = Math.min(8, Math.max(0, Math.floor(t * 9)));
      return mix(stripes[i], stripes[i + 1], t * 9 - i);
    }
    function band(cx, y0, half, h, radius) {
      paint(cx - half, y0, cx + half, y0 + h, (x, y, bg) => {
        const u = Math.max(0, Math.abs(x - cx) - half + radius);
        const v = Math.max(0, Math.abs(y - y0 - h / 2) - h / 2 + radius);
        if (u * u + v * v > radius * radius) return bg;
        const t = (y - y0) / h;
        const metal = brass(0.5 + (x - cx) / (2 * half));
        if (t * h < 1.2) return mix(metal, 0xffedaf, 0.68);
        return mix(metal, 0x361811, Math.max(0, 2 * t - 1.15));
      });
    }
    const brown = 0x49231b;
    paint(0, 0, 384, 256, (x, y) => {
      const wall = mix(0xfff9ec, 0xe0d6c3, 0.18 + sq((x - 150) / 345) + sq((y - 94) / 285));
      const shadow = 0.4 * Math.exp(-sq((x - 208) / 85) - sq((y - 229) / 10))
        + 0.42 * Math.exp(-sq((x - 193) / 59) - sq((y - 227) / 4));
      return mix(wall, 0x492e20, shadow);
    });
    // Curved suspension wire and grip.
    paint(137, 12, 247, 90, (x, y, bg) => {
      const dist = Math.hypot(x - 192, Math.min(y - 67, 0)) - 50;
      return Math.abs(dist) < 2.6 ? brass((dist + 2.6) / 5.2) : bg;
    });
    stroke(179, 18, 205, 18, 5, brown);
    stroke(179, 16, 205, 16, 1, 0xb76735);
    for (const x of [145, 239]) band(x, 219, 10, 10, 3);
    // Amber glass and warm reflection on the curved side panes.
    paint(130, 84, 254, 210, (x, y) => {
      const u = Math.abs(x - 192) / 62;
      const amber = mix(0xffbd50, 0x5a2412, 0.1 + 0.79 * u * u + sq((y - 145) / 80));
      return mix(amber, 0xffeda9, 0.5 * Math.exp(-sq((u - 0.73) * 20)));
    });
    for (const x of [134, 250]) band(x, 88, 6, 116, 3);
    for (const x of [151, 233]) band(x, 88, 3, 116, 2);
    // String of small lights around the inner window.
    for (const side of [-1, 1]) {
      for (let k = 0; k < 5; k++) {
        const cx = 192 + side * (28 + 4 * (k % 2)), cy = 106 + k * 19;
        oval(cx, cy, 4, 4, 0xffb039);
        oval(cx, cy, 2.8, 2.8, 0xfff4bf);
        oval(cx - 0.5, cy - 0.5, 1.5, 1.5, 0xfffff6);
      }
    }
    stroke(192, 91, 192, 121, 1, brown);
    band(192, 113, 5, 8, 2);
    // Five-point pendant. Compute the exact boundary of each star segment.
    paint(158, 110, 226, 178, (x, y, bg) => {
      const dx = x - 192, dy = y - 144, r = Math.hypot(dx, dy);
      const sector = Math.PI / 5;
      const a = Math.abs(Math.atan2(dx, -dy));
      const theta = Math.abs(a - Math.round(a / (2 * sector)) * (2 * sector));
      const bound = 26 * 12 * Math.sin(sector) / (26 * Math.sin(theta) + 12 * Math.sin(sector - theta));
      const glow = Math.exp(-sq(r / 19));
      if (r > bound) return damaged ? bg : mix(bg, 0xfff8aa, 0.87 * glow);
      if (r > bound - 3) return 0x9e4a1c;
      return damaged ? mix(0x492921, 0x794528, r / 24) : mix(0xffdd61, 0xffffee, glow * 1.35);
    });
    if (damaged) {
      stroke(167, 163, 181, 177, 1.8, 0x4c241b);
      stroke(181, 177, 187, 187, 1.4, 0x4c241b);
    }
    // Pressed dome, ventilation slots, rolled rims and studded plinth.
    paint(121, 52, 263, 86, (x, y, bg) => {
      const half = 23 + 1.45 * (y - 52);
      if (Math.abs(x - 192) > half) return bg;
      return mix(brass(0.5 + (x - 192) / (2 * half)), brown, 0.18);
    });
    band(192, 47, 22, 10, 3);
    band(192, 42, 10, 7, 3);
    for (let k = -3; k <= 3; k++) stroke(192 + 10 * k, 68, 192 + 11 * k, 74, 2.2, brown);
    band(192, 81, 74, 10, 4);
    band(192, 91, 64, 5, 2);
    band(192, 196, 68, 8, 3);
    band(192, 203, 63, 16, 3);
    band(192, 218, 71, 8, 3);
    for (let k = -4; k <= 4; k++) {
      oval(192 + k * 13, 210, 2.7, 2.7, brown);
      oval(192 + k * 13, 210, 1.6, 1.6, 0xffd580);
    }
    // Small sprig tied to the handle.
    for (const [u, v] of [[-29, -8], [-16, -22], [-2, -25], [15, -15], [-25, 9]]) {
      for (let j = 0; j < 8; j++) {
        const t = j / 8, s = 1 - 0.75 * t;
        const x = 145 + t * u, y = 79 + t * v;
        for (const sign of [-1, 1]) {
          stroke(x, y, x + 0.23 * u + sign * s * v * 0.21, y + 0.23 * v - sign * s * u * 0.21,
            1.2, sign === 1 ? 0x285547 : 0x49705b);
        }
      }
    }
    for (const [x, y] of [[140, 76], [150, 74], [146, 82]]) {
      oval(x, y, 5.5, 5.5, 0x882423);
      oval(x - 1, y - 1, 4.3, 4.3, 0xbf3a28);
      oval(x - 2, y - 2, 1.4, 1.4, 0xffb580);
    }

    const pixels = new Uint8ClampedArray(384 * 256 * 4);
    for (let i = 0; i < pixels.length / 4; i++) {
      const p = 2 * (i % 384) + 2 * W * Math.floor(i / 384);
      for (let c = 0; c < 3; c++) {
        const shift = 16 - c * 8;
        const channel = j => (rgb[j] >> shift) & 255;
        pixels[4 * i + c] = (channel(p) + channel(p + 1) + channel(p + W) + channel(p + W + 1)) / 4;
      }
      pixels[4 * i + 3] = 255;
    }
    return pixels;
  }

  function sample(mode = "defect") {
    if (!["defect", "clean", "retake"].includes(mode)) throw new RangeError("Unknown demo mode");
    const width = 384, height = 256;
    const reference = lantern(false);
    const source = mode === "defect" ? lantern(true) : reference;
    const photo = new Uint8ClampedArray(reference.length);
    const dx = mode === "retake" ? 62 : 2, dy = -1;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const p = (y * width + x) * 4;
        const q = (Math.min(height - 1, y - dy) * width + Math.max(x - dx, 0)) * 4;
        const exposure = -6 + (x * 17 + y * 31) % 5;
        for (let c = 0; c < 3; c++) photo[p + c] = source[q + c] + exposure;
        photo[p + 3] = 255;
      }
    }
    return { width, height, reference, sample: photo };
  }

  return { compare, sample };
});
