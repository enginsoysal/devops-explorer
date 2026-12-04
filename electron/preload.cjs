const { contextBridge, ipcRenderer } = require('electron');
const names = ['transfer-copy','transfer-logs','updates-check','updates-open','info', 'quit', 'local-choose', 'local-list', 'connect', 'disconnect', 'repos', 'branches', 'remote-list', 'feeds', 'packages', 'prepare', 'upload', 'cancel'];
const api = Object.fromEntries(names.map(name => [name, (...args) => ipcRenderer.invoke(name, ...args)]));
api.onProgress = callback => { const listener = (_event, data) => callback(data); ipcRenderer.on('transfer-progress', listener); return () => ipcRenderer.removeListener('transfer-progress', listener); };
contextBridge.exposeInMainWorld('devopsExplorer', Object.freeze(api));
