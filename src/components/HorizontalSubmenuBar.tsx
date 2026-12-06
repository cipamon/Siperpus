import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface HorizontalSubmenuBarProps {
  children: React.ReactNode;
  className?: string;
  navClassName?: string;
  ariaLabel?: string;
}

/**
 * Reusable single-row horizontal submenu strip.
 * Keeps all submenu items strictly mendatar (horizontal, flex-nowrap)
 * with smooth mouse-wheel scrolling and automatic left/right scroll chevrons
 * whenever content overflows horizontally.
 */
export const HorizontalSubmenuBar: React.FC<HorizontalSubmenuBarProps> = ({
  children,
  className = '',
  navClassName = '',
  ariaLabel = 'Submenu navigasi',
}) => {
  const scrollRef = useRef<HTMLElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollState = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const maxScrollLeft = el.scrollWidth - el.clientWidth;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(maxScrollLeft - el.scrollLeft > 4);
  }, []);

  useEffect(() => {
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
  }, [updateScrollState, children]);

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

  return (
    <div className={`relative flex items-center min-w-0 max-w-full ${className}`}>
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
  );
};
