import type { Session } from '../../domain/entities/Session';
import type { GetSessionStatusOutput } from '../../application/use-cases/GetSessionStatusUseCase';
import type { ConnectSessionOutput } from '../../application/use-cases/ConnectSessionUseCase';
import type { DisconnectSessionOutput } from '../../application/use-cases/DisconnectSessionUseCase';
import type { LogoutSessionOutput } from '../../application/use-cases/LogoutSessionUseCase';
import type { GetSessionQrOutput } from '../../application/use-cases/GetSessionQrUseCase';
import type { GetSessionPairingCodeOutput } from '../../application/use-cases/GetSessionPairingCodeUseCase';
import type { RequestSessionPairingCodeOutput } from '../../application/use-cases/RequestSessionPairingCodeUseCase';

export interface SessionItemOptions {
  /** `WORKER_ADOPTION_ENABLED`; desligada, `awaitingCapacity` é sempre `false`. */
  adoptionEnabled?: boolean;
  now?: Date;
}

export class SessionPresenter {
  static toSessionItem(
    session: Session,
    avatarUrl: string | null = null,
    options: SessionItemOptions = {},
  ) {
    const awaitingCapacity =
      options.adoptionEnabled === true && session.isAwaitingCapacity(options.now ?? new Date());
    return {
      avatarUrl,
      id: session.id,
      tenantId: session.tenantId,
      name: session.name,
      engine: session.engine,
      phone: session.phone,
      declaredPhone: session.declaredPhone,
      phoneMismatch: session.hasPhoneMismatch(),
      externalRef: session.externalRef,
      status: session.status,
      awaitingCapacity,
      ingestionMode: session.ingestionMode,
      lastConnectedAt: session.lastConnectedAt?.toISOString() ?? null,
      lastDisconnectedAt: session.lastDisconnectedAt?.toISOString() ?? null,
      lastSeenAt: session.lastSeenAt?.toISOString() ?? null,
      createdAt: session.createdAt.toISOString(),
      updatedAt: session.updatedAt.toISOString(),
    };
  }

  static toSessionList(
    items: Array<{ session: Session; avatarUrl: string | null }>,
    options: SessionItemOptions = {},
  ) {
    const now = options.now ?? new Date();
    return {
      sessions: items.map((item) =>
        SessionPresenter.toSessionItem(item.session, item.avatarUrl, { ...options, now }),
      ),
      total: items.length,
    };
  }

  static toSessionStatus(output: GetSessionStatusOutput) {
    return {
      sessionId: output.sessionId,
      status: output.status,
      phone: output.phone,
      declaredPhone: output.declaredPhone,
      phoneMismatch: output.phoneMismatch,
      lastConnectedAt: output.lastConnectedAt?.toISOString() ?? null,
      lastDisconnectedAt: output.lastDisconnectedAt?.toISOString() ?? null,
    };
  }

  static toConnectResult(output: ConnectSessionOutput) {
    return {
      sessionId: output.sessionId,
      status: output.status,
      ...(output.qrCode && { qrCode: output.qrCode }),
      ...(output.pairingCode && { pairingCode: output.pairingCode }),
    };
  }

  static toActionResult(output: DisconnectSessionOutput | LogoutSessionOutput) {
    return {
      sessionId: output.sessionId,
      status: output.status,
    };
  }

  static toQrResult(output: GetSessionQrOutput) {
    return {
      sessionId: output.sessionId,
      qrCode: output.qrCode,
    };
  }

  static toPairingRequestResult(output: RequestSessionPairingCodeOutput) {
    return {
      sessionId: output.sessionId,
      status: output.status,
      pairingCode: output.pairingCode,
    };
  }

  static toPairingCodeResult(output: GetSessionPairingCodeOutput) {
    return {
      sessionId: output.sessionId,
      pairingCode: output.pairingCode,
    };
  }
}
