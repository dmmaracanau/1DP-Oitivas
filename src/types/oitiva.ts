export type HearingStatus = 
  | 'Agendada' 
  | 'Realizada' 
  | 'Remarcada' 
  | 'Cancelada' 
  | 'Não Compareceu';

export type HearingRole = 
  | 'Testemunha' 
  | 'Vítima' 
  | 'Investigado' 
  | 'Declarante' 
  | 'Representante Legal' 
  | 'Informante' 
  | 'Perito' 
  | 'Outro';

export type ProcedureType = 
  | 'Inquérito Policial (IP)' 
  | 'Termo Circunstanciado de Ocorrência (TCO)' 
  | 'Auto de Prisão em Flagrante (APF)' 
  | 'Boletim de Ocorrência (BO)' 
  | 'Procedimento Administrativo' 
  | 'Carta Precatória' 
  | 'Outro';

export type HearingModality = 'Presencial' | 'Videoconferência' | 'Híbrida';

export interface OitivaHistoryItem {
  id: string;
  timestamp: number;
  action: 'criada' | 'remarcada' | 'data_alterada' | 'status_alterado' | 'intimacao_enviada' | 'restaurada';
  previousDate?: string;
  newDate?: string;
  previousTime?: string;
  newTime?: string;
  reason?: string;
  note?: string;
  performedBy?: string;
}

export interface Oitiva {
  id: string;
  // Campo OBRIGATÓRIO
  personName: string; 
  
  // Campos opcionais
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  procedureNumber?: string;
  procedureType?: ProcedureType | string;
  role?: HearingRole | string;
  cpf?: string;
  rg?: string;
  phone?: string;
  email?: string;
  address?: string;
  neighborhood?: string;
  city?: string;
  officerName?: string; // Delegado(a)
  clerkName?: string; // Escrivão(ã) / Responsável
  modality?: HearingModality;
  locationOrLink?: string; // Sala 01, ou link do Google Meet/Teams
  status: HearingStatus;
  notes?: string;
  intimationSent?: boolean; // Intimação expedida/entregue
  intimationNumber?: string; // Número/ano da intimação, ex: "01/2026"
  attemptNumber?: number; // Número da tentativa de intimação (1, 2, 3...)
  intimationAdditionalInfo?: string; // Informações adicionais inseridas no Mandado de Intimação (PDF)
  history?: OitivaHistoryItem[]; // Histórico completo de remarcações, intimações e alterações
  googleCalendarEventId?: string;
  googleDriveDocId?: string;
  googleDriveDocUrl?: string;
  lastGmailSentAt?: number;
  createdAt: number;
  updatedAt: number;
  createdBy?: string;
  createdByUid?: string;
  uid?: string; // ID do usuário autenticado no Firebase Auth
}

export interface UserProfile {
  uid: string;
  username?: string | null; // Nome de usuário de acesso / login
  email: string | null; // E-mail da conta / Gmail pessoal para login e recuperação
  displayName: string | null; // Nome completo
  photoURL?: string | null; // Foto ou avatar do perfil
  role?: 'admin' | 'viewer' | 'user' | string; // Papel de sistema ('admin', 'viewer' ou 'user')
  isAdmin?: boolean; // Booleano indicando privilégio administrativo
  cargo?: string | null; // Cargo funcional (Ex: Delegado(a), Escrivão(ã), Inspetor(a))
  registrationNumber?: string | null; // Matrícula funcional
  initials?: string | null; // Iniciais personalizadas para exibição em PDFs (OIP)
  institutionalEmail?: string | null; // E-mail institucional (Ex: @policiacivil.ce.gov.br)
  unitName?: string | null; // Lotação / Delegacia (Ex: "Delegacia Metropolitana de Maracanaú")
  phone?: string | null; // Telefone / WhatsApp de contato
  department?: string | null; // Cartório / Plantão / Setor
  authProvider?: 'google' | 'password' | 'anonymous' | 'custom';
  delegados?: any[]; // Lista personalizada de delegados sincronizada
  defaultDelegadoId?: string;
  createdAt?: number;
  updatedAt?: number;
  passwordHash?: string;
  oitivasCount?: number; // Contagem estimada de oitivas vinculadas
  preferredTheme?: 'dark' | 'light'; // Preferência de tema sincronizada entre dispositivos na nuvem
}

export interface DuplicateUserGroup {
  id: string;
  matchType: 'username_and_email' | 'username' | 'email' | 'manual';
  matchedKey: string;
  users: UserProfile[];
}

export type SpecialDateType = 'feriado' | 'fim_de_semana' | 'ponto_facultativo' | 'outro';

export interface CalendarSpecialDate {
  id: string;
  title: string; // Ex: "Feriado da Independência", "Domingo", "Sábado"
  date?: string; // YYYY-MM-DD para feriados específicos
  dayOfWeek?: number; // 0 = Domingo, 6 = Sábado para fins de semana recorrentes
  type: SpecialDateType;
  description?: string;
  isRecurringWeekend?: boolean; // Se aplica automaticamente a todos os domingos ou sábados
  isRecurringAnnual?: boolean; // Se repete todo ano na mesma data (dia/mês)
  enabled?: boolean;
  color?: string; // Default 'red'
  createdAt?: number;
  updatedAt?: number;
  createdBy?: string;
}

export interface MergeUsersResult {
  success: boolean;
  primaryUid: string;
  primaryDisplayName: string;
  mergedUids: string[];
  transferredOitivasCount: number;
  deduplicatedOitivasCount?: number;
  addedOitivasCount?: number;
  message: string;
}

export interface BackupFilePayload {
  version: string;
  exportedAt: string;
  exportedTimestamp: number;
  exportedBy?: {
    uid?: string;
    displayName?: string;
    email?: string;
    cargo?: string;
    unitName?: string;
  };
  system: string;
  counts: {
    oitivas: number;
    specialDates?: number;
  };
  oitivas: Oitiva[];
  specialDates?: CalendarSpecialDate[];
  checksum?: string;
}

export interface DataSnapshot {
  id: string;
  timestamp: number;
  dateStr: string;
  reason: string;
  oitivasCount: number;
  oitivas: Oitiva[];
  specialDates?: CalendarSpecialDate[];
}

export interface DeletedOitivaRecord {
  id: string;
  deletedAt: number;
  deletedDateStr: string;
  deletedBy?: string;
  oitiva: Oitiva;
}

export interface ImportValidationResult {
  isValid: boolean;
  errorMessage?: string;
  version?: string;
  exportedAt?: string;
  totalFound: number;
  newCount: number;
  updateCount: number;
  oitivas: Oitiva[];
  specialDates?: CalendarSpecialDate[];
}

