import React from 'react';

interface P3rSectionHeaderProps {
  index: string;
  category: string;
  title: string;
  subtitle?: string;
  rightSlot?: React.ReactNode;
}

export const P3rSectionHeader: React.FC<P3rSectionHeaderProps> = ({
  index,
  category,
  title,
  subtitle,
  rightSlot,
}) => {
  return (
    <header className="p3r-section-header">
      <div className="min-w-0">
        <div className="p3r-section-kicker">
          <span>{index}</span>
          <span className="opacity-50">//</span>
          <span>{category}</span>
        </div>
        <h2 className="p3r-section-title">{title}</h2>
        {subtitle && <p className="p3r-section-subtitle">{subtitle}</p>}
      </div>

      {rightSlot && <div className="p3r-stat-strip">{rightSlot}</div>}
    </header>
  );
};
