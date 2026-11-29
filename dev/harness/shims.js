// ── GM_* shims ─────────────────────────────────────────────────────────
  // `?force=legacy|modern` pins the compat profile for fallback checks; the
  // production script only reads it in this harness (see core/compat/index.js).
  const forced = new URLSearchParams(location.search).get('force');
  if (forced === 'legacy' || forced === 'modern') window.__XP_FORCE_DOM__ = forced;
  window.__XP_DEBUG__ = true;
  window.__store = JSON.parse(localStorage.getItem('__gm') || '{}');
  // `?settings=<base64 JSON>` seeds GM storage before the userscript boots, so a
  // manual check can start from a specific configuration (e.g. Appearance).
  // Only the settings key is replaced; everything else in the store is kept.
  const seeded = new URLSearchParams(location.search).get('settings');
  if (seeded) {
    try {
      window.__store.xp_settings_v1 = JSON.parse(atob(seeded));
      localStorage.setItem('__gm', JSON.stringify(window.__store));
    } catch {
      console.warn('ignored ?settings seed: expected base64-encoded JSON');
    }
  }
  window.GM_getValue = (k, d) => (k in window.__store ? JSON.parse(JSON.stringify(window.__store[k])) : d);
  window.GM_setValue = (k, v) => { window.__store[k] = JSON.parse(JSON.stringify(v)); localStorage.setItem('__gm', JSON.stringify(window.__store)); };
  window.GM_registerMenuCommand = (name) => console.log('menu command:', name);
  window.GM_addStyle = (css) => { const s = document.createElement('style'); s.textContent = css; document.head.append(s); return s; };
  window.GM_xmlhttpRequest = (d) => {
    const ctrl = new AbortController();
    const headers = {};
    for (const [k, v] of Object.entries(d.headers || {})) if (!/^(user-agent|origin|referer)$/i.test(k)) headers[k] = v;
    fetch('/proxy?url=' + encodeURIComponent(d.url), { method: d.method || 'GET', headers, body: d.data, signal: ctrl.signal })
      .then(async (r) => {
        const type = d.responseType;
        let response; let responseText = '';
        if (type === 'blob') response = await r.blob();
        else if (type === 'arraybuffer') response = await r.arrayBuffer();
        else { responseText = await r.text(); response = type === 'json' ? JSON.parse(responseText) : responseText; }
        d.onprogress?.({ loaded: response.size || 1, total: response.size || 1 });
        d.onload?.({ status: r.status, response, responseText });
      })
      .catch((e) => (e.name === 'AbortError' ? d.onabort?.() : d.onerror?.(e)));
    return { abort: () => ctrl.abort() };
  };
