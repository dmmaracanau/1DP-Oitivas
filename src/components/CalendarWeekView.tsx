import React from 'react';
import { 
  format, 
  startOfWeek, 
  endOfWeek, 
  eachDayOfInterval, 
  addWeeks, 
  subWeeks, 
  isToday 
} from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { ChevronLeft, ChevronRight, Clock, Plus, Video, Calendar as CalendarIcon, Sparkles, FileText, MessageCircle, User, Lock, CalendarCheck } from 'lucide-react';
import { Oitiva, HearingStatus, CalendarSpecialDate } from '../types/oitiva';
import { getFirstName, getCreatorFullName } from '../utils/formatters';
import { specialDateService } from '../services/specialDateService';
import { OitivaTooltip } from './OitivaTooltip';
import { HolidayTooltip } from './HolidayTooltip';
import { SwipeableOitivaCard } from './SwipeableOitivaCard';
import { useSwipeGesture } from '../utils/useSwipeGesture';
import { hapticSelection, hapticSwipe, hapticStatusChange, hapticToggle } from '../utils/haptics';
import { useTheme } from '../context/ThemeContext';
import { MonthYearPicker } from './MonthYearPicker';
import { ActionTooltip } from './ActionTooltip';
import { setGlobalTooltipDragActive } from '../utils/tooltipDragGuard';

const cycleHearingStatus = (current: HearingStatus): HearingStatus => {
  const cycle: HearingStatus[] = ['Agendada', 'Realizada', 'Remarcada', 'Não Compareceu', 'Cancelada'];
  const idx = cycle.indexOf(current);
  if (idx === -1) return 'Agendada';
  return cycle[(idx + 1) % cycle.length];
};

interface CalendarWeekViewProps {
  oitivas: Oitiva[];
  currentDate: Date;
  onDateChange: (date: Date) => void;
  onSelectOitiva: (oitiva: Oitiva) => void;
  onAddOitivaForDate: (dateStr: string) => void;
  onQuickStatusChange?: (id: string, newStatus: HearingStatus) => void;
  onToggleIntimationSent?: (id: string, nextSent: boolean) => void;
  onOpenWhatsApp?: (oitiva: Oitiva) => void;
  onMoveOitivaDate?: (oitivaId: string, newDate: string) => Promise<void> | void;
  onDeleteOitiva?: (id: string) => Promise<void> | void;
  onRescheduleOitiva?: (id: string, newDate: string, newTime: string, reason?: string) => Promise<void> | void;
  statusFilter: HearingStatus | 'TODOS';
  specialDates?: CalendarSpecialDate[];
  onOpenHolidaysModal?: (dateStr?: string) => void;
  isAdmin?: boolean;
  isViewer?: boolean;
  readOnly?: boolean;
  canEditOitiva?: (oitiva: Oitiva) => boolean;
  showingAllOitivas?: boolean;
}

export const CalendarWeekView: React.FC<CalendarWeekViewProps> = ({
  oitivas,
  currentDate,
  onDateChange,
  onSelectOitiva,
  onAddOitivaForDate,
  onQuickStatusChange,
  onToggleIntimationSent,
  onOpenWhatsApp,
  onMoveOitivaDate,
  onDeleteOitiva,
  onRescheduleOitiva,
  statusFilter,
  specialDates = [],
  onOpenHolidaysModal,
  isAdmin = false,
  isViewer = false,
  readOnly = false,
  canEditOitiva,
  showingAllOitivas = false
}) => {
  const { isDark } = useTheme();
  const [draggedOitivaId, setDraggedOitivaId] = React.useState<string | null>(null);
  const [dragOverDay, setDragOverDay] = React.useState<string | null>(null);

  const start = startOfWeek(currentDate, { weekStartsOn: 0 });
  const end = endOfWeek(currentDate, { weekStartsOn: 0 });
  const days = eachDayOfInterval({ start, end });

  const prevWeek = () => {
    hapticSwipe();
    onDateChange(subWeeks(currentDate, 1));
  };
  const nextWeek = () => {
    hapticSwipe();
    onDateChange(addWeeks(currentDate, 1));
  };

  const mobileSwipeHandlers = useSwipeGesture({
    onSwipeLeft: nextWeek,
    onSwipeRight: prevWeek,
    minDistance: 45,
    maxVerticalOffset: 75,
  });

  const filteredOitivas = oitivas.filter(o => {
    if (statusFilter === 'TODOS') return true;
    return o.status === statusFilter;
  });

  return (
    <div 
      className="w-full max-w-[98.5%] 2xl:max-w-[1920px] mx-auto px-1 sm:px-2.5 lg:px-4 pb-10 touch-pan-y select-none"
      {...mobileSwipeHandlers}
    >
      <div className={`border-2 rounded-3xl overflow-hidden shadow-2xl transition-all ${
        isDark 
          ? 'bg-[#0e0a1b] border-purple-600/70 shadow-purple-950/80' 
          : 'bg-white border-purple-200 shadow-slate-200'
      }`}>
        
        {/* Header */}
        <div className={`flex flex-col sm:flex-row items-center justify-between p-4 sm:p-5 border-b-2 gap-3 ${
          isDark 
            ? 'border-purple-700/60 bg-[#151026]' 
            : 'border-slate-200 bg-slate-50'
        }`}>
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-2xl border-2 flex items-center justify-center shadow-md ${
              isDark 
                ? 'bg-purple-950 border-purple-400/80 text-purple-200' 
                : 'bg-purple-100 border-purple-300 text-purple-800'
            }`}>
              <CalendarIcon className="w-5 h-5" />
            </div>
            <div>
              <h2 className={`text-lg sm:text-xl font-black tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
                <MonthYearPicker
                  buttonId="week-month-picker-btn"
                  currentDate={currentDate}
                  onSelectDate={onDateChange}
                  oitivas={oitivas}
                  label={`Semana de ${format(start, "dd 'de' MMMM", { locale: ptBR })} a ${format(end, "dd 'de' MMMM", { locale: ptBR })}`}
                  triggerClassName="font-black text-lg sm:text-xl"
                />
              </h2>
              <p className={`text-[11px] sm:text-xs font-medium ${isDark ? 'text-purple-300' : 'text-slate-600'}`}>
                Visão Semanal • Pautas, Feriados e Fins de Semana
                {isAdmin
                  ? ' • Todos os Usuários'
                  : isViewer
                    ? ' • Todos os Usuários (Somente Leitura)'
                    : showingAllOitivas
                      ? ' • Todas as Oitivas (Edição apenas próprias)'
                      : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {isAdmin && (
              <div className="hidden sm:inline-flex">
                <ActionTooltip
                  title="Feriados & Fins de Semana"
                  description="Cadastra, edita e destaca feriados e datas especiais no calendário."
                  icon={<Sparkles className="w-3.5 h-3.5" />}
                  accent="rose"
                  statusLabel="Admin"
                >
                  <button
                    type="button"
                    onClick={() => onOpenHolidaysModal && onOpenHolidaysModal()}
                    aria-label="Gerenciar Feriados e Fins de Semana"
                    className="mandado-toolbar-btn mandado-btn-rose w-10 h-10"
                  >
                    <Sparkles className="w-4 h-4" />
                  </button>
                </ActionTooltip>
              </div>
            )}

            <ActionTooltip
              title="Semana Anterior"
              description="Navega para a semana anterior na pauta semanal."
              icon={<ChevronLeft className="w-3.5 h-3.5" />}
              accent="gray"
            >
              <button
                type="button"
                onClick={prevWeek}
                aria-label="Semana anterior"
                className="mandado-toolbar-btn mandado-btn-gray w-10 h-10"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            </ActionTooltip>

            <ActionTooltip
              title="Semana Atual (Hoje)"
              description="Retorna rapidamente para a semana corrente no calendário."
              icon={<CalendarCheck className="w-3.5 h-3.5" />}
              accent="purple"
            >
              <button
                type="button"
                onClick={() => onDateChange(new Date())}
                aria-label="Ir para a semana atual (Hoje)"
                className="mandado-toolbar-btn mandado-btn-purple w-10 h-10"
              >
                <CalendarCheck className="w-4 h-4" />
              </button>
            </ActionTooltip>

            <ActionTooltip
              title="Próxima Semana"
              description="Avança para a próxima semana na pauta semanal."
              icon={<ChevronRight className="w-3.5 h-3.5" />}
              accent="gray"
            >
              <button
                type="button"
                onClick={nextWeek}
                aria-label="Próxima semana"
                className="mandado-toolbar-btn mandado-btn-gray w-10 h-10"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </ActionTooltip>
          </div>
        </div>

        {/* 7 Columns Grid */}
        <div className={`grid grid-cols-1 md:grid-cols-7 divide-y-2 md:divide-y-0 md:divide-x-2 min-h-[420px] ${
          isDark 
            ? 'divide-purple-700/50 bg-[#0c0817]' 
            : 'divide-slate-200 bg-slate-200'
        }`}>
          {days.map((day) => {
            const dayStr = format(day, 'yyyy-MM-dd');
            const dayOitivas = filteredOitivas.filter(o => o.date === dayStr).sort((a, b) => (a.time || '').localeCompare(b.time || ''));
            const daySpecialDates = specialDateService
              .getSpecialDatesForDate(dayStr, day.getDay(), specialDates)
              .filter(sp => sp.type !== 'fim_de_semana' && !sp.isRecurringWeekend);
            const isCurrentDay = isToday(day);
            const isWeekendDay = day.getDay() === 0 || day.getDay() === 6;
            const isDragTarget = dragOverDay === dayStr;

            return (
              <div
                key={dayStr}
                onDragOver={(e) => {
                  if (readOnly) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  if (dragOverDay !== dayStr) {
                    setDragOverDay(dayStr);
                  }
                }}
                onDragLeave={(e) => {
                  if (readOnly) return;
                  if (e.currentTarget.contains(e.relatedTarget as Node)) return;
                  if (dragOverDay === dayStr) {
                    setDragOverDay(null);
                  }
                }}
                onDrop={async (e) => {
                  if (readOnly) return;
                  e.preventDefault();
                  setDragOverDay(null);
                  setDraggedOitivaId(null);
                  setGlobalTooltipDragActive(false);
                  const oitivaId = e.dataTransfer.getData('text/plain');
                  const dragged = oitivas.find(o => o.id === oitivaId);
                  if (oitivaId && onMoveOitivaDate && (!canEditOitiva || !dragged || canEditOitiva(dragged))) {
                    await onMoveOitivaDate(oitivaId, dayStr);
                  }
                }}
                className={`p-2.5 sm:p-3 flex flex-col justify-between transition-all relative ${
                  isDragTarget
                    ? (isDark ? 'ring-4 ring-purple-400 bg-purple-900/60 shadow-2xl scale-[1.01] z-20' : 'ring-4 ring-purple-500 bg-purple-100 shadow-xl scale-[1.01] z-20')
                    : isCurrentDay 
                    ? (isDark ? 'bg-purple-950/40 ring-2 ring-purple-400 z-10' : 'bg-purple-50 ring-2 ring-purple-500 z-10') 
                    : isWeekendDay 
                    ? (isDark ? 'bg-[#220710] hover:bg-[#2c0a15]' : 'bg-rose-50/70 hover:bg-rose-100/80') 
                    : (isDark ? 'bg-[#141026] hover:bg-[#1a1432]' : 'bg-white hover:bg-purple-50/40')
                }`}
              >
                {isDragTarget && (
                  <div className="absolute inset-0 bg-purple-600/30 border-2 border-dashed border-purple-300 rounded-xl flex items-center justify-center pointer-events-none z-30 backdrop-blur-[2px]">
                    <span className="text-[11px] font-black text-white bg-purple-950/90 px-2 py-1 rounded-lg border border-purple-400 shadow-lg">
                      Mover p/ {format(day, 'dd/MM')}
                    </span>
                  </div>
                )}
                <div>
                  <div className={`flex items-center justify-between pb-2 mb-2 border-b-2 ${
                    isDark ? 'border-purple-700/40' : 'border-slate-200'
                  }`}>
                    <div>
                      <p className={`text-[11px] font-black uppercase tracking-wider ${
                        isWeekendDay 
                          ? (isDark ? 'text-red-400' : 'text-rose-700') 
                          : (isDark ? 'text-purple-300' : 'text-purple-800')
                      }`}>
                        {format(day, 'EEE', { locale: ptBR })}
                      </p>
                      <p className={`text-base font-black ${
                        isCurrentDay 
                          ? (isDark ? 'text-purple-200' : 'text-purple-950') 
                          : isWeekendDay 
                          ? (isDark ? 'text-red-300' : 'text-rose-950') 
                          : (isDark ? 'text-white' : 'text-slate-900')
                      }`}>
                        {format(day, 'dd/MM')}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {!readOnly && (
                        <button
                          onClick={() => onAddOitivaForDate(dayStr)}
                          className={`p-1 rounded-lg transition-colors cursor-pointer border ${
                            isDark 
                              ? 'text-purple-300 hover:text-white hover:bg-purple-600 border-purple-400/50' 
                              : 'text-purple-900 hover:bg-purple-100 border-purple-300'
                          }`}
                          title="Adicionar oitiva neste dia"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      )}

                      <span
                        className={`inline-flex items-center justify-center font-mono font-black text-[10px] sm:text-xs px-2 py-0.5 rounded-md transition-all ${
                          dayOitivas.length > 0
                            ? (isDark ? 'bg-purple-900 text-white border-2 border-purple-400 shadow-sm' : 'bg-purple-100 text-purple-950 border-2 border-purple-400 font-black shadow-sm')
                            : isWeekendDay
                            ? (isDark ? 'text-red-400/80 bg-[#340b17]/60 border border-red-900/60' : 'text-rose-700 bg-rose-100/60 border border-rose-300')
                            : (isDark ? 'text-zinc-400 bg-purple-950/40 border border-purple-900/60' : 'text-slate-500 bg-slate-100 border border-slate-300')
                        }`}
                        title={`${dayOitivas.length} oitiva(s) agendada(s)`}
                      >
                        {String(dayOitivas.length).padStart(2, '0')}
                      </span>
                    </div>
                  </div>

                  {/* Day items (Special Dates / Feriados + Oitivas) */}
                  <div className="space-y-1.5 py-1">
                    
                    {/* CARDS DE FERIADOS (EM VERMELHO) */}
                    {daySpecialDates.map((sp) => (
                      <HolidayTooltip
                        key={sp.id}
                        specialDate={sp}
                        dateStr={dayStr}
                        isAdmin={isAdmin}
                        onOpenHolidaysModal={onOpenHolidaysModal}
                        disabled={draggedOitivaId !== null}
                      >
                        <div
                          onClick={() => {
                            if (isAdmin && onOpenHolidaysModal) {
                              onOpenHolidaysModal(dayStr);
                            }
                          }}
                          className={`p-1.5 sm:p-2 rounded-xl text-left border-2 transition-all shadow-md ${
                            isDark 
                              ? 'bg-[#240810] border-red-500 text-white' 
                              : 'bg-rose-50 border-rose-300 text-rose-950'
                          } ${
                            isAdmin ? 'cursor-pointer hover:scale-[1.02]' : 'cursor-default'
                          }`}
                        >
                          {/* CARDS DE FERIADOS (EM VERMELHO) */}
                          <div className="flex items-center justify-between gap-1 text-[10px] leading-none mb-1">
                            <span className={`font-black flex items-center gap-1 font-mono shrink-0 ${
                              isDark ? 'text-red-300' : 'text-rose-800'
                            }`}>
                              <Sparkles className={`w-2.5 h-2.5 ${isDark ? 'text-red-400' : 'text-rose-600'}`} />
                              Feriado
                            </span>
                            <span className={`text-[8px] sm:text-[9px] font-black px-1.5 py-0.5 rounded-md uppercase tracking-wider shrink-0 ${
                              isDark 
                                ? 'bg-red-950 text-red-300 border-2 border-red-500/80' 
                                : 'bg-rose-100 text-rose-900 border border-rose-300'
                            }`}>
                              {sp.type === 'ponto_facultativo' ? 'facultativo' : 'feriado'}
                            </span>
                          </div>

                          {/* Nome do Feriado em Vermelho */}
                          <div className="pt-0.5">
                            <p className={`text-xs font-black tracking-tight leading-tight break-words ${
                              isDark ? 'text-red-400' : 'text-rose-950'
                            }`}>
                              {sp.title}
                            </p>
                          </div>
                        </div>
                      </HolidayTooltip>
                    ))}

                    {/* Oitivas agendadas */}
                    {dayOitivas.map((oitiva) => {
                      const status = oitiva.status || 'Agendada';
                      const firstName = getFirstName(oitiva.personName) || oitiva.personName || 'Depoente';
                      const creatorName = getCreatorFullName(oitiva);

                      // Definir estilo de cor de fundo e borda destacada conforme o status
                      let cardClasses = isDark 
                        ? 'bg-[#1e1338] border-2 border-purple-400 text-white hover:border-purple-200 hover:bg-[#281a4b]'
                        : 'bg-white border-2 border-purple-400 text-slate-900 hover:border-purple-600 hover:bg-purple-50/70 shadow-sm';
                      let statusBadgeClasses = isDark 
                        ? 'bg-purple-950 text-purple-200 border-2 border-purple-400/80'
                        : 'bg-purple-100 text-purple-950 border border-purple-300 font-bold';

                      if (status === 'Realizada') {
                        cardClasses = isDark 
                          ? 'bg-[#062417] border-2 border-emerald-400 text-white hover:border-emerald-200 hover:bg-[#0c3624]'
                          : 'bg-emerald-50 border-2 border-emerald-400 text-emerald-950 hover:border-emerald-600 hover:bg-emerald-100/80 shadow-sm';
                        statusBadgeClasses = isDark 
                          ? 'bg-emerald-950 text-emerald-200 border-2 border-emerald-400/80'
                          : 'bg-emerald-100 text-emerald-950 border border-emerald-300 font-bold';
                      } else if (status === 'Não Compareceu') {
                        cardClasses = isDark 
                          ? 'bg-[#2f1007] border-2 border-orange-400 text-white hover:border-orange-200 hover:bg-[#43170a]'
                          : 'bg-orange-50 border-2 border-orange-400 text-orange-950 hover:border-orange-600 hover:bg-orange-100/80 shadow-sm';
                        statusBadgeClasses = isDark 
                          ? 'bg-orange-950 text-orange-200 border-2 border-orange-400/80'
                          : 'bg-orange-100 text-orange-950 border border-orange-300 font-bold';
                      } else if (status === 'Cancelada') {
                        cardClasses = isDark 
                          ? 'bg-[#290812] border-2 border-rose-400 text-white line-through opacity-90 hover:border-rose-200 hover:bg-[#3d0c1b]'
                          : 'bg-rose-50 border-2 border-rose-300 text-rose-950 line-through opacity-85 hover:bg-rose-100 shadow-sm';
                        statusBadgeClasses = isDark 
                          ? 'bg-rose-950 text-rose-200 border-2 border-rose-400/80 no-underline'
                          : 'bg-rose-100 text-rose-950 border border-rose-300 font-bold no-underline';
                      } else if (status === 'Remarcada') {
                        cardClasses = isDark 
                          ? 'bg-[#291b05] border-2 border-amber-400 text-white hover:border-amber-200 hover:bg-[#3d2908]'
                          : 'bg-amber-50 border-2 border-amber-400 text-amber-950 hover:border-amber-600 hover:bg-amber-100/80 shadow-sm';
                        statusBadgeClasses = isDark 
                          ? 'bg-amber-950 text-amber-200 border-2 border-amber-400/80'
                          : 'bg-amber-100 text-amber-950 border border-amber-300 font-bold';
                      }

                      const isBeingDragged = draggedOitivaId === oitiva.id;
                      const isCardReadOnly = readOnly || (canEditOitiva ? !canEditOitiva(oitiva) : false);

                      return (
                        <React.Fragment key={oitiva.id}>
                          {/* ========================================================================= */}
                          {/* 1. VISUALIZAÇÃO MOBILE (md:hidden) - Suporte a Swipe Horizontal            */}
                          {/* ========================================================================= */}
                          <div className="md:hidden">
                            <SwipeableOitivaCard
                              oitiva={oitiva}
                              onSelectOitiva={onSelectOitiva}
                              onQuickStatusChange={isCardReadOnly ? undefined : onQuickStatusChange}
                              onToggleIntimationSent={isCardReadOnly ? undefined : onToggleIntimationSent}
                              onOpenWhatsApp={isCardReadOnly ? undefined : onOpenWhatsApp}
                              onDeleteOitiva={isCardReadOnly ? undefined : onDeleteOitiva}
                              onRescheduleOitiva={isCardReadOnly ? undefined : onRescheduleOitiva}
                              readOnly={isCardReadOnly}
                            />
                          </div>

                          {/* ========================================================================= */}
                          {/* 2. VISUALIZAÇÃO DESKTOP (hidden md:block) - Mantida 100% Intacta          */}
                          {/* ========================================================================= */}
                          <div className="hidden md:block">
                            <OitivaTooltip
                              oitiva={oitiva}
                              onSelectOitiva={onSelectOitiva}
                              onQuickStatusChange={isCardReadOnly ? undefined : onQuickStatusChange}
                              onToggleIntimationSent={isCardReadOnly ? undefined : onToggleIntimationSent}
                              onOpenWhatsApp={isCardReadOnly ? undefined : onOpenWhatsApp}
                              readOnly={isCardReadOnly}
                              disabled={draggedOitivaId !== null}
                            >
                              <div
                                draggable={!isCardReadOnly}
                                onDragStart={(e) => {
                                  if (isCardReadOnly) return;
                                  e.dataTransfer.setData('text/plain', oitiva.id);
                                  e.dataTransfer.effectAllowed = 'move';
                                  setGlobalTooltipDragActive(true);
                                  setDraggedOitivaId(oitiva.id);
                                }}
                                onDragEnd={() => {
                                  setDraggedOitivaId(null);
                                  setDragOverDay(null);
                                  setGlobalTooltipDragActive(false);
                                }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  hapticSelection();
                                  onSelectOitiva(oitiva);
                                }}
                                className={`p-1.5 sm:p-2 rounded-xl text-left border-2 ${isCardReadOnly ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'} transition-all hover:scale-[1.02] shadow-md select-none ${
                                  isBeingDragged ? 'opacity-40 ring-2 ring-purple-300 scale-95' : ''
                                } ${cardClasses}`}
                                title={
                                  isCardReadOnly
                                    ? !readOnly
                                      ? 'Somente leitura • Criada por outro policial (clique para ver detalhes)'
                                      : 'Clique para ver detalhes'
                                    : 'Clique para detalhes ou arraste para outro dia'
                                }
                              >
                                {/* Linha Superior: Horário com Grande Destaque Visual + Modalidade + Status Badge */}
                                <div className="flex items-center justify-between gap-1 mb-1">
                                  <span 
                                    className={`inline-flex items-center gap-1 font-mono font-black text-[11px] sm:text-xs px-2 py-0.5 rounded-lg shadow-md shrink-0 tracking-tight ${
                                      isDark 
                                        ? 'bg-black/85 text-amber-300 border border-amber-400/80' 
                                        : 'bg-amber-100 text-amber-950 border border-amber-400 font-bold'
                                    }`}
                                    title={`Horário marcado: ${oitiva.time || 'Não definido'}`}
                                  >
                                    <Clock className={`w-3 h-3 shrink-0 ${isDark ? 'text-amber-400' : 'text-amber-800'}`} />
                                    {oitiva.time || '--:--'}
                                  </span>
                                  <div className="flex items-center gap-1 min-w-0">
                                    {!readOnly && isCardReadOnly && (
                                      <span
                                        className={`p-0.5 rounded border shrink-0 ${
                                          isDark ? 'bg-sky-950/90 border-sky-400/70 text-sky-300' : 'bg-sky-100 border-sky-300 text-sky-900'
                                        }`}
                                        title="Somente leitura (criada por outro policial)"
                                      >
                                        <Lock className="w-2.5 h-2.5" />
                                      </span>
                                    )}
                                    {oitiva.modality === 'Videoconferência' && (
                                      <Video className={`w-3 h-3 shrink-0 ${isDark ? 'text-cyan-300' : 'text-cyan-700'}`} title="Videoconferência" />
                                    )}
                                    <span className={`text-[8px] sm:text-[9px] font-black px-1.5 py-0.5 rounded-md uppercase tracking-wider shrink-0 ${statusBadgeClasses}`}>
                                      {status.toLowerCase()}
                                    </span>
                                  </div>
                                </div>

                                {/* Linha Principal: Primeiro Nome (Sem truncar, quebrando linhas se necessário) e Tag de Papel */}
                                <div className="flex items-center justify-between gap-1 pt-0.5 min-w-0">
                                  <p className={`text-xs font-black tracking-tight leading-tight break-words min-w-0 flex-1 ${
                                    isDark ? 'text-white' : 'text-slate-900'
                                  }`}>
                                    {firstName}
                                  </p>
                                  {oitiva.role && (
                                    <span className={`text-[8px] font-bold px-1 py-0.2 rounded shrink-0 max-w-[65px] truncate ${
                                      isDark ? 'bg-black/60 text-white/90 border border-white/30' : 'bg-slate-200 text-slate-900 border border-slate-300 font-bold'
                                    }`} title={oitiva.role}>
                                      {oitiva.role}
                                    </span>
                                  )}
                                </div>

                                {/* Policial que criou a oitiva */}
                                {creatorName && (
                                  <div
                                    className={`mt-1 pt-1 border-t flex items-start gap-1 text-[9.5px] leading-tight font-bold ${
                                      isDark ? 'border-white/15 text-purple-200/95' : 'border-slate-300/80 text-slate-800'
                                    }`}
                                    title={`Criado por (Policial): ${creatorName}`}
                                  >
                                    <User className={`w-2.5 h-2.5 shrink-0 mt-0.5 ${isDark ? 'text-purple-300' : 'text-purple-700'}`} />
                                    <span className="break-words min-w-0 flex-1">{creatorName}</span>
                                  </div>
                                )}
                              </div>
                            </OitivaTooltip>
                          </div>
                        </React.Fragment>
                      );
                    })}

                    {!readOnly && dayOitivas.length === 0 && daySpecialDates.length === 0 && (
                      <div 
                        onClick={() => onAddOitivaForDate(dayStr)}
                        className={`py-6 text-center text-xs border-2 border-dashed rounded-xl cursor-pointer transition-all ${
                          isDark 
                            ? 'text-purple-300 font-bold hover:text-white border-purple-700/50 hover:border-purple-400 bg-purple-950/20 hover:bg-purple-950/40' 
                            : 'text-purple-950 font-black hover:bg-purple-100 border-purple-300 bg-purple-50'
                        }`}
                      >
                        + Agendar
                      </div>
                    )}
                  </div>
                </div>

                <div className={`pt-2 flex items-center justify-between text-[10px] ${isDark ? 'text-zinc-400' : 'text-slate-600'}`}>
                  {daySpecialDates.length > 0 ? (
                    <span className={`font-bold ${isDark ? 'text-red-400' : 'text-rose-700'}`}>
                      {daySpecialDates.length === 1 ? daySpecialDates[0].title : `${daySpecialDates.length} marcas`}
                    </span>
                  ) : <span></span>}
                  <span className="font-bold">
                    {dayOitivas.length} {dayOitivas.length === 1 ? 'oitiva' : 'oitivas'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

      </div>
    </div>
  );
};

