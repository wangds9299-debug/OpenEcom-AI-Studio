/* OpenEcom AI · Save & Download
   Writes files directly into the user-chosen folder instead of browser download (which pops up the top-right download bar).
   Prompts user to choose a folder on first download, then subsequent Download clicks save directly there.
   Loaded by both the shell and workspace panels so the save location is shared. */
(function(){
  'use strict';
  const DB = 'studio_fs_v1', ST = 'kv';
  const supported = typeof window.showDirectoryPicker === 'function';

  /* ---------- Small DB for storing Save Location ---------- */
  function idb(){
    return new Promise((res, rej) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(ST);
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }
  const mem = {};                        // Session cache to reduce DB reads
  async function kvGet(k){
    if(mem[k]) return mem[k];
    try {
      const db = await idb();
      return await new Promise(res => { const q = db.transaction(ST).objectStore(ST).get(k); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); });
    } catch(e){ return null; }
  }
  async function kvSet(k, v){
    mem[k] = v;
    try {
      const db = await idb();
      await new Promise(res => { const tx = db.transaction(ST, 'readwrite'); tx.objectStore(ST).put(v, k); tx.oncomplete = res; tx.onerror = res; });
    } catch(e){}
  }

  /* ---------- Styles (self-contained for shell and panels) ---------- */
  const css = `
  .hs-toast{position:fixed;left:50%;bottom:30px;transform:translate(-50%,16px);z-index:100030;display:flex;align-items:center;gap:12px;
    background:#16161a;color:#fff;border-radius:12px;padding:11px 14px 11px 16px;font-size:13px;box-shadow:0 10px 30px rgba(0,0,0,.25);
    opacity:0;pointer-events:none;visibility:hidden;transition:opacity .2s,transform .2s,visibility 0s .2s;max-width:min(560px,90vw);font-family:-apple-system,'PingFang SC','Microsoft YaHei',sans-serif}
  .hs-toast.on{opacity:1;transform:translate(-50%,0);pointer-events:auto;visibility:visible;transition:opacity .2s,transform .2s}
  .hs-toast i{width:18px;height:18px;border-radius:50%;flex-shrink:0;display:flex;align-items:center;justify-content:center;font-style:normal;font-size:11px;font-weight:700}
  .hs-toast i.ok{background:#22a55a}.hs-toast i.err{background:#e5354f}.hs-toast i.ing{border:2px solid rgba(255,255,255,.3);border-top-color:#fff;animation:hsSpin .8s linear infinite}
  @keyframes hsSpin{to{transform:rotate(360deg)}}
  .hs-toast span{line-height:1.5;overflow:hidden;text-overflow:ellipsis}
  .hs-toast small{color:rgba(255,255,255,.55);margin-left:4px}
  .hs-toast button{flex-shrink:0;background:rgba(255,255,255,.12);color:#fff;border:0;border-radius:7px;padding:5px 10px;font:inherit;font-size:12px;cursor:pointer}
  .hs-toast button:hover{background:rgba(255,255,255,.22)}
  .hs-mask{position:fixed;inset:0;z-index:100020;background:rgba(10,10,12,.45);backdrop-filter:blur(3px);display:flex;align-items:center;justify-content:center;font-family:-apple-system,'PingFang SC','Microsoft YaHei',sans-serif}
  .hs-box{width:400px;max-width:92vw;background:var(--surface,var(--panel,#fff));color:var(--t1,#16161a);border-radius:18px;padding:24px 24px 20px;box-shadow:0 20px 60px rgba(0,0,0,.25)}
  .hs-ic{width:44px;height:44px;border-radius:12px;background:rgba(180,0,30,.08);color:#b4001e;display:flex;align-items:center;justify-content:center;margin-bottom:14px}
  .hs-box h3{font-size:16px;font-weight:700;margin:0 0 8px}
  .hs-box p{font-size:13px;line-height:1.7;color:var(--t2,#62626a);margin:0}
  .hs-box p b{color:var(--t1,#16161a)}
  .hs-btns{display:flex;justify-content:flex-end;gap:8px;margin-top:20px;flex-wrap:wrap}
  .hs-btns button{height:36px;border-radius:10px;padding:0 16px;font:inherit;font-size:13px;cursor:pointer;border:1px solid var(--line2,#dadade);background:transparent;color:inherit}
  .hs-btns button.hs-main{background:#b4001e;border-color:#b4001e;color:#fff;font-weight:600}
  .hs-btns button.hs-main:hover{background:#98001a}
  .hs-btns button.hs-ghost{border-color:transparent;color:var(--t3,#a6a6ae);margin-right:auto;padding:0 4px}
  .hs-menu{position:fixed;z-index:100040;min-width:168px;background:var(--surface,var(--panel,#fff));color:var(--t1,#16161a);border:1px solid var(--line,#ebebed);border-radius:12px;
    box-shadow:0 12px 36px rgba(0,0,0,.16);padding:5px;font-family:-apple-system,'PingFang SC','Microsoft YaHei',sans-serif}
  .hs-menu button{width:100%;display:flex;align-items:center;gap:9px;height:34px;padding:0 10px;border:0;background:none;border-radius:8px;font:inherit;font-size:13px;color:inherit;cursor:pointer;text-align:left}
  .hs-menu button:hover{background:var(--surface2,var(--soft,#f4f4f5))}
  .hs-menu svg{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round;opacity:.7}
  .hs-menu hr{border:0;height:1px;background:var(--line,#ebebed);margin:4px 6px}`;
  function injectCss(){
    if(document.getElementById('hsCss')) return;
    const s = document.createElement('style'); s.id = 'hsCss'; s.textContent = css;
    (document.head || document.documentElement).appendChild(s);
  }

  /* ---------- Toast ---------- */
  let toastEl = null, toastT = null;
  function toast(kind, html, action){
    injectCss();
    if(!toastEl){ toastEl = document.createElement('div'); toastEl.className = 'hs-toast'; document.body.appendChild(toastEl); }
    toastEl.innerHTML = '<i class="' + kind + '">' + (kind === 'ok' ? '<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>' : kind === 'err' ? '<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="13"/><circle cx="12" cy="18" r="1.5" fill="currentColor"/></svg>' : '') + '</i><span>' + html + '</span>';
    if(action){
      const b = document.createElement('button'); b.textContent = action.text;
      b.onclick = () => { hideToast(); action.run(); };
      toastEl.appendChild(b);
    }
    void toastEl.offsetWidth; toastEl.classList.add('on');
    clearTimeout(toastT);
    if(kind !== 'ing') toastT = setTimeout(hideToast, kind === 'err' ? 6000 : 4000);
  }
  function hideToast(){ if(toastEl) toastEl.classList.remove('on'); }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }

  /* ---------- Dialog ---------- */
  function dialog(opt){
    injectCss();
    return new Promise(resolve => {
      const m = document.createElement('div'); m.className = 'hs-mask';
      m.innerHTML = '<div class="hs-box"><div class="hs-ic"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.7-.9l-.8-1.2A2 2 0 0 0 7.9 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z"/><path d="M12 10v6"/><path d="m9 13 3 3 3-3"/></svg></div>' +
        '<h3>' + opt.title + '</h3><p>' + opt.body + '</p><div class="hs-btns"></div></div>';
      const btns = m.querySelector('.hs-btns');
      opt.buttons.forEach(b => {
        const el = document.createElement('button');
        el.textContent = b.text; if(b.cls) el.className = b.cls;
        el.onclick = () => { m.remove(); document.removeEventListener('keydown', onKey, true); resolve(b.run ? b.run() : b.value); };
        btns.appendChild(el);
      });
      const onKey = e => { if(e.key === 'Escape'){ e.stopPropagation(); m.remove(); document.removeEventListener('keydown', onKey, true); resolve(null); } };
      document.addEventListener('keydown', onKey, true);
      m.addEventListener('mousedown', e => { if(e.target === m){ m.remove(); document.removeEventListener('keydown', onKey, true); resolve(null); } });
      document.body.appendChild(m);
      const main = m.querySelector('button.hs-main'); if(main) main.focus();
    });
  }

  /* ---------- Save Location ---------- */
  async function pickDir(){
    try {
      const h = await window.showDirectoryPicker({ id: 'studio-save', mode: 'readwrite', startIn: 'downloads' });
      await kvSet('dir', h);
      return h;
    } catch(e){ return null; }          // User clicked cancel
  }
  async function granted(h){
    try { return (await h.queryPermission({ mode: 'readwrite' })) === 'granted'; } catch(e){ return false; }
  }
  /* Save mode: default ask (opens Save As dialog each time, starting at last saved folder);
     after switching to folder in Download Mode, saves directly to fixed folder without dialog.
     ask    Prompt Save As dialog each time to pick location and filename (default, remembers last folder)
     folder Save directly to fixed folder on click without dialog */
  function getMode(){
    try { return localStorage.getItem('studio_save_mode') === 'folder' ? 'folder' : 'ask'; }
    catch(e){ return 'ask'; }
  }
  function setMode(m){ try { localStorage.setItem('studio_save_mode', m); } catch(e){} }
  const BLOCK_TIP = 'Note: Do not select system folders like Desktop, Downloads, or Documents directly (may warn about system files); please<b>create a new folder</b>inside and select it.';

  // Fixed folder mode: get writable folder handle; return null if user cancels
  async function ensureDir(){
    const saved = await kvGet('dir');
    if(saved && await granted(saved)) return saved;
    if(saved){
      // Re-authorization required once after app restart; will not ask again during this session
      try {
        if(navigator.userActivation && navigator.userActivation.isActive &&
           (await saved.requestPermission({ mode: 'readwrite' })) === 'granted') return saved;
      } catch(e){}
      return dialog({
        title: 'Save to' + esc(saved.name) + ']?',
        body: 'Confirm the save location on your first save after reopening OpenEcom AI. Subsequent saves during this session will proceed directly without asking.',
        buttons: [
          { text: 'Change Folder', run: pickDir },
          { text: 'Confirm Save', cls: 'hs-main', run: async () => {
              try { if((await saved.requestPermission({ mode: 'readwrite' })) === 'granted') return saved; } catch(e){}
              return pickDir();
          } }
        ]
      });
    }
    return dialog({
      title: 'Choose a Fixed Save Folder',
      body: 'For example, create a<b>OpenEcom AI Outputs</b>folder, then select it. Clicking Download afterward will save directly there without a prompt.<br><br>' + BLOCK_TIP,
      buttons: [ { text: 'Cancel', value: null }, { text: 'Select Folder', cls: 'hs-main', run: pickDir } ]
    });
  }

  // Save As mode: open the system Save As dialog
  const TYPES = {
    png:{ description:'PNG Image', accept:{ 'image/png':['.png'] } }, jpg:{ description:'JPG Image', accept:{ 'image/jpeg':['.jpg','.jpeg'] } },
    webp:{ description:'WebP Image', accept:{ 'image/webp':['.webp'] } }, gif:{ description:'Animated GIF', accept:{ 'image/gif':['.gif'] } },
    bmp:{ description:'BMP Image', accept:{ 'image/bmp':['.bmp'] } },
    mp4:{ description:'MP4 Video', accept:{ 'video/mp4':['.mp4'] } }, zip:{ description:'ZIP Archive', accept:{ 'application/zip':['.zip'] } }
  };
  async function savePicker(name){
    const ext = (/\.([a-z0-9]+)$/i.exec(name) || [, ''])[1].toLowerCase().replace('jpeg', 'jpg');
    const opt = { suggestedName: name, id: 'studio-saveas' };
    if(TYPES[ext]) opt.types = [TYPES[ext]];
    const last = await kvGet('lastFile');       // Last saved file → open its containing folder directly in the dialog
    if(last) opt.startIn = last; else opt.startIn = 'pictures';
    try { return await window.showSaveFilePicker(opt); }
    catch(e){
      if(e && e.name === 'AbortError') return null;                 // User clicked cancel
      if(last){                                                     // Previous folder is gone (deleted/renamed), fall back to the system remembered location and retry
        delete opt.startIn;
        try { return await window.showSaveFilePicker(opt); }
        catch(e2){ if(e2 && e2.name === 'AbortError') return null; }
      }
      // File preparation took too long and the browser no longer treats it as a user gesture: ask the user to click again
      return dialog({
        title: 'File Is Ready',
        body: '<b>' + esc(name) + '</b><br>Click Save to choose a save location.',
        buttons: [ { text: 'Cancel', value: null }, { text: 'Save', cls: 'hs-main', run: async () => {
          try { return await window.showSaveFilePicker(opt); } catch(e2){ return null; }
        } } ]
      });
    }
  }
  async function writeHandle(fh, blob){ const w = await fh.createWritable(); await w.write(blob); await w.close(); kvSet('lastFile', fh); }
  function guessName(url, prefix){
    const safeUrl = /^(blob:|data:)/i.test(url || '') ? '' : (url || '');
    const m = /\.(png|jpe?g|webp|gif|bmp|mp4|webm|zip)(?:[?#]|$)/i.exec(safeUrl);
    return (prefix || 'OpenEcom AI') + '_' + stamp() + '.' + (m ? m[1].toLowerCase().replace('jpeg', 'jpg') : (prefix && /video/i.test(prefix) ? 'mp4' : 'png'));
  }

  /* ---------- File Writing and Magic Number Validation ---------- */
  const EXT = { 'image/png':'png', 'image/jpeg':'jpg', 'image/jpg':'jpg', 'image/webp':'webp', 'image/gif':'gif', 'image/bmp':'bmp', 'video/mp4':'mp4', 'video/webm':'webm', 'application/zip':'zip' };
  const MEDIA_EXT_RE = /\.(png|jpe?g|webp|gif|bmp|mp4|webm|zip)$/i;
  function sniffBytes(u8){
    if(!u8 || !u8.length) return null;
    if(u8.length >= 8 && u8[0]===0x89 && u8[1]===0x50 && u8[2]===0x4E && u8[3]===0x47 && u8[4]===0x0D && u8[5]===0x0A && u8[6]===0x1A && u8[7]===0x0A) return { ext:'png', mime:'image/png' };
    if(u8.length >= 3 && u8[0]===0xFF && u8[1]===0xD8 && u8[2]===0xFF) return { ext:'jpg', mime:'image/jpeg' };
    if(u8.length >= 12 && u8[0]===0x52 && u8[1]===0x49 && u8[2]===0x46 && u8[3]===0x46 && u8[8]===0x57 && u8[9]===0x45 && u8[10]===0x42 && u8[11]===0x50) return { ext:'webp', mime:'image/webp' };
    if(u8.length >= 4 && u8[0]===0x47 && u8[1]===0x49 && u8[2]===0x46 && u8[3]===0x38) return { ext:'gif', mime:'image/gif' };
    if(u8.length >= 2 && u8[0]===0x42 && u8[1]===0x4D) return { ext:'bmp', mime:'image/bmp' };
    if(u8.length >= 4 && u8[0]===0x50 && u8[1]===0x4B && ((u8[2]===0x03 && u8[3]===0x04) || (u8[2]===0x05 && u8[3]===0x06))) return { ext:'zip', mime:'application/zip' };
    if(u8.length >= 8 && u8[4]===0x66 && u8[5]===0x74 && u8[6]===0x79 && u8[7]===0x70) return { ext:'mp4', mime:'video/mp4' };
    if(u8.length >= 4 && u8[0]===0x1A && u8[1]===0x45 && u8[2]===0xDF && u8[3]===0xA3) return { ext:'webm', mime:'video/webm' };
    return null;
  }
  function isErrorTextHead(u8, mime){
    const m = String(mime || '').split(';')[0].trim().toLowerCase();
    if(m.startsWith('text/') || m === 'application/json' || m === 'application/xml' || m === 'application/xhtml+xml' || m.endsWith('+json') || m.endsWith('+xml')) return true;
    if(!u8 || !u8.length) return false;
    let s = '';
    for(let i = 0; i < Math.min(16, u8.length); i++) s += String.fromCharCode(u8[i]);
    return /^(?:<html|<!doc|<\?xml|<erro|\{)/i.test(s.trimStart());
  }
  async function inspectBlob(blob){
    if(!(blob instanceof Blob) || blob.size <= 0) return { size:0, sniffed:null, mime:'', ext:'', invalidErrorBody:true };
    const head = await blob.slice(0, 16).arrayBuffer();
    const u8 = new Uint8Array(head);
    const sniffed = sniffBytes(u8);
    const rawMime = String(blob.type || '').split(';')[0].trim().toLowerCase();
    const invalidErrorBody = !sniffed && isErrorTextHead(u8, rawMime);
    return {
      size: blob.size,
      sniffed,
      mime: (sniffed && sniffed.mime) || rawMime,
      ext: (sniffed && sniffed.ext) || EXT[rawMime] || '',
      invalidErrorBody
    };
  }
  function fixExt(name, realExt){
    const cleaned = cleanName(name || '') || ('OpenEcomAI_' + stamp());
    if(!realExt) return cleaned;
    if(MEDIA_EXT_RE.test(cleaned)) return cleaned.replace(MEDIA_EXT_RE, '.' + realExt);
    if(/\.[a-z0-9]{2,5}$/i.test(cleaned)) return cleaned;
    return cleaned + '.' + realExt;
  }
  function stamp(){
    const d = new Date(), p = n => String(n).padStart(2, '0');
    return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '_' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
  }
  function cleanName(n){ return String(n || '').replace(/[\\/:*?"<>|]+/g, '_').replace(/^\.+/, '').slice(0, 120); }
  function nameFor(blob, url, prefix, sniffedExt){
    const mime = String((blob && blob.type) || '').split(';')[0].trim().toLowerCase();
    const safeUrl = /^(blob:|data:)/i.test(url || '') ? '' : (url || '');
    let ext = sniffedExt || EXT[mime] || '';
    if(!ext && safeUrl){ const m = /\.([a-z0-9]{2,5})(?:[?#]|$)/i.exec(safeUrl); if(m) ext = m[1].toLowerCase().replace('jpeg', 'jpg'); }
    return (prefix || 'OpenEcom AI') + '_' + stamp() + '.' + (ext || 'png');
  }
  async function uniqueName(dir, name){
    const dot = name.lastIndexOf('.'), base = dot > 0 ? name.slice(0, dot) : name, ext = dot > 0 ? name.slice(dot) : '';
    for(let i = 0; i < 200; i++){
      const n = i ? base + ' (' + (i + 1) + ')' + ext : name;
      try { await dir.getFileHandle(n); } catch(e){ return n; }     // Does not exist → available
    }
    return base + '_' + Date.now() + ext;
  }
  async function writeTo(dir, blob, name){
    const n = await uniqueName(dir, cleanName(name));
    const fh = await dir.getFileHandle(n, { create: true });
    const w = await fh.createWritable();
    await w.write(blob); await w.close();
    return n;
  }
  // Fallback: use browser download (shows download bar, but still saves the file)
  function legacyDownload(blob, name){
    const u = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = u; a.download = cleanName(name);
    a.__hsPass = true; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 30000);
  }
  async function fetchBlob(url){
    const isLocal = /^(data:|blob:)/i.test(url || '');
    const r = isLocal ? await fetch(url) : await fetch(url, { mode: 'cors', cache: 'force-cache' });
    if(!r.ok) throw new Error('HTTP ' + r.status);
    const blob = await r.blob();
    const info = await inspectBlob(blob);
    if(!info.size || info.invalidErrorBody) throw new Error('Invalid file or expired link');
    if(info.mime && blob.type !== info.mime) return new Blob([blob], { type: info.mime });
    return blob;
  }
  function savedMsg(dir, n){
    toast('ok', 'Saved <b>' + esc(n) + '</b>' + (dir ? '<small>to' + esc(dir.name) + ') in system window</small>' : ''));
  }

  /* ---------- Public API ---------- */
  // Save a remote URL / data URL / blob URL. opt.prefix sets filename prefix, opt.name sets filename, opt.onFail(url) runs when fetch fails
  async function saveUrl(url, opt){
    opt = opt || {};
    const isLocal = /^(data:|blob:)/i.test(url || '');
    const pBlob = fetchBlob(url);            // Start downloading in parallel with location selection
    pBlob.catch(() => {});
    if(isLocal){
      let blob;
      try { blob = await pBlob; }
      catch(e){
        toast('err', 'Unable to read this file (the link may have expired).' + (opt.onFail ? 'Opened full image; right-click to save.' : ''));
        if(opt.onFail) opt.onFail(opt.hintUrl || url);
        return false;
      }
      const info = await inspectBlob(blob);
      return saveBlob(blob, opt.name || nameFor(blob, opt.hintUrl || '', opt.prefix, info.ext));
    }
    if(!supported){
      let blob; try { blob = await pBlob; } catch(e){ if(opt.onFail) opt.onFail(url); return false; }
      const info = await inspectBlob(blob);
      legacyDownload(blob, fixExt(opt.name || nameFor(blob, opt.hintUrl || url, opt.prefix, info.ext), info.ext));
      return true;
    }
    if(getMode() === 'ask'){
      // Save As: dialog must open immediately after click, so guess filename from URL first
      const fh = await savePicker(opt.name || guessName(opt.hintUrl || url, opt.prefix));
      if(!fh) return false;
      toast('ing', 'Saving...');
      let blob;
      try { blob = await pBlob; }
      catch(e){
        toast('err', 'Unable to read this file (the link may have expired).' + (opt.onFail ? 'Opened full image; right-click to save.' : ''));
        if(opt.onFail) opt.onFail(url);
        return false;
      }
      try { await writeHandle(fh, blob); savedMsg(null, fh.name); return true; }
      catch(e){ toast('err', 'Save failed:' + esc(e && e.message || e)); return false; }
    }
    const dir = await ensureDir();
    if(!dir) return false;
    toast('ing', 'Saving...');
    let blob;
    try { blob = await pBlob; }
    catch(e){
      toast('err', 'Unable to read this file (the link may have expired).' + (opt.onFail ? 'Opened full image; right-click to save.' : ''));
      if(opt.onFail) opt.onFail(url);
      return false;
    }
    const info = await inspectBlob(blob);
    const fname = fixExt(opt.name || nameFor(blob, opt.hintUrl || url, opt.prefix, info.ext), info.ext);
    try { const n = await writeTo(dir, blob, fname); savedMsg(dir, n); return true; }
    catch(e){ toast('err', 'Save failed:' + esc(e && e.message || e)); return false; }
  }
  async function saveBlob(blob, name){
    const info = await inspectBlob(blob);
    if(!info.size || info.invalidErrorBody){
      toast('err', 'Image data is invalid or expired and cannot be saved');
      return false;
    }
    const outBlob = (info.mime && blob.type !== info.mime) ? new Blob([blob], { type: info.mime }) : blob;
    const finalName = fixExt(name || nameFor(outBlob, '', 'OpenEcom AI', info.ext), info.ext);
    if(!supported){ legacyDownload(outBlob, finalName); return true; }
    if(getMode() === 'ask'){
      const fh = await savePicker(finalName);
      if(!fh) return false;
      try { await writeHandle(fh, outBlob); savedMsg(null, fh.name); return true; }
      catch(e){ toast('err', 'Save failed:' + esc(e && e.message || e)); return false; }
    }
    const dir = await ensureDir();
    if(!dir) return false;
    try { const n = await writeTo(dir, outBlob, finalName); savedMsg(dir, n); return true; }
    catch(e){ toast('err', 'Save failed:' + esc(e && e.message || e)); return false; }
  }
  // Download mode settings
  async function changeDir(){
    if(!supported){ toast('err', 'Not supported in current environment; using browser download instead'); return; }
    const saved = await kvGet('dir'), mode = getMode();
    const r = await dialog({
      title: 'Download Mode',
      body: '<b>Ask Every Time</b>: opens the Save As dialog so you can choose a folder and filename, remembering your last location.<br>' +
            '<b>Fixed Folder</b>: saves directly to the same folder without prompts, ideal for batch downloads.' +
            (saved ? '<br><br>Current fixed folder:' + esc(saved.name) + ') in system window' : '') +
            '<br><br>Currently active:<b>' + (mode === 'folder' ? 'Fixed Folder' : 'Ask Every Time') + '</b>',
      buttons: [
        { text: 'Ask Every Time', cls: mode === 'ask' ? 'hs-main' : '', value: 'ask' },
        { text: saved ? 'Fixed Folder...' : 'Set Fixed Folder...', cls: mode === 'folder' ? 'hs-main' : '', run: async () => {
          const h = await dialog({
            title: 'Choose a Fixed Save Folder',
            body: 'For example, create a<b>OpenEcom AI Outputs</b>folder, then select it.<br><br>' + BLOCK_TIP,
            buttons: [ { text: 'Cancel', value: null }, { text: 'Select Folder', cls: 'hs-main', run: pickDir } ]
          });
          return h ? 'folder' : null;
        } }
      ]
    });
    if(r === 'ask'){ setMode('ask'); toast('ok', 'Future downloads will open Save As so you can choose a location'); }
    else if(r === 'folder'){ setMode('folder'); const h = await kvGet('dir'); toast('ok', 'Future downloads will save directly to' + esc(h ? h.name : '') + ') in system window'); }
  }
  async function currentDirName(){ if(getMode() !== 'folder') return 'Ask Every Time'; const h = await kvGet('dir'); return h ? h.name : 'Fixed Folder'; }
  async function copyImage(url){
    try {
      let blob = await fetchBlob(url);
      if(blob.type !== 'image/png'){
        const bmp = await createImageBitmap(blob);
        try {
          const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
          c.getContext('2d').drawImage(bmp, 0, 0);
          blob = await new Promise(r => c.toBlob(r, 'image/png'));
        } finally {
          if(bmp && typeof bmp.close === 'function') bmp.close();
        }
      }
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      toast('ok', 'Image copied; you can paste it directly into Chat Apps or Photoshop');
    } catch(e){ toast('err', 'Copy failed; the image may have expired'); }
  }

  // Route all page a.download + click exports (crop, resize, color adjust, GIF, ZIP...) through here
  function hookAnchors(){
    const orig = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function(){
      if((!supported && !embedded()) || this.__hsPass || !this.download || !/^(blob:|data:)/.test(this.href)) return orig.call(this);
      const name = this.download, pBlob = fetch(this.href).then(r => r.blob());   // Read immediately before caller revokes the URL
      pBlob.catch(() => {});
      (async () => {
        let blob;
        try { blob = await pBlob; } catch(e){ return; }
        await api.saveBlob(blob, name);
      })();
    };
  }

  // Image context menu: Save / Copy / View Full Image (replaces browser default)
  function hookContextMenu(viewFn){
    let menu = null;
    const close = () => { if(menu){ menu.remove(); menu = null; } };
    document.addEventListener('contextmenu', e => {
      const img = e.target && e.target.closest && e.target.closest('img');
      if(!img || !img.src || img.closest('[data-native-menu]')) return;
      if(/\.svg(\?|$)/i.test(img.src)) return;       // Ignore icons and small UI graphics
      e.preventDefault(); close(); injectCss();
      const src = img.currentSrc || img.src;
      const I = p => '<svg viewBox="0 0 24 24">' + p + '</svg>';
      menu = document.createElement('div'); menu.className = 'hs-menu';
      menu.innerHTML =
        '<button data-a="save">' + I('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>') + 'Save Image</button>' +
        '<button data-a="copy">' + I('<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>') + 'Copy Image</button>' +
        (viewFn ? '<button data-a="view">' + I('<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/><path d="M11 8v6M8 11h6"/>') + 'View Full Image</button>' : '') ;
      document.body.appendChild(menu);
      const r = menu.getBoundingClientRect();
      menu.style.left = Math.min(e.clientX, innerWidth - r.width - 8) + 'px';
      menu.style.top = Math.min(e.clientY, innerHeight - r.height - 8) + 'px';
      menu.onclick = ev => {
        const a = ev.target.closest('button'); if(!a) return;
        close();
        if(a.dataset.a === 'save') api.saveUrl(src, { onFail: viewFn });
        else if(a.dataset.a === 'copy') copyImage(src);
        else if(a.dataset.a === 'view') viewFn(src);
        else if(a.dataset.a === 'dir') api.changeDir();
      };
    });
    document.addEventListener('mousedown', e => { if(menu && !menu.contains(e.target)) close(); }, true);
    document.addEventListener('scroll', close, true);
    window.addEventListener('blur', close);
    document.addEventListener('keydown', e => { if(e.key === 'Escape') close(); });
  }

  /* ---------- When embedded in shell: delegate saving to host shell ----------
     The workspace runs inside an iframe where browsers block folder pickers, so the outer shell handles location picking and file writes */
  function embedded(){ return window.APP_EMBED === true && window.parent !== window; }
  const pending = {}; let seq = 0;
  function remote(payload, onFail){
    const id = 'hs' + (++seq);
    if(onFail) pending[id] = onFail;
    window.parent.postMessage(Object.assign({ type: 'studio:save', id }, payload), '*');
  }
  async function remoteBlob(blob, name, prefix, hintUrl, onFail){
    if(!(blob instanceof Blob) || blob.size <= 0){
      toast('err', 'Image data is invalid or expired and cannot be saved');
      if(onFail) onFail();
      return false;
    }
    try {
      const buf = await blob.arrayBuffer();
      if(!buf || !buf.byteLength){
        toast('err', 'Image data is invalid or expired and cannot be saved');
        if(onFail) onFail();
        return false;
      }
      const headU8 = new Uint8Array(buf, 0, Math.min(16, buf.byteLength));
      const info = sniffBytes(headU8);
      const rawMime = String(blob.type || '').split(';')[0].trim().toLowerCase();
      if(!info && isErrorTextHead(headU8, rawMime)){
        toast('err', 'Image data is invalid or expired and cannot be saved');
        if(onFail) onFail();
        return false;
      }
      const mime = (info && info.mime) || rawMime || 'application/octet-stream';
      const finalName = fixExt(name || nameFor({ type: mime }, hintUrl || '', prefix, info && info.ext), info && info.ext);
      const id = 'hs' + (++seq);
      if(onFail) pending[id] = onFail;
      window.parent.postMessage({ type: 'studio:save', id, buffer: buf, mime, name: finalName }, '*', [buf]);
      return true;
    } catch(e){
      if(onFail) onFail();
      return false;
    }
  }
  window.addEventListener('message', e => {
    if(e.source !== window.parent) return;
    const m = e.data || {};
    if(m.type === 'studio:save-failed' && pending[m.id]){ const f = pending[m.id]; delete pending[m.id]; f(m.url); }
    else if(m.type === 'studio:save-done'){ delete pending[m.id]; }
  });
  const api = {
    supported, sniffBytes,
    saveUrl(url, opt){
      opt = opt || {};
      if(!embedded()) return saveUrl(url, opt);
      if(/^(blob:|data:)/.test(url)){      // The outer shell cannot read temporary URLs created in this page, so read as bytes first
        return fetchBlob(url)
          .then(b => remoteBlob(b, opt.name, opt.prefix, opt.hintUrl || '', opt.onFail ? () => opt.onFail(opt.hintUrl || url) : null))
          .catch(() => {
            if(opt.onFail) opt.onFail(opt.hintUrl || url);
            return false;
          });
      }
      remote({ url, prefix: opt.prefix || '', name: opt.name || '' }, opt.onFail);
    },
    saveBlob(blob, name){
      if(!embedded()) return saveBlob(blob, name);
      return remoteBlob(blob, name, 'OpenEcom AI', '');
    },
    changeDir(){ if(!embedded()) return changeDir(); window.parent.postMessage({ type: 'studio:save-dir' }, '*'); },
    currentDirName, copyImage, toast,
    hookAnchors, hookContextMenu,
    // For outer shell: handle save requests from workspace iframe
    handleFrameMessage(m, reply){
      if(m.type === 'studio:save'){
        if(m.buffer instanceof ArrayBuffer || ArrayBuffer.isView(m.buffer)){
          const blob = new Blob([m.buffer], { type: m.mime || 'application/octet-stream' });
          saveBlob(blob, m.name).then(() => reply({ type: 'studio:save-done', id: m.id }));
        } else if(m.blob){
          saveBlob(m.blob, m.name).then(() => reply({ type: 'studio:save-done', id: m.id }));
        } else {
          saveUrl(m.url, { prefix: m.prefix, name: m.name, onFail: () => reply({ type: 'studio:save-failed', id: m.id, url: m.url }) })
            .then(ok => { if(ok) reply({ type: 'studio:save-done', id: m.id }); });
        }
        return true;
      }
      if(m.type === 'studio:save-dir'){ changeDir(); return true; }
      return false;
    }
  };
  window.StudioSave = api;
})();
