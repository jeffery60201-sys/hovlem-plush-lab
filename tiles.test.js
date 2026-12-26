// SPDX-License-Identifier: MIT
'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const { build } = require('./pattern.js');
const { plan, pdf } = require('./tiles.js');

const sample = build({
  outline:[[0,0],[4,0],[4,5],[2,4],[0,6]], height:300, depth:60, seam:9, opening:90
});
const near = (a,b) => assert.ok(Math.abs(a-b) < 1e-6, a+' != '+b);
const text = bytes => Buffer.from(bytes).toString('latin1');
const streams = doc => Array.from(doc.matchAll(/\/Length (\d+) >>\nstream\n([\s\S]*?)\nendstream/g),
  ([,length,body]) => {
    assert.equal(body.length,+length);
    return body;
  });

for (const format of ['A4','Letter']) {
  test(format+' tiles cover all edges without redundant strips', () => {
    const p = plan(sample,format);
    assert.ok(p.rows>1 && p.cols>1);
    assert.equal(p.count,p.rows*p.cols);
    assert.equal(p.overlap,10);
    assert.deepEqual([p.paperWidth,p.paperHeight],format==='A4' ? [210,297] : [215.9,279.4]);
    near(p.tileWidth-p.stepX,10);
    near(p.tileHeight-p.stepY,10);
    for (const [size,n,step] of [
      [sample.sheetWidth,p.cols,p.stepX],[sample.sheetHeight,p.rows,p.stepY]
    ]) {
      assert.ok(n*step+10 >= size);
      assert.ok((n-1)*step+10 < size);
    }
    const exact = {sheetWidth:p.tileWidth+p.stepX,sheetHeight:p.tileHeight};
    assert.equal(plan(exact,format).count,2);
    assert.equal(plan({...exact,sheetHeight:exact.sheetHeight+.01},format).count,4);
  });

  test(format+' media boxes, scale bars, clipping and registration in physical mm', () => {
    const p = plan(sample,format);
    const doc = text(pdf(sample,format));
    const boxes = [...doc.matchAll(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/g)];
    assert.equal(boxes.length,p.count);
    const [, ...pages] = streams(doc);
    assert.equal(pages.length,p.count);
    const crosses = [];
    for (const [i,content] of pages.entries()) {
      const col = i%p.cols, row = Math.floor(i/p.cols);
      const [,scale,negative,offset] = content.match(/^q ([\d.]+) 0 0 (-[\d.]+) 0 ([\d.]+) cm/);
      near(+scale,72/25.4); near(+negative,-scale);
      near(+offset,p.paperHeight*72/25.4);
      near(+boxes[i][1],p.paperWidth*72/25.4);
      near(+boxes[i][2],+offset);
      assert.ok(content.includes('Row '+(row+1)+' / '+p.rows+'     Column '+(col+1)+' / '+p.cols));
      assert.ok(content.includes('Print at 100%'));
      assert.ok(content.includes([p.left,p.top,p.tileWidth,p.tileHeight].join(' ')+' re W n'));
      const [,x,y] = content.match(/1 0 0 1 ([-\d.]+) ([-\d.]+) cm \/Sheet Do Q/);
      near(+x,p.left-col*p.stepX);
      near(+y,p.top-row*p.stepY);

      const lines = Array.from(content.matchAll(/^([\d.]+) ([\d.]+) m ([\d.]+) ([\d.]+) l S$/gm),
        match => match.slice(1).map(Number));
      const [x0,y0,x1,y1] = lines[0];
      near((x1-x0)*scale*25.4/72,50);
      near(y0,y1);
      assert.ok(y0<p.top);
      assert.equal(lines.length,3+4*4);
      // Recover the four centers from the actual registration strokes and
      // translate them to the form's coordinate system for adjacent sheets.
      const centers = [];
      for (let j=3; j<lines.length; j+=4) {
        const [a,b,u,v] = lines[j], [l,t,r,d] = lines[j+1];
        near(b,v); near(l,r); near((a+u)/2,l); near((t+d)/2,b);
        centers.push([l-x,b-y]);
      }
      function same(a,b) { near(a[0],b[0]); near(a[1],b[1]); }
      if (col) {
        same(centers[0],crosses[i-1][2]);
        same(centers[1],crosses[i-1][3]);
      }
      if (row) {
        same(centers[0],crosses[i-p.cols][1]);
        same(centers[2],crosses[i-p.cols][3]);
      }
      crosses.push(centers);
    }
  });
}

test('PDF has valid byte offsets and one vector form containing the original artwork', () => {
  const bytes = pdf(sample);
  assert.ok(bytes instanceof Uint8Array);
  const doc = text(bytes);
  assert.match(doc,/^%PDF-1\.7/);
  assert.match(doc,/\/PrintScaling \/None/);
  assert.doesNotMatch(doc,/\/Image|NaN|Infinity/);
  const start = +doc.match(/startxref\n(\d+)\n%%EOF\n$/)[1];
  const lines = doc.slice(start).split('\n');
  assert.equal(lines[0],'xref');
  const count = +lines[1].split(' ')[1];
  assert.equal(count,6+plan(sample).count*2);
  for (let id=1; id<count; id++) {
    const address = +lines[id+2].slice(0,10);
    assert.ok(doc.startsWith(id+' 0 obj\n',address));
  }
  assert.equal(doc.match(/\/Subtype \/Form/g).length,1);
  const [form] = streams(doc);
  assert.ok(doc.includes('/BBox [0 0 '+sample.sheetWidth+' '+sample.sheetHeight+']'));
  assert.equal(form.match(/ 0 d /g).length,sample.svg.match(/<path /g).length);
  assert.equal(form.match(/ c f/g).length,sample.svg.match(/<circle /g).length);
  assert.equal(form.match(/ Tj ET/g).length,sample.svg.match(/<text /g).length);
  assert.match(form,/1 j 0 J/);
  assert.match(form,/18\.4 w \[\] 0 d .* h B\n1 1 1 RG 17\.6 w \[\] 0 d 1 1 1 rg .* h B/);
  assert.match(form,/\[3 1\.6\] 0 d/);
  assert.match(form,/\[1\.2 0\.85\] 0 d/);
  assert.match(form,/1\.05 w/);
  assert.match(form,/1 0 0 -1 10 13 Tm \(HOVLEM  \/  PLUSH LAB\)/);
  assert.match(form,/\(J01\) Tj/);
});

test('guards unsupported paper, malformed sheets, and excessive page counts', () => {
  for (const size of [0,-1,'100',NaN,Infinity,1e6]) {
    assert.throws(()=>plan({...sample,sheetWidth:size}),RangeError);
    assert.throws(()=>pdf({...sample,sheetHeight:size}),RangeError);
  }
  assert.throws(()=>pdf(sample,'A3'),RangeError);
  assert.equal(plan({sheetWidth:176*150+10,sheetHeight:100}).count,150);
  assert.throws(()=>plan({sheetWidth:176*150+11,sheetHeight:100}),RangeError);
  assert.throws(()=>pdf({...sample,sheetWidth:sample.sheetWidth+1}),/full-size/);
  assert.throws(()=>pdf({...sample,svg:sample.svg.replace('<path ','<polygon ')}),/Unsupported/);
  assert.throws(()=>pdf({...sample,svg:sample.svg.replace('d="M','d="Q')}),/path/);
});

test('classic browser export is byte-for-byte identical without Node or DOM dependencies', () => {
  const sandbox = {};
  vm.runInNewContext(fs.readFileSync(require.resolve('./tiles.js'),'utf8'),sandbox);
  assert.deepEqual(Buffer.from(sandbox.PlushTiles.pdf(sample,'Letter')),Buffer.from(pdf(sample,'Letter')));
});
