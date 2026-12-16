import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Calendar as CalendarIcon,
  X,
  RotateCcw
} from 'lucide-react';
import { getDaysInMonth } from 'date-fns';
import { Oitiva } from '../types/oitiva';
import { hapticSelection } from '../utils/haptics';
import { useTheme } from '../context/ThemeContext';
import { ActionTooltip } from './ActionTooltip';

const MONTH_NAMES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro'
];

interface MonthYearPickerProps {
  currentDate: Date;
  onSelectDate: (newDate: Date) => void;
  oitivas?: Oitiva[];
  label: string;
  triggerClassName?: string;
  iconClassName?: string;
  buttonId?: string;
  align?: 'left' | 'center';
}

export const MonthYearPicker: React.FC<MonthYearPickerProps> = ({
  currentDate,
  onSelectDate,
  oitivas = [],
  label,
  triggerClassName = '',
  iconClassName = '',
  buttonId,
  align = 'left'
}) => {
  const { isDark } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState<number>(currentDate.getFullYear());
  const [mode, setMode] = useState<'months' | 'years'>('months');
  const [yearRangeStart, setYearRangeStart] = useState<number>(
    Math.floor(currentDate.getFullYear() / 12) * 12
  );
  const [popoverCoords, setPopoverCoords] = useState<{ top: number; left: number } | null>(null);

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const today = new Date();
  const todayYear = today.getFullYear();
  const todayMonth = today.getMonth();

  const currentYear = currentDate.getFullYear();
  const currentMonth = currentDate.getMonth();

  // Sync internal year whenever picker opens or currentDate changes externally
  useEffect(() => {
    if (isOpen) {
      const y = currentDate.getFullYear();
      setPickerYear(y);
      setYearRangeStart(Math.floor(y / 12) * 12);
      setMode('months');
    }
  }, [isOpen, currentDate]);

  // Calculate safe viewport-clamped coordinates relative to the trigger button
  const updatePosition = () => {
    if (!triggerRef.current || typeof window === 'undefined') return;
    const rect = triggerRef.current.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const panelWidth = Math.min(360, viewportWidth - 24);
    const estimatedHeight = 390;

    let left = align === 'center'
      ? rect.left + rect.width / 2 - panelWidth / 2
      : rect.left;

    // Clamp horizontally within viewport with 12px margin
    left = Math.max(12, Math.min(left, viewportWidth - panelWidth - 12));

    let top = rect.bottom + 8;
    if (top + estimatedHeight > viewportHeight - 12) {
      const aboveTop = rect.top - estimatedHeight - 8;
      top = aboveTop >= 12 ? aboveTop : Math.max(12, viewportHeight - estimatedHeight - 12);
    }

    setPopoverCoords({ top, left });
  };

  useEffect(() => {
    if (!isOpen) return;
    updatePosition();

    const handleResizeOrScroll = () => updatePosition();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };

    window.addEventListener('resize', handleResizeOrScroll);
    window.addEventListener('scroll', handleResizeOrScroll, true);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('resize', handleResizeOrScroll);
      window.removeEventListener('scroll', handleResizeOrScroll, true);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  // Count scheduled oitivas per month for the browsed pickerYear
  const monthCounts = useMemo(() => {
    const counts = new Array<number>(12).fill(0);
    for (const o of oitivas) {
      if (!o.date) continue;
      const parts = o.date.split('-');
      if (parts.length < 2) continue;
      const y = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10) - 1;
      if (y === pickerYear && m >= 0 && m < 12) {
        counts[m] += 1;
      }
    }
    return counts;
  }, [oitivas, pickerYear]);

  // Count scheduled oitivas per year in the visible 12-year range
  const yearCounts = useMemo(() => {
    const map = new Map<number, number>();
    for (const o of oitivas) {
      if (!o.date) continue;
      const y = parseInt(o.date.slice(0, 4), 10);
      if (!Number.isNaN(y) && y >= yearRangeStart && y < yearRangeStart + 12) {
        map.set(y, (map.get(y) || 0) + 1);
      }
    }
    return map;
  }, [oitivas, yearRangeStart]);

  const handleToggleOpen = () => {
    hapticSelection();
    setIsOpen((prev) => !prev);
  };

  const handlePickMonth = (monthIndex: number) => {
    hapticSelection();
    const maxDay = getDaysInMonth(new Date(pickerYear, monthIndex, 1));
    const safeDay = Math.min(currentDate.getDate(), maxDay);
    onSelectDate(new Date(pickerYear, monthIndex, safeDay));
    setIsOpen(false);
  };

  const handlePickYear = (year: number) => {
    hapticSelection();
    setPickerYear(year);
    setMode('months');
  };

  const handleGoToToday = () => {
    hapticSelection();
    onSelectDate(new Date());
    setIsOpen(false);
  };

  const yearsGrid = useMemo(
    () => Array.from({ length: 12 }, (_, idx) => yearRangeStart + idx),
    [yearRangeStart]
  );

  return (
    <>
      <button
        ref={triggerRef}
        id={buttonId}
        type="button"
        onClick={handleToggleOpen}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        title="Clique para navegar rapidamente entre meses e anos"
        className={`group inline-flex items-center gap-1.5 rounded-xl px-2 py-1 -mx-2 -my-1 transition-all cursor-pointer text-left ${
          isDark
            ? 'hover:bg-purple-900/50 active:bg-purple-800/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400'
            : 'hover:bg-purple-100/80 active:bg-purple-200/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500'
        } ${triggerClassName}`}
      >
        <span>{label}</span>
        <ChevronDown
          className={`w-4 h-4 sm:w-5 sm:h-5 shrink-0 transition-transform duration-200 ${
            isOpen ? 'rotate-180' : 'group-hover:translate-y-0.5'
          } ${isDark ? 'text-purple-300' : 'text-purple-700'} ${iconClassName}`}
        />
      </button>

      {isOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[1px]"
          onClick={() => setIsOpen(false)}
          onTouchStart={(e) => e.stopPropagation()}
          onTouchMove={(e) => e.stopPropagation()}
          onTouchEnd={(e) => e.stopPropagation()}
          aria-hidden="true"
        />
      )}

      {isOpen && popoverCoords && (
        <div
          ref={popoverRef}
          role="dialog"
          aria-label="Selecionar mês e ano"
          onTouchStart={(e) => e.stopPropagation()}
          onTouchMove={(e) => e.stopPropagation()}
          onTouchEnd={(e) => e.stopPropagation()}
          style={{
            top: `${popoverCoords.top}px`,
            left: `${popoverCoords.left}px`,
            width: 'min(360px, calc(100vw - 24px))'
          }}
          className={`fixed z-50 rounded-2xl border-2 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150 ${
            isDark
              ? 'bg-[#140f26] border-purple-500/70 shadow-purple-950/90 text-white'
              : 'bg-white border-purple-300 shadow-slate-900/20 text-slate-900'
          }`}
        >
          {/* Picker Top Bar */}
          <div
            className={`px-3.5 py-2.5 border-b flex items-center justify-between gap-2 ${
              isDark ? 'bg-[#1c1534] border-purple-800/60' : 'bg-slate-50 border-slate-200'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <CalendarIcon className={`w-4 h-4 shrink-0 ${isDark ? 'text-purple-300' : 'text-purple-700'}`} />
              <span className={`text-xs font-extrabold tracking-tight truncate ${isDark ? 'text-purple-100' : 'text-slate-800'}`}>
                {mode === 'months' ? 'Navegação Rápida • Mês e Ano' : 'Selecionar Ano'}
              </span>
            </div>

            <ActionTooltip
              title="Fechar Seletor"
              description="Fechar navegação rápida de mês e ano."
              accent="red"
            >
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Fechar Seletor"
                className="mandado-toolbar-btn mandado-btn-red w-7 h-7 shrink-0"
              >
                <X className="w-3.5 h-3.5 stroke-[2.5]" />
              </button>
            </ActionTooltip>
          </div>

          {/* Year Navigation Strip */}
          <div
            className={`px-3.5 py-2.5 flex items-center justify-between gap-2 border-b ${
              isDark ? 'bg-[#110c21] border-purple-900/40' : 'bg-purple-50/40 border-slate-200'
            }`}
          >
            <ActionTooltip
              title={mode === 'months' ? 'Ano Anterior' : 'Anos Anteriores'}
              description={mode === 'months' ? 'Recuar um ano no seletor rápido.' : 'Recuar 12 anos na grade.'}
              accent="gray"
            >
              <button
                type="button"
                onClick={() => {
                  hapticSelection();
                  if (mode === 'months') {
                    setPickerYear((y) => y - 1);
                  } else {
                    setYearRangeStart((s) => s - 12);
                  }
                }}
                aria-label={mode === 'months' ? 'Ano Anterior' : 'Anos Anteriores'}
                className="mandado-toolbar-btn mandado-btn-gray w-8 h-8 shrink-0"
              >
                <ChevronLeft className="w-4 h-4 stroke-[2.5]" />
              </button>
            </ActionTooltip>

            <button
              type="button"
              onClick={() => {
                hapticSelection();
                if (mode === 'months') {
                  setYearRangeStart(Math.floor(pickerYear / 12) * 12);
                  setMode('years');
                } else {
                  setMode('months');
                }
              }}
              className={`flex items-center gap-1.5 px-3.5 py-1 rounded-xl border text-sm font-black transition-all cursor-pointer ${
                isDark
                  ? 'bg-[#211840] hover:bg-purple-800/60 border-purple-500/60 text-white'
                  : 'bg-white hover:bg-purple-100 border-purple-300 text-purple-950 shadow-xs'
              }`}
              title={mode === 'months' ? 'Clique para ver a grade de anos' : 'Voltar para os meses'}
            >
              <span>
                {mode === 'months' ? pickerYear : `${yearRangeStart} – ${yearRangeStart + 11}`}
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${mode === 'years' ? 'rotate-180' : ''}`}
              />
            </button>

            <ActionTooltip
              title={mode === 'months' ? 'Próximo Ano' : 'Próximos Anos'}
              description={mode === 'months' ? 'Avançar um ano no seletor rápido.' : 'Avançar 12 anos na grade.'}
              accent="gray"
            >
              <button
                type="button"
                onClick={() => {
                  hapticSelection();
                  if (mode === 'months') {
                    setPickerYear((y) => y + 1);
                  } else {
                    setYearRangeStart((s) => s + 12);
                  }
                }}
                aria-label={mode === 'months' ? 'Próximo Ano' : 'Próximos Anos'}
                className="mandado-toolbar-btn mandado-btn-gray w-8 h-8 shrink-0"
              >
                <ChevronRight className="w-4 h-4 stroke-[2.5]" />
              </button>
            </ActionTooltip>
          </div>

          {/* Grid Body: 12 Months OR 12 Years */}
          <div className="p-3">
            {mode === 'months' ? (
              <div className="grid grid-cols-3 gap-2">
                {MONTH_NAMES.map((monthName, idx) => {
                  const isSelected = pickerYear === currentYear && idx === currentMonth;
                  const isRealTodayMonth = pickerYear === todayYear && idx === todayMonth;
                  const count = monthCounts[idx];

                  return (
                    <button
                      key={monthName}
                      type="button"
                      onClick={() => handlePickMonth(idx)}
                      className={`relative flex flex-col items-start justify-between p-2.5 rounded-xl border text-left transition-all cursor-pointer min-h-[56px] ${
                        isSelected
                          ? isDark
                            ? 'bg-purple-600 border-purple-300 text-white shadow-lg shadow-purple-950/80 ring-1 ring-purple-300'
                            : 'bg-purple-600 border-purple-800 text-white shadow-md'
                          : isRealTodayMonth
                            ? isDark
                              ? 'bg-amber-950/40 hover:bg-purple-900/40 border-amber-400/70 text-amber-100'
                              : 'bg-amber-50 hover:bg-purple-50 border-amber-400 text-amber-950'
                            : isDark
                              ? 'bg-[#1b1530] hover:bg-[#271e46] border-purple-900/50 hover:border-purple-500/60 text-zinc-200'
                              : 'bg-slate-50 hover:bg-purple-50 border-slate-200 hover:border-purple-300 text-slate-800'
                      }`}
                    >
                      <div className="w-full flex items-center justify-between gap-1">
                        <span
                          className={`text-[10px] font-mono font-bold ${
                            isSelected
                              ? 'text-purple-100'
                              : isRealTodayMonth
                                ? isDark ? 'text-amber-300' : 'text-amber-700'
                                : isDark ? 'text-zinc-500' : 'text-slate-400'
                          }`}
                        >
                          {String(idx + 1).padStart(2, '0')}
                        </span>

                        {count > 0 && (
                          <span
                            className={`text-[9px] font-black px-1.5 py-0.2 rounded-full leading-tight ${
                              isSelected
                                ? 'bg-white text-purple-900'
                                : isDark
                                  ? 'bg-purple-500/30 text-purple-200 border border-purple-400/40'
                                  : 'bg-purple-100 text-purple-800 border border-purple-300'
                            }`}
                            title={`${count} oitiva(s) agendada(s) neste mês`}
                          >
                            {count}
                          </span>
                        )}
                      </div>

                      <span className="text-xs font-bold tracking-tight mt-1 truncate w-full">
                        {monthName}
                      </span>

                      {isRealTodayMonth && !isSelected && (
                        <span
                          className={`text-[8px] font-black uppercase tracking-wider mt-0.5 ${
                            isDark ? 'text-amber-300' : 'text-amber-700'
                          }`}
                        >
                          Mês atual
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {yearsGrid.map((yr) => {
                  const isSelectedYear = yr === pickerYear;
                  const isActiveDateYear = yr === currentYear;
                  const isRealTodayYear = yr === todayYear;
                  const count = yearCounts.get(yr) || 0;

                  return (
                    <button
                      key={yr}
                      type="button"
                      onClick={() => handlePickYear(yr)}
                      className={`flex flex-col items-center justify-center p-3 rounded-xl border transition-all cursor-pointer min-h-[54px] ${
                        isSelectedYear
                          ? isDark
                            ? 'bg-purple-600 border-purple-300 text-white shadow-lg'
                            : 'bg-purple-600 border-purple-800 text-white shadow-md'
                          : isRealTodayYear
                            ? isDark
                              ? 'bg-amber-950/40 hover:bg-purple-900/40 border-amber-400/70 text-amber-100'
                              : 'bg-amber-50 hover:bg-purple-50 border-amber-400 text-amber-950'
                            : isActiveDateYear
                              ? isDark
                                ? 'bg-purple-950/60 border-purple-500/60 text-purple-200'
                                : 'bg-purple-50 border-purple-300 text-purple-900'
                              : isDark
                                ? 'bg-[#1b1530] hover:bg-[#271e46] border-purple-900/50 hover:border-purple-500/60 text-zinc-200'
                                : 'bg-slate-50 hover:bg-purple-50 border-slate-200 hover:border-purple-300 text-slate-800'
                      }`}
                    >
                      <span className="text-sm font-black">{yr}</span>
                      {count > 0 ? (
                        <span
                          className={`text-[9px] font-bold mt-0.5 ${
                            isSelectedYear
                              ? 'text-purple-100'
                              : isDark ? 'text-purple-300' : 'text-purple-700'
                          }`}
                        >
                          {count} oitiva{count === 1 ? '' : 's'}
                        </span>
                      ) : isRealTodayYear ? (
                        <span
                          className={`text-[9px] font-bold mt-0.5 ${
                            isSelectedYear
                              ? 'text-purple-100'
                              : isDark ? 'text-amber-300' : 'text-amber-700'
                          }`}
                        >
                          Ano atual
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Footer Quick Action */}
          <div
            className={`px-3.5 py-2.5 border-t flex items-center justify-between gap-2 ${
              isDark ? 'bg-[#110c21] border-purple-900/40' : 'bg-slate-50 border-slate-200'
            }`}
          >
            <button
              type="button"
              onClick={handleGoToToday}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                isDark
                  ? 'bg-purple-950/60 hover:bg-purple-900/70 text-purple-200 border-purple-600/50'
                  : 'bg-purple-100 hover:bg-purple-200 text-purple-950 border-purple-300'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Ir para Hoje ({MONTH_NAMES[todayMonth].slice(0, 3)}/{todayYear})</span>
            </button>

            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                isDark ? 'bg-zinc-800 hover:bg-zinc-700 text-zinc-200' : 'bg-slate-200 hover:bg-slate-300 text-slate-800'
              }`}
            >
              Fechar
            </button>
          </div>
        </div>
      )}
    </>
  );
};
