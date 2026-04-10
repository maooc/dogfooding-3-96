import React from 'react';

function EmptyState({ hasSearch, hasFilter }) {
  const getMessage = () => {
    if (hasSearch) {
      return {
        title: '未找到匹配内容',
        description: '尝试使用其他关键词搜索',
        icon: '🔍',
      };
    }
    if (hasFilter) {
      return {
        title: '该类型暂无记录',
        description: '复制一些内容后会自动显示在这里',
        icon: '📋',
      };
    }
    return {
      title: '剪贴板为空',
      description: '复制文字、图片或文件，它们将自动出现在这里',
      icon: '📋',
    };
  };

  const message = getMessage();

  return (
    <div className="empty-state">
      <div className="empty-icon">{message.icon}</div>
      <h3 className="empty-title">{message.title}</h3>
      <p className="empty-description">{message.description}</p>
    </div>
  );
}

export default EmptyState;
