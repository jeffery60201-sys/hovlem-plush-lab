// SPDX-License-Identifier: MIT
// Public factory files are assembled from a whitelist, independent of private quotes.
(function(){
  'use strict';
  const node=typeof module!=='undefined' && module.exports;
  const sourcing=node ? require('./sourcing.js') : globalThis.PlushSourcing;
  const tiles=node ? require('./tiles.js') : globalThis.PlushTiles;
  const pack=node ? require('./pack.js') : globalThis.PlushPack;
  const bom='\uFEFF';
  const csv=rows=>bom+rows.map(row=>row.map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(',')).join('\r\n')+'\r\n';
  const mm=n=>Number(n.toFixed(2));
  const sides=['stock','custom'];
  function parts(c,p) {
    const rows=[['Piece 裁片','Qty 數量','Seam width / length (mm) 縫線寬或長','Seam height / depth (mm) 縫線高或厚度','Allowance (mm) 縫份','Construction 試作說明'],
      ['A Front 前片',1,mm(p.width),c.height,c.seam,'Leave open 留返口 '+c.opening+' mm on C01'],
      ['B Back 後片',1,mm(p.width),c.height,c.seam,'Mirror A 前片鏡像']];
    p.bandLengths.forEach((length,i)=>{
      const start='J'+String(i+1).padStart(2,'0'),end='J'+String((i+1)%p.bandCount+1).padStart(2,'0');
      rows.push(['C'+String(i+1).padStart(2,'0')+' Side 側片',1,mm(length),c.depth,c.seam,
        start+' → '+end+' / Cut 裁切 '+mm(length+2*c.seam)+' x '+mm(c.depth+2*c.seam)+' mm']);
    });
    return csv(rows);
  }
  function reply(order) {
    const headers=['Option 方案','Quantity 需求量','Currency 幣別','Part no. 機芯料號','Housing W mm 寬','H mm 高','D mm 深','MOQ 起訂量',
      'Unit price 單價','Sample 樣品費','Tooling 模具費','Lead time (days) 打樣天數','Production days 生產天數',
      'Included features / payment / shipping terms 包含功能、付款與交貨條件'];
    return csv([headers,...['Existing mechanism 公版','New tooling 新開模'].map(label=>
      [label,Number(order.qty),order.currency,...Array(headers.length-3).fill('')])]);
  }
  function kit(c,p,request,media={}) {
    const order={qty:request.qty,currency:request.currency};
    const en=sourcing.rfq(c,p,order,'en'),zh=sourcing.rfq(c,p,order,'zh');
    const format=request.format;
    const plan=tiles.plan(p,format);
    const notes=[
      'HOVLEM   /   PLUSH LAB    0.3.1','',
      'Prototype for quotation and test sewing only. No tooling authorization.',
      '僅供詢價和試縫，尚未授權開模。','',
      '01  Choose the English or Chinese RFQ. Return the blank quote form with stock and custom options.',
      '    請依中英文任一份詢價信填回報價表，分開列出公版機芯與新開模方案。',
      '02  Use '+format+' paper, '+plan.rows+' rows x '+plan.cols+' columns, '+plan.count+' pages. Print the first page at 100% and measure the 50 mm gauge.',
      '    紙張 '+format+'，共 '+plan.count+' 頁，'+plan.rows+' 列 × '+plan.cols+' 欄。先以原尺寸列印第一張，校正尺必須量得 50 mm。',
      '03  Trim through one set of registration crosses, align to the next sheet and tape the 10 mm overlap.',
      '    沿單側十字中心裁邊，和相鄰頁對齊後貼合，重疊區 10 mm。',
      '04  Solid lines are cut lines. Dashed lines are seams. Orange marks the turning gap. Match blue IDs.',
      '    實線裁開，虛線車縫，橘色區域預留返口，藍色記號彼此對齊。',
      '05  Use the SVG for full-sheet plotting. DXF omits front and back cut edges. Check narrow concave areas before cutting.',
      '    大圖輸出以 SVG 為準。DXF 不含前後片裁切線，請人工複核窄小凹角。',
      '06  The sheet is a silhouette mockup. Draft moving limbs, facial features and trims separately. Check a dummy mechanism first.',
      '    紙樣僅含整體輪廓。可動肢體、五官和配件請另行打版，先用等尺寸假機芯試裝。',
      '07  The drive diagram is schematic. Do not infer actual mechanical loads or final dimensions from it.',
      '    傳動圖是動作示意，請另核對實際負載、配線和填棉後尺寸。'
    ].join('\r\n');
    const entries=[
      {name:'00-START.txt',data:bom+notes},{name:'01-RFQ-zh.txt',data:bom+zh},
      {name:'02-RFQ-en.txt',data:bom+en},{name:'03-quote-form.csv',data:reply(order)},
      {name:'04-cut-list.csv',data:parts(c,p)},
      {name:'05-pattern-'+format+'.pdf',data:tiles.pdf(p,format)},
      {name:'06-pattern.svg',data:p.svg},{name:'07-stitch.dxf',data:p.dxf}
    ];
    if(media.png) entries.push({name:'08-preview.png',data:media.png});
    if(media.movie) entries.push({name:'09-motion.'+(media.mp4?'mp4':'webm'),data:media.movie});
    return pack.zip(entries);
  }
  function costSheet(r,example=false){
    const header=['Use 用途','Option 方案','Currency 幣別','Required 目標量','Unit 單價','MOQ','Order qty 首單量','Excess 多買',
      'Sample 樣品費','Tooling 模具費','Total 首單金額','W mm','H mm','D mm','Fit 空間估算','Payback units 回本量'];
    return csv([header,...sides.map(side=>{
      const q=r[side];
      return [example?'DEMO 假設範例':'INTERNAL 內部',side,r.currency,r.qty,q.unit,q.moq,q.orderQty,q.extra,
        q.sample,q.tooling,q.total,q.w,q.h,q.d,q.fit?(q.fit.fits?'Pass 估計可容納':'Review 空間不足'):'',
        r.breakEvenOption===side?r.breakEven:''].map(v=>v??'');
    })]);
  }
  // Keep the review local and separate from supplier documents. A review is
  // deliberately single-use per configuration: editing then undoing requires
  // a new decision. Do not serialize artwork, media, names or freeform notes.
  function reviewSession() {
    let key='', current=null, revision=0, decision=null;
    function sync(c,r,example,sourceVersion) {
      const eligible=!!(r?.preferred && r.qty && r.stock.complete && r.custom.complete &&
        sides.includes(r.preferred) && r[r.preferred].fit?.fits && c);
      const spec=eligible ? Object.fromEntries([
        'model','height','depth','seam','opening','motorW','motorH','motorD',
        'pivotX','pivotY','angle','rpm','wave','lights','sound'
      ].map(k=>[k,c[k]])) : null;
      const token=eligible ? JSON.stringify([sourceVersion,spec,c.outline,r,example]) : '';
      if(token!==key) {
        key=token;
        decision=null;
        current=null;
        if(eligible) {
          const quote=s=>Object.fromEntries(['unit','moq','sample','tooling','orderQty','total','w','h','d']
            .map(k=>[k,r[s][k]]).concat([['fit',r[s].fit.fits]]));
          current={scope:example?'INTERNAL DEMO':'INTERNAL',revision:++revision,
            purpose:'Shortlist for a sample discussion only. No purchase or tooling authorization.',
            product:spec,quantity:r.qty,currency:r.currency,stock:quote('stock'),custom:quote('custom'),
            candidate:r.preferred};
        }
      }
      return {eligible,revision:current?.revision,reviewed:!!decision};
    }
    function confirm() {
      if(!current || decision) throw Error('Review the current comparison first.');
      decision=JSON.stringify({...current,reviewedAt:new Date().toISOString()},null,2);
      return decision;
    }
    return {sync,confirm,read:()=>decision};
  }
  function init({save,applyHousing}) {
    const $=id=>document.getElementById(id);
    const set=(id,value)=>{$(id).textContent=value;};
    let c,p,lang='zh',draftLang='zh',paper,video,sourceTag=-1,demo=false,loading=false,screen;
    const t=(zh,en)=>lang==='zh'?zh:en;
    const name=side=>side==='stock'?t('公版機芯','Stock'):t('新開模','Custom');
    const values=()=>({qty:$('qty').value,currency:$('currency').value,format:$('format').value});
    const validOrder=()=>$('qty').validity.valid && /^[0-9]+$/.test($('qty').value);
    const money=n=>n==null?'—':$('currency').value+' '+n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
    const sizes={w:['寬','W'],h:['高','H'],d:['深','D']};
    const details={
      unit:['單價','Unit price',0,100000,.0001],moq:['最低訂量','MOQ',1,1000000,1],
      sample:['樣品費','Sample fee',0,10000000,.01],tooling:['模具費','Tooling fee',0,10000000,.01]
    };
    const fields={...sizes,...details};
    const quotes=()=>Object.fromEntries(sides.map(s=>[s,Object.fromEntries(Object.keys(fields).map(k=>[k,$(s+'-'+k).value]))]));
    function element(tag,cl='') {
      const el=document.createElement(tag);
      el.className=cl;
      return el;
    }
    function createCards(){
      for(const s of sides) {
        const group=element('div','offer'),title=element('strong');
        title.id=s+'-head';
        const dims=element('div','fields trio'),price=element('div','fields');
        for (const [key,[,,min=1,max=500,step=1]] of Object.entries(fields)) {
          const label=element('label'),text=element('span'),input=element('input');
          input.id=s+'-'+key; text.id=input.id+'-label';
          Object.assign(input,{type:'number',min,max,step,placeholder:'—'});
          input.oninput=compare;
          label.append(text,input);
          (key in sizes ? dims : price).append(label);
        }
        const est=element('div','estimate'),fit=element('div','space'),amt=element('strong'),qty=element('small');
        fit.id=s+'-fit'; amt.id=s+'-total';qty.id=s+'-qty';est.append(amt,qty);
        const use=element('button'); use.id=s+'-use';
        use.onclick=()=>{
          const q=quotes()[s];
          applyHousing({motorW:+q.w,motorH:+q.h,motorD:+q.d});
        };
        group.append(title,dims,fit,price,est,use);
        $('comparison').append(group);
      }
    }
    function labels(){
      for (const s of sides) {
        set(s+'-head',name(s));
        set(s+'-use',t('查看機芯位置','Preview fit'));
        for(const [key,[zh,en]] of Object.entries(fields)) {
          const text=t(zh,en)+(key in sizes ? ' mm':'');
          set(s+'-'+key+'-label',text);
          $(s+'-'+key).setAttribute('aria-label',name(s)+' '+text);
        }
      }
    }
    let report=null, previousCurrency='USD';
    const review=reviewSession();
    function showReview() {
      const state=review.sync(c,report,demo,sourceTag);
      $('confirm-choice').disabled=!state.eligible||state.reviewed;
      $('review-json').disabled=!state.reviewed;
      const label=state.eligible ?
        'R'+state.revision+' · '+name(report.preferred)+
        (state.reviewed?t(' · 已覆核',' · Reviewed'):t(' · 待覆核',' · Pending review')) :
        t('確認兩案資料完整、有明確優先順序，且建議的機芯放得下，才能覆核。',
          'Review requires two complete quotes and a preferred option that fits.');
      set('review-status',(demo?t('模擬 · ','Demo · '):'')+label);
    }
    function compare(){
      const q=quotes();
      const hint=$('verdict');
      const mark=demo?t('示例假設，非供應商報價。','Illustrative figures only. '):'';
      set('simulate',demo?t('清除範例','Clear example'):t('試算範例報價','Try sample prices'));
      $('simulate').disabled=!demo&&sides.some(s=>Object.values(q[s]).some(v=>v!==''));
      $('currency').disabled=demo||sides.some(s=>['unit','sample','tooling'].some(k=>q[s][k]!==''));
      const invalid=[...$('comparison').querySelectorAll('input')].some(e=>!e.validity.valid||/[eE]/.test(e.value));
      let r;
      if(!invalid && validOrder()) {
        try {r=sourcing.compare(c,{...values(),...q});} catch {r=null;}
      }
      report=r;
      showReview();
      $('private-csv').disabled=!r||(r.stock.total===null&&r.custom.total===null);
      for(const s of sides) {
        const x=r?.[s],fit=x?.fit;
        set(s+'-total',money(x?.total));
        set(s+'-qty',x?.orderQty?t('首單 ','Order ')+x.orderQty+t(' 件',' pcs')+(x.extra?t('，多買 ',' · extra ')+x.extra:''):t('待填首單資料','Awaiting quote'));
        $(s+'-fit').classList.toggle('fail',!!fit&&!fit.fits);
        set(s+'-fit',!fit?t('輸入外框尺寸以檢查空間','Enter housing dimensions'):
          fit.fits?t('平面與厚度初估可容納','Estimated to fit'):
          [!fit.planar?t('擺動空間不足','Sweep interference'):'',!fit.depthOK?t('厚度差 ','Short by ')+mm(fit.requiredDepth-c.depth)+' mm':''].filter(Boolean).join(' · '));
        $(s+'-use').disabled=!fit;
      }
      hint.classList.toggle('warn',!r||demo);
      if(!r){hint.textContent=mark+t('請檢查數量、報價和機芯尺寸。尺寸請填 1 至 500 的整數。','Check quantities and costs. Use whole mm from 1 to 500.');return;}
      const lines=[];
      if(r.preferred){
        lines.push(t('優先試樣「','Sample ')+name(r.preferred)+t('」。',' first. '));
      } else if(r.stock.complete && r.custom.complete) {
        lines.push(r.stock.fit.fits && r.custom.fit.fits?t('兩案初估皆可容納且同價。','Both fit and cost the same. '):t('兩案空間皆不足，先調整機芯。','Neither option fits. '));
      }
      if(r.delta!==null && r.delta!==0) {
        const cheaper=r.delta>0?'stock':'custom';
        lines.push(name(cheaper)+t('首單少付 ',' costs less by ')+money(Math.abs(r.delta))+
          (r[cheaper].fit?.fits===false?t('，但空間不足。',', but does not fit. '):t('。','. ')));
      }
      if(r.breakEven!=null) lines.push(t('單價不變且滿足雙方 MOQ 時，','At fixed prices and both MOQs, ')+name(r.breakEvenOption)+
        t('從 ',' reaches cost parity or better at ')+r.breakEven.toLocaleString('en-US')+t(' 件起總額不高於另一案。',' pcs.'));
      if(!r.stock.complete||!r.custom.complete) lines.push(t('補齊兩案尺寸和報價後，可比較合適的機芯。','Complete both quotes and dimensions for a fit-based comparison.'));
      hint.textContent=mark+lines.join('');
    }
    function simulate(){
      const example={stock:[48,54,30,4.2,500,50,0],custom:[46,50,30,3.6,1000,150,1400]};
      if(!demo) previousCurrency=$('currency').value;
      demo=!demo;
      $('currency').value=demo?'USD':previousCurrency;
      for(const s of sides) Object.keys(fields).forEach((k,i)=>{
        const el=$(s+'-'+k);
        el.value=demo?example[s][i]:'';
        el.readOnly=demo;
      });
      updateDesk();
    }

    function printPdf() {
      if(!p||!paper) return;
      try {
        save(c.model+'-'+paper.format+'.pdf',tiles.pdf(p,paper.format),'application/pdf');
      } catch {
        set('pdf-count',t('無法產生分頁，請下載 SVG。','Could not tile. Use SVG.'));
      }
    }
    function pageInfo(){
      paper=null;
      if(p) {
        try {paper=tiles.plan(p,$('format').value);} catch { /* allow SVG */ }
      }
      const count=paper ? paper.cols+' × '+paper.rows+' · '+paper.count+t(' 頁',' pages') :
        t('紙樣超出 150 頁，請改用 SVG','Over 150 pages. Use SVG.');
      set('pdf-count',count);
      set('paper-pdf',t('分頁紙樣 PDF','Tiled PDF')+' · '+$('format').value);
      $('paper-pdf').disabled=$('tile-pdf').disabled=!paper;
      $('to-kit').disabled=!p;
    }
    function draft(){
      for (const l of ['en','zh']) $('rfq-'+l).setAttribute('aria-pressed',String(l===draftLang));
      $('draft').value=validOrder()?sourcing.rfq(c,p,values(),draftLang):'';
      $('copy-draft').disabled=$('save-draft').disabled=!$('draft').value;
      set('copy-note','');
    }
    function packetInfo() {
      const extra=$('include-photo').checked?t('、預覽圖',', preview'):'';
      const movie=video&&$('include-clip').checked?t('、影片',', video'):'';
      const note=paper ? 'PDF ('+paper.format+' · '+paper.count+t(' 頁',' pages')+')' : t('超過 150 頁，請縮小尺寸','Over 150 pages. Reduce size');
      set('pack-list',t('中英文詢價信、空白報價表、裁片清單、SVG、DXF、','Two RFQs, blank quote form, cut list, SVG, DXF, ')+note+extra+movie);
      $('kit').disabled=loading||!validOrder()||!paper;
      set('kit-status',validOrder()?'':t('請填 1 至 1,000,000 件的整數。','Quantity must be 1–1,000,000 units.'));
    }
    function updateDesk(){
      pageInfo();
      if(!c||!p||screen!=='factory') return;
      packetInfo();draft();compare();
    }
    function refresh(state) {
      if(!c||lang!==state.language) draftLang=state.language;
      ({config:c,pattern:p,language:lang,panel:screen}=state);
      if(sourceTag!==state.sourceVersion){
        $('include-photo').checked=c?.model!=='Custom'&&!!c;
        $('include-clip').checked=false;
        sourceTag=state.sourceVersion;
      }
      if(video!==state.movieBlob) $('include-clip').checked=false;
      video=state.movieBlob;
      $('include-clip').disabled=!video;
      if(!c||!p) review.sync(null,null,false,sourceTag);
      // Changes can occur while the comparison is hidden, including an undo.
      else if(screen!=='factory') review.sync(c,report,demo,sourceTag);
      if(c&&p&&screen==='factory'){
        labels();
        const fit=PlushMotion.fit(c);
        set('model-summary',(c.model==='Custom'?t('自訂玩偶','Custom plush'):c.model)+' · '+c.height+' mm');
        set('model-size',t('縫線寬 × 高 ','Seam W × H ')+mm(p.width)+' × '+c.height+' mm · '+(p.bandCount+2)+t(' 片',' pieces'));
        set('model-alert',t('機芯 ','Drive ')+[c.motorW,c.motorH,c.motorD].join(' × ')+' mm · '+
          (fit.fits?t('初估可容納','Estimated to fit'):t('需調整空間','Check clearance')));
        $('model-alert').classList.toggle('fail',!fit.fits);
        PlushMotion.draw($('bench').getContext('2d'),{...c,overlay:true,energy:0},0);
      }
      updateDesk();
    }
    async function download(){
      if(!c||!p||loading||!validOrder()||!paper) return;
      loading=true;
      const model=c.model,order=values(),pattern=p,configuration=c;
      const pic=$('include-photo').checked,clip=$('include-clip').checked?video:null;
      const all=Array.from(document.querySelectorAll('button:enabled, input:enabled, select:enabled'));
      for(const el of all) el.disabled=true;
      set('kit-status',t('正在本機產生檔案…','Building files locally…'));
      try {
        const media={};
        if(pic) {
          const img=await new Promise(resolve=>$('bench').toBlob(resolve,'image/png'));
          if(!img) throw Error('Preview failed');
          media.png=new Uint8Array(await img.arrayBuffer());
        }
        if(clip) {
          media.movie=new Uint8Array(await clip.arrayBuffer());
          media.mp4=clip.type.includes('mp4');
        }
        const zip=kit(configuration,pattern,order,media);
        save(model+'-Factory-'+order.format+'.zip',zip,'application/zip');
        set('kit-status',t('已產生打樣包，請先檢查再分享。','Kit ready. Review before sharing.'));
      } catch {
        set('kit-status',t('打包失敗，請取消附加媒體或分開下載。','Could not pack files. Remove media or download separately.'));
      } finally {
        for(const el of all) el.disabled=false;
        loading=false;
      }
    }
    createCards();
    $('private-csv').onclick=()=>{if(report) save('INTERNAL-'+(demo?'DEMO-':'')+'costs.csv',costSheet(report,demo),'text/csv;charset=utf-8');};
    $('simulate').onclick=simulate;
    $('confirm-choice').onclick=()=>{
      review.confirm();
      showReview();
    };
    $('review-json').onclick=()=>{
      if(review.read()) save('INTERNAL-'+(demo?'DEMO-':'')+'review.json',review.read(),'application/json');
    };
    $('qty').oninput=$('currency').onchange=updateDesk;
    $('format').onchange=()=>{$('print-format').value=$('format').value;updateDesk();};
    $('print-format').onchange=()=>{$('format').value=$('print-format').value;updateDesk();};
    $('include-photo').onchange=$('include-clip').onchange=packetInfo;
    $('tile-pdf').onclick=$('paper-pdf').onclick=printPdf;
    $('kit').onclick=download;
    for(const l of ['zh','en']) $('rfq-'+l).onclick=()=>{draftLang=l;draft();};
    $('save-draft').onclick=()=>save(c.model+'-RFQ-'+draftLang+'.txt',bom+$('draft').value,'text/plain;charset=utf-8');
    $('copy-draft').onclick=async()=>{
      try {
        await navigator.clipboard.writeText($('draft').value);
        set('copy-note',t('已複製，尚未寄送。','Copied. Nothing sent.'));
      } catch {
        $('draft').select();
        set('copy-note',t('已選取，請用系統複製。','Selected. Use Copy.'));
      }
    };
    return {refresh};
  }
  const api=Object.freeze({kit,parts,reply,costSheet,reviewSession,init});
  if(node) module.exports=api;
  else globalThis.PlushFactory=api;
})();
