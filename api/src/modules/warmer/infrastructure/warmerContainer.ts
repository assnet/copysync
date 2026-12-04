import { prisma } from '../../../shared/database/prisma.client';
import { getActiveEngine } from '../../../shared/engine/activeEngine';
import { EngineNotReadyError } from '../../../shared/errors/internal/MessagingErrors';
import type { IMessagingEngine } from '../../messaging/domain/contracts/IMessagingEngine';
import { PrismaSessionRepository } from '../../sessions/infrastructure/repositories/PrismaSessionRepository';
import { productAccessReader } from '../../tenants/infrastructure/productAccessContainer';
import type { IWarmerAdminReader } from '../domain/contracts/IWarmerAdminReader';
import type { IWarmerDailyRepository } from '../domain/contracts/IWarmerDailyRepository';
import type { IWarmerDialogueRepository } from '../domain/contracts/IWarmerDialogueRepository';
import type { IWarmerEngineSettingsProvider } from '../domain/contracts/IWarmerEngineSettingsProvider';
import type { IWarmerEngineSettingsRepository } from '../domain/contracts/IWarmerEngineSettingsRepository';
import type { IWarmerEvidenceReader } from '../domain/contracts/IWarmerEvidenceReader';
import type { IWarmerMediaAssetRepository } from '../domain/contracts/IWarmerMediaAssetRepository';
import type { IWarmerMessageQueue } from '../domain/contracts/IWarmerMessageQueue';
import type { IWarmerNotificationRepository } from '../domain/contracts/IWarmerNotificationRepository';
import type { IWarmerNumberRepository } from '../domain/contracts/IWarmerNumberRepository';
import type { IWarmerPairRepository } from '../domain/contracts/IWarmerPairRepository';
import type { IWarmerRestrictionEventRepository } from '../domain/contracts/IWarmerRestrictionEventRepository';
import type { IWarmerScriptRepository } from '../domain/contracts/IWarmerScriptRepository';
import type { IWarmerSessionReader } from '../domain/contracts/IWarmerSessionReader';
import type { IWarmerTermAcceptanceRepository } from '../domain/contracts/IWarmerTermAcceptanceRepository';
import { RefreshingWarmerEngineSettingsProvider } from './RefreshingWarmerEngineSettingsProvider';
import { PrismaWarmerAdminReader } from './repositories/PrismaWarmerAdminReader';
import { PrismaWarmerDailyRepository } from './repositories/PrismaWarmerDailyRepository';
import { PrismaWarmerDialogueRepository } from './repositories/PrismaWarmerDialogueRepository';
import { PrismaWarmerEngineSettingsRepository } from './repositories/PrismaWarmerEngineSettingsRepository';
import { PrismaWarmerEvidenceReader } from './repositories/PrismaWarmerEvidenceReader';
import { PrismaWarmerMediaAssetRepository } from './repositories/PrismaWarmerMediaAssetRepository';
import { PrismaWarmerMessageQueue } from './repositories/PrismaWarmerMessageQueue';
import { PrismaWarmerNotificationRepository } from './repositories/PrismaWarmerNotificationRepository';
import { PrismaWarmerNumberRepository } from './repositories/PrismaWarmerNumberRepository';
import { PrismaWarmerPairRepository } from './repositories/PrismaWarmerPairRepository';
import { PrismaWarmerRestrictionEventRepository } from './repositories/PrismaWarmerRestrictionEventRepository';
import { PrismaWarmerScriptRepository } from './repositories/PrismaWarmerScriptRepository';
import { PrismaWarmerSessionReader } from './repositories/PrismaWarmerSessionReader';
import { PrismaWarmerTermAcceptanceRepository } from './repositories/PrismaWarmerTermAcceptanceRepository';

/** Composição tardia (molde `saverContainer.ts`): importar não abre conexão nem agenda leitura. */
function lazy<T>(make: () => T): () => T {
  let value: T | undefined;
  return () => (value ??= make());
}

const numbers = lazy(() => new PrismaWarmerNumberRepository(prisma, (data, tx) => new PrismaSessionRepository().createDedicated(data, tx)));
const sessions = lazy(() => new PrismaWarmerSessionReader(prisma));
const termAcceptances = lazy(() => new PrismaWarmerTermAcceptanceRepository(prisma));
const dialogues = lazy(() => new PrismaWarmerDialogueRepository(prisma));
const queue = lazy(() => new PrismaWarmerMessageQueue(prisma));
const pairs = lazy(() => new PrismaWarmerPairRepository(prisma));
const daily = lazy(() => new PrismaWarmerDailyRepository(prisma));
const scripts = lazy(() => new PrismaWarmerScriptRepository(prisma));
const mediaAssets = lazy(() => new PrismaWarmerMediaAssetRepository(prisma));
const notifications = lazy(() => new PrismaWarmerNotificationRepository(prisma));
const restrictions = lazy(() => new PrismaWarmerRestrictionEventRepository(prisma));
const evidence = lazy(() => new PrismaWarmerEvidenceReader(prisma));
const adminReader = lazy(() => new PrismaWarmerAdminReader(prisma));
const settings = lazy(() => new PrismaWarmerEngineSettingsRepository(prisma));
const settingsProvider = lazy(() => new RefreshingWarmerEngineSettingsProvider(settings()));

export const warmerContainer = {
  get numbers(): IWarmerNumberRepository { return numbers(); },
  get sessions(): IWarmerSessionReader { return sessions(); },
  get termAcceptances(): IWarmerTermAcceptanceRepository { return termAcceptances(); },
  get dialogues(): IWarmerDialogueRepository { return dialogues(); },
  get queue(): IWarmerMessageQueue { return queue(); },
  get pairs(): IWarmerPairRepository { return pairs(); },
  get daily(): IWarmerDailyRepository { return daily(); },
  get scripts(): IWarmerScriptRepository { return scripts(); },
  get mediaAssets(): IWarmerMediaAssetRepository { return mediaAssets(); },
  get notifications(): IWarmerNotificationRepository { return notifications(); },
  get restrictions(): IWarmerRestrictionEventRepository { return restrictions(); },
  get evidence(): IWarmerEvidenceReader { return evidence(); },
  /** Todas as contas: só use cases do super admin. */
  get adminReader(): IWarmerAdminReader { return adminReader(); },
  get settings(): IWarmerEngineSettingsRepository { return settings(); },
  /** Quem liga os jobs chama `start()`; sem isso fica nos padrões (motor desligado). */
  get settingsProvider(): IWarmerEngineSettingsProvider { return settingsProvider(); },
  get products(): ReturnType<typeof productAccessReader> { return productAccessReader(); },
  /** Engine ativa do processo, lida a cada uso (definida no boot). */
  engine(): IMessagingEngine {
    const engine = getActiveEngine();
    if (!engine) throw new EngineNotReadyError();
    return engine;
  },
  now: (): Date => new Date(),
};
