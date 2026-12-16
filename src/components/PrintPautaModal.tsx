import React, { useState } from 'react';
import { X, Printer, Calendar, FileText, Download, HardDrive, Mail } from 'lucide-react';
import { Oitiva, UserProfile } from '../types/oitiva';
import { formatDateBR, resolveOipInitials } from '../utils/formatters';
import { OfficialCeHeader } from './OfficialCeHeader';
import { ActionTooltip } from './ActionTooltip';

interface PrintPautaModalProps {
  isOpen: boolean;
  onClose: () => void;
  oitivas: Oitiva[];
  currentDate: Date;
  user?: UserProfile | null;
  onOpenWorkspaceWithPauta?: (tab: 'drive' | 'gmail') => void;
  readOnly?: boolean;
}

export const PrintPautaModal: React.FC<PrintPautaModalProps> = ({
  isOpen,
  onClose,
  oitivas,
  currentDate,
  user,
  onOpenWorkspaceWithPauta,
  readOnly = false
}) => {
  const [selectedDate, setSelectedDate] = useState(
    new Date().toISOString().split('T')[0]
  );
  const [filterMode, setFilterMode] = useState<'day' | 'all'>('day');

  if (!isOpen) return null;

  const filteredOitivas = (filterMode === 'day' 
    ? oitivas.filter(o => o.date === selectedDate)
    : oitivas
  ).sort((a, b) => {
    const dateComp = (a.date || '').localeCompare(b.date || '');
    if (dateComp !== 0) return dateComp;
    return (a.time || '').localeCompare(b.time || '');
  });

  const handlePrint = () => {
    window.print();
  };

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-sm overflow-y-auto print-modal-backdrop"
      // Note: Backdrop click close removed per user specification
    >
      <div className="bg-[#120f1e] border-2 border-purple-600/60 rounded-3xl w-[95vw] max-w-[95vw] h-[95vh] max-h-[95vh] overflow-hidden shadow-2xl shadow-purple-950/80 my-auto flex flex-col print-modal-container">
        
        {/* Modal Controls (Hidden in print) */}
        <div className="p-4 border-b-2 border-purple-900/50 bg-[#161226] flex items-center justify-between no-print shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-purple-950 border-2 border-purple-500/50 flex items-center justify-center text-purple-300">
              <Printer className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white tracking-tight">
                Pauta Oficial de Oitivas para Impressão
              </h2>
              <p className="text-xs text-purple-300/80">
                Gere a folha de pauta para o cartório e salas de audiência.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap justify-end">
            {!readOnly && onOpenWorkspaceWithPauta && (
              <>
                <ActionTooltip
                  title="Salvar Pauta no Google Drive"
                  description="Abre a integração com o Google Drive para arquivar a pauta oficial na nuvem."
                  icon={<HardDrive className="w-3.5 h-3.5" />}
                  accent="gold"
                >
                  <button
                    id="pauta-export-drive-btn"
                    type="button"
                    onClick={() => onOpenWorkspaceWithPauta('drive')}
                    aria-label="Salvar Pauta no Google Drive"
                    className="mandado-toolbar-btn mandado-btn-gold w-10 h-10"
                  >
                    <HardDrive className="w-4 h-4" />
                  </button>
                </ActionTooltip>

                <ActionTooltip
                  title="Enviar Pauta por Gmail"
                  description="Prepara o envio da pauta oficial de oitivas por e-mail através do Gmail."
                  icon={<Mail className="w-3.5 h-3.5" />}
                  accent="orange"
                >
                  <button
                    id="pauta-send-gmail-btn"
                    type="button"
                    onClick={() => onOpenWorkspaceWithPauta('gmail')}
                    aria-label="Enviar Pauta por Gmail"
                    className="mandado-toolbar-btn mandado-btn-orange w-10 h-10"
                  >
                    <Mail className="w-4 h-4" />
                  </button>
                </ActionTooltip>

                <div className="w-px h-7 mx-0.5 bg-purple-500/30" />
              </>
            )}

            <ActionTooltip
              title="Imprimir Pauta / Salvar PDF"
              description="Abre a janela de impressão do navegador com a pauta oficial formatada para impressão ou PDF."
              icon={<Printer className="w-3.5 h-3.5" />}
              accent="blue"
            >
              <button
                type="button"
                onClick={handlePrint}
                aria-label="Imprimir Pauta Oficial"
                className="mandado-toolbar-btn mandado-btn-blue w-10 h-10"
              >
                <Printer className="w-4 h-4" />
              </button>
            </ActionTooltip>

            <div className="w-px h-7 mx-0.5 bg-purple-500/30" />

            <ActionTooltip
              title="Fechar Janela"
              description="Fecha a pré-visualização da pauta oficial e retorna à agenda."
              icon={<X className="w-3.5 h-3.5" />}
              accent="red"
            >
              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar janela"
                className="mandado-toolbar-btn mandado-btn-red w-10 h-10"
              >
                <X className="w-4 h-4" />
              </button>
            </ActionTooltip>
          </div>
        </div>

        {/* Filter bar (Hidden in print) */}
        <div className="p-4 bg-[#0e0c18] border-b border-purple-900/20 flex flex-wrap items-center gap-3 text-xs no-print">
          <span className="text-zinc-400 font-medium">Exibir:</span>
          <button
            onClick={() => setFilterMode('day')}
            className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
              filterMode === 'day' ? 'bg-purple-600 text-white' : 'bg-[#181426] text-zinc-400'
            }`}
          >
            Pauta por Dia
          </button>
          <button
            onClick={() => setFilterMode('all')}
            className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
              filterMode === 'all' ? 'bg-purple-600 text-white' : 'bg-[#181426] text-zinc-400'
            }`}
          >
            Todas as Agendadas
          </button>

          {filterMode === 'day' && (
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="bg-[#181426] border border-purple-900/40 text-zinc-200 px-3 py-1 rounded-lg text-xs"
            />
          )}
        </div>

        {/* PRINTABLE SHEET */}
        <div className="p-8 bg-white text-black print-page max-h-[70vh] overflow-y-auto print:max-h-none print:overflow-visible print:p-0">
          {/* Official Header Image (Exact from Drive) */}
          <OfficialCeHeader scale={80} className="mb-4" />

          {/* Document Title */}
          <div className="text-center border-b-2 border-black pb-3 mb-6">
            <h3 className="text-base font-black uppercase tracking-tight text-black font-sans">
              PAUTA DE OITIVAS E DEPOIMENTOS
            </h3>
            <p className="text-xs font-semibold text-zinc-800 mt-1 font-sans">
              {filterMode === 'day' ? `Data: ${formatDateBR(selectedDate)}` : 'Relação Geral de Oitivas'}
            </p>
          </div>

          {/* Table */}
          {filteredOitivas.length > 0 ? (
            <table className="w-full text-left text-xs border-collapse border border-zinc-400 mb-8">
              <thead>
                <tr className="bg-zinc-100 border-b border-zinc-400 text-zinc-800 font-bold uppercase text-[10px]">
                  <th className="p-2 border border-zinc-400 w-16 text-center">Hora</th>
                  <th className="p-2 border border-zinc-400">Pessoa a ser Ouvida (Depoente)</th>
                  <th className="p-2 border border-zinc-400 w-24">Condição</th>
                  <th className="p-2 border border-zinc-400 w-28">Procedimento</th>
                  <th className="p-2 border border-zinc-400 w-28">Local / Sala</th>
                  <th className="p-2 border border-zinc-400 w-24 text-center">Status</th>
                  <th className="p-2 border border-zinc-400 w-32 text-center">Assinatura / Visto</th>
                </tr>
              </thead>
              <tbody>
                {filteredOitivas.map((item, idx) => (
                  <tr key={item.id} className="border-b border-zinc-300">
                    <td className="p-2 border border-zinc-300 font-mono font-bold text-center">
                      {item.time || '--:--'}
                    </td>
                    <td className="p-2 border border-zinc-300">
                      <div className="font-bold text-black">{item.personName}</div>
                      {item.cpf && <div className="text-[10px] text-zinc-600 font-mono">CPF: {item.cpf}</div>}
                      {item.phone && <div className="text-[10px] text-zinc-600">Tel: {item.phone}</div>}
                    </td>
                    <td className="p-2 border border-zinc-300 font-medium">
                      {item.role || 'Oitiva'}
                    </td>
                    <td className="p-2 border border-zinc-300">
                      <div className="font-semibold">{item.procedureNumber || 'S/N'}</div>
                      <div className="text-[9px] text-zinc-500">{item.procedureType || ''}</div>
                    </td>
                    <td className="p-2 border border-zinc-300 text-[11px]">
                      {item.locationOrLink || item.modality || 'Presencial'}
                    </td>
                    <td className="p-2 border border-zinc-300 text-center font-semibold">
                      {item.status}
                    </td>
                    <td className="p-2 border border-zinc-300 text-center">
                      <div className="border-b border-zinc-400 w-full h-6"></div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="text-center py-12 text-zinc-500 italic">
              Nenhuma oitiva agendada para os critérios selecionados.
            </div>
          )}

          {/* Signatures block */}
          <div className="grid grid-cols-2 gap-12 mt-12 pt-8 border-t border-zinc-300 text-center text-xs">
            <div>
              <div className="border-t border-black w-3/4 mx-auto pt-1 font-bold">
                Autoridade Policial / Delegado(a)
              </div>
              <p className="text-[10px] text-zinc-600">Delegacia Metropolitana de Maracanaú</p>
            </div>

            <div>
              <div className="border-t border-black w-3/4 mx-auto pt-1 font-bold">
                Escrivão(ã) / Cartório de Oitivas
              </div>
              <p className="text-[10px] text-zinc-600">
                Responsável pelo Registro{user ? ` • OIP: ${resolveOipInitials(user, 'Cartório')}` : ''}
              </p>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
};
