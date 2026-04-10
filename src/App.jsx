import { useState, useEffect } from 'react';

function App() {
  const [history, setHistory] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeFilter, setActiveFilter] = useState('all');

  useEffect(() => {
    loadHistory();
    
    window.electronAPI.onClipboardUpdate((updatedHistory) => {
      setHistory(updatedHistory);
    });
  }, []);

  const loadHistory = async () => {
    const data = await window.electronAPI.getHistory();
    setHistory(data);
  };

  const handleCopy = async (item) => {
    await window.electronAPI.copyToClipboard(item);
  };

  const handleDelete = async (e, id) => {
    e.stopPropagation();
    const updatedHistory = await window.electronAPI.deleteItem(id);
    setHistory(updatedHistory);
  };

  const handleClear = async () => {
    const updatedHistory = await window.electronAPI.clearHistory();
    setHistory(updatedHistory);
  };

  const handleClose = () => {
    window.electronAPI.hideWindow();
  };

  const formatTimestamp = (timestamp) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diff = now - date;
    
    if (diff < 60000) {
      return '刚刚';
    } else if (diff < 3600000) {
      return `${Math.floor(diff / 60000)} 分钟前`;
    } else if (diff < 86400000) {
      return `${Math.floor(diff / 3600000)} 小时前`;
    } else {
      return date.toLocaleDateString('zh-CN');
    }
  };

  const getTypeLabel = (type) => {
    const labels = { text: '文本', image: '图片', file: '文件' };
    return labels[type] || type;
  };

  const filters = ['all', 'text', 'image', 'file'];

  const filteredHistory = history.filter(item => {
    const matchesFilter = activeFilter === 'all' || item.type === activeFilter;
    const matchesSearch = item.type === 'text' 
      ? item.content.toLowerCase().includes(searchTerm.toLowerCase())
      : item.type === 'file'
      ? item.content.some(path => path.toLowerCase().includes(searchTerm.toLowerCase()))
      : searchTerm === '';
    return matchesFilter && matchesSearch;
  });

  const renderContent = (item) => {
    if (item.type === 'text') {
      return <div className="text-content">{item.content}</div>;
    } else if (item.type === 'image') {
      return (
        <div className="image-content">
          <img src={item.content} alt="剪贴板图片" />
        </div>
      );
    } else if (item.type === 'file') {
      return (
        <div className="file-content">
          {item.content.map((path, index) => (
            <div key={index} className="file-item">
              <span className="file-icon">📄</span>
              <span>{path.split(/[\\/]/).pop()}</span>
            </div>
          ))}
        </div>
      );
    }
  };

  return (
    <div className="app">
      <div className="header">
        <div className="title-bar">
          <h1>📋 剪贴板历史</h1>
          <button className="close-btn" onClick={handleClose}>✕</button>
        </div>
        
        <div className="search-bar">
          <input
            type="text"
            placeholder="搜索剪贴板内容..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>

        <div className="filters">
          {filters.map(filter => (
            <button
              key={filter}
              className={`filter-btn ${activeFilter === filter ? 'active' : ''}`}
              onClick={() => setActiveFilter(filter)}
            >
              {filter === 'all' ? '全部' : getTypeLabel(filter)}
            </button>
          ))}
        </div>
      </div>

      <div className="content">
        {filteredHistory.length === 0 ? (
          <div className="empty-state">
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
            </svg>
            <p>暂无剪贴板记录</p>
            <p style={{ fontSize: '12px', marginTop: '8px' }}>开始复制内容就会显示在这里</p>
          </div>
        ) : (
          <div className="history-list">
            {filteredHistory.map(item => (
              <div
                key={item.id}
                className="history-item"
                onClick={() => handleCopy(item)}
              >
                <div className="history-item-header">
                  <span className={`type-badge ${item.type}`}>{getTypeLabel(item.type)}</span>
                  <span className="timestamp">{formatTimestamp(item.timestamp)}</span>
                </div>
                <button className="delete-btn" onClick={(e) => handleDelete(e, item.id)}>✕</button>
                <div className="item-content">
                  {renderContent(item)}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="footer">
        <span className="hint">按 Ctrl+Shift+V 呼出 | 点击条目重新复制</span>
        <button className="clear-btn" onClick={handleClear}>清空历史</button>
      </div>
    </div>
  );
}

export default App;
