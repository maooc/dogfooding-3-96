const { contextBridge, ipcRenderer } = require('electron');

let clipboardUpdateCallback = null;

contextBridge.exposeInMainWorld('electronAPI', {
  getClipboardHistory: () => ipcRenderer.invoke('get-clipboard-history'),
  
  copyToClipboard: (item) => ipcRenderer.invoke('copy-to-clipboard', item),
  
  deleteHistoryItem: (id) => ipcRenderer.invoke('delete-history-item', id),
  
  clearHistory: () => ipcRenderer.invoke('clear-history'),
  
  toggleWindow: () => ipcRenderer.invoke('toggle-window'),
  
  hideWindow: () => ipcRenderer.invoke('hide-window'),
  
  onClipboardUpdated: (callback) => {
    if (clipboardUpdateCallback) {
      ipcRenderer.removeListener('clipboard-updated', clipboardUpdateCallback);
    }
    clipboardUpdateCallback = (event, history) => callback(history);
    ipcRenderer.on('clipboard-updated', clipboardUpdateCallback);
  },
  
  removeClipboardUpdatedListener: () => {
    if (clipboardUpdateCallback) {
      ipcRenderer.removeListener('clipboard-updated', clipboardUpdateCallback);
      clipboardUpdateCallback = null;
    }
  }
});
