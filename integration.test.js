// SPDX-License-Identifier: MIT
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createHash } = require('node:crypto');
const contour = require('./contour.js');
const pattern = require('./pattern.js');
const motion = require('./motion.js');
const bundle = require('./bundle.js');

test('synthetic transparent image yields one scaled pattern and matching fit checks', () => {
  const width = 160, height = 200;
  const data = new Uint8ClampedArray(width * height * 4);
  // An opaque ellipse on a transparent border, with a 3:4 aspect ratio.
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (((x + 0.5 - 80) / 60) ** 2 + ((y + 0.5 - 100) / 80) ** 2 <= 1) {
        data.set([189, 110, 52, 255], (y * width + x) * 4);
      }
    }
  }
  const { outline, warning } = contour.trace({ width, height, data });
  assert.equal(warning, '');
  const shell = { outline, height: 300, depth: 60, seam: 9, opening: 90 };
  const pieces = pattern.build(shell);
  assert.ok(Math.abs(pieces.width - 225) < 2);
  assert.ok(pieces.perimeter > 810 && pieces.perimeter < 850);
  assert.ok(pieces.svg.includes('50 mm at 100%'));
  assert.match(pieces.dxf, /\r\nSTITCH\r\n/);

  const config = { ...shell, motorW: 50, motorH: 75, motorD: 50, pivotX: 0.5, pivotY: 0.5, angle: 18 };
  const check = motion.fit(config);
  assert.equal(check.fits, true);
  assert.equal(check.requiredDepth, shell.depth);
  assert.ok(Math.abs(check.widthMm - pieces.width) < 1e-6);
  const deep = motion.fit({ ...config, motorD: 51 });
  assert.equal(deep.planar, true);
  assert.equal(deep.depthOK, false);
  assert.equal(deep.fits, false);
  const edge = motion.fit({ ...config, pivotX: 0.02 });
  assert.equal(edge.depthOK, true);
  assert.equal(edge.planar, false);
  assert.equal(edge.fits, false);
});

test('offline build embeds the real stylesheet and scripts with matching CSP hashes', t => {
  // Isolate the test build so it never overwrites a local release artifact.
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'plush-bundle-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const scripts = ['contour.js', 'pattern.js', 'motion.js', 'sample.js', 'holiday.js', 'maple-art.js', 'maple.js', 'sound.js', 'tiles.js', 'sourcing.js', 'pack.js', 'factory.js', 'app.js'];
  const source = name => fs.readFileSync(path.join(__dirname, name), 'utf8').replace(/\r\n?/g, '\n');
  for (const name of ['index.html', 'style.css', ...scripts]) {
    fs.copyFileSync(path.join(__dirname, name), path.join(root, name));
  }
  const html = fs.readFileSync(bundle(root), 'utf8');
  assert.ok(html.includes('<style>' + source('style.css') + '</style>'));
  const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
  assert.deepEqual(inline, scripts.map(source));
  const hashes = inline.map(code =>
    "'sha256-" + createHash('sha256').update(code, 'utf8').digest('base64') + "'");
  assert.ok(html.includes("default-src 'none'; script-src " + hashes.join(' ') + ';'));
  assert.doesNotMatch(html, /<script\b[^>]*\bsrc\s*=|<link\b[^>]*\bstylesheet\b|<iframe\b/i);
  assert.doesNotMatch(source('style.css'), /@import\b|url\(\s*['"]?(?:https?:)?\/\//i);
});
