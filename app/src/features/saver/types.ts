/**
 * Contrato do painel com a API do Saver (`.specs/features/saver/design.md` §4.5; DTOs em
 * `api/src/modules/saver/application/use-cases/`). Datas chegam em ISO. Nenhum tipo aqui carrega
 * linha de contato: o tenant só vê contagens e o arquivo exportado.
 */

export type SaverExtractionStatus = 'QUEUED' | 'RUNNING' | 'DONE' | 'PARTIAL' | 'FAILED' | 'CANCELLED';
export type SaverExtractionItemStatus = 'QUEUED' | 'RUNNING' | 'DONE' | 'FAILED' | 'CANCELLED';
export type SaverExportFormat = 'CSV' | 'VCARD';
export type SaverAction = 'view' | 'extract' | 'export' | 'configure';
export type SaverPermissionSet = Record<SaverAction, boolean>;
export type SaverRole = 'SUPER_ADMIN' | 'ADMIN' | 'OPERATOR';

/** Uso × limite; `limit`/`remaining` `null` = ilimitado. */
export interface SaverUsage {
  used: number;
  limit: number | null;
  remaining: number | null;
}

export interface SaverConfig {
  namePrefix: string | null;
  excludeAdminsByDefault: boolean;
  defaultFormat: SaverExportFormat;
  autoRefresh: boolean;
}

/** `GET`/`PUT /saver/config` (só `ADMIN`): a configuração e o que o plano permite. */
export interface SaverConfigDetails extends SaverConfig {
  /** Plano inclui a atualização diária (`saver_auto_refresh_enabled`). */
  autoRefreshAvailable: boolean;
  /** `false` = nunca salva (valores padrão). */
  configured: boolean;
  updatedAt: string | null;
}

/** Tamanho máximo do prefixo de nome (`SAVER_PREFIX_MAX` na API). */
export const SAVER_PREFIX_MAX = 40;

/** `GET /saver/overview`. */
export interface SaverOverview {
  groups: SaverUsage;
  contacts: SaverUsage;
  /** Leituras de grupo nas últimas 24 h corridas. */
  groupScansPerDay: SaverUsage;
  autoRefreshEnabled: boolean;
  /** Permissões efetivas do usuário: o painel não recalcula regra. */
  permissions: SaverPermissionSet;
  config: SaverConfig;
  /** `false` = fila parada neste ambiente. */
  queueRunning: boolean;
  /** Super admin numa conta sem o Saver: a API aplica os limites do plano MAX para testar. */
  pilot: boolean;
}

/** `GET /saver/sessions/:sessionId/groups`: grupos ao vivo da sessão. */
export interface SaverSessionGroup {
  groupJid: string;
  name: string | null;
  saved: boolean;
  savedGroupId: string | null;
  lastScannedAt: string | null;
  lastScanStatus: SaverExtractionItemStatus | null;
  /** null = o WhatsApp não informou. */
  memberCount: number | null;
  kind: SaverSessionGroupKind;
  /** false = não pode ser pedido para leitura (comunidade "pai"). */
  selectable: boolean;
  unselectableReason: 'COMMUNITY_PARENT' | null;
  /** A sessão conectada é admin do grupo? `null`/ausente = desconhecido. */
  selfIsAdmin?: boolean | null;
}

export type SaverSessionGroupKind = 'GROUP' | 'COMMUNITY' | 'COMMUNITY_ANNOUNCE';

/** `GET /saver/groups`: grupos salvos com contagens. */
export interface SaverGroup {
  id: string;
  groupJid: string;
  name: string;
  sessionId: string | null;
  memberCount: number;
  phoneCount: number;
  lidOnlyCount: number;
  lastScannedAt: string | null;
  lastScanStatus: SaverExtractionItemStatus | null;
  createdAt: string;
}

/** Progresso de uma extração (só contagens). */
export interface SaverExtraction {
  id: string;
  sessionId: string | null;
  trigger: 'MANUAL' | 'AUTO';
  status: SaverExtractionStatus;
  totalGroups: number;
  doneGroups: number;
  failedGroups: number;
  membersFound: number;
  newContacts: number;
  createdAt: string;
  finishedAt: string | null;
}

export interface RequestSaverExtractionInput {
  sessionId: string;
  /** 1–50 por pedido. */
  groupJids: string[];
}

export type UpdateSaverConfigInput = Partial<SaverConfig>;

/** `GET /saver/permissions` (só `ADMIN`): operadores do tenant e a liberação de exportar. */
export interface SaverExportGrant {
  userId: string;
  name: string;
  email: string;
  canExport: boolean;
}

/** `PUT /saver/permissions/:userId`. */
export interface SaverExportGrantChange {
  userId: string;
  canExport: boolean;
}

export interface SaverExportOptions {
  /** Prefixo do nome (até 40 caracteres). */
  prefix?: string | null;
  excludeAdmins?: boolean;
  /** Só quem ainda está no grupo. */
  onlyActive?: boolean;
  /** Uma linha por contato e grupo (CSV ganha a coluna `Grupo`). */
  onePerGroup?: boolean;
  onlyWithPhone?: boolean;
}

/** `POST /saver/exports`. */
export interface SaverExportInput {
  format: SaverExportFormat;
  groupIds: string[] | 'all';
  options?: SaverExportOptions;
}

/** Arquivo pronto para o download por `Blob`. */
export interface SaverExportFile {
  blob: Blob;
  filename: string;
}

/** `GET /saver/access`: o Saver aparece no menu deste usuário? */
export interface SaverAccess {
  visible: boolean;
}

/** `GET /saver/plans`: limites gravados de um plano (os que a conta recebe). `null` = ilimitado. */
export interface SaverPlanLimits {
  planSlug: string;
  groups: number | null;
  contacts: number | null;
  groupScansPerDay: number | null;
  autoRefreshEnabled: boolean;
  /** `null` = preset sem número válido: a vitrine fica com o padrão dela. */
  whatsappSessions: number | null;
}

/** Status de extração ainda ativa (a tela segue consultando). */
export const ACTIVE_EXTRACTION_STATUSES: readonly SaverExtractionStatus[] = ['QUEUED', 'RUNNING'];

export function isExtractionActive(status: SaverExtractionStatus): boolean {
  return ACTIVE_EXTRACTION_STATUSES.includes(status);
}

/** Mesmo formato de `SaverExportGrantChange` (nome usado pela tela de grupos). */
export type SaverExportGrantUpdate = SaverExportGrantChange;
