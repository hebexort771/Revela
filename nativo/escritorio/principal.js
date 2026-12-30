// Lueur para Mac, Windows y Linux.
// Abre la app publicada, así que los cambios de la web llegan solos. Aquí va solo lo propio de la computadora.
const { app, BrowserWindow, Menu, Notification, dialog, ipcMain, session, shell } = require('electron');
const fs = require('fs'), path = require('path');

const SITIO = 'https://hebexort771.github.io/Revela/';
const APP = (!app.isPackaged && process.env.REVELA_URL) || SITIO + 'app/';
const MAC = process.platform === 'darwin', PRUEBA = process.env.REVELA_PRUEBA;
const TIPOS = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif', heic: 'image/heic', heif: 'image/heif', tif: 'image/tiff', tiff: 'image/tiff', psd: '', dng: '', mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', mkv: 'video/x-matroska', webm: 'video/webm', avi: 'video/x-msvideo' };
let ventana = null, lista = false, espera = [];

if (PRUEBA) for (const f of ['ignore-gpu-blocklist', 'enable-unsafe-swiftshader']) app.commandLine.appendSwitch(f); // las máquinas de prueba no tienen tarjeta gráfica
// La app antes se llamaba Revela: se sigue usando su carpeta para no perder los presets guardados
app.setPath('userData', path.join(app.getPath('appData'), 'Revela'));
if (PRUEBA) app.setPath('userData', fs.mkdtempSync(path.join(app.getPath('temp'), 'revela-')));
if (!app.requestSingleInstanceLock()) app.quit();
app.setAppUserModelId('io.github.hebexort771.revela');

/* ---------- Archivos abiertos con Lueur ---------- */
const deArgumentos = (args, dir) => args.slice(1).filter(a => !a.startsWith('-') && path.extname(a).slice(1).toLowerCase() in TIPOS).map(a => path.resolve(dir, a));
async function abrir(rutas) {
  if (!rutas.length) return;
  if (!lista) { espera.push(...rutas); if (app.isReady() && !ventana) crear(); return; }
  const l = [];
  for (const r of rutas) try {
    if (fs.statSync(r).size > 1.9e9) { dialog.showMessageBox(ventana, { message: 'Ese archivo es muy grande para abrirlo así', detail: 'Ábrelo desde el botón Abrir de Lueur.' }); continue; }
    const b = await fs.promises.readFile(r); app.addRecentDocument(r);
    l.push({ datos: b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), nombre: path.basename(r), tipo: TIPOS[path.extname(r).slice(1).toLowerCase()] || '' });
  } catch { dialog.showMessageBox(ventana, { message: `No se pudo abrir ${path.basename(r)}` }); }
  if (l.length && ventana) ventana.webContents.send('abrir', l);
}
app.on('open-file', (e, r) => { e.preventDefault(); abrir([r]); });
app.on('second-instance', (_, args, dir) => { if (ventana) { if (ventana.isMinimized()) ventana.restore(); ventana.focus(); } abrir(deArgumentos(args, dir)); });
ipcMain.on('lista', e => { if (e.sender !== ventana?.webContents) return; lista = true; abrir(espera.splice(0)); });

/* ---------- Ventana ---------- */
const memoria = () => path.join(app.getPath('userData'), 'ventana.json');
function crear() {
  let m = {}; try { m = JSON.parse(fs.readFileSync(memoria(), 'utf8')); } catch { /* primera vez */ }
  ventana = new BrowserWindow({
    width: m.width || 1280, height: m.height || 820, x: m.x, y: m.y, minWidth: 380, minHeight: 560, show: false, backgroundColor: '#0b1211', title: 'Lueur',
    titleBarStyle: MAC ? 'hiddenInset' : 'default', trafficLightPosition: { x: 20, y: 21 }, autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'puente.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false, additionalArguments: ['--revela-version=' + app.getVersion(), ...(APP.startsWith(SITIO) ? [] : ['--revela-local'])] }
  });
  const w = ventana.webContents;
  if (m.maxima) ventana.maximize();
  ventana.once('ready-to-show', () => ventana.show());
  ventana.on('close', () => { try { fs.writeFileSync(memoria(), JSON.stringify({ ...ventana.getNormalBounds(), maxima: ventana.isMaximized() })); } catch { /* sin permiso */ } });
  ventana.on('closed', () => { ventana = null; lista = false; });
  const pantalla = si => () => w.send('pantalla', si);
  ventana.on('enter-full-screen', pantalla(true)); ventana.on('leave-full-screen', pantalla(false));
  w.on('did-start-navigation', d => { if (d.isMainFrame && !d.isSameDocument) lista = false; });

  // Dentro solo vive Lueur; los demás enlaces van al navegador
  const fuera = u => { if (/^https:/.test(u)) shell.openExternal(u); };
  w.on('will-navigate', (e, u) => { if (!u.startsWith(APP)) { e.preventDefault(); fuera(u); } });
  w.setWindowOpenHandler(({ url }) => { fuera(url); return { action: 'deny' }; });
  w.on('will-prevent-unload', e => {
    const r = dialog.showMessageBoxSync(ventana, { type: 'question', message: 'Tienes una edición sin exportar', detail: 'Si sales ahora, se pierde.', buttons: ['Seguir editando', 'Salir'], defaultId: 0, cancelId: 0 });
    if (r === 1) e.preventDefault();
  });
  w.on('did-fail-load', (_, codigo, _d, _u, principal) => { if (principal && codigo !== -3) ventana?.loadFile(path.join(__dirname, 'sin-conexion.html')); });
  w.on('render-process-gone', (_, d) => { if (d.reason === 'clean-exit' || !ventana) return; dialog.showMessageBoxSync(ventana, { message: 'Lueur se quedó sin memoria', detail: 'Se abrirá de nuevo. Prueba con un video más corto o en 1080p.' }); ventana.loadURL(APP); });
  w.on('context-menu', (_, p) => { if (p.isEditable) Menu.buildFromTemplate([{ role: 'cut', label: 'Cortar' }, { role: 'copy', label: 'Copiar' }, { role: 'paste', label: 'Pegar' }]).popup(); });
  ventana.loadURL(APP);
}

/* ---------- Menú ---------- */
function menu() {
  const clic = id => () => ventana?.webContents.executeJavaScript(`document.getElementById('${id}')?.click()`, true).catch(() => {});
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(MAC ? [{ label: 'Lueur', submenu: [{ role: 'about', label: 'Acerca de Lueur' }, { label: 'Buscar actualizaciones…', click: clic('ajustesApp') }, { type: 'separator' }, { role: 'hide', label: 'Ocultar Lueur' }, { role: 'hideOthers', label: 'Ocultar otras' }, { role: 'unhide', label: 'Mostrar todo' }, { type: 'separator' }, { role: 'quit', label: 'Salir de Lueur' }] }] : []),
    { label: 'Archivo', submenu: [{ label: 'Abrir…', accelerator: 'CmdOrCtrl+O', click: clic('abrir') }, { label: 'Exportar…', accelerator: 'CmdOrCtrl+E', click: clic('guardar') }, { type: 'separator' }, MAC ? { role: 'close', label: 'Cerrar ventana' } : { role: 'quit', label: 'Salir' }] },
    // La página atiende Deshacer y Rehacer con sus propias teclas
    { label: 'Edición', submenu: [{ label: 'Deshacer', accelerator: 'CmdOrCtrl+Z', registerAccelerator: false, click: clic('deshacer') }, { label: 'Rehacer', accelerator: 'Shift+CmdOrCtrl+Z', registerAccelerator: false, click: clic('rehacer') }, { type: 'separator' }, { role: 'cut', label: 'Cortar' }, { role: 'copy', label: 'Copiar' }, { role: 'paste', label: 'Pegar' }, { role: 'selectAll', label: 'Seleccionar todo' }] },
    { label: 'Ver', submenu: [{ role: 'reload', label: 'Recargar' }, { type: 'separator' }, { role: 'resetZoom', label: 'Tamaño real' }, { role: 'zoomIn', label: 'Acercar' }, { role: 'zoomOut', label: 'Alejar' }, { type: 'separator' }, { role: 'togglefullscreen', label: 'Pantalla completa' }] },
    { label: 'Ayuda', role: 'help', submenu: [{ label: 'Ajustes y novedades', click: clic('ajustesApp') }, { label: 'Página de Lueur', click: () => shell.openExternal(SITIO) }] }
  ]));
}

/* ---------- Lo exportado va a Descargas ---------- */
function descargas() {
  session.defaultSession.on('will-download', (_, d) => {
    const dir = app.getPath('downloads'), n = path.parse(path.basename(d.getFilename())); let r = path.join(dir, n.base);
    for (let i = 2; fs.existsSync(r); i++) r = path.join(dir, `${n.name} ${i}${n.ext}`);
    d.setSavePath(r);
    d.once('done', (_, estado) => {
      if (estado !== 'completed') { if (ventana && estado === 'interrupted') dialog.showMessageBox(ventana, { message: 'No se pudo guardar', detail: 'Revisa que haya espacio en el disco.' }); return; }
      if (MAC) app.dock.downloadFinished(r);
      if (Notification.isSupported()) { const a = new Notification({ title: 'Guardado en Descargas', body: path.basename(r) }); a.on('click', () => shell.showItemInFolder(r)); a.show(); }
    });
  });
  session.defaultSession.setPermissionRequestHandler((w, permiso, responder) => responder(w.getURL().startsWith(APP) && ['clipboard-sanitized-write', 'fullscreen', 'screen-wake-lock', 'persistent-storage'].includes(permiso)));
}

/* ---------- Prueba automática ----------
   REVELA_PRUEBA=salida.json abre la app, comprueba lo que necesita y se cierra. */
async function probar() {
  const fin = (r, c) => { fs.writeFileSync(PRUEBA, JSON.stringify(r, null, 1)); app.exit(c); };
  setTimeout(() => fin({ error: 'tardó demasiado' }, 1), 90000);
  const w = ventana.webContents; await new Promise(r => w.once('did-finish-load', r)); await new Promise(r => setTimeout(r, 3000));
  const r = await w.executeJavaScript(`(async () => {
    const v = async (codec, hardwareAcceleration) => { try { return (await VideoEncoder.isConfigSupported({ codec, width: 1080, height: 1920, bitrate: 1e7, framerate: 30, hardwareAcceleration })).supported; } catch { return false; } };
    const a = async codec => { try { return (await AudioEncoder.isConfigSupported({ codec, sampleRate: 48000, numberOfChannels: 2, bitrate: 192000 })).supported; } catch { return false; } };
    return { url: location.href, version: window.RevelaApp?.version, editor: typeof window.crearEditor, looks: window.Presets?.INCLUIDOS.length, webgl2: !!document.createElement('canvas').getContext('webgl2'),
      h264: await v('avc1.640028', 'no-preference'), h264baja: await v('avc1.42e028', 'no-preference'), vp9: await v('vp09.00.40.08', 'no-preference'), aac: await a('mp4a.40.2'), opus: await a('opus'), verH264: document.createElement('video').canPlayType('video/mp4; codecs="avc1.640028, mp4a.40.2"') };
  })()`);
  const foto = await w.capturePage(); fs.writeFileSync(PRUEBA.replace(/\.json$/, '.png'), foto.toPNG());
  fin(r, r.version && r.editor === 'function' && r.webgl2 && r.verH264 ? 0 : 1);
}

app.whenReady().then(() => {
  menu(); descargas(); espera.push(...deArgumentos(process.argv, process.cwd()).filter(r => fs.existsSync(r))); crear(); if (PRUEBA) probar().catch(e => { console.error(e); app.exit(1); });
  app.on('activate', () => { if (!ventana) crear(); });
});
app.on('window-all-closed', () => { if (!MAC) app.quit(); });
