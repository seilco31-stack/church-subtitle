// 만든 exe를 실제로 켜서 확인합니다: node test/smoke.js <실행 파일> [인자...]
// 화면은 원격 디버깅으로 조작합니다. (playwright-core 필요)
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const { chromium } = require('playwright-core');
const B = 'http://localhost:4000', wait = (ms) => new Promise(r => setTimeout(r, ms));
const get = async (p, o) => (await fetch(B + p, o)).json();
const until = async (f, ms, what) => { const t = Date.now(); for (;;) { try { const v = await f(); if (v) return v; } catch {} if (Date.now() - t > ms) throw new Error('시간 초과: ' + what); await wait(250); } };
const log = (m) => console.log((process.env.GITHUB_ACTIONS ? '::notice::' : '') + m);
(async () => {
  const [exe, ...args] = process.argv.slice(2), shots = process.env.SHOTS || os.tmpdir(), home = fs.mkdtempSync(path.join(os.tmpdir(), 'jamakgi-'));
  const t0 = Date.now(), p = spawn(exe, [...args, '--remote-debugging-port=9333'], { env: { ...process.env, JAMAKGI_TEST: '1', JAMAKGI_HOME: home }, stdio: 'inherit' });
  let code = 0;
  try {
    const info = await until(() => get('/api/info'), 90000, '프로그램이 켜지지 않음');
    log(`켜지는 데 ${((Date.now() - t0) / 1000).toFixed(1)}초`);
    assert.equal(info.obsSupported, true, 'OBS 연결 기능'); assert.ok(info.dataDir.startsWith(home), 'data 위치'); assert.equal(info.bibles[0].verses > 31000, true, '성경');
    const br = await chromium.connectOverCDP('http://127.0.0.1:9333'), ctx = br.contexts()[0];
    const main = await until(() => ctx.pages().find(x => x.url() === B + '/'), 15000, '조작 화면');
    const errs = []; main.on('pageerror', e => errs.push(e.message));
    await main.waitForSelector('#start.open'); await wait(800); await main.screenshot({ path: path.join(shots, '1-start.png') });
    // 현장
    await main.click('[data-mode=live]');
    assert.equal(await main.isVisible('#obs'), false); assert.equal(await main.isVisible('#scrOn'), true); log('현장 모드: 방송 버튼 숨김');
    await main.click('#newPlan'); await main.selectOption('#nT', { index: 1 }); await main.click('#mOk');
    await main.click('[data-add=bible]'); await main.fill('#bR', '요 3:16-17'); await main.click('#bGo'); await until(async () => (await main.inputValue('#bB')).includes('세상을'), 4000, '성경 검색'); await main.click('#mOk'); log('예배순서, 성경 검색');
    await main.click('#scrOn'); const live = await until(() => ctx.pages().find(x => x.url().endsWith('/live')), 8000, '현장 화면 창'); await live.waitForLoadState();
    await wait(1200); await main.locator('.sl', { hasText: '세상을' }).first().click(); await until(async () => (await live.textContent('#text')).includes('세상을'), 4000, '현장 화면에 말씀'); await wait(500);
    await live.screenshot({ path: path.join(shots, '3-live.png') }); await main.screenshot({ path: path.join(shots, '2-live-mode.png') }); log('현장 화면에 말씀 송출');
    const at = async () => (await get('/api/state')).index, i0 = await at();
    await main.click('#next'); await wait(300); assert.equal(await at(), i0 + 1, '다음'); await main.click('#prev'); await wait(300); assert.equal(await at(), i0, '이전');
    await main.keyboard.press('Space'); await wait(300); assert.equal(await at(), i0 + 1, 'Space'); await get('/api/go/2'); assert.equal(await at(), 1, '스트림덱 번호'); await get('/api/next'); assert.equal(await at(), 2, '스트림덱 다음'); log('다음, 이전, Space, 스트림덱 주소');
    await main.click('#scrOn'); await until(() => !ctx.pages().some(x => x.url().endsWith('/live')), 5000, '현장 화면 닫기');
    // 방송
    await main.click('#mode'); await main.click('[data-mode=broadcast]');
    assert.equal(await main.isVisible('#obs'), true); assert.equal(await main.isVisible('#scrOn'), false); await wait(300); await main.screenshot({ path: path.join(shots, '4-broadcast-mode.png') });
    await main.reload(); await wait(1000); assert.equal(await main.isVisible('#start'), false, '새로고침 뒤 모드 유지');
    await main.click('#mode'); await main.click('[data-mode=both]'); assert.equal(await main.isVisible('#obs') && await main.isVisible('#scrOn'), true); log('방송, 둘 다 모드');
    assert.ok(fs.existsSync(path.join(home, 'data', 'db.json')), 'data 저장'); log('data 폴더에 저장');
    assert.deepEqual(errs, []);
    log('모두 통과');
  } catch (e) { code = 1; try { console.log(JSON.stringify(await get('/api/state')).slice(0, 700)); } catch {} console.log((process.env.GITHUB_ACTIONS ? '::error::' : '') + String(e.message).split('\n').slice(0, 6).join(' | ')); }
  if (process.platform === 'win32') spawn('taskkill', ['/pid', p.pid, '/t', '/f']); else p.kill('SIGKILL');
  setTimeout(() => process.exit(code), 1500);
})();
