// SPDX-License-Identifier: MIT
// Build the offline edition from the same sources as the browser application.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

const styles = ['style.css'];
const scripts = ['contour.js', 'pattern.js', 'motion.js', 'sample.js', 'holiday.js', 'maple-art.js', 'maple.js', 'sound.js', 'tiles.js', 'sourcing.js', 'pack.js', 'factory.js', 'app.js'];

function bundle(root) {
  // HTML parsers convert both CRLF and CR to LF before CSP verification.
  const read = file => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n?/g, '\n');
  const html = read('index.html');
  const policy = "script-src 'self'";
  const changes = [{ marker: policy }];
  const hashes = [];
  for (const file of [...styles, ...scripts]) {
    const isScript = scripts.includes(file);
    const source = read(file);
    if ((isScript ? /<\/script\b/i : /<\/style\b/i).test(source)) {
      throw new Error('Escape embedded closing tags before inlining ' + file + '.');
    }
    if (isScript) {
      hashes.push("'sha256-" + createHash('sha256').update(source, 'utf8').digest('base64') + "'");
      changes.push({ marker: '<script src="' + file + '?v=300"></script>', value: '<script>' + source + '</script>' });
    } else {
      changes.push({ marker: '<link rel="stylesheet" href="' + file + '?v=300">', value: '<style>' + source + '</style>' });
    }
  }
  changes[0].value = 'script-src ' + hashes.join(' ');

  // Match against the original template only. Inlined strings may themselves
  // contain dollar signs, policy fragments or markup resembling another marker.
  const chunks = [];
  function appendMarkup(markup) {
    if (/<script\b|<link\b[^>]*\bstylesheet\b/i.test(markup)) {
      throw new Error('Unexpected script or stylesheet in index.html.');
    }
    chunks.push(markup);
  }
  let cursor = 0;
  for (const { marker, value } of changes) {
    const index = html.indexOf(marker);
    if (index < cursor || index !== html.lastIndexOf(marker)) {
      throw new Error('Expected one occurrence in index.html, in source order: ' + marker);
    }
    appendMarkup(html.slice(cursor, index));
    chunks.push(value);
    cursor = index + marker.length;
  }
  appendMarkup(html.slice(cursor));

  const target = path.join(root, 'dist', 'HOVLEM-Plush-Lab.html');
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, chunks.join(''), 'utf8');
  return target;
}

if (require.main === module) console.log(bundle(__dirname));
module.exports = bundle;
