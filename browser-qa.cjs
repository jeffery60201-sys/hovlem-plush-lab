// SPDX-License-Identifier: MIT
// Optional end-to-end QA. Run from this directory with Chrome, Playwright and JSZip.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const JSZip = require('jszip');
const bundle = require('./bundle.js');

async function check(browser, entry, width) {
  const small = width < 500;
  const page = await browser.newPage({
    viewport: { width, height: small ? 844 : 960 },
    isMobile: small, hasTouch: small, reducedMotion: 'reduce', acceptDownloads: true
  });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text());
  });
  const get = id => page.locator('#' + id);
  const click = id => get(id).click();
  async function download(id) {
    const [file] = await Promise.all([page.waitForEvent('download'), click(id)]);
    return fs.readFileSync(await file.path());
  }

  await page.goto(pathToFileURL(entry).href + '#factory');
  await page.waitForSelector('main:not([inert])');
  assert.ok(await get('factory').isVisible());
  assert.equal(await get('model-summary').textContent(), 'Maple · 300 mm');

  // A USD illustration must never inherit the user's selected currency.
  await get('currency').selectOption('TWD');
  await click('simulate');
  assert.equal(await get('currency').inputValue(), 'USD');
  assert.match(await get('draft').inputValue(), /USD/);
  assert.equal(await get('stock-total').textContent(), 'USD 2,570.00');
  assert.equal(await get('custom-total').textContent(), 'USD 5,150.00');
  assert.ok(await get('review-json').isDisabled());
  await click('confirm-choice');
  await click('lang');
  const reviewed = JSON.parse((await download('review-json')).toString());
  assert.equal(reviewed.candidate, 'stock');
  assert.equal(reviewed.scope, 'INTERNAL DEMO');
  assert.match((await download('private-csv')).toString(), /DEMO .*5150/);
  assert.match((await download('save-draft')).toString(), /600 units \(USD\)/);

  const zip = await JSZip.loadAsync(await download('kit'), { checkCRC32: true });
  assert.equal(Object.keys(zip.files).length, 9);
  for (const file of Object.keys(zip.files)) {
    if (/\.(txt|csv)$/.test(file)) {
      const doc = await zip.file(file).async('string');
      assert.doesNotMatch(doc, /INTERNAL|2,570|5150|reviewedAt|stock-total/);
    }
  }
  const pdf = await zip.file('05-pattern-A4.pdf').async('nodebuffer');
  assert.equal(pdf.subarray(0, 4).toString(), '%PDF');

  // Check overflow in the factory view, including tablet breakpoints.
  for (const w of [320, 375, 390, 414, 768, 1024, 1440]) {
    await page.setViewportSize({ width: w, height: 844 });
    const dimensions = await page.evaluate(() => [
      document.documentElement.scrollWidth,
      [...document.querySelectorAll('button,header,nav,div,section')]
        .filter(el => el.offsetWidth && el.scrollWidth > el.offsetWidth + 1)
        .map(el => el.id || el.className)
    ]);
    assert.deepEqual(dimensions, [w, []]);
  }
  await page.setViewportSize({ width, height: 900 });

  await get('qty').fill('2500');
  assert.ok(await get('confirm-choice').isDisabled());
  assert.ok(await get('review-json').isDisabled());
  await get('qty').fill('2501');
  await click('confirm-choice');
  assert.match(await get('review-status').textContent(), /Custom/);
  for (const quantity of ['0', '1000001']) {
    await get('qty').fill(quantity);
    assert.ok(await get('kit').isDisabled());
    assert.ok(await get('review-json').isDisabled());
    assert.equal(await get('draft').inputValue(), '');
  }
  for (const quantity of ['1', '1000000', '600']) {
    await get('qty').fill(quantity);
    assert.ok(await get('kit').isEnabled());
  }

  await click('simulate');
  assert.equal(await get('currency').inputValue(), 'TWD');
  assert.match(await get('draft').inputValue(), /TWD/);
  await get('stock-unit').fill('3.3');
  assert.ok(await get('currency').isDisabled());
  await get('stock-unit').fill('');
  assert.ok(await get('currency').isEnabled());
  await click('simulate');
  await click('confirm-choice');
  await click('to-motion');
  await get('depth').fill('39');
  await get('depth').fill('90');
  await click('to-factory');
  assert.ok(await get('review-json').isDisabled());

  await click('to-pattern');
  await get('print-format').selectOption('Letter');
  assert.equal((await download('tile-pdf')).subarray(0, 4).toString(), '%PDF');
  assert.match((await download('svg')).toString(), /<svg/);
  assert.match((await download('dxf')).toString(), /STITCH/);
  await click('to-motion');
  for (const id of ['example', 'pip', 'maple']) {
    await click(id);
    assert.equal(await get(id).getAttribute('aria-pressed'), 'true');
    assert.ok(await get('try').isEnabled());
  }
  // Reuse only a built-in preview. No local artwork or user files are required.
  await get('file').setInputFiles({
    name: 'fixture.png', mimeType: 'image/png',
    buffer: await zip.file('08-preview.png').async('nodebuffer')
  });
  await page.waitForFunction(() => document.getElementById('maple').getAttribute('aria-pressed') === 'false');
  await click('to-factory');
  assert.equal(await get('include-photo').isChecked(), false);
  assert.deepEqual(errors, []);
  await page.close();
  console.log('PASS', path.basename(entry), width);
}

async function main() {
  const standalone = bundle(__dirname);
  const browser = await chromium.launch({
    channel: 'chrome', headless: true,
    args: ['--disable-crash-reporter', '--disable-crashpad', '--disable-gpu']
  });
  try {
    console.log('Chrome', browser.version());
    await check(browser, path.join(__dirname, 'index.html'), 1440);
    await check(browser, standalone, 390);
  } finally {
    await browser.close();
  }
}
main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
