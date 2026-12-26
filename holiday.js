// SPDX-License-Identifier: MIT
// An original, jointed holiday plush. All coordinates are in a 720 x 820 frame.
(function () {
  'use strict';

  const tau = 2 * Math.PI;
  const cream = ['#fffef5', '#f7ead1', '#c69e7c'];
  const white = ['#ffffff', '#fff4df', '#d8ae89'];
  const red = ['#ff6658', '#d01e30', '#761229'];
  const green = ['#4eba92', '#15705f', '#07363b'];
  const gold = ['#fff8b4', '#ffc343', '#a45623'];
  const leather = ['#645465', '#302b3c', '#161626'];
  let pieces;

  function oval(c,x,y,w,h,color,tilt=0) {
    c.beginPath();
    c.ellipse(x,y,w,h,tilt,0,tau);
    c.fillStyle = color;
    c.fill();
  }

  function gradient(c,x,y,u,v,...colors) {
    const g = c.createLinearGradient(x,y,u,v);
    colors.forEach((color,i) => g.addColorStop(i/(colors.length-1),color));
    return g;
  }

  function puff(c,x,y,w,h,palette,tilt=0) {
    c.save();
    c.translate(x,y);
    c.rotate(tilt);
    c.scale(w,h);
    const g = c.createRadialGradient(-.3,-.48,.04,0,0,1.04);
    g.addColorStop(0,palette[0]);
    g.addColorStop(.67,palette[1]);
    g.addColorStop(1,palette[2]);
    oval(c,0,0,1,1,g);
    c.restore();
  }

  function fill(c,d,color) {
    c.fillStyle = color;
    c.fill(typeof d === 'string' ? new Path2D(d) : d);
  }

  function stitch(c,d,color,width,dash=[]) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.setLineDash(dash);
    c.stroke(typeof d === 'string' ? new Path2D(d) : d);
    c.setLineDash([]);
  }

  function seam(c,d,light,dark='#44112766') {
    stitch(c,d,dark,4,[4.5,7]);
    c.save();
    c.translate(-.7,-1);
    stitch(c,d,light,2.2,[4.5,7]);
    c.restore();
  }

  // Bake a seeded, two-tone pile into each cloth panel once. The nap follows
  // the shape of the stuffed panel without introducing stray opaque pixels.
  function layer(left,top,w,h,paint,pile=1) {
    const canvas = typeof document === 'undefined' ?
      new OffscreenCanvas(w,h) : document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const c = canvas.getContext('2d');
    c.lineCap = c.lineJoin = 'round';
    c.save();
    c.translate(-left,-top);
    paint(c);
    c.restore();
    let seed = 1731 + w * 17 + h;
    const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    c.globalCompositeOperation = 'source-atop';
    for (let batch=0; batch<10; batch++) {
      c.strokeStyle = batch%2 ? '#fff7da32' : '#3a151719';
      c.lineWidth = .68 + (batch%4)*.35;
      c.beginPath();
      for (let i=0; i<w*h*pile/63; i++) {
        const x=random()*w, y=random()*h;
        const dx=(x/w-.5)*6+random()*4-2;
        const dy=1+random()*4;
        c.moveTo(x,y);
        c.quadraticCurveTo(x+dx*.28,y+dy*.75,x+dx,y+dy);
      }
      c.stroke();
    }
    return ctx => ctx.drawImage(canvas,left,top);
  }

  // A soft tufted edge, with the main fleece cushion hiding the tuft roots.
  function fleece(c,x,y,w,h,tilt=0) {
    c.save();
    c.translate(x,y); c.rotate(tilt);
    const n = Math.round((w+h)/3.8);
    for (let i=0; i<n; i++) {
      const a = i*tau/n;
      const r = 6 + 2*Math.sin(i*4.2);
      oval(c,(w-4)*Math.cos(a),(h-4)*Math.sin(a),r+2,r,
        Math.sin(a)>.2 ? '#ddbc97' : '#fff9e8');
    }
    puff(c,0,0,w,h,white);
    c.restore();
  }

  function flake(c,x,y,r,color) {
    c.save();
    c.translate(x,y); c.scale(r/20,r/20);
    for (let i=0; i<6; i++) {
      stitch(c,'M0 0V-19 M-5 -14L0 -9L5 -14',color,2.7);
      c.rotate(tau/6);
    }
    c.restore();
  }

  function boot(c) {
    puff(c,84,654,68,76,red);
    puff(c,87,706,66,58,leather);
    fleece(c,86,676,70,25,.08);
    seam(c,'M29 677Q84 696 144 685','#fcf5dc','#af896777');
    // Rounded toes and piping on the soft sole.
    puff(c,95,751,87,39,['#72534a','#392733','#181322'],.015);
    puff(c,93,734,86,47,leather,.035);
    seam(c,'M17 747C48 773 141 777 171 751','#b39983','#160f18');
    stitch(c,'M46 712Q69 704 83 707','#e2c9ac50',4);
    puff(c,96,704,11,10,gold);
    oval(c,96,706,2.8,2.8,'#76401e');
  }

  function coat(c) {
    // The soft lower edge stays over the boot shafts as the torso pivots.
    puff(c,0,555,159,118,['#f3423d','#bb162b','#641628']);
    fleece(c,0,630,162,45);
    puff(c,0,526,164,132,red);
    const hem = 'M-153 599Q-107 668 0 658Q111 667 153 599';
    stitch(c,hem,'#e6c3a5',22);
    stitch(c,hem,'#fff2da',17);
    for (const side of [-1,1]) {
      c.save(); c.scale(side,1);
      seam(c,'M108 478Q169 556 118 617','#ff9485','#741d2f');
      // Gold piping and a small embroidered motif on each pocket.
      fill(c,'M75 526L135 509Q159 557 116 568Q84 574 75 526','#9d122977');
      stitch(c,'M74 526L136 509','#ffc674',5);
      flake(c,110,543,12,'#ffe8bd');
      c.restore();
    }
    fleece(c,0,533,21,116);
    for (const y of [496,535]) {
      puff(c,1,y+3,14,14,['#944c38','#73422c','#573024']);
      puff(c,0,y,13,13,gold);
      oval(c,-3,y-4,4,2.4,'#fffce5',-.4);
    }
    fill(c,'M-164 549Q0 584 164 549L148 597Q0 633 -148 597Z',
      gradient(c,-160,0,160,0,'#151122','#443544','#292034','#171628'));
    seam(c,'M-153 559Q0 591 153 559M-141 593Q0 625 141 593','#b29a84','#110b19');
    for (const x of [67,89]) oval(c,x,586-(x-67)/6,4,4,'#110c19');
    const buckle = new Path2D();
    buckle.roundRect(-37,564,74,51,9);
    stitch(c,buckle,'#8b4c28',15);
    stitch(c,buckle,gradient(c,0,555,0,617,'#fff6a3','#ef9a2d','#ffe988'),10);
    stitch(c,'M0 590H36','#ffcb56',7);
    stitch(c,'M-28 562H-4','#fffee3',3);
  }

  function upper(c) {
    puff(c,37,0,84,49,red);
    seam(c,'M5 -33Q39 -46 81 -31','#ff9f8e');
  }

  // Local -Y is distal for the lower sleeve, anchored at the elbow.
  function sleeve(c) {
    puff(c,0,-23,43,64,red);
    seam(c,'M-34 -43Q-43 -12 -29 11','#ffa387');
    fleece(c,0,-47,49,23);
    seam(c,'M-40 -47Q-2 -33 40 -47','#fff7e5','#c49875');
  }

  // Rounded, lightly padded five-point star with a contrasting sewn border.
  function starShape(r) {
    const p = new Path2D();
    const v = Array.from({length:10},(_,i) => {
      const a = i*tau/10 - Math.PI/2;
      const size = i%2 ? r*.56 : r;
      return [size*Math.cos(a),size*Math.sin(a)];
    });
    for (let i=0; i<10; i++) {
      const [x,y]=v[i], [u,j]=v[(i+1)%10], [a,b]=v[(i+9)%10];
      const round = i%2 ? .12 : .23;
      const start = [x+(a-x)*round,y+(b-y)*round];
      if (i) p.lineTo(...start);
      else p.moveTo(...start);
      p.quadraticCurveTo(x,y,x+(u-x)*round,y+(j-y)*round);
    }
    p.closePath();
    return p;
  }

  const starHeight = 111;
  function wand(c) {
    const rod = new Path2D();
    rod.roundRect(-10,-96,20,132,10);
    fill(c,rod,gradient(c,-10,0,10,0,'#9c5c24','#fff49a','#d6852e'));
    c.save(); c.clip(rod);
    for (let y=-88; y<50; y+=19) stitch(c,'M-12 '+y+'l24 11','#c92b32',8);
    c.restore();
    c.save();
    c.translate(0,-starHeight);
    const star = starShape(58);
    c.save(); c.translate(0,4); fill(c,star,'#a95f26'); c.restore();
    const light = c.createRadialGradient(-7,-14,0,0,0,55);
    light.addColorStop(0,'#fff9b1'); light.addColorStop(.61,'#ffca3f'); light.addColorStop(1,'#ee8b1e');
    fill(c,star,light);
    stitch(c,star,'#ffda57',2.5);
    seam(c,starShape(49),'#fff6bd','#a8531a66');
    fill(c,'M0 -26 Q2 -3 22 0 Q2 2 0 25 Q-2 2 -22 0 Q-2 -3 0 -26','#fff9c2');
    oval(c,-13,-13,3,3,'#fffde5');
    c.restore();
    // Mitten grips the striped handle, with thumb and knuckle seams in front.
    puff(c,0,0,43,42,green,.23);
    seam(c,'M-18 -32Q2 -39 26 -22','#8fd7af','#034638');
    puff(c,-26,-8,20,28,green,-.68);
    stitch(c,'M13 -14Q19 -8 30 -9M10 0Q18 6 28 5','#06463eaa',2.8);
    flake(c,0,12,15,'#fff4ca');
  }

  function cap(c) {
    // Fold over the crown into a drooping tip, with a dark velvet underside.
    fill(c,'M-154 195C-149 92 -80 33 42 33C129 32 178 61 176 149L118 172L-10 202Z',
      gradient(c,-110,40,125,161,'#b5132e','#f53e43','#b1132f','#73132b'));
    fill(c,'M88 56Q148 76 149 140L128 168L78 114Z','#701733');
    fill(c,'M-151 174Q-130 62 -30 52Q68 44 100 85Q128 121 144 181L-151 193Z',
      gradient(c,-141,140,132,84,'#981328','#e82636','#f44244','#ad112d'));
    seam(c,'M-115 140C-75 31 100 13 151 103','#ff8872','#821829');
    stitch(c,'M78 88Q101 100 109 132M90 75Q119 91 124 113','#84122a77',6);
    flake(c,-47,106,26,'#ffe6ad');
    flake(c,8,91,12,'#fff1c8');
    flake(c,-98,130,10,'#ffe4a9');
    // Sloped brim follows the shape of the brow.
    fill(c,'M-170 220Q-201 151 -140 141Q-15 122 133 153Q191 165 170 232Q162 252 123 244Q-12 217 -136 235Q-164 238 -170 220Z',
      gradient(c,0,137,-8,238,'#d9b99c','#fffef5','#fff5e2','#d3aa8a'));
    for (let i=0;i<30;i++) {
      const x = i*10-146;
      const y = 134 + (x+32)*(x+32)*.00073;
      oval(c,x,y+5,7,6+(i%4),'#e5c8ab',.1);
    }
    seam(c,'M-153 214Q-17 185 149 226','#fff9ec','#caa17c85');
    // Holly appliqué.
    c.save(); c.translate(-102,184); c.rotate(-.22);
    for (const s of [-1,1]) {
      c.save(); c.scale(s,1);
      fill(c,'M0 4Q17 0 10 -15Q27 -12 31 -24Q31 -10 44 -7Q27 -3 29 9Q12 3 0 9',
        gradient(c,20,-24,8,8,'#3caa76','#075140'));
      stitch(c,'M3 5Q20 -2 28 -14','#82c99a',2);
      c.restore();
    }
    for (const [x,y] of [[-8,4],[8,6],[1,-7]]) puff(c,x,y,10,10,red);
    c.restore();
    fleece(c,165,143,43,45);
    for (let i=0; i<24; i++) {
      const a=i*tau/24;
      oval(c,165+40*Math.cos(a),143+42*Math.sin(a),6,4,
        Math.sin(a)>.4 ? '#e3c3a0' : '#fff9ec',a);
    }
  }

  function head(c) {
    for (const s of [-1,1]) {
      puff(c,s*148,299,32,39,['#ffc1a1','#f19073','#af493f']);
      puff(c,s*153,303,15,21,['#df7559','#fb9679','#ffc49f']);
      fleece(c,s*138,274,31,67,s*.09);
    }
    puff(c,0,286,148,119,['#ffe0b9','#ffb182','#bb574f']);
    oval(c,0,241,132,23,'#8f432223',.038);
    for (const s of [-1,1]) {
      c.save(); c.scale(s,1);
      const blush = c.createRadialGradient(96,313,0,96,313,38);
      blush.addColorStop(0,'#f34b49dd'); blush.addColorStop(1,'#f34b4900');
      oval(c,96,313,39,27,blush);
      // Embroidered black eyes with curved satin stitches and two glints.
      oval(c,64,282,17,21,'#7f3a34');
      puff(c,64,280,16,20,['#51414d','#2f1a24','#170f1b']);
      for (let i=-2;i<=2;i++) {
        stitch(c,'M52 '+(277+i*5)+'q12 6 24 3','#c7b5b025',1.7);
      }
      oval(c,58,272,5.3,5.8,'#fffce9');
      oval(c,70,286,2.6,2.6,'#fffcea');
      stitch(c,'M44 248Q64 233 82 247','#aa573c77',13);
      stitch(c,'M44 245Q64 230 82 244','#fff8e7',12);
      oval(c,103,308,4,2.5,'#ffe9c380');
      oval(c,113,313,2.4,2.4,'#ffe9c380');
      c.restore();
    }
    // A continuous fleece beard with scalloped curls around the perimeter.
    const tufts = [[140,342,33,40],[132,376,34,42],[101,412,39,41],
      [62,441,42,36],[22,454,35,34]];
    for (const s of [-1,1]) {
      for (const [x,y,w,h] of tufts) puff(c,x*s,y,w,h,cream,s*.15);
    }
    puff(c,0,374,150,104,white);
    puff(c,0,414,96,67,white);
    for (const s of [-1,1]) {
      c.save(); c.scale(s,1);
      stitch(c,'M26 455Q66 444 82 419M103 417Q128 398 128 379','#d6b19166',4);
      stitch(c,'M26 451Q66 440 82 415M103 413Q128 394 128 375','#fffdf1',5);
      c.restore();
    }
    cap(c);
  }

  function whiskers(c) {
    for (const s of [-1,1]) {
      c.save(); c.scale(s,1);
      const d='M-3 352C20 309 54 328 79 341Q108 356 128 331Q121 377 75 380Q23 384 -3 352Z';
      c.save(); c.translate(0,6); fill(c,d,'#916a4c55'); c.restore();
      fill(c,d,gradient(c,0,326,0,382,'#e6caae','#fffef4','#fff4df','#c7a182'));
      stitch(c,'M17 345Q32 350 51 356Q84 369 102 357','#fffdf5',4);
      c.restore();
    }
    oval(c,0,341,37,20,'#a5543955');
    puff(c,0,329,36,26,['#ffcf9e','#fb8668','#b84542']);
    oval(c,-11,319,9,4,'#ffe4b9ab',-.2);
  }

  function sing(c,energy) {
    const wide=28-6*energy, depth=13+31*energy;
    c.save(); c.translate(0,369); c.scale(wide,depth);
    const mouth = new Path2D('M-1 -0.24Q0 0.13 1 -0.24C.8 1.4 -.8 1.4 -1 -0.24Z');
    fill(c,mouth,'#53212e');
    c.clip(mouth);
    oval(c,0,.92,.88,.46,'#e45b68');
    oval(c,-.25,.68,.35,.15,'#ff9a92');
    c.restore();
  }

  function glow(c,level) {
    c.save(); c.translate(0,-starHeight);
    const radius = 70 + 33*level;
    const g = c.createRadialGradient(0,0,0,0,0,radius);
    g.addColorStop(0,'#fffde8'); g.addColorStop(.22,'#fff3a9e8');
    g.addColorStop(.53,'#ffb52b72'); g.addColorStop(1,'#ff9d0b00');
    c.globalAlpha *= .56 + .42*level;
    oval(c,0,0,radius,radius,g);
    fill(c,starShape(44),level>.6 ? '#fffadb96' : '#ffdd6680');
    oval(c,0,0,5+7*level,5+7*level,'#fffef4');
    c.restore();
  }

  function sprites() {
    return {
      boot:layer(0,572,190,226,boot),
      coat:layer(-175,386,350,298,coat),
      upper:layer(-50,-54,178,108,upper),
      sleeve:layer(-57,-92,114,141,sleeve),
      wand:layer(-62,-175,124,224,wand,.78),
      head:layer(-188,22,405,472,head),
      whiskers:layer(-133,299,266,93,whiskers)
    };
  }

  // Mirrored shoulder and elbow chains. The wrist counters elbow rotation so
  // each light stays upright while following its mitten through the arc.
  function arm(c,side,swing,rotation,light,level) {
    c.save(); c.scale(side,1); c.translate(110,463);
    const shoulder = .27 - .32*swing;
    const elbow = .64 - .44*swing;
    c.rotate(shoulder);
    pieces.upper(c);
    c.translate(77,0);
    c.rotate(elbow-shoulder);
    pieces.sleeve(c);
    c.translate(0,-79);
    c.rotate(.14+.065*swing-elbow-side*rotation);
    pieces.wand(c);
    if (light) glow(c,level);
    c.restore();
  }

  function draw(c,seconds=0,rotation=0,energy=0,lights=false,wave=false,rpm=30) {
    if (!pieces) pieces=sprites();
    const phase = seconds*rpm*tau/60;
    const voice = Math.min(1,Math.max(0,energy));
    const swing = wave ? Math.sin(phase) : 0;
    const nod = wave ? Math.sin(phase*2)*.025 : 0;
    c.save();
    for (const side of [-1,1]) {
      c.save(); c.translate(360,0); c.scale(side,1); pieces.boot(c); c.restore();
    }
    c.translate(360,587); c.rotate(rotation); c.translate(0,-587);
    pieces.coat(c);
    // Counter-rotation and a short axial dip soften the neck at reversals.
    c.save();
    c.translate(0,400+nod*164+voice*2);
    c.rotate(-rotation*.38+nod);
    c.scale(1,1+nod*.5);
    c.translate(0,-400);
    pieces.head(c);
    sing(c,voice);
    pieces.whiskers(c);
    c.restore();
    for (const side of [-1,1]) {
      const level = .33 + .25*side*Math.sin(phase*2) + .42*voice;
      arm(c,side,side*swing,rotation,lights,level);
    }
    c.restore();
  }

  function front(canvas) {
    canvas.width = 720;
    canvas.height = 820;
    draw(canvas.getContext('2d'),0,0,0,false,false);
  }

  globalThis.HolidayToy=Object.freeze({draw,front});
})();
