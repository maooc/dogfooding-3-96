import React, { useState } from 'react';

function formatTime(timestamp) {
  const date = new Date(timestamp);
  const now = new Date();
  const diff = now - date;

  if (diff < 60000) return '刚刚';
  if (diff < 3600000) return `${Math.floor(diff / 60000)} 分钟前`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)} 小时前`;
  if (diff < 604800000) return `${Math.floor(diff / 86400000)} 天前`;

  return date.toLocaleString('zh-CN', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function truncateText(text, maxLength = 150) {
  if (!text) return '';
  if (text.length <= maxLength) return text;
  return text.substring(0, maxLength) + '...';
}

// 获取文件图标
function getFileIcon(ext, isDirectory) {
  if (isDirectory) return '📁';

  const iconMap = {
    '.png': '🖼️', '.jpg': '🖼️', '.jpeg': '🖼️', '.gif': '🖼️', '.bmp': '🖼️', '.webp': '🖼️', '.svg': '🎨', '.ico': '🎨',
    '.pdf': '📄', '.doc': '📝', '.docx': '📝', '.xls': '📊', '.xlsx': '📊', '.ppt': '📽️', '.pptx': '📽️',
    '.txt': '📃', '.md': '📃', '.js': '💻', '.ts': '💻', '.jsx': '💻', '.tsx': '💻', '.py': '🐍',
    '.java': '☕', '.cpp': '⚙️', '.c': '⚙️', '.h': '⚙️', '.json': '📋', '.xml': '📋',
    '.html': '🌐', '.htm': '🌐', '.css': '🎨', '.scss': '🎨', '.less': '🎨',
    '.zip': '📦', '.rar': '📦', '.7z': '📦', '.tar': '📦', '.gz': '📦',
    '.mp3': '🎵', '.wav': '🎵', '.mp4': '🎬', '.avi': '🎬', '.mov': '🎬', '.mkv': '🎬',
    '.exe': '⚡', '.dmg': '🍎', '.pkg': '📦', '.deb': '📦', '.rpm': '📦',
  };

  return iconMap[ext] || '📄';
}

function ClipboardItem({ item, index, onCopy, onDelete }) {
  const [copied, setCopied] = useState(false);
  const [imageLoaded, setImageLoaded] = useState({});
  const [imageError, setImageError] = useState({});

  const handleCopy = async () => {
    await onCopy();
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleOpenInFolder = async (e, filePath) => {
    e.stopPropagation();
    if (filePath) {
      await window.electronAPI.openInFolder(filePath);
    }
  };

  const getTypeIcon = () => {
    switch (item.type) {
      case 'image': return '🖼️';
      case 'file': return '📎';
      default: return 'T';
    }
  };

  const getTypeLabel = () => {
    switch (item.type) {
      case 'image': return '图片';
      case 'file': 
        const count = item.files?.length || 0;
        return count > 1 ? `${count} 个文件` : (item.files?.[0]?.isDirectory ? '文件夹' : '文件');
      default: return '文本';
    }
  };

  const renderFileItem = (file, fileIndex) => {
    const loaded = imageLoaded[fileIndex];
    const error = imageError[fileIndex];

    return (
      <div key={fileIndex} className="file-item">
        <div className="file-icon-large">
          {file.thumbnail ? (
            <>
              {!loaded && !error && <div className="image-loading">加载中...</div>}
              {error ? (
                <span className="file-emoji">{getFileIcon(file.ext, file.isDirectory)}</span>
              ) : (
                <img 
                  src={file.thumbnail} 
                  alt={file.name}
                  className="file-thumbnail"
                  onLoad={() => setImageLoaded(prev => ({ ...prev, [fileIndex]: true }))}
                  onError={() => setImageError(prev => ({ ...prev, [fileIndex]: true }))}
                  style={{ display: loaded ? 'block' : 'none' }}
                />
              )}
            </>
          ) : (
            <span className="file-emoji">{getFileIcon(file.ext, file.isDirectory)}</span>
          )}
        </div>
        <div className="file-info">
          <div className="file-name" title={file.name}>{file.name}</div>
          <div className="file-meta">
            <span className="file-ext">{file.ext || (file.isDirectory ? '文件夹' : '未知类型')}</span>
            {!file.isDirectory && file.sizeFormatted && (
              <span className="file-size">{file.sizeFormatted}</span>
            )}
          </div>
          <div className="file-path" title={file.path}>{truncateText(file.path, 60)}</div>
        </div>
        {item.files?.length > 1 && (
          <button 
            className="btn-file-action"
            onClick={(e) => handleOpenInFolder(e, file.path)}
            title="在文件夹中显示"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path>
            </svg>
          </button>
        )}
      </div>
    );
  };

  const renderContent = () => {
    if (item.type === 'image') {
      const loaded = imageLoaded['main'];
      const error = imageError['main'];
      
      return (
        <div className="image-preview">
          {!loaded && !error && <div className="image-loading">加载中...</div>}
          {error ? (
            <div className="image-error">图片加载失败</div>
          ) : (
            <img
              src={item.thumbnail || item.data}
              alt="剪贴板图片"
              onLoad={() => setImageLoaded(prev => ({ ...prev, 'main': true }))}
              onError={() => setImageError(prev => ({ ...prev, 'main': true }))}
              style={{ display: loaded ? 'block' : 'none' }}
            />
          )}
        </div>
      );
    }

    if (item.type === 'file') {
      const files = item.files || [];
      
      if (files.length === 0) {
        return <div className="text-preview text-gray">无文件信息</div>;
      }

      if (files.length === 1) {
        return (
          <div className="file-preview single">
            {renderFileItem(files[0], 0)}
          </div>
        );
      }

      // 多文件显示
      return (
        <div className="file-preview multiple">
          <div className="files-list">
            {files.slice(0, 3).map((file, idx) => renderFileItem(file, idx))}
            {files.length > 3 && (
              <div className="more-files">+{files.length - 3} 个文件</div>
            )}
          </div>
        </div>
      );
    }

    return <div className="text-preview">{truncateText(item.text)}</div>;
  };

  const firstFile = item.files?.[0];

  return (
    <div className="clipboard-item" style={{ animationDelay: `${index * 0.03}s` }}>
      <div className="item-content" onClick={handleCopy}>
        <div className="item-header">
          <span className="item-type">
            <span className="type-icon">{getTypeIcon()}</span>
            <span className="type-label">{getTypeLabel()}</span>
          </span>
          <span className="item-time">{formatTime(item.timestamp)}</span>
        </div>

        <div className="item-body">
          {renderContent()}
        </div>
      </div>

      <div className="item-actions">
        <button
          className={`btn-action btn-copy ${copied ? 'copied' : ''}`}
          onClick={handleCopy}
          title={item.type === 'file' ? '复制文件到剪贴板' : '复制'}
        >
          {copied ? (
            <>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polyline points="20 6 9 17 4 12"></polyline>
              </svg>
              <span>已复制</span>
            </>
          ) : (
            <>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
              </svg>
              <span>{item.type === 'file' ? '复制文件' : '复制'}</span>
            </>
          )}
        </button>

        {item.type === 'file' && firstFile && item.files?.length === 1 && (
          <button
            className="btn-action btn-open-folder"
            onClick={(e) => handleOpenInFolder(e, firstFile.path)}
            title="在文件夹中显示"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path>
            </svg>
            <span>打开位置</span>
          </button>
        )}

        <button
          className="btn-action btn-delete"
          onClick={onDelete}
          title="删除"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polyline points="3 6 5 6 21 6"></polyline>
            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
          </svg>
        </button>
      </div>
    </div>
  );
}

export default ClipboardItem;
