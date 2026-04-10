const { app, BrowserWindow, clipboard, globalShortcut, ipcMain, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');

// 数据存储路径
const DATA_DIR = path.join(os.homedir(), '.clipboard-manager');
const HISTORY_FILE = path.join(DATA_DIR, 'history.json');

// 存储剪贴板历史记录
let clipboardHistory = [];
const MAX_HISTORY_ITEMS = 100;

let mainWindow = null;
let lastClipboardHash = '';
let isWindowVisible = false;

// 确保数据目录存在
function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

// 加载历史记录
function loadHistory() {
  try {
    ensureDataDir();
    if (fs.existsSync(HISTORY_FILE)) {
      const data = fs.readFileSync(HISTORY_FILE, 'utf8');
      const parsed = JSON.parse(data);
      if (Array.isArray(parsed)) {
        clipboardHistory = parsed;
        console.log(`已加载 ${clipboardHistory.length} 条历史记录`);
      }
    }
  } catch (error) {
    console.error('加载历史记录失败:', error);
    clipboardHistory = [];
  }
}

// 保存历史记录
function saveHistory() {
  try {
    ensureDataDir();
    fs.writeFileSync(HISTORY_FILE, JSON.stringify(clipboardHistory, null, 2), 'utf8');
  } catch (error) {
    console.error('保存历史记录失败:', error);
  }
}

// 创建主窗口
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 800,
    height: 600,
    show: false,
    frame: false,
    resizable: true,
    skipTaskbar: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js'),
    },
    icon: path.join(__dirname, 'assets', 'icon.png'),
  });

  if (process.env.NODE_ENV === 'development') {
    mainWindow.loadURL('http://localhost:3000');
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(path.join(__dirname, 'build', 'index.html'));
  }

  mainWindow.on('close', (event) => {
    if (!app.isQuiting) {
      event.preventDefault();
      mainWindow.hide();
      isWindowVisible = false;
    }
  });

  mainWindow.on('show', () => {
    isWindowVisible = true;
    if (mainWindow) {
      mainWindow.webContents.send('clipboard-history', clipboardHistory);
    }
  });

  mainWindow.on('hide', () => {
    isWindowVisible = false;
  });
}

// 格式化文件大小
function formatFileSize(bytes) {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

// 获取文件信息
function getFileInfo(filePath) {
  try {
    const stats = fs.statSync(filePath);
    const name = path.basename(filePath);
    const ext = path.extname(filePath).toLowerCase();
    const imageExts = ['.png', '.jpg', '.jpeg', '.gif', '.bmp', '.webp', '.svg', '.ico'];
    const isImage = imageExts.includes(ext);
    
    return {
      name,
      ext,
      isImage,
      size: stats.size,
      sizeFormatted: formatFileSize(stats.size),
      isDirectory: stats.isDirectory(),
    };
  } catch (error) {
    return {
      name: path.basename(filePath),
      ext: path.extname(filePath).toLowerCase(),
      isImage: false,
      size: 0,
      sizeFormatted: '0 B',
      isDirectory: false,
      error: true,
    };
  }
}

// 生成内容哈希用于去重
function generateHash(content) {
  if (content.type === 'image') {
    return 'img_' + content.data?.substring(0, 50);
  }
  if (content.type === 'file') {
    return 'file_' + content.files?.map(f => f.path).join('|');
  }
  return 'text_' + content.text?.substring(0, 100);
}

// 读取系统剪贴板中的文件（Windows/Mac/Linux）
function readClipboardFiles() {
  const formats = clipboard.availableFormats();
  
  // Windows: FileNameW 或 FileName 格式
  if (formats.includes('FileNameW') || formats.includes('FileName')) {
    try {
      // 尝试读取文件路径
      const buffer = clipboard.readBuffer('FileNameW') || clipboard.readBuffer('FileName');
      if (buffer) {
        // Windows 文件路径以 null 结尾的 Unicode 字符串
        const filePath = buffer.toString('ucs2').replace(/\0/g, '').trim();
        if (filePath && fs.existsSync(filePath)) {
          return [filePath];
        }
      }
    } catch (e) {
      console.log('读取 FileNameW 失败:', e.message);
    }
  }
  
  // Mac: NSFilenamesPboardType 或 public.file-url
  if (formats.includes('NSFilenamesPboardType') || formats.includes('public.file-url')) {
    try {
      // 尝试读取 file-url
      const fileUrl = clipboard.read('public.file-url');
      if (fileUrl) {
        const match = fileUrl.match(/file:\/\/(.+)/);
        if (match) {
          const filePath = decodeURIComponent(match[1]);
          if (fs.existsSync(filePath)) {
            return [filePath];
          }
        }
      }
    } catch (e) {
      console.log('读取 public.file-url 失败:', e.message);
    }
  }
  
  // 通用方法：检查 text/uri-list
  if (formats.includes('text/uri-list')) {
    try {
      const uriList = clipboard.read('text/uri-list');
      if (uriList) {
        const files = uriList
          .split('\n')
          .map(line => line.trim())
          .filter(line => line.startsWith('file://'))
          .map(uri => {
            try {
              return decodeURIComponent(uri.replace('file://', ''));
            } catch (e) {
              return uri.replace('file://', '');
            }
          })
          .filter(filePath => fs.existsSync(filePath));
        if (files.length > 0) return files;
      }
    } catch (e) {
      console.log('读取 text/uri-list 失败:', e.message);
    }
  }
  
  return null;
}

// 读取剪贴板内容
function readClipboard() {
  const formats = clipboard.availableFormats();
  console.log('可用格式:', formats);
  
  // 1. 优先检查是否有系统文件复制
  const filePaths = readClipboardFiles();
  if (filePaths && filePaths.length > 0) {
    const files = filePaths.map(filePath => {
      const info = getFileInfo(filePath);
      let thumbnail = null;
      
      // 为图片生成缩略图
      if (info.isImage && !info.error) {
        try {
          const image = nativeImage.createFromPath(filePath);
          if (!image.isEmpty()) {
            thumbnail = image.resize({ width: 200 }).toDataURL();
          }
        } catch (e) {}
      }
      
      return {
        path: filePath,
        name: info.name,
        ext: info.ext,
        isImage: info.isImage,
        size: info.size,
        sizeFormatted: info.sizeFormatted,
        isDirectory: info.isDirectory,
        thumbnail,
      };
    });
    
    return {
      type: 'file',
      files: files,
      text: files.map(f => f.path).join('\n'),
      timestamp: Date.now(),
      id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
    };
  }
  
  // 2. 检查是否有图片数据
  if (formats.includes('image/png') || formats.includes('image/jpeg') || formats.includes('image/bmp')) {
    const image = clipboard.readImage();
    if (!image.isEmpty()) {
      return {
        type: 'image',
        data: image.toDataURL(),
        thumbnail: image.resize({ width: 200 }).toDataURL(),
        timestamp: Date.now(),
        id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
      };
    }
  }
  
  // 3. 读取文本
  const text = clipboard.readText();
  if (text && text.trim()) {
    return {
      type: 'text',
      text: text,
      timestamp: Date.now(),
      id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
    };
  }
  
  // 4. 读取 HTML
  const html = clipboard.readHTML();
  if (html && html.trim()) {
    return {
      type: 'text',
      text: html,
      isHtml: true,
      timestamp: Date.now(),
      id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
    };
  }
  
  return null;
}

// 添加历史记录
function addHistoryItem(item) {
  const hash = generateHash(item);
  
  // 检查是否与最后一条记录相同
  if (hash === lastClipboardHash) {
    return;
  }
  lastClipboardHash = hash;
  
  // 添加到历史记录
  clipboardHistory.unshift(item);
  
  // 限制历史记录数量
  if (clipboardHistory.length > MAX_HISTORY_ITEMS) {
    clipboardHistory = clipboardHistory.slice(0, MAX_HISTORY_ITEMS);
  }
  
  // 保存到文件
  saveHistory();
  
  // 通知渲染进程更新
  if (mainWindow && isWindowVisible) {
    mainWindow.webContents.send('clipboard-history', clipboardHistory);
  }
  
  // 通知有新内容
  if (mainWindow) {
    mainWindow.webContents.send('new-clipboard-item', item);
  }
}

// 监听剪贴板变化
function startClipboardWatcher() {
  setInterval(() => {
    const content = readClipboard();
    if (!content) return;
    
    addHistoryItem(content);
  }, 500);
}

// 注册全局快捷键
function registerGlobalShortcuts() {
  const ret = globalShortcut.register('CommandOrControl+Shift+V', () => {
    toggleWindow();
  });
  
  if (!ret) {
    console.log('全局快捷键注册失败');
  }
}

// 切换窗口显示/隐藏
function toggleWindow() {
  if (!mainWindow) return;
  
  if (isWindowVisible) {
    mainWindow.hide();
    isWindowVisible = false;
  } else {
    mainWindow.show();
    mainWindow.focus();
    isWindowVisible = true;
    mainWindow.webContents.send('clipboard-history', clipboardHistory);
  }
}

// IPC 处理程序

// 获取剪贴板历史
ipcMain.handle('get-clipboard-history', () => {
  return clipboardHistory;
});

// 复制内容到剪贴板
ipcMain.handle('copy-to-clipboard', async (event, item) => {
  try {
    if (item.type === 'image' && item.data) {
      const image = nativeImage.createFromDataURL(item.data);
      clipboard.writeImage(image);
    } else if (item.type === 'file' && item.files) {
      // 原生文件剪贴板写入
      const filePaths = item.files.map(f => f.path);
      
      // 方法1: 使用 writeBuffer 写入文件描述符 (Mac/Linux)
      if (process.platform === 'darwin') {
        // Mac: 使用 NSFilenamesPboardType 格式
        const { exec } = require('child_process');
        const script = `
          tell application "Finder"
            set the clipboard to (${filePaths.map(p => `POSIX file "${p}"`).join(', ')})
          end tell
        `;
        exec(`osascript -e '${script}'`, (err) => {
          if (err) {
            // 回退到文本路径
            clipboard.writeText(filePaths.join('\n'));
          }
        });
      } else if (process.platform === 'win32') {
        // Windows: 使用 PowerShell 设置文件剪贴板
        const { exec } = require('child_process');
        const psScript = `
          Add-Type -AssemblyName System.Windows.Forms;
          $files = @(${filePaths.map(p => `"${p}"`).join(',')});
          $data = New-Object System.Collections.Specialized.StringCollection;
          $files | ForEach-Object { $data.Add($_) | Out-Null };
          [System.Windows.Forms.Clipboard]::SetFileDropList($data);
        `;
        exec(`powershell -command "${psScript}"`, (err) => {
          if (err) {
            clipboard.writeText(filePaths.join('\n'));
          }
        });
      } else {
        // Linux: 使用 xclip 或 wl-copy
        clipboard.writeText(filePaths.join('\n'));
      }
    } else if (item.type === 'text' && item.text) {
      clipboard.writeText(item.text);
    }
    return { success: true };
  } catch (error) {
    console.error('复制失败:', error);
    return { success: false, error: error.message };
  }
});

// 删除历史记录项
ipcMain.handle('delete-history-item', (event, id) => {
  clipboardHistory = clipboardHistory.filter(item => item.id !== id);
  saveHistory();
  return { success: true };
});

// 清空历史记录
ipcMain.handle('clear-history', () => {
  clipboardHistory = [];
  saveHistory();
  return { success: true };
});

// 隐藏窗口
ipcMain.handle('hide-window', () => {
  if (mainWindow) {
    mainWindow.hide();
    isWindowVisible = false;
  }
  return { success: true };
});

// 在资源管理器/Finder 中打开文件
ipcMain.handle('open-in-folder', (event, filePath) => {
  try {
    const { shell } = require('electron');
    shell.showItemInFolder(filePath);
    return { success: true };
  } catch (error) {
    console.error('打开文件夹失败:', error);
    return { success: false, error: error.message };
  }
});

// 应用就绪
app.whenReady().then(() => {
  loadHistory();
  createWindow();
  startClipboardWatcher();
  registerGlobalShortcuts();
  
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

// 应用退出前清理
app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  saveHistory();
});

// 所有窗口关闭时
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// 防止应用退出
app.on('before-quit', () => {
  app.isQuiting = true;
});
