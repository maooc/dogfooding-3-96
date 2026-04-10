const { app, BrowserWindow, globalShortcut, clipboard, ipcMain, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');

let mainWindow;
let clipboardHistory = [];
let lastClipboardContent = null;
const MAX_HISTORY = 100;

const DATA_DIR = path.join(app.getPath('userData'), 'clipboard-data');
const HISTORY_FILE = path.join(DATA_DIR, 'history.json');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

function loadHistory() {
  try {
    if (fs.existsSync(HISTORY_FILE)) {
      const data = fs.readFileSync(HISTORY_FILE, 'utf8');
      clipboardHistory = JSON.parse(data);
    }
  } catch (e) {
    clipboardHistory = [];
  }
}

function saveHistory() {
  try {
    fs.writeFileSync(HISTORY_FILE, JSON.stringify(clipboardHistory));
  } catch (e) {
    console.error('Failed to save history:', e);
  }
}

function decodeWindowsFileNames(buffer) {
  if (!buffer || buffer.length < 2) return [];
  const paths = [];
  let offset = 0;
  while (offset < buffer.length - 1) {
    const end = buffer.indexOf('\0\0', offset);
    if (end === -1) break;
    const str = buffer.toString('ucs2', offset, end);
    if (str && str.trim()) {
      paths.push(str);
    }
    offset = end + 2;
    if (buffer.length > offset && buffer[offset] === 0 && buffer[offset + 1] === 0) {
      break;
    }
  }
  return paths.filter(p => p && p.trim());
}

function readFilePathsFromClipboard() {
  const formats = clipboard.availableFormats();
  
  if (process.platform === 'win32') {
    const { shell } = require('electron');
    if (shell && shell.readClipboardFiles) {
      const files = shell.readClipboardFiles();
      if (files && files.length > 0) {
        return files.map(f => f.path).filter(p => p && fs.existsSync(p));
      }
    }
    
    if (formats.includes('FileNameW')) {
      const buffer = clipboard.readBuffer('FileNameW');
      const paths = decodeWindowsFileNames(buffer).filter(p => fs.existsSync(p));
      if (paths.length > 0) {
        return paths;
      }
    }
  }
  
  if (process.platform === 'darwin') {
    const { shell } = require('electron');
    if (shell && shell.readClipboardFiles) {
      const files = shell.readClipboardFiles();
      if (files && files.length > 0) {
        return files.map(f => f.path).filter(p => p && fs.existsSync(p));
      }
    }
    
    if (formats.includes('public.file-url')) {
      const fileUrls = clipboard.read('public.file-url');
      if (fileUrls) {
        const paths = fileUrls.split('\n').filter(p => p).map(p => {
          let decoded = p;
          try {
            decoded = decodeURIComponent(p);
          } catch (e) {}
          return decoded.replace(/^file:\/\//, '');
        }).filter(p => p && fs.existsSync(p));
        if (paths.length > 0) {
          return paths;
        }
      }
    }
  }
  
  const text = clipboard.readText();
  if (text) {
    const lines = text.split(/[\r\n]+/).filter(p => p.trim());
    const filePaths = lines.filter(p => {
      const trimmed = p.trim();
      return trimmed.match(/^[A-Za-z]:[\\/]/) || 
             trimmed.startsWith('/') || 
             trimmed.startsWith('\\\\') ||
             (process.platform === 'darwin' && trimmed.startsWith('/Users/'));
    });
    if (filePaths.length > 0) {
      return filePaths;
    }
  }
  
  return [];
}

function getClipboardContent() {
  const formats = clipboard.availableFormats();
  
  if (formats.some(f => f.startsWith('image/'))) {
    const image = clipboard.readImage();
    if (!image.isEmpty()) {
      const pngData = image.toPNG();
      const dataUrl = `data:image/png;base64,${pngData.toString('base64')}`;
      return {
        type: 'image',
        content: dataUrl,
        timestamp: Date.now(),
        id: Date.now().toString()
      };
    }
  }

  const filePaths = readFilePathsFromClipboard();
  if (filePaths.length > 0) {
    return {
      type: 'file',
      content: filePaths,
      timestamp: Date.now(),
      id: Date.now().toString()
    };
  }

  const text = clipboard.readText();
  if (text && text.trim()) {
    return {
      type: 'text',
      content: text,
      timestamp: Date.now(),
      id: Date.now().toString()
    };
  }

  return null;
}

function isContentEqual(a, b) {
  if (typeof a !== typeof b) return false;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    return a.every((val, i) => val === b[i]);
  }
  return a === b;
}

function checkClipboard() {
  const current = getClipboardContent();
  if (current) {
    const isDuplicate = lastClipboardContent && 
      lastClipboardContent.type === current.type && 
      isContentEqual(lastClipboardContent.content, current.content);
    
    if (!isDuplicate) {
      lastClipboardContent = { ...current };
      
      const existingIndex = clipboardHistory.findIndex(
        item => item.type === current.type && isContentEqual(item.content, current.content)
      );
      
      if (existingIndex !== -1) {
        clipboardHistory.splice(existingIndex, 1);
      }
      
      clipboardHistory.unshift(current);
      
      if (clipboardHistory.length > MAX_HISTORY) {
        clipboardHistory = clipboardHistory.slice(0, MAX_HISTORY);
      }
      
      saveHistory();
      
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('clipboard-update', clipboardHistory);
      }
    }
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 500,
    height: 600,
    frame: false,
    transparent: true,
    resizable: true,
    alwaysOnTop: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      enableRemoteModule: false,
      preload: path.join(__dirname, 'preload.js')
    }
  });

  mainWindow.loadFile(path.join(__dirname, 'dist', 'index.html'));

  mainWindow.on('blur', () => {
    mainWindow.hide();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function toggleWindow() {
  if (!mainWindow) {
    createWindow();
  }
  
  if (mainWindow.isVisible()) {
    mainWindow.hide();
  } else {
    const { screen } = require('electron');
    const cursor = screen.getCursorScreenPoint();
    const display = screen.getDisplayNearestPoint(cursor);
    
    mainWindow.setPosition(
      display.workArea.x + Math.floor((display.workArea.width - 500) / 2),
      display.workArea.y + Math.floor((display.workArea.height - 600) / 2)
    );
    
    mainWindow.show();
    mainWindow.focus();
  }
}

app.whenReady().then(() => {
  loadHistory();
  createWindow();
  
  const ret = globalShortcut.register('CommandOrControl+Shift+V', () => {
    toggleWindow();
  });

  if (!ret) {
    console.log('快捷键注册失败');
  }

  setInterval(checkClipboard, 500);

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

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});

ipcMain.handle('get-history', () => {
  return clipboardHistory;
});

function writeFilesToClipboard(paths) {
  if (!paths || paths.length === 0) return;
  
  const { shell } = require('electron');
  
  if (shell && shell.writeClipboardFiles) {
    try {
      const absolutePaths = paths.map(p => path.resolve(p)).filter(p => fs.existsSync(p));
      if (absolutePaths.length > 0) {
        shell.writeClipboardFiles(absolutePaths);
        return;
      }
    } catch (e) {
      console.error('Native file clipboard write error:', e);
    }
  }
  
  if (process.platform === 'darwin') {
    try {
      const absolutePaths = paths.map(p => path.resolve(p)).filter(p => fs.existsSync(p));
      if (absolutePaths.length > 0) {
        const fileUrls = absolutePaths.map(p => {
          const urlPath = encodeURI(p);
          return `file://${urlPath}`;
        }).join('\n');
        
        const textData = absolutePaths.join('\n');
        
        clipboard.write({
          text: textData,
          'public.file-url': fileUrls,
          'public.utf8-plain-text': textData
        });
      }
    } catch (e) {
      console.error('macOS file clipboard fallback error:', e);
      clipboard.writeText(paths.join('\n'));
    }
  }
  else if (process.platform === 'win32') {
    try {
      const absolutePaths = paths.map(p => path.resolve(p)).filter(p => fs.existsSync(p));
      if (absolutePaths.length > 0) {
        let data = Buffer.alloc(0);
        absolutePaths.forEach(filePath => {
          const utf16Buffer = Buffer.from(filePath + '\0', 'ucs2');
          data = Buffer.concat([data, utf16Buffer]);
        });
        data = Buffer.concat([data, Buffer.from([0, 0])]);
        
        clipboard.write({
          text: absolutePaths.join('\r\n'),
          'FileNameW': data
        });
      }
    } catch (e) {
      console.error('Windows file clipboard fallback error:', e);
      clipboard.writeText(paths.join('\n'));
    }
  }
  else {
    clipboard.writeText(paths.join('\n'));
  }
}

ipcMain.handle('copy-to-clipboard', (event, item) => {
  if (item.type === 'text') {
    clipboard.writeText(item.content);
  } else if (item.type === 'image') {
    const base64Data = item.content.replace(/^data:image\/png;base64,/, '');
    const imageBuffer = Buffer.from(base64Data, 'base64');
    const image = nativeImage.createFromBuffer(imageBuffer);
    clipboard.writeImage(image);
  } else if (item.type === 'file') {
    writeFilesToClipboard(item.content);
  }
  
  if (mainWindow) {
    mainWindow.hide();
  }
  return true;
});

ipcMain.handle('delete-item', (event, id) => {
  clipboardHistory = clipboardHistory.filter(item => item.id !== id);
  saveHistory();
  return clipboardHistory;
});

ipcMain.handle('clear-history', () => {
  clipboardHistory = [];
  saveHistory();
  return clipboardHistory;
});

ipcMain.handle('hide-window', () => {
  if (mainWindow) {
    mainWindow.hide();
  }
  return true;
});
