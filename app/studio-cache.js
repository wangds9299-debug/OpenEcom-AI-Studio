/* OpenEcom AI · Local Persistent Cache & Lightbox (FIFO Auto-Eviction)
   1. Uses IndexedDB to persistently store generated AI image Blobs, bypassing 2-hour CDN link expiration;
   2. Enforces strict FIFO rolling eviction (default max 80 images / 320MB), automatically removing the oldest image when new ones arrive to protect disk and memory;
   3. Provides one-click bitmap copy to clipboard (paste directly via Ctrl+V into PS / Chat Apps);
   4. Built-in HD Lightbox viewer: supports scroll zoom, drag pan, left/right navigation, and metadata inspection.
*/
(function(global){
  'use strict';

  const DB_NAME = 'studio_cache_db';
  const DB_VER = 1;
  const STORE_IMAGES = 'images';
  const MAX_ITEMS = 80;            // Keep up to 80 history images
  const MAX_BYTES = 320 * 1024 * 1024; // Max 320MB total storage limit (supports multi-image 4K output)
  const META_DB = 'studio_cache_meta_v1';
  const META_ST = 'kv';
  const LS_SYNC_DIR_NAME = 'studio_cache_sync_dir_name';
  const DIR_SUPPORTED = typeof window.showDirectoryPicker === 'function';

  let dbPromise = null;
  let metaDbPromise = null;
  const memUrlMap = new Map();     // id -> ObjectURL
  const cachedIdSet = new Set();   // Sync cache ID set for fast synchronous hasImage checks
  let isCleaning = false;
  let initPromise = null;

  /* ---------- Metadata IndexedDB (stores sync directory handle) ---------- */
  function getMetaDB(){
    if(metaDbPromise) return metaDbPromise;
    metaDbPromise = new Promise((resolve, reject) => {
      if(!window.indexedDB) return reject(new Error('IndexedDB not supported'));
      const req = indexedDB.open(META_DB, 1);
      req.onupgradeneeded = () => {
        if(!req.result.objectStoreNames.contains(META_ST)) req.result.createObjectStore(META_ST);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return metaDbPromise;
  }
  async function metaGet(key){
    try {
      const db = await getMetaDB();
      return await new Promise(res => {
        const req = db.transaction(META_ST, 'readonly').objectStore(META_ST).get(key);
        req.onsuccess = () => res(req.result || null);
        req.onerror = () => res(null);
      });
    } catch(e){ return null; }
  }
  async function metaSet(key, val){
    try {
      const db = await getMetaDB();
      await new Promise(res => {
        const tx = db.transaction(META_ST, 'readwrite');
        tx.objectStore(META_ST).put(val, key);
        tx.oncomplete = res; tx.onerror = res;
      });
    } catch(e){}
  }
  async function metaDel(key){
    try {
      const db = await getMetaDB();
      await new Promise(res => {
        const tx = db.transaction(META_ST, 'readwrite');
        tx.objectStore(META_ST).delete(key);
        tx.oncomplete = res; tx.onerror = res;
      });
    } catch(e){}
  }

  /* ---------- Initialize In-Memory Index (fast sync existence check) ---------- */
  function ensureInit(){
    if(initPromise) return initPromise;
    initPromise = getDB().then(db => {
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(STORE_IMAGES, 'readonly');
          const store = tx.objectStore(STORE_IMAGES);
          const req = store.getAllKeys();
          req.onsuccess = () => {
            const keys = req.result || [];
            keys.forEach(k => cachedIdSet.add(String(k)));
            resolve(cachedIdSet);
          };
          req.onerror = () => resolve(cachedIdSet);
        } catch(e) {
          resolve(cachedIdSet);
        }
      });
    }).catch(() => cachedIdSet);
    return initPromise;
  }
  // Run fast index load immediately on page load
  try { ensureInit(); } catch(e){}

  /* ---------- Open IndexedDB ---------- */
  function getDB(){
    if(dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if(!window.indexedDB){
        return reject(new Error('IndexedDB not supported'));
      }
      const req = indexedDB.open(DB_NAME, DB_VER);
      req.onupgradeneeded = (e) => {
        const db = req.result;
        if(!db.objectStoreNames.contains(STORE_IMAGES)){
          const store = db.createObjectStore(STORE_IMAGES, { keyPath: 'id' });
          store.createIndex('ts', 'ts', { unique: false });
          store.createIndex('size', 'size', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbPromise;
  }

  /* ---------- FIFO Eviction Check ---------- */
  async function enforceFifo(){
    if(isCleaning) return;
    isCleaning = true;
    try {
      const db = await getDB();
      const all = await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_IMAGES, 'readonly');
        const store = tx.objectStore(STORE_IMAGES);
        const index = store.index('ts');
        const req = index.getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
      });

      let totalBytes = all.reduce((sum, item) => sum + (item.size || 0), 0);
      let count = all.length;

      // Sort oldest to newest (oldest first)
      all.sort((a, b) => (a.ts || 0) - (b.ts || 0));

      const toDelete = [];
      while((count > MAX_ITEMS || totalBytes > MAX_BYTES) && all.length > 0){
        const oldest = all.shift();
        toDelete.push(oldest.id);
        totalBytes -= (oldest.size || 0);
        count--;
      }

      if(toDelete.length > 0){
        const delTx = db.transaction(STORE_IMAGES, 'readwrite');
        const delStore = delTx.objectStore(STORE_IMAGES);
        const evictedIds = [];
        const revokedUrls = [];
        toDelete.forEach(rawId => {
          const key = String(rawId);
          delStore.delete(rawId);
          cachedIdSet.delete(key);
          evictedIds.push(key);
          const live = memUrlMap.get(key);
          if(live){
            revokedUrls.push(live);
            memUrlMap.delete(key);
          }
          if(rawId !== key && memUrlMap.has(rawId)){
            revokedUrls.push(memUrlMap.get(rawId));
            memUrlMap.delete(rawId);
          }
        });
        await new Promise(r => { delTx.oncomplete = r; delTx.onerror = r; });
        try {
          window.dispatchEvent(new CustomEvent('studio-cache:evicted', { detail: { ids: evictedIds } }));
        } catch(e){}
        if(revokedUrls.length){
          setTimeout(() => {
            revokedUrls.forEach(u => { try { URL.revokeObjectURL(u); } catch(e){} });
          }, 1500);
        }
      }
    } catch(e){
      console.warn('[StudioCache] FIFO cleanup error:', e);
    } finally {
      isCleaning = false;
    }
  }

  /* ---------- Validate Image Magic Bytes ---------- */
  function sniffImageHeader(u8){
    if(!u8 || !u8.length) return null;
    if(u8.length >= 8 && u8[0]===0x89 && u8[1]===0x50 && u8[2]===0x4E && u8[3]===0x47 && u8[4]===0x0D && u8[5]===0x0A && u8[6]===0x1A && u8[7]===0x0A) return { ext:'png', mime:'image/png' };
    if(u8.length >= 3 && u8[0]===0xFF && u8[1]===0xD8 && u8[2]===0xFF) return { ext:'jpg', mime:'image/jpeg' };
    if(u8.length >= 12 && u8[0]===0x52 && u8[1]===0x49 && u8[2]===0x46 && u8[3]===0x46 && u8[8]===0x57 && u8[9]===0x45 && u8[10]===0x42 && u8[11]===0x50) return { ext:'webp', mime:'image/webp' };
    if(u8.length >= 4 && u8[0]===0x47 && u8[1]===0x49 && u8[2]===0x46 && u8[3]===0x38) return { ext:'gif', mime:'image/gif' };
    if(u8.length >= 2 && u8[0]===0x42 && u8[1]===0x4D) return { ext:'bmp', mime:'image/bmp' };
    return null;
  }

  /* ---------- Store Image ---------- */
  async function putImage(id, urlOrBlob, meta){
    if(!id) return null;
    try {
      let blob;
      if(urlOrBlob instanceof Blob){
        blob = urlOrBlob;
      } else if(typeof urlOrBlob === 'string'){
        const resp = await fetch(urlOrBlob, { mode: 'cors', cache: 'force-cache' });
        if(!resp.ok) throw new Error('Fetch failed: ' + resp.status);
        blob = await resp.blob();
      } else {
        return null;
      }
      if(!(blob instanceof Blob) || blob.size <= 0) return null;
      const head = await blob.slice(0, 16).arrayBuffer();
      const sniffed = sniffImageHeader(new Uint8Array(head));
      if(!sniffed){
        console.warn('[StudioCache] Rejected non-image response for id:', id, blob.type, blob.size);
        return null;
      }
      if(blob.type !== sniffed.mime){
        blob = new Blob([blob], { type: sniffed.mime });
      }

      const db = await getDB();
      const record = {
        id: String(id),
        blob: blob,
        size: blob.size,
        mime: sniffed.mime,
        ts: Date.now(),
        prompt: (meta && meta.prompt) || '',
        model: (meta && meta.model) || '',
        aspectRatio: (meta && meta.aspectRatio) || '',
        resultUrl: typeof urlOrBlob === 'string' ? urlOrBlob : ''
      };

      const tx = db.transaction(STORE_IMAGES, 'readwrite');
      tx.objectStore(STORE_IMAGES).put(record);
      await new Promise((res, rej) => { tx.oncomplete = res; tx.onerror = rej; });

      // Add to sync index set
      const sid = String(id);
      cachedIdSet.add(sid);

      // Create or update in-memory ObjectURL (delay revoking old URL to avoid flicker during redraw)
      const prevUrl = memUrlMap.get(sid);
      const localUrl = URL.createObjectURL(blob);
      memUrlMap.set(sid, localUrl);
      if(prevUrl && prevUrl !== localUrl){
        setTimeout(() => { try { URL.revokeObjectURL(prevUrl); } catch(e){} }, 1500);
      }

      // If a local sync folder is bound, asynchronously write a real PNG file to disk
      syncSingleRecord(record);

      // Run FIFO eviction asynchronously
      enforceFifo();
      return localUrl;
    } catch(e){
      console.warn('[StudioCache] Put error:', e);
      return null;
    }
  }

  /* ---------- Get Image ---------- */
  async function getImage(id){
    if(!id) return null;
    const sid = String(id);
    if(memUrlMap.has(sid)) return memUrlMap.get(sid);
    try {
      const db = await getDB();
      const item = await new Promise((res, rej) => {
        const tx = db.transaction(STORE_IMAGES, 'readonly');
        const req = tx.objectStore(STORE_IMAGES).get(sid);
        req.onsuccess = () => res(req.result || null);
        req.onerror = () => rej(req.error);
      });
      if(item && item.blob){
        const url = URL.createObjectURL(item.blob);
        memUrlMap.set(sid, url);
        return url;
      }
    } catch(e){}
    return null;
  }

  /* ---------- Get Original Blob ---------- */
  async function getImageBlob(id, fallbackUrl){
    try {
      const db = await getDB();
      const item = await new Promise((res, rej) => {
        const tx = db.transaction(STORE_IMAGES, 'readonly');
        const req = tx.objectStore(STORE_IMAGES).get(String(id));
        req.onsuccess = () => res(req.result || null);
        req.onerror = () => rej(req.error);
      });
      if(item && item.blob) return item.blob;
    } catch(e){}

    if(fallbackUrl){
      try {
        const r = await fetch(fallbackUrl, { mode: 'cors' });
        if(r.ok) return await r.blob();
      } catch(e){}
    }
    return null;
  }

  /* ---------- Sync Check if Image Exists in Local Cache ---------- */
  function hasImage(id){
    if(!id) return false;
    return cachedIdSet.has(String(id)) || memUrlMap.has(String(id));
  }
  function isLiveUrl(id, url){
    if(!id || !url) return false;
    return memUrlMap.get(String(id)) === url;
  }

  /* ---------- Cache Stats ---------- */
  async function getStats(){
    try {
      const db = await getDB();
      return await new Promise((res) => {
        const tx = db.transaction(STORE_IMAGES, 'readonly');
        const req = tx.objectStore(STORE_IMAGES).getAll();
        req.onsuccess = () => {
          const list = req.result || [];
          const bytes = list.reduce((sum, item) => sum + (item.size || 0), 0);
          res({
            count: list.length,
            bytes: bytes,
            mbText: (bytes / (1024 * 1024)).toFixed(1) + ' MB'
          });
        };
        req.onerror = () => res({ count: 0, bytes: 0, mbText: '0 MB' });
      });
    } catch(e){
      return { count: 0, bytes: 0, mbText: '0 MB' };
    }
  }

  /* ---------- Clear Cache ---------- */
  async function clearAll(){
    try {
      const db = await getDB();
      const tx = db.transaction(STORE_IMAGES, 'readwrite');
      tx.objectStore(STORE_IMAGES).clear();
      await new Promise(r => { tx.oncomplete = r; tx.onerror = r; });
      cachedIdSet.clear();
      memUrlMap.forEach(url => { try { URL.revokeObjectURL(url); } catch(e){} });
      memUrlMap.clear();
      return true;
    } catch(e){
      return false;
    }
  }

  /* ---------- One-Click Copy Image to System Clipboard (PNG Bitmap) ---------- */
  async function copyToClipboard(blobOrUrl){
    try {
      let blob;
      if(blobOrUrl instanceof Blob){
        blob = blobOrUrl;
      } else if(typeof blobOrUrl === 'string'){
        const r = await fetch(blobOrUrl, { mode: 'cors' });
        if(!r.ok) throw new Error('Fetch status ' + r.status);
        blob = await r.blob();
      } else {
        throw new Error('Invalid image data');
      }

      // Windows apps (PS, Chat Apps, etc.) have best compatibility with image/png in clipboard
      // If source is jpg/webp, convert to png before writing to clipboard
      let pngBlob = blob;
      if(blob.type !== 'image/png'){
        pngBlob = await new Promise((resolve, reject) => {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          const u = URL.createObjectURL(blob);
          img.onload = () => {
            const canvas = document.createElement('canvas');
            canvas.width = img.naturalWidth || img.width;
            canvas.height = img.naturalHeight || img.height;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0);
            URL.revokeObjectURL(u);
            canvas.toBlob(b => {
              if(b) resolve(b); else resolve(blob);
            }, 'image/png');
          };
          img.onerror = () => { URL.revokeObjectURL(u); resolve(blob); };
          img.src = u;
        });
      }

      if(navigator.clipboard && window.ClipboardItem){
        await navigator.clipboard.write([
          new ClipboardItem({ 'image/png': pngBlob })
        ]);
        showCacheToast('ok', 'Image copied, press Ctrl+V to paste');
        return true;
      } else {
        throw new Error('Clipboard image writing is not supported in this environment');
      }
    } catch(e){
      console.warn('Clipboard write error:', e);
      showCacheToast('err', 'Copy failed, right-click to copy image');
      return false;
    }
  }

  /* ---------- Toast Notifications (lightweight non-blocking modern Toast) ---------- */
  let toastTimer = null;
  function showCacheToast(type, msg, ms){
    injectStyles();
    let el = document.getElementById('hcToast');
    if(!el){
      el = document.createElement('div');
      el.id = 'hcToast';
      document.body.appendChild(el);
    }
    let t = type || 'ok';
    let text = msg;
    if(arguments.length === 1 && typeof type === 'string'){
      text = type;
      t = 'info';
    }
    // Standardize icons
    let iconSvg = '';
    if(t === 'ok' || t === 'success'){
      t = 'ok';
      iconSvg = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';
    } else if(t === 'err' || t === 'error'){
      t = 'err';
      iconSvg = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
    } else if(t === 'warn' || t === 'warning'){
      t = 'warn';
      iconSvg = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 9v4"/><circle cx="12" cy="17" r="1"/></svg>';
    } else {
      t = 'info';
      iconSvg = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>';
    }
    el.className = 'hc-toast ' + t;
    el.innerHTML = '<i>' + iconSvg + '</i><span class="hc-toast-text">' + String(text || '') + '</span>'
      + '<button class="hc-toast-close" title="Close"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>';
    const closeBtn = el.querySelector('.hc-toast-close');
    if(closeBtn) closeBtn.onclick = () => el.classList.remove('show');

    // Re-trigger entrance animation
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), ms || 3200);
  }

  // Inject global toast / showToast and intercept native alert
  window.toast = function(msg, type, ms){
    if(/^(ok|success|err|error|warn|warning|info)$/i.test(String(msg))){
      showCacheToast(msg, type, ms);
    } else {
      showCacheToast(type || 'info', msg, ms);
    }
  };
  window.showToast = window.toast;

  // Intercept blocking native alert and upgrade cleanly to modern Toast
  try {
    const _rawAlert = window.alert;
    window.alert = function(msg){
      try {
        const s = String(msg || '');
        let detected = 'warn';
        if(/fail|error|invalid|expired|unable|denied|timeout|reject|not configured/i.test(s)){
          detected = 'err';
        } else if(/success|done|complete|copied|saved|exported|cleared|restored/i.test(s)){
          detected = 'ok';
        } else if(/exceed|please|select|enter|at most|at least|maximum|minimum|required|missing/i.test(s)){
          detected = 'warn';
        }
        showCacheToast(detected, s, 3400);
      } catch(e){
        if(_rawAlert) _rawAlert(msg);
      }
    };
  } catch(e){}

  /* ---------- HD Lightbox Viewer ---------- */
  let curIndex = -1;
  let itemsList = [];
  let zoomLevel = 1;
  let isPanning = false;
  let startX = 0, startY = 0;
  let translateX = 0, translateY = 0;
  let isComparing = false;
  let toggleCompareModeFn = null;
  let renderCompareImagesFn = null;

  function injectStyles(){
    if(document.getElementById('hcStyles')) return;
    const st = document.createElement('style');
    st.id = 'hcStyles';
    st.textContent = `
      .hc-toast{position:fixed;top:24px;left:50%;transform:translate(-50%,-12px) scale(.96);z-index:9999999;display:flex;align-items:center;gap:10px;padding:9px 15px 9px 13px;border-radius:10px;background:#ffffff;color:#18181b;font-size:13px;font-weight:500;box-shadow:0 12px 36px rgba(0,0,0,.13),0 2px 8px rgba(0,0,0,.04);border:1px solid rgba(0,0,0,.08);opacity:0;pointer-events:none;transition:all .22s cubic-bezier(.16,1,.3,1);font-family:-apple-system,BlinkMacSystemFont,'PingFang SC','Microsoft YaHei',sans-serif;max-width:min(520px,90vw)}
      .hc-toast.show{opacity:1;transform:translate(-50%,0) scale(1);pointer-events:auto}
      .hc-toast i{width:18px;height:18px;border-radius:50%;background:#16a34a;color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;font-style:normal;flex-shrink:0}
      .hc-toast.err i{background:#b4001e}
      .hc-toast.warn i{background:#f59e0b}
      .hc-toast.info i{background:#2563eb}
      .hc-toast-text{flex:1;min-width:0;line-height:1.45;word-break:break-word}
      .hc-toast-close{width:20px;height:20px;border-radius:5px;border:0;background:transparent;color:#9d9da6;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;margin-left:4px;padding:0;transition:.12s}
      .hc-toast-close:hover{color:#18181b;background:rgba(0,0,0,.06)}

      #hcLightbox{position:fixed;inset:0;z-index:99999;background:rgba(246,247,249,.86);backdrop-filter:blur(28px) saturate(180%);-webkit-backdrop-filter:blur(28px) saturate(180%);display:none;flex-direction:column;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'PingFang SC','Microsoft YaHei',sans-serif;user-select:none;color:#18181b;opacity:0;transition:opacity .18s ease-out}
      #hcLightbox.open{display:flex;opacity:1}
      html[data-theme="dark"] #hcLightbox{background:rgba(14,15,19,.86);backdrop-filter:blur(28px) saturate(160%);-webkit-backdrop-filter:blur(28px) saturate(160%);color:#ececef}

      /* Cinema dark mode (quick toggle in top-right) */
      #hcLightbox.cinema-mode{background:rgba(8,8,10,.95) !important;color:#ececef !important}
      #hcLightbox.cinema-mode .hl-top,#hcLightbox.cinema-mode .hl-bottom{background:rgba(16,16,20,.85) !important;border-color:rgba(255,255,255,.08) !important;color:#a1a1aa !important}
      #hcLightbox.cinema-mode .hl-prompt{color:#f4f4f5 !important}
      #hcLightbox.cinema-mode .hl-btn{background:rgba(255,255,255,.08) !important;border-color:rgba(255,255,255,.12) !important;color:#ececef !important}
      #hcLightbox.cinema-mode .hl-btn:hover{background:rgba(255,255,255,.16) !important;color:#fff !important}
      #hcLightbox.cinema-mode .hl-nav{background:rgba(30,32,38,.85) !important;border-color:rgba(255,255,255,.14) !important;color:#fff !important}
      #hcLightbox.cinema-mode .hl-title,#hcLightbox.cinema-mode .hl-meta{color:#94a3b8 !important}
      #hcLightbox.cinema-mode #hlCounter{color:#fff !important}

      .hl-top{height:50px;display:flex;align-items:center;justify-content:space-between;padding:0 18px;background:rgba(255,255,255,.75);backdrop-filter:blur(20px);-webkit-backdrop-filter:blur(20px);border-bottom:1px solid rgba(0,0,0,.06);flex-shrink:0;z-index:10;transition:background .18s,border-color .18s}
      html[data-theme="dark"] .hl-top{background:rgba(20,21,26,.82);border-bottom:1px solid rgba(255,255,255,.08);color:#ececef}
      .hl-title{font-size:13px;display:flex;align-items:center;gap:10px;color:#64748b}
      html[data-theme="dark"] .hl-title{color:#94a3b8}
      #hlCounter{font-variant-numeric:tabular-nums;font-weight:600;color:#0f172a;font-size:13px;letter-spacing:.2px}
      html[data-theme="dark"] #hlCounter{color:#f8fafc}
      .hl-badge{display:inline-flex;align-items:center;gap:4px;font-size:11px;font-weight:500;padding:2px 7.5px;border-radius:999px;background:rgba(16,185,129,.08);border:1px solid rgba(16,185,129,.22);color:#059669;letter-spacing:.2px}
      html[data-theme="dark"] .hl-badge{background:rgba(16,185,129,.15);border-color:rgba(16,185,129,.32);color:#34d399}
      #hlDims{font-size:11.5px;color:#94a3b8;font-variant-numeric:tabular-nums}
      html[data-theme="dark"] #hlDims{color:#64748b}

      .hl-tools{display:flex;align-items:center;gap:6px}
      .hl-zoom-ctrl{display:flex;align-items:center;gap:1px;background:rgba(0,0,0,.04);border:1px solid rgba(0,0,0,.06);border-radius:7px;padding:2px 4px}
      html[data-theme="dark"] .hl-zoom-ctrl{background:rgba(255,255,255,.06);border-color:rgba(255,255,255,.08)}
      .hl-zoom-btn{background:none;border:0;color:#475569;cursor:pointer;padding:3px 6px;font-size:12px;border-radius:5px;line-height:1;transition:all .15s}
      .hl-zoom-btn:hover{background:rgba(0,0,0,.06);color:#0f172a}
      html[data-theme="dark"] .hl-zoom-btn{color:#94a3b8}
      html[data-theme="dark"] .hl-zoom-btn:hover{background:rgba(255,255,255,.1);color:#f8fafc}
      #hlZoomVal{min-width:38px;text-align:center;font-size:11.5px;font-variant-numeric:tabular-nums;color:#475569}
      html[data-theme="dark"] #hlZoomVal{color:#cbd5e1}

      .hl-btn{height:30px;padding:0 11px;border-radius:var(--btn-r,8px);background:rgba(0,0,0,.04);border:1px solid rgba(0,0,0,.07);color:#334155;font-size:12px;font-weight:500;display:flex;align-items:center;gap:6px;cursor:pointer;transition:all .15s ease}
      .hl-btn:hover{background:var(--brand-light,rgba(180,0,30,.06));color:var(--brand,#b4001e);border-color:var(--brand-border,rgba(180,0,30,.26))}
      html[data-theme="dark"] .hl-btn{background:rgba(255,255,255,.07);border-color:rgba(255,255,255,.1);color:#cbd5e1}
      html[data-theme="dark"] .hl-btn:hover{background:rgba(255,255,255,.14);color:#ffffff;border-color:rgba(255,255,255,.18)}
      .hl-btn.primary{background:var(--brand,#b4001e);border-color:var(--brand,#b4001e);color:#ffffff !important;font-weight:600;box-shadow:0 2px 8px rgba(180,0,30,.22)}
      .hl-btn.primary:hover{background:var(--brand-hover,#98001a) !important;border-color:var(--brand-hover,#98001a) !important;box-shadow:0 4px 14px rgba(180,0,30,.3);transform:translateY(-1px)}
      .hl-btn.primary:active{background:var(--brand-active,#820015) !important;transform:translateY(0)}
      html[data-theme="dark"] .hl-btn.primary{background:var(--brand,#e5354f);box-shadow:0 2px 8px rgba(229,53,79,.3)}
      html[data-theme="dark"] .hl-btn.primary:hover{box-shadow:0 4px 14px rgba(229,53,79,.4)}
      .hl-close{width:30px;height:30px;padding:0;justify-content:center;border-radius:7px;color:#64748b}
      .hl-close:hover{background:rgba(239,68,68,.1);color:#ef4444;border-color:rgba(239,68,68,.2)}

      .hl-viewport{flex:1;position:relative;overflow:hidden;display:flex;align-items:center;justify-content:center;cursor:zoom-out}
      .hl-viewport.grabbing{cursor:grabbing !important}
      .hl-img{max-width:92%;max-height:90%;object-fit:contain;transition:transform .08s ease-out;box-shadow:none;border-radius:0;border:1px solid rgba(0,0,0,.06);cursor:zoom-in;transform-origin:center center}
      .hl-img.zoomed{cursor:grab}
      .hl-viewport.grabbing .hl-img{cursor:grabbing !important}
      html[data-theme="dark"] .hl-img{box-shadow:none;border:1px solid rgba(255,255,255,.08)}
      #hcLightbox.cinema-mode .hl-img{box-shadow:none !important;border-color:transparent !important}

      /* Split-screen comparison mode */
      .hl-compare-stage{position:relative;width:100%;height:100%;display:flex;align-items:center;justify-content:center;overflow:hidden;user-select:none}
      .hl-comp-view{position:relative;max-width:92%;max-height:88%;display:inline-flex;align-items:center;justify-content:center;box-shadow:0 18px 56px rgba(0,0,0,.22);border-radius:10px;overflow:hidden;background:rgba(0,0,0,.04)}
      .hl-comp-img{display:block;max-width:100%;max-height:82vh;object-fit:contain;pointer-events:none}
      .hl-comp-clip{position:absolute;left:0;top:0;bottom:0;width:50%;overflow:hidden;border-right:2px solid #ffffff;box-shadow:2px 0 10px rgba(0,0,0,.25)}
      .hl-comp-clip .hl-comp-img{position:absolute;left:0;top:0;width:100%;height:100%;max-width:none;max-height:none}
      .hl-comp-divider{position:absolute;top:0;bottom:0;left:50%;width:2px;background:#ffffff;cursor:ew-resize;z-index:20;box-shadow:0 0 12px rgba(0,0,0,.4)}
      .hl-comp-handle{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:32px;height:32px;border-radius:50%;background:#ffffff;color:var(--brand,#b4001e);display:flex;align-items:center;justify-content:center;box-shadow:0 4px 14px rgba(0,0,0,.28);cursor:ew-resize;border:1px solid rgba(0,0,0,.08)}
      .hl-comp-badge{position:absolute;bottom:12px;z-index:22;padding:4px 10px;border-radius:6px;font-size:11px;font-weight:600;color:#fff;background:rgba(18,18,22,.68);backdrop-filter:blur(8px);pointer-events:none}
      .hl-comp-badge.left{left:14px}
      .hl-comp-badge.right{right:14px;pointer-events:auto;cursor:pointer;transition:.14s}
      .hl-comp-badge.right:hover{background:var(--brand,#b4001e)}
      .hl-btn.on{background:var(--brand-light,rgba(180,0,30,.06)) !important;color:var(--brand,#b4001e) !important;border-color:var(--brand-border,rgba(180,0,30,.26)) !important;font-weight:600}

      .hl-nav{position:absolute;top:50%;transform:translateY(-50%);width:42px;height:42px;border-radius:50%;background:rgba(255,255,255,.85);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);border:1px solid rgba(0,0,0,.08);box-shadow:0 4px 16px rgba(0,0,0,.08);color:#334155;display:flex;align-items:center;justify-content:center;cursor:pointer;transition:all .16s ease;z-index:5}
      .hl-nav:hover{background:#ffffff;color:#0f172a;transform:translateY(-50%) scale(1.06);box-shadow:0 6px 20px rgba(0,0,0,.12)}
      html[data-theme="dark"] .hl-nav{background:rgba(28,29,36,.85);border:1px solid rgba(255,255,255,.12);box-shadow:0 4px 20px rgba(0,0,0,.38);color:#f1f5f9}
      html[data-theme="dark"] .hl-nav:hover{background:rgba(40,42,52,.95);color:#ffffff}
      .hl-nav.prev{left:24px}
      .hl-nav.next{right:24px}
      .hl-nav[disabled]{opacity:.12;pointer-events:none}

      .hl-bottom{height:44px;padding:0 20px;background:rgba(255,255,255,.75);backdrop-filter:blur(20px);-webkit-backdrop-filter:blur(20px);border-top:1px solid rgba(0,0,0,.06);display:flex;align-items:center;justify-content:space-between;color:#64748b;font-size:12px;flex-shrink:0;z-index:10;gap:16px;transition:background .18s,border-color .18s}
      html[data-theme="dark"] .hl-bottom{background:rgba(20,21,26,.82);border-top:1px solid rgba(255,255,255,.08);color:#94a3b8}
      .hl-prompt{flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#0f172a;font-size:12px;line-height:1.4;cursor:text;user-select:text}
      html[data-theme="dark"] .hl-prompt{color:#f1f5f9}
      .hl-meta{display:flex;align-items:center;gap:8px;flex-shrink:0}
      .hl-meta span{padding:2px 7px;border-radius:5px;background:rgba(0,0,0,.04);border:1px solid rgba(0,0,0,.06);color:#475569;font-size:11px}
      html[data-theme="dark"] .hl-meta span{background:rgba(255,255,255,.06);border-color:rgba(255,255,255,.08);color:#94a3b8}

      /* Cache location & gallery manager modal (#hcMgrModal) */
      #hcMgrModal{position:fixed;inset:0;z-index:99990;background:rgba(15,17,22,.46);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);display:none;align-items:center;justify-content:center;padding:20px;font-family:-apple-system,BlinkMacSystemFont,'PingFang SC','Microsoft YaHei',sans-serif}
      #hcMgrModal.open{display:flex}
      .hc-mgr-box{width:min(820px,95vw);max-height:86vh;background:var(--surface,#fff);color:var(--t1,#18181b);border:1px solid var(--line,rgba(0,0,0,.08));border-radius:16px;box-shadow:0 24px 64px rgba(0,0,0,.22);display:flex;flex-direction:column;overflow:hidden}
      html[data-theme="dark"] .hc-mgr-box{background:#1b1c22;color:#ececef;border-color:rgba(255,255,255,.1);box-shadow:0 24px 64px rgba(0,0,0,.55)}
      .hc-mgr-head{display:flex;align-items:center;justify-content:space-between;padding:14px 20px;border-bottom:1px solid var(--line,rgba(0,0,0,.07));flex-shrink:0}
      .hc-mgr-head h3{margin:0;font-size:15px;font-weight:600;display:flex;align-items:center;gap:8px}
      .hc-mgr-close{width:28px;height:28px;border-radius:7px;border:0;background:transparent;color:var(--t3,#888);cursor:pointer;display:flex;align-items:center;justify-content:center;transition:.14s}
      .hc-mgr-close:hover{background:var(--surface2,rgba(0,0,0,.06));color:var(--t1,#111)}
      .hc-mgr-body{flex:1;min-height:0;overflow-y:auto;padding:16px 20px;display:flex;flex-direction:column;gap:16px}
      .hc-loc-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}
      @media(max-width:680px){.hc-loc-grid{grid-template-columns:1fr}}
      .hc-loc-card{border:1px solid var(--line2,rgba(0,0,0,.09));background:var(--surface2,#f8f8fa);border-radius:12px;padding:13px 15px;display:flex;flex-direction:column;gap:8px}
      html[data-theme="dark"] .hc-loc-card{background:rgba(255,255,255,.04);border-color:rgba(255,255,255,.09)}
      .hc-loc-title{font-size:12.5px;font-weight:600;display:flex;align-items:center;gap:6px;color:var(--t1,#18181b)}
      html[data-theme="dark"] .hc-loc-title{color:#f4f4f5}
      .hc-loc-tag{font-size:10.5px;padding:1.5px 7px;border-radius:999px;font-weight:500;margin-left:auto}
      .hc-loc-tag.ok{background:rgba(22,163,74,.12);color:#15803d;border:1px solid rgba(22,163,74,.25)}
      html[data-theme="dark"] .hc-loc-tag.ok{color:#4ade80}
      .hc-loc-tag.muted{background:rgba(0,0,0,.06);color:var(--t3,#666)}
      html[data-theme="dark"] .hc-loc-tag.muted{background:rgba(255,255,255,.08);color:#a1a1aa}
      .hc-loc-path{font-size:11.5px;color:var(--t2,#52525b);background:var(--surface,#fff);border:1px solid var(--line,rgba(0,0,0,.07));border-radius:8px;padding:7px 10px;word-break:break-all;line-height:1.45}
      html[data-theme="dark"] .hc-loc-path{background:rgba(0,0,0,.25);border-color:rgba(255,255,255,.08);color:#d4d4d8}
      .hc-loc-desc{font-size:11.5px;color:var(--t3,#71717a);line-height:1.55;margin:0}
      .hc-loc-acts{display:flex;flex-wrap:wrap;gap:6px;margin-top:auto;padding-top:4px}
      .hc-btn{height:30px;padding:0 11px;border-radius:var(--btn-r,8px);border:1px solid var(--line2,rgba(0,0,0,.12));background:var(--surface,#fff);color:var(--t1,#222);font:inherit;font-size:12px;font-weight:500;cursor:pointer;display:inline-flex;align-items:center;gap:5px;transition:all .15s ease}
      html[data-theme="dark"] .hc-btn{background:rgba(255,255,255,.08);border-color:rgba(255,255,255,.12);color:#e4e4e7}
      .hc-btn:hover{border-color:var(--brand-border,rgba(180,0,30,.26));color:var(--brand,#b4001e);background:var(--brand-light,rgba(180,0,30,.06));transform:translateY(-1px)}
      .hc-btn:active{transform:translateY(0)}
      .hc-btn.primary{background:var(--brand,#b4001e);border-color:var(--brand,#b4001e);color:#fff;font-weight:600;box-shadow:0 2px 8px rgba(180,0,30,.22)}
      .hc-btn.primary:hover{background:var(--brand-hover,#98001a);border-color:var(--brand-hover,#98001a);color:#fff;box-shadow:0 4px 14px rgba(180,0,30,.3);transform:translateY(-1px)}
      .hc-btn.primary:active{background:var(--brand-active,#820015);border-color:var(--brand-active,#820015);transform:translateY(0)}
      .hc-btn.ghost{border-color:transparent;background:transparent;color:var(--t3,#888);padding:0 8px}
      .hc-btn.ghost:hover{color:#ef4444;background:rgba(239,68,68,.08);border-color:transparent;transform:none}
      .hc-mgr-sec{font-size:12.5px;font-weight:600;color:var(--t2,#555);display:flex;align-items:center;justify-content:space-between}
      .hc-mgr-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(138px,1fr));gap:10px}
      .hc-mgr-item{position:relative;border-radius:10px;overflow:hidden;border:1px solid var(--line,rgba(0,0,0,.08));background:var(--surface2,#f4f4f5);aspect-ratio:1/1;cursor:pointer;transition:transform .16s ease,box-shadow .16s ease}
      .hc-mgr-item:hover{transform:translateY(-2px);box-shadow:0 6px 16px rgba(0,0,0,.12)}
      .hc-mgr-item img{width:100%;height:100%;object-fit:cover;display:block}
      .hc-mgr-sz{position:absolute;left:6px;top:6px;font-size:10px;padding:2px 6px;border-radius:5px;background:rgba(0,0,0,.58);color:#fff;font-variant-numeric:tabular-nums}
      .hc-mgr-ov{position:absolute;inset:auto 0 0 0;padding:18px 6px 6px;background:linear-gradient(transparent,rgba(0,0,0,.72));display:flex;gap:4px;opacity:0;transition:.14s}
      .hc-mgr-item:hover .hc-mgr-ov{opacity:1}
      .hc-mgr-ov button{flex:1;height:24px;border:0;border-radius:5px;background:rgba(255,255,255,.94);color:#18181b;font:inherit;font-size:11px;cursor:pointer}
      .hc-mgr-ov button:hover{background:#fff;color:var(--brand,#b4001e)}
      .hc-mgr-empty{padding:36px 16px;text-align:center;color:var(--t3,#888);font-size:12.5px;border:1px dashed var(--line2,rgba(0,0,0,.12));border-radius:12px}

      /* Top-level shell quick confirmation bar */
      .hc-confirm-mask{position:fixed;inset:0;z-index:999998;background:rgba(12,13,18,.45);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;font-family:-apple-system,BlinkMacSystemFont,'PingFang SC','Microsoft YaHei',sans-serif}
      .hc-confirm-box{width:380px;max-width:92vw;background:var(--surface,#fff);color:var(--t1,#18181b);border-radius:16px;padding:22px;box-shadow:0 20px 56px rgba(0,0,0,.28);border:1px solid var(--line,rgba(0,0,0,.08))}
      html[data-theme="dark"] .hc-confirm-box{background:#1b1c22;color:#ececef;border-color:rgba(255,255,255,.12)}
      .hc-confirm-box h4{margin:0 0 8px;font-size:15px;font-weight:600}
      .hc-confirm-box p{margin:0 0 18px;font-size:12.5px;color:var(--t2,#555);line-height:1.6}
      html[data-theme="dark"] .hc-confirm-box p{color:#a1a1aa}
      .hc-confirm-acts{display:flex;justify-content:flex-end;gap:8px}

      /* Preferences modal */
      .hc-settings-overlay{position:fixed;inset:0;z-index:9999998;background:rgba(15,14,13,.42);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);display:none;align-items:center;justify-content:center;opacity:0;transition:opacity .2s ease;font-family:-apple-system,BlinkMacSystemFont,'PingFang SC','Microsoft YaHei',sans-serif}
      .hc-settings-overlay.open{display:flex;opacity:1}
      .hc-settings-card{width:min(480px,92vw);background:#ffffff;border-radius:14px;box-shadow:0 24px 60px rgba(0,0,0,.16),0 4px 16px rgba(0,0,0,.06);border:1px solid #ebe8e5;overflow:hidden;animation:hcSetIn .2s cubic-bezier(.16,1,.3,1);display:flex;flex-direction:column}
      @keyframes hcSetIn{from{opacity:0;transform:scale(.95) translateY(6px)}to{opacity:1;transform:scale(1) translateY(0)}}
      .hc-set-head{height:52px;padding:0 20px;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #f0ede8}
      .hc-set-head h3{margin:0;font-size:15px;font-weight:600;color:#1a1918;display:flex;align-items:center;gap:8px}
      .hc-set-head h3 svg{color:var(--brand,#b4001e)}
      .hc-set-close{width:30px;height:30px;border-radius:8px;border:none;background:transparent;color:#736f69;cursor:pointer;display:flex;align-items:center;justify-content:center;transition:all .15s}
      .hc-set-close:hover{background:#f5f3ef;color:#1a1918}
      .hc-set-body{padding:16px 20px 22px;display:flex;flex-direction:column;gap:18px;max-height:75vh;overflow-y:auto}
      .hc-set-sec-title{font-size:11.5px;font-weight:600;letter-spacing:.04em;color:#9e9a93;margin-bottom:8px}
      .hc-set-row{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:12px 14px;background:#faf9f7;border:1px solid #f0eee9;border-radius:10px}
      .hc-set-info{flex:1;min-width:0}
      .hc-set-title{font-size:13px;font-weight:600;color:#1a1918;display:flex;align-items:center;gap:7px}
      .hc-set-desc{font-size:11.5px;color:#736f69;margin-top:2px;line-height:1.45}
      .hc-set-ops{display:flex;align-items:center;gap:10px;flex-shrink:0}
      .hc-switch{position:relative;display:inline-block;width:42px;height:24px;cursor:pointer;user-select:none}
      .hc-switch input{opacity:0;width:0;height:0;position:absolute}
      .hc-slider{position:absolute;inset:0;background-color:#dfdcda;border-radius:24px;transition:background-color .2s}
      .hc-slider:before{position:absolute;content:"";height:18px;width:18px;left:3px;bottom:3px;background-color:#ffffff;border-radius:50%;transition:transform .2s;box-shadow:0 1px 3px rgba(0,0,0,.2)}
      .hc-switch input:checked + .hc-slider{background-color:var(--brand,#b4001e)}
      .hc-switch input:checked + .hc-slider:before{transform:translateX(18px)}
      .hc-btn-sub{height:26px;padding:0 10px;font-size:11.5px;font-weight:500;border:1px solid #e2ded9;border-radius:6px;background:#fff;color:#45423e;cursor:pointer;display:inline-flex;align-items:center;gap:4px;transition:all .14s;font-family:inherit}
      .hc-btn-sub:hover{background:#f5f3ef;color:var(--brand,#b4001e);border-color:#d4cfc9}
      .hc-hk-controls{display:flex;align-items:center;gap:8px;margin-top:10px;padding-top:10px;border-top:1px dashed #ece8e2;flex-wrap:wrap}
      .hc-hk-box{min-width:146px;height:30px;padding:0 12px;border:1px solid #d9d5cf;border-radius:7px;background:#ffffff;color:#1a1918;font-size:12px;font-weight:600;font-family:ui-monospace,SFMono-Regular,Consolas,'Courier New',monospace;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;transition:all .15s;outline:none;user-select:none}
      .hc-hk-box:hover{border-color:var(--brand,#b4001e);background:#fff9fa;color:var(--brand,#b4001e)}
      .hc-hk-box.recording{border-color:var(--brand,#b4001e);background:#fff1f2;color:var(--brand,#b4001e);box-shadow:0 0 0 3px rgba(180,0,30,.12)}
      .hc-hk-box.disabled{opacity:.55;background:#f3f1ed;color:#8a857e}
      .hc-hk-status{margin-top:8px;font-size:11.5px;display:flex;align-items:center;gap:6px;color:#736f69;line-height:1.4}
      .hc-hk-dot{width:6px;height:6px;border-radius:50%;flex-shrink:0;background:#a8a29e}
      .hc-hk-dot.ok{background:#16a34a}
      .hc-hk-dot.err{background:#e11d48}
      .hc-hk-status.err{color:#e11d48}
    `;
    (document.head || document.documentElement).appendChild(st);
  }

  function createLightboxDOM(){
    injectStyles();
    if(document.getElementById('hcLightbox')) return;
    const div = document.createElement('div');
    div.id = 'hcLightbox';
    div.innerHTML = `
      <div class="hl-top">
        <div class="hl-title">
          <span id="hlCounter">1 / 1</span>
          <span class="hl-badge"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>Local Cache</span>
          <span id="hlDims"></span>
        </div>
        <div class="hl-tools">
          <div class="hl-zoom-ctrl">
            <button class="hl-zoom-btn" id="hlZoomOut" title="Zoom Out (Shortcut -)">−</button>
            <span id="hlZoomVal">100%</span>
            <button class="hl-zoom-btn" id="hlZoomIn" title="Zoom In (Shortcut +)">+</button>
            <button class="hl-zoom-btn" id="hlZoomReset" title="Reset Zoom (Shortcut 0)" style="margin-left:2px">1:1</button>
          </div>
          <button class="hl-btn" id="hlCinemaBtn" title="Toggle lightbox background (Frosted / Cinema Dark)">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/></svg>
            <span>Cinema Mode</span>
          </button>
          <button class="hl-btn" id="hlCompareBtn" title="Split Compare (swipe to compare with previous/history image)">
            <svg width="13.5" height="13.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="12" y1="3" x2="12" y2="21"/></svg>
            <span>Compare</span>
          </button>
          <button class="hl-btn" id="hlCopyBtn" title="Copy bitmap, paste directly via Ctrl+V into PS / Chat Apps">
            <svg width="13.5" height="13.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
            <span>Copy Image</span>
          </button>
          <button class="hl-btn primary" id="hlSaveBtn">
            <svg width="13.5" height="13.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
            <span>Download</span>
          </button>
          <button class="hl-btn hl-close" id="hlCloseBtn" title="Close (Esc / Click outside)">
            <svg width="13.5" height="13.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>
      </div>
      <div class="hl-viewport" id="hlViewport" title="Click outside to close preview">
        <button class="hl-nav prev" id="hlPrev" title="Previous (Left Arrow)"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg></button>
        <img class="hl-img" id="hlImg" alt="Large Preview" draggable="false">
        <div class="hl-compare-stage" id="hlCompareStage" style="display:none">
          <div class="hl-comp-view" id="hlCompView">
            <img class="hl-comp-img base" id="hlCompImgA" alt="Image A" draggable="false">
            <div class="hl-comp-clip" id="hlCompClip">
              <img class="hl-comp-img comp" id="hlCompImgB" alt="Image B" draggable="false">
            </div>
            <div class="hl-comp-divider" id="hlCompDivider">
              <div class="hl-comp-handle">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6"><polyline points="15 18 9 12 15 6"/><polyline points="9 18 15 12 9 6" transform="rotate(180 12 12)"/></svg>
              </div>
            </div>
            <div class="hl-comp-badge left">Image A (Current)</div>
            <div class="hl-comp-badge right" id="hlCompBadgeB" title="Click to switch comparison image">Image B (Compare) ↻</div>
          </div>
        </div>
        <button class="hl-nav next" id="hlNext" title="Next (Right Arrow)"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg></button>
      </div>
      <div class="hl-bottom">
        <div class="hl-prompt" id="hlPrompt">(No prompt)</div>
        <div class="hl-meta">
          <span id="hlModel"></span>
          <span id="hlRatio"></span>
        </div>
      </div>
    `;
    document.body.appendChild(div);

    const vp = document.getElementById('hlViewport');
    const img = document.getElementById('hlImg');
    const box = document.getElementById('hcLightbox');

    function applyTransform(){
      img.style.transform = `translate(${translateX}px, ${translateY}px) scale(${zoomLevel})`;
      const zoomValEl = document.getElementById('hlZoomVal');
      if(zoomValEl) zoomValEl.textContent = Math.round(zoomLevel * 100) + '%';
      if(zoomLevel > 1){
        img.classList.add('zoomed');
      } else {
        img.classList.remove('zoomed');
      }
    }

    function resetZoom(){
      zoomLevel = 1; translateX = 0; translateY = 0;
      applyTransform();
    }

    // Zoom controls
    document.getElementById('hlZoomIn').onclick = () => { zoomLevel = Math.min(zoomLevel * 1.25, 5); applyTransform(); };
    document.getElementById('hlZoomOut').onclick = () => { zoomLevel = Math.max(zoomLevel / 1.25, 0.2); applyTransform(); };
    document.getElementById('hlZoomReset').onclick = resetZoom;

    // Scroll wheel zoom
    vp.addEventListener('wheel', (e) => {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 1.15 : 0.87;
      zoomLevel = Math.min(Math.max(zoomLevel * delta, 0.2), 6);
      applyTransform();
    }, { passive: false });

    // Drag to pan and click outside to close
    let downX = 0, downY = 0;
    let movedDist = 0;

    vp.addEventListener('mousedown', (e) => {
      if(e.target.closest('#hlPrev') || e.target.closest('#hlNext')) return;
      isPanning = true;
      downX = e.clientX;
      downY = e.clientY;
      movedDist = 0;
      startX = e.clientX - translateX;
      startY = e.clientY - translateY;
      vp.classList.add('grabbing');
    });

    window.addEventListener('mousemove', (e) => {
      if(!isPanning) return;
      const dx = e.clientX - downX;
      const dy = e.clientY - downY;
      movedDist = Math.hypot(dx, dy);
      if(movedDist > 4){
        translateX = e.clientX - startX;
        translateY = e.clientY - startY;
        applyTransform();
      }
    });

    window.addEventListener('mouseup', () => {
      if(!isPanning) return;
      isPanning = false;
      vp.classList.remove('grabbing');
    });

    // Click outside to close lightbox
    vp.addEventListener('click', (e) => {
      if(movedDist > 4) return;
      if(e.target.closest('#hlPrev') || e.target.closest('#hlNext')) return;
      if(e.target === img) return;
      if(e.target === vp){
        closeLightbox();
      }
    });

    // Also close when clicking outer backdrop
    box.addEventListener('click', (e) => {
      if(e.target === box && movedDist <= 4){
        closeLightbox();
      }
    });

    // Double-click image to quick zoom (1x <-> 2.2x)
    img.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      if(zoomLevel === 1){
        zoomLevel = 2.2;
      } else {
        zoomLevel = 1;
        translateX = 0;
        translateY = 0;
      }
      applyTransform();
    });

    // Cinema mode toggle
    const cinemaBtn = document.getElementById('hlCinemaBtn');
    if(cinemaBtn){
      cinemaBtn.onclick = () => {
        const isCinema = box.classList.toggle('cinema-mode');
        const textSpan = cinemaBtn.querySelector('span');
        if(textSpan) textSpan.textContent = isCinema ? 'Exit Cinema' : 'Cinema Mode';
      };
    }

    // Copy button
    document.getElementById('hlCopyBtn').onclick = () => {
      const cur = itemsList[curIndex];
      if(cur){
        copyToClipboard(cur.blob || cur.url);
      }
    };

    // Save button: read from local cache/Blob first and export with real magic-byte extension, otherwise use StudioSave.saveUrl
    document.getElementById('hlSaveBtn').onclick = async () => {
      const cur = itemsList[curIndex];
      if(!cur) return;
      const itemUrl = typeof cur.url === 'string' ? cur.url : '';
      const fallbackUrl = cur.resultUrl || (/^https?:\/\//i.test(itemUrl) ? itemUrl : '');
      const localSrc = cur.localUrl || (/^(blob:|data:)/i.test(itemUrl) ? itemUrl : '');

      let blob = (cur.blob instanceof Blob && cur.blob.size > 0) ? cur.blob : null;
      if(!blob && cur.id){
        blob = await getImageBlob(cur.id, '');
      }
      if(!blob && localSrc){
        try {
          const r = await fetch(localSrc);
          if(r.ok) blob = await r.blob();
        } catch(_){}
      }

      let sniffed = null;
      if(blob instanceof Blob && blob.size > 0){
        try {
          const head = await blob.slice(0, 16).arrayBuffer();
          sniffed = sniffImageHeader(new Uint8Array(head));
        } catch(_){}
        if(!sniffed) blob = null;
      } else {
        blob = null;
      }

      if(blob && sniffed){
        const d = new Date(), p = n => String(n).padStart(2, '0');
        const fname = 'OpenEcomAI_' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '_' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds()) + '.' + sniffed.ext;
        const outBlob = (blob.type === sniffed.mime) ? blob : new Blob([blob], { type: sniffed.mime });
        if(window.StudioSave && typeof window.StudioSave.saveBlob === 'function'){
          window.StudioSave.saveBlob(outBlob, fname);
          return;
        }
        const u = URL.createObjectURL(outBlob);
        const a = document.createElement('a');
        a.href = u;
        a.download = fname;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(u), 30000);
        return;
      }

      const targetUrl = fallbackUrl || itemUrl;
      if(!targetUrl){
        showCacheToast('err', 'No downloadable image link found');
        return;
      }
      if(window.StudioSave && typeof window.StudioSave.saveUrl === 'function'){
        window.StudioSave.saveUrl(targetUrl, {
          prefix: 'OpenEcom AI',
          onFail: typeof window.downloadImg === 'function' ? window.downloadImg : undefined
        });
      } else if(window.saveImg){
        window.saveImg(targetUrl);
      } else if(window.downloadImg){
        window.downloadImg(targetUrl);
      } else {
        showCacheToast('err', 'Image link may have expired, unable to download');
      }
    };

    // Navigation buttons
    document.getElementById('hlPrev').onclick = () => stepLightbox(-1);
    document.getElementById('hlNext').onclick = () => stepLightbox(1);
    document.getElementById('hlCloseBtn').onclick = closeLightbox;

    // Split-image comparison mode logic
    let compTargetIdx = -1;
    let compSplitPct = 50;
    let isDraggingDivider = false;

    function updateCompareView(){
      const clip = document.getElementById('hlCompClip');
      const divider = document.getElementById('hlCompDivider');
      if(clip) clip.style.width = compSplitPct + '%';
      if(divider) divider.style.left = compSplitPct + '%';
    }

    renderCompareImagesFn = function(){
      if(!isComparing) return;
      const itemA = itemsList[curIndex];
      const itemB = itemsList[compTargetIdx];
      if(!itemA || !itemB) return;
      const imgA = document.getElementById('hlCompImgA');
      const imgB = document.getElementById('hlCompImgB');
      const badgeB = document.getElementById('hlCompBadgeB');
      if(imgA) imgA.src = itemA.localUrl || itemA.url || itemA.resultUrl;
      if(imgB) imgB.src = itemB.localUrl || itemB.url || itemB.resultUrl;
      if(badgeB) badgeB.textContent = `Image B (#${compTargetIdx + 1} Switch ↻)`;
      compSplitPct = 50;
      updateCompareView();
    };

    toggleCompareModeFn = function(forceState){
      const stage = document.getElementById('hlCompareStage');
      const singleImg = document.getElementById('hlImg');
      const btn = document.getElementById('hlCompareBtn');
      const zoomCtrl = document.querySelector('.hl-zoom-ctrl');
      if(!stage || !singleImg || !btn) return;
      const nextState = forceState !== undefined ? forceState : !isComparing;
      if(nextState && itemsList.length < 2){
        showCacheToast('warn', 'At least 2 history images are required to compare');
        return;
      }
      isComparing = nextState;
      btn.classList.toggle('on', isComparing);
      btn.querySelector('span').textContent = isComparing ? 'Exit Compare' : 'Compare';
      if(isComparing){
        singleImg.style.display = 'none';
        stage.style.display = 'flex';
        if(zoomCtrl) zoomCtrl.style.display = 'none';
        compTargetIdx = curIndex > 0 ? curIndex - 1 : 1;
        renderCompareImagesFn();
      } else {
        singleImg.style.display = '';
        stage.style.display = 'none';
        if(zoomCtrl) zoomCtrl.style.display = '';
      }
    };

    function cycleCompareTarget(){
      if(itemsList.length < 2) return;
      let next = compTargetIdx + 1;
      if(next === curIndex) next++;
      if(next >= itemsList.length){
        next = 0;
        if(next === curIndex) next++;
      }
      compTargetIdx = next;
      if(renderCompareImagesFn) renderCompareImagesFn();
      showCacheToast('info', `Switched comparison target to #${compTargetIdx + 1} slices`);
    }

    const compBtn = document.getElementById('hlCompareBtn');
    if(compBtn) compBtn.onclick = () => toggleCompareModeFn();

    const badgeB = document.getElementById('hlCompBadgeB');
    if(badgeB) badgeB.onclick = (e) => { e.stopPropagation(); cycleCompareTarget(); };

    function handleDividerMove(clientX){
      const compView = document.getElementById('hlCompView');
      if(!compView) return;
      const rect = compView.getBoundingClientRect();
      if(!rect.width) return;
      const x = Math.max(0, Math.min(clientX - rect.left, rect.width));
      compSplitPct = Math.round((x / rect.width) * 100);
      updateCompareView();
    }

    const divider = document.getElementById('hlCompDivider');
    if(divider){
      divider.addEventListener('mousedown', (e) => {
        e.stopPropagation();
        isDraggingDivider = true;
      });
      divider.addEventListener('touchstart', (e) => {
        e.stopPropagation();
        isDraggingDivider = true;
      }, { passive: true });
    }

    window.addEventListener('mousemove', (e) => {
      if(!isDraggingDivider) return;
      handleDividerMove(e.clientX);
    });
    window.addEventListener('touchmove', (e) => {
      if(!isDraggingDivider || !e.touches || !e.touches[0]) return;
      handleDividerMove(e.touches[0].clientX);
    }, { passive: true });
    window.addEventListener('mouseup', () => { isDraggingDivider = false; });
    window.addEventListener('touchend', () => { isDraggingDivider = false; });

    // Keyboard shortcuts
    window.addEventListener('keydown', (e) => {
      const b = document.getElementById('hcLightbox');
      if(!b || b.style.display === 'none' || !b.classList.contains('open')) return;
      if(e.key === 'Escape') closeLightbox();
      else if(e.key === 'ArrowLeft') stepLightbox(-1);
      else if(e.key === 'ArrowRight') stepLightbox(1);
      else if(e.key === '+' || e.key === '=') { zoomLevel = Math.min(zoomLevel * 1.25, 5); applyTransform(); }
      else if(e.key === '-' || e.key === '_') { zoomLevel = Math.max(zoomLevel / 1.25, 0.2); applyTransform(); }
      else if(e.key === '0') resetZoom();
    });
  }

  function renderCurrentItem(){
    if(curIndex < 0 || curIndex >= itemsList.length) return;
    const item = itemsList[curIndex];
    const img = document.getElementById('hlImg');
    if(item.localUrl && /^blob:/i.test(item.localUrl) && item.id && !isLiveUrl(item.id, item.localUrl)){
      if(item.url === item.localUrl && item.resultUrl) item.url = item.resultUrl;
      item.localUrl = '';
    }
    const displayUrl = item.localUrl || item.url || item.resultUrl;

    delete img.dataset.lbFallback;
    img.onerror = () => {
      if(img.dataset.lbFallback === '1') return;
      img.dataset.lbFallback = '1';
      if(item.id && hasImage(item.id)){
        getImage(item.id).then(fresh => {
          if(fresh && fresh !== img.src){
            item.localUrl = fresh;
            img.src = fresh;
          } else if(item.resultUrl && img.src !== item.resultUrl){
            img.src = item.resultUrl;
          }
        });
      } else if(item.resultUrl && img.src !== item.resultUrl){
        img.src = item.resultUrl;
      }
    };
    img.src = displayUrl;
    img.onload = () => {
      const dimsEl = document.getElementById('hlDims');
      if(dimsEl) dimsEl.textContent = `${img.naturalWidth} × ${img.naturalHeight} px`;
    };
    if(item.id && !item.localUrl && hasImage(item.id)){
      const snapIdx = curIndex;
      getImage(item.id).then(localUrl => {
        if(!localUrl) return;
        item.localUrl = localUrl;
        if(curIndex === snapIdx && itemsList[curIndex] === item && (!img.complete || img.naturalWidth === 0 || (item.resultUrl && img.src === item.resultUrl))){
          img.src = localUrl;
        }
      });
    }

    const counterEl = document.getElementById('hlCounter');
    if(counterEl) counterEl.textContent = `${curIndex + 1} / ${itemsList.length}`;

    const promptEl = document.getElementById('hlPrompt');
    if(promptEl){
      promptEl.textContent = item.prompt || '(No prompt)';
      promptEl.title = item.prompt || '';
    }

    const modelEl = document.getElementById('hlModel');
    if(modelEl){
      modelEl.textContent = item.model || '';
      modelEl.style.display = item.model ? 'inline-block' : 'none';
    }

    const ratioEl = document.getElementById('hlRatio');
    if(ratioEl){
      ratioEl.textContent = item.aspectRatio || item.size || '';
      ratioEl.style.display = (item.aspectRatio || item.size) ? 'inline-block' : 'none';
    }

    const prevBtn = document.getElementById('hlPrev');
    const nextBtn = document.getElementById('hlNext');
    if(prevBtn) prevBtn.disabled = curIndex === 0;
    if(nextBtn) nextBtn.disabled = curIndex === itemsList.length - 1;

    // Reset zoom
    zoomLevel = 1; translateX = 0; translateY = 0;
    img.style.transform = `translate(0px, 0px) scale(1)`;
    img.classList.remove('zoomed');
    const zoomValEl = document.getElementById('hlZoomVal');
    if(zoomValEl) zoomValEl.textContent = '100%';

    // If in compare mode, refresh comparison view as well
    if(isComparing && typeof renderCompareImagesFn === 'function'){
      renderCompareImagesFn();
    }
  }

  function openLightbox(list, indexOrId){
    createLightboxDOM();
    itemsList = Array.isArray(list) ? list.slice() : [];
    if(typeof indexOrId === 'number'){
      curIndex = Math.max(0, Math.min(indexOrId, itemsList.length - 1));
    } else if(typeof indexOrId === 'string'){
      curIndex = itemsList.findIndex(x => (x.id === indexOrId || x.url === indexOrId || x.resultUrl === indexOrId));
      if(curIndex < 0) curIndex = 0;
    } else {
      curIndex = 0;
    }
    const box = document.getElementById('hcLightbox');
    box.classList.add('open');
    document.body.style.overflow = 'hidden';
    renderCurrentItem();
  }

  function closeLightbox(){
    if(typeof toggleCompareModeFn === 'function'){
      toggleCompareModeFn(false);
    }
    const box = document.getElementById('hcLightbox');
    if(box) {
      box.classList.remove('open');
      box.classList.remove('cinema-mode');
      const textSpan = document.querySelector('#hlCinemaBtn span');
      if(textSpan) textSpan.textContent = 'Cinema Mode';
    }
    document.body.style.overflow = '';
  }

  function stepLightbox(delta){
    const next = curIndex + delta;
    if(next >= 0 && next < itemsList.length){
      curIndex = next;
      renderCurrentItem();
    }
  }

  /* =========================================================
     Cache Location · Local Folder Sync · Visual Gallery Modal
     ========================================================= */
  function embedded(){ return window.APP_EMBED === true && window.parent !== window; }
  function escHtml(s){
    return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  }
  function getSyncInfoSync(){
    let name = '';
    try { name = localStorage.getItem(LS_SYNC_DIR_NAME) || ''; } catch(e){}
    return { supported: DIR_SUPPORTED, linked: !!name, name };
  }
  function setSyncDirNameLocal(name){
    try {
      if(name) localStorage.setItem(LS_SYNC_DIR_NAME, name);
      else localStorage.removeItem(LS_SYNC_DIR_NAME);
    } catch(e){}
  }

  /* Read all cached records from IndexedDB with reused ObjectURLs (newest first) */
  async function getAllItems(){
    try {
      const db = await getDB();
      const list = await new Promise((res, rej) => {
        const tx = db.transaction(STORE_IMAGES, 'readonly');
        const req = tx.objectStore(STORE_IMAGES).getAll();
        req.onsuccess = () => res(req.result || []);
        req.onerror = () => rej(req.error);
      });
      list.sort((a, b) => (b.ts || 0) - (a.ts || 0));
      return list.map(it => {
        const sid = String(it.id);
        let localUrl = memUrlMap.get(sid);
        if(!localUrl && it.blob){
          localUrl = URL.createObjectURL(it.blob);
          memUrlMap.set(sid, localUrl);
        }
        return Object.assign({}, it, { localUrl });
      });
    } catch(e){
      return [];
    }
  }

  function buildSyncFilename(rec){
    const d = new Date(rec.ts || Date.now());
    const p = n => String(n).padStart(2, '0');
    const stamp = d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '_' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
    const cleanPrompt = String(rec.prompt || '').replace(/[\\/:*?"<>|\r\n\s]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 18);
    const cleanId = String(rec.id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(-10) || 'img';
    const mime = String(rec.mime || (rec.blob && rec.blob.type) || '');
    const ext = /jpeg|jpg/i.test(mime) ? 'jpg' : (/webp/i.test(mime) ? 'webp' : 'png');
    return stamp + (cleanPrompt ? '_' + cleanPrompt : '') + '_' + cleanId + '.' + ext;
  }

  async function ensureHandlePerm(handle, mode){
    if(!handle) return false;
    try {
      const m = mode || 'readwrite';
      if((await handle.queryPermission({ mode: m })) === 'granted') return true;
      return (await handle.requestPermission({ mode: m })) === 'granted';
    } catch(e){
      return false;
    }
  }

  async function writeRecordToDir(dirHandle, rec){
    if(!dirHandle || !rec || !rec.blob) return 'skip';
    const name = buildSyncFilename(rec);
    try {
      await dirHandle.getFileHandle(name, { create: false });
      return 'skipped'; // File already exists, do not overwrite
    } catch(_){
      const fh = await dirHandle.getFileHandle(name, { create: true });
      const w = await fh.createWritable();
      await w.write(rec.blob);
      await w.close();
      return 'written';
    }
  }

  async function syncSingleRecord(rec){
    if(!rec || !rec.blob) return;
    if(!getSyncInfoSync().linked) return;
    if(embedded()){
      try {
        window.parent.postMessage({
          type: 'studio:cache-sync-one',
          record: { id: rec.id, blob: rec.blob, mime: rec.mime, ts: rec.ts, prompt: rec.prompt }
        }, '*');
      } catch(e){}
      return;
    }
    try {
      const h = await metaGet('syncDir');
      if(!h) return;
      if((await h.queryPermission({ mode: 'readwrite' })) !== 'granted') return;
      await writeRecordToDir(h, rec);
    } catch(e){}
  }

  /* Cross-iframe communication with top shell (index.html) */
  const rpcPending = {};
  let rpcSeq = 0;
  function callParent(type, payload){
    return new Promise((resolve) => {
      const id = 'hc_rpc_' + (++rpcSeq);
      const timer = setTimeout(() => {
        delete rpcPending[id];
        resolve({ ok: false, error: 'Request timed out' });
      }, 120000);
      rpcPending[id] = (res) => {
        clearTimeout(timer);
        resolve(res || { ok: false });
      };
      try {
        window.parent.postMessage(Object.assign({ type, id }, payload || {}), '*');
      } catch(e){
        clearTimeout(timer);
        delete rpcPending[id];
        resolve({ ok: false, error: e && e.message });
      }
    });
  }
  window.addEventListener('message', (e) => {
    if(e.source !== window.parent) return;
    const m = e.data || {};
    if(m.type === 'studio:cache-res' && m.id && rpcPending[m.id]){
      const fn = rpcPending[m.id];
      delete rpcPending[m.id];
      fn(m.data);
    }
  });

  function showParentConfirmDialog(title, desc, btnText, fn){
    injectStyles();
    return new Promise((resolve) => {
      const mask = document.createElement('div');
      mask.className = 'hc-confirm-mask';
      mask.innerHTML = `<div class="hc-confirm-box">
        <h4>${escHtml(title)}</h4>
        <p>${escHtml(desc)}</p>
        <div class="hc-confirm-acts">
          <button type="button" class="hc-btn" id="hcCfmCancel">Cancel</button>
          <button type="button" class="hc-btn primary" id="hcCfmOk">${escHtml(btnText)}</button>
        </div>
      </div>`;
      document.body.appendChild(mask);
      const close = (val) => { mask.remove(); resolve(val); };
      mask.querySelector('#hcCfmCancel').onclick = () => close({ ok: false, aborted: true });
      mask.querySelector('#hcCfmOk').onclick = async () => {
        mask.remove();
        try {
          resolve(await fn());
        } catch(err){
          resolve({ ok: false, aborted: err && err.name === 'AbortError', error: err && err.message });
        }
      };
      mask.addEventListener('mousedown', (ev) => { if(ev.target === mask) close({ ok: false, aborted: true }); });
    });
  }

  async function doSyncAllToDirLocal(dirOverride){
    const h = dirOverride || await metaGet('syncDir');
    if(!h) return { ok: false, error: 'No sync folder bound yet' };
    const granted = await ensureHandlePerm(h, 'readwrite');
    if(!granted) return { ok: false, error: 'Folder write permission not granted' };
    const db = await getDB();
    const all = await new Promise((res) => {
      const req = db.transaction(STORE_IMAGES, 'readonly').objectStore(STORE_IMAGES).getAll();
      req.onsuccess = () => res(req.result || []);
      req.onerror = () => res([]);
    });
    let written = 0, skipped = 0;
    for(const rec of all){
      const r = await writeRecordToDir(h, rec);
      if(r === 'written') written++;
      else if(r === 'skipped') skipped++;
    }
    return { ok: true, total: all.length, written, skipped, name: h.name };
  }

  async function doPickSyncDirLocal(fromCrossFrame){
    if(typeof window.showDirectoryPicker !== 'function'){
      return { ok: false, unsupported: true, error: 'Current environment does not support direct local folder selection' };
    }
    const exec = async () => {
      const h = await window.showDirectoryPicker({ id: 'studio-cache-sync', mode: 'readwrite', startIn: 'pictures' });
      await metaSet('syncDir', h);
      setSyncDirNameLocal(h.name);
      const syncRes = await doSyncAllToDirLocal(h);
      return { ok: true, name: h.name, sync: syncRes };
    };
    try {
      return await exec();
    } catch(e){
      if(e && e.name === 'AbortError') return { ok: false, aborted: true };
      if(fromCrossFrame && e && (e.name === 'SecurityError' || e.name === 'NotAllowedError' || /gesture|activation/i.test(e.message || ''))){
        return await showParentConfirmDialog(
          'Select Local Cache Folder',
          'Please select a dedicated folder where full-resolution images will be synced automatically.',
          'Select Folder',
          exec
        );
      }
      return { ok: false, error: e && e.message || String(e) };
    }
  }

  async function doOpenSyncFolderLocal(fromCrossFrame){
    const h = await metaGet('syncDir');
    if(!h){
      setSyncDirNameLocal('');
      return { ok: false, noDir: true };
    }
    if(typeof window.showOpenFilePicker !== 'function'){
      return { ok: false, unsupported: true };
    }
    const exec = async () => {
      // Ensure permission is valid, then open system file picker directly in that folder
      await ensureHandlePerm(h, 'readwrite');
      const handles = await window.showOpenFilePicker({
        id: 'studio-cache-browse',
        startIn: h,
        multiple: false,
        types: [{ description: 'Cached Image Files (PNG / JPG / WebP)', accept: { 'image/*': ['.png', '.jpg', '.jpeg', '.webp'] } }]
      });
      if(handles && handles[0]){
        const file = await handles[0].getFile();
        return { ok: true, selectedName: file.name, blobUrl: URL.createObjectURL(file) };
      }
      return { ok: true };
    };
    try {
      return await exec();
    } catch(e){
      if(e && e.name === 'AbortError') return { ok: true, closed: true };
      if(fromCrossFrame && e && (e.name === 'SecurityError' || e.name === 'NotAllowedError' || /gesture|activation/i.test(e.message || ''))){
        return await showParentConfirmDialog(
          'Open Cache Folder' + h.name + ') in system window',
          'View all original images in' + h.name + 'in system window.',
          'Open Folder',
          exec
        );
      }
      return { ok: false, error: e && e.message || String(e) };
    }
  }

  /* ---------- Public Directory & Manager Methods ---------- */
  async function pickSyncDir(){
    const res = embedded() ? await callParent('studio:cache-pick-dir') : await doPickSyncDirLocal(false);
    if(res && res.ok){
      setSyncDirNameLocal(res.name);
      const synced = res.sync ? `(Auto-synced ${res.sync.written} new images)` : '';
      showCacheToast('ok', `Sync folder bound: ${escHtml(res.name)}${synced}`);
    } else if(res && !res.aborted && res.error){
      showCacheToast('err', res.error);
    }
    return res;
  }

  async function openSyncFolder(){
    const res = embedded() ? await callParent('studio:cache-open-dir') : await doOpenSyncFolderLocal(false);
    if(res && res.noDir){
      openCacheManager();
      return res;
    }
    if(res && res.blobUrl){
      openLightbox([{ id: 'local_file', url: res.blobUrl, prompt: res.selectedName || 'Local Folder Image' }], 0);
    } else if(res && !res.ok && res.error){
      showCacheToast('err', 'Failed to open folder:' + res.error);
    }
    return res;
  }

  async function syncAllToDir(){
    const res = embedded() ? await callParent('studio:cache-sync-all') : await doSyncAllToDirLocal();
    if(res && res.ok){
      showCacheToast('ok', `Sync complete: exported ${res.written} new, skipped existing ${res.skipped} slices`);
    } else if(res && res.error){
      showCacheToast('err', res.error);
    }
    return res;
  }

  async function unlinkSyncDir(){
    if(embedded()){
      await callParent('studio:cache-unlink');
    } else {
      await metaDel('syncDir');
    }
    setSyncDirNameLocal('');
    showCacheToast('ok', 'Sync folder unbound');
    return { ok: true };
  }

  /* Message handler for top-level shell (index.html) */
  function handleFrameMessage(m, reply){
    if(!m || !m.type) return false;
    const replyRes = (data) => { if(reply) reply({ type: 'studio:cache-res', id: m.id, data }); };
    if(m.type === 'studio:cache-pick-dir'){
      doPickSyncDirLocal(true).then(replyRes);
      return true;
    }
    if(m.type === 'studio:cache-open-dir'){
      doOpenSyncFolderLocal(true).then(replyRes);
      return true;
    }
    if(m.type === 'studio:cache-sync-all'){
      doSyncAllToDirLocal().then(replyRes);
      return true;
    }
    if(m.type === 'studio:cache-unlink'){
      metaDel('syncDir').then(() => { setSyncDirNameLocal(''); replyRes({ ok: true }); });
      return true;
    }
    if(m.type === 'studio:cache-sync-one' && m.record){
      metaGet('syncDir').then(async h => {
        if(!h) return;
        try {
          if((await h.queryPermission({ mode: 'readwrite' })) === 'granted') await writeRecordToDir(h, m.record);
        } catch(e){}
      });
      return true;
    }
    return false;
  }

  /* ---------- Visual Local Cache Location & Gallery Modal ---------- */
  let mgrOptions = {};
  async function refreshCacheManagerBody(){
    const body = document.getElementById('hcMgrBody');
    if(!body) return;
    const [stats, items] = await Promise.all([getStats(), getAllItems()]);
    const syncInfo = getSyncInfoSync();
    const originTxt = (location.protocol === 'file:') ? decodeURIComponent(location.pathname || '') : location.origin;

    const dirCardHtml = syncInfo.linked
      ? `<div class="hc-loc-card">
          <div class="hc-loc-title">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>
            <span>Local Sync Folder</span>
            <span class="hc-loc-tag ok">Real-time Sync On</span>
          </div>
          <div class="hc-loc-path"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-1px;margin-right:5px;"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>Folder Name:<b>${escHtml(syncInfo.name)}</b></div>
          <p class="hc-loc-desc">Newly generated images are automatically saved to this local folder as .png originals, unaffected by the ${MAX_ITEMS} image rolling limit and will not be auto-deleted.</p>
          <div class="hc-loc-acts">
            <button type="button" class="hc-btn primary" id="hcMgrOpenDirBtn">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
              Open Folder Location
            </button>
            <button type="button" class="hc-btn" id="hcMgrSyncAllBtn">Sync All (${stats.count} imgs)</button>
            <button type="button" class="hc-btn" id="hcMgrChangeDirBtn">Change Folder</button>
            <button type="button" class="hc-btn ghost" id="hcMgrUnlinkBtn">Unlink</button>
          </div>
        </div>`
      : `<div class="hc-loc-card">
          <div class="hc-loc-title">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>
            <span>Local Sync Folder</span>
            <span class="hc-loc-tag muted">Not Bound</span>
          </div>
          <p class="hc-loc-desc">Bind a dedicated folder on your computer (e.g., create OpenEcom AI Cache on Desktop), and the system will automatically save all ${stats.count} images here as real .png files. Click Location at the top to open it anytime. (Note: Do not select Desktop or Downloads root directly)</p>
          <div class="hc-loc-acts">
            <button type="button" class="hc-btn primary" id="hcMgrPickDirBtn">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/><line x1="12" y1="11" x2="12" y2="17"/><line x1="9" y1="14" x2="15" y2="14"/></svg>
              Bind Folder & Export All
            </button>
          </div>
        </div>`;

    const gridHtml = items.length
      ? `<div class="hc-mgr-grid" id="hcMgrGrid">${items.map((it, idx) => {
          const mb = ((it.size || 0) / (1024 * 1024)).toFixed(1) + ' MB';
          return `<div class="hc-mgr-item" data-idx="${idx}" title="${escHtml(it.prompt || '')}">
            <img src="${escHtml(it.localUrl)}" loading="lazy" alt="">
            <span class="hc-mgr-sz">${mb}</span>
            <div class="hc-mgr-ov">
              <button type="button" data-act="copy">Copy</button>
              <button type="button" data-act="save">Save</button>
            </div>
          </div>`;
        }).join('')}</div>`
      : `<div class="hc-mgr-empty">No cached images yet. Generated AI images will be saved here automatically</div>`;

    body.innerHTML = `
      <div class="hc-loc-grid">
        <div class="hc-loc-card">
          <div class="hc-loc-title">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/></svg>
            <span>Built-in App Database (IndexedDB)</span>
            <span class="hc-loc-tag ok">${stats.count} images · ${stats.mbText}</span>
          </div>
          <div class="hc-loc-path">DB Identifier:<b>${escHtml(DB_NAME)}</b><br>Origin: ${escHtml(originTxt || 'Local Client')}</div>
          <p class="hc-loc-desc">This is an internal private database (binary blob storage; individual PNG files are not directly visible on disk). It automatically retains the latest ${MAX_ITEMS} images / ${(MAX_BYTES / 1048576)|0} MB so history images always load instantly without broken links.</p>
        </div>
        ${dirCardHtml}
      </div>
      <div class="hc-mgr-sec">
        <span>Cached Original Images (${items.length} images · Click to zoom)</span>
      </div>
      ${gridHtml}
    `;

    const notifyChange = () => {
      if(typeof mgrOptions.onUpdated === 'function') mgrOptions.onUpdated();
    };
    const bindBtn = (id, fn) => {
      const el = document.getElementById(id);
      if(el) el.onclick = async () => { await fn(); await refreshCacheManagerBody(); notifyChange(); };
    };
    bindBtn('hcMgrPickDirBtn', pickSyncDir);
    bindBtn('hcMgrChangeDirBtn', pickSyncDir);
    bindBtn('hcMgrOpenDirBtn', openSyncFolder);
    bindBtn('hcMgrSyncAllBtn', syncAllToDir);
    bindBtn('hcMgrUnlinkBtn', unlinkSyncDir);

    const grid = document.getElementById('hcMgrGrid');
    if(grid){
      grid.onclick = (e) => {
        const card = e.target.closest('.hc-mgr-item');
        if(!card) return;
        const idx = parseInt(card.dataset.idx, 10);
        const item = items[idx];
        if(!item) return;
        const actBtn = e.target.closest('button[data-act]');
        if(actBtn){
          e.stopPropagation();
          if(actBtn.dataset.act === 'copy') copyToClipboard(item.blob || item.localUrl);
          else if(actBtn.dataset.act === 'save'){
            const filename = buildSyncFilename(item);
            if(window.StudioSave && StudioSave.saveBlob) StudioSave.saveBlob(item.blob, filename);
            else {
              const a = document.createElement('a'); a.href = item.localUrl; a.download = filename; a.click();
            }
          }
          return;
        }
        openLightbox(items, item.id);
      };
    }
  }

  async function openCacheManager(opt){
    mgrOptions = opt || {};
    injectStyles();
    let modal = document.getElementById('hcMgrModal');
    if(!modal){
      modal = document.createElement('div');
      modal.id = 'hcMgrModal';
      modal.innerHTML = `<div class="hc-mgr-box">
        <div class="hc-mgr-head">
          <h3>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--brand,#b4001e)" stroke-width="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>
            <span>Local Cache & Gallery Center</span>
          </h3>
          <button type="button" class="hc-mgr-close" id="hcMgrClose" title="Close">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>
        <div class="hc-mgr-body" id="hcMgrBody"></div>
      </div>`;
      document.body.appendChild(modal);
      const closeMgr = () => modal.classList.remove('open');
      modal.querySelector('#hcMgrClose').onclick = closeMgr;
      modal.addEventListener('mousedown', (e) => { if(e.target === modal) closeMgr(); });
      window.addEventListener('keydown', (e) => {
        if(e.key === 'Escape' && modal.classList.contains('open')) closeMgr();
      });
    }
    modal.classList.add('open');
    await refreshCacheManagerBody();
  }

  /* =========================================================
     Preferences & Notifications (Sound / Title Flash / Global Settings Modal)
     ========================================================= */
  function isSoundEnabled(){
    try {
      const v = localStorage.getItem('studio_sound_notify');
      return v === '1'; // Off by default, as office PCs often lack speakers or headphones
    } catch(e){ return false; }
  }
  function setSoundEnabled(val){
    try {
      localStorage.setItem('studio_sound_notify', val ? '1' : '0');
    } catch(e){}
  }
  function isFlashTitleEnabled(){
    try {
      const v = localStorage.getItem('studio_flash_title');
      return v === null ? true : v === '1';
    } catch(e){ return true; }
  }
  function setFlashTitleEnabled(val){
    try {
      localStorage.setItem('studio_flash_title', val ? '1' : '0');
    } catch(e){}
  }

  function playChime(force){
    if(!force && !isSoundEnabled()) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if(!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      
      // Note 1: Soft sine wave D5 (587.33Hz)
      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(587.33, now);
      gain1.gain.setValueAtTime(0.09, now);
      gain1.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
      osc1.connect(gain1);
      gain1.connect(ctx.destination);
      osc1.start(now);
      osc1.stop(now + 0.35);

      // Note 2: Crisp high note A5 (880Hz)
      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(880, now + 0.09);
      gain2.gain.setValueAtTime(0.08, now + 0.09);
      gain2.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);
      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      osc2.start(now + 0.09);
      osc2.stop(now + 0.55);
    } catch(e){}
  }

  let flashTitleTimer = null;
  let originalTitle = (typeof document !== 'undefined' ? document.title : '') || 'OpenEcom AI';
  function notifyDone(kind, info){
    playChime();
    const label = kind === 'video' ? 'AI Video' : 'AI Image';
    showCacheToast('ok', label + 'generation complete', 3000);
    
    if(typeof document !== 'undefined' && isFlashTitleEnabled()){
      clearInterval(flashTitleTimer);
      let toggle = false;
      flashTitleTimer = setInterval(() => {
        document.title = (toggle = !toggle) ? '[' + label + ' Generation Complete] ' + originalTitle : originalTitle;
      }, 1000);
    }
  }
  if(typeof document !== 'undefined'){
    document.addEventListener('visibilitychange', () => {
      if(!document.hidden && flashTitleTimer){
        clearInterval(flashTitleTimer);
        flashTitleTimer = null;
        document.title = originalTitle;
      }
    });
  }

  // === Global Hotkey Settings & Desktop Core Communication ===
  const HOTKEY_STORAGE_KEY = 'studio_global_hotkey_v1';
  const DEFAULT_HOTKEY = { enabled: true, modifiers: 3, vk: 81, display: 'Ctrl + Alt + Q' };
  let hotkeyState = loadLocalHotkey();
  let hotkeyBridgeBound = false;
  let hotkeyPendingToast = '';

  function loadLocalHotkey(){
    try {
      const raw = localStorage.getItem(HOTKEY_STORAGE_KEY);
      if(raw){
        const p = JSON.parse(raw);
        if(p && typeof p.vk === 'number' && p.vk > 0){
          return {
            enabled: p.enabled !== false,
            modifiers: typeof p.modifiers === 'number' ? (p.modifiers & 7) : DEFAULT_HOTKEY.modifiers,
            vk: p.vk,
            display: p.display || DEFAULT_HOTKEY.display,
            registered: p.enabled !== false,
            error: ''
          };
        }
      }
    } catch(_){}
    return Object.assign({}, DEFAULT_HOTKEY, { registered: true, error: '' });
  }

  function saveLocalHotkey(st){
    try {
      localStorage.setItem(HOTKEY_STORAGE_KEY, JSON.stringify({
        enabled: !!st.enabled,
        modifiers: (st.modifiers || 0) & 7,
        vk: st.vk || DEFAULT_HOTKEY.vk,
        display: st.display || DEFAULT_HOTKEY.display
      }));
    } catch(_){}
  }

  function getWebViewBridge(){
    try {
      if(window.chrome && window.chrome.webview) return window.chrome.webview;
      if(window.top && window.top.chrome && window.top.chrome.webview) return window.top.chrome.webview;
    } catch(_){}
    return null;
  }

  function postToNative(payload){
    const bridge = getWebViewBridge();
    if(!bridge) return false;
    try {
      bridge.postMessage(payload);
      return true;
    } catch(_){
      return false;
    }
  }

  function mapCodeToWin32Key(code){
    if(!code) return null;
    if(/^Key([A-Z])$/.test(code)){
      const ch = code.slice(3);
      return { vk: ch.charCodeAt(0), label: ch, isFunc: false };
    }
    if(/^Digit([0-9])$/.test(code)){
      const d = code.slice(5);
      return { vk: d.charCodeAt(0), label: d, isFunc: false };
    }
    if(/^F([1-9]|1[0-2])$/.test(code)){
      const n = parseInt(code.slice(1), 10);
      return { vk: 111 + n, label: 'F' + n, isFunc: true };
    }
    const special = {
      Space: { vk: 0x20, label: 'Space' },
      Minus: { vk: 0xBD, label: '-' },
      Equal: { vk: 0xBB, label: '=' },
      BracketLeft: { vk: 0xDB, label: '[' },
      BracketRight: { vk: 0xDD, label: ']' },
      Backquote: { vk: 0xC0, label: '`' },
      Backslash: { vk: 0xDC, label: '\\' },
      Semicolon: { vk: 0xBA, label: ';' },
      Quote: { vk: 0xDE, label: "'" },
      Comma: { vk: 0xBC, label: ',' },
      Period: { vk: 0xBE, label: '.' },
      Slash: { vk: 0xBF, label: '/' },
      Insert: { vk: 0x2D, label: 'Insert' },
      Home: { vk: 0x24, label: 'Home' },
      End: { vk: 0x23, label: 'End' },
      PageUp: { vk: 0x21, label: 'PageUp' },
      PageDown: { vk: 0x22, label: 'PageDown' },
      ArrowUp: { vk: 0x26, label: 'Up' },
      ArrowDown: { vk: 0x28, label: 'Down' },
      ArrowLeft: { vk: 0x25, label: 'Left' },
      ArrowRight: { vk: 0x27, label: 'Right' }
    };
    if(special[code]) return Object.assign({ isFunc: false }, special[code]);
    return null;
  }

  function formatHotkeyDisplay(modifiers, keyLabel){
    const parts = [];
    if(modifiers & 2) parts.push('Ctrl');
    if(modifiers & 1) parts.push('Alt');
    if(modifiers & 4) parts.push('Shift');
    if(keyLabel) parts.push(keyLabel);
    return parts.join(' + ');
  }

  function renderHotkeyUI(){
    const modal = document.getElementById('hcSettingsModal');
    if(!modal) return;
    const toggle = modal.querySelector('#hcSetHotkeyToggle');
    const recBtn = modal.querySelector('#hcSetHotkeyRecorder');
    const statusEl = modal.querySelector('#hcSetHotkeyStatus');
    const hasBridge = !!getWebViewBridge();

    if(toggle) toggle.checked = !!hotkeyState.enabled;
    if(recBtn && !recBtn.classList.contains('recording')){
      recBtn.textContent = hotkeyState.display || DEFAULT_HOTKEY.display;
      recBtn.classList.toggle('disabled', !hotkeyState.enabled);
    }
    if(statusEl){
      statusEl.classList.remove('err');
      if(!hasBridge){
        statusEl.innerHTML = '<span class="hc-hk-dot"></span><span>Preferences saved (global summon shortcut requires OpenEcom AI desktop client)</span>';
      } else if(!hotkeyState.enabled){
        statusEl.innerHTML = '<span class="hc-hk-dot"></span><span>Global shortcut disabled</span>';
      } else if(hotkeyState.registered === false && hotkeyState.error){
        statusEl.classList.add('err');
        statusEl.innerHTML = '<span class="hc-hk-dot err"></span><span>' + escHtml(hotkeyState.error) + '</span>';
      } else {
        statusEl.innerHTML = '<span class="hc-hk-dot ok"></span><span>Global shortcut active:' + escHtml(hotkeyState.display || DEFAULT_HOTKEY.display) + '</span>';
      }
    }
  }

  function ensureHotkeyBridge(){
    if(hotkeyBridgeBound) return;
    const bridge = getWebViewBridge();
    if(!bridge) return;
    hotkeyBridgeBound = true;
    try {
      bridge.addEventListener('message', (ev) => {
        const msg = ev && ev.data;
        if(!msg || msg.type !== 'studio:hotkey-state') return;
        hotkeyState = {
          enabled: !!msg.enabled,
          modifiers: typeof msg.modifiers === 'number' ? (msg.modifiers & 7) : DEFAULT_HOTKEY.modifiers,
          vk: msg.vk || DEFAULT_HOTKEY.vk,
          display: msg.display || DEFAULT_HOTKEY.display,
          registered: !!msg.registered,
          error: msg.error || ''
        };
        saveLocalHotkey(hotkeyState);
        renderHotkeyUI();
        if(hotkeyPendingToast){
          const mode = hotkeyPendingToast;
          hotkeyPendingToast = '';
          if(!hotkeyState.enabled){
            showCacheToast('ok', 'Global shortcut turned off', 1800);
          } else if(hotkeyState.registered){
            showCacheToast('ok', (mode === 'reset' ? 'Restored default shortcut:' : 'Global shortcut active:') + hotkeyState.display, 2000);
          } else if(hotkeyState.error){
            showCacheToast('err', hotkeyState.error, 3000);
          }
        }
      });
    } catch(_){}
  }

  function openSettings(){
    injectStyles();
    ensureHotkeyBridge();
    let modal = document.getElementById('hcSettingsModal');
    if(!modal){
      modal = document.createElement('div');
      modal.id = 'hcSettingsModal';
      modal.className = 'hc-settings-overlay';
      modal.innerHTML = `
        <div class="hc-settings-card">
          <div class="hc-set-head">
            <h3>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="12" r="3"></circle>
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
              </svg>
              <span>Preferences</span>
            </h3>
            <button type="button" class="hc-set-close" id="hcSetCloseBtn" title="Close (Esc)">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          </div>
          <div class="hc-set-body">
            <div class="hc-set-sec">
              <div class="hc-set-sec-title">Notifications & Feedback</div>
              <div class="hc-set-row">
                <div class="hc-set-info">
                  <div class="hc-set-title">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
                    <span>AI Completion Sound</span>
                  </div>
                  <div class="hc-set-desc">Play a chime when image or video generation completes (off by default; enable if speakers or headphones are connected)</div>
                </div>
                <div class="hc-set-ops">
                  <button type="button" class="hc-btn-sub" id="hcSetAudTestBtn">
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"/></svg>
                    <span>Preview</span>
                  </button>
                  <label class="hc-switch">
                    <input type="checkbox" id="hcSetSoundToggle">
                    <span class="hc-slider"></span>
                  </label>
                </div>
              </div>

              <div class="hc-set-row" style="margin-top:10px;">
                <div class="hc-set-info">
                  <div class="hc-set-title">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="14" rx="2" ry="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>
                    <span>Background Tab Alert</span>
                  </div>
                  <div class="hc-set-desc">Flash window title bar when generation finishes while in background</div>
                </div>
                <div class="hc-set-ops">
                  <label class="hc-switch">
                    <input type="checkbox" id="hcSetFlashToggle">
                    <span class="hc-slider"></span>
                  </label>
                </div>
              </div>
            </div>

            <div class="hc-set-sec">
              <div class="hc-set-sec-title">Quick Summon</div>
              <div class="hc-set-row" style="flex-direction:column;align-items:stretch;gap:0;">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:14px;">
                  <div class="hc-set-info">
                    <div class="hc-set-title">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="M6 8h.01M10 8h.01M14 8h.01M18 8h.01M8 12h.01M12 12h.01M16 12h.01M7 16h10"/></svg>
                      <span>Global Show / Hide Main Window</span>
                    </div>
                    <div class="hc-set-desc">Press shortcut anytime to show or hide window when minimized to tray or covered (default Ctrl + Alt + Q)</div>
                  </div>
                  <div class="hc-set-ops">
                    <label class="hc-switch">
                      <input type="checkbox" id="hcSetHotkeyToggle">
                      <span class="hc-slider"></span>
                    </label>
                  </div>
                </div>
                <div class="hc-hk-controls">
                  <button type="button" class="hc-hk-box" id="hcSetHotkeyRecorder" title="Click and press desired key combination">Ctrl + Alt + Q</button>
                  <button type="button" class="hc-btn-sub" id="hcSetHotkeyResetBtn">Reset Default</button>
                  <span style="font-size:11px;color:#9e9a93;margin-left:auto;">Click key box to record</span>
                </div>
                <div class="hc-hk-status" id="hcSetHotkeyStatus">
                  <span class="hc-hk-dot ok"></span>
                  <span>Global shortcut active: Ctrl + Alt + Q</span>
                </div>
              </div>
            </div>

            <div class="hc-set-sec" id="hcApiSettingsSection">
              <div class="hc-set-sec-title">API Settings</div>
              <div class="hc-set-row" style="flex-direction:column;align-items:stretch;gap:8px;">
                <div class="hc-set-desc">Keys are stored locally in your browser (localStorage). Leave any field blank to fall back to config.js. Saving reloads the workspace.</div>
                <label class="hc-set-desc">Grsai API Key (AI Image, Video Wan/HappyWan, Cutout, Outpaint, Inpaint &amp; LLM)<input type="password" id="hcApiGrsaiKey" placeholder="sk-..." autocomplete="off" style="display:block;width:100%;height:32px;margin-top:4px;border:1px solid #dcdce0;border-radius:8px;padding:0 10px;font-size:12px;"></label>
                <label class="hc-set-desc">Grsai Base URL (Global: https://grsaiapi.com | China: https://grsai.dakka.com.cn)<input type="text" id="hcApiGrsaiBase" placeholder="https://grsaiapi.com" autocomplete="off" style="display:block;width:100%;height:32px;margin-top:4px;border:1px solid #dcdce0;border-radius:8px;padding:0 10px;font-size:12px;"></label>
                <label class="hc-set-desc">SCAPI Video API Key (optional, for Kling Omni video)<input type="password" id="hcApiVideoKey" placeholder="Optional SCAPI key" autocomplete="off" style="display:block;width:100%;height:32px;margin-top:4px;border:1px solid #dcdce0;border-radius:8px;padding:0 10px;font-size:12px;"></label>
                <label class="hc-set-desc">ImgBB API Key (optional, for uploading local reference images)<input type="password" id="hcApiImgbbKey" placeholder="Optional ImgBB key" autocomplete="off" style="display:block;width:100%;height:32px;margin-top:4px;border:1px solid #dcdce0;border-radius:8px;padding:0 10px;font-size:12px;"></label>
                <label class="hc-set-desc">Custom Upload Endpoint (optional, multipart field "file", returns {"url":"..."})<input type="text" id="hcApiUploadUrl" placeholder="https://your-host.example.com/api/upload" autocomplete="off" style="display:block;width:100%;height:32px;margin-top:4px;border:1px solid #dcdce0;border-radius:8px;padding:0 10px;font-size:12px;"></label>
                <div class="hc-set-ops" style="justify-content:flex-start;gap:8px;">
                  <button type="button" class="hc-btn-sub" id="hcApiSaveBtn" style="background:#b4001e;color:#fff;border-color:#b4001e;"><span>Save &amp; Reload</span></button>
                  <button type="button" class="hc-btn-sub" id="hcApiClearBtn"><span>Clear Saved Keys</span></button>
                </div>
              </div>
            </div>

            <div class="hc-set-sec">
              <div class="hc-set-sec-title">Storage &amp; Cache</div>
              <div class="hc-set-row">
                <div class="hc-set-info">
                  <div class="hc-set-title">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>
                    <span>Local Persistent Image Cache</span>
                  </div>
                  <div class="hc-set-desc">Automatically save recent creations in local database to prevent link expiration</div>
                </div>
                <div class="hc-set-ops">
                  <button type="button" class="hc-btn-sub" id="hcSetOpenCacheBtn">
                    <span>Manage Cache Gallery</span>
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><polyline points="9 18 15 12 9 6"/></svg>
                  </button>
                </div>
              </div>
            </div>

            <div class="hc-set-sec">
              <div class="hc-set-sec-title">Personal Data Backup & Migration</div>
              <div class="hc-set-row" style="flex-direction:column;align-items:stretch;gap:10px;">
                <div class="hc-set-info">
                  <div class="hc-set-title">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                    <span>Export / Restore Personal Asset Bundle (ZIP)</span>
                  </div>
                  <div class="hc-set-desc">Bundle local product reference images, custom groups, custom prompts, and preferences in one click; import on a new computer, after OS reinstall, or to share product libraries with teammates cleanly.</div>
                  <div class="hc-set-desc" id="hcBackupStats" style="margin-top:4px;color:#5f5f67;font-weight:500;">Calculating local assets...</div>
                </div>
                <div class="hc-set-ops" style="justify-content:flex-start;gap:8px;">
                  <button type="button" class="hc-btn-sub" id="hcExportBackupBtn" style="background:#b4001e;color:#fff;border-color:#b4001e;">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                    <span>Export Backup</span>
                  </button>
                  <button type="button" class="hc-btn-sub" id="hcImportBackupBtn">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
                    <span>Import & Restore</span>
                  </button>
                  <input type="file" id="hcImportBackupInput" accept=".zip" style="display:none">
                </div>
              </div>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(modal);

      let isRecordingHotkey = false;
      const hkToggle = modal.querySelector('#hcSetHotkeyToggle');
      const hkRecBtn = modal.querySelector('#hcSetHotkeyRecorder');
      const hkResetBtn = modal.querySelector('#hcSetHotkeyResetBtn');

      function stopRecordingHotkey(shouldResume){
        if(!isRecordingHotkey) return;
        isRecordingHotkey = false;
        hkRecBtn.classList.remove('recording');
        hkRecBtn.textContent = hotkeyState.display || DEFAULT_HOTKEY.display;
        hkRecBtn.classList.toggle('disabled', !hotkeyState.enabled);
        if(shouldResume){
          postToNative({ type: 'studio:hotkey-resume' });
        }
      }

      function startRecordingHotkey(){
        if(isRecordingHotkey) return;
        isRecordingHotkey = true;
        hkRecBtn.classList.add('recording');
        hkRecBtn.classList.remove('disabled');
        hkRecBtn.textContent = 'Press key combo...';
        postToNative({ type: 'studio:hotkey-pause' });
      }

      const close = () => {
        stopRecordingHotkey(true);
        modal.classList.remove('open');
      };
      modal.querySelector('#hcSetCloseBtn').onclick = close;
      modal.addEventListener('mousedown', (e) => {
        if(isRecordingHotkey && e.target !== hkRecBtn){
          stopRecordingHotkey(true);
        }
        if(e.target === modal) close();
      });

      window.addEventListener('keydown', (e) => {
        if(isRecordingHotkey && modal.classList.contains('open')){
          e.preventDefault();
          e.stopPropagation();

          if(e.code === 'Escape'){
            stopRecordingHotkey(true);
            return;
          }

          const isModifierOnly = /^(Control|Alt|Shift|Meta)(Left|Right)?$/.test(e.code || '');
          const modMask = (e.altKey ? 1 : 0) | (e.ctrlKey ? 2 : 0) | (e.shiftKey ? 4 : 0);

          if(isModifierOnly){
            const preview = formatHotkeyDisplay(modMask, '...');
            hkRecBtn.textContent = preview || 'Press key combo...';
            return;
          }

          const mapped = mapCodeToWin32Key(e.code);
          if(!mapped){
            showCacheToast('info', 'Key not supported; use letters, numbers, or function keys', 2000);
            return;
          }
          if(!mapped.isFunc && (modMask & 3) === 0){
            showCacheToast('info', 'Global shortcut must include Ctrl or Alt', 2200);
            return;
          }

          const display = formatHotkeyDisplay(modMask, mapped.label);
          hotkeyState.enabled = true;
          hotkeyState.modifiers = modMask;
          hotkeyState.vk = mapped.vk;
          hotkeyState.display = display;
          hotkeyState.error = '';
          saveLocalHotkey(hotkeyState);
          stopRecordingHotkey(false);
          renderHotkeyUI();

          hotkeyPendingToast = 'set';
          if(!postToNative({ type: 'studio:hotkey-set', enabled: true, modifiers: modMask, vk: mapped.vk, display })){
            hotkeyPendingToast = '';
            showCacheToast('ok', 'Shortcut saved:' + display, 1800);
          }
          return;
        }

        if(e.key === 'Escape' && modal.classList.contains('open')) close();
      }, true);

      hkRecBtn.onclick = () => {
        if(isRecordingHotkey){
          stopRecordingHotkey(true);
        } else {
          startRecordingHotkey();
        }
      };

      hkToggle.addEventListener('change', () => {
        stopRecordingHotkey(false);
        hotkeyState.enabled = !!hkToggle.checked;
        saveLocalHotkey(hotkeyState);
        renderHotkeyUI();
        hotkeyPendingToast = 'toggle';
        if(!postToNative({
          type: 'studio:hotkey-set',
          enabled: hotkeyState.enabled,
          modifiers: hotkeyState.modifiers,
          vk: hotkeyState.vk,
          display: hotkeyState.display
        })){
          hotkeyPendingToast = '';
          showCacheToast('ok', hotkeyState.enabled ? 'Global shortcut enabled' : 'Global shortcut turned off', 1800);
        }
      });

      hkResetBtn.onclick = () => {
        stopRecordingHotkey(false);
        hotkeyState = Object.assign({}, DEFAULT_HOTKEY, { registered: true, error: '' });
        saveLocalHotkey(hotkeyState);
        renderHotkeyUI();
        hotkeyPendingToast = 'reset';
        if(!postToNative({ type: 'studio:hotkey-reset' })){
          hotkeyPendingToast = '';
          showCacheToast('ok', 'Restored default shortcut:' + DEFAULT_HOTKEY.display, 1800);
        }
      };

      const soundToggle = modal.querySelector('#hcSetSoundToggle');
      const flashToggle = modal.querySelector('#hcSetFlashToggle');
      const audTestBtn = modal.querySelector('#hcSetAudTestBtn');
      const openCacheBtn = modal.querySelector('#hcSetOpenCacheBtn');

      soundToggle.addEventListener('change', () => {
        setSoundEnabled(soundToggle.checked);
        showCacheToast('ok', soundToggle.checked ? 'AI completion sound enabled' : 'Completion sound muted', 1800);
        if(soundToggle.checked) playChime(true);
      });

      flashToggle.addEventListener('change', () => {
        setFlashTitleEnabled(flashToggle.checked);
        showCacheToast('ok', flashToggle.checked ? 'Background tab alert enabled' : 'Background tab alert disabled', 1800);
      });

      audTestBtn.onclick = () => {
        playChime(true);
        showCacheToast('info', 'Playing preview chime', 1500);
      };

      openCacheBtn.onclick = () => {
        close();
        if(typeof openCacheManager === 'function') openCacheManager();
      };

      const apiMap = {GRSAI_KEY:'hcApiGrsaiKey',GRSAI_BASE:'hcApiGrsaiBase',API_KEY:'hcApiVideoKey',IMGBB_KEY:'hcApiImgbbKey',OSS_UPLOAD:'hcApiUploadUrl'};
      const apiSave = modal.querySelector('#hcApiSaveBtn');
      const apiClear = modal.querySelector('#hcApiClearBtn');
      const reloadAll = () => { try { window.top.location.reload(); } catch(_){ location.reload(); } };
      if(apiSave) apiSave.onclick = () => {
        const out = {};
        Object.keys(apiMap).forEach(k => { const v = (modal.querySelector('#' + apiMap[k]).value || '').trim(); if(v) out[k] = v; });
        try { localStorage.setItem('studio_api_settings', JSON.stringify(out)); } catch(_){}
        showCacheToast('ok', 'API settings saved, reloading...', 1500);
        setTimeout(reloadAll, 500);
      };
      if(apiClear) apiClear.onclick = () => {
        try { localStorage.removeItem('studio_api_settings'); } catch(_){}
        showCacheToast('ok', 'Saved API keys cleared, reloading...', 1500);
        setTimeout(reloadAll, 500);
      };

      const expBtn = modal.querySelector('#hcExportBackupBtn');
      const impBtn = modal.querySelector('#hcImportBackupBtn');
      const impInp = modal.querySelector('#hcImportBackupInput');
      if(expBtn) expBtn.onclick = () => exportPersonalBackup(expBtn);
      if(impBtn && impInp){
        impBtn.onclick = () => impInp.click();
        impInp.onchange = async (e) => {
          const f = e.target.files && e.target.files[0];
          e.target.value = '';
          if(f) await importPersonalBackup(f, impBtn);
        };
      }
    }

    const soundToggle = modal.querySelector('#hcSetSoundToggle');
    const flashToggle = modal.querySelector('#hcSetFlashToggle');
    if(soundToggle) soundToggle.checked = isSoundEnabled();
    if(flashToggle) flashToggle.checked = isFlashTitleEnabled();

    try {
      const sv = JSON.parse(localStorage.getItem('studio_api_settings') || '{}') || {};
      Object.keys({GRSAI_KEY:'hcApiGrsaiKey',GRSAI_BASE:'hcApiGrsaiBase',API_KEY:'hcApiVideoKey',IMGBB_KEY:'hcApiImgbbKey',OSS_UPLOAD:'hcApiUploadUrl'}).forEach(k => { const el = modal.querySelector('#' + ({GRSAI_KEY:'hcApiGrsaiKey',GRSAI_BASE:'hcApiGrsaiBase',API_KEY:'hcApiVideoKey',IMGBB_KEY:'hcApiImgbbKey',OSS_UPLOAD:'hcApiUploadUrl'})[k]); if(el) el.value = sv[k] || ''; });
    } catch(_){}
    renderHotkeyUI();
    refreshBackupStatsUI();
    postToNative({ type: 'studio:hotkey-get' });

    modal.classList.add('open');
  }

  /* ===================================================
     One-Click Personal Data Backup / Migration (Product Presets + Groups + Custom Prompts + Preferences)
     =================================================== */
  const RP_DB_NAME = 'studio_ref_presets_v1';
  const RP_STORE_NAME = 'presets';
  const RP_CATS_KEY = 'studio_rp_cats_v1';
  const RP_SIZE_KEY = 'studio_rp_card_size_v1';
  const PROMPT_LIB_KEY = 'studio_prompt_library_v1';

  function rpBackupDbReq(mode, run){
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(RP_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if(!db.objectStoreNames.contains(RP_STORE_NAME)){
          db.createObjectStore(RP_STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        let txReq;
        const tx = db.transaction(RP_STORE_NAME, mode);
        try { txReq = run(tx.objectStore(RP_STORE_NAME)); }
        catch(e){ db.close(); reject(e); return; }
        tx.oncomplete = () => {
          db.close();
          try { resolve(txReq && 'result' in txReq ? txReq.result : undefined); }
          catch(_){ resolve(undefined); }
        };
        tx.onabort = () => { db.close(); reject(tx.error || new Error('Transaction aborted')); };
        tx.onerror = () => { db.close(); reject(tx.error || new Error('Transaction failed')); };
      };
      req.onerror = () => reject(req.error || new Error('Unable to read reference library'));
    });
  }

  function readCustomPromptsRaw(){
    try {
      const raw = JSON.parse(localStorage.getItem(PROMPT_LIB_KEY) || 'null');
      return raw;
    } catch(_){ return null; }
  }

  function countCustomPrompts(raw){
    if(!raw) return 0;
    if(Array.isArray(raw)) return raw.length;
    if(typeof raw === 'object'){
      let n = 0;
      Object.keys(raw).forEach(k => { if(Array.isArray(raw[k])) n += raw[k].length; });
      return n;
    }
    return 0;
  }

  async function refreshBackupStatsUI(){
    const el = document.getElementById('hcBackupStats');
    if(!el) return;
    try {
      const refs = (await rpBackupDbReq('readonly', s => s.getAll())) || [];
      let cats = [];
      try { cats = JSON.parse(localStorage.getItem(RP_CATS_KEY) || '[]'); } catch(_){}
      const pCount = countCustomPrompts(readCustomPromptsRaw());
      const refBytes = refs.reduce((s, x) => s + ((x && x.blob && x.blob.size) || (x && x.size) || 0), 0);
      const mbTxt = refBytes > 0 ? (', est. ' + (refBytes / (1024 * 1024)).toFixed(1) + ' MB') : '';
      el.textContent = 'Current assets:' + refs.length + ' reference presets' + mbTxt + ' · ' + (Array.isArray(cats) && cats.length ? cats.length : 4) + ' groups · ' + pCount + ' custom prompts';
    } catch(_){
      el.textContent = 'Export local reference presets, groups, custom prompts, and preferences';
    }
  }

  async function exportPersonalBackup(btn){
    if(typeof global.JSZip === 'undefined'){
      showCacheToast('err', 'Compression module not ready, please refresh and retry', 3000);
      return;
    }
    const oldHtml = btn ? btn.innerHTML : '';
    if(btn){ btn.disabled = true; btn.textContent = 'Packaging backup...'; }
    try {
      const zip = new global.JSZip();
      const refs = (await rpBackupDbReq('readonly', s => s.getAll())) || [];
      const refMeta = [];
      const folder = zip.folder('ref_presets');

      refs.forEach(item => {
        if(!item || !item.id || !item.blob) return;
        const mime = item.mime || item.blob.type || 'image/jpeg';
        const ext = mime.includes('png') ? '.png' : mime.includes('webp') ? '.webp' : '.jpg';
        const fileName = item.id + ext;
        folder.file(fileName, item.blob);
        let thumbName = '';
        if(item.thumbBlob){
          const tMime = item.thumbBlob.type || 'image/webp';
          const tExt = tMime.includes('webp') ? '.webp' : '.jpg';
          thumbName = item.id + '_thumb' + tExt;
          folder.file(thumbName, item.thumbBlob);
        }
        refMeta.push({
          id: item.id,
          name: item.name || 'Untitled Image',
          category: item.category || 'Product',
          width: item.width || 0,
          height: item.height || 0,
          size: item.size || item.blob.size || 0,
          mime: mime,
          createdAt: item.createdAt || Date.now(),
          file: fileName,
          thumbFile: thumbName
        });
      });

      let cats = null;
      try { cats = JSON.parse(localStorage.getItem(RP_CATS_KEY) || 'null'); } catch(_){}
      const cardSize = localStorage.getItem(RP_SIZE_KEY) || '';
      const promptsRaw = readCustomPromptsRaw();

      zip.file('ref_presets_meta.json', JSON.stringify(refMeta, null, 2));
      zip.file('categories.json', JSON.stringify({ cats: cats, cardSize: cardSize }, null, 2));
      zip.file('prompts.json', JSON.stringify(promptsRaw, null, 2));
      zip.file('settings.json', JSON.stringify({
        sound: isSoundEnabled(),
        flash: isFlashTitleEnabled(),
        hotkey: loadLocalHotkey()
      }, null, 2));
      zip.file('manifest.json', JSON.stringify({
        app: 'EcomStudio',
        schema: 1,
        version: (global.APP_CFG && global.APP_CFG.TOOL_VERSION) || '4.3.10',
        exportedAt: new Date().toISOString(),
        counts: { refPresets: refMeta.length, prompts: countCustomPrompts(promptsRaw) }
      }, null, 2));

      const blob = await zip.generateAsync({ type: 'blob' });
      const now = new Date();
      const pad = v => String(v).padStart(2, '0');
      const fname = 'OpenEcomAI_Backup_' + now.getFullYear() + pad(now.getMonth() + 1) + pad(now.getDate()) + '_' + pad(now.getHours()) + pad(now.getMinutes()) + '.zip';

      if(global.StudioSave && typeof global.StudioSave.saveBlob === 'function'){
        global.StudioSave.saveBlob(blob, fname);
      } else {
        const u = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = u; a.download = fname;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(u), 3000);
      }
      showCacheToast('ok', 'Backup exported successfully (includes ' + refMeta.length + ' reference presets)', 2800);
    } catch(err){
      console.error('Export backup failed:', err);
      showCacheToast('err', 'Backup export failed:' + (err && err.message ? err.message : err), 3500);
    } finally {
      if(btn){ btn.disabled = false; btn.innerHTML = oldHtml; }
    }
  }

  async function importPersonalBackup(file, btn){
    if(typeof global.JSZip === 'undefined'){
      showCacheToast('err', 'Compression module not ready, please refresh and retry', 3000);
      return;
    }
    const oldHtml = btn ? btn.innerHTML : '';
    if(btn){ btn.disabled = true; btn.textContent = 'Importing and restoring...'; }
    try {
      const zip = await global.JSZip.loadAsync(file);
      const manifestFile = zip.file('manifest.json');
      if(!manifestFile) throw new Error('Not a valid OpenEcom AI backup package (missing manifest.json)');
      const manifest = JSON.parse(await manifestFile.async('string'));
      if(!manifest || manifest.app !== 'EcomStudio') throw new Error('Backup package format mismatch');

      let addedRefs = 0, addedCats = 0, addedPrompts = 0;

      // 1. Restore groups and thumbnail size
      const catsFile = zip.file('categories.json');
      if(catsFile){
        try {
          const cd = JSON.parse(await catsFile.async('string'));
          if(cd && Array.isArray(cd.cats) && cd.cats.length){
            let curCats = ['Product', 'Packaging', 'Scene', 'Other'];
            try {
              const saved = JSON.parse(localStorage.getItem(RP_CATS_KEY) || 'null');
              if(Array.isArray(saved) && saved.length) curCats = saved;
            } catch(_){}
            cd.cats.forEach(c => {
              const name = String(c || '').trim();
              if(name && curCats.indexOf(name) < 0){
                const oi = curCats.indexOf('Other');
                if(oi >= 0) curCats.splice(oi, 0, name);
                else curCats.push(name);
                addedCats++;
              }
            });
            localStorage.setItem(RP_CATS_KEY, JSON.stringify(curCats));
          }
          if(cd && cd.cardSize) localStorage.setItem(RP_SIZE_KEY, String(cd.cardSize));
        } catch(_){}
      }

      // 2. Merge reference presets into IndexedDB
      const metaFile = zip.file('ref_presets_meta.json');
      if(metaFile){
        const metaList = JSON.parse(await metaFile.async('string'));
        if(Array.isArray(metaList) && metaList.length){
          const existing = (await rpBackupDbReq('readonly', s => s.getAll())) || [];
          const existingIds = new Set(existing.map(x => x && x.id));
          for(const m of metaList){
            if(!m || !m.id || !m.file || existingIds.has(m.id)) continue;
            const imgEntry = zip.file('ref_presets/' + m.file);
            if(!imgEntry) continue;
            const rawArr = await imgEntry.async('arraybuffer');
            const blob = new Blob([rawArr], { type: m.mime || 'image/jpeg' });
            let thumbBlob = null;
            if(m.thumbFile){
              const tEntry = zip.file('ref_presets/' + m.thumbFile);
              if(tEntry){
                const tArr = await tEntry.async('arraybuffer');
                thumbBlob = new Blob([tArr], { type: m.thumbFile.endsWith('.webp') ? 'image/webp' : 'image/jpeg' });
              }
            }
            const record = {
              id: m.id,
              name: m.name || 'Untitled Image',
              category: m.category || 'Product',
              blob: blob,
              thumbBlob: thumbBlob || blob,
              width: m.width || 0,
              height: m.height || 0,
              size: blob.size,
              mime: m.mime || blob.type || 'image/jpeg',
              createdAt: m.createdAt || Date.now()
            };
            await rpBackupDbReq('readwrite', s => s.put(record));
            existingIds.add(m.id);
            addedRefs++;
          }
        }
      }

      // 3. Merge custom prompt library
      const promptsFile = zip.file('prompts.json');
      if(promptsFile){
        try {
          const impP = JSON.parse(await promptsFile.async('string'));
          if(impP){
            const curP = readCustomPromptsRaw();
            if(Array.isArray(impP)){
              const base = Array.isArray(curP) ? curP.slice() : [];
              const ids = new Set(base.map(x => x && (x.id || x.title)));
              impP.forEach(item => {
                const k = item && (item.id || item.title);
                if(item && k && !ids.has(k)){ base.push(item); ids.add(k); addedPrompts++; }
              });
              localStorage.setItem(PROMPT_LIB_KEY, JSON.stringify(base));
            } else if(typeof impP === 'object'){
              const base = (curP && typeof curP === 'object' && !Array.isArray(curP)) ? Object.assign({}, curP) : {};
              Object.keys(impP).forEach(k => {
                if(Array.isArray(impP[k])){
                  const arr = Array.isArray(base[k]) ? base[k].slice() : [];
                  const ids = new Set(arr.map(x => x && (x.id || x.title)));
                  impP[k].forEach(it => {
                    const ik = it && (it.id || it.title);
                    if(it && ik && !ids.has(ik)){ arr.push(it); ids.add(ik); addedPrompts++; }
                  });
                  base[k] = arr;
                } else if(!(k in base)){
                  base[k] = impP[k];
                }
              });
              localStorage.setItem(PROMPT_LIB_KEY, JSON.stringify(base));
            }
          }
        } catch(_){}
      }

      // 4. Restore preferences
      const setFile = zip.file('settings.json');
      if(setFile){
        try {
          const sd = JSON.parse(await setFile.async('string'));
          if(sd && typeof sd.sound === 'boolean') setSoundEnabled(sd.sound);
          if(sd && typeof sd.flash === 'boolean') setFlashTitleEnabled(sd.flash);
          if(sd && sd.hotkey && typeof sd.hotkey.vk === 'number'){
            hotkeyState = Object.assign({}, hotkeyState, sd.hotkey);
            saveLocalHotkey(hotkeyState);
            renderHotkeyUI();
            postToNative({
              type: 'studio:hotkey-set',
              enabled: !!hotkeyState.enabled,
              modifiers: hotkeyState.modifiers & 7,
              vk: hotkeyState.vk,
              display: hotkeyState.display || DEFAULT_HOTKEY.display
            });
          }
        } catch(_){}
      }

      // Sync and refresh reference preset library in current page and iframes
      if(global.StudioRefPresets && typeof global.StudioRefPresets.loadAll === 'function'){
        global.StudioRefPresets.loadAll();
      }
      const tf = document.getElementById('toolFrame');
      if(tf && tf.contentWindow){
        try { tf.contentWindow.postMessage({ type: 'studio:backup-restored' }, '*'); } catch(_){}
      }

      await refreshBackupStatsUI();
      showCacheToast('ok', 'Restore complete: added ' + addedRefs + ' reference presets,' + addedCats + ' groups,' + addedPrompts + ' custom prompts', 3600);
    } catch(err){
      console.error('Import backup failed:', err);
      showCacheToast('err', 'Import failed:' + (err && err.message ? err.message : err), 3800);
    } finally {
      if(btn){ btn.disabled = false; btn.innerHTML = oldHtml; }
    }
  }

  // Shortcut listener: Ctrl+, or Cmd+, opens Preferences directly
  window.addEventListener('keydown', (e) => {
    if((e.ctrlKey || e.metaKey) && e.key === ',') {
      e.preventDefault();
      openSettings();
    }
  });

  // Expose globally
  global.StudioCache = {
    ensureInit,
    putImage,
    getImage,
    getImageBlob,
    getAllItems,
    hasImage,
    isLiveUrl,
    getStats,
    clearAll,
    getSyncInfo: getSyncInfoSync,
    pickSyncDir,
    openSyncFolder,
    syncAllToDir,
    unlinkSyncDir,
    handleFrameMessage,
    openCacheManager,
    copyToClipboard,
    openLightbox,
    closeLightbox,
    showToast: showCacheToast,
    openSettings,
    playChime,
    notifyDone,
    isSoundEnabled,
    setSoundEnabled,
    isFlashTitleEnabled,
    setFlashTitleEnabled,
    MAX_ITEMS,
    MAX_BYTES
  };
  global.openGlobalSettings = openSettings;
  global.playChime = playChime;

})(window);
