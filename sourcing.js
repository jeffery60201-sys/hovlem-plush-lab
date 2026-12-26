// SPDX-License-Identifier: MIT
// The internal quote comparison and factory inquiry share only quantity and currency.
(function () {
  'use strict';
  const commonJS = typeof module !== 'undefined' && module.exports;
  const motion = commonJS ? require('./motion.js') : globalThis.PlushMotion;

  function record(value, field) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new Error('Expected a ' + field + ' object.');
    }
    return value;
  }

  // Read decimal strings directly. In particular, an empty price is unknown.
  function number(value, label, low, high, places) {
    if (value == null) return null;
    if (typeof value === 'string') {
      value = value.trim();
      if (!value) return null;
      if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(value)) throw new Error(label + ' must be a decimal number.');
      const fraction = (value.split('.')[1] || '').replace(/0+$/, '');
      if (places != null && fraction.length > places) {
        throw new Error(label + ' allows at most ' + places + ' decimal places.');
      }
      value = Number(value);
    }
    if (!Number.isFinite(value) || value < low || value > high) {
      const range = low === Number.MIN_VALUE ? 'greater than 0 and at most ' + high : low + ' to ' + high;
      throw new Error(label + ' must be ' + range + '.');
    }
    if (places != null && (/e/i.test(String(value)) || (String(value).split('.')[1] || '').length > places)) {
      throw new Error(label + ' allows at most ' + places + ' decimal places.');
    }
    return value;
  }

  function request(options) {
    record(options, 'request');
    const qty = number(options.qty, 'Quantity', 1, 1000000, 0);
    const currency = options.currency === undefined ? 'USD' : options.currency;
    if (!['USD', 'CNY', 'TWD', 'EUR'].includes(currency)) {
      throw new Error('Choose one currency for both quotes (USD, CNY, TWD or EUR).');
    }
    return { qty, currency };
  }

  function estimate(config, w, h, d) {
    if (w == null || h == null || d == null || !config?.outline) return null;
    const fit = motion.fit({ ...config, motorW: w, motorH: h, motorD: d });
    if (!Number.isFinite(fit.requiredDepth) || !Number.isFinite(fit.widthMm)) {
      throw new Error('Check the outline, pivot, angle and shell dimensions.');
    }
    return fit;
  }

  function quote(config, input, qty, label) {
    const q = input == null ? {} : record(input, label + ' quote');
    const unit = number(q.unit, label + ' unit price', 0, 100000, 4);
    const sample = number(q.sample, label + ' sample fee', 0, 10000000, 2);
    const tooling = number(q.tooling, label + ' tooling fee', 0, 10000000, 2);
    const moq = number(q.moq, label + ' MOQ', 1, 1000000, 0);
    const [w,h,d] = ['w','h','d'].map(k => number(q[k], label + ' housing ' + k, Number.MIN_VALUE, 500));
    const fit = estimate(config, w, h, d);
    const orderQty = qty == null || moq == null ? null : Math.max(qty, moq);
    const extra = orderQty == null ? null : orderQty - qty;
    // Use 1/10000 units for prices and cents for fees. The largest extended
    // price is 10^15 subunits, so all integer operations remain exact.
    const fees = sample == null || tooling == null ? null : Math.round(sample * 100) + Math.round(tooling * 100);
    const goods = orderQty == null || unit == null ? null :
      Math.floor((Math.round(unit * 10000) * orderQty + 50) / 100);
    const total = fees == null || goods == null ? null : (goods + fees) / 100;
    return {
      unit, sample, tooling, moq, w, h, d, fit, orderQty, extra,
      upfront: fees == null ? null : fees / 100,
      subtotal: goods == null ? null : goods / 100,
      total, complete: total !== null && fit !== null
    };
  }

  function compare(config, options = {}) {
    const { qty, currency } = request(options);
    const stock = quote(config, options.stock, qty, 'Stock');
    const custom = quote(config, options.custom, qty, 'Custom');
    const delta = stock.total == null || custom.total == null ? null :
      (Math.round(custom.total * 100) - Math.round(stock.total * 100)) / 100;
    let preferred = null;
    if (stock.complete && custom.complete) {
      if (stock.fit.fits && (!custom.fit.fits || delta > 0)) preferred = 'stock';
      if (custom.fit.fits && (!stock.fit.fits || delta < 0)) preferred = 'custom';
    }

    // Independent of fit and target order size. Use unrounded unit savings
    // at constant prices, so cent rounding cannot make payback appear earlier.
    // With no higher-upfront/lower-price tradeoff there is no crossover.
    let breakEven = null, breakEvenOption = null;
    if ([stock,custom].every(q => q.moq != null && q.unit != null && q.upfront != null)) {
      const feeGap = Math.round(custom.upfront * 100) - Math.round(stock.upfront * 100);
      const saving = Math.round(stock.unit * 10000) - Math.round(custom.unit * 10000);
      if (feeGap && Math.sign(feeGap) === Math.sign(saving)) {
        breakEvenOption = feeGap > 0 ? 'custom' : 'stock';
        breakEven = Math.max(stock.moq, custom.moq, Math.ceil(feeGap * 100 / saving));
      }
    }
    return { qty, currency, stock, custom, delta, breakEven, breakEvenOption, preferred };
  }

  function features(c, zh) {
    const t = (cn, en) => zh ? cn : en;
    const lines = [];
    if (c.model === 'Maple') {
      lines.push(c.wave
        ? t('請評估點頭、雙臂搖鈴的連桿及活動空間，分項報價。', 'Check head nodding, bell travel and both arm linkages. Quote these effects separately.')
        : t('本次不需要點頭及手臂搖鈴動作。', 'Exclude head nodding and moving bell arms from the base sample.'));
      lines.push(t('請複核鹿角、圍巾和肩頸處的打版與干涉。', 'Check separate patterns and clearances for the antlers, scarf, neck and shoulders.'));
    } else if (c.model === 'Santa') {
      lines.push(c.wave
        ? t('請另報雙手揮動星星棒的傳動與道具費用，確認肩膀活動空間。', 'Price the waving arms and star wands separately and check shoulder clearance.')
        : t('本次不需要揮手傳動。', 'Exclude waving arm linkages from the base sample.'));
      if (c.sound) lines.push(t('請另評估嘴巴配合聲音開合的可行性。', 'Assess a sound-responsive jaw as a separate option.'));
    } else {
      lines.push(t('依整體搖擺估算，不含額外的手臂或嘴部傳動。', 'Quote whole-body rocking without separate arm or jaw linkages.'));
    }
    if (c.lights) {
      const led = c.model === 'Maple' ? t('鼻燈及鈴鐺燈效','nose and bell LEDs')
        : c.model === 'Santa' ? t('星星棒燈效','star wand LEDs') : t('燈效','lighting');
      lines.push(t('請另報' + led + '，並說明走線及供電方式。',
        'Quote ' + led + ' separately and explain wire routing and power requirements.'));
    } else lines.push(t('本次不含燈效。','Exclude lighting.'));
    lines.push(c.sound
      ? t('請另報喇叭、音效板和燒錄費，確認能否按一次按鈕同步啟動動作與 6 秒音訊，並告知音檔格式。',
        'Itemize the speaker, sound board and programming. Can one press trigger the motion and six-second audio together? Which audio formats do you accept?')
      : t('本次採靜音版本，不含喇叭和音效板。', 'Quote a silent version without speaker or sound board.'));
    return lines.join(' ');
  }

  function rfq(config, pattern, options, lang = 'en') {
    // Deliberately ignore both vendor records, notes, filenames and media.
    const { qty, currency } = request(options);
    if (qty == null) throw new Error('Enter the target quantity before drafting an inquiry.');
    const c = record(config, 'reference configuration');
    const p = record(pattern, 'pattern');
    const zh = lang === 'zh';
    if (!zh && lang !== 'en') throw new Error('Choose zh or en.');
    const models = ['Maple','Santa','Pip','Custom'];
    if (!models.includes(c.model)) throw new Error('Select a reference model.');
    for (const key of ['wave','lights','sound']) {
      if (typeof c[key] !== 'boolean') throw new Error('Confirm the ' + key + ' setting.');
    }
    // Only whitelisted, validated geometry can enter the external request.
    for (const key of ['height','depth','seam','opening','rpm','motorW','motorH','motorD']) {
      if (!Number.isFinite(c[key]) || c[key] <= 0) throw new Error('Check reference ' + key + '.');
    }
    for (const key of ['pivotX','pivotY','angle']) {
      if (!Number.isFinite(c[key]) || c[key] < 0 || c[key] > (key === 'angle' ? 25 : 1)) {
        throw new Error('Check reference ' + key + '.');
      }
    }
    if (!Number.isFinite(p.width) || p.width <= 0) throw new Error('Check pattern width.');
    const title = (zh ? ['麋鹿 Maple','聖誕老人','Pip','自訂造型'] :
      ['Maple the reindeer','Christmas Santa','Pip','Custom design'])[models.indexOf(c.model)];
    const mm = n => String(Math.round(n * 100) / 100);
    const size = mm(p.width) + ' × ' + mm(c.height) + ' mm';
    const housing = [c.motorW,c.motorH,c.motorD].map(mm).join(' × ') + ' mm';
    const pivot = mm(c.pivotX*100) + '% / ' + mm(c.pivotY*100) + '%';
    const motionSpec = '±' + mm(c.angle) + '° / ' + mm(c.rpm) + ' rpm';
    const units = qty.toLocaleString('en-US');
    const specification = features(c, zh);
    if (zh) return [
      '主旨｜' + title + ' 動態毛絨玩偶詢價與打樣（' + units + ' 件，' + currency + '）',
      '您好，',
      '我們想先用現成公版機芯做一件功能樣，確認動作和空間後再決定是否開模。請優先提供最接近需求的現成型號、尺寸圖及實拍影片。若需修改，請說明哪些動作可以簡化，並另列客製方案。',
      '1. 打樣參考',
      '平放縫線寬 × 高約 ' + size + '，側片厚度 ' + mm(c.depth) + ' mm，縫份 ' + mm(c.seam) + ' mm，返口 ' + mm(c.opening) + ' mm。這是試縫輪廓，請評估填棉後的尺寸與公差。',
      '參考機芯寬 × 高 × 深為 ' + housing + '。轉軸距輪廓左側 / 頂部為 ' + pivot + '。單側擺幅與曲柄轉速參考 ' + motionSpec + '。請確認實際可達擺幅、負載、噪音、供電及固定方式。',
      specification,
      '2. 結構與用料',
      '請提供可製造性評估及建議修改，列出面料材質、毛長、克重、填充物、輔料及包裝。請核對支架、活動件、配線與填棉的空間，並標出需要另打版或另開模的部位。預覽動作僅供討論。',
      '3. 請以 ' + currency + ' 分項報價',
      '請分列公版及客製版在 ' + units + ' 件、最低訂量與下一個數量折扣級距的單價。如目標數量低於最低訂量，請註明可接受的試單數量。請列明貿易條件、交貨地點、包裝、稅費和運費是否包含。',
      '請分列一次性樣品費、可退抵條件、模具及治具費、模具歸屬、付款條件和報價有效期。請分別列出打樣、改樣、開模及確認樣品後的量產交期，並提供功能與耐久測試建議。',
      '本次僅詢價，請先取得書面確認再安排收費打樣或開模。謝謝！'
    ].join('\n\n');
    return [
      'Subject: ' + title + ' animated plush | Sample and pricing request for ' + units + ' units (' + currency + ')',
      'Hello,',
      'Could you propose an existing mechanism for one working plush sample before we consider new tooling? Please send the closest stock model number, a dimensioned drawing and a short video of the actual mechanism. Identify any motions we could simplify and quote a custom alternative separately.',
      '1. Prototype references',
      'Flat seam width × height is approximately ' + size + ', with a ' + mm(c.depth) + ' mm gusset, ' +
        mm(c.seam) + ' mm seam allowance and ' + mm(c.opening) + ' mm turning gap. This is a trial silhouette. Please estimate finished dimensions and tolerances after stuffing.',
      'Reference housing (W × H × D) is ' + housing + '. Pivot from the left / top of the outline is ' + pivot +
        '. Target peak angle and crank speed are ' + motionSpec + '. Please confirm achievable travel, load, noise, power and mounting.',
      specification,
      '2. Construction and materials',
      'Please review manufacturability and suggest improvements. Specify fabric type, pile length, fabric weight, filling, trims and packaging. Check clearance for mounts, moving parts, wiring and stuffing. Identify any separate patterns or molds needed. The preview illustrates the concept only.',
      '3. Itemized pricing in ' + currency,
      'For stock and custom designs, please give the unit price at ' + units + ' units, your MOQ and the next volume break. If the target is below MOQ, can you offer a trial order? State trade terms, delivery point and whether packing, taxes and freight are included.',
      'List sample fees and credits, molds and fixtures, tooling ownership, payment terms and quote validity separately. Please give lead times for sampling, revisions, tooling and production after sample approval. Which function and endurance tests do you recommend?',
      'This is an inquiry only. Please wait for written approval before starting paid samples or tooling. Thank you.'
    ].join('\n\n');
  }

  const api = Object.freeze({ compare, rfq });
  if (commonJS) module.exports = api;
  else globalThis.PlushSourcing = api;
})();
