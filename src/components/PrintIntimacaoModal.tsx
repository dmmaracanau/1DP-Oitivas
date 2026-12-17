import React, { useState, useEffect } from 'react';
import { 
  X, 
  Printer, 
  Copy, 
  Check, 
  FileText, 
  Edit3, 
  Download,
  MessageCircle,
  UserCheck,
  Hash,
  FilePlus2
} from 'lucide-react';
import { Oitiva, UserProfile } from '../types/oitiva';
import { 
  formatDateExtenso, 
  resolveOipInitials, 
  formatAddressCompleto,
  calculateAttemptNumber,
  formatIntimationNumberDisplay,
  buildOitivaPdfFileName
} from '../utils/formatters';
import { OfficialCeHeader } from './OfficialCeHeader';
import { DelegadoSelectorModal } from './DelegadoSelectorModal';
import { WhatsAppShareModal } from './WhatsAppShareModal';
import { IntimationNumberPromptModal } from './IntimationNumberPromptModal';
import { AdditionalInfoModal } from './AdditionalInfoModal';
import { ActionTooltip } from './ActionTooltip';
import { DelegadoInfo, delegadoService } from '../services/delegadoService';
import { downloadMandadoPdf, MandadoPdfData } from '../utils/pdfGenerator';
import { oitivaService, DEFAULT_SHARED_GUEST_UID } from '../services/oitivaService';
import { useTheme } from '../context/ThemeContext';

interface PrintIntimacaoModalProps {
  isOpen: boolean;
  onClose: () => void;
  oitiva: Oitiva | null;
  user: UserProfile | null;
  onMarkIntimationSent?: (oitivaId: string) => void;
  readOnly?: boolean;
}

export const PrintIntimacaoModal: React.FC<PrintIntimacaoModalProps> = ({
  isOpen,
  onClose,
  oitiva,
  user,
  onMarkIntimationSent,
  readOnly = false
}) => {
  const { isDark } = useTheme();
  const currentYear = new Date().getFullYear();

  // Editable fields for custom adjustments before printing or downloading
  const [procedureRef, setProcedureRef] = useState('');
  const [oipInitials, setOipInitials] = useState('');
  const [intimationNumber, setIntimationNumber] = useState(`01/${currentYear}`);
  const [attemptNumber, setAttemptNumber] = useState<number>(1);
  const [personName, setPersonName] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [additionalInfo, setAdditionalInfo] = useState('');
  const [dateFormatted, setDateFormatted] = useState('');
  const [timeFormatted, setTimeFormatted] = useState('');
  const [officerName, setOfficerName] = useState('');
  const [officerMatricula, setOfficerMatricula] = useState('');
  const [officerCargo, setOfficerCargo] = useState('Delegado de Polícia Civil');
  
  const [copied, setCopied] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [isAdditionalInfoModalOpen, setIsAdditionalInfoModalOpen] = useState(false);
  const [isDelegadoModalOpen, setIsDelegadoModalOpen] = useState(false);
  const [isWhatsAppModalOpen, setIsWhatsAppModalOpen] = useState(false);
  const [isPromptModalOpen, setIsPromptModalOpen] = useState(false);

  useEffect(() => {
    if (oitiva) {
      // Procedure Ref
      const ref = oitiva.procedureNumber
        ? (oitiva.procedureType ? `${oitiva.procedureType} nº ${oitiva.procedureNumber}` : oitiva.procedureNumber)
        : '';
      setProcedureRef(ref);

      // OIP Initials
      setOipInitials(resolveOipInitials(user, oitiva.clerkName || 'Policial'));

      // Intimation Number and Attempt Count
      const initialIntimationNum = formatIntimationNumberDisplay(oitiva.intimationNumber);
      setIntimationNumber(initialIntimationNum);
      const calculatedAttempt = calculateAttemptNumber(oitiva);
      setAttemptNumber(calculatedAttempt);

      // Person Name
      setPersonName(oitiva.personName || '');

      // Address
      const addr = formatAddressCompleto(oitiva);
      setAddress(addr);

      // Phone
      setPhone(oitiva.phone || '');

      // Additional Info
      setAdditionalInfo(oitiva.intimationAdditionalInfo || '');

      // Date formatted
      setDateFormatted(formatDateExtenso(oitiva.date));

      // Time formatted
      setTimeFormatted(oitiva.time || '');

      // Delegado Name & Matricula sincronizados com o catálogo de Delegados
      const targetOfficerName = oitiva.officerName || 'Fernando Moretto Nachtigall';
      const allDelegados = delegadoService.getDelegados();
      const matched = allDelegados.find(d => d.nome.toLowerCase() === targetOfficerName.toLowerCase());

      if (matched) {
        setOfficerName(matched.nome);
        setOfficerMatricula(matched.matricula ? `Mat. ${matched.matricula}` : '');
        setOfficerCargo(matched.cargo || 'Delegado de Polícia Civil');
      } else {
        setOfficerName(targetOfficerName);
        setOfficerMatricula(user?.registrationNumber ? `Mat. ${user.registrationNumber}` : 'Mat. 301.942-1-0');
        setOfficerCargo('Delegado de Polícia Civil');
      }
    }
  }, [oitiva, user, isOpen, currentYear]);

  if (!isOpen || !oitiva) return null;

  const handleSelectDelegado = (delegado: DelegadoInfo) => {
    setOfficerName(delegado.nome);
    setOfficerMatricula(delegado.matricula ? `Mat. ${delegado.matricula}` : '');
    setOfficerCargo(delegado.cargo || 'Delegado de Polícia Civil');
  };

  const handleSaveAdditionalInfo = async (newInfo: string) => {
    if (readOnly) return;
    setAdditionalInfo(newInfo);
    if (oitiva) {
      try {
        const currentUid = oitiva.uid || user?.uid || DEFAULT_SHARED_GUEST_UID;
        await oitivaService.update(oitiva.id, { intimationAdditionalInfo: newInfo }, currentUid);
      } catch (err) {
        console.warn('Não foi possível persistir informações adicionais no banco:', err);
      }
    }
  };

  const executeDownloadPdf = async (num: string, attempt: number) => {
    const finalNumber = formatIntimationNumberDisplay(num);
    setIntimationNumber(finalNumber);
    setAttemptNumber(attempt);

    // Save intimation number and additional info on oitiva in background (skipped in readOnly)
    if (!readOnly && oitiva) {
      try {
        const currentUid = oitiva.uid || user?.uid || DEFAULT_SHARED_GUEST_UID;
        await oitivaService.update(
          oitiva.id,
          { intimationNumber: finalNumber, attemptNumber: attempt, intimationAdditionalInfo: additionalInfo.trim() },
          currentUid
        );
      } catch (err) {
        console.warn('Não foi possível persistir número da intimação no banco:', err);
      }
    }

    const data: MandadoPdfData = {
      procedureRef,
      oipInitials,
      intimationNumber: finalNumber,
      attemptNumber: attempt,
      personName,
      address,
      phone,
      additionalInfo: additionalInfo.trim(),
      dateRaw: oitiva.date || '',
      dateFormatted,
      timeFormatted,
      officerName,
      officerMatricula,
      officerCargo
    };

    const fileName = buildOitivaPdfFileName({
      personName,
      date: oitiva.date,
      dateFormatted,
      intimationNumber: finalNumber,
      oipInitials,
      attemptNumber: attempt
    });
    await downloadMandadoPdf(data, fileName);
    
    setDownloaded(true);
    setTimeout(() => setDownloaded(false), 3000);

    if (!readOnly && onMarkIntimationSent && oitiva) {
      onMarkIntimationSent(oitiva.id);
    }
  };

  const handleOpenDownloadPrompt = () => {
    if (readOnly) {
      executeDownloadPdf(intimationNumber, attemptNumber);
      return;
    }
    setIsPromptModalOpen(true);
  };

  const handleConfirmPrompt = (num: string, attempt: number) => {
    setIsPromptModalOpen(false);
    executeDownloadPdf(num, attempt);
  };

  const handlePrintBrowser = () => {
    if (!readOnly && onMarkIntimationSent && oitiva) {
      onMarkIntimationSent(oitiva.id);
    }
    const previousTitle = document.title;
    const pdfBaseTitle = buildOitivaPdfFileName({
      personName,
      date: oitiva.date,
      dateFormatted,
      intimationNumber,
      oipInitials,
      attemptNumber
    }).replace(/\.pdf$/i, '');

    document.title = pdfBaseTitle;
    const restoreTitle = () => {
      document.title = previousTitle;
      window.removeEventListener('afterprint', restoreTitle);
    };
    window.addEventListener('afterprint', restoreTitle);
    window.print();
    setTimeout(restoreTitle, 1500);
  };

  const handleCopyText = () => {
    const fullText = `MANDADO DE INTIMAÇÃO
INTIMAÇÃO ${intimationNumber}

Ref.: ${procedureRef || '_______________________'}
OIP: ${oipInitials || '____________'}

A Polícia Civil do Estado do Ceará, por intermédio do Delegado de Polícia Civil abaixo assinado, no uso de suas atribuições legais,

DETERMINA, ao(à) Oficial(a) Investigador(a) de Polícia Civil ou a quem este mandado for entregue, que proceda à INTIMAÇÃO de: ${personName || '______________________________________________________'},
residente em: ${address || '___________________________________________________________________'},
telefone: ${phone || '(  ) __________-_________'}, para comparecer à 1ª DELEGACIA DE POLICIA CIVIL DE MARACANAÚ, situado(a) na AVENIDA VI, Nº 410, CONJUNTO JEREISSATE I, CEP 61.900-670, MARACANAÚ/CE, tel. (85) 3101-7344.
${additionalInfo.trim() ? `\nInformações Adicionais:\n${additionalInfo.trim()}\n` : ''}
O intimado deverá comparecer no dia ${dateFormatted}, às ${timeFormatted ? `${timeFormatted} hrs` : '_____:_____ hrs'}, para oitiva em procedimento policial.

TRAZER DOCUMENTO DE IDENTIFICAÇÃO E VIA DA INTIMAÇÃO.
${attemptNumber}ª TENTATIVA DE INTIMAÇÃO

Atenciosamente,

_____________________________________
${officerName || 'Fernando Moretto Nachtigall'}
${officerMatricula ? `${officerMatricula} - ` : ''}${officerCargo || 'Delegado de Polícia Civil'}

INTIMADO(A): Recebi uma via deste mandado em _____/______/_______
Assinatura Intimado(a): _________________________________________
( ) Não reside no endereço.      ( ) Pessoa não foi encontrada.
( ) Endereço inexistente.       ( ) Recusou-se a assinar ou a receber.

Policial encarregado: ___________________________________ em ______/______/_______

1ª Delegacia de Maracanaú – Polícia Civil do Estado do Ceará | Av. VI, 410, Jereissati I, Maracanaú/CE, CEP: 61.900-670, Fone: (85) 3101-7344 | Email: 1dpmaracanau@pc.ce.gov.br | Site: www.policiacivil.ce.gov.br`;

    navigator.clipboard.writeText(fullText);
    setCopied(true);
    setTimeout(() => setCopied(false), 3000);
  };

  return (
    <>
      <div 
        className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-sm overflow-y-auto print-modal-backdrop"
        // Note: Backdrop click close removed per user specification
      >
        <div className="bg-[#120f1e] border-2 border-purple-900/60 rounded-3xl w-[95vw] max-w-[95vw] h-[95vh] max-h-[95vh] overflow-hidden shadow-2xl shadow-purple-950/80 my-auto flex flex-col print-modal-container">
          
          {/* Modal Controls Header (Hidden in Print) */}
          <div className="px-4 py-3.5 border-b-2 border-purple-900/40 bg-[#161226] flex items-center justify-between no-print shrink-0 flex-wrap gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-purple-600 to-purple-950 border-2 border-purple-400/40 flex items-center justify-center text-purple-200 shadow-md shrink-0">
                <FileText className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-base font-bold text-white tracking-tight">
                    Mandado de Intimação Oficial
                  </h2>
                  <span className="px-2 py-0.5 text-[10px] font-bold bg-purple-500/20 text-purple-300 border border-purple-500/40 rounded-full font-mono">
                    INTIMAÇÃO {intimationNumber}
                  </span>
                  <span className="px-2 py-0.5 text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40 rounded-full">
                    {attemptNumber}ª Tentativa
                  </span>
                  {readOnly && (
                    <span className="px-2 py-0.5 text-[10px] font-black bg-sky-950 text-sky-200 border border-sky-400 rounded-full">
                      SOMENTE LEITURA
                    </span>
                  )}
                </div>
                <p className="text-xs text-zinc-400 truncate">
                  1ª Delegacia Metropolitana de Maracanaú • PCCE
                </p>
              </div>
            </div>

            {/* Action Toolbar: Reordenada por grupo lógico, colorida e apenas ícones (exceto Nº da Intimação) */}
            <div className="flex items-center gap-2 flex-wrap justify-end">
              {!readOnly && (
                <>
                  {/* Grupo 1: Configuração e Edição do Mandado */}
                  <div className="flex items-center gap-2">
                    {/* Nº da Intimação — Roxo (único botão com texto indicando o número atual) */}
                    <ActionTooltip
                      title="Número da Intimação"
                      description="Altera o número oficial da intimação (NN/AAAA) e a quantidade de tentativas exibidas no mandado."
                      icon={<Hash className="w-3.5 h-3.5" />}
                      accent="purple"
                      statusLabel={`${attemptNumber}ª Tentativa`}
                    >
                      <button
                        type="button"
                        onClick={() => setIsPromptModalOpen(true)}
                        aria-label={`Número da Intimação atual: ${intimationNumber}`}
                        className="mandado-toolbar-btn mandado-btn-purple h-10 px-3 gap-1.5 text-xs font-mono tracking-tight"
                      >
                        <Hash className="w-3.5 h-3.5 shrink-0" />
                        <span>Nº {intimationNumber}</span>
                      </button>
                    </ActionTooltip>

                    {/* Trocar Delegado — Dourado */}
                    <ActionTooltip
                      title="Trocar Delegado(a)"
                      description="Seleciona outro(a) Delegado(a) de Polícia Civil signatário(a) para assinar este mandado."
                      icon={<UserCheck className="w-3.5 h-3.5" />}
                      accent="gold"
                      statusLabel={officerName ? officerName.split(' ')[0] : undefined}
                    >
                      <button
                        type="button"
                        onClick={() => setIsDelegadoModalOpen(true)}
                        aria-label="Trocar Delegado Signatário"
                        className="mandado-toolbar-btn mandado-btn-gold w-10 h-10"
                      >
                        <UserCheck className="w-4 h-4" />
                      </button>
                    </ActionTooltip>

                    {/* Editar Dados — Branco */}
                    <ActionTooltip
                      title={isEditing ? 'Fechar Edição Rápida' : 'Editar Dados do Mandado'}
                      description="Abre ou recolhe os campos rápidos para ajustar procedimento, OIP, intimado, endereço, telefone, data e horário antes de emitir."
                      icon={<Edit3 className="w-3.5 h-3.5" />}
                      accent="white"
                      statusLabel={isEditing ? 'Ativo' : undefined}
                    >
                      <button
                        type="button"
                        onClick={() => setIsEditing(!isEditing)}
                        aria-label={isEditing ? 'Fechar edição dos dados' : 'Editar dados do mandado'}
                        className={`mandado-toolbar-btn mandado-btn-white w-10 h-10 ${
                          isEditing ? 'mandado-btn-white-active' : ''
                        }`}
                      >
                        <Edit3 className="w-4 h-4" />
                        {isEditing && (
                          <span className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-purple-600 border-2 border-white shadow-sm" />
                        )}
                      </button>
                    </ActionTooltip>

                    {/* Adicionar Informações — Laranja */}
                    <ActionTooltip
                      title="Adicionar Informações Extras"
                      description="Insere observações ou instruções complementares no corpo do mandado, logo abaixo do endereço do intimado."
                      icon={<FilePlus2 className="w-3.5 h-3.5" />}
                      accent="orange"
                      statusLabel={additionalInfo.trim() ? 'Preenchido' : undefined}
                    >
                      <button
                        id="btn-add-additional-info-pdf"
                        type="button"
                        onClick={() => setIsAdditionalInfoModalOpen(true)}
                        aria-label="Adicionar informações extras ao mandado"
                        className="mandado-toolbar-btn mandado-btn-orange w-10 h-10"
                      >
                        <FilePlus2 className="w-4 h-4" />
                        {additionalInfo.trim() && (
                          <span className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-emerald-500 border-2 border-white flex items-center justify-center shadow-sm">
                            <Check className="w-2.5 h-2.5 text-white" />
                          </span>
                        )}
                      </button>
                    </ActionTooltip>
                  </div>

                  <div className={`hidden sm:block w-px h-7 mx-0.5 ${isDark ? 'bg-purple-500/30' : 'bg-slate-300'}`} />
                </>
              )}

              {/* Grupo 2: Compartilhamento, Download e Impressão */}
              <div className="flex items-center gap-2">
                {/* Copiar Texto — Cinza */}
                <ActionTooltip
                  title="Copiar Texto da Intimação"
                  description="Copia todo o conteúdo textual do mandado para a área de transferência."
                  icon={copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  accent="gray"
                  statusLabel={copied ? 'Copiado!' : undefined}
                >
                  <button
                    type="button"
                    onClick={handleCopyText}
                    aria-label="Copiar texto da intimação"
                    className="mandado-toolbar-btn mandado-btn-gray w-10 h-10"
                  >
                    {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  </button>
                </ActionTooltip>

                {/* WhatsApp — Verde */}
                {!readOnly && (
                  <ActionTooltip
                    title="Enviar por WhatsApp"
                    description="Prepara a notificação do intimado via WhatsApp com mensagem formatada e orientação para anexar o PDF."
                    icon={<MessageCircle className="w-3.5 h-3.5" />}
                    accent="green"
                  >
                    <button
                      type="button"
                      onClick={() => setIsWhatsAppModalOpen(true)}
                      aria-label="Notificar por WhatsApp"
                      className="mandado-toolbar-btn mandado-btn-green w-10 h-10"
                    >
                      <MessageCircle className="w-4 h-4" />
                    </button>
                  </ActionTooltip>
                )}

                {/* Download do Mandado PDF — Roxo */}
                <ActionTooltip
                  title="Fazer Download da Intimação (PDF)"
                  description={
                    readOnly
                      ? 'Gera e baixa imediatamente o arquivo PDF oficial deste Mandado de Intimação em formato A4.'
                      : 'Solicita confirmação do número e tentativa da intimação e gera o download do arquivo PDF oficial em formato A4.'
                  }
                  icon={downloaded ? <Check className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
                  accent="purple"
                  statusLabel={downloaded ? 'Baixado!' : undefined}
                >
                  <button
                    id="btn-download-mandado"
                    type="button"
                    onClick={handleOpenDownloadPrompt}
                    aria-label="Fazer Download da Intimação em PDF"
                    className="mandado-toolbar-btn mandado-btn-purple w-10 h-10"
                  >
                    {downloaded ? <Check className="w-4 h-4" /> : <Download className="w-4 h-4" />}
                  </button>
                </ActionTooltip>

                {/* Imprimir direto pelo navegador — Azul */}
                <ActionTooltip
                  title="Imprimir pelo Navegador"
                  description="Abre a janela de impressão do navegador com o mandado ajustado em folha A4 limpa, idêntica ao PDF."
                  icon={<Printer className="w-3.5 h-3.5" />}
                  accent="blue"
                >
                  <button
                    type="button"
                    onClick={handlePrintBrowser}
                    aria-label="Imprimir direto pelo navegador"
                    className="mandado-toolbar-btn mandado-btn-blue w-10 h-10"
                  >
                    <Printer className="w-4 h-4" />
                  </button>
                </ActionTooltip>
              </div>

              <div className={`w-px h-7 mx-0.5 ${isDark ? 'bg-purple-500/30' : 'bg-slate-300'}`} />

              {/* Grupo 3: Fechar — Vermelho */}
              <ActionTooltip
                title="Fechar Janela"
                description="Fecha a pré-visualização do Mandado de Intimação e retorna à tela anterior."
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

          {/* Quick edit drawer when active (Hidden in Print) */}
          {!readOnly && isEditing && (
            <div className="p-4 bg-[#181328] border-b-2 border-purple-900/40 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs no-print">
              <div>
                <label className="block text-[11px] font-bold text-zinc-200 mb-1">Número da Intimação (NN/AAAA)</label>
                <input
                  type="text"
                  value={intimationNumber}
                  onChange={(e) => setIntimationNumber(e.target.value)}
                  placeholder={`01/${currentYear}`}
                  className="w-full bg-[#110d1e] border-2 border-purple-900/50 rounded-xl px-2.5 py-1.5 text-white font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-zinc-200 mb-1">Tentativa de Intimação</label>
                <select
                  value={attemptNumber}
                  onChange={(e) => setAttemptNumber(Number(e.target.value))}
                  className="w-full bg-[#110d1e] border-2 border-purple-900/50 rounded-xl px-2.5 py-1.5 text-white"
                >
                  <option value={1}>1ª Tentativa de Intimação</option>
                  <option value={2}>2ª Tentativa de Intimação</option>
                  <option value={3}>3ª Tentativa de Intimação</option>
                  <option value={4}>4ª Tentativa de Intimação</option>
                  <option value={5}>5ª Tentativa de Intimação</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-zinc-200 mb-1">Referência (Procedimento)</label>
                <input
                  type="text"
                  value={procedureRef}
                  onChange={(e) => setProcedureRef(e.target.value)}
                  placeholder="Ex: IP nº 123/2026"
                  className="w-full bg-[#110d1e] border-2 border-purple-900/50 rounded-xl px-2.5 py-1.5 text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-zinc-200 mb-1">OIP (Iniciais Policial)</label>
                <input
                  type="text"
                  value={oipInitials}
                  onChange={(e) => setOipInitials(e.target.value)}
                  placeholder="Ex: M.S"
                  className="w-full bg-[#110d1e] border-2 border-purple-900/50 rounded-xl px-2.5 py-1.5 text-white font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-zinc-200 mb-1">Nome do Intimado</label>
                <input
                  type="text"
                  value={personName}
                  onChange={(e) => setPersonName(e.target.value)}
                  className="w-full bg-[#110d1e] border-2 border-purple-900/50 rounded-xl px-2.5 py-1.5 text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-zinc-200 mb-1">Endereço Residencial</label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full bg-[#110d1e] border-2 border-purple-900/50 rounded-xl px-2.5 py-1.5 text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-zinc-200 mb-1">Telefone de Contato</label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="(85) 98765-4321"
                  className="w-full bg-[#110d1e] border-2 border-purple-900/50 rounded-xl px-2.5 py-1.5 text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-zinc-200 mb-1">Data da Oitiva</label>
                <input
                  type="text"
                  value={dateFormatted}
                  onChange={(e) => setDateFormatted(e.target.value)}
                  className="w-full bg-[#110d1e] border-2 border-purple-900/50 rounded-xl px-2.5 py-1.5 text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-zinc-200 mb-1">Horário da Oitiva</label>
                <input
                  type="text"
                  value={timeFormatted}
                  onChange={(e) => setTimeFormatted(e.target.value)}
                  placeholder="10:00"
                  className="w-full bg-[#110d1e] border-2 border-purple-900/50 rounded-xl px-2.5 py-1.5 text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-zinc-200 mb-1">Delegado(a) Signatário(a)</label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={officerName}
                    onChange={(e) => setOfficerName(e.target.value)}
                    placeholder="Fernando Moretto Nachtigall"
                    className="w-full bg-[#110d1e] border-2 border-purple-900/50 rounded-xl px-2.5 py-1.5 text-white"
                  />
                  <button
                    type="button"
                    onClick={() => setIsDelegadoModalOpen(true)}
                    className="px-2.5 py-1 bg-amber-500/20 text-amber-300 border-2 border-amber-500/40 rounded-xl hover:bg-amber-500/30 text-[11px] font-bold"
                  >
                    DPC
                  </button>
                </div>
              </div>
              <div className="sm:col-span-2 md:col-span-4">
                <label className="block text-[11px] font-bold text-amber-300 mb-1">
                  Informações Adicionais no PDF (logo após o endereço e antes da data de comparecimento)
                </label>
                <textarea
                  rows={2}
                  value={additionalInfo}
                  onChange={(e) => setAdditionalInfo(e.target.value)}
                  placeholder="Opcional: adicione documentos a trazer, orientações ou observações extras..."
                  className="w-full bg-[#110d1e] border-2 border-amber-500/40 focus:border-amber-400 rounded-xl px-3 py-1.5 text-white resize-y focus:outline-none"
                />
              </div>
            </div>
          )}

          {/* PRINTABLE MANDADO SHEET CONTAINER */}
          <div className="p-4 sm:p-8 bg-[#0b0914] overflow-y-auto flex-1 flex justify-center items-start print-sheet-scroller">
            
            {/* Exact A4 Sheet Layout matching generateMandadoPdf */}
            <div 
              id="mandado-a4-sheet"
              className="w-full max-w-[210mm] min-h-[297mm] bg-white text-black px-8 py-6 sm:px-[22mm] sm:pt-[16mm] sm:pb-[12mm] shadow-2xl print-page flex flex-col justify-between"
              style={{ fontFamily: '"Helvetica", "Arial", sans-serif', color: '#000000', lineHeight: '1.42' }}
            >
              {/* Top Area: Header + Body Content */}
              <div className={additionalInfo.trim() ? 'space-y-3.5' : 'space-y-4'}>
                
                {/* 1. Official Header (148mm / 166mm ≈ 89%) */}
                <OfficialCeHeader scale={89} className="mb-2" />

                {/* 2. Document Title and Intimation Number */}
                <div className="text-center pt-1 pb-1">
                  <h1 className="text-[14.5pt] font-bold tracking-normal uppercase text-black leading-tight">
                    MANDADO DE INTIMAÇÃO
                  </h1>
                  <h2 className="text-[12pt] font-bold tracking-normal uppercase text-black mt-1 leading-tight">
                    INTIMAÇÃO {(intimationNumber || `01/${currentYear}`).toUpperCase()}
                  </h2>
                </div>

                {/* 3. References Block */}
                <div className="space-y-1 text-[9.5pt] text-black pt-1">
                  <p>
                    <span className="font-bold">Ref.: </span>
                    <span className="font-normal text-black">
                      {procedureRef || '_______________________'}
                    </span>
                  </p>
                  <p>
                    <span className="font-bold">OIP: </span>
                    <span className="font-normal text-black">
                      {oipInitials || '____________'}
                    </span>
                  </p>
                </div>

                {/* 4. Official Opening */}
                <p className="text-[9.5pt] text-justify leading-[1.42] text-black pt-1">
                  A Polícia Civil do Estado do Ceará, por intermédio do Delegado de Polícia Civil abaixo assinado, no uso de suas atribuições legais,
                </p>

                {/* 5. Determination & Intimation Details (Com Nome em Negrito e Sublinhado, Endereço em Negrito e Telefone em Negrito) */}
                <p className="text-[9.5pt] text-justify leading-[1.45] text-black">
                  <strong className="font-bold">DETERMINA</strong>, ao(à) Oficial(a) Investigador(a) de Polícia Civil ou a quem este mandado for entregue, que proceda à <strong className="font-bold">INTIMAÇÃO</strong> de:{' '}
                  <span className="font-bold uppercase underline underline-offset-2">
                    {(personName || '______________________________________________________').toUpperCase()}
                  </span>,{' '}
                  residente em:{' '}
                  <strong className="font-bold">
                    {address || '___________________________________________________________________'}
                  </strong>,{' '}
                  telefone:{' '}
                  <strong className="font-bold">
                    {phone || '(  ) __________-_________'}
                  </strong>, para comparecer à <strong className="font-bold">1ª DELEGACIA DE POLICIA CIVIL DE MARACANAÚ</strong>, situado(a) na <strong className="font-bold">AVENIDA VI, Nº 410, CONJUNTO JEREISSATE I, CEP 61.900-670, MARACANAÚ/CE, tel. (85) 3101-7344.</strong>
                </p>

                {/* 5.1 Additional Information (Optional block inserted right after address and before date/time) */}
                {additionalInfo.trim() && (
                  <div className="text-black space-y-0.5 pt-0.5">
                    <p className="text-[10.5pt] font-bold leading-snug">
                      Informações Adicionais:
                    </p>
                    <p className="text-[10.5pt] font-bold text-justify leading-[1.42] whitespace-pre-line">
                      {additionalInfo.trim()}
                    </p>
                  </div>
                )}

                {/* 6. Date and Time of Hearing (Com Data e Horário em Negrito e Sublinhados) */}
                <p className="text-[9.5pt] text-justify leading-[1.45] text-black">
                  O intimado deverá comparecer no dia{' '}
                  <span className="font-bold underline underline-offset-2">
                    {dateFormatted}
                  </span>, às{' '}
                  <span className="font-bold underline underline-offset-2">
                    {timeFormatted ? `${timeFormatted} hrs` : '_____:_____ hrs'}
                  </span>, para oitiva em procedimento policial.
                </p>

                {/* 7. Instructions & Tentativa de Intimação */}
                <div className="text-center pt-1.5 space-y-1">
                  <p className="text-[10pt] font-bold uppercase tracking-normal text-black">
                    TRAZER DOCUMENTO DE IDENTIFICAÇÃO E VIA DA INTIMAÇÃO.
                  </p>
                  <p className="text-[10pt] font-bold uppercase tracking-normal text-black">
                    {attemptNumber}ª TENTATIVA DE INTIMAÇÃO
                  </p>
                </div>

                {/* 8. Delegate Signature Block (com o Delegado Selecionado) */}
                <div className="pt-2 pb-1 text-center flex flex-col items-center">
                  <p className="text-[9.5pt] text-left w-full mb-7 font-normal text-black">
                    Atenciosamente,
                  </p>
                  <div className="w-[75mm] border-t border-black pt-1.5 mt-4 text-center">
                    <p className="text-[10pt] font-bold text-black uppercase leading-tight">
                      {(officerName || 'Fernando Moretto Nachtigall').toUpperCase()}
                    </p>
                    <p className="text-[8.5pt] text-black font-normal leading-tight mt-0.5">
                      {officerMatricula ? `${officerMatricula} - ` : ''}{officerCargo || 'Delegado de Polícia Civil'}
                    </p>
                  </div>
                </div>

                {/* 9. Lower Return Receipt Section (Preenchível pelo OIP) */}
                <div className="pt-2.5 border-t border-[#b4b4b4] text-[8.5pt] leading-[1.45] text-black space-y-1">
                  
                  <p className="font-bold">
                    INTIMADO(A): Recebi uma via deste mandado em _____/______/_______
                  </p>
                  
                  <p className="font-normal">
                    Assinatura Intimado(a): ____________________________________________________
                  </p>

                  {/* Checkbox Options */}
                  <div className="grid grid-cols-2 gap-y-0.5 pt-0.5 text-[8pt]">
                    <div>( &nbsp; ) Não reside no endereço.</div>
                    <div>( &nbsp; ) Pessoa não foi encontrada.</div>
                    <div>( &nbsp; ) Endereço inexistente.</div>
                    <div>( &nbsp; ) Recusou-se a assinar ou a receber.</div>
                  </div>

                  <p className="pt-1 text-[8pt]">
                    Policial encarregado: ___________________________________ em ______/______/_______
                  </p>
                </div>

              </div>

              {/* Bottom Area: Standardized Official Footer matching PDF */}
              <div className="pt-2.5 mt-4 border-t border-[#c8c8c8] text-center">
                <p className="text-[8pt] font-bold text-black leading-tight">
                  1ª Delegacia de Maracanaú – Polícia Civil do Estado do Ceará
                </p>
                <p className="text-[7.5pt] text-black leading-tight mt-0.5">
                  Av. VI, 410, Jereissati I, Maracanaú/CE, CEP: 61.900-670, Fone: (85) 3101-7344
                </p>
                <p className="text-[7.5pt] text-black leading-tight mt-0.5">
                  Email: 1dpmaracanau@pc.ce.gov.br &nbsp;|&nbsp; Site: www.policiacivil.ce.gov.br
                </p>
                {/* Bottom decorative color bar of Ceará (35% green, 30% gold, 35% green) */}
                <div className="w-full h-[1.2mm] mt-1.5 flex overflow-hidden">
                  <div className="h-full" style={{ width: '35%', backgroundColor: '#008643' }} />
                  <div className="h-full" style={{ width: '30%', backgroundColor: '#f9b233' }} />
                  <div className="h-full" style={{ width: '35%', backgroundColor: '#008643' }} />
                </div>
              </div>

            </div>

          </div>

        </div>
      </div>

      {!readOnly && (
        <>
          {/* Modal Prompt do Número da Intimação e Tentativa */}
          <IntimationNumberPromptModal
            isOpen={isPromptModalOpen}
            onClose={() => setIsPromptModalOpen(false)}
            onConfirm={handleConfirmPrompt}
            initialNumber={intimationNumber}
            initialAttempt={attemptNumber}
            actionTitle="Confirmar e Baixar PDF"
          />

          {/* Modal Seletor de Delegados para troca rápida no Mandado */}
          <DelegadoSelectorModal
            isOpen={isDelegadoModalOpen}
            onClose={() => setIsDelegadoModalOpen(false)}
            onSelectDelegado={handleSelectDelegado}
            currentSelectedNome={officerName}
            user={user}
          />

          {/* Modal de Informações Adicionais do Mandado (PDF) */}
          <AdditionalInfoModal
            isOpen={isAdditionalInfoModalOpen}
            onClose={() => setIsAdditionalInfoModalOpen(false)}
            initialValue={additionalInfo}
            onSave={handleSaveAdditionalInfo}
          />

          {/* Modal de Notificação WhatsApp com opção de envio do PDF */}
          <WhatsAppShareModal
            isOpen={isWhatsAppModalOpen}
            onClose={() => setIsWhatsAppModalOpen(false)}
            oitiva={oitiva ? { ...oitiva, intimationNumber, attemptNumber, intimationAdditionalInfo: additionalInfo } : null}
            user={user}
            onMarkIntimationSent={onMarkIntimationSent}
            initialPdfOverrides={{
              procedureRef,
              oipInitials,
              intimationNumber,
              attemptNumber,
              personName,
              address,
              phone,
              additionalInfo,
              dateFormatted,
              timeFormatted,
              officerName,
              officerMatricula,
              officerCargo
            }}
          />
        </>
      )}
    </>
  );
};
