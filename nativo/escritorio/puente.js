// Lo único que la página ve de la computadora: versión y archivos que la persona abre con Revela.
const { contextBridge, ipcRenderer } = require('electron');
if (location.href.startsWith('https://hebexort771.github.io/Revela/app/') || process.argv.includes('--revela-local')) {
  contextBridge.exposeInMainWorld('RevelaApp', {
    version: (process.argv.find(a => a.startsWith('--revela-version=')) || '=').split('=')[1],
    lista: () => ipcRenderer.send('lista'),
    alAbrir: f => ipcRenderer.on('abrir', (_, l) => f(l))
  });
  const poner = (c, si) => document.documentElement.classList.toggle(c, si);
  ipcRenderer.on('pantalla', (_, si) => poner('pantalla-completa', si));
  addEventListener('DOMContentLoaded', () => { if (process.platform === 'darwin') poner('app-mac', true); });
}
