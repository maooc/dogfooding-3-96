import React from 'react';

const filters = [
  { id: 'all', label: '全部', icon: '☰' },
  { id: 'text', label: '文本', icon: 'T' },
  { id: 'image', label: '图片', icon: '🖼' },
  { id: 'file', label: '文件', icon: '📄' },
];

function FilterTabs({ activeFilter, onFilterChange }) {
  return (
    <div className="filter-tabs">
      {filters.map((filter) => (
        <button
          key={filter.id}
          className={`filter-tab ${activeFilter === filter.id ? 'active' : ''}`}
          onClick={() => onFilterChange(filter.id)}
        >
          <span className="filter-icon">{filter.icon}</span>
          <span className="filter-label">{filter.label}</span>
        </button>
      ))}
    </div>
  );
}

export default FilterTabs;
