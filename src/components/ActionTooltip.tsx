import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useTheme } from '../context/ThemeContext';

export type ActionTooltipAccent =
  | 'purple'
  | 'gold'
  | 'white'
  | 'orange'
  | 'gray'
  | 'green'
  | 'blue'
  | 'red'
  | 'teal'
  | 'rose'
  | 'indigo';

interface ActionTooltipProps {
  title: string;
  description: string;
  icon: React.ReactNode;
  accent?: ActionTooltipAccent;
  statusLabel?: string;
  children: React.ReactNode;
  disabled?: boolean;
}

let globalLastActionTooltipClose = 0;

interface Coords {
  top?: number;
  bottom?: number;
  left: number;
  placement: 'bottom' | 'top';
}

const ACCENT_STYLES: Record<
  ActionTooltipAccent,
  {
    darkBorder: string;
    lightBorder: string;
    darkBadge: string;
    lightBadge: string;
    darkGlow: string;
    lightGlow: string;
    darkStatus: string;
    lightStatus: string;
  }
> = {
  purple: {
    darkBorder: 'border-purple-500/90',
    lightBorder: 'border-purple-400',
    darkBadge: 'bg-purple-600 text-white border-purple-400/70',
    lightBadge: 'bg-purple-100 text-purple-900 border-purple-300',
    darkGlow: 'bg-purple-600/25',
    lightGlow: 'bg-purple-200/50',
    darkStatus: 'bg-purple-500/25 text-purple-200 border-purple-400/50',
    lightStatus: 'bg-purple-100 text-purple-900 border-purple-300'
  },
  gold: {
    darkBorder: 'border-amber-400/90',
    lightBorder: 'border-amber-400',
    darkBadge: 'bg-amber-400 text-amber-950 border-amber-200',
    lightBadge: 'bg-amber-100 text-amber-950 border-amber-400',
    darkGlow: 'bg-amber-500/20',
    lightGlow: 'bg-amber-200/50',
    darkStatus: 'bg-amber-500/25 text-amber-200 border-amber-400/50',
    lightStatus: 'bg-amber-100 text-amber-950 border-amber-400'
  },
  white: {
    darkBorder: 'border-slate-300/90',
    lightBorder: 'border-slate-400',
    darkBadge: 'bg-white text-slate-900 border-slate-300',
    lightBadge: 'bg-slate-100 text-slate-900 border-slate-400',
    darkGlow: 'bg-slate-400/15',
    lightGlow: 'bg-slate-200/60',
    darkStatus: 'bg-white/15 text-white border-white/40',
    lightStatus: 'bg-slate-200 text-slate-900 border-slate-400'
  },
  orange: {
    darkBorder: 'border-orange-500/90',
    lightBorder: 'border-orange-400',
    darkBadge: 'bg-orange-600 text-white border-orange-400/70',
    lightBadge: 'bg-orange-100 text-orange-950 border-orange-400',
    darkGlow: 'bg-orange-600/20',
    lightGlow: 'bg-orange-200/50',
    darkStatus: 'bg-orange-500/25 text-orange-200 border-orange-400/50',
    lightStatus: 'bg-orange-100 text-orange-950 border-orange-400'
  },
  gray: {
    darkBorder: 'border-zinc-400/80',
    lightBorder: 'border-slate-400',
    darkBadge: 'bg-zinc-600 text-white border-zinc-400/70',
    lightBadge: 'bg-slate-200 text-slate-900 border-slate-400',
    darkGlow: 'bg-zinc-500/20',
    lightGlow: 'bg-slate-200/60',
    darkStatus: 'bg-zinc-500/25 text-zinc-200 border-zinc-400/50',
    lightStatus: 'bg-slate-200 text-slate-800 border-slate-400'
  },
  green: {
    darkBorder: 'border-emerald-500/90',
    lightBorder: 'border-emerald-500',
    darkBadge: 'bg-emerald-600 text-white border-emerald-400/70',
    lightBadge: 'bg-emerald-100 text-emerald-950 border-emerald-400',
    darkGlow: 'bg-emerald-600/20',
    lightGlow: 'bg-emerald-200/50',
    darkStatus: 'bg-emerald-500/25 text-emerald-200 border-emerald-400/50',
    lightStatus: 'bg-emerald-100 text-emerald-950 border-emerald-400'
  },
  blue: {
    darkBorder: 'border-blue-500/90',
    lightBorder: 'border-blue-400',
    darkBadge: 'bg-blue-600 text-white border-blue-400/70',
    lightBadge: 'bg-blue-100 text-blue-950 border-blue-400',
    darkGlow: 'bg-blue-600/20',
    lightGlow: 'bg-blue-200/50',
    darkStatus: 'bg-blue-500/25 text-blue-200 border-blue-400/50',
    lightStatus: 'bg-blue-100 text-blue-950 border-blue-400'
  },
  red: {
    darkBorder: 'border-rose-500/90',
    lightBorder: 'border-rose-400',
    darkBadge: 'bg-red-600 text-white border-red-400/70',
    lightBadge: 'bg-red-100 text-red-950 border-red-400',
    darkGlow: 'bg-red-600/20',
    lightGlow: 'bg-red-200/50',
    darkStatus: 'bg-red-500/25 text-red-200 border-red-400/50',
    lightStatus: 'bg-red-100 text-red-950 border-red-400'
  },
  teal: {
    darkBorder: 'border-teal-400/90',
    lightBorder: 'border-teal-500',
    darkBadge: 'bg-teal-600 text-white border-teal-400/70',
    lightBadge: 'bg-teal-100 text-teal-950 border-teal-400',
    darkGlow: 'bg-teal-500/20',
    lightGlow: 'bg-teal-200/50',
    darkStatus: 'bg-teal-500/25 text-teal-200 border-teal-400/50',
    lightStatus: 'bg-teal-100 text-teal-950 border-teal-400'
  },
  rose: {
    darkBorder: 'border-pink-500/90',
    lightBorder: 'border-pink-400',
    darkBadge: 'bg-rose-600 text-white border-rose-400/70',
    lightBadge: 'bg-rose-100 text-rose-950 border-rose-400',
    darkGlow: 'bg-rose-600/20',
    lightGlow: 'bg-rose-200/50',
    darkStatus: 'bg-rose-500/25 text-rose-200 border-rose-400/50',
    lightStatus: 'bg-rose-100 text-rose-950 border-rose-400'
  },
  indigo: {
    darkBorder: 'border-indigo-400/90',
    lightBorder: 'border-indigo-400',
    darkBadge: 'bg-indigo-600 text-white border-indigo-400/70',
    lightBadge: 'bg-indigo-100 text-indigo-950 border-indigo-400',
    darkGlow: 'bg-indigo-600/20',
    lightGlow: 'bg-indigo-200/50',
    darkStatus: 'bg-indigo-500/25 text-indigo-200 border-indigo-400/50',
    lightStatus: 'bg-indigo-100 text-indigo-950 border-indigo-400'
  }
};

export const ActionTooltip: React.FC<ActionTooltipProps> = ({
  title,
  description,
  icon,
  accent = 'purple',
  statusLabel,
  children,
  disabled = false
}) => {
  const { isDark } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const [coords, setCoords] = useState<Coords>({ left: 12, top: 64, placement: 'bottom' });
  const triggerRef = useRef<HTMLDivElement>(null);
  const enterTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const leaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTouchTimeRef = useRef<number>(0);

  const TOOLTIP_WIDTH = 276;
  const ESTIMATED_HEIGHT = 112;

  const clearTimers = () => {
    if (enterTimerRef.current) {
      clearTimeout(enterTimerRef.current);
      enterTimerRef.current = null;
    }
    if (leaveTimerRef.current) {
      clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
  };

  const calculatePosition = (): Coords => {
    if (!triggerRef.current) return { left: 12, top: 64, placement: 'bottom' };
    const rect = triggerRef.current.getBoundingClientRect();
    const windowW = window.innerWidth;
    const windowH = window.innerHeight;

    let left = rect.left + rect.width / 2 - TOOLTIP_WIDTH / 2;
    if (left < 12) left = 12;
    if (left + TOOLTIP_WIDTH > windowW - 12) left = windowW - TOOLTIP_WIDTH - 12;

    const spaceBelow = windowH - rect.bottom;
    if (spaceBelow >= ESTIMATED_HEIGHT + 16) {
      return {
        placement: 'bottom',
        top: rect.bottom + 10,
        left
      };
    }

    return {
      placement: 'top',
      bottom: windowH - rect.top + 10,
      left
    };
  };

  const handleMouseEnter = () => {
    if (disabled) return;
    if (Date.now() - lastTouchTimeRef.current < 700) return;
    if (leaveTimerRef.current) {
      clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
    const isWarm = Date.now() - globalLastActionTooltipClose < 350;
    enterTimerRef.current = setTimeout(() => {
      if (Date.now() - lastTouchTimeRef.current < 700) return;
      setCoords(calculatePosition());
      setIsOpen(true);
    }, isWarm ? 20 : 120);
  };

  const handleMouseLeave = () => {
    if (enterTimerRef.current) {
      clearTimeout(enterTimerRef.current);
      enterTimerRef.current = null;
    }
    leaveTimerRef.current = setTimeout(() => {
      setIsOpen(false);
      globalLastActionTooltipClose = Date.now();
    }, 60);
  };

  const handleMouseDownCapture = () => {
    clearTimers();
    setIsOpen(false);
  };

  const handleTouchStartCapture = () => {
    lastTouchTimeRef.current = Date.now();
    clearTimers();
    setIsOpen(false);
  };

  useEffect(() => {
    if (!isOpen) return;
    const close = () => {
      setIsOpen(false);
      globalLastActionTooltipClose = Date.now();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('scroll', close, { passive: true, capture: true });
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('scroll', close, { capture: true });
      window.removeEventListener('keydown', onKey);
    };
  }, [isOpen]);

  useEffect(() => {
    return () => clearTimers();
  }, []);

  const palette = ACCENT_STYLES[accent];

  return (
    <div
      ref={triggerRef}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onMouseDownCapture={handleMouseDownCapture}
      onTouchStartCapture={handleTouchStartCapture}
      onFocus={handleMouseEnter}
      onBlur={handleMouseLeave}
      className="inline-flex items-center"
    >
      {children}

      {isOpen &&
        !disabled &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="tooltip"
            style={{
              position: 'fixed',
              left: `${coords.left}px`,
              top: coords.top !== undefined ? `${coords.top}px` : undefined,
              bottom: coords.bottom !== undefined ? `${coords.bottom}px` : undefined,
              width: `${TOOLTIP_WIDTH}px`,
              zIndex: 99999
            }}
            className="animate-in fade-in zoom-in-95 duration-100 ease-out pointer-events-none select-none"
          >
            <div
              className={`border-2 rounded-2xl p-3 shadow-2xl backdrop-blur-xl relative overflow-hidden ${
                isDark
                  ? `bg-[#120a24] ${palette.darkBorder} text-white shadow-purple-950/90 ring-1 ring-white/15`
                  : `bg-white ${palette.lightBorder} text-slate-900 shadow-slate-300/80 ring-1 ring-slate-200`
              }`}
            >
              {/* Subtle ambient glow matching OitivaTooltip */}
              <div
                className={`absolute -top-12 -right-12 w-24 h-24 rounded-full blur-2xl pointer-events-none ${
                  isDark ? palette.darkGlow : palette.lightGlow
                }`}
              />
              <div
                className={`absolute -bottom-12 -left-12 w-24 h-24 rounded-full blur-2xl pointer-events-none ${
                  isDark ? 'bg-indigo-600/15' : 'bg-slate-100/60'
                }`}
              />

              {/* Header */}
              <div
                className={`relative flex items-center justify-between gap-2 pb-2 mb-2 border-b ${
                  isDark ? 'border-purple-700/40' : 'border-slate-200'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-7 h-7 rounded-xl border flex items-center justify-center shrink-0 shadow-sm ${
                      isDark ? palette.darkBadge : palette.lightBadge
                    }`}
                  >
                    {icon}
                  </span>
                  <span
                    className={`text-xs font-black tracking-tight leading-tight truncate ${
                      isDark ? 'text-white' : 'text-slate-950'
                    }`}
                  >
                    {title}
                  </span>
                </div>

                {statusLabel && (
                  <span
                    className={`px-1.5 py-0.5 rounded-md border text-[9px] font-black uppercase tracking-wider shrink-0 ${
                      isDark ? palette.darkStatus : palette.lightStatus
                    }`}
                  >
                    {statusLabel}
                  </span>
                )}
              </div>

              {/* Description */}
              <p
                className={`relative text-[11px] leading-relaxed font-medium ${
                  isDark ? 'text-zinc-300' : 'text-slate-700'
                }`}
              >
                {description}
              </p>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
