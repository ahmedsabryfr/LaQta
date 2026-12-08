import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '@iconify/react/offline';

// Info tooltip rendered via React Portal to <body> so it can escape overflow/clip
// Usage: <InfoTooltip>Tooltip content</InfoTooltip>
const InfoTooltip = ({
  children,
  className = '',
  menuRef,
}: {
  children: React.ReactNode;
  className?: string;
  placement?: string;
  offset?: number;
  menuRef?: React.RefObject<HTMLElement | null>;
}) => {
  const [open, setOpen] = useState(false);

  const currentElementRef = useRef<HTMLDivElement | null>(null);
  const dimensions = menuRef?.current?.getBoundingClientRect();
  const currentElementDimensions = currentElementRef?.current?.getBoundingClientRect();

  const tooltipNode = open
    ? createPortal(
        <div
          ref={currentElementRef}
          role="tooltip"
          style={{
            position: 'fixed',
            top: (dimensions?.bottom ?? 0) / 2 - (currentElementDimensions?.height ?? 0) / 2 || 100,
            left: '5%',
            zIndex: 9999,
            pointerEvents: 'none',
          }}
          className=" rounded-md w-3/7 min-h-24 bg-slate-300 text-slate-800 dark:bg-slate-300 px-2 py-1 text-xs shadow-lg opacity-100"
        >
          {children}
        </div>,
        document.body
      )
    : null;

  return (
    <span
      className={`relative inline-flex items-center ${className}`}
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      aria-haspopup="true"
    >
      <span className="text-slate-400 dark:text-slate-300 hover:text-slate-600 dark:hover:text-slate-100 transition-colors duration-150">
        <Icon icon="line-md:alert-circle-loop" width="1.7em" height="1.7em" />
      </span>
      {tooltipNode}
    </span>
  );
};

export default InfoTooltip;
