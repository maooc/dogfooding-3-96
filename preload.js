const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  getHistory: () => ipcRenderer.invoke('get-history'),
  copyToClipboard: (item) => ipcRenderer.invoke('copy-to-clipboard', item),
  deleteItem: (id) => ipcRenderer.invoke('delete-item', id),
  clearHistory: () => ipcRenderer.invoke('clear-history'),
  hideWindow: () => ipcRenderer.invoke('hide-window'),
  onClipboardUpdate: (callback) => {
    ipcRenderer.on('clipboard-update', (event, history) => callback(history));
  }
});
