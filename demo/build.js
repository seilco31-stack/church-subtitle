// 대시보드(미리보기 페이지)를 만듭니다: node demo/build.js <나올 폴더>. 실제 public 화면을 그대로 씁니다.
const fs = require('fs'), path = require('path'), R = path.join(__dirname, '..'), out = process.argv[2] || path.join(R, 'dist', 'demo');
const rd = (f) => fs.readFileSync(path.join(R, f), 'utf8'), wr = (f, t) => fs.writeFileSync(path.join(out, f), t);
// 첫 <style> 앞에 끼웁니다 (인쇄용 코드에도 <style>이 있습니다)
const head = (t, s) => t.replace('<style>', () => s + '<style>');
const rep = (t, a, b) => { if (t.split(a).length !== 2) throw new Error('바꿀 곳을 찾지 못함: ' + a); return t.replace(a, () => b); };
fs.mkdirSync(out, { recursive: true });
const shim = (role) => `<script>window.__ROLE=${JSON.stringify(role)}</script><script src="shim.js"></script>`;
let a = rd('public/index.html');
a = head(a, shim('control')); a = rep(a, 'src="/live?pv=1"', 'src="out.html#live-pv"'); a = rep(a, 'src="/broadcast?pv=1"', 'src="out.html#broadcast-pv"'); a = rep(a, 'src="/jszip.min.js"', 'src="jszip.min.js"');
a = a.replace('</style>', 'a[href="/api/db"],#urls a,#oPrt{display:none}</style>');
wr('app.html', a);
let o = rd('public/out.html');
o = head(o, shim('')); o = rep(o, "const mode=location.pathname.slice(1)||'live',PV=new URLSearchParams(location.search).has('pv')", "const mode=window.__MODE||'live',PV=window.__PV");
wr('out.html', o);
wr('remote.html', head(rd('public/remote.html'), shim('remote')));
wr('shim.js', rd('demo/shim.js')); wr('jszip.min.js', rd('public/jszip.min.js'));
wr('bible.txt', rd('bibles/개역한글.txt'));
wr('bible-names.js', rd('server.js').match(/const FULL = [^\n]*\nconst ABBR = [^\n]*\n/)[0]);
const CHECK = JSON.parse(rd('demo/check.json'));
wr('index.html', rep(rep(rd('demo/index.html'), '__VERSION__', rd('VERSION').trim()), '__CHECK__', JSON.stringify(CHECK)));
console.log('만들었습니다: ' + out);
