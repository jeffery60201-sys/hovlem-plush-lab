// SPDX-License-Identifier: MIT
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const motion = require('./motion.js');
const { compare, rfq } = require('./sourcing.js');
const config = {
  outline: [[0,0],[180,0],[180,300],[0,300]], model: 'Maple',
  height: 300, depth: 90, seam: 7, opening: 70,
  motorW: 48, motorH: 54, motorD: 30,
  angle: 10, rpm: 30, pivotX: 0.5, pivotY: 0.73,
  wave: true, lights: true, sound: true
};
const pattern = { width: 180 };
function quote(fields = {}) {
  return { unit: '4.5', sample: '40', tooling: '0', moq: '500', w: '46', h: '57', d: '35', ...fields };
}

test('first order includes surplus units, one sample and one tooling fee per option', () => {
  const input = {
    qty: '600', currency: 'CNY', stock: quote({ moq: 700 }),
    custom: quote({ sample: 80, tooling: 400, unit: 4 })
  };
  const before = JSON.stringify(input);
  const r = compare(config, input);
  assert.equal(JSON.stringify(input),before);
  assert.equal(r.qty,600);
  assert.equal(r.currency,'CNY');
  assert.equal(r.stock.extra,100);
  assert.equal(r.stock.orderQty,700);
  assert.equal(r.stock.subtotal,3150);
  assert.equal(r.stock.upfront,40);
  assert.equal(r.stock.total,3190);
  assert.equal(r.custom.extra,0);
  assert.equal(r.custom.total,2880);
  assert.equal(r.delta,-310);
  assert.equal(r.preferred,'custom');
  assert.equal(r.breakEven,880);
  assert.equal(r.breakEvenOption,'custom');
});

test('payback is inclusive of the larger MOQ, rounds units up and works in either direction', () => {
  const stock = quote({unit:3, sample:10, tooling:260, moq:1});
  const custom = quote({unit:3.3, sample:70, moq:1});
  const pay = compare(config,{ qty:600, stock, custom });
  assert.equal(pay.breakEvenOption,'stock');
  assert.equal(pay.breakEven,667);
  assert.equal(pay.preferred,'custom');
  const floor = compare(config,{qty:900,stock,custom:{...custom,moq:950}});
  assert.equal(floor.breakEven,950);
  const tie = compare(config,{qty:700,stock,custom:stock});
  assert.equal(tie.preferred,null);
  assert.equal(tie.delta,0);
  assert.equal(tie.breakEven,null);
  const dominant = compare(config,{qty:600,stock,custom:{...custom,unit:2}});
  assert.equal(dominant.breakEven,null);
  assert.equal(dominant.breakEvenOption,null);
  assert.equal(dominant.preferred,'custom');
});

test('a cheaper mechanism failing either fit check cannot win', () => {
  const cheap = quote({unit:0.01,d:81});
  const stock = quote({d:80});
  const r = compare(config,{qty:600,stock,custom:cheap});
  assert.deepEqual(r.stock.fit,motion.fit({...config,motorW:46,motorH:57,motorD:80}));
  assert.equal(r.stock.fit.fits,true);
  assert.equal(r.custom.fit.depthOK,false);
  assert.equal(r.custom.complete,true);
  assert.equal(r.preferred,'stock');
  const none = compare(config,{qty:600,stock:quote({w:175}),custom:cheap});
  assert.equal(none.stock.fit.planar,false);
  assert.equal(none.preferred,null);
});

test('blank values stay unknown, while explicit zero fees are valid', () => {
  const blank = compare(config, {qty:' ', stock: {}, custom:null});
  for (const value of [blank.qty, blank.delta, blank.preferred, blank.stock.fit, blank.stock.orderQty,
    blank.stock.extra, blank.custom.total, blank.breakEven]) assert.equal(value,null);
  assert.equal(blank.currency,'USD');
  const r = compare(config,{qty:600,stock:quote({sample:' ',tooling:''}),custom:quote({d:''})});
  assert.equal(r.stock.extra,0);
  assert.equal(r.stock.fit.fits,true);
  assert.equal(r.stock.complete,false);
  assert.equal(r.stock.total,null);
  assert.equal(r.custom.fit,null);
  assert.equal(r.custom.total,2740);
  assert.equal(r.custom.complete,false);
  assert.equal(r.preferred,null);
  assert.equal(r.delta,null);
  const empty = compare(config,{qty:600,stock:quote(),custom:quote({moq:''})});
  assert.equal(empty.custom.total,null);
  assert.equal(empty.preferred,null);
  assert.equal(empty.breakEven,null);
  assert.equal(compare(null,{qty:600,stock:quote()}).stock.fit,null);
});

test('extend before half-up rounding and preserve exact cent differences', () => {
  const stock = quote({unit:0.335,moq:'1',sample:'0.29'});
  const custom = quote({unit:0.335,moq:1,sample:0.3});
  const r = compare(config,{qty:'3',stock,custom,currency:'EUR'});
  assert.equal(r.stock.total,1.3);
  assert.equal(r.custom.total,1.31);
  assert.equal(r.delta,0.01);
  const upper = quote({unit:'100000',tooling:10000000,sample:10000000});
  assert.equal(compare(config,{qty:1000000,stock:upper}).stock.total,100020000000);
});

test('invalid, non-finite or over-precise values cannot reach the estimate', () => {
  for (const data of [
    {qty:'nine'}, {qty:0}, {qty:1.2}, {qty:1000001}, {currency:'USD\ninternal'},
    {currency:'GBP'}, {stock:[]}, {custom:true}
  ]) assert.throws(() => compare(config,data));
  for (const fields of [
    {moq:0}, {moq:'1.01'}, {sample:0.001}, {unit:'2.12345'}, {unit:-1}, {unit:true},
    {w:0}, {h:501}, {d:Infinity}, {tooling:NaN}, {tooling:'0x10'}, {sample:'1e3'}
  ]) assert.throws(() => compare(config,{qty:1,stock:quote(fields)}));
  assert.throws(() => compare({...config,pivotX:2},{qty:1,stock:quote()}));
});

test('bilingual factory inquiry never includes vendor names, pricing, notes or alternate housings', () => {
  const request = {qty:600,currency:'TWD'};
  const full = {
    ...request, notes:'sensitive',
    stock:quote({name:'Internal Vendor',sample:19474,unit:187.3,w:434}),
    custom:{get unit() { throw new Error('Vendor records must not be read'); }}
  };
  for (const lang of ['en','zh']) {
    const message = rfq({...config,notes:'sensitive'},{...pattern,svg:'sensitive'},full,lang);
    assert.equal(message,rfq(config,pattern,request,lang));
    assert.match(message,/600/);
    assert.match(message,/TWD/);
    assert.match(message,/48 × 54 × 30 mm/);
    assert.match(message,/50% \/ 73%/);
    assert.match(message,/Maple/);
    assert.match(message,lang === 'en' ? /nose and bell LEDs/ : /鼻燈及鈴鐺/);
    assert.doesNotMatch(message,/sensitive|19474|Internal Vendor|187\.3|434/);
  }
});

test('inquiry distinguishes optional effects and rigid products without inventing features', () => {
  const muted = {...config,model:'Santa',wave:false,lights:false,sound:false};
  const request = {qty:600};
  const silent = rfq(muted,pattern,request,'en');
  assert.match(silent,/silent version/);
  assert.match(silent,/Exclude lighting/);
  assert.doesNotMatch(silent,/sound-responsive jaw|nose and bell/);
  const santa = rfq({...config,model:'Santa'},pattern,request,'en');
  assert.match(santa,/star wand LEDs/);
  assert.match(santa,/sound-responsive jaw/);
  for (const model of ['Pip','Custom']) {
    const message = rfq({...config,model},pattern,request,'en');
    assert.match(message,/whole-body rocking/);
    assert.doesNotMatch(message,/antlers|star wands|Maple/);
  }
  assert.throws(()=>rfq(config,pattern,{qty:''},'en'));
  assert.throws(()=>rfq({...config,model:'Extra text'},pattern,request,'en'));
  assert.throws(()=>rfq(config,{width:'180 plus text'},request,'zh'));
});

test('classic browser scripts expose the same pricing and RFQ behavior without Node', () => {
  const context = {};
  for (const name of ['./motion.js','./sourcing.js']) {
    vm.runInNewContext(fs.readFileSync(require.resolve(name),'utf8'),context);
  }
  const opts = {qty:600,stock:quote(),custom:quote({unit:7})};
  assert.equal(context.PlushSourcing.compare(config,opts).preferred,'stock');
  assert.equal(context.PlushSourcing.rfq(config,pattern,opts,'zh'),rfq(config,pattern,opts,'zh'));
});
