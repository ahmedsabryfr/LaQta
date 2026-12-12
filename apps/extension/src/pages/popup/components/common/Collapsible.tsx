import { useState, type ReactNode } from 'react';
import { Icon } from '@iconify/react/offline';

interface CollapsibleProps {
  title: string;
  badge?: string;
  defaultOpen?: boolean;
  children: ReactNode;
}

export default function Collapsible({
  title,
  badge,
  defaultOpen = false,
  children,
}: CollapsibleProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  return (
    <div className="collapsible">
      <button
        type="button"
        className="collapsible-header w-full"
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
      >
        <div className="flex items-center">
          <span className="collapsible-header-text">{title}</span>
          {badge && <span className="collapsible-badge">({badge})</span>}
        </div>
        <Icon
          icon="mdi:chevron-down"
          className={`collapsible-chevron ${isOpen ? 'collapsible-chevron-open' : ''}`}
        />
      </button>
      {isOpen && <div className="collapsible-content">{children}</div>}
    </div>
  );
}
