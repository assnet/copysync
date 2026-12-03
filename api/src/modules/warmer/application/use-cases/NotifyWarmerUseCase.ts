import { logger } from '../../../../shared/logger/logger';
import type { IWarmerEngineSettingsProvider } from '../../domain/contracts/IWarmerEngineSettingsProvider';
import type { IWarmerNotificationRepository } from '../../domain/contracts/IWarmerNotificationRepository';
import type { IWarmerNotifier, WarmerNotice, WarmerNoticeRecipient } from '../../domain/contracts/IWarmerNotifier';
import type { IWarmerSessionReader } from '../../domain/contracts/IWarmerSessionReader';
import type { IWarmerTeamReader } from '../../domain/contracts/IWarmerTeamReader';
import { WarmerNotificationAudience, WarmerNotificationKind, WarmerRestrictionSignal } from '../../domain/enums/WarmerEnums';
import type { IWarmerNotificationTrigger, WarmerNotificationRequest } from '../ports/IWarmerNotificationTrigger';

const COOLDOWN_MS = 24 * 60 * 60_000;

/** Texto do e-mail do super admin (até 80 caracteres, uma linha). O WhatsApp não confirma bloqueio: nunca "banido". */
export const RESTRICTION_SIGNAL_LABELS: Record<WarmerRestrictionSignal, string> = {
  [WarmerRestrictionSignal.SESSION_FORBIDDEN]: 'Sessão derrubada pelo WhatsApp durante o aquecimento',
  [WarmerRestrictionSignal.UNDELIVERED_OUTBOUND]: 'Mensagens enviadas não chegam a vários contatos',
  [WarmerRestrictionSignal.UNREACHABLE_INBOUND]: 'Vários contatos não conseguem entregar para o número',
  [WarmerRestrictionSignal.RATE_LIMIT_REPEATED]: 'Limite de envio atingido mais de uma vez no dia',
  [WarmerRestrictionSignal.SEND_REJECTED]: 'Envios recusados seguidamente pelo WhatsApp',
};

export interface NotifyWarmerDeps {
  settings: Pick<IWarmerEngineSettingsProvider, 'current'>;
  notifications: IWarmerNotificationRepository;
  sessions: Pick<IWarmerSessionReader, 'findById'>;
  team: IWarmerTeamReader;
  notifier: IWarmerNotifier;
  now?: () => Date;
}

/**
 * Avisos por e-mail: `ADMIN` da conta sempre; em restrição, também a plataforma. No máximo um por número, tipo e público
 * a cada 24 h. O teto é reservado antes do envio: e-mail que falha não vira rajada de novas tentativas.
 */
export class NotifyWarmerUseCase implements IWarmerNotificationTrigger {
  private readonly now: () => Date;

  constructor(private readonly deps: NotifyWarmerDeps) {
    this.now = deps.now ?? (() => new Date());
  }

  notify(request: WarmerNotificationRequest): void {
    void this.execute(request);
  }

  /** Igual a `notify`, aguardável. Nunca lança. */
  async execute(request: WarmerNotificationRequest): Promise<void> {
    const ref = { numberId: request.numberId, tenantId: request.tenantId, kind: request.kind };
    try {
      const { notifications } = this.deps.settings.current();
      if (!notifications.enabled) return;
      const session = await this.deps.sessions.findById(request.tenantId, request.sessionId);
      if (!session) return;
      const sessionName = withoutPhone(session.name);
      const { workspaceName, admins } = await this.deps.team.tenantAdmins(request.tenantId);

      const audiences = [
        this.deliver(request, WarmerNotificationAudience.TENANT, async () => admins, tenantNotice(request, sessionName)),
      ];
      if (request.kind === WarmerNotificationKind.RESTRICTION) {
        audiences.push(
          this.deliver(
            request,
            WarmerNotificationAudience.PLATFORM,
            () => this.platformRecipients(notifications.platformEmails),
            {
              kind: 'RESTRICTION_ALERT',
              sessionName,
              workspaceName: withoutPhone(workspaceName),
              signal: RESTRICTION_SIGNAL_LABELS[request.signal],
              detectedAt: request.at,
            },
          ),
        );
      }
      await Promise.all(audiences);
    } catch (err) {
      logger.error({ ...ref, err: (err as Error)?.name }, 'warmer: aviso não enviado');
    }
  }

  private async platformRecipients(emails: readonly string[]): Promise<WarmerNoticeRecipient[]> {
    if (emails.length === 0) return this.deps.team.superAdmins();
    return [...new Set(emails.map((email) => email.trim().toLowerCase()))].map((email) => ({ name: '', email }));
  }

  /** Um público não derruba o outro. Log só com ids: nunca e-mail, nome ou telefone. */
  private async deliver(
    request: WarmerNotificationRequest,
    audience: WarmerNotificationAudience,
    recipientsOf: () => Promise<WarmerNoticeRecipient[]>,
    notice: WarmerNotice,
  ): Promise<void> {
    const ref = { numberId: request.numberId, tenantId: request.tenantId, kind: request.kind, audience };
    try {
      const recipients = await recipientsOf();
      if (recipients.length === 0) {
        logger.warn(ref, 'warmer: aviso sem destinatário');
        return;
      }
      const now = this.now();
      const reserved = await this.deps.notifications.tryReserve({
        numberId: request.numberId,
        kind: request.kind,
        audience,
        now,
        notSince: new Date(now.getTime() - COOLDOWN_MS),
      });
      if (!reserved) return;
      const results = await Promise.allSettled(recipients.map((to) => this.deps.notifier.send(to, notice)));
      const failed = results.filter((r) => r.status === 'rejected').length;
      if (failed > 0) logger.error({ ...ref, failed, total: recipients.length }, 'warmer: aviso não entregue a todos');
      else logger.info({ ...ref, total: recipients.length }, 'warmer: aviso enviado');
    } catch (err) {
      logger.error({ ...ref, err: (err as Error)?.name }, 'warmer: aviso não enviado');
    }
  }
}

function tenantNotice(request: WarmerNotificationRequest, sessionName: string): WarmerNotice {
  switch (request.kind) {
    case WarmerNotificationKind.PAUSED:
      return { kind: 'NUMBER_PAUSED', sessionName, pausedAt: request.at };
    case WarmerNotificationKind.DISCONNECTED:
      return { kind: 'NUMBER_DISCONNECTED', sessionName, disconnectedAt: request.at };
    case WarmerNotificationKind.RESTRICTION:
      return { kind: 'RESTRICTION_DETECTED', sessionName, detectedAt: request.at };
  }
}

/** Muita gente dá o próprio número como nome da sessão (ou da conta), e o e-mail nunca leva telefone. Mantém os 4 finais. */
function withoutPhone(name: string): string {
  return name.replace(/\+?\(?\d(?:[\s().+-]*\d){7,}/g, (phone) => `final ${phone.replace(/\D/g, '').slice(-4)}`);
}
