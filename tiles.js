// SPDX-License-Identifier: MIT
// Tiled, actual-size vector PDF for the restricted SVG emitted by pattern.js.
// All layout and artwork coordinates are in millimetres with +y down.
(function () {
  'use strict';
  const pt = 72 / 25.4;
  const fmt = n => String(+n.toFixed(8));
  const ink = '#152d36';
  const teal = '#17715e';

  function plan(pattern, format = 'A4') {
    if (format !== 'A4' && format !== 'Letter') {
      throw new RangeError('Choose A4 or Letter paper.');
    }
    const { sheetWidth, sheetHeight } = pattern || {};
    if (![sheetWidth, sheetHeight].every(n => Number.isFinite(n) && n >= 1)) {
      throw new RangeError('The pattern needs positive sheet dimensions in millimetres.');
    }
    const [paperWidth, paperHeight] = format === 'A4' ? [210, 297] : [215.9, 279.4];
    const overlap = 10, left = 12, top = 22, bottom = 18;
    const tileWidth = +(paperWidth - left * 2).toFixed(1);
    const tileHeight = +(paperHeight - top - bottom).toFixed(1);
    const stepX = tileWidth - overlap, stepY = tileHeight - overlap;
    // Subtract one overlap, because the final sheet also includes its far edge.
    const pages = (size, step) => Math.max(1, Math.ceil((size - overlap) / step - 1e-10));
    const cols = pages(sheetWidth, stepX), rows = pages(sheetHeight, stepY);
    const count = cols * rows;
    if (count > 150) throw new RangeError('More than 150 pages. Reduce the pattern dimensions.');
    return { format, rows, cols, count, overlap, paperWidth, paperHeight,
      tileWidth, tileHeight, stepX, stepY, left, top };
  }

  function color(value, stroke = false) {
    if (value === 'white') value = '#ffffff';
    if (!/^#[0-9a-f]{6}$/i.test(value)) throw new Error('Unexpected pattern color.');
    return value.slice(1).match(/../g).map(pair => fmt(parseInt(pair,16) / 255)).join(' ') +
      (stroke ? ' RG' : ' rg');
  }

  function label(x,y,size,text,fill=ink,bold=false) {
    // Built-in PDF fonts suffice for all pattern and page labels (ASCII).
    if (!/^[\x20-\x7e]+$/.test(text)) throw new Error('Unexpected pattern label.');
    const safe = text.replace(/[()\\]/g,'\\$&');
    const font = bold ? '/Bold' : '/Regular';
    // Cancel the page's y flip for the glyphs, keeping the SVG baseline.
    return color(fill)+' BT '+font+' '+fmt(size)+' Tf 1 0 0 -1 '+fmt(x)+' '+fmt(y)+
      ' Tm ('+safe+') Tj ET';
  }

  function number(value) {
    if (!/^-?\d+(?:\.\d+)?$/.test(value) || Math.abs(Number(value)) > 100000) {
      throw new Error('Unexpected pattern coordinate.');
    }
    return Number(value);
  }

  function path(a) {
    if (!a.d?.startsWith('M') || a['stroke-linejoin'] !== 'round') {
      throw new Error('Unexpected pattern path.');
    }
    const dash = (a['stroke-dasharray'] || '').split(' ').filter(Boolean).map(number);
    const closed = a.d.endsWith('Z');
    const parts = a.d.slice(1,closed ? -1 : undefined).split('L');
    const ops = [color(a.stroke,true), number(a['stroke-width'])+' w',
      '['+dash.join(' ')+'] 0 d'];
    // The allowance uses two filled polygons stroked in order with round joins.
    const filled = a.fill !== 'none';
    if (filled) ops.push(color(a.fill));
    for (const [i,part] of parts.entries()) {
      const xy = part.split(' ');
      if (xy.length !== 2) throw new Error('Unexpected pattern line.');
      ops.push(number(xy[0])+' '+number(xy[1])+(i ? ' l' : ' m'));
    }
    if (closed) ops.push('h');
    ops.push(filled ? 'B' : 'S');
    return ops.join(' ');
  }

  function dot(a) {
    const x = number(a.cx), y = number(a.cy), r = number(a.r);
    const k = r * 4 * (Math.SQRT2 - 1) / 3;
    const curve = (...xy) => xy.map(fmt).join(' ')+' c';
    return [color(a.fill),fmt(x+r)+' '+fmt(y)+' m',
      curve(x+r,y+k,x+k,y+r,x,y+r), curve(x-k,y+r,x-r,y+k,x-r,y),
      curve(x-r,y-k,x-k,y-r,x,y-r), curve(x+k,y-r,x+r,y-k,x+r,y),'f'].join(' ');
  }

  function artwork({svg,sheetWidth:w,sheetHeight:h}) {
    // Deliberately not a general SVG parser. Reject unknown drawing elements
    // rather than silently dropping a cut or changing physical scale.
    if (typeof svg !== 'string' || !svg.startsWith('<svg ') ||
        !svg.includes('viewBox="0 0 '+w+' '+h+'"') || !svg.trimEnd().endsWith('</svg>')) {
      throw new Error('Expected a full-size Plush Lab pattern.');
    }
    const ops = ['1 j 0 J'];
    for (const raw of svg.split('\n')) {
      const line = raw.trim();
      if (!line || /^(?:<svg |<title>|<g |<\/g>|<\/svg>)/.test(line)) continue;
      const a = Object.fromEntries(Array.from(line.matchAll(/([\w-]+)="([^"]*)"/g),
        match => [match[1],match[2]]));
      if (line === '<rect width="100%" height="100%" fill="white"/>') {
        ops.push('1 1 1 rg 0 0 '+w+' '+h+' re f');
      } else if (line.startsWith('<path ')) {
        ops.push(path(a));
      } else if (line.startsWith('<circle ')) {
        ops.push(dot(a));
      } else if (line.startsWith('<text ')) {
        const match = line.match(/>([^<>]+)<\/text>$/);
        if (!match) throw new Error('Unexpected pattern text.');
        ops.push(label(number(a.x),number(a.y),number(a['font-size']),match[1],
          a.fill,a['font-weight'] === '700'));
      } else {
        throw new Error('Unsupported pattern element.');
      }
    }
    if (ops.length < 3) throw new Error('Empty pattern.');
    return ops.join('\n');
  }

  function page(p,i) {
    const row = Math.floor(i / p.cols), col = i % p.cols;
    const { paperWidth:pw, paperHeight:ph, tileWidth:w, tileHeight:h, left:x, top:y } = p;
    const gauge = pw - x - 51;
    const line = (x1,y1,x2,y2) => fmt(x1)+' '+fmt(y1)+' m '+fmt(x2)+' '+fmt(y2)+' l S';
    const ops = [
      'q '+fmt(pt)+' 0 0 -'+fmt(pt)+' 0 '+fmt(ph*pt)+' cm',
      'q '+[x,y,w,h].join(' ')+' re W n',
      '1 0 0 1 '+fmt(x-col*p.stepX)+' '+fmt(y-row*p.stepY)+' cm /Sheet Do Q',
      label(x,12.6,3.8,'HOVLEM   /   PLUSH LAB      '+p.format+'     '+(i+1)+' of '+p.count,ink,true),
      label(x,18,3.2,'Row '+(row+1)+' / '+p.rows+'     Column '+(col+1)+' / '+p.cols+
        '      Print at 100% (actual size). Disable fit.'),
      label(gauge+8,12.4,3.2,'Check scale: 50 mm',teal,true),
      color(teal,true)+' 0.32 w',
      line(gauge,16.6,gauge+50,16.6),
      line(gauge,14.5,gauge,18.7), line(gauge+50,14.5,gauge+50,18.7),
      label(x,ph-10.6,3.05,'10 mm overlap. At each join, trim one page through the crosses. Align with the next page and tape.'),
      '0.22 w'
    ];
    // The crosses on two adjacent sheets coincide in artwork coordinates.
    // The outer crop ticks extend into the margins to guide a straightedge.
    for (const sx of [-1,1]) for (const sy of [-1,1]) {
      const edgeX = x + (sx > 0 ? w : 0), edgeY = y + (sy > 0 ? h : 0);
      const cx = edgeX - sx * p.overlap/2, cy = edgeY - sy * p.overlap/2;
      ops.push(line(cx-2.6,cy,cx+2.6,cy),line(cx,cy-2.6,cx,cy+2.6),
        line(edgeX+sx*.6,cy,edgeX+sx*3.3,cy),line(cx,edgeY+sy*.6,cx,edgeY+sy*2.8));
    }
    ops.push('Q');
    return ops.join('\n');
  }

  function stream(contents, attrs='') {
    return '<< '+attrs+' /Length '+contents.length+' >>\nstream\n'+contents+'\nendstream';
  }

  function pdf(pattern,format='A4') {
    const p = plan(pattern,format);
    const fonts = '/Font << /Regular 3 0 R /Bold 4 0 R >>';
    const media = '[0 0 '+fmt(p.paperWidth*pt)+' '+fmt(p.paperHeight*pt)+']';
    const kids = Array.from({length:p.count},(_,i) => (6+2*i)+' 0 R');
    const objects = [
      '<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None >> >>',
      '<< /Type /Pages /Count '+p.count+' /Kids ['+kids.join(' ')+'] >>',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>',
      stream(artwork(pattern),'/Type /XObject /Subtype /Form /BBox [0 0 '+
        pattern.sheetWidth+' '+pattern.sheetHeight+'] /Resources << '+fonts+' >>')
    ];
    for (let i=0;i<p.count;i++) {
      objects.push('<< /Type /Page /Parent 2 0 R /MediaBox '+media+
        ' /Resources << '+fonts+' /XObject << /Sheet 5 0 R >> >> /Contents '+(7+i*2)+' 0 R >>',
        stream(page(p,i)));
    }
    // ASCII-only objects mean byte offsets equal string offsets, in both
    // browsers and Node. The vector form appears just once in the file.
    let output = '%PDF-1.7\n';
    const offsets = ['0000000000 65535 f '];
    for (const [index,object] of objects.entries()) {
      offsets.push(String(output.length).padStart(10,'0')+' 00000 n ');
      output += (index+1)+' 0 obj\n'+object+'\nendobj\n';
    }
    const start = output.length;
    output += 'xref\n0 '+offsets.length+'\n'+offsets.join('\n')+'\ntrailer\n<< /Size '+
      offsets.length+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n';
    return Uint8Array.from(output, ch => ch.charCodeAt(0));
  }

  const api = Object.freeze({plan,pdf});
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else globalThis.PlushTiles = api;
})();
