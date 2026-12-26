// SPDX-License-Identifier: MIT
// Interactive toy sound effects. Mono, generated locally, no samples or network.
(function () {
  'use strict';
  const rate = 24000, duration = 6, tau = Math.PI*2;
  function effects(rpm=30) {
    const pcm = new Float32Array(rate*duration);
    let seed=127;
    const noise=()=>((seed=seed*16807%2147483647)/1073741823.5-1);
    function mix(time,length,fn) {
      const first=Math.round(time*rate);
      for(let i=0;i<length*rate && i+first<pcm.length;i++) {
        pcm[first+i]+=fn(i/rate,i/(length*rate));
      }
    }
    function bell(at,level) {
      for(let n=0;n<4;n++) {
        const f=1860+noise()*610;
        const pan=level*(.8+noise()*.18);
        mix(at+n*.022,.55,(s)=>pan*Math.min(s*1700,1)*
          (Math.sin(tau*f*s)*Math.exp(-s*11)+.48*Math.sin(tau*1.49*f*s)*Math.exp(-s*16)+
          .4*Math.sin(tau*2.38*f*s)*Math.exp(-s*28)+noise()*.32*Math.exp(-s*64)));
      }
    }
    function chuckle(at,length,pitch,volume) {
      // A pulse train passes through three moving formants and a breath onset.
      let phase=0, a=0, b=0, c=0, d=0, e=0, f=0;
      const res=(hz,width,x,y,z)=>{
        const r=Math.exp(-Math.PI*width/rate);
        return (1-r)*x+2*r*Math.cos(tau*hz/rate)*y-r*r*z;
      };
      mix(at,length,(s,u)=>{
        const smile=Math.sin(Math.PI*Math.pow(u,.78));
        const freq=pitch*(.91+.28*smile-.16*u+.01*noise()+.012*Math.sin(32*s));
        phase=(phase+freq/rate)%1;
        const voice=phase<.58? Math.sin(tau*phase/.58) : 0;
        const air=noise()*(.42*Math.exp(-u*14)+.024);
        const pulse=voice*Math.min(1,Math.max(0,(u-.095)*10))+air;
        const v1=res(410+156*smile-120*u,100,pulse,a,b);b=a;a=v1;
        const v2=res(826+110*smile-105*u,122,pulse,c,d);d=c;c=v2;
        const v3=res(2490,165,pulse,e,f);f=e;e=v3;
        return volume*(v1+.81*v2+.53*v3)*Math.min(1,u*20)*Math.pow(1-u,.66);
      });
    }
    // Physical cues follow the wheel rather than a fixed melody.
    mix(.014,.07,(s)=>.32*(Math.sin(990*s)+noise())*Math.exp(-s*65));
    const beat=30/Math.max(5,Math.min(90,rpm));
    for(let t=.06;t<5.48;t+=beat) {
      bell(t,.087);
      bell(t+.115,.049);
    }
    chuckle(.31,.46,148,.21);
    chuckle(.86,.45,138,.23);
    chuckle(1.39,.65,124,.25);
    // Sliding spring, a short puff, then a second burst of laughter.
    for (const at of [2.13,2.61]) {
      mix(at,.42,(s,u)=>.16*Math.sin(tau*(s*460+68*s*Math.sin(10*s)))*
        Math.sin(Math.PI*u)*Math.exp(-3*u));
      bell(at+.24,.093);
    }
    chuckle(3.16,.46,146,.21);
    chuckle(3.68,.46,155,.20);
    chuckle(4.23,.65,123,.25);
    bell(5.03,.135); bell(5.27,.11); bell(5.43,.12);
    let peak=.001;
    for (let i=0;i<pcm.length;i++) {
      pcm[i]=Math.tanh(pcm[i]*1.38)*Math.min(1,(pcm.length-1-i)/1200);
      peak=Math.max(peak,Math.abs(pcm[i]));
    }
    for (let i=0;i<pcm.length;i++) pcm[i]*=.8/peak;
    return pcm;
  }
  // Compute an envelope up front so drawing and recording use one clock.
  function envelope(buffer) {
    const step=Math.round(buffer.sampleRate/60);
    const levels=new Float32Array(duration*60);
    for(let ch=0;ch<buffer.numberOfChannels;ch++) {
      const data=buffer.getChannelData(ch);
      for(let i=0;i<levels.length;i++) {
        let sum=0;
        for(let j=i*step;j<Math.min(data.length,(i+1)*step);j++) sum+=data[j]*data[j];
        levels[i]=Math.max(levels[i],Math.sqrt(sum/step));
      }
    }
    const peak=Math.max(.003,...levels);
    for(let i=0;i<levels.length;i++) levels[i]=Math.min(1,levels[i]*1.7/peak);
    return time=>{
      const i=Math.floor(time*60);
      return i>=0 && i<levels.length ?
        (levels[i]*2+(levels[i-1]||0)+(levels[i+1]||0))*.25 : 0;
    };
  }
  const api={rate,duration,effects,envelope};
  if (typeof module!=='undefined' && module.exports) module.exports=api;
  else globalThis.ToyAudio=api;
})();
