// SPDX-License-Identifier: MIT
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const toy=require('./sound.js');

test('toy effects last six seconds and end cleanly at all supported speeds',()=>{
  for(const rpm of [5,30,90]) {
    const pcm=toy.effects(rpm);
    assert.equal(pcm.length,toy.rate*6);
    assert.ok(pcm.every(v=>Number.isFinite(v)&&Math.abs(v)<.81));
    assert.ok(Math.abs(pcm.at(-1))<.001);
    assert.ok(pcm.some(v=>Math.abs(v)>.35));
  }
});
test('a faster crank changes the timing of the bell shakes',()=>{
  const slow=toy.effects(20), fast=toy.effects(90);
  assert.deepEqual(slow.slice(0,2000),fast.slice(0,2000));
  assert.notDeepEqual(slow.slice(11000,15000),fast.slice(11000,15000));
});
test('a short stereo clip drives the jaw from either channel then falls silent',()=>{
  const sound=new Float32Array(12000),silent=new Float32Array(12000);
  sound.fill(.8,2400,4800);
  const level=toy.envelope({sampleRate:24000,numberOfChannels:2,getChannelData:i=>i?sound:silent});
  assert.equal(level(.15),1);
  for(const t of [-1,0,.3,.8,6,8]) assert.equal(level(t),0);
});
