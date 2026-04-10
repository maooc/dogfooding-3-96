import React, { useState, useEffect, useCallback } from 'react';
import Header from './components/Header';
import SearchBar from './components/SearchBar';
import FilterTabs from './components/FilterTabs';
import ClipboardList from './components/ClipboardList';
import EmptyState from './components/EmptyState';

function App() {
  const [history, setHistory] = useState([]);
  const [filteredHistory, setFilteredHistory] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState('all');
  const [isLoading, setIsLoading] = useState(true);

  // 加载剪贴板历史
  useEffect(() => {
    const loadHistory = async () => {
      try {
        const data = await window.electronAPI.getClipboardHistory();
        setHistory(data);
        setFilteredHistory(data);
      } catch (error) {
        console.error('加载历史记录失败:', error);
      } finally {
        setIsLoading(false);
      }
    };

    loadHistory();

    // 监听历史记录更新
    window.electronAPI.onClipboardHistory((newHistory) => {
      setHistory(newHistory);
    });

    // 监听新剪贴板项
    window.electronAPI.onNewClipboardItem((item) => {
      console.log('新剪贴板内容:', item);
    });

    return () => {
      window.electronAPI.removeAllListeners('clipboard-history');
      window.electronAPI.removeAllListeners('new-clipboard-item');
    };
  }, []);

  // 过滤和搜索
  useEffect(() => {
    let result = history;

    // 按类型筛选
    if (activeFilter !== 'all') {
      result = result.filter(item => item.type === activeFilter);
    }

    // 按关键字搜索
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      result = result.filter(item => {
        // 文本类型：搜索内容
        if (item.type === 'text' && item.text) {
          return item.text.toLowerCase().includes(query);
        }
        
        // 图片类型：搜索图片关键词
        if (item.type === 'image') {
          return '图片'.includes(query) || 'image'.includes(query);
        }
        
        // 文件类型：搜索文件名、路径、扩展名
        if (item.type === 'file' && item.files) {
          return item.files.some(file => {
            // 搜索文件名
            if (file.name && file.name.toLowerCase().includes(query)) {
              return true;
            }
            // 搜索文件路径
            if (file.path && file.path.toLowerCase().includes(query)) {
              return true;
            }
            // 搜索扩展名
            if (file.ext && file.ext.toLowerCase().includes(query)) {
              return true;
            }
            return false;
          });
        }
        
        return false;
      });
    }

    setFilteredHistory(result);
  }, [history, searchQuery, activeFilter]);

  // 处理复制
  const handleCopy = useCallback(async (item) => {
    try {
      const result = await window.electronAPI.copyToClipboard(item);
      if (result.success) {
        console.log('已复制到剪贴板');
      }
    } catch (error) {
      console.error('复制失败:', error);
    }
  }, []);

  // 处理删除
  const handleDelete = useCallback(async (id) => {
    try {
      await window.electronAPI.deleteHistoryItem(id);
      setHistory(prev => prev.filter(item => item.id !== id));
    } catch (error) {
      console.error('删除失败:', error);
    }
  }, []);

  // 清空历史
  const handleClearAll = useCallback(async () => {
    if (window.confirm('确定要清空所有历史记录吗？')) {
      try {
        await window.electronAPI.clearHistory();
        setHistory([]);
      } catch (error) {
        console.error('清空失败:', error);
      }
    }
  }, []);

  // 关闭窗口
  const handleClose = useCallback(() => {
    window.electronAPI.hideWindow();
  }, []);

  return (
    <div className="app">
      <Header onClose={handleClose} onClearAll={handleClearAll} />
      <SearchBar value={searchQuery} onChange={setSearchQuery} />
      <FilterTabs activeFilter={activeFilter} onFilterChange={setActiveFilter} />
      
      <div className="content">
        {isLoading ? (
          <div className="loading">加载中...</div>
        ) : filteredHistory.length === 0 ? (
          <EmptyState 
            hasSearch={!!searchQuery.trim()} 
            hasFilter={activeFilter !== 'all'}
          />
        ) : (
          <ClipboardList 
            items={filteredHistory}
            onCopy={handleCopy}
            onDelete={handleDelete}
          />
        )}
      </div>
      
      <div className="footer">
        <span className="shortcut-hint">按 Ctrl+Shift+V 快速呼出</span>
        <span className="count">{filteredHistory.length} 条记录</span>
      </div>
    </div>
  );
}

export default App;
