const { app, BrowserWindow, ipcMain, clipboard, globalShortcut, nativeImage, Notification } = require('electron');
const path = require('path');
const fs = require('fs');

let mainWindow = null;
let clipboardHistory = [];
let lastClipboardContent = null;
let lastClipboardType = null;
let clipboardWatcherInterval = null;
const MAX_HISTORY_SIZE = 100;
const HISTORY_FILE = path.join(app.getPath('userData'), 'clipboard-history.json');

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 600,
    height: 700,
    minWidth: 400,
    minHeight: 500,
    show: false,
    frame: true,
    resizable: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      enableRemoteModule: false,
      spellcheck: false
    }
  });

  mainWindow.loadFile(path.join(__dirname, 'dist', 'index.html'));

  mainWindow.on('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.on('close', (event) => {
    if (!app.isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  mainWindow.on('blur', () => {
    if (mainWindow.isVisible()) {
      mainWindow.hide();
    }
  });
}

function loadHistory() {
  try {
    if (fs.existsSync(HISTORY_FILE)) {
      const data = fs.readFileSync(HISTORY_FILE, 'utf8');
      clipboardHistory = JSON.parse(data);
    }
  } catch (error) {
    console.error('Failed to load history:', error);
    clipboardHistory = [];
  }
}

function saveHistory() {
  try {
    fs.writeFileSync(HISTORY_FILE, JSON.stringify(clipboardHistory, null, 2));
  } catch (error) {
    console.error('Failed to save history:', error);
  }
}

function getFileListFromClipboard() {
  const platform = process.platform;
  const availableFormats = clipboard.availableFormats();
  
  if (platform === 'darwin') {
    if (availableFormats.includes('public.file-url') || 
        availableFormats.some(f => f.includes('file-url'))) {
      try {
        const buffer = clipboard.readBuffer('public.file-url');
        if (buffer && !buffer.isEmpty()) {
          const data = buffer.toString('utf8');
          const lines = data.split('\0').filter(l => l.trim());
          const files = lines.map(line => {
            if (line.startsWith('file://')) {
              return decodeURIComponent(line.replace('file://', ''));
            }
            return line;
          }).filter(f => f);
          if (files.length > 0) {
            return files;
          }
        }
      } catch (e) {}
      
      const uriList = clipboard.read('text/uri-list');
      if (uriList && uriList.trim()) {
        const files = uriList.split('\n')
          .map(f => f.trim().replace('file://', ''))
          .filter(f => f)
          .map(f => decodeURIComponent(f));
        if (files.length > 0) {
          return files;
        }
      }
      
      const text = clipboard.readText();
      if (text && text.trim()) {
        const lines = text.split('\n').filter(l => l.trim());
        const isFilePaths = lines.every(line => {
          const cleanPath = line.trim();
          return cleanPath.startsWith('/') || 
                 fs.existsSync(cleanPath);
        });
        if (isFilePaths && lines.length > 0) {
          return lines.map(l => l.trim());
        }
      }
    }
  } else if (platform === 'win32') {
    if (availableFormats.includes('FileNameW')) {
      try {
        const buffer = clipboard.readBuffer('FileNameW');
        if (buffer && !buffer.isEmpty()) {
          const data = buffer.toString('ucs2');
          const files = data.split('\0').filter(f => f.trim());
          if (files.length > 0) {
            return files;
          }
        }
      } catch (e) {}
    }
    
    if (availableFormats.includes('FileName')) {
      try {
        const buffer = clipboard.readBuffer('FileName');
        if (buffer && !buffer.isEmpty()) {
          const data = buffer.toString('utf8');
          const files = data.split('\0').filter(f => f.trim());
          if (files.length > 0) {
            return files;
          }
        }
      } catch (e) {}
    }
    
    const uriList = clipboard.read('text/uri-list');
    if (uriList && uriList.trim()) {
      const files = uriList.split('\n')
        .map(f => f.trim().replace('file:///', '').replace(/\//g, '\\'))
        .filter(f => f)
        .map(f => decodeURIComponent(f));
      if (files.length > 0) {
        return files;
      }
    }
  }
  
  return null;
}

function getClipboardType() {
  const availableFormats = clipboard.availableFormats();
  
  if (availableFormats.some(format => format.startsWith('image/'))) {
    return 'image';
  }
  
  const fileList = getFileListFromClipboard();
  if (fileList && fileList.length > 0) {
    return 'file';
  }
  
  const text = clipboard.readText();
  if (text && text.trim()) {
    return 'text';
  }
  
  return null;
}

function getClipboardContent() {
  const type = getClipboardType();
  
  if (!type) {
    return null;
  }
  
  let content = null;
  let preview = null;
  let filePaths = null;
  
  switch (type) {
    case 'text':
      content = clipboard.readText();
      preview = content.length > 100 ? content.substring(0, 100) + '...' : content;
      break;
      
    case 'image':
      const image = clipboard.readImage();
      if (!image.isEmpty()) {
        content = image.toDataURL();
        preview = '[图片]';
      }
      break;
      
    case 'file':
      filePaths = getFileListFromClipboard();
      if (filePaths && filePaths.length > 0) {
        content = JSON.stringify(filePaths);
        if (filePaths.length === 1) {
          const fileName = path.basename(filePaths[0]);
          preview = `[文件] ${fileName}`;
        } else {
          preview = `[文件] ${filePaths.length} 个文件`;
        }
      }
      break;
  }
  
  return { type, content, preview, filePaths };
}

function addToHistory(item) {
  const existingIndex = clipboardHistory.findIndex(
    h => h.content === item.content && h.type === item.type
  );
  
  if (existingIndex !== -1) {
    clipboardHistory.splice(existingIndex, 1);
  }
  
  clipboardHistory.unshift({
    id: Date.now(),
    type: item.type,
    content: item.content,
    preview: item.preview,
    filePaths: item.filePaths,
    timestamp: new Date().toISOString()
  });
  
  if (clipboardHistory.length > MAX_HISTORY_SIZE) {
    clipboardHistory = clipboardHistory.slice(0, MAX_HISTORY_SIZE);
  }
  
  saveHistory();
  
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('clipboard-updated', clipboardHistory);
  }
}

function startClipboardWatcher() {
  if (clipboardWatcherInterval) {
    clearInterval(clipboardWatcherInterval);
  }
  
  const { content, type } = getClipboardContent() || {};
  lastClipboardContent = content;
  lastClipboardType = type;
  
  clipboardWatcherInterval = setInterval(() => {
    const current = getClipboardContent();
    
    if (!current) return;
    
    if (current.content !== lastClipboardContent || current.type !== lastClipboardType) {
      lastClipboardContent = current.content;
      lastClipboardType = current.type;
      addToHistory(current);
    }
  }, 500);
}

function stopClipboardWatcher() {
  if (clipboardWatcherInterval) {
    clearInterval(clipboardWatcherInterval);
    clipboardWatcherInterval = null;
  }
}

function registerGlobalShortcut() {
  const ret = globalShortcut.register('CommandOrControl+Shift+V', () => {
    if (mainWindow) {
      if (mainWindow.isVisible()) {
        mainWindow.hide();
      } else {
        mainWindow.show();
        mainWindow.focus();
      }
    }
  });
  
  if (!ret) {
    console.error('Failed to register global shortcut');
  }
}

function unregisterGlobalShortcut() {
  globalShortcut.unregisterAll();
}

function generatePlistForFiles(filePaths) {
  const fileUrls = filePaths.map(f => {
    const escaped = f
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/'/g, '&apos;')
      .replace(/"/g, '&quot;');
    return `file://${encodeURI(f)}`;
  });
  
  const plist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<array>
${fileUrls.map(url => `	<string>${url}</string>`).join('\n')}
</array>
</plist>`;
  
  return plist;
}

function writeFilesToClipboard(filePaths) {
  const platform = process.platform;
  
  if (!filePaths || filePaths.length === 0) {
    return false;
  }
  
  try {
    if (platform === 'darwin') {
      const plistContent = generatePlistForFiles(filePaths);
      const plistBuffer = Buffer.from(plistContent, 'utf8');
      
      const fileUrlBuffer = Buffer.concat([
        Buffer.from([0x62, 0x70, 0x6C, 0x69, 0x73, 0x74, 0x30, 0x30]),
        plistBuffer
      ]);
      
      clipboard.writeBuffer('public.file-url', plistBuffer);
      
      const uriList = filePaths.map(f => `file://${encodeURI(f)}`).join('\r\n');
      clipboard.writeBuffer('text/uri-list', Buffer.from(uriList, 'utf8'));
      
      return true;
    } else if (platform === 'win32') {
      const buffer = Buffer.from(filePaths.join('\0') + '\0', 'ucs2');
      clipboard.writeBuffer('FileNameW', buffer);
      return true;
    }
  } catch (error) {
    console.error('Failed to write files to clipboard:', error);
  }
  
  return false;
}

function copyToClipboard(item) {
  switch (item.type) {
    case 'text':
      clipboard.writeText(item.content);
      break;
      
    case 'image':
      const image = nativeImage.createFromDataURL(item.content);
      clipboard.writeImage(image);
      break;
      
    case 'file':
      if (item.filePaths && item.filePaths.length > 0) {
        const success = writeFilesToClipboard(item.filePaths);
        if (!success) {
          clipboard.writeText(item.filePaths.join('\n'));
        }
      }
      break;
  }
  
  new Notification({
    title: '剪贴板历史',
    body: '已复制到剪贴板'
  }).show();
}

app.whenReady().then(() => {
  loadHistory();
  createWindow();
  startClipboardWatcher();
  registerGlobalShortcut();
  
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  app.isQuitting = true;
  stopClipboardWatcher();
  unregisterGlobalShortcut();
});

app.on('will-quit', () => {
  unregisterGlobalShortcut();
});

ipcMain.handle('get-clipboard-history', () => {
  return clipboardHistory;
});

ipcMain.handle('copy-to-clipboard', (event, item) => {
  copyToClipboard(item);
  return true;
});

ipcMain.handle('delete-history-item', (event, id) => {
  clipboardHistory = clipboardHistory.filter(item => item.id !== id);
  saveHistory();
  return clipboardHistory;
});

ipcMain.handle('clear-history', () => {
  clipboardHistory = [];
  saveHistory();
  return [];
});

ipcMain.handle('toggle-window', () => {
  if (mainWindow) {
    if (mainWindow.isVisible()) {
      mainWindow.hide();
    } else {
      mainWindow.show();
      mainWindow.focus();
    }
  }
});

ipcMain.handle('hide-window', () => {
  if (mainWindow) {
    mainWindow.hide();
  }
});
