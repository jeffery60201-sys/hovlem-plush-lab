// SPDX-License-Identifier: MIT
// Maple uses four separate photographed-style plush parts. All joints rotate
// about fixed bearings. The artist's 1254-square atlas is in maple-art.js.
(function () {
  'use strict';
  const tau = Math.PI*2;
  const art = new Image();
  art.src = globalThis.MapleArt;
  const ready = art.decode();
  const studio = new Map();
  const parts = [[0,0,631,619],[636,0,618,619],[0,624,610,630],[646,624,608,630]];
  function part(c,id,anchorX,anchorY,scale) {
    const [x,y,w,h]=parts[id];
    c.drawImage(art,x,y,w,h,(x-anchorX)*scale,(y-anchorY)*scale,w*scale,h*scale);
  }
  function halo(c,x,y,w,h,color,strength) {
    c.save();
    c.translate(x,y);
    c.scale(w,h);
    const g=c.createRadialGradient(0,0,.01,0,0,1);
    g.addColorStop(0,'rgba('+color+','+strength+')');
    g.addColorStop(.45,'rgba('+color+','+strength*.43+')');
    g.addColorStop(1,'rgba('+color+',0)');
    c.fillStyle=g; c.fillRect(-1,-1,2,2); c.restore();
  }
  function lamp(c,x,y,r,a) {
    c.save();
    c.globalCompositeOperation='screen';
    halo(c,x,y,r*2.3,r*2.3,'255,157,29',a*.56);
    halo(c,x-4,y-8,r*.95,r*.94,'255,231,126',a*.88);
    c.restore();
  }
  function arm(c,side,phase,swing,lights,energy,still) {
    const left=side<0, ax=left?394:837, ay=735;
    const step = Math.sin(phase-.16)*side;
    const lift = swing ? .42*step-.048*Math.sin(2*phase-.32) : 0;
    const tilt = -side*(.33+lift);
    c.save();
    c.translate(132*side,-62);
    c.rotate(tilt);
    if(!still) halo(c,-side*12,70,63,110,'40,14,2',.32);
    part(c,left?2:3,ax,ay,.422);
    if(lights) {
      const brightness=.21+.55*(1+step)/2+.24*energy;
      lamp(c,((left?306:946)-ax)*.422,(1154-ay)*.422,33,brightness);
    }
    c.restore();
  }
  function draw(c,seconds,rotation,energy,lights,wave,rpm,still=false) {
    const phase=seconds*rpm*tau/60;
    // One main bearing at the waist. The head lags the shoulders at reversal.
    const tilt=rotation*.50;
    const nod=wave ? (1-Math.cos(phase*2))*.5 : 0;
    c.save();
    c.imageSmoothingEnabled=true;
    c.imageSmoothingQuality='high';
    c.translate(360,587);
    c.save();
    c.rotate(tilt*.32);
    part(c,1,940,286,.633);
    c.restore();
    c.rotate(tilt);
    c.save();
    c.translate(0,-135+6*nod+energy*2);
    c.rotate(rotation*.50-(wave ? .045*Math.sin(phase-.24):0));
    if(!still) halo(c,0,25,155,55,'36,8,0',.49);
    part(c,0,320,563,.785);
    if(lights) {
      const pulse=(1+Math.cos(phase*2))*.5;
      const mix=.24+.42*pulse+.34*energy;
      c.save();
      c.globalCompositeOperation='screen';
      const y=(429-563)*.785;
      halo(c,4,y,90,75,'255,24,8',mix*.77);
      halo(c,-3,y-5,40,30,'255,97,35',mix*.79);
      halo(c,-11,y-13,16,12,'255,222,173',mix*.55);
      c.restore();
    }
    c.restore();
    for (const side of [-1,1]) arm(c,side,phase,wave,lights,energy,still);
    c.restore();
  }
  function front(canvas) {
    canvas.width=720;
    canvas.height=820;
    draw(canvas.getContext('2d'),0,0,0,false,false,30,true);
  }

  // Bake the backdrop once per camera. The studio is deliberately excluded
  // from segmentation, cutting geometry and the clearance calculation.
  function backdrop(w,h) {
    const key=w+'x'+h;
    if(studio.has(key)) return studio.get(key);
    const b=document.createElement('canvas');
    b.width=w; b.height=h;
    const c=b.getContext('2d');
    let seed=592;
    const rnd=()=>((seed=seed*16807%2147483647)/2147483647);
    const bg=c.createLinearGradient(0,0,0,h);
    bg.addColorStop(0,'#0c2a27');
    bg.addColorStop(.46,'#295245');
    bg.addColorStop(.78,'#65745f');
    bg.addColorStop(1,'#c4a375');
    c.fillStyle=bg;c.fillRect(0,0,w,h);
    halo(c,w*.49,h*.50,w*.5,h*.69,'245,214,138',.45);
    for(let j=0;j<60;j++) {
      const side=j%2?1:-1;
      const x=w*(.5+side*(.26+rnd()*.27)), y=h*rnd()*.93;
      halo(c,x,y,30+rnd()*100,35+rnd()*110,'0,27,20',.56);
    }
    // Warm defocused bulbs on branches, darkest immediately behind the face.
    for(let j=0;j<103;j++) {
      const x=w*rnd(), y=h*rnd()*.85, r=(.004+rnd()**2*.028)*h;
      if(Math.abs(x-w/2)<h*.37 && y>.16*h) continue;
      const a=.16+.53*rnd(), tint=j%6?'255,194,96':'255,102,50';
      halo(c,x,y,r*3.3,r*3.3,tint,a*.58);
      const g=c.createRadialGradient(x,y,r*.3,x,y,r*1.02);
      g.addColorStop(0,'rgba(255,226,155,'+a+')');
      g.addColorStop(.67,'rgba('+tint+','+a*.79+')');
      g.addColorStop(1,'rgba('+tint+',0)');
      c.fillStyle=g;c.fillRect(x-r*1.1,y-r*1.1,r*2.2,r*2.2);
    }
    const floor=c.createLinearGradient(0,h*.77,0,h);
    floor.addColorStop(0,'rgba(243,215,168,0)');
    floor.addColorStop(.37,'#e7d6bb');
    floor.addColorStop(.62,'#fff5e0');
    floor.addColorStop(1,'#e7d7bd');
    c.fillStyle=floor;c.fillRect(0,h*.77,w,h*.23);
    for(let j=0;j<w*10;j++) {
      c.fillStyle=j%2?'#fffefa66':'#ae8a5c18';
      c.fillRect(w*rnd(),h*(.87+.13*rnd()),2*rnd()+1,1);
    }
    halo(c,w*.5,h*.917,h*.385,h*.057,'48,22,11',.56);
    for (const side of [-1,1]) halo(c,w*.5+side*h*.125,h*.924,h*.16,h*.022,'40,15,7',.49);
    studio.set(key,b);
    return b;
  }
  function scene(c,x,y,w,h,time,k,config,product=false) {
    c.save();
    c.translate(x,y);
    c.beginPath(); c.roundRect(0,0,w,h,product?0:22); c.clip();
    c.drawImage(backdrop(w,h),0,0);
    if(config.lights) {
      for(let i=0;i<14;i++) {
        const x=w*(.5+(i%2 ? 1:-1)*(.32+.14*Math.cos(8*i)));
        const y=(.41+.36*Math.cos(32*i))*h;
        const a=.27+.2*Math.sin(2.7*time+i*8);
        halo(c,x,y,h*.027,h*.027,'255,202,119',a);
      }
    }
    const zoom=h/844;
    c.translate(w/2-360*zoom,-h*.01);
    c.scale(zoom,zoom);
    draw(c,time,k.rotation,config.energy||0,config.lights,config.wave,config.rpm);
    c.restore();
  }
  globalThis.Maple=Object.freeze({ready,front,draw,scene});
})();
