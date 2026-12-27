// 미리보기용: 서버 대신 바깥 페이지(가상 서버)와 이야기합니다. 실제 자막기 화면 코드는 그대로 씁니다.
(() => {
  for (const k of ['localStorage', 'sessionStorage']) { try { window[k].getItem('x'); } catch { const m = {}; const s = new Proxy({ getItem: (a) => m[a] ?? null, setItem: (a, v) => { m[a] = String(v); } }, { get: (t, a) => t[a] ?? m[a], set: (t, a, v) => { m[a] = String(v); return true; } }); Object.defineProperty(window, k, { value: s }); } }
  const [mode, pv] = location.hash.slice(1).split('-'); if (mode) window.__MODE = mode; window.__PV = !!pv;
  const waits = new Map(), kids = new Map(), subs = new Set(), frames = new Set(); let n = 0, last = null;
  const role = window.__ROLE || (pv ? 'preview' : mode);
  addEventListener('message', (e) => {
    const m = e.data; if (!m || !m.jm) return;
    if (e.source === parent) {
      if (m.jm === 'res') { if (waits.has(m.id)) { waits.get(m.id)(m); waits.delete(m.id); } else if (kids.has(m.id)) { kids.get(m.id).postMessage(m, '*'); kids.delete(m.id); } }
      else { if (m.ev === 'state') last = m; for (const f of subs) f(m); for (const f of frames) try { f.postMessage(m, '*'); } catch {} }
    } else if (m.jm === 'req') { kids.set(m.id, e.source); parent.postMessage(m, '*'); }
    else if (m.jm === 'sub') { frames.add(e.source); if (last) e.source.postMessage(last, '*'); }
  });
  const real = window.fetch.bind(window);
  window.fetch = (u, o = {}) => {
    if (typeof u !== 'string' || !u.startsWith('/')) return real(u, o);
    const id = role + Math.random().toString(36).slice(2) + n++;
    return new Promise((ok) => { waits.set(id, (m) => ok({ ok: true, status: 200, json: async () => m.body, text: async () => JSON.stringify(m.body) })); parent.postMessage({ jm: 'req', id, url: u, method: o.method || 'GET', body: o.body }, '*'); });
  };
  window.EventSource = class { constructor() { this.h = {}; subs.add((m) => (this.h[m.ev] || []).forEach(f => f({ data: JSON.stringify(m.data) }))); parent.postMessage({ jm: 'sub', role }, '*'); setTimeout(() => this.onopen && this.onopen(), 0); } addEventListener(e, f) { (this.h[e] ||= []).push(f); } };
})();
