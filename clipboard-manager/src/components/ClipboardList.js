import React from 'react';
import ClipboardItem from './ClipboardItem';

function ClipboardList({ items, onCopy, onDelete }) {
  return (
    <div className="clipboard-list">
      {items.map((item, index) => (
        <ClipboardItem
          key={item.id}
          item={item}
          index={index}
          onCopy={() => onCopy(item)}
          onDelete={() => onDelete(item.id)}
        />
      ))}
    </div>
  );
}

export default ClipboardList;
