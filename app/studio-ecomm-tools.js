/* ===================================================
   OpenEcom AI · 3 Essential Listing Prep Tools
   1. Smart Cutout / Pure White Background (#panelMatting)
   2. Batch Target-Size Image Compression (#panelCompress)
   3. Long Product Detail Page Slicer (#panelSlice)
   =================================================== */
(function(){
  'use strict';

  function toast(msg, type, ms){
    if(window.showToast) window.showToast(msg, type || 'ok', ms || 2400);
    else if(window.StudioCache && StudioCache.showToast) StudioCache.showToast(type || 'ok', msg, ms || 2400);
  }

  function fmtBytes(b){
    const n = Number(b) || 0;
    if(n < 1024) return n + ' B';
    if(n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
    return (n / (1024 * 1024)).toFixed(2) + ' MB';
  }

  function escHtml(s){
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  }

  function loadImageFromUrl(url, crossOrigin){
    return new Promise((resolve, reject) => {
      const img = new Image();
      if(crossOrigin) img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Failed to load image'));
      img.src = url;
    });
  }

  function loadImageFromBlob(blob){
    return new Promise((resolve, reject) => {
      const u = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(u); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(u); reject(new Error('Unable to read this image file')); };
      img.src = u;
    });
  }

  function canvasToBlob(canvas, mime, quality){
    return new Promise((resolve, reject) => {
      canvas.toBlob(b => {
        if(b) resolve(b);
        else reject(new Error('Canvas export failed'));
      }, mime || 'image/png', quality);
    });
  }

  function triggerDownloadBlob(blob, filename){
    if(window.StudioSave && typeof StudioSave.saveBlob === 'function'){
      StudioSave.saveBlob(blob, filename);
      return;
    }
    const u = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = u;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 3000);
  }

  function baseNameOf(name){
    return String(name || 'image').replace(/\.[^.]+$/, '').replace(/[\\/:*?"<>|]/g, '_').trim() || 'image';
  }

  /* ===================================================
     Tool 1: One-Click Smart Cutout / Pure White Background (#panelMatting)
     =================================================== */
  const mt = {
    origFile: null,
    origImg: null,
    origUrl: '',
    cutoutCanvas: null, // Transparent cutout result (Canvas)
    busy: false,
    mode: 'ai',         // 'ai' | 'local'
    bgType: 'white',    // 'transparent' | 'white' | 'gray' | 'custom'
    customBg: '#f6f2ec',
    outSize: '800',     // 'orig' | '800' | '1000' | '1200'
    fillRatio: 0.85,    // Subject fill ratio (0 = keep original position without auto-centering)
    shadow: false,
    tolerance: 28,
    feather: 12,
    aiModel: 'gpt-image-2.5-sunburst',
    aiSize: '1K'
  };

  function mtSetStatus(kind, text){
    const el = document.getElementById('mtStatus');
    if(!el) return;
    if(!text){ el.style.display = 'none'; el.textContent = ''; return; }
    el.style.display = 'flex';
    el.style.whiteSpace = 'pre-line';
    el.className = 'ec-status ' + (kind || 'info');
    el.textContent = text;
  }

  function mtUpdateBtns(){
    const hasOrig = !!mt.origImg;
    const hasCut = !!mt.cutoutCanvas;
    const runBtn = document.getElementById('mtRunBtn');
    const dlBtn = document.getElementById('mtDlBtn');
    const presetBtn = document.getElementById('mtSavePresetBtn');
    const sendAiBtn = document.getElementById('mtSendAiBtn');
    const sendInpaintBtn = document.getElementById('mtSendInpaintBtn');
    if(runBtn){
      runBtn.disabled = !hasOrig || mt.busy;
      runBtn.textContent = mt.busy
        ? (mt.mode === 'ai' ? 'AI cutting out, please wait...' : 'Processing locally...')
        : (mt.mode === 'ai' ? 'One-Click AI Matting' : 'One-Click Fast Solid BG Removal');
    }
    if(dlBtn) dlBtn.disabled = !hasCut || mt.busy;
    if(presetBtn) presetBtn.disabled = !hasCut || mt.busy;
    if(sendAiBtn) sendAiBtn.disabled = !hasCut || mt.busy;
    if(sendInpaintBtn) sendInpaintBtn.disabled = !hasCut || mt.busy;

    const aiOpts = document.getElementById('mtAiOpts');
    const localOpts = document.getElementById('mtLocalOpts');
    if(aiOpts) aiOpts.style.display = mt.mode === 'ai' ? 'flex' : 'none';
    if(localOpts) localOpts.style.display = mt.mode === 'local' ? 'flex' : 'none';

    const customWrap = document.getElementById('mtCustomBgWrap');
    if(customWrap) customWrap.style.display = mt.bgType === 'custom' ? 'flex' : 'none';

    const shadowRow = document.getElementById('mtShadowRow');
    if(shadowRow) shadowRow.style.display = mt.bgType === 'transparent' ? 'none' : 'flex';
  }

  function mtFindAlphaBounds(canvas){
    const w = canvas.width, h = canvas.height;
    const ctx = canvas.getContext('2d');
    const data = ctx.getImageData(0, 0, w, h).data;
    let minX = w, minY = h, maxX = -1, maxY = -1;
    for(let y = 0; y < h; y++){
      const row = y * w * 4;
      for(let x = 0; x < w; x++){
        if(data[row + x * 4 + 3] > 14){
          if(x < minX) minX = x;
          if(x > maxX) maxX = x;
          if(y < minY) minY = y;
          if(y > maxY) maxY = y;
        }
      }
    }
    if(maxX < minX || maxY < minY) return { x: 0, y: 0, w: w, h: h };
    return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
  }

  function mtComposeResultCanvas(){
    if(!mt.cutoutCanvas) return null;
    const src = mt.cutoutCanvas;
    let outW = src.width, outH = src.height;
    if(mt.outSize !== 'orig'){
      const sz = parseInt(mt.outSize, 10) || 800;
      outW = sz; outH = sz;
    }
    const out = document.createElement('canvas');
    out.width = outW; out.height = outH;
    const ctx = out.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    if(mt.bgType !== 'transparent'){
      ctx.fillStyle = mt.bgType === 'white' ? '#ffffff'
        : mt.bgType === 'gray' ? '#f5f5f7'
        : (mt.customBg || '#ffffff');
      ctx.fillRect(0, 0, outW, outH);
    }

    if(mt.fillRatio > 0){
      const b = mtFindAlphaBounds(src);
      const maxW = outW * mt.fillRatio;
      const maxH = outH * mt.fillRatio;
      const scale = Math.min(maxW / b.w, maxH / b.h);
      const dw = Math.max(1, Math.round(b.w * scale));
      const dh = Math.max(1, Math.round(b.h * scale));
      const dx = Math.round((outW - dw) / 2);
      const dy = Math.round((outH - dh) / 2);

      if(mt.shadow && mt.bgType !== 'transparent'){
        ctx.save();
        const sCx = outW / 2;
        const sCy = Math.min(outH - 10, dy + dh - Math.max(2, dh * 0.02));
        const sRx = Math.max(24, dw * 0.36);
        const sRy = Math.max(6, Math.min(22, dh * 0.045));
        const grad = ctx.createRadialGradient(sCx, sCy, 2, sCx, sCy, sRx);
        grad.addColorStop(0, 'rgba(0,0,0,0.16)');
        grad.addColorStop(0.55, 'rgba(0,0,0,0.06)');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.translate(sCx, sCy);
        ctx.scale(1, sRy / sRx);
        ctx.beginPath();
        ctx.arc(0, 0, sRx, 0, Math.PI * 2);
        ctx.fillStyle = grad;
        ctx.fill();
        ctx.restore();
      }

      ctx.drawImage(src, b.x, b.y, b.w, b.h, dx, dy, dw, dh);
    } else {
      const scale = Math.min(outW / src.width, outH / src.height);
      const dw = Math.round(src.width * scale);
      const dh = Math.round(src.height * scale);
      ctx.drawImage(src, 0, 0, src.width, src.height, Math.round((outW - dw) / 2), Math.round((outH - dh) / 2), dw, dh);
    }
    return out;
  }

  function mtRenderStage(){
    const empty = document.getElementById('mtEmpty');
    const stage = document.getElementById('mtStage');
    const origEl = document.getElementById('mtOrigPreview');
    const resCanvas = document.getElementById('mtResCanvas');
    const resWrap = document.getElementById('mtResWrap');
    const resHint = document.getElementById('mtResEmptyHint');
    const metaEl = document.getElementById('mtMetaInfo');

    if(!mt.origImg){
      if(empty) empty.style.display = 'flex';
      if(stage) stage.style.display = 'none';
      mtUpdateBtns();
      return;
    }

    if(empty) empty.style.display = 'none';
    if(stage) stage.style.display = 'grid';
    if(origEl) origEl.src = mt.origUrl;

    if(mt.cutoutCanvas){
      const composed = mtComposeResultCanvas();
      if(resCanvas && composed){
        resCanvas.width = composed.width;
        resCanvas.height = composed.height;
        resCanvas.getContext('2d').drawImage(composed, 0, 0);
        resCanvas.style.display = 'block';
      }
      if(resHint) resHint.style.display = 'none';
      if(resWrap) resWrap.classList.toggle('checker', mt.bgType === 'transparent');
      if(metaEl && composed){
        metaEl.textContent = 'Original ' + mt.origImg.naturalWidth + '×' + mt.origImg.naturalHeight +
          '  → Output ' + composed.width + '×' + composed.height + ' px (' +
          (mt.bgType === 'transparent' ? 'Transparent PNG' : 'Solid BG') + ')';
      }
    } else {
      if(resCanvas) resCanvas.style.display = 'none';
      if(resHint) resHint.style.display = 'flex';
      if(resWrap) resWrap.classList.add('checker');
      if(metaEl){
        metaEl.textContent = 'Original ' + mt.origImg.naturalWidth + '×' + mt.origImg.naturalHeight + ' px · ' + fmtBytes(mt.origFile ? mt.origFile.size : 0);
      }
    }
    mtUpdateBtns();
  }

  function mtLocalFloodCutout(img, tolerance, feather){
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const ctx = cv.getContext('2d');
    ctx.drawImage(img, 0, 0, w, h);
    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;

    // Sample four corners average as reference background color
    const corners = [
      0,
      (w - 1) * 4,
      (h - 1) * w * 4,
      ((h - 1) * w + (w - 1)) * 4
    ];
    let bgR = 0, bgG = 0, bgB = 0;
    corners.forEach(idx => { bgR += d[idx]; bgG += d[idx + 1]; bgB += d[idx + 2]; });
    bgR /= 4; bgG /= 4; bgB /= 4;

    const tol = Math.max(4, Number(tolerance) || 28);
    const fth = Math.max(0, Number(feather) || 12);
    const hardDist = tol * 1.732;
    const softDist = (tol + fth) * 1.732;

    const visited = new Uint8Array(w * h);
    const bgMask = new Uint8Array(w * h);
    const queue = new Int32Array(w * h);
    let head = 0, tail = 0;

    function colorDist(pos){
      const o = pos * 4;
      const dr = d[o] - bgR, dg = d[o + 1] - bgG, db = d[o + 2] - bgB;
      return Math.sqrt(dr * dr + dg * dg + db * db);
    }

    function tryPush(x, y){
      const pos = y * w + x;
      if(visited[pos]) return;
      visited[pos] = 1;
      if(colorDist(pos) <= softDist){
        bgMask[pos] = 1;
        queue[tail++] = pos;
      }
    }

    for(let x = 0; x < w; x++){ tryPush(x, 0); tryPush(x, h - 1); }
    for(let y = 1; y < h - 1; y++){ tryPush(0, y); tryPush(w - 1, y); }

    while(head < tail){
      const pos = queue[head++];
      const x = pos % w;
      const y = (pos - x) / w;
      if(x > 0) tryPush(x - 1, y);
      if(x < w - 1) tryPush(x + 1, y);
      if(y > 0) tryPush(x, y - 1);
      if(y < h - 1) tryPush(x, y + 1);
    }

    for(let i = 0; i < w * h; i++){
      if(!bgMask[i]) continue;
      const dist = colorDist(i);
      const o = i * 4;
      if(dist <= hardDist){
        d[o + 3] = 0;
      } else if(softDist > hardDist){
        const ratio = (dist - hardDist) / (softDist - hardDist);
        d[o + 3] = Math.round(d[o + 3] * Math.min(1, Math.max(0, ratio)));
      }
    }
    ctx.putImageData(imgData, 0, 0);
    return cv;
  }

  async function mtRunAiCutout(){
    const base = (window.APP_CFG && window.APP_CFG.GRSAI_BASE) || 'https://grsaiapi.com';
    const key = (window.APP_CFG && window.APP_CFG.GRSAI_KEY) || '';
    if(typeof uploadWithFailover !== 'function'){
      throw new Error('Image upload module is not ready');
    }

    mtSetStatus('info', 'Uploading original image...');
    let upRes;
    if(typeof window.studioPrepareRefUpload === 'function' && mt.origFile){
      const prep = await window.studioPrepareRefUpload(mt.origFile, { img: mt.origImg });
      upRes = await uploadWithFailover(prep.uploadInput);
    } else {
      let w = mt.origImg.naturalWidth, h = mt.origImg.naturalHeight;
      const maxDim = 2048;
      if(w > maxDim || h > maxDim){
        if(w > h){ h = Math.round(h * maxDim / w); w = maxDim; }
        else { w = Math.round(w * maxDim / h); h = maxDim; }
      }
      const upCv = document.createElement('canvas');
      upCv.width = w; upCv.height = h;
      const upCtx = upCv.getContext('2d');
      upCtx.imageSmoothingEnabled = true;
      upCtx.imageSmoothingQuality = 'high';
      upCtx.fillStyle = '#ffffff';
      upCtx.fillRect(0, 0, w, h);
      upCtx.drawImage(mt.origImg, 0, 0, w, h);
      const b64 = upCv.toDataURL('image/jpeg', 0.93).split(',')[1];
      upRes = await uploadWithFailover(b64);
    }
    if(!upRes || !upRes.url) throw new Error('Original image upload failed');

    mtSetStatus('info', 'AI is removing background and generating HD transparent PNG (~15-35s)...');
    const prompt = 'Precisely isolate the core product subject from the image, completely removing all background and clutter to output a clean transparent-background PNG. Strictly preserve the original product silhouette, material lighting, colors, and packaging text or graphics unchanged, with crisp natural edges and no white halo; do not add any extra elements or shadows.';
    let resultUrl = '';
    if(typeof window.studioRunImageWithFallback === 'function'){
      const runRes = await window.studioRunImageWithFallback({
        model: mt.aiModel || 'gpt-image-2.5-sunburst',
        prompt: prompt,
        images: [upRes.url],
        aspectRatio: 'auto',
        size: mt.aiSize || '1K',
        quality: 'high',
        background: 'transparent',
        outputFormat: 'png'
      }, {
        onStatus: txt => mtSetStatus('info', txt),
        timeoutMs: 240000,
        pollIntervalMs: 2200
      });
      resultUrl = runRes.url;
    } else {
      const aiModel = mt.aiModel || 'gpt-image-2.5-sunburst';
      const body = {
        model: aiModel,
        prompt: prompt,
        images: [upRes.url],
        aspectRatio: 'auto',
        imageSize: mt.aiSize || '1K',
        background: 'transparent',
        replyType: 'async'
      };
      if(/^gpt-image-/i.test(aiModel)) body.quality = 'high';
      const r = await fetch(base + '/v1/api/generate', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      if(!r.ok) throw new Error('API request failed (HTTP ' + r.status + ')');
      const d = await r.json();
      resultUrl = (d.results && d.results[0] && d.results[0].url) || '';
      if(!resultUrl){
        if(!d.id) throw new Error(d.error || d.message || 'Failed to submit cutout task');
        const startTs = Date.now();
        while(true){
          await new Promise(res => setTimeout(res, 2200));
          const elapsed = Math.round((Date.now() - startTs) / 1000);
          if(elapsed > 180) throw new Error('Cutout timed out; please try again');
          mtSetStatus('info', 'AI is removing background and generating HD transparent PNG (elapsed ' + elapsed + ' s)...');
          const pr = await fetch(base + '/v1/api/result?id=' + encodeURIComponent(d.id), {
            headers: { 'Authorization': 'Bearer ' + key }
          });
          if(!pr.ok) continue;
          const pd = await pr.json().catch(() => null);
          if(!pd) continue;
          const st = String(pd.status || '').toLowerCase();
          if(pd.results && pd.results[0] && pd.results[0].url && (st === 'succeeded' || st === 'success' || !st)){
            resultUrl = pd.results[0].url;
            break;
          }
          if(st === 'failed' || st === 'violation' || st === 'error'){
            throw new Error(pd.error || 'AI cutout failed or did not pass');
          }
        }
      }
    }

    mtSetStatus('info', 'Fetching HD transparent result...');
    let resImg = null;
    try {
      const resp = await fetch(resultUrl);
      if(!resp.ok) throw new Error('HTTP ' + resp.status);
      const blob = await resp.blob();
      resImg = await loadImageFromBlob(blob);
    } catch(_){
      resImg = await loadImageFromUrl(resultUrl, true);
    }

    const cv = document.createElement('canvas');
    cv.width = resImg.naturalWidth || resImg.width;
    cv.height = resImg.naturalHeight || resImg.height;
    cv.getContext('2d').drawImage(resImg, 0, 0);
    return cv;
  }

  window.mtHandleFile = async function(file){
    if(!file) return;
    const isImg = (file.type && file.type.startsWith('image/')) || /\.(jpe?g|png|webp|bmp|gif|jfif)$/i.test(file.name || '');
    if(!isImg){ toast('Please select a JPG / PNG / WebP image file', 'warn', 3000); return; }
    try {
      const img = await loadImageFromBlob(file);
      if(mt.origUrl) URL.revokeObjectURL(mt.origUrl);
      mt.origFile = file;
      mt.origImg = img;
      mt.origUrl = URL.createObjectURL(file);
      mt.cutoutCanvas = null;
      mtSetStatus('', '');
      mtRenderStage();
    } catch(e){
      toast('Failed to load image:' + e.message, 'err', 3000);
    }
  };

  window.mtSetMode = function(m){
    mt.mode = m === 'local' ? 'local' : 'ai';
    document.querySelectorAll('#panelMatting [data-mt-mode]').forEach(b => b.classList.toggle('on', b.dataset.mtMode === mt.mode));
    mtUpdateBtns();
  };

  window.mtSetBg = function(bg){
    mt.bgType = bg;
    document.querySelectorAll('#panelMatting [data-mt-bg]').forEach(b => b.classList.toggle('on', b.dataset.mtBg === bg));
    mtRenderStage();
  };

  window.mtSetCustomBg = function(val){
    mt.customBg = val || '#ffffff';
    mt.bgType = 'custom';
    document.querySelectorAll('#panelMatting [data-mt-bg]').forEach(b => b.classList.toggle('on', b.dataset.mtBg === 'custom'));
    mtRenderStage();
  };

  window.mtSetSize = function(sz){
    mt.outSize = sz;
    document.querySelectorAll('#panelMatting [data-mt-size]').forEach(b => b.classList.toggle('on', b.dataset.mtSize === sz));
    mtRenderStage();
  };

  window.mtSetRatio = function(r){
    mt.fillRatio = parseFloat(r) || 0;
    const lbl = document.getElementById('mtRatioVal');
    if(lbl) lbl.textContent = mt.fillRatio > 0 ? Math.round(mt.fillRatio * 100) + '%' : 'Keep Position';
    mtRenderStage();
  };

  window.mtToggleShadow = function(checked){
    mt.shadow = !!checked;
    mtRenderStage();
  };

  window.mtUpdateLocalParams = function(){
    const t = document.getElementById('mtTol');
    const f = document.getElementById('mtFth');
    if(t){ mt.tolerance = parseInt(t.value, 10) || 28; const v = document.getElementById('mtTolVal'); if(v) v.textContent = mt.tolerance; }
    if(f){ mt.feather = parseInt(f.value, 10) || 12; const v = document.getElementById('mtFthVal'); if(v) v.textContent = mt.feather; }
    if(mt.mode === 'local' && mt.origImg && mt.cutoutCanvas && !mt.busy){
      mt.cutoutCanvas = mtLocalFloodCutout(mt.origImg, mt.tolerance, mt.feather);
      mtRenderStage();
    }
  };

  window.mtRun = async function(){
    if(!mt.origImg || mt.busy) return;
    mt.busy = true;
    mtUpdateBtns();
    try {
      if(mt.mode === 'local'){
        mtSetStatus('info', 'Removing solid background by edge tolerance...');
        await new Promise(r => setTimeout(r, 20));
        mt.cutoutCanvas = mtLocalFloodCutout(mt.origImg, mt.tolerance, mt.feather);
        mtSetStatus('ok', 'Local cutout complete; adjust tolerance slider or switch background/size');
        toast('Local cutout complete', 'ok', 2000);
      } else {
        const msel = document.getElementById('mtAiModel');
        const ssel = document.getElementById('mtAiSize');
        if(msel) mt.aiModel = msel.value;
        if(ssel) mt.aiSize = ssel.value;
        mt.cutoutCanvas = await mtRunAiCutout();
        mtSetStatus('ok', 'AI cutout complete! Switch between transparent / pure white background or send to reference presets');
        toast('AI smart cutout complete', 'ok', 2200);
      }
      mtRenderStage();
    } catch(err){
      console.error('Matting failed:', err);
      mtSetStatus('err', 'Cutout failed:' + (err && err.message ? err.message : err));
      toast('Cutout failed:' + (err && err.message ? err.message : err), 'err', 4200);
    } finally {
      mt.busy = false;
      mtUpdateBtns();
    }
  };

  async function mtExportCurrentBlob(){
    const cv = mtComposeResultCanvas();
    if(!cv) return null;
    const isPng = mt.bgType === 'transparent';
    const mime = isPng ? 'image/png' : 'image/jpeg';
    const ext = isPng ? '.png' : '.jpg';
    const blob = await canvasToBlob(cv, mime, isPng ? undefined : 0.94);
    const suffix = mt.bgType === 'transparent' ? '_transparent' : (mt.bgType === 'white' ? '_white_bg' : '_custom_bg');
    const name = baseNameOf(mt.origFile ? mt.origFile.name : 'Product Image') + suffix + ext;
    return { blob, mime, name };
  }

  window.mtDownload = async function(){
    const out = await mtExportCurrentBlob();
    if(!out) return;
    triggerDownloadBlob(out.blob, out.name);
    toast('Exported' + out.name + '] (' + fmtBytes(out.blob.size) + ')', 'ok', 2200);
  };

  window.mtSaveToPreset = async function(){
    if(!window.StudioRefPresets || typeof StudioRefPresets.addFiles !== 'function'){
      toast('Reference preset module is not ready', 'err', 2500);
      return;
    }
    const out = await mtExportCurrentBlob();
    if(!out) return;
    const file = new File([out.blob], out.name, { type: out.mime, lastModified: Date.now() });
    await StudioRefPresets.addFiles([file]);
  };

  window.mtSendTo = async function(target){
    const out = await mtExportCurrentBlob();
    if(!out) return;
    const file = new File([out.blob], out.name, { type: out.mime, lastModified: Date.now() });
    if(target === 'ai'){
      if(typeof switchToolPanel === 'function') switchToolPanel('ai');
      if(typeof processImageFiles === 'function') processImageFiles([file]);
      toast('Sent to AI Image reference slot', 'ok', 2000);
    } else if(target === 'inpaint'){
      if(typeof switchToolPanel === 'function') switchToolPanel('inpaint');
      if(typeof ipHandleFile === 'function') ipHandleFile(file);
      toast('Sent to Inpaint canvas', 'ok', 2000);
    }
  };

  window.mtClear = function(){
    if(mt.origUrl) URL.revokeObjectURL(mt.origUrl);
    mt.origFile = null; mt.origImg = null; mt.origUrl = ''; mt.cutoutCanvas = null;
    mtSetStatus('', '');
    mtRenderStage();
  };

  /* ===================================================
     Tool 2: Batch Target-Size Image Compression (#panelCompress)
     =================================================== */
  const cp = {
    items: [], // { id, file, origUrl, origSize, w, h, status, outBlob, outUrl, outSize, outW, outH, outName, note }
    targetKB: 500,
    format: 'auto', // 'auto' (jpeg) | 'webp' | 'keep'
    maxDim: 0,      // 0 = Unlimited
    busy: false
  };

  function cpPickMime(origType){
    if(cp.format === 'webp') return 'image/webp';
    if(cp.format === 'keep'){
      if(origType === 'image/png' || origType === 'image/webp' || origType === 'image/jpeg') return origType;
    }
    return 'image/jpeg';
  }

  function cpExtForMime(mime){
    if(mime === 'image/webp') return '.webp';
    if(mime === 'image/png') return '.png';
    return '.jpg';
  }

  async function cpCompressSingle(file, targetBytes, maxDim, formatMode){
    const img = await loadImageFromBlob(file);
    let w = img.naturalWidth || img.width;
    let h = img.naturalHeight || img.height;
    const origW = w, origH = h;

    const needResize = maxDim > 0 && (w > maxDim || h > maxDim);
    const outMime = cpPickMime(file.type || 'image/jpeg');
    const sameFormat = (formatMode === 'keep') || (file.type === outMime);

    // Already within target size and no resize/reformat needed; keep original quality
    if(file.size <= targetBytes && !needResize && sameFormat){
      return {
        blob: file,
        w: origW,
        h: origH,
        mime: file.type || outMime,
        note: 'Already under target (lossless kept)'
      };
    }

    if(needResize){
      if(w > h){ h = Math.max(1, Math.round(h * maxDim / w)); w = maxDim; }
      else { w = Math.max(1, Math.round(w * maxDim / h)); h = maxDim; }
    }

    const cv = document.createElement('canvas');
    const ctx = cv.getContext('2d');

    async function renderAt(tw, th, mime, q){
      cv.width = tw; cv.height = th;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      if(mime === 'image/jpeg'){
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, tw, th);
      } else {
        ctx.clearRect(0, 0, tw, th);
      }
      ctx.drawImage(img, 0, 0, tw, th);
      return await canvasToBlob(cv, mime, q);
    }

    // PNG ignores quality parameter; progressively downscale or convert to JPG if size reduction is needed
    const effectiveMime = (outMime === 'image/png' && file.size > targetBytes) ? 'image/jpeg' : outMime;
    let bestBlob = null;
    let curW = w, curH = h;

    for(let scaleTry = 0; scaleTry < 6; scaleTry++){
      // Try high quality 0.92 first
      const highBlob = await renderAt(curW, curH, effectiveMime, 0.92);
      if(highBlob.size <= targetBytes){
        bestBlob = highBlob;
        break;
      }
      // Try lowest acceptable quality 0.14
      const lowBlob = await renderAt(curW, curH, effectiveMime, 0.14);
      if(lowBlob.size > targetBytes){
        // Still over limit at lowest quality -> downscale proportionally and retry
        bestBlob = lowBlob;
        const ratio = Math.max(0.65, Math.min(0.86, Math.sqrt(targetBytes / lowBlob.size) * 0.95));
        curW = Math.max(120, Math.round(curW * ratio));
        curH = Math.max(120, Math.round(curH * ratio));
        continue;
      }
      // Binary search in [0.14, 0.92] for size <= targetBytes (highest quality)
      let lo = 0.14, hi = 0.92;
      bestBlob = lowBlob;
      for(let iter = 0; iter < 7; iter++){
        const mid = (lo + hi) / 2;
        const b = await renderAt(curW, curH, effectiveMime, mid);
        if(b.size <= targetBytes){
          bestBlob = b;
          lo = mid;
        } else {
          hi = mid;
        }
      }
      break;
    }

    const note = (curW !== origW || curH !== origH)
      ? ('Compressed and resized to ' + curW + '×' + curH)
      : 'Quality-first target-size fit';

    return {
      blob: bestBlob,
      w: curW,
      h: curH,
      mime: effectiveMime,
      note: note
    };
  }

  function cpRender(){
    const empty = document.getElementById('cpEmpty');
    const listWrap = document.getElementById('cpListWrap');
    const listEl = document.getElementById('cpList');
    const sumEl = document.getElementById('cpSummary');
    const runBtn = document.getElementById('cpRunBtn');
    const zipBtn = document.getElementById('cpZipBtn');
    const clrBtn = document.getElementById('cpClearBtn');

    const total = cp.items.length;
    const doneItems = cp.items.filter(it => it.status === 'done' && it.outBlob);

    if(runBtn){
      runBtn.disabled = !total || cp.busy;
      runBtn.textContent = cp.busy ? 'Batch compressing...' : ('Compress All (' + total + ' imgs)');
    }
    if(zipBtn) zipBtn.disabled = !doneItems.length || cp.busy;
    if(clrBtn) clrBtn.disabled = !total || cp.busy;

    if(!total){
      if(empty) empty.style.display = 'flex';
      if(listWrap) listWrap.style.display = 'none';
      return;
    }
    if(empty) empty.style.display = 'none';
    if(listWrap) listWrap.style.display = 'flex';

    const origSum = cp.items.reduce((s, x) => s + (x.origSize || 0), 0);
    const outSum = doneItems.reduce((s, x) => s + (x.outSize || 0), 0);
    const savedPct = (doneItems.length && origSum > 0)
      ? Math.max(0, Math.round((1 - outSum / doneItems.reduce((s, x) => s + (x.origSize || 0), 0)) * 100))
      : 0;

    if(sumEl){
      sumEl.innerHTML = 'Total <b>' + total + '</b> files · Done <b>' + doneItems.length + '</b> files · Original <b>' + fmtBytes(origSum) + '</b>' +
        (doneItems.length ? (' → Compressed <b>' + fmtBytes(outSum) + '</b> <span class="ec-badge-ok">Saved ' + savedPct + '%</span>') : '');
    }

    if(!listEl) return;
    listEl.innerHTML = cp.items.map(it => {
      let stHtml = '<span class="ec-pill-wait">Pending</span>';
      if(it.status === 'working'){
        stHtml = '<span class="ec-pill-work">Compressing...</span>';
      } else if(it.status === 'done'){
        const pct = it.origSize > 0 ? Math.round((1 - it.outSize / it.origSize) * 100) : 0;
        const pctTxt = pct > 0 ? ('-' + pct + '%') : 'Lossless';
        stHtml = '<span class="ec-pill-ok">' + fmtBytes(it.outSize) + ' (' + pctTxt + ')</span>';
      } else if(it.status === 'err'){
        stHtml = '<span class="ec-pill-err">' + escHtml(it.note || 'Failed') + '</span>';
      }

      return '<div class="cp-row">' +
        '<img class="cp-thumb" src="' + escHtml(it.outUrl || it.origUrl) + '" alt="">' +
        '<div class="cp-info">' +
          '<div class="cp-name" title="' + escHtml(it.file.name) + '">' + escHtml(it.file.name) + '</div>' +
          '<div class="cp-sub">' +
            '<span>Original ' + fmtBytes(it.origSize) + (it.w ? (' · ' + it.w + '×' + it.h) : '') + '</span>' +
            (it.note && it.status === 'done' ? ('<span> · ' + escHtml(it.note) + '</span>') : '') +
          '</div>' +
        '</div>' +
        '<div class="cp-right">' +
          stHtml +
          (it.status === 'done' && it.outBlob ? '<button type="button" class="ec-mini-btn" onclick="cpDownloadOne(\'' + it.id + '\')">Download</button>' : '') +
          '<button type="button" class="ec-mini-btn del" onclick="cpRemoveOne(\'' + it.id + '\')" title="Remove">×</button>' +
        '</div>' +
      '</div>';
    }).join('');
  }

  window.cpAddFiles = function(files){
    const raw = Array.from(files || []);
    if(!raw.length) return;
    let added = 0;
    raw.forEach(f => {
      const isImg = (f.type && f.type.startsWith('image/')) || /\.(jpe?g|png|webp|bmp|jfif)$/i.test(f.name || '');
      if(!isImg) return;
      const item = {
        id: 'cp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        file: f,
        origUrl: URL.createObjectURL(f),
        origSize: f.size,
        w: 0, h: 0,
        status: 'pending',
        outBlob: null, outUrl: '', outSize: 0, outW: 0, outH: 0, outName: '', note: ''
      };
      cp.items.push(item);
      added++;
      loadImageFromBlob(f).then(im => {
        item.w = im.naturalWidth; item.h = im.naturalHeight;
        cpRender();
      }).catch(() => {});
    });
    if(!added){ toast('Please select valid image files (JPG / PNG / WebP)', 'warn', 2600); return; }
    cpRender();
  };

  window.cpSetTarget = function(kb){
    const n = Math.max(30, Math.min(20480, parseInt(kb, 10) || 500));
    cp.targetKB = n;
    const inp = document.getElementById('cpTargetInput');
    if(inp && Number(inp.value) !== n) inp.value = String(n);
    document.querySelectorAll('#panelCompress [data-cp-kb]').forEach(b => b.classList.toggle('on', Number(b.dataset.cpKb) === n));
  };

  window.cpSetFormat = function(fmt){
    cp.format = fmt || 'auto';
    document.querySelectorAll('#panelCompress [data-cp-fmt]').forEach(b => b.classList.toggle('on', b.dataset.cpFmt === cp.format));
  };

  window.cpSetMaxDim = function(dim){
    cp.maxDim = parseInt(dim, 10) || 0;
    document.querySelectorAll('#panelCompress [data-cp-dim]').forEach(b => b.classList.toggle('on', Number(b.dataset.cpDim) === cp.maxDim));
  };

  window.cpRunAll = async function(){
    if(!cp.items.length || cp.busy) return;
    cp.busy = true;
    const targetBytes = Math.max(30, cp.targetKB) * 1024;
    let okCount = 0;
    cpRender();

    for(const it of cp.items){
      it.status = 'working';
      cpRender();
      try {
        const res = await cpCompressSingle(it.file, targetBytes, cp.maxDim, cp.format);
        if(it.outUrl) URL.revokeObjectURL(it.outUrl);
        it.outBlob = res.blob;
        it.outUrl = URL.createObjectURL(res.blob);
        it.outSize = res.blob.size;
        it.outW = res.w;
        it.outH = res.h;
        it.outName = baseNameOf(it.file.name) + cpExtForMime(res.mime);
        it.note = res.note;
        it.status = 'done';
        okCount++;
      } catch(e){
        it.status = 'err';
        it.note = e && e.message ? e.message : 'Processing failed';
      }
      cpRender();
    }

    cp.busy = false;
    cpRender();
    toast('Batch compression complete: processed ' + okCount + ' / ' + cp.items.length + ' slices', 'ok', 2600);
  };

  window.cpDownloadOne = function(id){
    const it = cp.items.find(x => x.id === id);
    if(!it || !it.outBlob) return;
    triggerDownloadBlob(it.outBlob, it.outName || it.file.name);
  };

  window.cpDownloadZip = async function(){
    const done = cp.items.filter(x => x.status === 'done' && x.outBlob);
    if(!done.length) return;
    if(typeof JSZip === 'undefined'){
      toast('ZIP packager not loaded; please download files individually', 'err', 3000);
      return;
    }
    const zip = new JSZip();
    const usedNames = {};
    done.forEach(it => {
      let name = it.outName || it.file.name;
      if(usedNames[name]){
        usedNames[name]++;
        const dot = name.lastIndexOf('.');
        name = dot > 0 ? (name.slice(0, dot) + '_' + usedNames[name] + name.slice(dot)) : (name + '_' + usedNames[name]);
      } else {
        usedNames[name] = 1;
      }
      zip.file(name, it.outBlob);
    });
    const blob = await zip.generateAsync({ type: 'blob' });
    const fname = 'compressed_' + cp.targetKB + 'KB_max_' + done.length + '_files.zip';
    triggerDownloadBlob(blob, fname);
    toast('Downloaded ZIP with ' + done.length + ' compressed images', 'ok', 2400);
  };

  window.cpRemoveOne = function(id){
    const idx = cp.items.findIndex(x => x.id === id);
    if(idx < 0) return;
    const it = cp.items[idx];
    if(it.origUrl) URL.revokeObjectURL(it.origUrl);
    if(it.outUrl) URL.revokeObjectURL(it.outUrl);
    cp.items.splice(idx, 1);
    cpRender();
  };

  window.cpClear = function(){
    cp.items.forEach(it => {
      if(it.origUrl) URL.revokeObjectURL(it.origUrl);
      if(it.outUrl) URL.revokeObjectURL(it.outUrl);
    });
    cp.items = [];
    cpRender();
  };

  /* ===================================================
     Tool 3: Long Product Detail Page Slicer (#panelSlice)
     =================================================== */
  const sl = {
    file: null,
    img: null,
    url: '',
    outWidth: 0,     // 0 = Keep original width, 790 / 800
    mode: 'height',  // 'height' | 'count'
    sliceHeight: 1200,
    sliceCount: 5,
    format: 'jpg92', // 'jpg92' | 'jpg85' | 'png'
    prefix: '',
    cuts: []         // Cut-line Y coordinates in output space (ascending, excluding 0 and totalH)
  };

  function slOutputDims(){
    if(!sl.img) return { w: 0, h: 0 };
    const nw = sl.img.naturalWidth || sl.img.width;
    const nh = sl.img.naturalHeight || sl.img.height;
    const w = sl.outWidth > 0 ? sl.outWidth : nw;
    const h = Math.max(1, Math.round(nh * (w / nw)));
    return { w, h };
  }

  function slRecalcAutoCuts(){
    const { h } = slOutputDims();
    if(!h){ sl.cuts = []; return; }
    const cuts = [];
    if(sl.mode === 'count'){
      const n = Math.max(2, Math.min(50, parseInt(sl.sliceCount, 10) || 5));
      for(let i = 1; i < n; i++){
        const y = Math.round(h * i / n);
        if(y > 20 && y < h - 20) cuts.push(y);
      }
    } else {
      const step = Math.max(100, Math.min(10000, parseInt(sl.sliceHeight, 10) || 1200));
      for(let y = step; y < h - 20; y += step){
        cuts.push(Math.round(y));
      }
    }
    sl.cuts = cuts;
  }

  function slGetSegments(){
    const { w, h } = slOutputDims();
    if(!h) return [];
    const sorted = sl.cuts.filter(y => y > 10 && y < h - 10).sort((a, b) => a - b);
    const pts = [0].concat(sorted).concat([h]);
    const segs = [];
    for(let i = 0; i < pts.length - 1; i++){
      segs.push({ index: i + 1, y0: pts[i], y1: pts[i + 1], h: pts[i + 1] - pts[i], w: w });
    }
    return segs;
  }

  function slRender(){
    const empty = document.getElementById('slEmpty');
    const stageWrap = document.getElementById('slStageWrap');
    const imgEl = document.getElementById('slPreviewImg');
    const overlay = document.getElementById('slOverlay');
    const metaEl = document.getElementById('slMeta');
    const segListEl = document.getElementById('slSegList');
    const zipBtn = document.getElementById('slZipBtn');

    const has = !!sl.img;
    if(zipBtn) zipBtn.disabled = !has;

    const hBox = document.getElementById('slHeightBox');
    const cBox = document.getElementById('slCountBox');
    if(hBox) hBox.style.display = sl.mode === 'height' ? 'block' : 'none';
    if(cBox) cBox.style.display = sl.mode === 'count' ? 'block' : 'none';

    if(!has){
      if(empty) empty.style.display = 'flex';
      if(stageWrap) stageWrap.style.display = 'none';
      if(metaEl) metaEl.textContent = 'Upload a long image to preview cut lines automatically';
      if(segListEl) segListEl.innerHTML = '';
      return;
    }

    if(empty) empty.style.display = 'none';
    if(stageWrap) stageWrap.style.display = 'block';
    if(imgEl && imgEl.src !== sl.url) imgEl.src = sl.url;

    const dims = slOutputDims();
    const segs = slGetSegments();
    if(metaEl){
      metaEl.innerHTML = 'Original <b>' + sl.img.naturalWidth + '×' + sl.img.naturalHeight + '</b> → Output width <b>' + dims.w + 'px</b> · Total slices <b>' + segs.length + '</b> slices';
    }

    // Render interactive cut-line overlay
    if(overlay){
      let html = '';
      segs.forEach(s => {
        const topPct = (s.y0 / dims.h * 100).toFixed(4);
        html += '<div class="sl-seg-tag" style="top:' + topPct + '%">#' + String(s.index).padStart(2, '0') + ' · ' + s.w + '×' + s.h + '</div>';
      });
      sl.cuts.forEach((y, idx) => {
        const pct = (y / dims.h * 100).toFixed(4);
        html += '<div class="sl-cut-line" data-cut-idx="' + idx + '" style="top:' + pct + '%" title="Drag up/down to adjust cut; double-click to remove">' +
          '<span class="sl-cut-badge">Cut ' + (idx + 1) + ' · ' + y + 'px</span>' +
        '</div>';
      });
      overlay.innerHTML = html;

      // Bind cut-line drag & double-click remove
      overlay.querySelectorAll('.sl-cut-line').forEach(lineEl => {
        const cutIdx = parseInt(lineEl.dataset.cutIdx, 10);
        lineEl.addEventListener('dblclick', e => {
          e.stopPropagation();
          sl.cuts.splice(cutIdx, 1);
          slRender();
          toast('Removed cut line ' + (cutIdx + 1), 'ok', 1600);
        });
        lineEl.addEventListener('pointerdown', e => {
          if(e.button !== 0) return;
          e.preventDefault();
          e.stopPropagation();
          const rect = overlay.getBoundingClientRect();
          if(!rect.height) return;
          lineEl.classList.add('dragging');
          const onMove = ev => {
            const relY = Math.max(0.01, Math.min(0.99, (ev.clientY - rect.top) / rect.height));
            const newY = Math.round(relY * dims.h);
            sl.cuts[cutIdx] = Math.max(20, Math.min(dims.h - 20, newY));
            lineEl.style.top = (sl.cuts[cutIdx] / dims.h * 100).toFixed(4) + '%';
            const bd = lineEl.querySelector('.sl-cut-badge');
            if(bd) bd.textContent = 'Cut ' + (cutIdx + 1) + ' · ' + sl.cuts[cutIdx] + 'px';
          };
          const onUp = () => {
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
            sl.cuts.sort((a, b) => a - b);
            slRender();
          };
          window.addEventListener('pointermove', onMove);
          window.addEventListener('pointerup', onUp);
        });
      });
    }

    // Left slice list (supports single-slice export)
    if(segListEl){
      segListEl.innerHTML = segs.map(s =>
        '<div class="sl-seg-row">' +
          '<span><b>#' + String(s.index).padStart(2, '0') + '</b> · ' + s.w + '×' + s.h + ' px</span>' +
          '<button type="button" class="ec-mini-btn" onclick="slDownloadOne(' + (s.index - 1) + ')">Export Slice</button>' +
        '</div>'
      ).join('');
    }
  }

  async function slRenderSegmentBlob(seg){
    const dims = slOutputDims();
    const scaleToSrc = sl.img.naturalHeight / dims.h;
    const sy = seg.y0 * scaleToSrc;
    const sh = seg.h * scaleToSrc;

    const cv = document.createElement('canvas');
    cv.width = seg.w;
    cv.height = Math.max(1, seg.h);
    const ctx = cv.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const isPng = sl.format === 'png';
    if(!isPng){
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, cv.width, cv.height);
    }
    ctx.drawImage(sl.img, 0, sy, sl.img.naturalWidth, sh, 0, 0, cv.width, cv.height);

    const mime = isPng ? 'image/png' : 'image/jpeg';
    const q = sl.format === 'jpg85' ? 0.85 : 0.92;
    const ext = isPng ? '.png' : '.jpg';
    const blob = await canvasToBlob(cv, mime, isPng ? undefined : q);
    const prefix = (sl.prefix || baseNameOf(sl.file ? sl.file.name : 'Detail')).replace(/[\\/:*?"<>|]/g, '_');
    const name = prefix + '_' + String(seg.index).padStart(2, '0') + ext;
    return { blob, name };
  }

  window.slHandleFile = async function(file){
    if(!file) return;
    const isImg = (file.type && file.type.startsWith('image/')) || /\.(jpe?g|png|webp|bmp|jfif)$/i.test(file.name || '');
    if(!isImg){ toast('Please select a valid image file', 'warn', 2600); return; }
    try {
      const img = await loadImageFromBlob(file);
      if(sl.url) URL.revokeObjectURL(sl.url);
      sl.file = file;
      sl.img = img;
      sl.url = URL.createObjectURL(file);
      sl.prefix = baseNameOf(file.name);
      const pInp = document.getElementById('slPrefixInput');
      if(pInp) pInp.value = sl.prefix;
      slRecalcAutoCuts();
      slRender();
      toast('Loaded long image (' + img.naturalWidth + '×' + img.naturalHeight + '); drag red lines to fine-tune cuts', 'ok', 2600);
    } catch(e){
      toast('Failed to read image:' + e.message, 'err', 3000);
    }
  };

  window.slSetWidth = function(w){
    const parsed = parseInt(w, 10) || 0;
    sl.outWidth = parsed === 750 ? 790 : parsed;
    document.querySelectorAll('#panelSlice [data-sl-w]').forEach(b => b.classList.toggle('on', Number(b.dataset.slW) === sl.outWidth));
    slRecalcAutoCuts();
    slRender();
  };

  window.slSetMode = function(m){
    sl.mode = m === 'count' ? 'count' : 'height';
    document.querySelectorAll('#panelSlice [data-sl-mode]').forEach(b => b.classList.toggle('on', b.dataset.slMode === sl.mode));
    slRecalcAutoCuts();
    slRender();
  };

  window.slSetHeight = function(h){
    sl.sliceHeight = Math.max(100, Math.min(10000, parseInt(h, 10) || 1200));
    const inp = document.getElementById('slHeightInput');
    if(inp && Number(inp.value) !== sl.sliceHeight) inp.value = String(sl.sliceHeight);
    document.querySelectorAll('#panelSlice [data-sl-h]').forEach(b => b.classList.toggle('on', Number(b.dataset.slH) === sl.sliceHeight));
    slRecalcAutoCuts();
    slRender();
  };

  window.slSetCount = function(c){
    sl.sliceCount = Math.max(2, Math.min(50, parseInt(c, 10) || 5));
    const inp = document.getElementById('slCountInput');
    if(inp && Number(inp.value) !== sl.sliceCount) inp.value = String(sl.sliceCount);
    document.querySelectorAll('#panelSlice [data-sl-c]').forEach(b => b.classList.toggle('on', Number(b.dataset.slC) === sl.sliceCount));
    slRecalcAutoCuts();
    slRender();
  };

  window.slSetFormat = function(fmt){
    sl.format = fmt || 'jpg92';
    document.querySelectorAll('#panelSlice [data-sl-fmt]').forEach(b => b.classList.toggle('on', b.dataset.slFmt === sl.format));
  };

  window.slSetPrefix = function(v){
    sl.prefix = String(v || '').trim();
  };

  window.slAddCutAtClick = function(e){
    if(!sl.img || e.target.closest('.sl-cut-line')) return;
    const overlay = document.getElementById('slOverlay');
    if(!overlay) return;
    const rect = overlay.getBoundingClientRect();
    if(!rect.height) return;
    const dims = slOutputDims();
    const relY = Math.max(0.01, Math.min(0.99, (e.clientY - rect.top) / rect.height));
    const y = Math.round(relY * dims.h);
    if(y < 20 || y > dims.h - 20) return;
    if(sl.cuts.some(c => Math.abs(c - y) < 16)) return;
    sl.cuts.push(y);
    sl.cuts.sort((a, b) => a - b);
    slRender();
  };

  window.slResetCuts = function(){
    slRecalcAutoCuts();
    slRender();
    toast('Reset cut lines to current settings', 'ok', 1600);
  };

  window.slDownloadOne = async function(segIdx){
    const segs = slGetSegments();
    const seg = segs[segIdx];
    if(!seg) return;
    const out = await slRenderSegmentBlob(seg);
    triggerDownloadBlob(out.blob, out.name);
  };

  window.slDownloadZip = async function(){
    const segs = slGetSegments();
    if(!segs.length) return;
    if(typeof JSZip === 'undefined'){
      toast('ZIP packager not loaded', 'err', 3000);
      return;
    }
    const zipBtn = document.getElementById('slZipBtn');
    if(zipBtn){ zipBtn.disabled = true; zipBtn.textContent = 'Slicing and packing ZIP...'; }
    try {
      const zip = new JSZip();
      for(const seg of segs){
        const out = await slRenderSegmentBlob(seg);
        zip.file(out.name, out.blob);
      }
      const blob = await zip.generateAsync({ type: 'blob' });
      const prefix = (sl.prefix || 'detail_slices').replace(/[\\/:*?"<>|]/g, '_');
      triggerDownloadBlob(blob, prefix + '_' + segs.length + '_slices.zip');
      toast('Slicing complete, total ' + segs.length + ' slices', 'ok', 2600);
    } catch(e){
      toast('Slice export failed:' + e.message, 'err', 3500);
    } finally {
      if(zipBtn){ zipBtn.disabled = false; zipBtn.textContent = 'Download All Slices as ZIP'; }
    }
  };

  window.slClear = function(){
    if(sl.url) URL.revokeObjectURL(sl.url);
    sl.file = null; sl.img = null; sl.url = ''; sl.cuts = [];
    slRender();
  };

  /* ===================================================
     Unified Event Binding (File Input, Drag & Drop, Ctrl+V Paste)
     =================================================== */
  function bindPanelDrop(panelId, onFiles){
    const panel = document.getElementById(panelId);
    if(!panel) return;
    panel.addEventListener('dragover', e => {
      if(!e.dataTransfer || !Array.from(e.dataTransfer.types || []).includes('Files')) return;
      e.preventDefault(); e.stopPropagation();
      panel.classList.add('ec-drag-over');
    });
    panel.addEventListener('dragleave', e => {
      if(e.relatedTarget && panel.contains(e.relatedTarget)) return;
      panel.classList.remove('ec-drag-over');
    });
    panel.addEventListener('drop', e => {
      e.preventDefault(); e.stopPropagation();
      panel.classList.remove('ec-drag-over');
      if(e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length){
        onFiles(e.dataTransfer.files);
      }
    });
  }

  function initEcommTools(){
    const mtIn = document.getElementById('mtFileInput');
    if(mtIn) mtIn.addEventListener('change', e => { if(e.target.files && e.target.files[0]) mtHandleFile(e.target.files[0]); e.target.value = ''; });

    const cpIn = document.getElementById('cpFileInput');
    if(cpIn) cpIn.addEventListener('change', e => { if(e.target.files && e.target.files.length) cpAddFiles(e.target.files); e.target.value = ''; });

    const slIn = document.getElementById('slFileInput');
    if(slIn) slIn.addEventListener('change', e => { if(e.target.files && e.target.files[0]) slHandleFile(e.target.files[0]); e.target.value = ''; });

    bindPanelDrop('panelMatting', fs => mtHandleFile(fs[0]));
    bindPanelDrop('panelCompress', fs => cpAddFiles(fs));
    bindPanelDrop('panelSlice', fs => slHandleFile(fs[0]));

    document.addEventListener('paste', e => {
      const items = (e.clipboardData && e.clipboardData.items) || [];
      const files = [];
      for(const it of items){
        if(it.type && it.type.startsWith('image/')){
          const f = it.getAsFile();
          if(f) files.push(f);
        }
      }
      if(!files.length) return;
      const pMt = document.getElementById('panelMatting');
      const pCp = document.getElementById('panelCompress');
      const pSl = document.getElementById('panelSlice');
      if(pMt && pMt.classList.contains('active')){ e.preventDefault(); mtHandleFile(files[0]); }
      else if(pCp && pCp.classList.contains('active')){ e.preventDefault(); cpAddFiles(files); }
      else if(pSl && pSl.classList.contains('active')){ e.preventDefault(); slHandleFile(files[0]); }
    });

    mtRenderStage();
    cpRender();
    slRender();
  }

  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initEcommTools);
  else initEcommTools();
})();
