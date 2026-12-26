// SPDX-License-Identifier: MIT
// All construction geometry uses millimetres, x right, y down.
(function () {
  'use strict';
  const fmt = n => String(Math.round(n * 1000) / 1000);
  const length = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  const eps = 1e-7;
  const serial = i => String(i + 1).padStart(2, '0');

  function dimension(n, min, max, name) {
    if (!Number.isFinite(n) || n < min || n > max) {
      throw new Error(name + ' must be between ' + min + ' and ' + max + ' mm.');
    }
  }

  function cross([x, y], [u, v], [a, b]) {
    return (u - x) * (b - y) - (v - y) * (a - x);
  }

  function intersects(a, b, c, d) {
    for (const k of [0, 1]) {
      if (Math.max(a[k], b[k]) < Math.min(c[k], d[k]) - eps ||
          Math.max(c[k], d[k]) < Math.min(a[k], b[k]) - eps) return false;
    }
    const sign = x => Math.abs(x) < eps ? 0 : Math.sign(x);
    return sign(cross(a,b,c)) * sign(cross(a,b,d)) <= 0 &&
      sign(cross(c,d,a)) * sign(cross(c,d,b)) <= 0;
  }

  function contour(outline, height) {
    if (!Array.isArray(outline) || outline.length < 3 || outline.length > 2000) {
      throw new Error('Provide a simple outline of 3 to 2,000 points.');
    }
    const pts = Array.from(outline, p => {
      if (!Array.isArray(p) || p.length !== 2 || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) {
        throw new Error('An outline point must be a pair of finite numbers.');
      }
      return p;
    });
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    const left = Math.min(...xs), top = Math.min(...ys);
    const scale = height / (Math.max(...ys) - top);
    const width = (Math.max(...xs) - left) * scale;
    if (!Number.isFinite(scale) || !(width > eps) || !Number.isFinite(width)) {
      throw new Error('The outline needs both width and height.');
    }
    const loop = [];
    for (const [x,y] of pts) {
      const p = [(x - left) * scale, (y - top) * scale];
      if (!loop.length || length(loop.at(-1), p) > eps) loop.push(p);
    }
    if (length(loop[0], loop.at(-1)) <= eps) loop.pop();
    const n = loop.length;
    if (n < 3) throw new Error('Use three distinct points or more.');
    let area = 0;
    for (let i = 0; i < n; i++) {
      const a = loop[i], b = loop[(i + 1) % n], c = loop[(i + 2) % n];
      area += a[0] * b[1] - a[1] * b[0];
      if (Math.abs(cross(a,b,c)) < eps &&
          (a[0]-b[0])*(c[0]-b[0]) + (a[1]-b[1])*(c[1]-b[1]) > 0) {
        throw new Error('Remove the retraced edge from the outline.');
      }
      for (let j = i + 2; j < n; j++) {
        if (i === 0 && j === n - 1) continue;
        if (intersects(a, b, loop[j], loop[(j + 1) % n])) {
          throw new Error('The outline crosses or touches itself. Redraw a simple contour.');
        }
      }
    }
    if (Math.abs(area) < eps) throw new Error('The outline needs a nonzero area.');
    if (area < 0) loop.reverse();
    return { loop, width };
  }

  // Parameterize by arc length. The turning gap straddles the lowest point
  // nearest the central axis, including the middle of any flat bottom edge.
  function measure(loop, width, height) {
    const starts = [0];
    let bottom = 0, nearest = Infinity;
    loop.forEach((a, i) => {
      const b = loop[(i + 1) % loop.length], distance = length(a, b);
      if (Math.abs(a[1] - height) < eps) {
        const mid = width / 2;
        const x = Math.abs(b[1] - height) < eps
          ? Math.max(Math.min(a[0], b[0]), Math.min(mid, Math.max(a[0],b[0]))) : a[0];
        if (Math.abs(x - mid) < nearest) {
          nearest = Math.abs(x - mid);
          bottom = starts[i] + Math.abs(x - a[0]);
        }
      }
      starts.push(starts[i] + distance);
    });
    const perimeter = starts.at(-1);
    if (!Number.isFinite(perimeter) || perimeter > 30000) {
      throw new Error('Outline exceeds 30 m around. Check scale or simplify the outline.');
    }
    function at(offset) {
      const pos = ((bottom + offset) % perimeter + perimeter) % perimeter;
      const i = starts.findIndex(x => x > pos) - 1;
      const f = (pos - starts[i]) / (starts[i + 1] - starts[i]);
      return loop[i].map((x, k) => x + f * (loop[(i + 1) % loop.length][k] - x));
    }
    function arc(from, to) {
      const points = [at(from)];
      for (const turn of [-perimeter, 0, perimeter]) {
        loop.forEach((p, i) => {
          const offset = starts[i] - bottom + turn;
          if (offset > from + eps && offset < to - eps) points.push(p);
        });
      }
      points.push(at(to));
      return points;
    }
    return { at, arc, perimeter };
  }

  // DXF stores world y upward. Keep curves as the exact stitched polylines.
  // The SVG dilation is deliberately not represented as a CNC cutting path.
  function cad(sheetHeight) {
    const entries = [];
    const put = (...items) => entries.push(...items);
    const layer = (kind, name) => put(0,kind,100,'AcDbEntity',8,name);
    const point = ([x,y]) => put(10,fmt(x),20,fmt(sheetHeight-y));
    put(0,'SECTION',2,'HEADER',9,'$ACADVER',1,'AC1015',9,'$INSUNITS',70,4,
      9,'$MEASUREMENT',70,1,0,'ENDSEC',0,'SECTION',2,'ENTITIES');
    return {
      line(name, points, closed = false) {
        layer('LWPOLYLINE', name);
        put(100,'AcDbPolyline',90,points.length,70,closed ? 1 : 0);
        points.forEach(point);
      },
      dot(p, radius) {
        layer('CIRCLE','REGISTER');
        put(100,'AcDbCircle');
        point(p);
        put(30,0,40,fmt(radius));
      },
      label(x,y,text,size) {
        layer('TEXT','LABELS');
        put(100,'AcDbText');
        point([x,y]);
        put(30,0,40,fmt(size),1,text,100,'AcDbText');
      },
      finish() {
        put(0,'ENDSEC',0,'EOF','');
        return entries.join('\r\n');
      }
    };
  }

  function build(input = {}) {
    const { outline, height, depth, seam, opening } = input;
    dimension(height, 100, 900, 'Height');
    dimension(depth, 20, 300, 'Depth');
    dimension(seam, 3, 20, 'Seam allowance');
    dimension(opening, 25, 160, 'Opening');
    const { loop, width } = contour(outline, height);
    const { at, arc, perimeter } = measure(loop, width, height);
    const warnings = [
      'Prototype only. Test the fabric, turning opening and stuffing on a mockup. Stuffed dimensions can differ from the flat seam lines.',
      'DXF contains stitch paths and band cuts only. Use the SVG for the front and back cut edges.'
    ];
    if (loop.some((a,i) => cross(a,loop[(i+1)%loop.length],loop[(i+2)%loop.length]) < -eps)) {
      warnings.push('The contour has inward curves. Check for merged allowances in tight gaps before cutting.');
    }
    if (width < 2 * seam || depth < 2 * seam || opening > perimeter * 0.32) {
      warnings.push('Review narrow areas, bulky seams or a long turning gap on a fabric sample.');
    }

    // Split on the stitch path. Extra length at the strip ends is added later.
    const target = Math.min(600, Math.max(180, height * 0.85, width));
    const bandCount = Math.max(2, Math.ceil(perimeter / target));
    const first = Math.max(perimeter / bandCount, opening + 20);
    const other = (perimeter - first) / (bandCount - 1);
    const bands = Array.from({ length: bandCount }, (_, i) => ({
      start: i ? first / 2 + (i - 1) * other : -first / 2, span: i ? other : first
    }));
    const marks = [];
    bands.forEach(({start, span}, i) => {
      marks.push({ id: 'J' + serial(i), p: at(start) });
      if (i) marks.push({ id: 'M' + serial(i), p: at(start + span / 2) });
    });
    const gap = arc(-opening / 2, opening / 2);
    const faceW = width + 2 * seam + 58;
    const faceH = Math.max(height + 2 * seam, 7 * marks.length + 8);
    const pitch = first + 2 * seam + 20;
    const sheetWidth = Math.ceil(Math.max(332, 2 * faceW + 16, pitch + 16));
    const columns = Math.min(bandCount, Math.floor((sheetWidth - 16) / pitch));
    const bandTop = 65 + faceH;
    const rowHeight = depth + 2 * seam + 39;
    const sheetHeight = Math.ceil(bandTop + Math.ceil(bandCount / columns) * rowHeight + 30);
    const dxf = cad(sheetHeight);
    const svg = [
      '<svg xmlns="http://www.w3.org/2000/svg" width="' + sheetWidth + 'mm" height="' +
      sheetHeight + 'mm" viewBox="0 0 ' + sheetWidth + ' ' + sheetHeight + '">',
      '<title>HOVLEM Plush Lab | Full-size prototype pattern</title>',
      '<rect width="100%" height="100%" fill="white"/>',
      '<g font-family="Arial, sans-serif" fill="#152d36">'
    ];
    const ink = '#152d36', blue = '#1262ac', orange = '#bc410e', green = '#17715e';
    function text(x,y,label,size=3.6,color=ink,bold=false) {
      svg.push('<text x="'+fmt(x)+'" y="'+fmt(y)+'" font-size="'+fmt(size)+'" fill="'+color+
        '" font-weight="'+(bold?700:400)+'">'+label+'</text>');
      dxf.label(x,y,label,size);
    }
    function line(points, color=ink, weight=0.36, dash='', closed=false, fill='none') {
      const d = 'M' + points.map(([x,y]) => fmt(x) + ' ' + fmt(y)).join('L') + (closed?'Z':'');
      svg.push('<path d="'+d+'" stroke="'+color+'" stroke-width="'+fmt(weight)+
        '" stroke-linejoin="round" fill="'+fill+'"'+(dash?' stroke-dasharray="'+dash+'"':'')+'/>');
    }
    function stitch(points) {
      line(points, ink, 0.36, '3 1.6', true);
      dxf.line('STITCH',points,true);
    }
    function dot(p, color=blue) {
      svg.push('<circle cx="'+fmt(p[0])+'" cy="'+fmt(p[1])+'" r="1.1" fill="'+color+'"/>');
      dxf.dot(p,1.1);
    }
    function openingLine(points) {
      line(points, orange, 1.05);
      dot(points[0],orange);
      dot(points.at(-1),orange);
      dxf.line('OPENING',points);
    }
    function arrow(x,y,horizontal) {
      const path = (horizontal ? [[0,0],[26,0],[22,-1.5],[26,0],[22,1.5]]
        : [[0,0],[0,26],[-1.5,22],[0,26],[1.5,22]]).map(([a,b])=>[x+a,y+b]);
      line(path,green,0.5);
      dxf.line('GRAIN',path);
    }
    text(10,13,'HOVLEM  /  PLUSH LAB',6.5,ink,true);
    text(10,22,'FLAT SEAM SIZE   '+width.toFixed(1)+' x '+fmt(height)+' mm      DEPTH   '+fmt(depth)+
      ' mm      ALLOWANCE   '+fmt(seam)+' mm',4,ink,true);
    text(10,29,'Face perimeter '+perimeter.toFixed(2)+' mm   /   '+bandCount+
      ' side pieces   /   Leave '+fmt(opening)+' mm open on A and C01',3.7);
    const gauge = sheetWidth - 65;
    const rule = [[gauge,17],[gauge,23],[gauge,20],[gauge+50,20],[gauge+50,17],[gauge+50,23]];
    line(rule,ink,0.38);
    dxf.line('GAUGE',rule);
    text(gauge,13,'50 mm at 100%',4,ink,true);
    line([[10,37],[23,37]]);
    text(26,38.2,'Cut');
    line([[53,37],[66,37]],ink,0.36,'3 1.6');
    text(69,38.2,'Stitch');
    line([[102,37],[115,37]],orange,1.05);
    text(119,38.2,'Leave open');
    dot([174,37]);
    text(178,38.2,'Match IDs');
    arrow(227,37,true);
    text(257,38.2,'Grain');
    line([[10,43],[sheetWidth-10,43]],'#92a4aa');
function face(mirror) {
      const cell = (sheetWidth-16)/2;
      const left = 8 + (mirror ? cell : 0) + (cell-faceW)/2;
      const origin = left + 29 + seam, top = 57 + (faceH-height)/2;
      const map = ([x,y]) => [origin + (mirror ? width-x : x), top+y];
      const path = loop.map(map);
      text(left+4,52,mirror ? 'B   BACK   /   MIRRORED   /   CUT 1' : 'A   FRONT   /   CUT 1',4.4,ink,true);
      arrow(left+3,57+faceH/2-13,false);
      // Round dilation gives a constant offset around the entire polygon.
      // Both strokes are centered on the seam. Their visible rim is the cut.
      line(path,ink,2*seam+0.4,'',true,ink);
      line(path,'white',2*seam-0.4,'',true,'white');
      stitch(path);
      if (!mirror) openingLine(gap.map(map));
      for (const side of [-1,1]) {
        const rail = marks.map(({id,p})=>({id,p:map(p)}))
          .filter(({p}) => (p[0] < origin + width/2 ? -1 : 1) === side)
          .sort((a,b) => a.p[1]-b.p[1]);
        const x = side < 0 ? left+10 : left+faceW-19;
        let last = 54;
        rail.forEach(({id,p},i) => {
          const y = Math.min(Math.max(p[1],last+7), 57+faceH-4-7*(rail.length-i-1));
          last = y;
          const start = side < 0 ? x+12 : x-2;
          line([[start,y],p],blue,0.22,'1.2 0.85');
          dxf.line('REGISTER',[[start,y],p]);
          dot(p);
          text(x,y+1.3,id,3.5,blue,true);
        });
      }
    }
    face(false);
    face(true);

    function rectangle(x,y,w,h) {
      return [[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
    }
    bands.forEach(({span},i) => {
      const start = i % columns;
      const row = Math.floor(i / columns);
      const size = Math.min(columns, bandCount-row*columns);
      const x = (sheetWidth-size*pitch)/2 + start*pitch + (pitch-span)/2;
      const y = bandTop + row*rowHeight + 17 + seam;
      const rect = rectangle(x-seam,y-seam,span+2*seam,depth+2*seam);
      const small = span < 95;
      text(x-seam,y-seam-10,'C'+serial(i)+'  /  CUT 1  /  '+span.toFixed(2)+' x '+fmt(depth)+' mm',
        small ? 3.2 : 4,ink,true);
      line(rect,ink,0.4,'',true);
      dxf.line('BAND_CUT',rect,true);
      stitch(rectangle(x,y,span,depth));
      const indices = [[0,'J'+serial(i)],[span,'J'+serial((i+1)%bandCount)]];
      if (i) indices.push([span/2,'M'+serial(i)]);
      for (const [distance,id] of indices) {
        const px = x+distance;
        text(px-4,y-seam-3,id,3.5,blue,true);
        dot([px,y]);
        dot([px,y+depth]);
      }
      if (!i) openingLine([[x+(span-opening)/2,y],[x+(span+opening)/2,y]]);
      const base = y+depth+seam+7;
      arrow(x-seam,base,true);
      text(x-seam,base+7,'A above / B below',3.3);
    });

    const bottom = sheetHeight-26;
    line([[10,bottom],[sheetWidth-10,bottom]],'#92a4aa');
    text(10,bottom+7,'01   Join short ends at matching J marks. Match all blue dots to both faces. Mark the fabric without cutting into the seam.',3.6);
    text(10,bottom+14,'02   Stitch A to the upper edge and B to the lower edge. Leave orange open on A. Turn, stuff and close by hand.',3.6);
    text(10,bottom+21,'03   Print at actual size. Check the 50 mm gauge. Test curves and tight allowances on scrap fabric before production.',3.6);
    svg.push('</g></svg>');
    return { svg: svg.join('\n'), dxf: dxf.finish(), width, perimeter, sheetWidth, sheetHeight, bandCount, bandLengths: bands.map(b=>b.span), warnings };
  }

  const api = Object.freeze({ build });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else globalThis.PlushPattern = api;
})();
