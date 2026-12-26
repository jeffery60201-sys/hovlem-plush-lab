// SPDX-License-Identifier: MIT
// All image, pattern and recording data stays in this document.
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const put = (id, value) => { $(id).textContent = value; };
  const zh = new Map(Array.from(document.querySelectorAll('[data-en]'), el => [el,el.textContent]));
  let language = 'zh';
  const t = (cn,en) => language === 'zh' ? cn : en;
  const num = n => Math.round(n * 10) / 10;
  const trace = $('trace'), pen = trace.getContext('2d');
  const preview = $('preview'), stage = preview.getContext('2d');
  const src = document.createElement('canvas');
  const pixels = src.getContext('2d',{willReadFrequently:true});
  let points = [], manual = false, drag = null, history = [], warning = '', traceError = '';
  let sample = 'maple', sourceVersion = 0, pixelData, drawMap, deferred;
  let panel = 'motion', zoom = 100, sheetURL, movieURL, movieBlob, pattern, fit, config;
  let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  let seconds = 0, previous = 0, recording = null, raf = 0;
  let soundContext, customAudio, audioVersion = 0, busy = false;
  const mixer = document.createElement('canvas');
  mixer.width=1200; mixer.height=660;
  const mixCtx = mixer.getContext('2d');
  const factory=PlushFactory.init({save,applyHousing(dim) {
    for(const [field,number] of Object.entries(dim)) $(field).value=number;
    $('overlay').checked=true;
    $('closeup').checked=false;
    render(); switchTo('motion'); $('to-motion').scrollIntoView({block:'start'});
  }});
  const supported = typeof MediaRecorder !== 'undefined' && !!preview.captureStream;
  const fields = [
    ['trace-controls','threshold','背景色容差','Background tolerance',0,150,38,''],
    ['trace-controls','smooth','平滑程度','Smoothing',0,5,2,''],
    ['sizes','height','縫線高度','Seam height',100,900,300],
    ['sizes','depth','側片厚度','Gusset depth',20,300,90],
    ['sizes','seam','縫份','Allowance',3,20,7],
    ['sizes','opening','返口長度','Opening',25,160,70],
    ['motor','motorW','機芯寬 mm','Width mm',1,500,48],
    ['motor','motorH','機芯高 mm','Height mm',1,500,54],
    ['motor','motorD','機芯深 mm','Depth mm',1,500,30],
    ['motion-controls','pivotX','轉軸距左','Pivot from left',0,100,50,'%'],
    ['motion-controls','pivotY','轉軸距頂','Pivot from top',0,100,68,'%'],
    ['motion-controls','angle','單側擺角','Peak angle',0,25,12,'°'],
    ['motion-controls','rpm','曲柄轉速','Crank speed',5,90,30,' rpm']
  ];
  function captions() {
    for (const [,key,cn,en,min,max,,suffix] of fields) {
      put(key+'-title',t(cn,en));
      if (suffix !== undefined) put(key+'-value',$(key).value+suffix);
      else $(key).title = min+'–'+max+' mm';
    }
  }
  for (const [group,key,,,min,max,value,suffix] of fields) {
    const label = document.createElement('label'), title = document.createElement('span');
    const input = document.createElement('input');
    Object.assign(input,{id:key,type:suffix===undefined?'number':'range',min,max,value,required:true});
    title.id = key+'-title';
    const row = document.createElement('span');
    row.className = 'spread';
    row.append(title);
    if (suffix !== undefined) {
      const out = document.createElement('output');
      out.id = key+'-value';
      out.setAttribute('for',key);
      row.append(out);
    }
    input.setAttribute('aria-labelledby',title.id);
    label.append(row,input);
    $(group).append(label);
    input.oninput = () => {
      captions();
      if (group==='trace-controls') {
        clearTimeout(deferred);
        deferred = setTimeout(()=>autoTrace(true),110);
      } else render();
    };
  }

  function drawSource() {
    const k = Math.min((trace.width-26)/src.width,(trace.height-26)/src.height);
    const x = (trace.width-k*src.width)/2, y = (trace.height-k*src.height)/2;
    drawMap = {k,x,y};
    pen.clearRect(0,0,trace.width,trace.height);
    pen.drawImage(src,x,y,src.width*k,src.height*k);
    pen.beginPath();
    points.forEach(([a,b],i) => i ? pen.lineTo(x+a*k,y+b*k) : pen.moveTo(x+a*k,y+b*k));
    if (!manual) pen.closePath();
    pen.lineJoin = 'round';
    pen.strokeStyle = '#fff'; pen.lineWidth = 6; pen.stroke();
    pen.strokeStyle = '#066455'; pen.lineWidth = 3; pen.stroke();
    const stride = manual ? 1 : Math.max(1,Math.ceil(points.length/26));
    points.forEach(([a,b],i) => {
      if (i%stride && i!==drag?.index) return;
      pen.beginPath(); pen.arc(x+a*k,y+b*k,6,0,Math.PI*2);
      pen.fillStyle = i===drag?.index ? '#ee6b33' : '#fff';
      pen.fill(); pen.stroke();
    });
  }
  const snapshot = () => ({points:points.map(p=>p.slice()),manual,warning,traceError});
  function remember(state=snapshot()) {
    history.push(state);
    if (history.length>70) history.shift();
  }
  function autoTrace(rememberOld) {
    clearTimeout(deferred);
    if (rememberOld) remember();
    manual = false;
    warning = traceError = '';
    try {
      const r = PlushContour.trace(pixelData,{threshold:+$('threshold').value,smooth:+$('smooth').value});
      points = r.outline;
      warning = r.warning;
    } catch (e) {
      points = [];
      traceError = e.message;
    }
    render();
  }
  function prepare(isSample) {
    sample = isSample;
    pixelData = pixels.getImageData(0,0,src.width,src.height);
    history = []; drag = null; seconds = 0;
    zoomTo(100); captions(); autoTrace(false);
  }
  function example(kind='maple') {
    ++sourceVersion;
    for (const f of fields) $(f[1]).value = f[6];
    if (kind==='maple') {
      Maple.front(src);
      $('pivotY').value=73;
      $('angle').value=10;
    } else if (kind==='santa') {
      HolidayToy.front(src);
      $('pivotY').value=73;
      $('angle').value=9;
    } else drawPip(src);
    $('overlay').checked=false;
    $('closeup').checked=false;
    prepare(kind);
    show('motion');
  }
  async function loadFile(file) {
    if (!file || recording || busy) return;
    const version = ++sourceVersion;
    let url;
    try {
      if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size>16*1024*1024) throw Error();
      const img = new Image();
      img.src = url = URL.createObjectURL(file);
      await img.decode();
      if (version!==sourceVersion || recording || busy) return;
      const w = img.naturalWidth, h = img.naturalHeight;
      const scale = Math.min(900/w,900/h,1);
      if (Math.min(w,h)*scale<4 || w*h>64000000) throw Error();
      src.width = Math.round(w*scale); src.height = Math.round(h*scale);
      pixels.drawImage(img,0,0,src.width,src.height);
      prepare(false);
    } catch {
      if (version===sourceVersion) put('trace-note',t('未換圖。請選 16 MB、6400 萬畫素以內的 PNG、JPG 或 WebP。','Image unchanged. Use PNG, JPG or WebP up to 16 MB and 64 MP.'));
    } finally {
      if (url) URL.revokeObjectURL(url);
    }
  }
  $('choose').onclick = () => $('file').click();
  $('file').onchange = e => {loadFile(e.target.files[0]); e.target.value='';};
  for (const [id,kind] of [['maple','maple'],['example','santa'],['pip','pip']]) {
    $(id).onclick=()=>{example(kind);switchTo('motion');};
  }
  $('drop').ondragover = e => {e.preventDefault(); $('drop').classList.add('active');};
  $('drop').ondragleave = () => $('drop').classList.remove('active');
  $('drop').ondrop = e => {e.preventDefault(); $('drop').ondragleave(); loadFile(e.dataTransfer.files[0]);};
  $('auto').onclick = () => autoTrace(true);
  $('manual').onclick = () => {
    clearTimeout(deferred);
    if (manual && points.length<3) return;
    remember();
    manual = !manual;
    if (manual) points = [];
    traceError = warning = '';
    render();
  };
  $('undo').onclick = () => {
    if (history.length) {
      clearTimeout(deferred);
      ({points,manual,warning,traceError} = history.pop());
      render();
    }
  };
  function position(e) {
    const b = trace.getBoundingClientRect(), {x,y,k} = drawMap;
    return [
      Math.min(src.width,Math.max(0,((e.clientX-b.left)*trace.width/b.width-x)/k)),
      Math.min(src.height,Math.max(0,((e.clientY-b.top)*trace.height/b.height-y)/k))
    ];
  }
  trace.onpointerdown = e => {
    if (recording || busy || drag || e.button!==0) return;
    const p = position(e);
    if (manual) {
      if (points.length<600) {remember(); points.push(p); render();}
      return;
    }
    let index = -1, best = 18*trace.width/trace.clientWidth/drawMap.k;
    points.forEach(([x,y],i) => {
      const d = Math.hypot(x-p[0],y-p[1]);
      if (d<best) {index=i; best=d;}
    });
    if (index===-1) return;
    const start = snapshot();
    drag = {index,start,p,id:e.pointerId};
    trace.setPointerCapture(e.pointerId);
    drawSource();
  };
  trace.onpointermove = e => {
    if (drag?.id!==e.pointerId) return;
    const {start,index,p} = drag;
    const here = position(e), count = points.length;
    // A smooth falloff moves adjacent samples together on dense auto outlines.
    const reach = Math.min(12,Math.max(1,Math.round(count/28)));
    points = start.points.map((v,i)=>{
      const d = Math.min(Math.abs(i-index),count-Math.abs(i-index));
      if (d>=reach) return v.slice();
      const weight = (1+Math.cos(Math.PI*d/reach))/2;
      return v.map((a,j)=>Math.max(0,Math.min(j ? src.height : src.width,a+(here[j]-p[j])*weight)));
    });
    drawSource();
  };
  trace.onlostpointercapture = e => {
    if (drag?.id===e.pointerId) {
      remember(drag.start);
      drag = null;
      render();
    }
  };

  function errorText(message) {
    if (language==='en') return message;
    if (/crosses|retraced|nonzero|distinct|width and height|simple outline/.test(message))
      return '請檢查輪廓有沒有交叉、折返或重疊的線段。可按「復原」或重新描邊。';
    if (/Several/.test(message)) return '偵測到多個主體，請先裁切成一隻玩偶，或用手動描邊。';
    if (/exceeds/.test(message)) return '周長超出 30 公尺，請檢查比例或簡化輪廓。';
    return '無法辨識完整外輪廓。請保留邊界、調整背景色容差，或改用手動描邊。';
  }
  function adviceText() {
    return pattern.warnings.slice(2).map(w=>t(w.includes('inward') ?
      '凹角處的縫份可能重疊，裁剪前請檢查。' : '請用餘布檢查狹窄處、縫份與返口長度。',w)).join(' ');
  }
  function fitText() {
    const depth = t('側片厚度至少需 ','Minimum gusset depth ')+fit.requiredDepth+' mm';
    return [
      fit.fits ? t('初估可容納','Fits the estimate') : t('空間不足','Insufficient space'),
      !fit.planar ? t('調整轉軸位置、擺角或機芯尺寸','Adjust the pivot, angle or housing') : '',
      depth+(!fit.depthOK ? t('，還差 ',' · short by ')+(fit.requiredDepth-config.depth)+' mm' : '')
    ].filter(Boolean).join(' · ');
  }
  function summary() {
    const c = config;
    return [
      'HOVLEM Plush Lab   /   v0.3.0   /   '+t('試作規格','PROTOTYPE SHEET'),
      t('平放縫線（寬 × 高）','Flat seam (W × H)')+'   '+num(pattern.width)+' × '+c.height+' mm',
      t('前片周長','Front seam perimeter')+'   '+num(pattern.perimeter)+' mm',
      t('側片厚度 / 縫份 / 返口','Gusset / allowance / turning gap')+'   '+[c.depth,c.seam,c.opening].join(' / ')+' mm',
      t('前片 A、鏡像後片 B 各一，側片 C 數量','One front A and mirrored back B, side panels C')+'   '+pattern.bandCount,
      t('SVG 紙樣尺寸','SVG sheet')+'   '+num(pattern.sheetWidth)+' × '+num(pattern.sheetHeight)+' mm',
      t('按 100% 列印 SVG，實測校正尺 50 mm。DXF 無前後片外裁線。','Print SVG at 100%. Check the 50 mm gauge. DXF omits the front and back cut lines.'),
      adviceText(),'',
      t('機芯（寬 × 高 × 深）','Housing (W × H × D)')+'   '+[c.motorW,c.motorH,c.motorD].join(' × ')+' mm',
      t('轉軸（距左 / 距頂）','Pivot (left / top)')+'   '+num(100*c.pivotX)+'% / '+num(100*c.pivotY)+'%',
      t('偏心曲柄與槽桿','Crank and slotted rocker')+'   ±'+c.angle+'°   '+c.rpm+' rpm',
      fitText(),
      t('展示週期 6 秒，按鍵觸發','Push-button show, 6 seconds'),
      t('聲音','Audio')+'   '+soundLabel()+'   LED '+(c.lights ? 'ON' : 'OFF'),
      c.maple ? t('麋鹿 Maple。請確認脖子、肩膀與鈴鐺活動空間、鼻燈及喇叭走線。','Maple. Check neck and shoulder travel, bell clearance and wiring for the nose light and speaker.') :
      c.holiday ? t('星星棒揮動及嘴型為示意。未計入肩、嘴機構和道具空間。請工廠核對公版機芯。','Arm and jaw motion are visual only. Check accessory travel and stock mechanisms with the supplier.') : t('剛體搖擺','Rigid rocking'),
      t('每側預留 5 mm。剛體模擬未計入填棉、變形、配線、支架與扭力。','5 mm clearance on each face. The rigid model excludes stuffing, deformation, wiring, mounts and torque.'),
      t('請用餘布試縫，裝入等尺寸模型，手動測試全擺幅，再確認正式打樣。','Sew a scrap mockup. Fit a dummy housing and check full travel by hand before sampling.')
    ].join('\r\n');
  }
  function clearMovie() {
    if (movieURL) URL.revokeObjectURL(movieURL);
    movieURL = movieBlob = null;
    $('video-link').removeAttribute('href');
    $('download-video').hidden = true;
    $('replay').pause();
    $('replay').removeAttribute('src');
    $('replay').hidden=true;
    put('video-note',supported ? '' : t('目前瀏覽器無法錄影，可改用桌面版 Chrome 或 Edge。','Recording unavailable. Try desktop Chrome or Edge.'));
  }
  function render() {
    clearMovie();
    drawSource();
    $('undo').disabled = !history.length;
    $('manual').classList.toggle('selected',manual);
    put('manual',manual ? t('完成描邊','Finish trace') : t('手動描邊','Trace by hand'));
    $('manual').disabled = manual && points.length<3;
    $('threshold').disabled = $('smooth').disabled = manual;
    $('maple').setAttribute('aria-pressed',String(sample==='maple'));
    $('example').setAttribute('aria-pressed',String(sample==='santa'));
    $('pip').setAttribute('aria-pressed',String(sample==='pip'));
    $('wave-label').hidden = sample!=='santa' && sample!=='maple';
    put('arm-text',sample==='maple' ? t('搖鈴','Bells') : t('揮手','Wave'));
    describeSound();
    put('meta',(sample==='pip' ? 'Pip · ' : '')+src.width+' × '+src.height);
    put('instructions',manual ? t('沿外緣依序點出至少 3 點。完成時會自動封閉。','Tap 3+ points around the edge. Finish to close the path.')+' ('+points.length+'/600)' :
      t('拖曳輪廓就能微調。調整容差或平滑程度會重新描圖。','Drag the edge to adjust. Changing tolerance or smoothing retraces it.'));
    put('trace-note',warning ? t('請檢查邊緣是否完整。系統僅保留最大相連主體。',warning) : '');
    pattern = config = fit = null;
    let msg = manual ? t('完成左側描邊後，就能預覽。','Finish tracing to preview.') : traceError ? errorText(traceError) : '';
    if (sheetURL) URL.revokeObjectURL(sheetURL);
    sheetURL = null;
    $('sheet').removeAttribute('src');
    const invalid = fields.find(f=>!$(f[1]).validity.valid);
    if (invalid) {
      const [,,cn,en,min,max] = invalid;
      msg = t(cn+' 請輸入整數 ',en+' requires an integer in ')+min+'–'+max+' mm';
    }
    if (!msg) {
      const data = Object.fromEntries(fields.map(f=>[f[1],+$(f[1]).value]));
      try {
        pattern = PlushPattern.build({...data,outline:points});
        config = {...data,texture:src,outline:points,pivotX:data.pivotX/100,pivotY:data.pivotY/100,
          overlay:$('overlay').checked,lang:language,
          sound:$('sound').checked, model:({maple:'Maple',santa:'Santa',pip:'Pip'})[sample]||'Custom',
          holiday:sample==='santa'||sample==='maple',maple:sample==='maple',wave:$('wave').checked,lights:$('lights').checked,energy:0};
        fit = PlushMotion.fit(config);
      } catch (e) {
        msg = errorText(e.message);
        config = pattern = fit = null;
      }
    }
    $('error').hidden = !msg;
    put('error',msg);
    for (const id of ['svg','export-top','dxf','spec','play','zoom-in','zoom-out']) $(id).disabled = !pattern;
    $('try').disabled = !pattern;
    $('record').disabled = !pattern || !supported;
    $('report').replaceChildren();
    $('fit').hidden = !fit;
    put('fit',fit ? fitText() : '');
    put('advice',pattern ? adviceText() : '');
    if (pattern) {
      $('fit').classList.toggle('warn',!fit.fits);
      sheetURL = URL.createObjectURL(new Blob([pattern.svg],{type:'image/svg+xml'}));
      $('sheet').src = sheetURL;
      zoomTo(zoom);
      const stats = [
        [t('縫線寬 × 高 mm','Seam W × H mm'),num(pattern.width)+' × '+config.height],
        [t('周長 mm','Perimeter mm'),num(pattern.perimeter)],
        [t('裁片總數','Pieces'),2+pattern.bandCount]
      ];
      for (const [key,value] of stats) {
        const div = document.createElement('div'), title = document.createElement('small');
        const label = document.createElement('strong');
        title.textContent = key; label.textContent = value;
        div.append(title,label); $('report').append(div);
      }
    }
    if (pattern && sample==='maple') put('advice',t('此紙樣只含整體外輪廓。鹿角、圍巾和可動手臂須另行打版。','Outline only. Make separate patterns for antlers, scarf and moving arms.')+' '+adviceText());
    if (pattern && sample==='santa') put('advice',t('這是整體輪廓紙樣。手臂、五官與星星棒須另打版。','Outline only. Make separate patterns for arms, features and wands.')+' '+adviceText());
    show(panel);
  }
  function zoomTo(value) {
    zoom = Math.max(100,Math.min(500,value));
    $('sheet').style.width = $('sheet').style.height = zoom+'%';
    $('zoom-in').disabled = !pattern || zoom===500;
    $('zoom-out').disabled = !pattern || zoom===100;
    put('zoom',zoom+'%');
  }
  $('zoom-in').onclick = () => zoomTo(zoom+50);
  $('zoom-out').onclick = () => zoomTo(zoom-50);
  function show(which) {
    panel = which;
    $('try').hidden = which!=='motion';
    for (const id of ['pattern','motion','factory']) {
      $(id).hidden = panel!==id || !config;
      $('to-'+id).setAttribute('aria-pressed',String(panel===id));
    }
    factory.refresh({config,pattern,language,movieBlob,panel,source:src,sourceVersion});
    put('indicator',!pattern || panel==='factory' ? '' : panel==='pattern' ?
      'A + B + '+pattern.bandCount+'C · 1:1' : '±'+config.angle+'°  ·  '+config.rpm+' rpm');
    updatePlayer();
  }
  function switchTo(section) {
    show(section);
    try {historyURL(section);} catch { /* file: navigation can be restricted */ }
  }
  function historyURL(section) {
    const hash='#'+section;
    if (location.hash!==hash) window.history.replaceState(null,'',hash);
  }
  for (const page of ['motion','pattern','factory']) $('to-'+page).onclick=()=>switchTo(page);
  $('to-kit').onclick=()=>{switchTo('factory');$('to-factory').scrollIntoView({block:'start'});};
  function fromAddress() {
    if (busy) return;
    const section=location.hash.slice(1);
    if (['factory','pattern','motion'].includes(section)) show(section);
  }
  window.addEventListener('hashchange',fromAddress);
  for(const id of ['overlay','sound','wave','lights','closeup']) $(id).onchange = render;
  $('lang').onclick = () => {
    language = t('en','zh');
    document.documentElement.lang = t('zh-Hant','en');
    for (const [el,cn] of zh) el.textContent = t(cn,el.dataset.en);
    put('lang',t('English','繁體中文'));
    captions(); render();
  };
  function save(file,data,type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([data],{type}));
    a.download = 'HOVLEM-'+config.height+'mm-'+file;
    document.body.append(a); a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }
  $('svg').onclick = $('export-top').onclick = () => save('pattern.svg',pattern.svg,'image/svg+xml');
  $('dxf').onclick = () => save('stitch.dxf',pattern.dxf,'application/dxf');
  $('spec').onclick = () => save('spec.txt','\uFEFF'+summary(),'text/plain;charset=utf-8');


  function soundLabel() {
    return !$('sound').checked ? t('靜音','Muted') :
      customAudio ? t('自選音檔','Custom clip')+' · '+num(customAudio.duration)+' s' :
        t('原創聖誕曲《Juniper Lights》','Original Christmas music · Juniper Lights');
  }
  function describeSound() {
    $('factory-audio').hidden = !customAudio;
    $('sound-note').classList.remove('error');
    put('sound-note',soundLabel()+' · '+t('試玩或錄影時播放。可換成自己的音檔，取前 6 秒。','Plays on Try Me or record. Use up to 6 s of your own audio.'));
    put('animation-note',sample==='maple' ?
      t('預覽中的機芯帶動身體擺動。搖鈴、點頭和鼻燈為展示效果，請另確認傳動與配線。','The cutaway shows the sway drive. Bell and head linkages and nose wiring require separate checks.') :
      sample==='santa' ?
      t('雙手與嘴型為展示動作。右圖只示意身體擺動，轉軸滑桿用於檢查機芯位置。','Arms and jaw are illustrative. The mechanism drives the torso. Pivot controls check housing placement.') :
      t('照片與 Pip 以整體搖擺展示。麋鹿和聖誕老人另有關節動作。','Pip and photos rock as a single piece. Try Maple or Santa for jointed motion.'));
  }
  async function context() {
    if (!soundContext) soundContext = new (window.AudioContext || window.webkitAudioContext)();
    if (soundContext.state!=='running') await soundContext.resume();
    return soundContext;
  }
  $('audio-choose').onclick = ()=>$('audio-file').click();
  $('factory-audio').onclick = () => {++audioVersion; customAudio=null; $('sound').checked=true; render();};
  $('audio-file').onchange = async e=>{
    const file=e.target.files[0], tag=++audioVersion;
    e.target.value='';
    if (!file || busy) return;
    try {
      if (file.size>12*1024*1024) throw Error();
      put('sound-note',t('正在本機讀取音檔…','Reading audio locally…'));
      const ctx=await context();
      const decoded=await ctx.decodeAudioData(await file.arrayBuffer());
      if (tag!==audioVersion || busy) return;
      const cut=ctx.createBuffer(Math.min(2,decoded.numberOfChannels),Math.min(decoded.length,decoded.sampleRate*6),decoded.sampleRate);
      for(let k=0;k<cut.numberOfChannels;k++) cut.copyToChannel(decoded.getChannelData(k).subarray(0,cut.length),k);
      customAudio=cut;
      $('sound').checked=true;
      render();
    } catch {
      if (tag!==audioVersion) return;
      put('sound-note',t('音檔未變更。請使用瀏覽器可播放、12 MB 以內的錄音。','Audio unchanged. Choose a compatible recording under 12 MB.'));
      $('sound-note').classList.add('error');
    }
  };
  function paint() {
    if (!$('closeup').checked) return PlushMotion.draw(stage,config,seconds);
    if (config.maple) {
      Maple.scene(stage,0,0,1200,660,seconds,PlushMotion.kinematics(config,seconds),config,true);
      return;
    }
    PlushMotion.draw(mixCtx,config,seconds);
    // A separate product-only camera for sending a clip to a buyer.
    stage.fillStyle='#f8f6ef'; stage.fillRect(0,0,1200,660);
    stage.drawImage(mixer,8,81,602,490,195,0,810,660);
    stage.fillStyle='#235042';
    stage.font='bold 22px "Segoe UI", sans-serif';
    stage.fillText('HOVLEM',38,54);
    stage.fillStyle='#a63a27';
    stage.font='bold 18px "Segoe UI", sans-serif';
    stage.fillText('TRY ME',1088,54);
  }
  function frame(now) {
    if (!config || panel!=='motion') return;
    if (recording) {
      const s=recording;
      seconds=Math.min(6,Math.max(0,s.audio ? s.audio.currentTime-s.origin : (now-s.start)/1000));
      config.energy=s.envelope ? s.envelope(seconds) : 0;
      const left=Math.ceil(6-seconds);
      put('try',t('停止','Stop')+' · '+left+' s');
      put('video-note',(s.video?t('錄製中，請保持本頁開啟','Recording. Stay on this tab'):t('試玩中','Playing'))+' · '+left+' s');
    } else if(previous) seconds+=(now-previous)/1000;
    previous=now;
    paint();
    if(playing || recording) raf=requestAnimationFrame(frame);
  }
  function updatePlayer() {
    put('play',playing ? t('暫停動作','Pause motion') : t('只看動作','Motion only'));
    if(!recording) put('try',t('按我試玩 · 6 秒','Try Me · 6 s'));
    $('try').setAttribute('aria-pressed',String(!!recording));
    cancelAnimationFrame(raf);
    previous=0;
    if(config && panel==='motion') frame(performance.now());
  }
  $('play').onclick=()=>{playing=!playing;updatePlayer();};
  function release(s) {
    if(s!==recording) return;
    clearTimeout(s.timer);
    if(s.source) {
      try {s.source.stop();} catch {}
      s.source.disconnect();
      s.gain.disconnect();
    }
    if(s.stream) s.stream.getTracks().forEach(track=>track.stop());
    recording=null;
    busy=false;
    for(const el of s.enabled) el.disabled=false;
    config.energy=0; seconds=0; playing=false;
    updatePlayer();
  }
  function finish(s) {
    if(s!==recording) return;
    release(s);
    if(s.failed || (s.video&&!s.chunks.length)) {
      put('video-note',t('錄影未完成。請保持本頁可見，或改用桌面版 Chrome。','Recording interrupted. Keep this tab visible or try desktop Chrome.'));
      return;
    }
    if(!s.video) {
      put('video-note',t('按「試玩」再播一次，或按「錄製」製作影片。','Try again or record a clip.'));
      return;
    }
    const type=s.rec.mimeType||s.chunks[0].type||'video/webm';
    const ext=type.includes('mp4')?'mp4':'webm';
    const blob=new Blob(s.chunks,{type});
    movieBlob=blob;
    movieURL=URL.createObjectURL(blob);
    $('video-link').href=movieURL;
    $('video-link').download='HOVLEM-'+(config.maple?'Maple':config.holiday?'Santa':'plush')+'-'+config.height+'mm.'+ext;
    $('replay').src=movieURL;
    $('replay').hidden=false;
    $('download-video').hidden=false;
    put('video-info',ext.toUpperCase()+' · '+(s.audio?t('含聲音','Sound'):t('無聲','Silent'))+' · '+Math.ceil(blob.size/1024)+' KB');
    put('video-note',t('影片已備妥，變更設定前請先下載。','Ready. Download before changing settings.'));
  }
  function stop(cancel) {
    const s=recording;
    if(!s) return;
    if(cancel && s.video) s.failed=true;
    clearTimeout(s.timer);
    if(s.rec && s.rec.state==='recording') s.rec.stop();
    else if(!s.rec) finish(s);
  }
  document.addEventListener('visibilitychange',()=>{
    previous=0;
    if(document.hidden && recording) stop(true);
  });
  async function start(video) {
    if(busy || !config || drag || (video && !supported)) return;
    busy=true;
    if(video) clearMovie();
    $('replay').pause();
    clearTimeout(deferred);
    ++audioVersion;
    const enabled=Array.from(document.querySelectorAll('input:enabled,button:enabled,select:enabled'));
    for(const el of enabled) el.disabled=true;
    const s={enabled,video,chunks:[],failed:false};
    try {
      if($('sound').checked) {
        const ctx=s.audio=await context();
        let buffer=customAudio;
        if(!buffer) {
          const pcm=ToyAudio.effects(config.rpm);
          buffer=ctx.createBuffer(1,pcm.length,ToyAudio.rate);
          buffer.copyToChannel(pcm,0);
        }
        s.envelope=ToyAudio.envelope(buffer);
        s.source=ctx.createBufferSource();
        s.source.buffer=buffer;
        s.gain=ctx.createGain();
        s.gain.gain.value=.69;
        s.source.connect(s.gain);
        s.gain.connect(ctx.destination);
      }
      if(video) {
        s.stream=preview.captureStream(30);
        if(s.audio) {
          const out=s.audio.createMediaStreamDestination();
          s.gain.connect(out);
          s.stream.addTrack(out.stream.getAudioTracks()[0]);
          s.out=out;
        }
        const mimeType=['video/webm;codecs=vp9'+(s.audio?',opus':''),'video/webm;codecs=vp8'+(s.audio?',opus':''),'video/webm','video/mp4']
          .find(x=>MediaRecorder.isTypeSupported(x));
        s.rec=new MediaRecorder(s.stream,mimeType ? {mimeType} : {});
        s.rec.ondataavailable=e=>{if(e.data.size) s.chunks.push(e.data);};
        s.rec.onerror=()=>{s.failed=true;};
        s.rec.onstop=()=>finish(s);
      }
      if(document.hidden) throw Error();
      s.start=performance.now();
      if(s.audio) {
        s.origin=s.audio.currentTime;
        const end=s.origin+s.source.buffer.duration;
        s.gain.gain.setValueAtTime(.69,Math.max(s.origin,end-.05));
        s.gain.gain.linearRampToValueAtTime(0,end);
      }
      recording=s;
      $('try').disabled=false;
      if(s.rec) s.rec.start();
      if(s.source) s.source.start(s.origin);
      updatePlayer();
      s.timer=setTimeout(()=>stop(false),6000);
    } catch {
      recording=s;
      if(s.rec && s.rec.state==='recording') {s.rec.onstop=null;s.rec.stop();}
      release(s);
      put('video-note',t('無法啟動，請保持分頁可見，或使用桌面版 Chrome 重新試玩。','Could not start. Keep this tab visible or try desktop Chrome.'));
    }
  }
  $('try').onclick=()=>recording?stop(true):start(false);
  $('record').onclick=()=>start(true);
  Maple.ready.then(() => {
    $('workspace').inert=false;
    $('loading').hidden=true;
    example();
    fromAddress();
  }).catch(()=>{
    $('workspace').inert=false;
    $('loading').hidden=true;
    $('maple').disabled=true;
    example('santa');
    put('trace-note',t('麋鹿圖片未載入，請重新整理。','Reindeer image unavailable. Please reload.'));
  });
})();
