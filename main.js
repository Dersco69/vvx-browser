const { app, BrowserWindow, WebContentsView, ipcMain, Tray, Menu, session, shell, dialog, nativeImage } = require('electron');
const path = require('path'), fs = require('fs'), os = require('os'), { spawn } = require('child_process');

const SERVER = 'https://vvx.pythonanywhere.com';   // адрес твоего сайта
const TOP = 96;                                      // высота панели вкладок и адреса
app.setName('vvx-browser');
app.setPath('userData', path.join(app.getPath('appData'), 'vvx-browser'));

const crypto = require('crypto');
let APP_KEY = ''; try { APP_KEY = JSON.parse(fs.readFileSync(path.join(__dirname, 'appkey.json'), 'utf8')).key || ''; } catch {}
function sign(method, url) {                          // подпись запроса: HMAC-SHA256(ключ, время.метод.путь)
  let p; try { p = decodeURIComponent(new URL(url).pathname); } catch { p = '/'; }
  const t = String(Math.floor(Date.now() / 1000));
  return { 'X-VVX-Time': t, 'X-VVX-Sig': crypto.createHmac('sha256', APP_KEY).update(t + '.' + method + '.' + p).digest('hex') };
}
const NF = 'data:text/html;charset=utf-8,' + encodeURIComponent('<meta charset="utf-8"><body style="background:#000;color:#aaa;font-family:sans-serif;text-align:center;margin-top:20vh"><h1 style="font-weight:300;letter-spacing:.2em">Не найдено</h1><p>Такого сайта нет или нет соединения.</p>');
const SF = path.join(app.getPath('userData'), 'store.json');
let store = { recent: [], background: true, autostart: false };
try { store = { ...store, ...JSON.parse(fs.readFileSync(SF, 'utf8')) }; } catch {}
const save = () => { try { fs.mkdirSync(path.dirname(SF), { recursive: true }); fs.writeFileSync(SF, JSON.stringify(store), { mode: 0o600 }); } catch {} };

let win, tray, ses, tabs = [], active = 0, seq = 0, overlay = false, quitting = false, csrf = null;
const cur = () => tabs.find(t => t.id === active);
const send = (c, d) => win && !win.isDestroyed() && win.webContents.send(c, d);
const allowed = u => u.startsWith(SERVER + '/') || u.startsWith('data:text/html');

function leave(url) {                                 // окно «вы покидаете приложение»
  if (!/^https?:\/\//i.test(url)) return;
  dialog.showMessageBox(win, { type: 'warning', buttons: ['Отмена', 'Продолжить'], defaultId: 0, cancelId: 0,
    title: 'Вы покидаете приложение', message: 'Вы покидаете VVX Browser',
    detail: 'Мы не несём ответственности за ваши действия на внешних сайтах.\n\n' + url })
    .then(r => { if (r.response === 1) shell.openExternal(url); });
}

function layout() { const [w, h] = win.getContentSize(); tabs.forEach(t => t.view && t.view.setBounds({ x: 0, y: TOP, width: w, height: Math.max(0, h - TOP) })); }
function showActive() {
  tabs.forEach(t => { if (t.view && t.attached) { win.contentView.removeChildView(t.view); t.attached = false; } });
  const t = cur();
  if (t && t.view && t.loaded && !overlay) { win.contentView.addChildView(t.view); t.attached = true; layout(); }
  send('tabs', { active, tabs: tabs.map(x => ({ id: x.id, site: x.site })) });
}
function dropView(t) { if (!t.view) return; if (t.attached) win.contentView.removeChildView(t.view); t.view.webContents.close(); t.view = null; t.attached = false; }
function newTab() { const t = { id: ++seq, site: null, view: null }; tabs.push(t); active = t.id; showActive(); }
function closeTab(id) {
  const i = tabs.findIndex(t => t.id === id); if (i < 0) return;
  dropView(tabs[i]); tabs.splice(i, 1);
  if (!tabs.length) return newTab();
  if (active === id) active = tabs[Math.min(i, tabs.length - 1)].id;
  showActive();
}
function addRecent(n) { store.recent = [n, ...store.recent.filter(x => x !== n)].slice(0, 4); save(); send('recent', store.recent); }

function go(text) {
  const t = cur(); if (!t) return;
  const n = text.trim().toLowerCase().replace(/^vvx:\/\//, '').replace(/\.vvx$/, '');
  const ok = /^[\p{L}\p{N}-]{1,32}$/u.test(n);
  dropView(t); t.site = ok ? n : '?'; t.loaded = false;
  const v = new WebContentsView({ webPreferences: { partition: 'persist:vvx', sandbox: true, contextIsolation: true, nodeIntegration: false } });
  const wc = v.webContents; t.view = v;
  wc.on('will-navigate', (e, u) => { if (!allowed(u)) { e.preventDefault(); leave(u); } });
  wc.setWindowOpenHandler(({ url }) => { leave(url); return { action: 'deny' }; });
  wc.on('did-navigate', (_, u, code) => { if (code >= 400) wc.loadURL(NF); else if (ok && u.startsWith(SERVER)) addRecent(n); });
  wc.on('did-fail-load', (_, code, d, u, main) => { if (main && code !== -3) wc.loadURL(NF); });
  wc.on('did-finish-load', () => { t.loaded = true; if (active === t.id) showActive(); send('loading', false); });
  send('loading', true); showActive();
  wc.loadURL(ok ? SERVER + '/s/' + encodeURIComponent(n) : NF);
}

async function api(method, p, body) {                 // запросы к серверу только из этого списка
  if (!['GET', 'POST', 'PUT', 'DELETE'].includes(method) || !/^\/api\/(register|login|logout|sites(\/[^\/\s]{1,40})?)$/.test(p)) return { status: 400, json: {} };
  const H = (m, u) => ({ ...sign(m, SERVER + u), 'Content-Type': 'application/json' });
  if (!csrf) { const r = await ses.fetch(SERVER + '/api/csrf', { headers: H('GET', '/api/csrf') }); csrf = (await r.json()).token; }
  const r = await ses.fetch(SERVER + p, { method, headers: { ...H(method, p), 'X-CSRF': csrf }, body: body ? JSON.stringify(body) : undefined });
  let j = {}; try { j = await r.json(); } catch {}
  if (j.token) csrf = j.token;
  if (p === '/api/logout' || r.status === 403) csrf = null;
  return { status: r.status, json: j };
}

const autoFile = path.join(os.homedir(), '.config', 'autostart', 'vvx-browser.desktop');
function setAuto(on) {
  store.autostart = on;
  if (process.platform === 'linux') {
    if (on) { fs.mkdirSync(path.dirname(autoFile), { recursive: true }); fs.writeFileSync(autoFile, `[Desktop Entry]\nType=Application\nName=VVX Browser\nExec="${process.env.APPIMAGE || process.execPath}" --hidden\n`); }
    else fs.rmSync(autoFile, { force: true });
  } else app.setLoginItemSettings({ openAtLogin: on, args: ['--hidden'] });
}

async function uninstall() {                          // удаляет данные и само приложение
  const r = await dialog.showMessageBox(win, { type: 'warning', buttons: ['Отмена', 'Удалить всё'], defaultId: 0, cancelId: 0,
    title: 'Удаление', message: 'Удалить VVX Browser?', detail: 'Будут стёрты все данные приложения и само приложение.' });
  if (r.response !== 1) return;
  await ses.clearStorageData(); await ses.clearCache();
  const ud = app.getPath('userData');
  if (process.platform === 'win32') {
    const un = path.join(path.dirname(process.execPath), 'Uninstall VVX Browser.exe');
    spawn('cmd', ['/d', '/s', '/c', '"timeout /t 3 >nul & rmdir /s /q "' + ud + '" & "' + un + '" /S"'], { detached: true, stdio: 'ignore', windowsHide: true, windowsVerbatimArguments: true }).unref();
  } else {
    spawn('sh', ['-c', 'sleep 3; rm -rf "$1" "$2"; if [ -n "$3" ]; then rm -f "$3"; elif command -v pkexec >/dev/null && dpkg -s vvx-browser >/dev/null 2>&1; then pkexec apt-get remove -y --purge vvx-browser; fi', 'sh', ud, autoFile, process.env.APPIMAGE || ''], { detached: true, stdio: 'ignore' }).unref();
  }
  quitting = true; app.quit();
}

const showWin = () => { if (win) { win.show(); win.focus(); } };
const H = {
  go: (_, t) => go(String(t || '')),
  'tab:new': () => newTab(),
  'tab:select': (_, id) => { active = id; showActive(); },
  'tab:close': (_, id) => closeTab(id),
  win: (_, a) => a === 'min' ? win.minimize() : a === 'max' ? (win.isMaximized() ? win.unmaximize() : win.maximize()) : win.close(),
  nav: (_, a) => { const v = cur() && cur().view; if (!v) return; const wc = v.webContents, h = wc.navigationHistory || wc; a === 'back' ? h.goBack() : a === 'fwd' ? h.goForward() : wc.reload(); },
  api: (_, m, p, b) => api(m, p, b),
  overlay: (_, o) => { overlay = !!o; showActive(); },
  'recent:get': () => store.recent,
  'recent:clear': () => { store.recent = []; save(); return []; },
  'settings:get': () => ({ background: store.background, autostart: store.autostart }),
  'settings:set': (_, s) => { if ('background' in s) store.background = !!s.background; if ('autostart' in s) setAuto(!!s.autostart); save(); },
  uninstall: () => uninstall()
};

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', showWin);
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    ses = session.fromPartition('persist:vvx');
    ses.setPermissionRequestHandler((w, p, cb) => cb(false)); ses.setPermissionCheckHandler(() => false);
    ses.webRequest.onBeforeSendHeaders({ urls: [SERVER + '/*'] }, (d, cb) => { Object.assign(d.requestHeaders, sign(d.method, d.url)); cb({ requestHeaders: d.requestHeaders }); });
    ses.webRequest.onBeforeRequest({ urls: ['http://*/*', 'ws://*/*'] }, (d, cb) => cb({ cancel: true }));   // только https
    app.on('certificate-error', (e, wc, url, err, cert, cb) => { e.preventDefault(); cb(false); });         // плохие сертификаты не пропускаем
    ses.on('will-download', (e, item) => { const u = item.getURL(); item.cancel(); leave(u); });

    win = new BrowserWindow({ width: 1280, height: 800, minWidth: 640, minHeight: 480, frame: false, show: false, backgroundColor: '#050505',
      icon: path.join(__dirname, 'icon.png'),
      webPreferences: { preload: path.join(__dirname, 'preload.js'), sandbox: true, contextIsolation: true, nodeIntegration: false } });
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', e => e.preventDefault());
    win.on('resize', layout);
    win.on('close', e => { if (!quitting && store.background) { e.preventDefault(); win.hide(); } });
    Object.entries(H).forEach(([k, f]) => ipcMain.handle(k, (e, ...a) => e.sender === win.webContents ? f(e, ...a) : null));
    win.loadFile('index.html');
    win.webContents.once('did-finish-load', () => { newTab(); send('recent', store.recent); if (!process.argv.includes('--hidden')) win.show(); });

    tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'icon.png')).resize({ width: 22, height: 22 }));
    tray.setToolTip('VVX Browser');
    tray.setContextMenu(Menu.buildFromTemplate([{ label: 'Показать', click: showWin }, { label: 'Выйти полностью', click: () => { quitting = true; app.quit(); } }]));
    tray.on('click', showWin);
  });
  app.on('before-quit', () => { quitting = true; });
  app.on('window-all-closed', () => {});
}
