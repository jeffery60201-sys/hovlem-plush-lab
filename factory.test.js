// SPDX-License-Identifier: MIT
'use strict';
const {test}=require('node:test');
const assert = require('node:assert/strict');
const factory=require('./factory.js');
const sourcing=require('./sourcing.js');
const config={outline:[[0,0],[180,0],[180,300],[0,300]],height:300,depth:90,seam:7,opening:70,
  model:'Maple',lights:true,wave:true,sound:true,rpm:30,angle:10,pivotX:.5,pivotY:.73,motorW:48,motorH:54,motorD:30};
const p=require('./pattern.js').build(config);
const order={qty:600,currency:'USD',format:'A4'};
const read=bytes=>{
  const entries=new Map(),b=Buffer.from(bytes);
  for(let i=0;b.readUInt32LE(i)===0x04034b50;) {
    const size=b.readUInt32LE(i+18),length=b.readUInt16LE(i+26),start=i+30+length+b.readUInt16LE(i+28);
    const key=b.toString('utf8',i+30,i+30+length);
    entries.set(key,b.subarray(start,start+size));i=start+size;
  }
  return entries;
};
test('factory package has a tiled PDF, matching master files, quoted quantity and a clean blank form',()=>{
  const items=read(factory.kit(config,p,order));
  assert.equal(items.size,8);
  assert.match(items.get('05-pattern-A4.pdf').toString(),/^%PDF/);
  assert.equal(items.get('06-pattern.svg').toString(),p.svg);
  assert.equal(items.get('07-stitch.dxf').toString(),p.dxf);
  assert.match(items.get('01-RFQ-zh.txt').toString(),/600 件/);
  assert.match(items.get('02-RFQ-en.txt').toString(),/600 units/);
  const rows=items.get('03-quote-form.csv').toString().trim().split(/\r\n/);
  assert.equal(rows.length,3);
  assert.match(rows[1],/"600","USD"(,""){11}$/);
});
test('private data cannot affect factory kit, optional media is explicitly added',()=>{
  const data={...order,stock:{name:'supplier-private',unit:99997},custom:{sample:33999},note:'inside'};
  const clean=factory.kit(config,p,order);
  assert.deepEqual(factory.kit({...config,texture:'privatephoto',customAudio:'privatemusic'},p,data),clean);
  const media={png:new Uint8Array([1,2,3]),movie:new Uint8Array([2,3,4])};
  const items=read(factory.kit(config,p,{...data,format:'Letter'},media));
  assert.equal(items.size,10);
  assert.ok(items.has('05-pattern-Letter.pdf'));
  assert.deepEqual([...items.get('08-preview.png')],[1,2,3]);
  assert.deepEqual([...items.get('09-motion.webm')],[2,3,4]);
});
test('side segments match the perimeter including an extended opening and distinct ends',()=>{
  const a={...config,height:110,opening:156},small=require('./pattern.js').build(a);
  assert.ok(Math.abs(small.bandLengths.reduce((v,n)=>v+n,0)-small.perimeter)<1e-6);
  const lines=factory.parts(a,small).trim().split(/\r\n/);
  assert.equal(lines.length,small.bandCount+3);
  assert.match(lines.at(-1),/→ J01/);
  assert.equal(Number(lines[3].split('","')[2]),Math.round(small.bandLengths[0]*100)/100);
});
test('illustrative costs, crossover and separate internal CSV agree',()=>{
  const r=sourcing.compare(config,{...order,
    stock:{w:48,h:54,d:30,unit:4.2,moq:500,sample:50,tooling:0},
    custom:{w:46,h:50,d:30,unit:3.6,moq:1000,sample:150,tooling:1400}});
  assert.equal(r.stock.total,2570);assert.equal(r.custom.total,5150);
  assert.equal(r.preferred,'stock');assert.equal(r.breakEven,2500);
  assert.match(factory.costSheet(r,true),/DEMO .*"5150"/);
  assert.match(factory.costSheet(r),/INTERNAL .*"2570"/);
});

const sampleOptions={...order,
  stock:{w:48,h:54,d:30,unit:4.2,moq:500,sample:50,tooling:0},
  custom:{w:46,h:50,d:30,unit:3.6,moq:1000,sample:150,tooling:1400}};
test('sample review is explicit, labeled and kept out of the supplier ZIP',()=>{
  const session=factory.reviewSession();
  const r=sourcing.compare(config,sampleOptions);
  session.sync({...config,texture:'private-artwork'},r,true,1);
  assert.equal(session.read(),null);
  const saved=JSON.parse(session.confirm());
  assert.equal(saved.candidate,'stock');
  assert.equal(saved.scope,'INTERNAL DEMO');
  assert.equal(saved.stock.total,2570);
  assert.equal(saved.custom.total,5150);
  assert.equal(saved.revision,1);
  assert.doesNotMatch(session.read(),/private-artwork|outline/);
  assert.throws(()=>session.confirm(),/Review/);
  assert.deepEqual(factory.kit(config,p,{...order,decision:saved}),factory.kit(config,p,order));
});
test('changed prices, source, fit, quantity and invalid edits require fresh review even after undo',()=>{
  const r=sourcing.compare(config,sampleOptions);
  for(const args of [
    [config,sourcing.compare(config,{...sampleOptions,qty:3000}),false,1],
    [config,sourcing.compare(config,{...sampleOptions,stock:{...sampleOptions.stock,unit:4.3}}),false,1],
    [config,r,false,2],[config,r,true,1],[{...config,angle:12},r,false,1],[null,null,false,1]
  ]){
    const session=factory.reviewSession();
    session.sync(config,r,false,1);
    session.confirm();
    assert.equal(session.sync({...config,lang:'en'},r,false,1).reviewed,true);
    assert.equal(session.sync(...args).reviewed,false);
    assert.equal(session.read(),null);
    const restored=session.sync(config,r,false,1);
    assert.ok(restored.revision>1);
    assert.equal(restored.reviewed,false);
  }
});
test('exact crossover, missing costs and a failed depth check cannot be confirmed',()=>{
  for(const [c,options] of [
    [config,{...sampleOptions,qty:2500}],
    [config,{...sampleOptions,stock:{...sampleOptions.stock,tooling:''}}],
    [{...config,depth:39},sampleOptions]
  ]){
    const session=factory.reviewSession();
    assert.equal(session.sync(c,sourcing.compare(c,options),true,1).eligible,false);
    assert.throws(()=>session.confirm(),/Review/);
  }
  const c={...config,depth:40};
  const session=factory.reviewSession();
  assert.equal(session.sync(c,sourcing.compare(c,sampleOptions),true,1).eligible,true);
});
