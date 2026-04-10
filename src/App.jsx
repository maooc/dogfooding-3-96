import React, { useState, useEffect, useRef } from 'react';

const TYPE_FILTERS = [
  { value: 'all', label: '全部' },
  { value: 'text', label: '纯文本' },
  { value: 'image', label: '图片' },
  { value: 'file', label: '文件' }
];

function formatTimestamp(isoString) {
  const date = new Date(isoString);
  const now = new Date();
  const diff = now - date;
  
  if (diff < 60000) {
    return '刚刚';
  } else if (diff < 3600000) {
    return `${Math.floor(diff / 60000)} 分钟前`;
  } else if (diff < 86400000) {
    return `${Math.floor(diff / 3600000)} 小时前`;
  } else {
    return date.toLocaleDateString('zh-CN', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }
}

function HistoryItem({ item, onCopy, onDelete }) {
  const [showImage, setShowImage] = useState(false);
  const [showFilePaths, setShowFilePaths] = useState(false);
  
  const handleClick = () => {
    onCopy(item);
  };
  
  const handleDelete = (e) => {
    e.stopPropagation();
    onDelete(item.id);
  };
  
  const renderPreview = () => {
    switch (item.type) {
      case 'text':
        return (
          <div className="preview-text">
            {item.preview}
          </div>
        );
      case 'image':
        return (
          <div className="preview-image">
            <img 
              src={item.content} 
              alt="剪贴板图片" 
              onClick={(e) => {
                e.stopPropagation();
                setShowImage(!showImage);
              }}
            />
            {showImage && (
              <div className="image-modal" onClick={() => setShowImage(false)}>
                <img src={item.content} alt="预览" />
              </div>
            )}
          </div>
        );
      case 'file':
        const fileCount = item.filePaths ? item.filePaths.length : 0;
        return (
          <div className="preview-file">
            <span className="file-icon">📁</span>
            <div className="file-info">
              <span className="file-name">{item.preview}</span>
              {fileCount > 1 && (
                <span className="file-count">{fileCount} 个文件</span>
              )}
            </div>
            {item.filePaths && item.filePaths.length > 0 && (
              <button 
                className="show-paths-btn" 
                onClick={(e) => {
                  e.stopPropagation();
                  setShowFilePaths(!showFilePaths);
                }}
                title="显示完整路径"
              >
                {showFilePaths ? '▲' : '▼'}
              </button>
            )}
            {showFilePaths && item.filePaths && (
              <div className="file-paths-list" onClick={(e) => e.stopPropagation()}>
                {item.filePaths.map((filePath, idx) => (
                  <div key={idx} className="file-path-item" title={filePath}>
                    <span className="file-path-name">{filePath.split('/').pop().split('\\').pop()}</span>
                    <span className="file-path-full">{filePath}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      default:
        return <div className="preview-unknown">未知类型</div>;
    }
  };
  
  return (
    <div className="history-item" onClick={handleClick}>
      <div className="item-type-badge" data-type={item.type}>
        {item.type === 'text' && '文本'}
        {item.type === 'image' && '图片'}
        {item.type === 'file' && '文件'}
      </div>
      <div className="item-content">
        {renderPreview()}
      </div>
      <div className="item-footer">
        <span className="item-time">{formatTimestamp(item.timestamp)}</span>
        <button className="delete-btn" onClick={handleDelete} title="删除">
          ✕
        </button>
      </div>
    </div>
  );
}

function App() {
  const [history, setHistory] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const searchInputRef = useRef(null);
  
  useEffect(() => {
    loadHistory();
    
    window.electronAPI.onClipboardUpdated((updatedHistory) => {
      setHistory(updatedHistory);
    });
    
    return () => {
      window.electronAPI.removeClipboardUpdatedListener();
    };
  }, []);
  
  const loadHistory = async () => {
    try {
      const data = await window.electronAPI.getClipboardHistory();
      setHistory(data);
    } catch (error) {
      console.error('Failed to load history:', error);
    } finally {
      setLoading(false);
    }
  };
  
  const handleCopy = async (item) => {
    try {
      await window.electronAPI.copyToClipboard(item);
      await window.electronAPI.hideWindow();
    } catch (error) {
      console.error('Failed to copy:', error);
    }
  };
  
  const handleDelete = async (id) => {
    try {
      const updatedHistory = await window.electronAPI.deleteHistoryItem(id);
      setHistory(updatedHistory);
    } catch (error) {
      console.error('Failed to delete:', error);
    }
  };
  
  const handleClearHistory = async () => {
    if (window.confirm('确定要清空所有历史记录吗？')) {
      try {
        await window.electronAPI.clearHistory();
        setHistory([]);
      } catch (error) {
        console.error('Failed to clear history:', error);
      }
    }
  };
  
  const filteredHistory = history.filter(item => {
    const matchesType = typeFilter === 'all' || item.type === typeFilter;
    
    if (!matchesType) return false;
    if (searchTerm === '') return true;
    
    const term = searchTerm.toLowerCase();
    
    if (item.type === 'text') {
      return item.content && item.content.toLowerCase().includes(term);
    }
    
    if (item.type === 'file') {
      if (item.preview && item.preview.toLowerCase().includes(term)) {
        return true;
      }
      if (item.filePaths && Array.isArray(item.filePaths)) {
        return item.filePaths.some(filePath => {
          if (filePath.toLowerCase().includes(term)) {
            return true;
          }
          const fileName = filePath.split('/').pop().split('\\').pop();
          return fileName.toLowerCase().includes(term);
        });
      }
      return false;
    }
    
    if (item.type === 'image') {
      return item.preview && item.preview.toLowerCase().includes(term);
    }
    
    return false;
  });
  
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        window.electronAPI.hideWindow();
      }
      if ((e.metaKey || e.ctrlKey) && e.key === 'f') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);
  
  return (
    <div className="app">
      <header className="header">
        <h1>剪贴板历史</h1>
        <div className="header-actions">
          <span className="shortcut-hint">Ctrl+Shift+V 呼出</span>
          <button className="clear-btn" onClick={handleClearHistory}>
            清空历史
          </button>
        </div>
      </header>
      
      <div className="toolbar">
        <div className="search-box">
          <input
            ref={searchInputRef}
            type="text"
            placeholder="搜索剪贴板历史... (Ctrl+F)"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          {searchTerm && (
            <button className="clear-search" onClick={() => setSearchTerm('')}>
              ✕
            </button>
          )}
        </div>
        
        <div className="filter-tabs">
          {TYPE_FILTERS.map(filter => (
            <button
              key={filter.value}
              className={`filter-tab ${typeFilter === filter.value ? 'active' : ''}`}
              onClick={() => setTypeFilter(filter.value)}
            >
              {filter.label}
            </button>
          ))}
        </div>
      </div>
      
      <main className="history-list">
        {loading ? (
          <div className="loading">加载中...</div>
        ) : filteredHistory.length === 0 ? (
          <div className="empty-state">
            {history.length === 0 ? (
              <>
                <div className="empty-icon">📋</div>
                <p>暂无剪贴板历史</p>
                <p className="hint">复制内容后会自动记录到这里</p>
              </>
            ) : (
              <>
                <div className="empty-icon">🔍</div>
                <p>没有找到匹配的记录</p>
              </>
            )}
          </div>
        ) : (
          filteredHistory.map(item => (
            <HistoryItem
              key={item.id}
              item={item}
              onCopy={handleCopy}
              onDelete={handleDelete}
            />
          ))
        )}
      </main>
      
      <footer className="footer">
        <span>共 {history.length} 条记录</span>
        <span>点击条目即可复制</span>
      </footer>
    </div>
  );
}

export default App;
