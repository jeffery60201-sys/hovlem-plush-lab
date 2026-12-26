// SPDX-License-Identifier: MIT
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { fit, kinematics } = require('./motion.js');

const base = {
  outline:[[0,0],[100,0],[100,200],[0,200]],
  height:200, depth:50, motorW:50, motorH:70, motorD:40,
  pivotX:0.5, pivotY:0.5, angle:15, rpm:36
};
const near = (a,b) => assert.ok(Math.abs(a-b) < 1e-8, a+' differs from '+b);

test('pin stays on its circle and on the rocker centerline throughout one revolution', () => {
  for (const rpm of [5,36,90]) for (const angle of [0,7,25]) {
    for (let step=0;step<=360;step++) {
      const seconds=step/360*60/rpm;
      const p = kinematics({rpm,angle},seconds);
      near(Math.hypot(p.x,p.y-p.spacing),p.radius);
      near(-Math.sin(p.rotation)*p.travel,p.x);
      near(Math.cos(p.rotation)*p.travel,p.y);
      assert.ok(p.travel>82 && p.travel<214);
      assert.ok(Math.abs(p.rotation)<=angle*Math.PI/180+1e-8);
      near(kinematics({rpm,angle},seconds+60/rpm).rotation,p.rotation);
    }
  }
});

test('both tangencies reach the requested peak exactly, with zero throw at zero angle', () => {
  const peak=base.angle*Math.PI/180;
  const t=(Math.PI/2+peak)*60/(2*Math.PI*base.rpm);
  near(kinematics(base,t).rotation,peak);
  near(kinematics(base,-t).rotation,-peak);
  near(kinematics({...base,angle:0},0.5).rotation,0);
});

test('fit scales the contour to physical height and checks depth separately', () => {
  const good=fit(base);
  assert.equal(good.fits,true);
  assert.equal(good.widthMm,100);
  assert.equal(good.requiredDepth,50);
  assert.equal(good.margin,5);
  const shallow=fit({...base,depth:49.99});
  assert.equal(shallow.planar,true);
  assert.equal(shallow.depthOK,false);
  assert.equal(shallow.fits,false);
  const large=base.outline.map(([x,y])=>[300+3*x,400+3*y]);
  assert.equal(fit({...base,outline:large}).motorWidthPx,150);
  assert.equal(fit({...base,outline:large}).fits,true);
  assert.equal(fit({...base,height:100}).fits,false);
  assert.equal(fit({...base,pivotY:0.9}).fits,false);
});

test('a tight rectangular housing may fit at rest but interfere during the swing', () => {
  const tight = {...base,motorW:68,motorH:100,angle:0};
  assert.equal(fit(tight).fits,true);
  assert.equal(fit({...tight,angle:25}).planar,false);
  assert.equal(fit({...tight,motorW:90}).planar,false);
});

test('the boundary of a notch can enter the envelope even when its four corners are inside', () => {
  const outline=[[0,0],[100,0],[100,200],[0,200],[0,113],[27,113],[27,108],[0,108]];
  assert.equal(fit({...base,angle:0,outline}).planar,false);
  assert.equal(fit({...base,outline:[]}).fits,false);
  assert.equal(fit({...base,outline:[[0,1],[1,1],[2,1]]}).fits,false);
  assert.equal(fit({...base,motorH:NaN}).fits,false);
});

test('browser drawing clips the texture, balances transforms and paints both views', () => {
  const globals={Path2D:class { lineTo() {} closePath() {} }};
  vm.runInNewContext(fs.readFileSync(require.resolve('./motion.js'),'utf8'),globals);
  const gradient={addColorStop() {}};
  const noop=()=>{};
  for (const lang of ['en','zh']) {
    const texture={};
    let saves=0, clipped=false, images=0;
    const captions=[];
    const ctx={
      canvas:{width:1200,height:660},
      save(){ saves++; }, restore(){ saves--; assert.ok(saves>=0); },
      clip(path){ if (path) clipped=true; },
      drawImage(img){ assert.equal(img,texture); assert.ok(clipped); images++; },
      fillText(s){ captions.push(s); },
      createLinearGradient(){ return gradient; }, createRadialGradient(){ return gradient; },
      translate:noop,scale:noop,rotate:noop,beginPath:noop,moveTo:noop,lineTo:noop,stroke:noop,
      fill:noop,arc:noop,setLineDash:noop,fillRect:noop,rect:noop,roundRect:noop
    };
    for (const overlay of [false,true]) globals.PlushMotion.draw(ctx,{...base,texture,lang,overlay},0.125);
    assert.equal(saves,0);
    assert.equal(images,2);
    assert.ok(captions.includes('36 rpm'));
    assert.ok(captions.includes(lang==='en'?'Drive cutaway':'傳動機構剖視'));
  }
});
