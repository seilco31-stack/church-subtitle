// ATEM 스위처 연결 — 랜선으로 연결된 ATEM Mini Pro 등을 직접 조종합니다. (UDP 9910, 설치 패키지 없음)
// 프로토콜은 Blackmagic이 공개하지 않아 공개 라이브러리 atem-connection(MIT)의 동작을 참고했습니다.
const dgram = require('dgram');
const PORT = 9910, MAXID = 1 << 15;
const HELLO = Buffer.from('101453ab00000000003a00000100000000000000', 'hex');
const F = { ackReq: 1, hello: 2, resend: 8, ack: 16 };
const cstr = (b) => { const i = b.indexOf(0); return b.subarray(0, i < 0 ? b.length : i).toString('utf8'); };
const covered = (ack, id) => (ack - id + MAXID) % MAXID < MAXID / 2;

function command(name, payload) {
  const b = Buffer.alloc(8 + payload.length);
  b.writeUInt16BE(b.length, 0); b.write(name, 4, 'ascii'); payload.copy(b, 8);
  return b;
}
const source = (id) => { const b = Buffer.alloc(4); b.writeUInt16BE(id, 2); return b; };

function createAtem(onChange, port = PORT) {
  let sock = null, host = '', session = 0, nextId = 1, lastIn = 0, heard = 0, linked = false, tryAt = 0, tries = 0, flight = [];
  const blank = () => ({ ready: false, model: '', program: null, moving: false, inputs: new Map() });
  let s = blank();

  const raw = (b) => { try { sock && sock.send(b, port, host, () => {}); } catch {} };
  const ack = (id) => { const b = Buffer.alloc(12); b.writeUInt16BE((F.ack << 11) | 12, 0); b.writeUInt16BE(session, 2); b.writeUInt16BE(id, 4); raw(b); };
  function sendCmds(...cmds) {
    const p = Buffer.concat(cmds), b = Buffer.alloc(12 + p.length), id = nextId;
    nextId = (nextId + 1) % MAXID;
    b.writeUInt16BE((F.ackReq << 11) | b.length, 0); b.writeUInt16BE(session, 2); b.writeUInt16BE(id, 10); p.copy(b, 12);
    flight.push({ id, b, at: Date.now(), n: 0 }); raw(b);
  }
  function drop() {
    const was = s.ready;
    try { sock && sock.close(); } catch {}
    sock = null; linked = false; flight = []; s = blank();
    if (was) onChange();
  }
  function hello() {
    drop();
    session = 0; nextId = 1; lastIn = 0;
    const me = sock = dgram.createSocket('udp4');
    me.on('message', (m, r) => { if (sock === me && r.address === host) receive(m); });
    me.on('error', () => { if (sock === me) drop(); });
    tryAt = Date.now() + Math.min(8000, 1000 * 2 ** Math.min(tries++, 3));
    raw(HELLO);
  }
  function receive(m) {
    if (m.length < 12 || (m.readUInt16BE(0) & 0x7ff) !== m.length) return;
    const flags = m[0] >> 3, id = m.readUInt16BE(10);
    heard = Date.now(); session = m.readUInt16BE(2);
    if (flags & F.hello) { linked = true; lastIn = id; return ack(id); }
    if (!linked) return;
    if (flags & F.ack) { const a = m.readUInt16BE(4); flight = flight.filter(x => !covered(a, x.id)); }
    if (flags & F.resend) for (const x of flight) { x.at = Date.now(); raw(x.b); }
    if (flags & F.ackReq) {
      // 순서대로 온 것만 받습니다. 빠진 것은 ATEM이 다시 보내 줍니다.
      if (id === (lastIn + 1) % MAXID) { lastIn = id; parse(m.subarray(12)); }
      ack(lastIn);
    }
  }
  function parse(b) {
    const before = JSON.stringify(status());
    for (let o = 0; o + 8 <= b.length;) {
      const len = b.readUInt16BE(o); if (len < 8 || o + len > b.length) break;
      const name = b.toString('ascii', o + 4, o + 8), d = b.subarray(o + 8, o + len); o += len;
      try {
        if (name === '_pin') s.model = cstr(d.subarray(0, 40));
        else if (name === 'InPr') { if (d[32] === 0 && d.readUInt16BE(0) > 0) s.inputs.set(d.readUInt16BE(0), cstr(d.subarray(2, 22))); else s.inputs.delete(d.readUInt16BE(0)); }
        else if (name === 'PrgI' && d[0] === 0) s.program = d.readUInt16BE(2);
        else if (name === 'TrPs' && d[0] === 0) s.moving = d[1] === 1;
        else if (name === 'InCm') { s.ready = true; tries = 0; }
      } catch {}
    }
    if (JSON.stringify(status()) !== before) onChange();
  }
  const status = () => ({
    set: !!host, ready: s.ready, model: s.model, program: s.program,
    cams: [...s.inputs].sort((a, b) => a[0] - b[0]).map(([id, name]) => ({ id, name })),
  });
  const timer = setInterval(() => {
    if (!host) return;
    const now = Date.now();
    if (!linked) { if (now >= tryAt) hello(); return; }
    if (now - heard > 5000) return hello();
    for (const x of flight) if (now - x.at > 80) { if (++x.n > 12) return hello(); x.at = now; raw(x.b); }
  }, 40);

  return {
    status,
    // 주소가 바뀌었을 때만 다시 연결합니다.
    use(h) { h = String(h || '').trim(); if (h === host) return; drop(); host = h; tries = 0; tryAt = 0; onChange(); },
    // 연결이 끊겼을 때 누른 버튼은 쌓아 두지 않습니다. 나중에 갑자기 화면이 바뀌면 방송 사고가 됩니다.
    cam(id, fade) {
      if (!host) throw new Error('아템 주소가 설정되지 않았습니다. 방송 준비에서 먼저 연결해 주세요.');
      if (!s.ready) throw new Error('아템에 연결되지 않았습니다. 전원과 랜선을 확인해 주세요.');
      if (!s.inputs.has(id)) throw new Error(`아템에 ${id}번 카메라가 없습니다.`);
      if (s.program === id && !s.moving) return;
      if (fade && !s.moving) sendCmds(command('CPvI', source(id)), command('DAut', Buffer.alloc(4)));
      else sendCmds(command('CPgI', source(id)));
    },
    close() { clearInterval(timer); drop(); host = ''; },
  };
}

// 같은 공유기에 있는 ATEM 찾기 — 주변 주소에 인사를 보내고 대답하는 기기를 모읍니다.
function findAtems(myIps, ms = 1500, port = PORT) {
  return new Promise((done) => {
    const found = new Set(), k = dgram.createSocket('udp4');
    const end = () => { try { k.close(); } catch {} done([...found]); };
    k.on('error', () => {});
    k.on('message', (m, r) => { if (m.length >= 12 && (m[0] >> 3) & F.hello) found.add(r.address); });
    for (const ip of myIps) { const net = ip.split('.').slice(0, 3).join('.'); for (let i = 1; i < 255; i++) if (`${net}.${i}` !== ip) k.send(HELLO, port, `${net}.${i}`, () => {}); }
    setTimeout(end, ms);
  });
}
module.exports = { createAtem, findAtems };
