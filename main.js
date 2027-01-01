const { app, BrowserWindow, session, desktopCapturer, shell } = require('electron');
const path = require('path');
let server;
app.whenReady().then(async () => {
  server = await require('./server').start(0);
  const origin = `http://127.0.0.1:${server.address().port}`;
  session.defaultSession.setDisplayMediaRequestHandler(async (request, callback) => {
    if (!request.frame || !request.frame.url.startsWith(origin + '/')) return callback({});
    try {
      const sources = await desktopCapturer.getSources({ types: ['screen'] });
      callback(sources.length ? { video: sources[0], audio: 'loopback' } : {});
    } catch { callback({}); }
  });
  const win = new BrowserWindow({ width: 1100, height: 780, minWidth: 760, minHeight: 640, backgroundColor: '#080809', title: 'Sonora', icon: path.join(__dirname, 'assets', 'icon.png'), webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true } });
  if (process.platform === 'linux') require('./linux').installCapture(require('electron').ipcMain, win.webContents, origin);
  win.removeMenu();
  win.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith('https://')) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(origin + '/')) e.preventDefault(); });
  await win.loadURL(origin + '/');
}).catch(err => { console.error(err); app.quit(); });
app.on('window-all-closed', () => { if (server) server.close(); app.quit(); });
