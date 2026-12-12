import React, { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';

interface HorizontalSubmenuBarProps {
  children: React.ReactNode;
  className?: string;
  navClassName?: string;
  ariaLabel?: string;
  collapsible?: boolean;
  defaultCollapsed?: boolean;
}

/**
 * Reusable submenu strip that shows all submenu items at once (flex-wrap, no horizontal clipping)
 * with a collapse/expand toggle so users can hide submenu strips anytime.
 */
export const HorizontalSubmenuBar: React.FC<HorizontalSubmenuBarProps> = ({
  children,
  className = '',
  navClassName = '',
  ariaLabel = 'Submenu navigasi',
  collapsible = true,
  defaultCollapsed = false,
}) => {
  const [isCollapsed, setIsCollapsed] = useState(defaultCollapsed);

  if (collapsible && isCollapsed) {
    return (
      <div className={`flex items-center min-w-0 max-w-full ${className}`}>
        <button
          type="button"
          onClick={() => setIsCollapsed(false)}
          aria-expanded={false}
          aria-label={`Buka ${ariaLabel}`}
          title={`Buka ${ariaLabel}`}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
        >
          <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          <span>{ariaLabel}</span>
          <span className="text-[11px] font-bold text-blue-600 ml-0.5">Buka</span>
        </button>
      </div>
    );
  }

  return (
    <div className={`flex items-start justify-between gap-2 min-w-0 max-w-full ${className}`}>
      <nav
        aria-label={ariaLabel}
        className={`flex flex-wrap items-center gap-1.5 min-w-0 flex-1 py-0.5 ${navClassName}`}
      >
        {children}
      </nav>

      {collapsible && (
        <button
          type="button"
          onClick={() => setIsCollapsed(true)}
          aria-expanded={true}
          aria-label={`Ciutkan ${ariaLabel}`}
          title={`Ciutkan ${ariaLabel}`}
          className="shrink-0 mt-0.5 inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
        >
          <ChevronUp className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Ciutkan</span>
        </button>
      )}
    </div>
  );
};
