import type { WarmerNoticeRecipient } from './IWarmerNotifier';

export interface IWarmerTeamReader {
  /** `ADMIN` da conta + nome dela. */
  tenantAdmins(tenantId: string): Promise<{ workspaceName: string; admins: WarmerNoticeRecipient[] }>;
  superAdmins(): Promise<WarmerNoticeRecipient[]>;
}
