'use strict';
/* Verbindung zwischen Oberfläche und Android. Fehlt „KIPort“ (normaler Browser), passiert hier nichts. */
(() => {
  const port = window.KIPort; if (!port) return;
  const post = o => port.postMessage(JSON.stringify(o));
  const calls = new Map(), waits = new Map(); let seq = 0, onLoad = null;
  const bytes = b64 => { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };
  const N = window.NATIVE = {
    version: '', on: {}, send: post, bytes,
    call: (op, args = {}) => new Promise((res, rej) => { const i = ++seq; waits.set(i, { res, rej }); post({ ...args, t: 'call', i, op }); }),
    load: () => new Promise(r => { onLoad = r; post({ t: 'load' }); }),
    saveKeys: v => new Promise((res, rej) => { const i = ++seq; waits.set(i, { res, rej }); post({ t: 'keys', i, v: JSON.stringify(v) }); }),
  };
  port.onmessage = e => {
    const m = JSON.parse(e.data), c = m.i != null && calls.get(m.i);
    switch (m.t) {
      case 'head': if (c) c.head(m.s, m.h); break;
      case 'data': if (c) c.data(bytes(m.d)); break;
      case 'end': if (c) c.end(); break;
      case 'fail': if (c) c.fail(new TypeError(m.x)); break;
      case 'loaded': N.version = m.version || ''; if (onLoad) onLoad(m); break;
      case 'ret': case 'saved': { const w = waits.get(m.i); waits.delete(m.i); if (w) m.x ? w.rej(new Error(m.x)) : w.res(m.v); break; }
      default: if (N.on[m.t]) N.on[m.t](m);
    }
  };
  const webFetch = window.fetch.bind(window);
  // Anfragen an fremde Server übernimmt Android: keine CORS-Sperre, kein Umweg über einen Worker
  window.fetch = (input, init = {}) => {
    let url; try { url = new URL(typeof input === 'string' ? input : input.url || String(input), location.href); } catch (e) { return Promise.reject(new TypeError('Ungültige Adresse')); }
    if (url.origin === location.origin || !/^https?:$/.test(url.protocol)) return webFetch(input, init);
    return new Promise((resolve, reject) => {
      const i = ++seq, sig = init.signal, gone = () => new DOMException('Abgebrochen', 'AbortError');
      if (sig?.aborted) return reject(gone());
      let ctl = null, over = false;
      const finish = () => { over = true; calls.delete(i); sig?.removeEventListener('abort', stop); };
      const kill = err => { if (over) return; const c = ctl; finish(); if (c) { try { c.error(err); } catch { /* schon zu */ } } else reject(err); };
      const stop = () => { if (over) return; post({ t: 'abort', i }); kill(gone()); };
      calls.set(i, {
        head(status, headers) {
          const body = new ReadableStream({ start(c) { ctl = c; }, cancel() { if (!over) { post({ t: 'abort', i }); finish(); } } });
          const h2 = new Headers(); for (const [k, v] of Object.entries(headers || {})) { try { h2.set(k, v); } catch { /* ungültiger Kopf */ } }
          const r = new Response([204, 205, 304].includes(status) ? null : body, { status: status < 200 || status > 599 ? 502 : status, headers: h2 });
          resolve(r);
        },
        data(u) { if (!over) ctl.enqueue(u); },
        end() { if (over) return; const c = ctl; finish(); c.close(); },
        fail: kill,
      });
      sig?.addEventListener('abort', stop);
      const h = {}; new Headers(init.headers || {}).forEach((v, k) => { h[k] = v; });
      const o = { t: 'req', i, url: url.href, method: init.method || 'GET', h, web: !!init.kiWeb };
      if (init.body != null) o.body = String(init.body);
      post(o);
    });
  };
})();
