// SPDX-License-Identifier: MIT
// Original front-view plush drawing. The exact same tracing path is used for photos.
globalThis.drawPip = function drawPip(canvas) {
  canvas.width = 720;
  canvas.height = 820;
  const c = canvas.getContext('2d');
  let seed = 157;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  function ellipse(x,y,w,h,fill,tilt=0) {
    c.beginPath();
    c.ellipse(x,y,w,h,tilt,0,Math.PI*2);
    c.fillStyle = fill;
    c.fill();
  }
  function bead(x,y,r) {
    ellipse(x,y+2,r+3,r+3,'#5d3522');
    ellipse(x,y,r,r,'#251f1b');
    ellipse(x-r*.3,y-r*.35,r*.24,r*.21,'#fff9e8');
    ellipse(x+r*.32,y+r*.36,r*.12,r*.09,'#ab7860');
  }
  function puff(x,y,w,h,tilt=0,colors=['#efb77a','#c07846','#794127']) {
    c.save();
    c.translate(x,y);
    c.rotate(tilt);
    c.scale(w,h);
    const g = c.createRadialGradient(-.32,-.44,.05,0,0,1.02);
    g.addColorStop(0,colors[0]); g.addColorStop(.7,colors[1]); g.addColorStop(1,colors[2]);
    ellipse(0,0,1,1,g);
    c.restore();
  }
  function seam(d,color,width,dash=[]) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.lineCap = 'round';
    c.setLineDash(dash);
    c.stroke(new Path2D(d));
    c.setLineDash([]);
  }
  const cream = ['#fff8da','#ffe1ad','#c39061'];
  const rose = ['#ffd6ac','#da8d69','#9a5037'];
  const moss = ['#659788','#2f7165','#124339'];
  puff(360,551,191,219);
  puff(360,589,130,149,0,cream);
  puff(184,496,77,136,.42);
  puff(536,496,77,136,-.42);
  for (const side of [-1,1]) {
    const x = 360 + side*123;
    puff(x,679,103,106,side*.21);
    puff(x,685,70,73,0,cream);
    ellipse(x,702,37,28,'#ce8964');
    for (let k=-1;k<=1;k++) ellipse(x+32*k,651+7*k*k,11,15,'#cc8864',k*.37);
  }
  puff(467,488,51,105,-.40,moss);
  seam('M464 536L536 507M470 552L542 523','#eac48a',7);
  puff(360,414,180,65,0,moss);
  seam('M207 433Q340 486 513 438','#dda975',5,[5,10]);
  for(const side of [-1,1]) {
    const x=360+side*170;
    puff(x,133,98,95);
    puff(x,134,62,61,0,rose);
  }
  puff(360,264,240,182);
  seam('M360 91Q346 169 360 202','#ae623b88',4,[5,8]);
  seam('M360 91Q346 169 360 202','#ffe6b170',1.5,[5,8]);
  for(const side of [-1,1]) {
    ellipse(360+side*150,312,37,20,'#d56d4c88',side*-.1);
    bead(360+side*95,259,19);
  }
  puff(360,338,101,70,0,cream);
  seam('M360 320V351Q340 377 316 351M360 351Q382 377 404 351','#4f2b21',7);
  puff(360,317,35,23,0,['#774634','#43271e','#281515']);
  ellipse(350,310,10,4,'#dfad8d');
  // Small short piles produce a deterministic fabric nap at any preview zoom.
  c.globalCompositeOperation = 'source-atop';
  for (let i=0;i<82000;i++) {
    const x=random()*720, y=random()*820;
    c.beginPath();
    c.moveTo(x,y);
    c.lineTo(x + (x-360)/115 + random()*3-1.5,y+2+random()*4);
    c.lineWidth = .55+random()*1.65;
    c.strokeStyle = random()>.52 ? 'rgba(255,239,202,.18)' : 'rgba(70,27,14,.12)';
    c.stroke();
  }
  c.globalCompositeOperation='source-over';
};
