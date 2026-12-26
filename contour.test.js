// SPDX-License-Identifier: MIT
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { trace } = require('./contour.js');

const ink = [22, 35, 40, 255];
const paper = [240, 241, 248, 255];
const clear = [30, 40, 90, 0];
function image(fn, width = 100, height = 120) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) data.set(fn(x, y), 4 * (y * width + x));
  }
  return { data, width, height };
}

function check(result, input) {
  const { outline, mask, coverage } = result;
  assert.equal(mask.length, input.width * input.height);
  assert.equal(mask.filter(v => v === 255).length / mask.length, coverage);
  assert.ok(mask.every(v => v === 0 || v === 255));
  assert.ok(outline.length >= 48 && outline.length <= 350);
  assert.notDeepEqual(outline[0], outline.at(-1));
  let twice = 0;
  outline.forEach(([x, y], i) => {
    const [u, v] = outline[(i + 1) % outline.length];
    assert.ok(x >= 0 && x <= input.width && y >= 0 && y <= input.height);
    twice += x * v - u * y;
  });
  assert.ok(twice > 0, 'clockwise on screen');
  assert.ok(Math.abs(twice / 2 - coverage * mask.length) < mask.length * 0.01);
}

test('a closed drawing keeps its white centre, with integer mask bounds', () => {
  const drawing = image((x, y) => x >= 20 && x < 80 && y >= 10 && y < 110 &&
    (x === 20 || x === 79 || y === 10 || y === 109) ? ink : paper);
  const result = trace(drawing);
  check(result, drawing);
  assert.equal(result.mask[60 * 100 + 50], 255);
  assert.deepEqual(result.bounds, { x:20, y:10, width:60, height:100 });
  assert.equal(result.coverage, 0.5);
  assert.equal(result.warning, '');
});

test('transparent backdrop, hollow details and a narrow gap between two ears', () => {
  const plush = image((x, y) => {
    const head = Math.hypot(x - 50, y - 65) < 35;
    const ears = y >= 5 && y <= 55 && Math.abs(x - 50) < 21 && Math.abs(x - 50) > 1;
    if (Math.hypot(x - 50, y - 65) < 7) return clear;
    return head || ears ? [30, 40, 90, 255] : clear;
  });
  for (const smooth of [0, 2, 5]) {
    const result = trace(plush, { smooth, threshold:150 });
    check(result, plush);
    assert.equal(result.mask[2050], 0);
    assert.equal(result.mask[6550], 255);
    assert.ok(result.outline.some(([x, y]) => x > 48 && x < 52 && y > 24 && y < 35));
  }
});

test('noisy light backdrop and a second disconnected component', () => {
  const input = image((x, y) => {
    if (x > 30 && x < 80 && y >= 10 && y < 100) return ink;
    if (x > 2 && x < 20 && y > 5 && y < 50) return ink;
    return [238 + (x * y) % 12, 237 + y % 8, 240 + x % 10, 255];
  });
  const result = trace(input);
  check(result, input);
  assert.equal(result.mask[1010], 0);
  assert.equal(result.mask[1050], 255);
  assert.match(result.warning, /largest/);
});

test('threshold controls low contrast edges, touching border gets a warning', () => {
  const input = image((x, y) => x <= 30 && y >= 35 && y < 60 ? [220, 241, 248, 255] : paper);
  assert.throws(() => trace(input), /No clear object/);
  const result = trace(input, { threshold:10 });
  check(result, input);
  assert.match(result.warning, /boundary/);
  assert.equal(result.bounds.x, 0);
});

test('blank, similar islands, invalid dimensions and bad controls fail clearly', () => {
  for (const bg of [clear, paper]) assert.throws(() => trace(image(() => bg)), /No clear object/);
  const two = image((x, y) => (x % 50 < 30 && x % 50 > 10 && y > 10 && y < 90) ? ink : paper);
  assert.throws(() => trace(two), /Several/);
  assert.throws(() => trace({ ...two, width:0 }), /RGBA/);
  assert.throws(() => trace(two, { threshold:NaN }), /threshold/);
  assert.throws(() => trace(two, { smooth:7 }), /smoothing/);
});

test('classic browser script exposes the same public trace method', () => {
  const sandbox = {};
  vm.runInNewContext(fs.readFileSync(require.resolve('./contour.js'), 'utf8'), sandbox);
  const input = image((x, y) => Math.hypot(x - 50, y - 60) < 20 ? ink : paper);
  assert.equal(sandbox.PlushContour.trace(input).coverage, trace(input).coverage);
});
