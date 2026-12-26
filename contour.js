// SPDX-License-Identifier: MIT
// Pixel centres lie at (x + 0.5, y + 0.5). Boundaries use canvas coordinates.
(function () {
  'use strict';

  function median(values) {
    values.sort((a, b) => a - b);
    return values[Math.floor(values.length / 2)];
  }

  // Only matching pixels connected to the frame count as background.
  // This keeps enclosed white fabric, highlights and the insides of line art.
  function segment(data, w, h, threshold) {
    const n = w * h;
    const frame = [];
    for (let x = 0; x < w; x++) frame.push(x, n - w + x);
    for (let y = 1; y < h - 1; y++) frame.push(w * y, w * y + w - 1);
    const opaque = frame.filter(i => data[4 * i + 3] >= 128);
    const alpha = opaque.length < frame.length / 2;
    const bg = alpha ? null : [0, 1, 2].map(c => median(opaque.map(i => data[4 * i + c])));
    const labels = new Uint8Array(n);
    const queue = new Int32Array(n);
    const cutoff = threshold * threshold;
    for (let i = 0, j = 0; i < n; i++, j += 4) {
      const a = data[j + 3];
      let background = a < 128;
      if (!alpha && !background) {
        const r = data[j] - bg[0], g = data[j + 1] - bg[1], b = data[j + 2] - bg[2];
        background = r * r + g * g + b * b <= cutoff;
      }
      labels[i] = background ? 1 : 0;
    }

    // 0 foreground, 1 candidate background, 2 exterior, 3 visited component.
    let end = 0;
    function visit(i, exterior) {
      if (exterior ? labels[i] === 1 : labels[i] < 2) {
        labels[i] = exterior ? 2 : 3;
        queue[end++] = i;
      }
    }
    function flood(exterior) {
      for (let j = 0; j < end; j++) {
        const i = queue[j];
        if (i % w > 0) visit(i - 1, exterior);
        if (i % w < w - 1) visit(i + 1, exterior);
        if (i >= w) visit(i - w, exterior);
        if (i < n - w) visit(i + w, exterior);
      }
    }
    for (const i of frame) visit(i, true);
    const support = end / frame.length;
    if (support < 0.4) throw new Error('Unclear border. Use a plain backdrop or adjust the threshold.');
    flood(true);

    let best = 0, second = 0, seed = -1;
    for (let i = 0; i < n; i++) {
      if (labels[i] >= 2) continue;
      end = 0;
      visit(i, false);
      flood(false);
      if (end > best) {
        second = best;
        best = end;
        seed = i;
      } else {
        second = Math.max(second, end);
      }
    }
    if (best < Math.max(9, n * 0.001)) {
      throw new Error('No clear object. Crop closer or lower the threshold.');
    }
    if (best > n * 0.97) throw new Error('Object fills the image. Leave a clear outer margin.');
    if (second > best * 0.88) throw new Error('Several similar objects found. Crop to one plush.');

    // Revisit only the winner to avoid copying progressively larger candidates.
    for (let i = 0; i < n; i++) if (labels[i] === 3) labels[i] = 0;
    end = 0;
    visit(seed, false);
    flood(false);
    const mask = new Uint8Array(n);
    let left = w, top = h, right = 0, bottom = 0;
    for (let j = 0; j < end; j++) {
      const i = queue[j], x = i % w, y = Math.floor(i / w);
      mask[i] = 255;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
    const bounds = { x: left, y: top, width: right - left + 1, height: bottom - top + 1 };
    if (bounds.width < 3 || bounds.height < 3) throw new Error('The silhouette is too thin to trace.');
    const warnings = [];
    if (!left || !top || right === w - 1 || bottom === h - 1) warnings.push('Object touches the image boundary.');
    if (second > best * 0.1) warnings.push('Only the largest connected object was kept.');
    if (support < 0.8) warnings.push('Uneven border. Check the silhouette.');
    if (best < n * 0.025) warnings.push('Small object. A closer crop may help.');
    return { mask, seed, bounds, coverage: best / n, warning: warnings.join(' ') };
  }

  // March between pixel centres, with an implicit empty ring around the image.
  // Enter the first occupied row going right. The solid is on our right, so
  // ambiguous diagonal cells turn right to keep four-connected islands apart.
  function perimeter(mask, w, h, seed) {
    const get = (x, y) => x >= 0 && y >= 0 && x < w && y < h && mask[y * w + x] !== 0;
    const sx = seed % w, sy = Math.floor(seed / w) - 1;
    const px = [1, 1.5, 1, 0.5], py = [0.5, 1, 1.5, 1];
    const dx = [0, 1, 0, -1], dy = [-1, 0, 1, 0];
    let x = sx, y = sy, side = 3;
    const points = [];
    do {
      points.push([x + px[side], y + py[side]]);
      const corner = [get(x, y), get(x + 1, y), get(x + 1, y + 1), get(x, y + 1)];
      let exit = (side + 3) % 4;
      while (exit !== side && corner[exit] === corner[(exit + 1) % 4]) exit = (exit + 3) % 4;
      if (exit === side || points.length > 32 * (w + h)) {
        throw new Error('Outline is too complex. Simplify the background or trace manually.');
      }
      x += dx[exit];
      y += dy[exit];
      side = (exit + 2) % 4;
    } while (x !== sx || y !== sy || side !== 3);
    return points;
  }

  function resample(points, count) {
    const loop = points.concat([points[0]]);
    const lengths = [0];
    for (let i = 1; i < loop.length; i++) {
      lengths.push(lengths[i - 1] + Math.hypot(loop[i][0] - loop[i - 1][0], loop[i][1] - loop[i - 1][1]));
    }
    const step = lengths[points.length] / count;
    let i = 1;
    return Array.from({ length: count }, (_, j) => {
      const d = j * step;
      while (lengths[i] < d) i++;
      const t = (d - lengths[i - 1]) / (lengths[i] - lengths[i - 1]);
      return [0, 1].map(k => loop[i - 1][k] * (1 - t) + loop[i][k] * t);
    });
  }

  function cross(a, b, c) {
    return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  }

  function simple(points, area) {
    const n = points.length;
    let twice = 0;
    for (let i = 0; i < n; i++) {
      const a = points[i], b = points[(i + 1) % n];
      twice += a[0] * b[1] - a[1] * b[0];
      if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6) return false;
      for (let j = i + 2; j < n; j++) {
        if (i === 0 && j === n - 1) continue;
        const c = points[j], d = points[(j + 1) % n];
        if ([0, 1].some(k => Math.max(a[k], b[k]) < Math.min(c[k], d[k]) ||
            Math.max(c[k], d[k]) < Math.min(a[k], b[k]))) continue;
        if (cross(a, b, c) * cross(a, b, d) <= 0 && cross(c, d, a) * cross(c, d, b) <= 0) return false;
      }
    }
    return Math.abs(twice / 2 - area) < Math.max(2, area * 0.08);
  }

  function trace(input, options = {}) {
    const { data, width: w, height: h } = input || {};
    const { threshold = 38, smooth = 2 } = options;
    if (![w, h].every(v => Number.isInteger(v) && v >= 4 && v <= 2048) ||
        !ArrayBuffer.isView(data) || data.BYTES_PER_ELEMENT !== 1 || data.length !== w * h * 4) {
      throw new Error('Expected RGBA pixels with a width and height of 4 to 2048.');
    }
    if (!Number.isFinite(threshold) || threshold < 0 || threshold > 150 ||
        !Number.isFinite(smooth) || smooth < 0 || smooth > 5) {
      throw new Error('Use a threshold of 0–150 and smoothing of 0–5.');
    }
    const { mask, bounds, coverage, warning, seed } = segment(data, w, h, threshold);
    const path = perimeter(mask, w, h, seed);
    const count = Math.min(300, Math.max(48, Math.round(path.length * 0.45)));
    // Fall back to finer samples and less smoothing for deep concavities.
    for (const [size, passes] of [[count, Math.round(smooth * 2)], [348, Math.round(smooth)], [350, 0]]) {
      let outline = resample(path, size);
      for (let pass = 0; pass < passes; pass++) {
        outline = outline.map((v, i) => [0, 1].map(k =>
          (outline[(i + size - 1) % size][k] + 2 * v[k] + outline[(i + 1) % size][k]) / 4));
      }
      if (simple(outline, coverage * mask.length)) return { outline, mask, bounds, coverage, warning };
    }
    throw new Error('Unable to trace a simple outline. Adjust the threshold or trace manually.');
  }

  const api = Object.freeze({ trace });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else globalThis.PlushContour = api;
})();
