const { contextBridge, ipcRenderer } = require('electron');

// 暴露安全的 API 给渲染进程
contextBridge.exposeInMainWorld('electronAPI', {
  // 获取剪贴板历史
  getClipboardHistory: () => ipcRenderer.invoke('get-clipboard-history'),

  // 复制内容到剪贴板
  copyToClipboard: (item) => ipcRenderer.invoke('copy-to-clipboard', item),

  // 删除历史记录项
  deleteHistoryItem: (id) => ipcRenderer.invoke('delete-history-item', id),

  // 清空历史记录
  clearHistory: () => ipcRenderer.invoke('clear-history'),

  // 隐藏窗口
  hideWindow: () => ipcRenderer.invoke('hide-window'),

  // 在资源管理器/Finder 中打开文件
  openInFolder: (filePath) => ipcRenderer.invoke('open-in-folder', filePath),

  // 监听剪贴板历史更新
  onClipboardHistory: (callback) => {
    ipcRenderer.on('clipboard-history', (event, history) => callback(history));
  },

  // 监听新剪贴板项
  onNewClipboardItem: (callback) => {
    ipcRenderer.on('new-clipboard-item', (event, item) => callback(item));
  },

  // 移除监听器
  removeAllListeners: (channel) => {
    ipcRenderer.removeAllListeners(channel);
  },
});
