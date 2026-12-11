import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from 'lucide-react';

interface HorizontalSubmenuBarProps {
  children: React.ReactNode;
  className?: string;
  navClassName?: string;
  ariaLabel?: string;
  collapsible?: boolean;
  defaultCollapsed?: boolean;
}

/**
 * Reusable single-row horizontal submenu strip.
 * Keeps all submenu items strictly mendatar (horizontal, flex-nowrap)
 * with smooth mouse-wheel scrolling, automatic left/right scroll chevrons,
 * and a collapse/expand toggle so users can hide submenu strips anytime.
 */
export const HorizontalSubmenuBar: React.FC<HorizontalSubmenuBarProps> = ({
  children,
  className = '',
  navClassName = '',
  ariaLabel = 'Submenu navigasi',
  collapsible = true,
  defaultCollapsed = false,
}) => {
  const scrollRef = useRef<HTMLElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(defaultCollapsed);

  const updateScrollState = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const maxScrollLeft = el.scrollWidth - el.clientWidth;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(maxScrollLeft - el.scrollLeft > 4);
  }, []);

  useEffect(() => {
    if (isCollapsed) return;
    const el = scrollRef.current;
    if (!el) return;

    updateScrollState();
    const handleScroll = () => updateScrollState();
    el.addEventListener('scroll', handleScroll, { passive: true });

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => updateScrollState());
      resizeObserver.observe(el);
    }
    window.addEventListener('resize', updateScrollState);

    return () => {
      el.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', updateScrollState);
      if (resizeObserver) resizeObserver.disconnect();
    };
  }, [updateScrollState, children, isCollapsed]);

  const scrollByDirection = (dir: 'left' | 'right') => {
    const el = scrollRef.current;
    if (!el) return;
    const delta = Math.max(180, Math.round(el.clientWidth * 0.65));
    el.scrollBy({
      left: dir === 'left' ? -delta : delta,
      behavior: 'smooth',
    });
  };

  const handleWheel = (e: React.WheelEvent<HTMLElement>) => {
    const el = scrollRef.current;
    if (!el) return;
    const hasHorizontalOverflow = el.scrollWidth > el.clientWidth + 2;
    if (!hasHorizontalOverflow) return;
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      el.scrollLeft += e.deltaY;
    }
  };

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
    <div className={`relative flex items-center gap-1.5 min-w-0 max-w-full ${className}`}>
      <div className="relative flex items-center min-w-0 flex-1">
        {canScrollLeft && (
          <div className="absolute left-0 top-0 bottom-0 z-10 flex items-center pr-3 bg-gradient-to-r from-white via-white/90 to-transparent pointer-events-none">
            <button
              type="button"
              onClick={() => scrollByDirection('left')}
              aria-label="Geser submenu ke kiri"
              className="pointer-events-auto w-7 h-7 rounded-full bg-white border border-slate-200 shadow-sm text-slate-600 hover:text-blue-600 hover:border-blue-300 flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>
        )}

        <nav
          ref={scrollRef}
          aria-label={ariaLabel}
          onWheel={handleWheel}
          className={`flex flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar scroll-smooth min-w-0 flex-1 py-0.5 ${navClassName}`}
        >
          {children}
        </nav>

        {canScrollRight && (
          <div className="absolute right-0 top-0 bottom-0 z-10 flex items-center pl-3 bg-gradient-to-l from-white via-white/90 to-transparent pointer-events-none">
            <button
              type="button"
              onClick={() => scrollByDirection('right')}
              aria-label="Geser submenu ke kanan"
              className="pointer-events-auto w-7 h-7 rounded-full bg-white border border-slate-200 shadow-sm text-slate-600 hover:text-blue-600 hover:border-blue-300 flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {collapsible && (
        <button
          type="button"
          onClick={() => setIsCollapsed(true)}
          aria-expanded={true}
          aria-label={`Ciutkan ${ariaLabel}`}
          title={`Ciutkan ${ariaLabel}`}
          className="shrink-0 inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
        >
          <ChevronUp className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Ciutkan</span>
        </button>
      )}
    </div>
  );
};
