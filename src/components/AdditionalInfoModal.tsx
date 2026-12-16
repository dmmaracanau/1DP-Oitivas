import React, { useState, useEffect } from 'react';
import { X, FilePlus2, Check, Trash2, Info, Sparkles } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { ActionTooltip } from './ActionTooltip';

interface AdditionalInfoModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialValue: string;
  onSave: (value: string) => void;
}

const QUICK_SNIPPETS = [
  'Solicita-se que o(a) intimado(a) compareça munido(a) de comprovante de residência atualizado e cópia dos documentos pertinentes aos fatos.',
  'Caso deseje, o(a) intimado(a) poderá comparecer acompanhado(a) de advogado(a) regularmente inscrito(a) na OAB.',
  'Trazer mídias digitais, conversas, recibos ou outros elementos informativos que auxiliem no esclarecimento dos fatos investigados.',
  'O não comparecimento injustificado poderá acarretar as medidas legais cabíveis nos termos do Código de Processo Penal.'
];

export const AdditionalInfoModal: React.FC<AdditionalInfoModalProps> = ({
  isOpen,
  onClose,
  initialValue,
  onSave
}) => {
  const { isDark } = useTheme();
  const [text, setText] = useState(initialValue || '');

  useEffect(() => {
    if (isOpen) {
      setText(initialValue || '');
    }
  }, [isOpen, initialValue]);

  if (!isOpen) return null;

  const handleAppendSnippet = (snippet: string) => {
    setText((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return snippet;
      return `${trimmed}\n${snippet}`;
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(text.trim());
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[75] flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm no-print">
      <div
        className={`border-2 rounded-3xl w-[95vw] max-w-2xl overflow-hidden shadow-2xl animate-in fade-in zoom-in-95 duration-200 flex flex-col max-h-[92vh] ${
          isDark
            ? 'bg-[#151124] border-amber-500/70 shadow-amber-950/60 text-white'
            : 'bg-white border-amber-500 shadow-slate-300 text-slate-900'
        }`}
      >
        {/* Header */}
        <div
          className={`p-4 sm:p-5 border-b-2 flex items-center justify-between shrink-0 ${
            isDark
              ? 'bg-[#1a142c] border-amber-500/30'
              : 'bg-amber-50 border-amber-200'
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-2xl border-2 flex items-center justify-center shadow-md ${
                isDark
                  ? 'bg-gradient-to-br from-amber-500 to-orange-700 border-amber-300/60 text-white'
                  : 'bg-amber-200 border-amber-400 text-amber-950'
              }`}
            >
              <FilePlus2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className={`text-base font-bold tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
                Adicionar Informações ao Mandado (PDF)
              </h3>
              <p className={`text-xs ${isDark ? 'text-amber-200/80' : 'text-amber-900'}`}>
                Texto extra inserido no corpo oficial da intimação
              </p>
            </div>
          </div>

          <ActionTooltip
            title="Fechar Informações"
            description="Fechar editor de informações adicionais do mandado."
            accent="red"
          >
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar Informações"
              className="mandado-toolbar-btn mandado-btn-red w-10 h-10 shrink-0"
            >
              <X className="w-5 h-5 stroke-[2.5]" />
            </button>
          </ActionTooltip>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1">
          {/* Position preview indicator */}
          <div
            className={`p-3 rounded-2xl border text-xs space-y-1.5 ${
              isDark
                ? 'bg-[#0f0b1b] border-purple-800/50 text-zinc-300'
                : 'bg-slate-50 border-slate-300 text-slate-800'
            }`}
          >
            <div className={`flex items-center gap-1.5 font-bold text-[11px] ${isDark ? 'text-purple-300' : 'text-purple-900'}`}>
              <Info className="w-3.5 h-3.5 shrink-0" />
              <span>Posição exata no documento PDF:</span>
            </div>
            <p className={`text-[11px] italic opacity-80 ${isDark ? 'text-zinc-400' : 'text-slate-600'}`}>
              &quot;...situado(a) na AVENIDA VI, Nº 410, CONJUNTO JEREISSATE I, CEP 61.900-670, MARACANAÚ/CE, tel. (85) 3101-7344.&quot;
            </p>
            <div
              className={`px-2.5 py-1.5 rounded-lg border border-dashed text-[11px] space-y-0.5 ${
                isDark
                  ? 'bg-amber-500/15 border-amber-400/60 text-amber-200'
                  : 'bg-amber-100 border-amber-500 text-amber-950'
              }`}
            >
              <div className="font-bold text-[12px]">Informações Adicionais:</div>
              <div className="font-bold">aqui irá aparecer o conteúdo do seu texto em negrito e destaque...</div>
            </div>
            <p className={`text-[11px] italic opacity-80 ${isDark ? 'text-zinc-400' : 'text-slate-600'}`}>
              &quot;O intimado deverá comparecer no dia ___, às ___ hrs, para oitiva em procedimento policial.&quot;
            </p>
          </div>

          {/* Textarea */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className={`text-xs font-bold ${isDark ? 'text-zinc-200' : 'text-slate-800'}`}>
                Conteúdo das Informações Adicionais:
              </label>
              <span className={`text-[11px] font-mono ${isDark ? 'text-zinc-400' : 'text-slate-600'}`}>
                {text.length} caracteres
              </span>
            </div>
            <textarea
              autoFocus
              rows={5}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Digite aqui as orientações, documentos solicitados ou observações específicas para constar neste Mandado de Intimação..."
              className={`w-full border-2 rounded-2xl px-4 py-3 text-sm leading-relaxed focus:outline-none transition-colors resize-y min-h-[120px] ${
                isDark
                  ? 'bg-[#0e0a19] border-purple-800/60 focus:border-amber-400 text-white placeholder:text-zinc-500'
                  : 'bg-white border-slate-300 focus:border-amber-600 text-slate-900 placeholder:text-slate-400'
              }`}
            />
          </div>

          {/* Quick Snippets */}
          <div className="space-y-1.5">
            <span className={`text-[11px] font-bold flex items-center gap-1.5 ${isDark ? 'text-amber-300' : 'text-amber-950'}`}>
              <Sparkles className="w-3.5 h-3.5" />
              <span>Sugestões rápidas (clique para adicionar ao texto):</span>
            </span>
            <div className="grid grid-cols-1 gap-1.5">
              {QUICK_SNIPPETS.map((snippet, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleAppendSnippet(snippet)}
                  className={`text-left px-3 py-2 rounded-xl border text-[11px] leading-snug transition-all cursor-pointer ${
                    isDark
                      ? 'bg-[#1b152d] hover:bg-amber-500/15 border-purple-900/50 hover:border-amber-400/60 text-zinc-200'
                      : 'bg-slate-50 hover:bg-amber-50 border-slate-200 hover:border-amber-400 text-slate-800'
                  }`}
                >
                  + {snippet}
                </button>
              ))}
            </div>
          </div>

          {/* Actions */}
          <div className={`pt-3 border-t flex items-center justify-between gap-2 flex-wrap ${isDark ? 'border-purple-900/40' : 'border-slate-200'}`}>
            <button
              type="button"
              onClick={() => setText('')}
              disabled={!text}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer disabled:opacity-40 ${
                isDark
                  ? 'bg-rose-950/40 hover:bg-rose-900/60 text-rose-300 border-rose-500/40'
                  : 'bg-rose-50 hover:bg-rose-100 text-rose-900 border-rose-300'
              }`}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Limpar Texto</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className={`px-4 py-2.5 rounded-xl border-2 text-xs font-bold transition-colors cursor-pointer ${
                  isDark
                    ? 'border-purple-900/60 bg-[#161226] text-zinc-300 hover:text-white'
                    : 'border-slate-300 bg-slate-100 text-slate-800 hover:bg-slate-200'
                }`}
              >
                Cancelar
              </button>
              <button
                type="submit"
                className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-extrabold shadow-lg border-2 transition-all cursor-pointer ${
                  isDark
                    ? 'bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-black border-amber-300 shadow-amber-950/70'
                    : 'bg-amber-300 hover:bg-amber-400 text-amber-950 border-amber-500 shadow-amber-200/70'
                }`}
              >
                <Check className="w-4 h-4 stroke-[2.5]" />
                <span>Aplicar ao PDF</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
