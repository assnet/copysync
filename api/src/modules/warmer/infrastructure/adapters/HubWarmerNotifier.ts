import { logger } from '../../../../shared/logger/logger';
import type { IEmailSender } from '../../../integrations/domain/contracts/IEmailSender';
import type { IWarmerNotifier, WarmerNotice, WarmerNoticeRecipient } from '../../domain/contracts/IWarmerNotifier';

const PATHS = {
  manage: '/warmer',
  admin: '/admin/warmer/numbers',
  reconnect: '/settings/sessions',
} as const;

/** Aviso não entregue (provedor recusou ou falhou): quem chama registra, sem destinatário no erro. */
export class WarmerEmailNotSentError extends Error {
  constructor(readonly template: string) {
    super(`Warm-up email not sent: ${template}`);
    this.name = 'WarmerEmailNotSentError';
  }
}

/** Avisos pelo e-mail transacional da plataforma. `panelUrl` ausente = não há link válido, não envia. */
export class HubWarmerNotifier implements IWarmerNotifier {
  private readonly base: string | null;

  constructor(
    private readonly email: IEmailSender,
    panelUrl: string | undefined,
  ) {
    this.base = panelUrl ? panelUrl.replace(/\/+$/, '') : null;
  }

  async send(recipient: WarmerNoticeRecipient, notice: WarmerNotice): Promise<void> {
    const { template, path, data } = describe(notice);
    if (!this.base) {
      logger.error({ template }, 'PANEL_URL ausente: aviso do aquecimento não enviado');
      throw new WarmerEmailNotSentError(template);
    }
    const result = await this.email.send({
      to: recipient.email,
      template,
      locale: 'pt-BR',
      data: { name: recipient.name, ...data, link: `${this.base}${path}` },
    });
    if (!result.sent) throw new WarmerEmailNotSentError(template);
  }
}

function describe(notice: WarmerNotice): { template: string; path: string; data: Record<string, string> } {
  const { sessionName } = notice;
  switch (notice.kind) {
    case 'NUMBER_PAUSED':
      return {
        template: 'WARMER_NUMBER_PAUSED',
        path: PATHS.manage,
        data: { sessionName, pausedAt: notice.pausedAt.toISOString() },
      };
    case 'NUMBER_DISCONNECTED':
      return {
        template: 'WARMER_NUMBER_DISCONNECTED',
        path: PATHS.reconnect,
        data: { sessionName, disconnectedAt: notice.disconnectedAt.toISOString() },
      };
    case 'RESTRICTION_DETECTED':
      return {
        template: 'WARMER_RESTRICTION_DETECTED',
        path: PATHS.manage,
        data: { sessionName, detectedAt: notice.detectedAt.toISOString() },
      };
    case 'RESTRICTION_ALERT':
      return {
        template: 'WARMER_RESTRICTION_ALERT',
        path: PATHS.admin,
        data: {
          sessionName,
          workspaceName: notice.workspaceName,
          signal: notice.signal,
          detectedAt: notice.detectedAt.toISOString(),
        },
      };
  }
}
