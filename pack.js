// SPDX-License-Identifier: MIT
// Small ZIP32 writer. STORE keeps assets byte-for-byte identical offline.
(function () {
  'use strict';

  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let v = i;
    for (let bit = 0; bit < 8; bit++) v = (v >>> 1) ^ ((v & 1) ? 0xedb88320 : 0);
    table[i] = v;
  }

  function crc32(bytes) {
    let v = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) v = (v >>> 8) ^ table[(v ^ bytes[i]) & 255];
    return (v ^ 0xffffffff) >>> 0;
  }

  function safeName(name) {
    if (typeof name !== 'string' || !name || /[\p{Cc}\p{Cs}\p{Bidi_Control}\\:*?"<>|]/u.test(name)) {
      throw new Error('Invalid ZIP filename.');
    }
    // Only relative file paths with forward slashes. Reject Windows device
    // aliases and ambiguous components as well as dot segments and empty parts.
    for (const part of name.split('/')) {
      if (!part || /[. ]$/.test(part) || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(part)) {
        throw new Error('Invalid ZIP filename.');
      }
    }
    return name.normalize('NFC').toLowerCase();
  }

  function zip(entries) {
    // 0xffff entries and 0xffffffff lengths are reserved ZIP64 sentinel values.
    if (!Array.isArray(entries) || entries.length >= 0xffff) {
      throw new RangeError('Expected an array of at most 65534 ZIP entries.');
    }
    const encoder = new TextEncoder();
    const names = new Set();
    const files = [];
    let bodySize = 0, centralSize = 0;
    for (const entry of entries) {
      const key = safeName(entry?.name);
      if (names.has(key)) throw new Error('Duplicate ZIP filename.');
      names.add(key);
      const name = encoder.encode(entry.name);
      if (name.length > 0xffff) throw new RangeError('ZIP filename exceeds 65535 bytes.');
      const data = typeof entry.data === 'string' ? encoder.encode(entry.data) : entry.data;
      if (!ArrayBuffer.isView(data) || Object.prototype.toString.call(data) !== '[object Uint8Array]') {
        throw new TypeError('ZIP data must be a string or Uint8Array.');
      }
      files.push({name, data, offset:bodySize});
      bodySize += 30 + name.length + data.length;
      centralSize += 46 + name.length;
      if (bodySize + centralSize + 22 >= 0xffffffff) throw new RangeError('Archive exceeds ZIP32 size limit.');
    }

    const bytes = new Uint8Array(bodySize + centralSize + 22);
    const view = new DataView(bytes.buffer);
    let pos = 0;
    function u16(v) { view.setUint16(pos,v,true); pos += 2; }
    function u32(v) { view.setUint32(pos,v,true); pos += 4; }
    function put(data) { bytes.set(data,pos); pos += data.length; }

    function fields(file) {
      u16(20); u16(0x0800); u16(0); // version, UTF-8 flag, STORE
      u16(0); u16(0x0021);          // reproducible DOS timestamp, 1980-01-01
      u32(file.crc); u32(file.data.length); u32(file.data.length);
      u16(file.name.length); u16(0);
    }
    for (const file of files) {
      file.crc = crc32(file.data);
      u32(0x04034b50);
      fields(file);
      put(file.name);
      put(file.data);
    }
    for (const file of files) {
      u32(0x02014b50); u16(20);
      fields(file);
      u16(0); u16(0); u16(0); u32(0); // comment, disk, internal/external attributes
      u32(file.offset);
      put(file.name);
    }
    u32(0x06054b50); u16(0); u16(0);
    u16(files.length); u16(files.length);
    u32(centralSize); u32(bodySize); u16(0);
    return bytes;
  }

  const api = Object.freeze({zip});
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else globalThis.PlushPack = api;
})();
