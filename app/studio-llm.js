/*!
 * OpenEcom AI · Shared LLM Client (GRSAI)
 * Provides streaming chat, multimodal vision, and prompt polishing
 */
(function (root) {
  'use strict';

  const LLM_MODEL = 'gemini-3.5-flash-lite';
  const LLM_MODELS = [
    { id: 'gemini-3.5-flash-lite', name: 'Gemini 3.5 Flash-Lite (Fast & Economical)' },
    { id: 'gemini-3.1-flash-lite', name: 'Gemini 3.1 Flash-Lite (Lowest Cost)' },
    { id: 'gemini-3.8-flash', name: 'Gemini 3.8 Flash (Balanced Copy)' },
    { id: 'gpt-6.2-sol', name: 'GPT-6.2 Sol (Fast Vision Fallback)' }
  ];
  const FALLBACK_BASE = 'https://grsaiapi.com';
  const FALLBACK_KEY = '';

  function getConfig() {
    const cfg = (root.APP_CFG && typeof root.APP_CFG === 'object') ? root.APP_CFG : {};
    const base = String(cfg.GRSAI_BASE || FALLBACK_BASE).replace(/\/+$/, '');
    const key = String(cfg.GRSAI_KEY || FALLBACK_KEY).trim();
    return { base, key };
  }

  function blobToDataUrl(blob, maxDim) {
    maxDim = maxDim || 1024;
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Failed to read image'));
      reader.onload = () => {
        const raw = String(reader.result || '');
        if (!raw.startsWith('data:image/')) { resolve(raw); return; }
        const img = new Image();
        img.onerror = () => resolve(raw);
        img.onload = () => {
          let w = img.naturalWidth || img.width || 0;
          let h = img.naturalHeight || img.height || 0;
          if (!w || !h) { resolve(raw); return; }
          if (w > maxDim || h > maxDim) {
            if (w >= h) { h = Math.round(h * maxDim / w); w = maxDim; }
            else { w = Math.round(w * maxDim / h); h = maxDim; }
          }
          try {
            const cv = document.createElement('canvas');
            cv.width = w; cv.height = h;
            const ctx = cv.getContext('2d');
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, w, h);
            ctx.drawImage(img, 0, 0, w, h);
            resolve(cv.toDataURL('image/jpeg', 0.85));
          } catch (e) {
            resolve(raw);
          }
        };
        img.src = raw;
      };
      reader.readAsDataURL(blob);
    });
  }

  async function toImagePart(src, maxDim) {
    if (!src) return null;
    if (typeof Blob !== 'undefined' && src instanceof Blob) {
      const url = await blobToDataUrl(src, maxDim);
      return url ? { type: 'image_url', image_url: { url } } : null;
    }
    if (typeof src === 'object') {
      if (src.file && src.file instanceof Blob) return toImagePart(src.file, maxDim);
      const picked = src.url || src.preview || '';
      return picked ? toImagePart(picked, maxDim) : null;
    }
    const s = String(src).trim();
    if (!s) return null;
    if (/^https?:\/\//i.test(s) || s.startsWith('data:image/')) {
      return { type: 'image_url', image_url: { url: s } };
    }
    if (s.startsWith('blob:')) {
      try {
        const res = await fetch(s);
        const blob = await res.blob();
        const url = await blobToDataUrl(blob, maxDim);
        return url ? { type: 'image_url', image_url: { url } } : null;
      } catch (e) {
        return null;
      }
    }
    return null;
  }

  function friendlyError(err) {
    if (!err) return 'Request failed; please try again later';
    if (err.name === 'AbortError') return err.reason === 'timeout' ? 'Model response timed out; retry or switch to a faster model' : 'Generation stopped';
    const msg = String(err.message || err);
    if (/401|403/.test(msg)) return 'API key missing or unauthorized. Configure your key in Preferences -> API Settings or app/config.js.';
    if (/429/.test(msg)) return 'Rate limit reached or insufficient balance; please try again later';
    if (/5\d\d/.test(msg)) return 'LLM service is temporarily busy; please try again later';
    return msg;
  }

  function extractDelta(json) {
    const c = json && json.choices && json.choices[0];
    if (!c) return '';
    if (c.delta && typeof c.delta.content === 'string') return c.delta.content;
    if (c.message && typeof c.message.content === 'string') return c.message.content;
    return '';
  }

  async function chat(messages, opts) {
    opts = opts || {};
    const cfg = getConfig();
    if (!cfg.key) throw new Error('Grsai API key is not configured. Open Preferences -> API Settings (or edit app/config.js) to add your key.');
    const model = opts.model || LLM_MODEL;
    const stream = opts.stream !== false;
    const timeoutMs = typeof opts.timeoutMs === 'number' ? opts.timeoutMs : 45000;
    const payload = { model, stream, messages };
    if (typeof opts.temperature === 'number') payload.temperature = opts.temperature;
    if (typeof opts.maxTokens === 'number') payload.max_tokens = opts.maxTokens;

    const innerCtl = new AbortController();
    let timedOut = false;
    const timer = timeoutMs > 0 ? setTimeout(() => { timedOut = true; innerCtl.abort(); }, timeoutMs) : 0;
    const onExtAbort = () => innerCtl.abort();
    if (opts.signal) {
      if (opts.signal.aborted) { clearTimeout(timer); const ae = new Error('Aborted'); ae.name = 'AbortError'; throw ae; }
      opts.signal.addEventListener('abort', onExtAbort, { once: true });
    }

    try {
      const r = await fetch(cfg.base + '/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': 'Bearer ' + cfg.key,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload),
        signal: innerCtl.signal
      });

      if (!r.ok) {
        let detail = '';
        try {
          const txt = await r.text();
          const j = JSON.parse(txt);
          detail = (j && j.error && (j.error.message || j.error)) || j.message || txt.slice(0, 160);
        } catch (e) {}
        if (r.status === 401 || r.status === 403) throw new Error('HTTP ' + r.status + ' Authentication failed');
        if (r.status === 429) throw new Error('HTTP 429 Too many requests or insufficient balance');
        throw new Error('HTTP ' + r.status + (detail ? ':' + detail : ''));
      }

      const ct = (r.headers.get('content-type') || '').toLowerCase();
      if (!stream || ct.indexOf('application/json') >= 0) {
        const data = await r.json();
        const text = extractDelta(data);
        if (text && typeof opts.onDelta === 'function') opts.onDelta(text, text);
        return { content: text, usage: data.usage || null, model: data.model || model };
      }

      if (!r.body || typeof r.body.getReader !== 'function') {
        const text = await r.text();
        if (typeof opts.onDelta === 'function') opts.onDelta(text, text);
        return { content: text, usage: null, model };
      }

      const reader = r.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buf = '';
      let full = '';
      let usage = null;

      const handleLine = (raw) => {
        const line = raw.trim();
        if (!line || line.startsWith(':')) return;
        if (!line.startsWith('data:')) return;
        const body = line.slice(5).trim();
        if (!body || body === '[DONE]') return;
        try {
          const parsed = JSON.parse(body);
          if (parsed.usage) usage = parsed.usage;
          const delta = extractDelta(parsed);
          if (delta) {
            full += delta;
            if (typeof opts.onDelta === 'function') opts.onDelta(delta, full);
          }
        } catch (e) {}
      };

      while (true) {
        const step = await reader.read();
        if (step.done) break;
        buf += decoder.decode(step.value, { stream: true });
        const lines = buf.split(/\r?\n/);
        buf = lines.pop() || '';
        for (let i = 0; i < lines.length; i++) handleLine(lines[i]);
      }
      buf += decoder.decode();
      if (buf) buf.split(/\r?\n/).forEach(handleLine);

      return { content: full, usage, model };
    } catch (err) {
      if (err && err.name === 'AbortError' && timedOut) {
        err.reason = 'timeout';
      }
      throw err;
    } finally {
      clearTimeout(timer);
      if (opts.signal) opts.signal.removeEventListener('abort', onExtAbort);
    }
  }

  function cleanPromptOutput(text) {
    let s = String(text || '').trim();
    s = s.replace(/^```[\w-]*\s*\n?/i, '').replace(/\n?```$/i, '').trim();
    if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith('“') && s.endsWith('”'))) {
      s = s.slice(1, -1).trim();
    }
    return s;
  }

  async function polishPrompt(opts) {
    opts = opts || {};
    const isVideo = opts.mode === 'video';
    const rawText = String(opts.rawText || '').trim();
    const rawImgs = Array.isArray(opts.images) ? opts.images.slice(0, 4) : [];
    const parts = [];

    for (let i = 0; i < rawImgs.length; i++) {
      const p = await toImagePart(rawImgs[i], 896);
      if (p) parts.push(p);
    }

    if (!rawText && !parts.length) {
      throw new Error('Enter a scene idea or upload a reference image before clicking AI Polish');
    }

    const sys = isVideo
      ? 'You are a senior e-commerce video and AIGC storyboard director (for Kling Omni, Wan 3.0, and HappyWan).' +
        'Your job is to rewrite or craft the user brief request or reference image into a ready-to-use English AI video generation prompt.' +
        'Requirements: 1. Stay faithful to the original product and core intent without altering product appearance or inventing colors or materials that conflict with the reference image;' +
        '2. Clearly specify camera motion (such as locked shot, slow push-in, gentle orbit), subject action pacing and subtle changes, lighting quality, and environment atmosphere;' +
        '3. Keep the language tight, vivid, and visual, within 60-140 words;' +
        '4. Output only the final prompt body ready to paste and submit, with no title, numbering, quotes, or explanations.'
      : 'You are a senior e-commerce visual designer and AI image prompt specialist (for NanoBanana 2.1 / Pro and GPT-Image).' +
        'Your job is to polish or reverse-engineer the user brief idea or product reference image into a high-quality English image generation prompt.' +
        'Requirements: 1. If a reference image is provided, inspect its form, colorway, and materials accurately and keep the product appearance strictly consistent without altering the subject;' +
        '2. Specify camera angle, framing, lighting quality, and realistic environmental details, avoiding empty buzzword spam like 8k or best quality;' +
        '3. Keep it within 60-140 words, natural and realistic for strong out-of-the-box results;' +
        '4. Output only the final ready-to-paste prompt body, with no title, prefix, suffix, quotes, or explanations.';

    const userText = rawText
      ? (parts.length
          ? 'Based on the attached image, polish the following idea into a ready-to-submit English prompt:\n' + rawText
          : 'Polish the following casual idea into a ready-to-submit English prompt:\n' + rawText)
      : (isVideo
          ? 'Observe the subject and scene in the attached image and write an English motion prompt for a product showcase video (including camera movement and natural action):'
          : 'Observe the product and visual style in the attached image and write a high-quality English e-commerce scene image prompt:');

    const userContent = parts.length
      ? [{ type: 'text', text: userText }].concat(parts)
      : userText;

    let last = '';
    const res = await chat(
      [{ role: 'system', content: sys }, { role: 'user', content: userContent }],
      {
        stream: true,
        temperature: 0.65,
        signal: opts.signal,
        onDelta: (_, full) => {
          last = cleanPromptOutput(full);
          if (typeof opts.onDelta === 'function') opts.onDelta(last);
        }
      }
    );
    return cleanPromptOutput(res.content || last);
  }

  root.StudioLLM = {
    MODEL: LLM_MODEL,
    MODELS: LLM_MODELS,
    getConfig,
    chat,
    polishPrompt,
    toImagePart,
    fileToDataUrl: blobToDataUrl,
    friendlyError
  };
})(window);
