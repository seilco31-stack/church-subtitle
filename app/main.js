// 자막기.exe — 서버와 조작 화면을 창 하나로 묶습니다. Node.js나 브라우저가 따로 필요 없습니다.
const { app, BrowserWindow, Menu, dialog, ipcMain, screen, shell, powerSaveBlocker, net } = require('electron');
const fs = require('fs'), path = require('path');
const REPO = 'seilco31-stack/church-subtitle';
let win = null, live = null, port = 4000;

// data 폴더는 exe 옆에 둡니다. 예전 폴더에 exe를 넣으면 찬양과 예배순서를 그대로 이어 씁니다.
function home() {
  const own = process.env.JAMAKGI_HOME || process.env.PORTABLE_EXECUTABLE_DIR || (app.isPackaged ? path.dirname(process.execPath) : path.join(__dirname, '..'));
  try { const t = path.join(own, '.jamakgi-test'); fs.writeFileSync(t, ''); fs.unlinkSync(t); return own; }
  catch { const d = path.join(app.getPath('documents'), '자막기'); fs.mkdirSync(d, { recursive: true }); return d; }
}
const local = (u) => { try { const x = new URL(u); return ['localhost', '127.0.0.1'].includes(x.hostname) && +x.port === port; } catch { return false; } };

function openLive() {
  const here = screen.getDisplayMatching(win.getBounds()), other = screen.getAllDisplays().find(d => d.id !== here.id), d = other || here;
  live = new BrowserWindow({ ...d.bounds, frame: false, backgroundColor: '#000', title: '현장 화면', autoHideMenuBar: true, fullscreen: !!other,
    webPreferences: { backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required' } });
  if (!other) live.setBounds({ x: d.workArea.x + 60, y: d.workArea.y + 60, width: 960, height: 540 });
  live.webContents.on('before-input-event', (e, i) => { if (i.type === 'keyDown' && i.key === 'Escape' && live) live.close(); });
  live.on('closed', () => { live = null; });
  live.loadURL(`http://localhost:${port}/live`);
  win.focus();
  return other ? {} : { error: '모니터가 하나뿐이라 작은 창으로 띄웠습니다. 프로젝터를 연결한 뒤 윈도우에서 화면 확장(Win+P)을 고르세요.' };
}

async function checkUpdate() {
  try {
    const r = await net.fetch(`https://api.github.com/repos/${REPO}/releases/latest`); if (!r.ok) return;
    const v = String((await r.json()).tag_name || '').replace(/^v/, ''), n = (s) => s.split('.').map(Number);
    const [a, b] = [n(v), n(app.getVersion())], i = [0, 1, 2].find(k => a[k] !== b[k]);
    if (/^\d+\.\d+\.\d+$/.test(v) && i !== undefined && a[i] > b[i] && win) win.webContents.send('update', { version: v, url: `https://github.com/${REPO}/releases/latest` });
  } catch {}
}

function openMain() {
  win = new BrowserWindow({ width: 1440, height: 900, minWidth: 900, minHeight: 600, backgroundColor: '#14161a', title: '자막기', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), backgroundThrottling: false } });
  win.maximize();
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url === 'about:blank' || local(url)) return { action: 'allow', overrideBrowserWindowOptions: { autoHideMenuBar: true, webPreferences: { preload: undefined } } };
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => { if (!local(url)) e.preventDefault(); });
  win.webContents.on('did-finish-load', () => setTimeout(checkUpdate, 3000));
  win.on('close', (e) => {
    if (process.env.JAMAKGI_TEST) return;
    if (dialog.showMessageBoxSync(win, { type: 'question', buttons: ['계속 쓰기', '끄기'], defaultId: 0, cancelId: 0, title: '자막기', message: '자막기를 끌까요?', detail: '끄면 현장 화면, OBS 자막, 폰 리모컨이 모두 멈춥니다.' }) === 0) e.preventDefault();
  });
  win.on('closed', () => { win = null; app.quit(); });
  win.loadURL(`http://localhost:${port}/`);
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.on('window-all-closed', () => app.quit());
  process.on('jamakgi-fail', (m) => { dialog.showErrorBox('자막기', m); app.exit(1); });
  process.on('jamakgi-ready', (p) => { port = p; openMain(); });
  ipcMain.handle('toggle-live', () => { if (live) { live.close(); return {}; } return openLive(); });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(process.platform === 'darwin' ? Menu.getApplicationMenu() : null);
    powerSaveBlocker.start('prevent-display-sleep'); // 예배 중 화면이 꺼지지 않게
    process.env.JAMAKGI_HOME = home();
    require('../server.js');
  });
}
