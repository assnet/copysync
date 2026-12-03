import type { IChatIngestSuppression } from '../../../chat/domain/contracts/IChatIngestSuppression';
import type { IIncomingMediaPolicy, IncomingMediaContext } from '../../domain/contracts/IIncomingMediaPolicy';

/** Conversa que o chat vai ignorar não baixa mídia nem miniatura; as demais seguem a política interna. */
export class SuppressedIncomingMediaPolicy implements IIncomingMediaPolicy {
  constructor(
    private readonly suppression: IChatIngestSuppression,
    private readonly inner: IIncomingMediaPolicy,
  ) {}

  async shouldDownload(ctx: IncomingMediaContext, currentRule: () => Promise<boolean>): Promise<boolean> {
    if (await this.suppression.shouldSkip({ sessionId: ctx.sessionId, peerPhone: ctx.peerPhone })) return false;
    return this.inner.shouldDownload(ctx, currentRule);
  }
}
