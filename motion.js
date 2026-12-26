// SPDX-License-Identifier: MIT
// Geometry in image coordinates. Drawing coordinates are in a 1200 × 660 view.
(function () {
  'use strict';

  const rad = Math.PI / 180;
  const tau = 2 * Math.PI;
  const margin = 5; // mm on each face, a layout allowance only
  const green = '#183e34', orange = '#df6035', dark = '#173931', muted = '#546d62';
  const cache = new WeakMap();

  // A crank at (0,spacing) drives a pin in a through-slot on the output rocker.
  // For a tangent from the output shaft to the pin circle, sin(peak) = r / spacing.
  function kinematics(config, seconds, spacing = 148) {
    const phase = seconds * config.rpm * tau / 60;
    const radius = spacing * Math.sin(config.angle * rad);
    const x = -radius * Math.sin(phase), y = spacing + radius * Math.cos(phase);
    return {
      phase, radius, spacing, x, y, travel: Math.hypot(x,y),
      rotation: Math.atan2(-x,y)
    };
  }

  function bounds(points) {
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
    for (const [x,y] of points) {
      left = Math.min(left,x); top = Math.min(top,y);
      right = Math.max(right,x); bottom = Math.max(bottom,y);
    }
    return { left, top, width:right-left, height:bottom-top };
  }

  function geometry(c) {
    const b = bounds(c.outline);
    const px = b.left + b.width * c.pivotX, py = b.top + b.height * c.pivotY;
    const unit = b.height / c.height;
    return { ...b, px, py, unit };
  }

  // Closed segment against an axis-aligned box, including crossings where
  // both endpoints are outside. Catching these matters for concave silhouettes.
  function intersects(x,y,u,v,w,h) {
    if (Math.min(x,u)>w || Math.max(x,u)<-w || Math.min(y,v)>h || Math.max(y,v)<-h) return false;
    return Math.abs(x*v-y*u) <= w*Math.abs(y-v) + h*Math.abs(x-u);
  }

  function containsOrigin(points) {
    let inside = false;
    let [u,v] = points[points.length-1];
    for (const [x,y] of points) {
      if ((y>0) !== (v>0) && x - (u-x)*y/(v-y) > 0) inside = !inside;
      u = x; v = y;
    }
    return inside;
  }

  function fit(c) {
    const invalid = { fits:false, planar:false, depthOK:false, margin };
    if (!c || !Array.isArray(c.outline) || c.outline.length < 3 ||
        !c.outline.every(p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1])) ||
        ![c.motorW,c.motorH,c.motorD,c.height,c.depth].every(n => Number.isFinite(n) && n>0) ||
        ![c.pivotX,c.pivotY].every(n => Number.isFinite(n) && n>=0 && n<=1) ||
        !(Number.isFinite(c.angle ?? 0) && (c.angle ?? 0)>=0 && (c.angle ?? 0)<=25)) return invalid;
    const g = geometry(c);
    if (!g.width || !g.height) return invalid;
    const points = c.outline.map(([x,y])=>[(x-g.px)/g.unit, (y-g.py)/g.unit]);
    const w = c.motorW / 2 + margin, h = c.motorH / 2 + margin;
    const amplitude = (c.angle || 0) * rad;
    const steps = Math.ceil(amplitude / rad); // at most two degrees per interval
    // Every rotated point lies within this distance of its nearest sampled
    // position. Inflating the rectangle by that amount covers the gaps.
    const allowance = steps ? 2*Math.hypot(w,h)*Math.sin(amplitude/(2*steps)) : 0;
    let planar = containsOrigin(points);
    for (let i=0; planar && i<=steps; i++) {
      const a = steps ? amplitude*(2*i/steps-1) : 0;
      const cos = Math.cos(a), sin = Math.sin(a);
      let [x0,y0] = points[points.length-1];
      let u = x0*cos-y0*sin, v = x0*sin+y0*cos;
      for (const [x,y] of points) {
        const tx = x*cos-y*sin, ty = x*sin+y*cos;
        if (intersects(u,v,tx,ty,w+allowance,h+allowance)) {
          planar = false;
          break;
        }
        u = tx; v = ty;
      }
    }
    const requiredDepth = c.motorD + margin*2;
    const depthOK = c.depth >= requiredDepth;
    return {
      fits:planar && depthOK, planar, depthOK, margin, requiredDepth,
      motorWidthPx:c.motorW*g.unit, motorHeightPx:c.motorH*g.unit,
      widthMm:g.width/g.unit, sweepAllowance:allowance
    };
  }

  function draw(ctx, c, seconds = 0) {
    const chinese = /^zh/.test(c.lang);
    const tr = (en,zh) => chinese ? zh : en;
    const k = kinematics(c, seconds);
    const C = ctx;
    const box = (x,y,w,h,r,color,stroke,width=1) => {
      C.beginPath();
      C.roundRect(x,y,w,h,r);
      if (color) { C.fillStyle=color; C.fill(); }
      if (stroke) { C.strokeStyle=stroke; C.lineWidth=width; C.stroke(); }
    };
    const circle = (x,y,r,color,stroke,width=1) => {
      C.beginPath(); C.arc(x,y,r,0,tau);
      if (color) { C.fillStyle=color; C.fill(); }
      if (stroke) { C.strokeStyle=stroke; C.lineWidth=width; C.stroke(); }
    };
    const path = (coords,color,width=1) => {
      C.beginPath();
      coords.forEach(([x,y],i)=>i ? C.lineTo(x,y) : C.moveTo(x,y));
      C.strokeStyle=color; C.lineWidth=width; C.stroke();
    };
    const label = (s,x,y,size=16,color=green,weight=550,align='left') => {
      C.font=weight+' '+size+'px "Segoe UI", "Noto Sans TC", "Microsoft JhengHei", sans-serif';
      C.textAlign=align; C.textBaseline='middle'; C.fillStyle=color;
      C.fillText(s,x,y);
    };
    const linear = (x,y,u,v,...colors) => {
      const fill=C.createLinearGradient(x,y,u,v);
      colors.forEach((color,i)=>fill.addColorStop(i/(colors.length-1),color));
      return fill;
    };
    const metal = (x,y,r) => linear(x-r,y-r,x+r,y+r,'#93a59f','#fafbf5','#bdccc4','#788e85','#dae1dd');
    const screw = (x,y,r=6) => {
      circle(x,y+1,r+1,'#16282133');
      circle(x,y,r,metal(x,y,r),'#62736c');
      path([[x-r*.42,y+r*.24],[x+r*.42,y-r*.24]],'#5b7269',1.5);
    };
    const floorShadow = (x,y,w,h) => {
      C.save(); C.translate(x,y); C.scale(w,h);
      const gradient=C.createRadialGradient(0,0,0,0,0,1);
      gradient.addColorStop(0,'#27362540'); gradient.addColorStop(1,'#27362500');
      circle(0,0,1,gradient);
      C.restore();
    };

    C.save();
    C.scale(C.canvas.width/1200,C.canvas.height/660);
    C.lineCap='round'; C.lineJoin='round';
    C.fillStyle='#f8f6ef'; C.fillRect(0,0,1200,660);
    box(619,16,565,628,24,'#e9eee7');
    label('01',32,46,16,orange,750);
    label(c.maple ? tr('Maple the reindeer','聖誕麋鹿 Maple') : c.holiday ? tr('Christmas Santa','聖誕老人') : tr('Plush in motion','玩偶動態'),72,46,23,dark,700);
    label('02',647,46,16,orange,750);
    label(tr('Drive cutaway','傳動機構剖視'),688,46,23,dark,700);
    label(tr('Schematic','機構示意'),1155,46,15,muted,500,'right');
    path([[32,78],[587,78]],'#253d3426');
    path([[647,78],[1155,78]],'#253d3426');
    path([[32,575],[587,575]],'#253d3426');
    path([[647,575],[1155,575]],'#253d3426');
    for (let x=652;x<1164;x+=22) for (let y=99;y<555;y+=22) {
      C.fillStyle='#50695b24'; C.fillRect(x,y,1.5,1.5);
    }

    // The textile shell, seam and photographed face share one rigid transform.
    // The slightly offset gusset gives an oblique view of the shell thickness.
    if (Array.isArray(c.outline) && c.outline.length >= 3) {
      const signature = [c.height,c.depth,c.motorW,c.motorH,c.motorD,c.angle,c.pivotX,c.pivotY,
        c.outline.length].join('/');
      let mesh = cache.get(c.outline);
      if (!mesh || mesh.signature !== signature ||
          c.outline.some(([x,y],i)=>x !== mesh.vertices[i][0] || y !== mesh.vertices[i][1])) {
        const g = geometry(c);
        const shape = new Path2D();
        for (const [x,y] of c.outline) shape.lineTo(x,y);
        shape.closePath();
        // A fixed camera encloses the entire sweep. Never zoom as the toy rocks.
        let l=Infinity, r=-Infinity, t=Infinity, b=-Infinity;
        const steps = Math.max(1,Math.ceil(c.angle));
        for (let i=0;i<=steps;i++) {
          const a = c.angle * rad * (2*i/steps-1);
          const cos = Math.cos(a), sin = Math.sin(a);
          for (const [x,y] of c.outline) {
            const dx=(x-g.px)*cos-(y-g.py)*sin, dy=(x-g.px)*sin+(y-g.py)*cos;
            l=Math.min(l,dx); r=Math.max(r,dx); t=Math.min(t,dy); b=Math.max(b,dy);
          }
        }
        const scale = Math.min(465/(r-l),409/(b-t));
        const depth = Math.min(39, c.depth*g.unit*scale*.27);
        mesh = { signature, vertices:c.outline.map(([x,y])=>[x,y]), g, shape, scale, depth, check:fit(c),
          x:305-(r+l)*scale/2-depth/2, y:521-b*scale-depth*.32 };
        cache.set(c.outline,mesh);
      }
      const {g,shape,scale,depth,x,y,check}=mesh;
      if (c.holiday) {
        if (c.maple) {
          Maple.scene(C,16,86,586,480,seconds,k,c);
        } else {
        C.save();
        C.beginPath(); C.rect(12,80,592,491); C.clip();
        floorShadow(308,540,171,17);
        C.translate(305-360*.59,85); C.scale(.59,.59);
        HolidayToy.draw(C, seconds, k.rotation, c.energy||0, c.lights, c.wave, c.rpm);
        C.restore();
        }
        if (c.overlay) {
          const factor=c.maple?480/844:.59;
          const px=(c.maple?309:305)+(g.px-360)*factor, py=(c.maple?81.2:85)+g.py*factor;
          const w=c.motorW*g.unit*factor,h=c.motorH*g.unit*factor,pad=margin*g.unit*factor;
          C.setLineDash([4,4]);
          box(px-w/2-pad,py-h/2-pad,w+2*pad,h+2*pad,4,null,'#fff',2);
          C.setLineDash([]);
          box(px-w/2,py-h/2,w,h,4,check.fits?'#103c32bd':'#a33928cc','#fff',1.5);
          circle(px,py,5,orange,'white',2);
        }
      } else {
      const mid = (g.left+g.width/2-g.px)*Math.cos(k.rotation) -
        (g.top+g.height/2-g.py)*Math.sin(k.rotation);
      const center = x+mid*scale+depth/2;
      floorShadow(center,539,Math.max(80,g.width*scale*.6),17);
      floorShadow(x,541,76,10);
      box(x-10,y,20,534-y,5,metal(x,y,11),'#7b9389');
      box(x-60,529,120,12,5,linear(x,529,x,541,'#80988e',green));
      box(x-54,527,108,5,2,'#97a99f');
      screw(x-42,532,3.5); screw(x+42,532,3.5);

      C.save(); C.translate(x,y); C.rotate(k.rotation); C.scale(scale,scale); C.translate(-g.px,-g.py);
      const seam = depth/scale;
      const edge = linear(g.left,g.top,g.left+g.width,g.top+g.height,'#eee1cb','#ccaf8d','#998369','#6e604d');
      C.save(); C.translate(seam,seam*.32);
      C.fillStyle=edge; C.fill(shape);
      C.lineWidth=1.5/scale; C.strokeStyle='#5d503957'; C.stroke(shape);
      for (let i=1;i<=8;i++) {
        C.translate(-seam/8,-seam*.32/8);
        C.fill(shape);
        if (i===3) {
          C.setLineDash([2.2/scale,3.5/scale]); C.strokeStyle='#fcf1dbaa';
          C.stroke(shape); C.setLineDash([]);
        }
      }
      C.restore();
      C.save(); C.clip(shape);
      C.fillStyle='#e9d4b7'; C.fill(shape);
      if (c.texture) C.drawImage(c.texture,0,0);
      const lighting=linear(g.left,g.top,g.left+g.width*.63,g.top+g.height,
        '#fff9ee36','#fffcf000','#40322009','#180c082e');
      C.fillStyle=lighting; C.fill(shape);
      // Inner shade near the stitched outline, with a narrow raised seam.
      for (const [width,color] of [[24,'#2b180810'],[12,'#29170513'],[5,'#2c160c23']]) {
        C.strokeStyle=color; C.lineWidth=width/scale; C.stroke(shape);
      }
      C.restore();
      C.lineWidth=1.1/scale; C.strokeStyle='#3c302755'; C.stroke(shape);
      C.restore();
      if (c.overlay) {
        const w=c.motorW*g.unit*scale, h=c.motorH*g.unit*scale;
        const pad=margin*g.unit*scale;
        C.save();
        C.beginPath(); C.rect(18,84,580,478); C.clip();
        C.setLineDash([5,4]);
        box(x-w/2-pad,y-h/2-pad,w+2*pad,h+2*pad,2,null,'#fff9ef',2.5);
        C.setLineDash([]);
        box(x-w/2,y-h/2,w,h,3,check.fits?'#164338bf':'#982915b8','#fff8df',1.6);
        path([[x-16,y],[x+16,y]],'#fff5e5',1.5);
        path([[x,y-16],[x,y+16]],'#fff5e5',1.5);
        circle(x,y,7,orange,'white',2);
        C.restore();
      }
      if (c.lights) {
        for (const side of [-1,1]) {
          const strength=.55+.30*side*Math.sin(k.phase)+.15*(c.energy||0);
          const col=side===1?'240,141,27':'25,165,148';
          C.save(); C.translate(x+side*42,530);
          const glow=C.createRadialGradient(0,0,2,0,0,38);
          glow.addColorStop(0,'rgba('+col+','+strength+')'); glow.addColorStop(1,'rgba('+col+',0)');
          circle(0,0,38,glow); circle(0,0,5,'rgb('+col+')','#ffefcc',1); C.restore();
        }
      }
      }
      const size=c.motorW+' × '+c.motorH+' × '+c.motorD+' mm';
      label(c.overlay ? tr('Drive envelope','機芯外框') : tr('Plush height','玩偶高度'),32,600,14,muted);
      label(c.overlay ? size : c.height+' mm',32,625,19,green,680);
      label(c.overlay ? tr('2D estimate · 5 mm margin','平面估算 · 四周預留 5 mm') : tr('Gusset depth','側片厚度'),587,600,14,muted,500,'right');
      const result=check.fits ? tr('Fits estimate','估算可容納') : tr('Review clearance','需調整空間');
      label(c.overlay ? result : c.depth+' mm',587,625,19,c.overlay&&!check.fits?'#a7371f':green,680,'right');
    } else {
      label(tr('Add an outline to preview','加入輪廓後即可預覽'),305,321,20,muted,550,'center');
    }

    // Enlarged internal view. Coordinates are relative to the output bearing.
    C.save(); C.translate(898,245);
    const D=k.spacing;
    floorShadow(0,264,153,15);
    box(-99,-52,198,311,28,'#81958c','#577269',2);
    box(-99,-58,198,311,28,linear(-98,-60,113,253,'#f9fcf8','#d3ded6','#adc0b9'),'#799084',1.4);
    box(-83,-41,166,277,20,'#759187','#ecf1eb',2);
    box(-81,-38,162,274,19,linear(-85,-38,63,222,'#21473f','#66847a'));
    for (const x of [-83,83]) for (const y of [-41,236]) screw(x,y,6);
    // Axis reference and displacement limits on the output side.
    C.setLineDash([3,5]); path([[0,-129],[0,0]],'#54746b88',1.2);
    C.setLineDash([]);
    C.beginPath(); C.arc(0,0,122,-Math.PI/2-c.angle*rad,-Math.PI/2+c.angle*rad);
    C.lineWidth=2.2; C.strokeStyle='#dc865c'; C.stroke();
    for (const sign of [-1,1]) {
      const a=sign*c.angle*rad;
      path([[Math.sin(a)*116,-Math.cos(a)*116],[Math.sin(a)*128,-Math.cos(a)*128]],orange,2);
    }
    circle(0,D+4,78,'#102b24a6');
    C.save(); C.translate(0,D); C.rotate(k.phase);
    circle(0,0,75,metal(0,0,75),'#24443a',2);
    for (let i=0;i<36;i++) {
      C.rotate(tau/36);
      path([[0,-71],[0,-75]],'#385147',3.5);
    }
    circle(0,0,67,linear(-42,-64,56,60,'#739989','#305f52','#20463c'),'#e8eee6',1.3);
    for (let i=0;i<6;i++) {
      C.rotate(tau/6);
      circle(0,-44,13,'#adc3b9');
      circle(0,-46,13,'#163b32');
      circle(0,-45,9,'#2c5045');
    }
    circle(0,0,22,metal(0,0,22),'#244638',1.5);
    C.setLineDash([3,4]); circle(0,0,k.radius,null,'#ffdda2',1.5); C.setLineDash([]);
    path([[0,0],[0,k.radius]],'#f5b479',15);
    path([[0,0],[0,k.radius]],orange,10);
    circle(0,0,10,'#233e35','#f8f4e8',1.3); screw(0,0,6);
    C.restore();
    // The slot runs from 82 to 214 units, covering pin travel at ±25°.
    C.save(); C.rotate(k.rotation);
    box(-13,-98,30,174,10,'#142e283d');
    box(-14,-102,28,187,9,linear(-14,0,14,0,'#2a6755','#538873','#153f35'),dark,2);
    box(-38,-106,76,16,5,green,dark,1.8);
    screw(-27,-98,4); screw(27,-98,4);
    path([[0,-118],[0,-105]],orange,3);
    box(-17,56,34,172,16,linear(-17,0,17,0,'#a8b4a7','#fffef4','#b4c6bd'),'#203d34',2);
    box(-10,72,20,152,10,'#36554d','#102f27',2);
    path([[0,77],[0,219]],'#20332b',8);
    box(-8,k.travel-9,16,18,4,'#f6ad62','#ffd295',1);
    C.restore();
    circle(k.x,k.y,9,orange,'#fff4d8',2);
    circle(k.x,k.y,3,'#ffe3ae');
    circle(0,2,30,'#142c2566');
    circle(0,0,29,metal(0,0,28),'#203c33',2);
    circle(0,0,21,'#224a40','#68887b');
    C.save(); C.rotate(k.rotation);
    circle(0,0,15,'#e8ecdf');
    path([[0,-12],[0,-5]],orange,4);
    screw(0,0,6); C.restore();

    const callout = (text,x,y,u,v,align,color=green) => {
      const dir = align==='left'?1:-1;
      path([[u,v],[x-dir*15,y],[x-dir*4,y]],'#587268af',1.2);
      circle(u,v,2.4,color);
      label(text,x,y,15,color,620,align);
    };
    callout(tr('Output','輸出臂'),130,-104,98*Math.sin(k.rotation),-98*Math.cos(k.rotation),'left');
    callout(tr('Pivot','固定轉軸'),-130,-15,-27,0,'right');
    callout(tr('Slotted arm','槽桿'),127,46,-59*Math.sin(k.rotation),59*Math.cos(k.rotation),'left');
    callout(tr('Crank pin','偏心銷'),133,144,k.x+9,k.y,'left','#a53a1b');
    callout(tr('Drive wheel','驅動輪'),-125,182,-63,D+25,'right');
    label(tr('Crank & slotted rocker  ·  not to scale','曲柄與槽桿  ·  非等比例示意'),0,298,15,muted,500,'center');
    C.restore();

    const current=k.rotation/rad;
    const signed=(Math.abs(current)<0.05?'0.0':(current>0?'+':'')+current.toFixed(1))+'°';
    for (const [x,title,value] of [
      [647,tr('Crank speed','曲柄轉速'),c.rpm+' rpm'],
      [832,tr('Peak angle','擺動範圍'),'±'+c.angle+'°'],
      [1022,tr('Output angle','即時角度'),signed]
    ]) {
      label(title,x,600,14,muted);
      label(value,x,625,20,x===1022?'#b04623':green,680);
    }
    C.restore();
  }

  const api = Object.freeze({ draw, fit, kinematics });
  if (typeof module !== 'undefined' && module.exports) module.exports=api;
  else globalThis.PlushMotion=api;
})();
