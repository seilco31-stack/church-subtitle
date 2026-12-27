// 꿈심 자막기 서버 — 설치 패키지 없이 Node.js만으로 실행됩니다.
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const { execFile } = require('child_process');
const { createAtem, findAtems } = require('./atem');
const ROOT = __dirname;
// exe로 실행하면 exe가 있는 폴더(HOME)에 data를 둡니다.
const APP = process.env.JAMAKGI_HOME, HOME = APP || ROOT;
const fail = (msg) => { if (APP) return process.emit('jamakgi-fail', msg); console.log('\n  ' + msg); process.exit(1); };
let cfg = { port: 4000, dataDir: 'data' };
try { Object.assign(cfg, JSON.parse(fs.readFileSync(path.join(HOME, 'config.json'), 'utf8'))); } catch {}
const DATA = path.resolve(HOME, cfg.dataDir), MEDIA = path.join(DATA, 'media');
fs.mkdirSync(MEDIA, { recursive: true });
const FONTS = path.join(DATA, 'fonts'); fs.mkdirSync(FONTS, { recursive: true });
let fontList = [];
const scanFonts = () => { try { fontList = fs.readdirSync(FONTS).filter(f => /\.(ttf|otf|woff2?)$/i.test(f)).sort().map(f => ({ name: f.replace(/\.[^.]+$/, ''), url: '/fonts/' + encodeURIComponent(f) })); } catch { fontList = []; } };
scanFonts(); setInterval(() => { const b = JSON.stringify(fontList); scanFonts(); if (b !== JSON.stringify(fontList)) pushState(); }, 5000);
const DBF = path.join(DATA, 'db.json');
const uid = () => Math.random().toString(36).slice(2, 9);
const T = (title) => ({ id: uid(), type: 'text', title, text: '' });
const S = (title) => ({ id: uid(), type: 'song', title, songId: null });
const B = (title) => ({ id: uid(), type: 'bible', title, label: '', text: '' });
const defaults = () => ({
  settings: { lines: 2, liveSize: 6, bcSize: 3.4, bcBox: true, bcImages: false, bg: '' },
  songs: [], plans: [],
  templates: [
    { id: uid(), name: '주일예배', items: [T('예배로의 부름'), S('찬양 1'), S('찬양 2'), S('찬양 3'), T('대표기도'), B('성경봉독'), T('설교 제목'), S('결단 찬양'), T('광고'), T('축도')] },
    { id: uid(), name: '수요예배', items: [S('찬양 1'), S('찬양 2'), T('기도'), B('성경봉독'), T('설교 제목'), T('광고')] },
    { id: uid(), name: '청년예배', items: [S('찬양 1'), S('찬양 2'), S('찬양 3'), S('찬양 4'), B('성경봉독'), T('설교 제목'), S('결단 찬양'), T('광고')] },
  ],
});
let db; try { db = JSON.parse(fs.readFileSync(DBF, 'utf8')); } catch { db = defaults(); }
let dbMtime = 0; try { dbMtime = fs.statSync(DBF).mtimeMs; } catch {}
const saveDb = () => { fs.writeFileSync(DBF, JSON.stringify(db, null, 1)); dbMtime = fs.statSync(DBF).mtimeMs; };

const st = { deck: [], index: -1, blank: false, clear: false, rev: 0, at: 0 };
const clients = new Set();
const peers = () => { const c = { control:0, live:0, broadcast:0, stage:0, remote:0 }; for (const x of clients) if (c[x.role] != null) c[x.role]++; return c; };
const pub = () => ({ index: st.index, count: st.deck.length, cur: st.deck[st.index] || null, next: st.deck[st.index + 1] || null, blank: st.blank, clear: st.clear, rev: st.rev, at: st.at, now: Date.now(), fonts: fontList, peers: peers(), obs: obsReady, atem: atem.status(), settings: { ...db.settings, pin: undefined, obs: undefined, atem: undefined } });
const send = (ev, data) => { const m = `event: ${ev}\ndata: ${JSON.stringify(data)}\n\n`; for (const c of clients) c.res.write(m); };
const STF = path.join(DATA, 'state.json');
try { const o = JSON.parse(fs.readFileSync(STF, 'utf8')); Object.assign(st, { deck: o.deck || [], index: o.index ?? -1, blank: !!o.blank, clear: !!o.clear }); } catch {}
let stT; const pushState = () => { send('state', pub()); clearTimeout(stT); stT = setTimeout(() => fs.writeFile(STF, JSON.stringify({ deck: st.deck, index: st.index, blank: st.blank, clear: st.clear }), () => {}), 200); };

// 공유 폴더(구글 드라이브 등)에서 다른 PC가 db.json을 바꾸면 자동 반영
setInterval(() => { try { const m = fs.statSync(DBF).mtimeMs; if (m > dbMtime) { dbMtime = m; db = JSON.parse(fs.readFileSync(DBF, 'utf8')); send('db', { from: 'disk' }); pushState(); } } catch {} }, 3000);

// ---- 성경 ----
const FULL = '창세기 출애굽기 레위기 민수기 신명기 여호수아 사사기 룻기 사무엘상 사무엘하 열왕기상 열왕기하 역대상 역대하 에스라 느헤미야 에스더 욥기 시편 잠언 전도서 아가 이사야 예레미야 예레미야애가 에스겔 다니엘 호세아 요엘 아모스 오바댜 요나 미가 나훔 하박국 스바냐 학개 스가랴 말라기 마태복음 마가복음 누가복음 요한복음 사도행전 로마서 고린도전서 고린도후서 갈라디아서 에베소서 빌립보서 골로새서 데살로니가전서 데살로니가후서 디모데전서 디모데후서 디도서 빌레몬서 히브리서 야고보서 베드로전서 베드로후서 요한일서 요한이서 요한삼서 유다서 요한계시록'.split(' ');
const ABBR = '창 출 레 민 신 수 삿 룻 삼상 삼하 왕상 왕하 대상 대하 스 느 에 욥 시 잠 전 아 사 렘 애 겔 단 호 욜 암 옵 욘 미 나 합 습 학 슥 말 마 막 눅 요 행 롬 고전 고후 갈 엡 빌 골 살전 살후 딤전 딤후 딛 몬 히 약 벧전 벧후 요일 요이 요삼 유 계'.split(' ');
const bookIdx = (s) => { s = s.replace(/\s/g, ''); let i = FULL.indexOf(s); if (i < 0) i = ABBR.indexOf(s); if (i < 0) i = FULL.findIndex(f => f.startsWith(s)); return i; };
const BIBLEDIRS = [path.join(ROOT, 'bibles'), path.join(DATA, 'bibles')];
fs.mkdirSync(BIBLEDIRS[1], { recursive: true });
const bibles = new Map();
let bibleNames = [];
function loadBibles() {
  bibles.clear();
  for (const dir of BIBLEDIRS) {
    let fl = []; try { fl = fs.readdirSync(dir); } catch { continue; }
    for (const fn of fl.filter(f => /\.txt$/i.test(f)).sort()) {
      const name = fn.replace(/\.txt$/i, ''), map = new Map();
      let txt; try { txt = fs.readFileSync(path.join(dir, fn), 'utf8'); } catch { continue; }
      for (const line of txt.split(/\r?\n/)) {
        const m = line.match(/^\s*(\D+?)\s*(\d+)\s*:\s*(\d+)\s+(.*)$/); if (!m) continue;
        const b = bookIdx(m[1]); if (b >= 0) map.set(`${b}|${m[2]}|${m[3]}`, m[4].trim());
      }
      if (map.size) bibles.set(name, map);
    }
  }
  bibleNames = [...bibles.keys()].map(n => ({ name: n, verses: bibles.get(n).size }));
}
loadBibles();
const pickBible = (v) => bibles.get(v) || bibles.get(db.settings.bible) || bibles.values().next().value;
const lookup = (ref, ver) => {
  const bible = pickBible(ver);
  const m = ref.match(/^\s*(\D+?)\s*(\d+)\s*(?:[:장]\s*(\d+)(?:\s*[-~]\s*(\d+))?)?/);
  if (!m) return { error: '예: 요 3:16-18 형식으로 입력해 주세요.' };
  const i = bookIdx(m[1]); if (i < 0) return { error: '성경 책 이름을 찾지 못했습니다.' };
  if (!bible || !bible.size) return { error: '등록된 성경이 없습니다. 설정에서 성경 파일을 등록해 주세요.' };
  const from = +(m[3] || 1), to = m[3] ? +(m[4] || m[3]) : 200, verses = [];
  for (let v = from; v <= to; v++) { const t = bible.get(`${i}|${m[2]}|${v}`); if (!t) { if (!m[3]) break; continue; } verses.push({ n: v, text: t }); }
  if (!verses.length) return { error: '해당 구절을 찾지 못했습니다.' };
  return { label: `${FULL[i]} ${m[2]}`, verses };
};

// ---- PPT → 이미지 ----
const run = (cmd, args) => new Promise((res) => execFile(cmd, args, { timeout: 180000, windowsHide: true }, (e) => res(!e)));
async function pptToImages(file, dir) {
  const numSort = (a, b) => (+(a.match(/(\d+)\D*$/) || [0, 0])[1]) - (+(b.match(/(\d+)\D*$/) || [0, 0])[1]);
  const list = (d) => fs.existsSync(d) ? fs.readdirSync(d).filter(f => /\.(png|jpg)$/i.test(f)).sort(numSort).map(f => path.join(d, f)) : [];
  if (process.platform === 'win32') {
    const out = path.join(dir, 'slides');
    const ps = `$p=New-Object -ComObject PowerPoint.Application;$d=$p.Presentations.Open('${file.replace(/'/g, "''")}',-1,0,0);$d.SaveAs('${out.replace(/'/g, "''")}',18);$d.Close();$p.Quit()`;
    await run('powershell', ['-NoProfile', '-Command', ps]);
    if (list(out).length) return list(out);
  }
  for (const so of ['soffice', 'libreoffice', 'C:\\Program Files\\LibreOffice\\program\\soffice.exe']) {
    if (await run(so, ['--headless', '--convert-to', 'pdf', '--outdir', dir, file])) {
      const pdf = file.replace(/\.[^.]+$/, '.pdf');
      if (fs.existsSync(pdf) && await run('pdftoppm', ['-png', '-r', '110', pdf, path.join(dir, 's')])) return list(dir);
    }
  }
  return [];
}

// ---- OBS (obs-websocket v5) ----
const SRC = '자막기 하단자막';
let obs = null, obsReady = false, obsKey = '', lastScene = null, obsErr = '', pendingScene = null;
const waits = new Map();
function obsConnect(force) {
  const o = db.settings.obs;
  if (!o || !o.host) { obsErr = 'OBS 주소가 설정되지 않았습니다'; return; }
  if (typeof WebSocket === 'undefined') { obsErr = 'Node.js 22 이상이 필요합니다'; return; }
  const key = JSON.stringify(o);
  if (!force && obs && obsKey === key && obs.readyState <= 1) return;
  try { obs && obs.close(); } catch {}
  obsKey = key; obsReady = false;
  let ws; try { ws = obs = new WebSocket(`ws://${o.host}:${o.port || 4455}`); } catch (e) { obsErr = String(e.message || e); return; }
  ws.onmessage = (e) => {
    let m; try { m = JSON.parse(e.data); } catch { return; }
    if (m.op === 0) {
      const d = { rpcVersion: 1 }, a = m.d.authentication;
      if (a) { const hs = (x) => require('crypto').createHash('sha256').update(x).digest('base64'); d.authentication = hs(hs((o.pw || '') + a.salt) + a.challenge); }
      ws.send(JSON.stringify({ op: 1, d }));
    } else if (m.op === 2) { obsReady = true; obsErr = ''; pushState(); if (pendingScene) { const n = pendingScene; pendingScene = null; obsScene(n); } }
    else if (m.op === 7) {
      const w = waits.get(m.d.requestId); if (!w) return; waits.delete(m.d.requestId); clearTimeout(w.t);
      m.d.requestStatus.result ? w.ok(m.d.responseData || {}) : w.no(new Error(m.d.requestStatus.comment || m.d.requestStatus.code));
    }
  };
  ws.onclose = () => { if (obs === ws && obsReady) { obsReady = false; obsErr = 'OBS와 연결이 끊겼습니다'; pushState(); } else if (obs === ws) obsReady = false; };
  ws.onerror = () => { if (obs === ws) { obsReady = false; obsErr = 'OBS에 연결하지 못했습니다. OBS가 켜져 있고 도구 → WebSocket 서버 설정이 켜져 있는지 확인하세요.'; } };
}
function obsReq(requestType, requestData) {
  return new Promise((ok, no) => {
    if (!obsReady) return no(new Error(obsErr || 'OBS에 연결되지 않았습니다'));
    const id = uid(), t = setTimeout(() => { waits.delete(id); no(new Error('OBS가 응답하지 않습니다')); }, 8000);
    waits.set(id, { ok, no, t });
    try { obs.send(JSON.stringify({ op: 6, d: { requestType, requestId: id, requestData: requestData || {} } })); }
    catch (e) { waits.delete(id); clearTimeout(t); no(e); }
  });
}
async function obsWait(ms) {
  obsConnect(); const t0 = Date.now();
  while (!obsReady && Date.now() - t0 < (ms || 5000)) await new Promise(r => setTimeout(r, 150));
  if (!obsReady) throw new Error(obsErr || 'OBS에 연결하지 못했습니다');
}
function obsScene(name) { if (!obsReady) { pendingScene = name; obsConnect(); return; } obsReq('SetCurrentProgramScene', { sceneName: name }).catch(() => {}); }
const bcUrl = () => {
  const o = db.settings.obs || {}, localObs = !o.host || ['localhost', '127.0.0.1', '::1'].includes(o.host);
  return `http://${localObs ? 'localhost' : (ips()[0] || 'localhost')}:${cfg.port}/broadcast`;
};
async function obsSetup(use, make) {
  await obsWait();
  const url = bcUrl(), log = [];
  const have = (await obsReq('GetSceneList')).scenes.map(x => x.sceneName);
  const targets = (use || []).filter(n => have.includes(n));
  for (const n of (make || [])) { if (have.includes(n)) continue; await obsReq('CreateScene', { sceneName: n }); log.push(`장면 '${n}'을(를) 만들었습니다`); targets.push(n); }
  if (!targets.length) throw new Error('자막을 넣을 장면을 하나 이상 골라 주세요.');
  let made = (await obsReq('GetInputList')).inputs.some(x => x.inputName === SRC);
  if (made) { await obsReq('SetInputSettings', { inputName: SRC, inputSettings: { url, width: 1920, height: 1080 } }); log.push('자막 소스의 주소를 지금 주소로 맞췄습니다'); }
  for (const n of targets) {
    const items = (await obsReq('GetSceneItemList', { sceneName: n })).sceneItems;
    if (items.some(x => x.sourceName === SRC)) { log.push(`'${n}' — 이미 자막이 들어 있습니다`); continue; }
    if (!made) { await obsReq('CreateInput', { sceneName: n, inputName: SRC, inputKind: 'browser_source', sceneItemEnabled: true, inputSettings: { url, width: 1920, height: 1080, css: 'body{background:transparent;margin:0;overflow:hidden}', reroute_audio: true } }); made = true; }
    else await obsReq('CreateSceneItem', { sceneName: n, sourceName: SRC, sceneItemEnabled: true });
    log.push(`'${n}' 장면 맨 위에 자막을 넣었습니다`);
  }
  return log;
}
setInterval(() => { if (db.settings.obs && db.settings.obs.host) obsConnect(); }, 5000);

// ---- ATEM ----
const atem = createAtem(() => pushState());
const atemSync = () => atem.use(db.settings.atem && db.settings.atem.host);
atemSync(); setInterval(atemSync, 1000);

// ---- HTTP ----
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.mp4': 'video/mp4', '.webm': 'video/webm', '.json': 'application/json', '.mjs': 'text/javascript', '.ttf': 'font/ttf', '.otf': 'font/otf', '.woff': 'font/woff', '.woff2': 'font/woff2' };
const body = (req) => new Promise((res, rej) => { const b = []; let n = 0; req.on('data', c => { n += c.length; if (n > 5e8) { rej(new Error('too big')); req.destroy(); } else b.push(c); }); req.on('end', () => res(Buffer.concat(b))); req.on('error', rej); });
const json = (res, o, code = 200) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(o)); };
const file = (res, f) => {
  fs.stat(f, (e, s) => {
    if (e || !s.isFile()) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream', 'Content-Length': s.size, 'Cache-Control': 'no-cache' });
    fs.createReadStream(f).pipe(res);
  });
};
const safeName = (n) => (n || 'file').replace(/[^\w.\-가-힣]/g, '_').slice(-80);
const ips = () => Object.values(os.networkInterfaces()).flat().filter(i => i.family === 'IPv4' && !i.internal).map(i => i.address);
const pages = { '/': 'index.html', '/live': 'out.html', '/broadcast': 'out.html', '/stage': 'out.html', '/remote': 'remote.html' };

// start.bat으로 켰을 때는 서버가 준비된 다음에 브라우저를 엽니다. (먼저 열면 빈 화면이 나옵니다)
const openBrowser = () => { if (process.argv.includes('--open') && process.platform === 'win32') execFile('cmd', ['/c', 'start', '', `http://localhost:${cfg.port}`], () => {}); };

http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, 'http://x'), p = decodeURIComponent(u.pathname), M = req.method;
    if (p === '/events') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
      res.write(`event: state\ndata: ${JSON.stringify(pub())}\n\n`);
      const c = { res, role: u.searchParams.get('role') || '' };
      clients.add(c); req.on('close', () => { clients.delete(c); pushState(); }); setTimeout(pushState, 50); return;
    }
    const local = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
    const ctlGet = /^\/api\/(next|prev|go|blank|clear|scene|cam)(\/|$)/.test(p) && !(p === '/api/go' && M === 'POST'); // POST /api/go는 조작 화면용
    if (db.settings.pin && !local && (M !== 'GET' || ctlGet) && p.startsWith('/api/')
      && req.headers['x-pin'] !== String(db.settings.pin) && u.searchParams.get('pin') !== String(db.settings.pin)) return json(res, { error: 'pin' }, 401);
    if (ctlGet) {
      const seg = p.split('/')[2], arg = p.split('/')[3];
      if (seg === 'next' || seg === 'prev') st.index = Math.max(st.deck.length ? 0 : -1, Math.min(st.deck.length - 1, st.index + (seg === 'next' ? 1 : -1)));
      else if (seg === 'go') st.index = Math.max(st.deck.length ? 0 : -1, Math.min(st.deck.length - 1, (+arg || 1) - 1));
      else if (seg === 'blank') st.blank = arg === 'on' ? true : arg === 'off' ? false : !st.blank;
      else if (seg === 'clear') st.clear = arg === 'on' ? true : arg === 'off' ? false : !st.clear;
      else if (seg === 'scene') { obsScene(decodeURIComponent(arg || '')); return json(res, { ok: 1 }); }
      else if (seg === 'cam') {
        try { atem.cam(+arg, !!(db.settings.atem && db.settings.atem.fade)); return json(res, { ok: 1 }); } catch (e) { return json(res, { error: e.message }); }
      }
      if (seg !== 'blank' && seg !== 'clear') { st.clear = false; st.at = Date.now(); const sc = (st.deck[st.index] || {}).scene; if (sc && sc !== lastScene) obsScene(sc); lastScene = sc || lastScene; }
      pushState(); return json(res, { ok: 1, index: st.index, count: st.deck.length });
    }
    if (p === '/api/db' && M === 'GET') return json(res, local ? db : { ...db, settings: { ...db.settings, pin: db.settings.pin ? '****' : '', obs: db.settings.obs ? { ...db.settings.obs, pw: '' } : undefined } });
    if (p === '/api/db' && M === 'PUT') { const d = JSON.parse(await body(req)); if (!d.settings || !d.plans) return json(res, { error: 'bad' }, 400); if (!local) { d.settings.pin = db.settings.pin; d.settings.obs = db.settings.obs; d.settings.atem = db.settings.atem; } db = d; saveDb(); atemSync(); send('db', { from: u.searchParams.get('from') }); pushState(); return json(res, { ok: 1 }); }
    if (p === '/api/state') return json(res, pub());
    if (p === '/api/deck' && M === 'GET') return json(res, { deck: st.deck, index: st.index });
    if (p === '/api/deck' && M === 'POST') { const d = JSON.parse(await body(req)); st.deck = d.deck || []; if (d.reset) st.index = -1; st.index = Math.min(st.index, st.deck.length - 1); st.rev++; pushState(); return json(res, { ok: 1 }); }
    if (p === '/api/go' && M === 'POST') { const d = JSON.parse(await body(req)); let i = d.delta != null ? st.index + d.delta : d.index; st.index = Math.max(st.deck.length ? 0 : -1, Math.min(st.deck.length - 1, i)); st.clear = false; st.at = Date.now(); const sc = (st.deck[st.index] || {}).scene; if (sc && sc !== lastScene) obsScene(sc); lastScene = sc || lastScene; pushState(); return json(res, { ok: 1 }); }
    if (p === '/api/flag' && M === 'POST') { const d = JSON.parse(await body(req)); for (const k of ['blank', 'clear']) if (k in d) st[k] = d[k] === 'toggle' ? !st[k] : !!d[k]; pushState(); return json(res, { ok: 1 }); }
    if (p === '/api/info') return json(res, { ips: ips(), port: cfg.port, dataDir: DATA, fonts: fontList, fontDir: FONTS, bibles: bibleNames, bibleDir: BIBLEDIRS[1], local, obs: obsReady, obsSupported: typeof WebSocket !== 'undefined' });
    if (p === '/api/upload' && M === 'POST') { const n = Date.now().toString(36) + '-' + safeName(u.searchParams.get('name')); fs.writeFileSync(path.join(MEDIA, n), await body(req)); return json(res, { url: '/media/' + n }); }
    if (p === '/api/bible' && M === 'GET') return json(res, lookup(u.searchParams.get('ref') || '', u.searchParams.get('v')));
    if (p === '/api/bible' && M === 'POST') {
      const n = safeName(u.searchParams.get('name') || '').replace(/\.txt$/i, '') || '내 성경';
      fs.writeFileSync(path.join(BIBLEDIRS[1], n + '.txt'), await body(req)); loadBibles(); pushState();
      const f = bibleNames.find(x => x.name === n); return json(res, f ? { name: n, verses: f.verses } : { error: '형식을 읽지 못했습니다. 한 줄에 "창1:1 태초에…" 형태여야 합니다.' });
    }
    if (p === '/api/bible' && M === 'DELETE') { try { fs.unlinkSync(path.join(BIBLEDIRS[1], safeName(u.searchParams.get('name')) + '.txt')); } catch {} loadBibles(); pushState(); return json(res, { ok: 1 }); }
    if (p === '/api/ppt-images' && M === 'POST') {
      const id = 'ppt-' + Date.now().toString(36), dir = path.join(MEDIA, id); fs.mkdirSync(dir);
      const f = path.join(dir, 'in' + (/\.ppt$/i.test(u.searchParams.get('name') || '') ? '.ppt' : '.pptx')); fs.writeFileSync(f, await body(req));
      const imgs = await pptToImages(f, dir);
      if (!imgs.length) return json(res, { error: 'PPT를 이미지로 변환하지 못했습니다. 이 PC에 PowerPoint(또는 LibreOffice)가 필요합니다. PowerPoint에서 "다른 이름으로 저장 → PNG"로 저장한 이미지들을 대신 넣어 주세요.' });
      return json(res, { urls: imgs.map(i => '/media/' + path.relative(MEDIA, i).split(path.sep).map(encodeURIComponent).join('/')) });
    }
    if (p === '/api/atem/find' && M === 'POST') return json(res, { found: await findAtems(ips()) });
    if (p === '/api/obs/status') {
      try { await obsWait(3000); const [sc, st] = await Promise.all([obsReq('GetSceneList'), obsReq('GetStreamStatus')]);
        return json(res, { ok: 1, url: bcUrl(), current: sc.currentProgramSceneName, scenes: sc.scenes.map(x => x.sceneName).reverse(), streaming: st.outputActive }); }
      catch (e) { return json(res, { error: String(e.message || e), url: bcUrl() }); }
    }
    if (p === '/api/obs/setup' && M === 'POST') {
      const d = JSON.parse(await body(req));
      try { return json(res, { log: await obsSetup(d.use, d.make) }); } catch (e) { return json(res, { error: String(e.message || e) }); }
    }
    if (p === '/api/obs/stream' && M === 'POST') {
      const d = JSON.parse(await body(req));
      try { await obsWait(); await obsReq(d.on ? 'StartStream' : 'StopStream'); return json(res, { ok: 1 }); } catch (e) { return json(res, { error: String(e.message || e) }); }
    }
    if (p === '/api/font' && M === 'POST') { const n = safeName(u.searchParams.get('name')); if (!/\.(ttf|otf|woff2?)$/i.test(n)) return json(res, { error: '글꼴 파일(ttf, otf, woff, woff2)만 넣을 수 있습니다.' }); fs.writeFileSync(path.join(FONTS, n), await body(req)); scanFonts(); pushState(); return json(res, { name: n.replace(/\.[^.]+$/, '') }); }
    if (p.startsWith('/fonts/')) { const f = path.join(FONTS, p.slice(7)); if (!f.startsWith(FONTS)) { res.writeHead(403); return res.end(); } return file(res, f); }
    if (p.startsWith('/media/')) { const f = path.join(MEDIA, p.slice(7)); if (!f.startsWith(MEDIA)) { res.writeHead(403); return res.end(); } return file(res, f); }
    if (pages[p]) return file(res, path.join(ROOT, 'public', pages[p]));
    const f = path.join(ROOT, 'public', p); if (!f.startsWith(path.join(ROOT, 'public'))) { res.writeHead(403); return res.end(); }
    return file(res, f);
  } catch (e) { json(res, { error: String(e.message || e) }, 500); }
}).on('error', (e) => {
  if (e.code !== 'EADDRINUSE') return fail('자막기를 켜지 못했습니다: ' + e.message);
  http.get({ host: '127.0.0.1', port: cfg.port, path: '/api/info', timeout: 2000 }, (r) => {
    let b = ''; r.on('data', c => b += c); r.on('end', () => {
      if (b.includes('"dataDir"') && APP) return fail('다른 자막기가 이미 켜져 있습니다. 켜져 있는 검은 창(start.bat)을 닫고 다시 실행해 주세요.');
      if (b.includes('"dataDir"')) { console.log('\n  자막기가 이미 켜져 있어서 그 화면을 엽니다.\n  새 버전으로 바꾸려면 먼저 켜져 있는 검은 창을 닫고 다시 실행하세요.'); openBrowser(); setTimeout(() => process.exit(0), 1000); }
      else fail(`다른 프로그램이 ${cfg.port}번 포트를 쓰고 있어 자막기를 켤 수 없습니다.`);
    });
  }).on('error', () => fail(`다른 프로그램이 ${cfg.port}번 포트를 쓰고 있어 자막기를 켤 수 없습니다.`));
}).listen(cfg.port, '0.0.0.0', () => {
  if (APP) return process.emit('jamakgi-ready', cfg.port);
  openBrowser();
  const a = ips()[0] || 'localhost';
  console.log(`\n  자막기 실행 중\n\n  조작 화면   http://localhost:${cfg.port}\n  현장 화면   http://localhost:${cfg.port}/live\n  방송(OBS)   http://${a}:${cfg.port}/broadcast\n  무대 모니터 http://${a}:${cfg.port}/stage\n  폰 리모컨   http://${a}:${cfg.port}/remote\n\n  데이터 폴더: ${DATA}\n  (이 창을 닫으면 자막기가 종료됩니다)\n`);
});
setInterval(() => send('ping', 1), 20000);
