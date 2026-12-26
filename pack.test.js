// SPDX-License-Identifier: MIT
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {zip} = require('./pack.js');

// Independent bit-by-bit check of the CRC over extracted bytes.
function checksum(data) {
  let crc = 0xffffffff;
  for (const b of data) {
    crc ^= b;
    for (let i=0;i<8;i++) crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
  }
  return (~crc) >>> 0;
}

function extract(data) {
  const buf = Buffer.from(data);
  const u32 = pos => buf.readUInt32LE(pos);
  const u16 = pos => buf.readUInt16LE(pos);
  const end = buf.length - 22;
  assert.equal(u32(end),0x06054b50);
  assert.equal(u32(end+4),0);
  const count = u16(end+10);
  assert.equal(u16(end+8),count);
  assert.equal(u16(end+20),0);
  const central = u32(end+16);
  assert.equal(central+u32(end+12),end);
  const files = [];
  let cursor = central, body = 0;
  for (let i=0;i<count;i++) {
    assert.equal(u32(cursor),0x02014b50);
    const local = u32(cursor+42);
    assert.equal(local,body);
    assert.equal(u32(local),0x04034b50);
    assert.deepEqual(buf.subarray(cursor+6,cursor+32),buf.subarray(local+4,local+30));
    assert.equal(u16(local+6),0x0800);
    assert.equal(u16(local+8),0);
    assert.equal(u16(local+28),0);
    const size = u32(local+22), len = u16(local+26);
    assert.equal(u32(local+18),size);
    const name = buf.subarray(local+30,local+30+len);
    assert.deepEqual(name,buf.subarray(cursor+46,cursor+46+len));
    const offset = local+30+len;
    const content = buf.subarray(offset,offset+size);
    assert.equal(content.length,size);
    assert.equal(checksum(content),u32(local+14));
    files.push({name:name.toString('utf8'),data:content});
    body = offset+size;
    cursor += 46+len;
  }
  assert.equal(cursor,end);
  assert.equal(body,central);
  return files;
}

test('ZIP32 directory points to byte-identical UTF-8, binary and empty entries',()=>{
  const entries = [
    {name:'說明 🎁.txt',data:'玩偶\n✓'},
    {name:'data.bin',data:new Uint8Array([7,0,255,128,1,88]).subarray(1,5)},
    {name:'art/圖.svg',data:Buffer.from('<svg/>')},
    {name:'empty.txt',data:''}
  ];
  const bytes = zip(entries);
  assert.ok(bytes instanceof Uint8Array);
  assert.deepEqual(extract(bytes),entries.map(e=>({name:e.name,data:Buffer.from(e.data)})));
  assert.deepEqual(zip(entries),bytes);
  assert.deepEqual(extract(zip([])),[]);
});

test('standard CRC32 check vector appears in both records',()=>{
  const buf=Buffer.from(zip([{name:'test',data:'123456789'}]));
  assert.equal(buf.readUInt32LE(14),0xcbf43926);
  const directory=buf.readUInt32LE(buf.length-6);
  assert.equal(buf.readUInt32LE(directory+16),0xcbf43926);
});

test('invalid paths, duplicates and ambiguous names fail before packing',()=>{
  for (const name of ['',null,12,'/absolute','..','./pic','a/../x','a//x','a/.','a/',
    'a\\b','C:/bad','D:bad','//share/f','NUL.txt','x/COM1','a\0b','a\nb','end.','x\ud800']) {
    assert.throws(()=>zip([{name,data:''}]),/filename/);
  }
  for (const pair of [['a','a'],['a','A'],['é','e\u0301']]) {
    assert.throws(()=>zip(pair.map(name=>({name,data:''}))),/Duplicate/);
  }
});

test('entry type, count, encoded name and archive bounds are checked',()=>{
  assert.throws(()=>zip(null),/array/);
  assert.throws(()=>zip(Array(65535)),/65534/);
  for(const data of [null,{},[],new Uint16Array(5),new ArrayBuffer(4)]) {
    assert.throws(()=>zip([{name:'data',data}]),/Uint8Array/);
  }
  assert.throws(()=>zip([{name:'布'.repeat(21846),data:''}]),/65535/);
  // Reuse 1 MiB of input to exercise ZIP32 overflow without a large allocation.
  const data = new Uint8Array(1024*1024);
  assert.throws(()=>zip(Array.from({length:4096},(_,i)=>({name:String(i),data}))),/ZIP32/);
});

test('classic script and CommonJS yield the same archive',()=>{
  const browser={TextEncoder};
  vm.runInNewContext(fs.readFileSync(require.resolve('./pack.js'),'utf8'),browser);
  const entries=[{name:'preview.png',data:Uint8Array.of(0,255,1)},{name:'note.txt',data:'Hello'}];
  assert.deepEqual(Buffer.from(browser.PlushPack.zip(entries)),Buffer.from(zip(entries)));
});
