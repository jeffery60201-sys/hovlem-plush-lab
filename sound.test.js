// SPDX-License-Identifier: MIT
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const toy=require('./sound.js');

function rms(pcm) {
  return Math.sqrt(pcm.reduce((sum,x)=>sum+x*x,0)/pcm.length);
}

// Project a short passage onto the target pitch, ignoring phase.
function noteLevel(pcm,start,key) {
  const omega=2*Math.PI*440*2**((key-69)/12)/toy.rate;
  const begin=Math.round(start*toy.rate), n=Math.round(.11*toy.rate);
  let x=0,y=0;
  for (let i=0;i<n;i++) {
    x+=pcm[begin+i]*Math.cos(i*omega);
    y+=pcm[begin+i]*Math.sin(i*omega);
  }
  return 2*Math.hypot(x,y)/n;
}

test('the three-bar instrumental has headroom and a clean release across speeds',()=>{
  for (const rpm of [5,30,47.5,90]) {
    const pcm=toy.effects(rpm);
    assert.equal(toy.duration,6);
    assert.equal(toy.rate,24000);
    assert.equal(pcm.length,toy.rate*toy.duration);
    assert.ok(pcm instanceof Float32Array);
    assert.ok(pcm.every(v=>Number.isFinite(v)&&Math.abs(v)<.8));
    assert.equal(Math.abs(pcm[0]),0);
    assert.equal(Math.abs(pcm.at(-1)),0);
    assert.ok(rms(pcm.subarray(-1200))<.004);
    assert.ok(rms(pcm)>.075 && rms(pcm)<.2);
    for(let i=0;i<11;i++) {
      assert.ok(rms(pcm.subarray(i*12000,(i+1)*12000))>.05);
    }
  }
});

test('celesta phrases, answering high bells and bass land on the intended beats',()=>{
  const pcm=toy.effects();
  for (const [time,key,min] of [
    [0,81,.08],[0,41,.08],[1.275,84,.08],[2,86,.08],
    [3,81,.08],[3,38,.08],[4.5,79,.08],[5,77,.08],[5.35,89,.03]
  ]) {
    assert.ok(noteLevel(pcm,time,key)>min,'key '+key+' at '+time);
  }
});

test('RPM changes the second sleigh shake without shifting the melody or its clock',()=>{
  const slow=toy.effects(20), fast=toy.effects(90);
  const secondStrike=Math.round((.06+30/90)*toy.rate);
  assert.deepEqual(slow.subarray(0,secondStrike),fast.subarray(0,secondStrike));
  const difference=fast.slice(secondStrike,secondStrike+2400);
  for (let i=0;i<difference.length;i++) difference[i]-=slow[i+secondStrike];
  assert.ok(rms(difference)>.005);
  for(const pcm of [slow,fast]) assert.ok(noteLevel(pcm,2,86)>.08);
  assert.deepEqual(fast,toy.effects(200));
  assert.deepEqual(toy.effects(NaN),toy.effects(30));
});

test('classic browser script and CommonJS produce the same samples and envelope',()=>{
  const browser={};
  vm.runInNewContext(fs.readFileSync(require.resolve('./sound.js'),'utf8'),browser);
  const pcm=browser.ToyAudio.effects(30);
  assert.ok(toy.effects(30).every((x,i)=>x===pcm[i]));
  const level=browser.ToyAudio.envelope({sampleRate:24000,numberOfChannels:1,getChannelData:()=>pcm});
  assert.ok(level(.04)>.4);
  assert.ok(level(5.98)<.075);
  assert.equal(level(6),0);
});

test('a short stereo clip drives the jaw from either channel then falls silent',()=>{
  const sound=new Float32Array(12000),silent=new Float32Array(12000);
  sound.fill(.8,2400,4800);
  const level=toy.envelope({sampleRate:24000,numberOfChannels:2,getChannelData:i=>i?sound:silent});
  assert.equal(level(.15),1);
  for(const t of [-1,0,.3,.8,6,8]) assert.equal(level(t),0);
});
