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
  let sample = true, sourceVersion = 0, pixelData, drawMap, deferred;
  let panel = 'motion', zoom = 100, sheetURL, movieURL, pattern, fit, config;
  let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  let seconds = 0, previous = 0, recording = null, raf = 0;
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
  function example() {
    ++sourceVersion;
    for (const f of fields) $(f[1]).value = f[6];
    drawPip(src);
    prepare(true);
    show('motion');
  }
  async function loadFile(file) {
    if (!file || recording) return;
    const version = ++sourceVersion;
    let url;
    try {
      if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size>16*1024*1024) throw Error();
      const img = new Image();
      img.src = url = URL.createObjectURL(file);
      await img.decode();
      if (version!==sourceVersion || recording) return;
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
  $('example').onclick = example;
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
    if (recording || drag || e.button!==0) return;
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
      'HOVLEM Plush Lab   /   v0.1.0   /   '+t('試作規格','PROTOTYPE SHEET'),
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
      t('每側預留 5 mm。剛體模擬未計入填棉、變形、配線、支架與扭力。','5 mm clearance on each face. The rigid model excludes stuffing, deformation, wiring, mounts and torque.'),
      t('請用餘布試縫，裝入等尺寸模型，手動測試全擺幅，再確認正式打樣。','Sew a scrap mockup. Fit a dummy housing and check full travel by hand before sampling.')
    ].join('\r\n');
  }
  function clearMovie() {
    if (movieURL) URL.revokeObjectURL(movieURL);
    movieURL = null;
    $('video-link').removeAttribute('href');
    $('download-video').hidden = true;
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
    put('meta',(sample ? 'Pip · ' : '')+src.width+' × '+src.height);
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
          overlay:$('overlay').checked,lang:language};
        fit = PlushMotion.fit(config);
      } catch (e) {
        msg = errorText(e.message);
        config = pattern = fit = null;
      }
    }
    $('error').hidden = !msg;
    put('error',msg);
    for (const id of ['svg','export-top','dxf','spec','play','zoom-in','zoom-out']) $(id).disabled = !pattern;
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
    for (const id of ['pattern','motion']) {
      $(id).hidden = panel!==id || !config;
      $('to-'+id).setAttribute('aria-pressed',String(panel===id));
    }
    put('indicator',!pattern ? '' : panel==='pattern' ?
      'A + B + '+pattern.bandCount+'C · 1:1' : '±'+config.angle+'°  ·  '+config.rpm+' rpm');
    updatePlayer();
  }
  $('to-motion').onclick = () => show('motion');
  $('to-pattern').onclick = () => show('pattern');
  $('overlay').onchange = render;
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

  function frame(now) {
    if (!config || panel!=='motion') return;
    if (recording) {
      seconds = Math.min(6,(now-recording.start)/1000);
      put('video-note',t('錄製中，請保持分頁開啟 ','Recording. Stay on this tab ')+Math.max(0,6-Math.floor(seconds))+' s');
    } else if (previous) seconds += (now-previous)/1000;
    previous = now;
    PlushMotion.draw(stage,config,seconds);
    if (playing || recording) raf = requestAnimationFrame(frame);
  }
  function updatePlayer() {
    put('play',playing ? t('暫停','Pause') : t('播放','Play'));
    cancelAnimationFrame(raf);
    previous = 0;
    if (config && panel==='motion') frame(performance.now());
  }
  $('play').onclick = () => {playing = !playing; updatePlayer();};
  document.addEventListener('visibilitychange',()=>{
    previous = 0;
    if (document.hidden && recording) {
      recording.failed = true;
      if (recording.rec.state==='recording') recording.rec.stop();
    }
  });
  $('record').onclick = () => {
    if (!supported || recording || !config) return;
    clearMovie();
    const chunks = [];
    let stream, timer, rec;
    const enabled = Array.from(document.querySelectorAll('input:enabled,button:enabled'));
    function finish(ok) {
      clearTimeout(timer);
      if (stream) stream.getTracks().forEach(track=>track.stop());
      recording = null;
      for (const el of enabled) el.disabled = false;
      updatePlayer();
      if (!ok || !chunks.length) {
        put('video-note',t('錄影中斷。請保持此頁可見，或改用桌面版 Chrome 再試一次。','Recording interrupted. Keep this tab visible or try desktop Chrome.'));
        return;
      }
      const type = rec.mimeType || chunks[0].type || 'video/webm';
      const ext = type.includes('mp4') ? 'mp4' : 'webm';
      const blob = new Blob(chunks,{type});
      movieURL = URL.createObjectURL(blob);
      $('video-link').href = movieURL;
      $('video-link').download = 'HOVLEM-motion-'+config.height+'mm.'+ext;
      $('download-video').hidden = false;
      put('video-info',ext.toUpperCase()+' · '+Math.ceil(blob.size/1024)+' KB');
      put('video-note',t('影片已備妥，變更設定前請先下載。','Video ready. Download before changing settings.'));
    }
    try {
      const mimeType = ['video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm','video/mp4']
        .find(x=>MediaRecorder.isTypeSupported(x));
      stream = preview.captureStream(30);
      rec = new MediaRecorder(stream,mimeType ? {mimeType} : {});
      recording = {rec,start:performance.now(),failed:false};
      for (const el of enabled) el.disabled = true;
      rec.ondataavailable = e => {if (e.data.size) chunks.push(e.data);};
      rec.onerror = () => {if (recording) recording.failed = true;};
      rec.onstop = () => finish(recording && !recording.failed);
      rec.start();
      updatePlayer();
      timer = setTimeout(()=>{if (rec.state==='recording') rec.stop();},6000);
    } catch {finish(false);}
  };
  example();
})();
