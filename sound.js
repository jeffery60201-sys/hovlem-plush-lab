// SPDX-License-Identifier: MIT
// "Juniper Lights" — original instrumental for the six-second toy cycle.
// Render one mono buffer locally for both Web Audio playback and video capture.
(function () {
  'use strict';
  const rate = 24000, duration = 6, tau = 2 * Math.PI;
  const beat = 60 / 120;
  const hz = key => 440 * 2 ** ((key - 69) / 12);

  // F major, three bars of 4/4. Each row gives beat, MIDI key, accent.
  // The two phrases answer each other across the bar line. An upward glock
  // flourish continues over the long final note, leaving space for its decay.
  const melody = [
    [0,81,1], [.74,77,.70], [1,74,.90], [1.54,79,.73],
    [2,81,.98], [2.55,84,.87], [3.24,81,.69], [3.54,84,.76],
    [4,86,1], [4.75,82,.69], [5,79,.85], [5.54,77,.68],
    [6,81,.98], [6.75,76,.71], [7,77,.90], [7.54,74,.70],
    [8,79,.94], [8.54,82,.85], [9,79,.90], [9.54,76,.77], [10,77,1.04]
  ];
  const sparkle = [
    [0,81,.8], [1.55,79,.45], [2.55,84,.78], [3,88,.39],
    [4,86,.86], [5.54,77,.53], [6,81,.65], [7.54,74,.48],
    [8.54,82,.76], [9.54,76,.54], [10,77,.80], [10.23,81,.62],
    [10.46,84,.59], [10.7,89,.58]
  ];
  // Entry beat, bass, alternate bass, plucked voicing, beats to next change.
  const chords = [
    [0,41,48,[57,60,62,67],2],   // F6/9
    [2,45,48,[53,60,64,69],2],   // Fmaj7/A
    [4,46,41,[53,57,62,65],2],   // Bbmaj7
    [6,38,45,[53,60,64,69],2],   // Dm9
    [8,43,50,[53,58,62,69],1],   // Gm9
    [9,36,43,[52,58,62,67],1],   // C9
    [10,41,48,[53,57,60,62,67],2]
  ];

  function effects(rpm=30) {
    const pcm = new Float32Array(rate * duration);
    const speed = Number.isFinite(Number(rpm)) ? Math.max(5,Math.min(90,Number(rpm))) : 30;
    let seed = 413;
    const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;

    // Damped partial with a short felt attack. The oscillator recurrence keeps
    // long tails cheap. A tiny linear release at the end avoids cutoff clicks.
    function tone(at,freq,amp,decay,attack=.003) {
      if (freq > rate * .45) return;
      const first = Math.round(at * rate);
      const count = Math.min(Math.ceil(decay * 6.5 * rate),pcm.length-first);
      const fade = Math.min(360,Math.floor(count/3));
      const omega = tau * freq / rate, a = 2 * Math.cos(omega);
      const step = Math.exp(-1/(decay*rate));
      const ramp = 1/(attack*rate);
      let prev = -Math.sin(omega), current = 0;
      for (let i=0;i<count;i++) {
        pcm[first+i] += amp * current * Math.min(1,i*ramp,(count-i)/fade);
        const next = a*current-prev;
        prev = current;
        current = next;
        amp *= step;
      }
    }

    function brush(at,amp,decay) {
      const first = Math.round(at*rate);
      const n = Math.min(Math.ceil(decay*rate*6),pcm.length-first);
      const step = Math.exp(-1/(decay*rate));
      let previous = 0, smooth = 0;
      for (let i=0;i<n;i++) {
        const sample = random()*2-1;
        smooth = .47*smooth + .53*(sample-previous);
        pcm[first+i] += amp*smooth*Math.min(1,i/24);
        previous = sample;
        amp *= step;
      }
    }

    for (const [b,key,v] of melody) {
      const t = b*beat, f = hz(key), tail = b===10 ? .34 : b%1===0 ? .17 : .115;
      tone(t,f,.160*v,tail,.004);
      tone(t+.001,f*.5,.095*v,tail*1.13,.006);
      tone(t,f*2.006,.039*v,tail*.57);
      tone(t,f*2.78,.016*v,.038,.0015);
      tone(t+.009,f*1.003,.028*v,tail*1.18,.012);
    }
    for (const [b,key,v] of sparkle) {
      const t=b*beat+.008, f=hz(key);
      tone(t,f*1.001,.082*v,.28);
      tone(t,f*2.003,.046*v,.155,.002);
      tone(t,f*3.96,.016*v,.064,.001);
      tone(t,f*5.41,.010*v,.033,.001);
    }
    function pluck(at,f,level,decay) {
      tone(at,f,level,decay,.005);
      tone(at,f*2.001,level*.38,decay*.63);
      tone(at,f*3.005,level*.19,decay*.39);
      tone(at,f*4.01,level*.08,decay*.28);
    }
    for (const [b,root,alternate,voicing,length] of chords) {
      const final=b===10;
      const t=b*beat;
      pluck(t,hz(root),.178,final ? .30 : .15);
      if (length===2 && !final) pluck(t+beat,hz(alternate),.13,.115);
      voicing.forEach((note,i)=>{
        const f=hz(note), start=t+.007*i;
        // Soft resonant bed under a lightly staggered offbeat string section.
        tone(start,f,.028,final ? .37 : .19*length,.044);
        tone(start+.014,f*.997,.013,final ? .31 : .16*length,.060);
        if (final) pluck(start,f,.078,.20);
        else for(let j=0;j<length;j++) pluck(start+(j+.54)*beat,f,.065,.077);
      });
    }
    // Quiet wood taps on the backbeat, with a brushed snare and felt kick.
    for (let b=0;b<=10;b++) {
      const t=b*beat;
      if (b%2===0) {
        tone(t,72,.125,.055);
        tone(t,145,.048,.022);
      } else {
        tone(t,462,.036,.034);
        tone(t,696,.017,.023);
        brush(t,.064,.044);
      }
    }

    // Small collisions inside several metal bells. The musical pulse stays
    // fixed. A second, softer set follows the two strokes of each crank turn.
    function sleigh(at,accent) {
      for (let i=0;i<4;i++) {
        const t=at+i*.018+random()*.007;
        const f=1650+random()*1300;
        const v=accent*(1.07+random()*.36);
        tone(t,f,.013*v,.054,.001);
        tone(t,f*1.486,.012*v,.066,.001);
        tone(t,f*2.315,.007*v,.033,.001);
        brush(t,.038*v,.024);
      }
    }
    for(let b=0;b<11;b++) {
      sleigh(b*beat,b%2===0 ? .74 : .51);
      if (b<10) sleigh((b+.54)*beat,.94);
    }
    for(let t=.060;t<5.48;t+=30/speed) sleigh(t,.66);

    // Short, dark room reflections. Each tap is low-passed independently.
    for (const [delay,gain] of [[.019,.12],[.037,.095],[.071,.072],[.113,.057],[.179,.039]]) {
      let filtered=0;
      const lag=Math.round(delay*rate);
      for(let i=lag;i<pcm.length;i++) {
        filtered += .51*(pcm[i-lag]-filtered);
        pcm[i] += gain*filtered;
      }
    }
    // Use the same gain for all speeds so changing RPM only changes the bells.
    for(let i=0;i<pcm.length;i++) {
      const end=Math.min(1,(pcm.length-1-i)/(.205*rate));
      pcm[i]=.79*Math.tanh(pcm[i]*1.9)*end*end*(3-2*end);
    }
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
