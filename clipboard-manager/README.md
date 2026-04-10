# 剪贴板历史管理器

一个基于 Electron + React 的跨平台剪贴板历史管理工具，自动记录你的复制历史，支持文字、图片和文件路径。

## 功能特性

- **自动监听剪贴板**：后台运行，自动记录所有复制的内容
- **多类型支持**：
  - 纯文本内容
  - 剪贴板图片（截图、复制图片等）
  - 文件/文件夹路径（支持 Windows/Mac/Linux 路径格式）
- **文件类型智能识别**：
  - 自动识别文件扩展名
  - 图片文件显示缩略图
  - 显示文件大小
  - 不同类型显示不同图标
- **智能筛选**：按内容类型快速筛选（全部/文本/图片/文件）
- **关键字搜索**：快速搜索剪贴板历史（支持文件名、路径、文本内容）
- **一键复制**：点击历史记录即可重新复制到剪贴板
- **打开文件位置**：文件类型支持在资源管理器/Finder 中打开
- **历史持久化**：记录保存在本地，重启应用不丢失
- **全局快捷键**：Ctrl+Shift+V (Mac: Cmd+Shift+V) 快速呼出
- **安全设计**：使用 contextIsolation 和 preload 脚本，符合 Electron 安全最佳实践

## 项目结构

```
clipboard-manager/
├── main.js              # Electron 主进程
├── preload.js           # 预加载脚本（安全 IPC 通信）
├── package.json         # 项目配置
├── webpack.config.js    # Webpack 配置
├── .babelrc            # Babel 转译配置
├── README.md           # 使用说明
├── src/
│   ├── index.js        # React 入口
│   ├── App.js          # 主应用逻辑
│   ├── styles.css      # 完整样式
│   └── components/     # UI 组件
│       ├── Header.js
│       ├── SearchBar.js
│       ├── FilterTabs.js
│       ├── ClipboardList.js
│       ├── ClipboardItem.js
│       └── EmptyState.js
├── public/
│   └── index.html      # HTML 模板
└── build/              # 构建输出目录
```

## 安装和运行

### 开发模式

```bash
# 安装依赖
npm install

# 构建前端
npm run build

# 启动应用
npm start
```

### 生产构建

```bash
# 构建前端
npm run build

# 打包应用
npm run dist

# 仅 Windows
npm run dist:win

# 仅 Mac
npm run dist:mac
```

打包后的应用位于 `dist` 目录。

## 使用说明

1. **启动应用**：运行 `npm start` 或双击打包后的应用
2. **呼出窗口**：按 `Ctrl+Shift+V` (Mac: `Cmd+Shift+V`)
3. **复制内容**：
   - 文本/图片：点击记录即可复制
   - 文件：点击复制文件路径
4. **打开文件位置**：文件类型记录点击"打开位置"按钮
5. **搜索内容**：在搜索框输入关键词（支持文件名、路径、文本）
6. **筛选类型**：点击标签筛选文本/图片/文件
7. **删除记录**：点击记录右侧的删除按钮
8. **清空历史**：点击右上角垃圾桶图标

## 文件路径支持

应用支持多种文件路径格式：
- **Windows**: `C:\Users\Name\file.txt`, `\\server\share\file.txt`
- **Mac/Linux**: `/Users/name/file.txt`, `/home/user/file.txt`
- **file:// 协议**: `file:///Users/name/file.txt`

复制文件路径后，应用会自动：
- 识别文件类型和扩展名
- 获取文件大小
- 为图片文件生成缩略图
- 显示对应的文件图标

## 数据存储

历史记录保存在用户目录下的 `.clipboard-manager/history.json` 文件中：
- **Windows**: `%USERPROFILE%\.clipboard-manager\history.json`
- **Mac**: `~/.clipboard-manager/history.json`
- **Linux**: `~/.clipboard-manager/history.json`

最大保存 100 条记录，超过会自动清理旧记录。

## 技术栈

- **Electron**: 跨平台桌面应用框架
- **React**: 用户界面库
- **Webpack**: 模块打包工具
- **Babel**: JavaScript 编译器
- **electron-builder**: 应用打包工具

## 安全特性

- ✅ `contextIsolation: true` - 启用上下文隔离
- ✅ `nodeIntegration: false` - 禁用 Node.js 集成
- ✅ Preload 脚本 - 安全的 IPC 通信
- ✅ CSP 内容安全策略

## 系统要求

- Windows 10/11
- macOS 10.14+
- Linux (部分发行版)

## 许可证

MIT License
