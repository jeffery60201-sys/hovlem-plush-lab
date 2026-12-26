// SPDX-License-Identifier: MIT
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { build } = require('./pattern.js');

const sample = {
  outline: [[10,20],[50,20],[50,100],[10,100]],
  height: 300, depth: 60, seam: 9, opening: 90
};
const close = (a,b) => assert.ok(Math.abs(a-b) <= 0.002, a + ' differs from ' + b);
const min = pts => Math.min(...pts);
const span = (pts,k) => Math.max(...pts.map(p=>p[k])) - min(pts.map(p=>p[k]));

function paths(dxf, layer) {
  const data = dxf.split('\r\n0\r\nLWPOLYLINE\r\n').slice(1);
  return data.filter(block => block.includes('\r\n8\r\n'+layer+'\r\n')).map(block => {
    const raw = block.split('\r\n0\r\n')[0].split('\r\n');
    // Open paths also contain a group value of zero. Read the declared count.
    const pairs = block.split('\r\n');
    const count = Number(raw[raw.indexOf('90')+1]);
    const start = pairs.indexOf('90')+4;
    return Array.from({length:count},(_,i) =>
      [Number(pairs[start+i*4+1]),Number(pairs[start+i*4+3])]);
  });
}
const polyLength = points => points.slice(1).reduce((n, p,i) =>
  n+Math.hypot(p[0]-points[i][0],p[1]-points[i][1]),0);

test('SVG has a metric view box, exterior allowance and 50 mm gauge', () => {
  const p = build(sample);
  close(p.width,150);
  close(p.perimeter,900);
  assert.ok(p.svg.includes('width="'+p.sheetWidth+'mm" height="'+p.sheetHeight+'mm" viewBox="0 0 '+
    p.sheetWidth+' '+p.sheetHeight+'"'));
  assert.match(p.svg,/stroke-width="18.4"/);
  assert.match(p.svg,/stroke-width="17.6"/);
  assert.ok(!/NaN|Infinity|<script|foreignObject/.test(p.svg));
  assert.match(p.dxf,/\$INSUNITS\r\n70\r\n4\r\n/);
  assert.ok(/^[\x00-\x7f]+$/.test(p.dxf));
  close(span(paths(p.dxf,'GAUGE')[0],0),50);
});

test('front and back are mirrored, strip stitches close the loop and cuts add allowance on both ends', () => {
  const p = build({...sample, outline:[[0,0],[3,0],[4,4],[0,5]]});
  const [front,back,...bands] = paths(p.dxf,'STITCH');
  const cuts = paths(p.dxf,'BAND_CUT');
  assert.equal(bands.length,p.bandCount);
  assert.equal(cuts.length,bands.length);
  front.forEach(([x,y],i)=>{
    close(x+back[i][0],p.sheetWidth);
    close(y,back[i][1]);
  });
  close(span(front,1),sample.height);
  close(span(front,0),p.width);
  close(bands.reduce((sum,b)=>sum+span(b,0),0),p.perimeter);
  bands.forEach((band,i) => {
    close(span(band,1),sample.depth);
    close(span(cuts[i],0)-span(band,0),sample.seam*2);
    close(span(cuts[i],1)-span(band,1),sample.seam*2);
    const id = String(i+1).padStart(2,'0');
    // Two faces plus adjacent strip ends. Midpoint marks skip the opening.
    assert.equal(p.svg.split('>J'+id+'</text>').length-1,4);
    assert.equal(p.svg.split('>M'+id+'</text>').length-1,i ? 3 : 0);
  });
});

test('opening is measured along the contour and matches the band even across the first vertex', () => {
  const p = build({...sample, outline:[[1,5],[0,0],[2,0]], height:100, opening:160});
  const openings = paths(p.dxf,'OPENING');
  assert.equal(openings.length,2);
  assert.ok(openings[0].length > 2);
  for (const path of openings) close(polyLength(path),160);
  assert.ok(span(paths(p.dxf,'STITCH')[2],0) >= 180);
});

test('arbitrary scale, reversed direction and repeated endpoints preserve the finished size', () => {
  const points = [[0,0],[2,0],[2,2],[1,1],[0,2],[0,0]];
  const a = build({...sample,outline:points});
  const b = build({...sample,outline:points.map(([x,y])=>[3*x-5,3*y+8]).reverse()});
  close(a.width,b.width);
  close(a.perimeter,b.perimeter);
  assert.ok(a.warnings.some(s=>s.includes('inward')));
  assert.equal(points[0][0],0);
});

test('invalid dimensions and degenerate, crossing or malformed outlines are rejected', () => {
  for (const fields of [
    {height:99}, {height:901}, {height:'300'}, {depth:301}, {depth:19}, {seam:2}, {seam:21},
    {opening:161}, {opening:24}, {outline:[]}, {outline:Array(2001).fill([0,0])},
    {outline:[[0,0],[2,0],[1,0]]}, {outline:[[0,0],[0,1],[0,2]]},
    {outline:[[0,0],[1,1],[0,1],[1,0]]}, {outline:[[0,0],[1,1],[1,0],[1,1]]},
    {outline:[[0,0],[1,1],[NaN,0]]}, {outline:[[1,2],null,[0,1]]}
  ]) assert.throws(()=>build({...sample,...fields}));
});

test('classic browser script and Node return identical pattern geometry', () => {
  const sandbox = {};
  vm.runInNewContext(fs.readFileSync(require.resolve('./pattern.js'),'utf8'),sandbox);
  const p = sandbox.PlushPattern.build(sample);
  assert.equal(p.svg,build(sample).svg);
  assert.equal(p.dxf,build(sample).dxf);
});
