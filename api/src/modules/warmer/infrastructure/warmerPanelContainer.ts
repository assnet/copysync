import fs from 'node:fs/promises';
import { PrismaAuditLogRepository } from '../../../shared/audit/PrismaAuditLogRepository';
import { env } from '../../../shared/config/env';
import { prisma } from '../../../shared/database/prisma.client';
import { mediaContainer } from '../../media/infrastructure/mediaContainer';
import { PrismaEntitlementReader } from '../../tenants/infrastructure/repositories/PrismaEntitlementReader';
import { PrismaPlanPresetReader } from '../../tenants/infrastructure/repositories/PrismaPlanPresetReader';
import { AcceptWarmerTermUseCase } from '../application/use-cases/AcceptWarmerTermUseCase';
import { AdminWarmerNumberActionUseCase } from '../application/use-cases/AdminWarmerNumberActionUseCase';
import { ConnectDedicatedSessionUseCase } from '../application/use-cases/ConnectDedicatedSessionUseCase';
import { EnrollConnectedDedicatedSessionsUseCase } from '../application/use-cases/EnrollConnectedDedicatedSessionsUseCase';
import { GetWarmerExchangeMapUseCase } from '../application/use-cases/GetWarmerExchangeMapUseCase';
import { GetWarmerOverviewUseCase } from '../application/use-cases/GetWarmerOverviewUseCase';
import { ListWarmerPlanLimitsUseCase } from '../application/use-cases/ListWarmerPlanLimitsUseCase';
import { ResolveWarmerRestrictionUseCase } from '../application/use-cases/ResolveWarmerRestrictionUseCase';
import {
  GetWarmerAdminNumberUseCase,
  GetWarmerAdminOverviewUseCase,
  GetWarmerExchangeUseCase,
  ListWarmerExchangesUseCase,
  ListWarmerNumbersUseCase,
  ListWarmerRestrictionsUseCase,
} from '../application/use-cases/WarmerAdminReadUseCases';
import { GetWarmerEngineSettingsUseCase, UpdateWarmerEngineSettingsUseCase } from '../application/use-cases/WarmerEngineSettingsUseCases';
import { GetWarmerExtraNumbersUseCase, SetWarmerExtraNumbersUseCase } from '../application/use-cases/WarmerExtraNumbersUseCases';
import { SearchWarmerTenantsUseCase } from '../application/use-cases/SearchWarmerTenantsUseCase';
import { WarmerMediaAssetUseCases } from '../application/use-cases/WarmerMediaAssetUseCases';
import {
  EnableWarmerNumberUseCase,
  GetWarmerNumberItemUseCase,
  RemoveWarmerNumberUseCase,
  SetWarmerNumberActiveUseCase,
} from '../application/use-cases/WarmerNumberUseCases';
import { WarmerScriptUseCases } from '../application/use-cases/WarmerScriptUseCases';
import { PrismaWarmerExtraNumbersStore } from './adapters/PrismaWarmerExtraNumbersStore';
import { PrismaTenantProductSearch } from '../../tenants/infrastructure/repositories/PrismaTenantProductSearch';
import { warmerPeerSuppression } from './suppression/warmerSuppressionContainer';
import { warmerContainer } from './warmerContainer';

/** Use cases do painel (conta e super admin), separados da composição do motor. Tudo tardio: importar não toca banco. */
function lazy<T>(make: () => T): () => T {
  let value: T | undefined;
  return () => (value ??= make());
}

const deps = lazy(() => ({
  numbers: warmerContainer.numbers,
  sessions: warmerContainer.sessions,
  terms: warmerContainer.termAcceptances,
  settings: warmerContainer.settings,
  restrictions: warmerContainer.restrictions,
  daily: warmerContainer.daily,
  pairs: warmerContainer.pairs,
  reader: warmerContainer.adminReader,
  products: warmerContainer.products,
  entitlements: new PrismaEntitlementReader(prisma),
  audit: new PrismaAuditLogRepository(),
  suppression: { invalidate: () => warmerPeerSuppression().invalidate() },
  jobsEnabled: () => env.WARMER_ENGINE_JOB_ENABLED,
}));

const enrollDedicated = lazy(() => new EnrollConnectedDedicatedSessionsUseCase(deps()));
const resolveRestriction = lazy(() => new ResolveWarmerRestrictionUseCase(deps()));

// ── Conta ──
const getOverview = lazy(() => new GetWarmerOverviewUseCase({ ...deps(), enrollDedicated: enrollDedicated() }));
const acceptTerm = lazy(() => new AcceptWarmerTermUseCase(deps().terms, deps().audit));
const enableNumber = lazy(() => new EnableWarmerNumberUseCase(deps()));
const setNumberActive = lazy(() => new SetWarmerNumberActiveUseCase(deps()));
const removeNumber = lazy(() => new RemoveWarmerNumberUseCase(deps()));
const getNumberItem = lazy(() => new GetWarmerNumberItemUseCase(deps()));
const connectDedicated = lazy(() => new ConnectDedicatedSessionUseCase(deps()));
const listPlanLimits = lazy(() => new ListWarmerPlanLimitsUseCase(new PrismaPlanPresetReader(prisma)));

export const warmerPanelUseCases = {
  get getOverview(): GetWarmerOverviewUseCase { return getOverview(); },
  get acceptTerm(): AcceptWarmerTermUseCase { return acceptTerm(); },
  get enableNumber(): EnableWarmerNumberUseCase { return enableNumber(); },
  get setNumberActive(): SetWarmerNumberActiveUseCase { return setNumberActive(); },
  get removeNumber(): RemoveWarmerNumberUseCase { return removeNumber(); },
  get getNumberItem(): GetWarmerNumberItemUseCase { return getNumberItem(); },
  get connectDedicated(): ConnectDedicatedSessionUseCase { return connectDedicated(); },
  get listPlanLimits(): ListWarmerPlanLimitsUseCase { return listPlanLimits(); },
  get resolveRestriction(): ResolveWarmerRestrictionUseCase { return resolveRestriction(); },
  /** Também chamado pela manutenção do motor, sem conta. */
  get enrollDedicated(): EnrollConnectedDedicatedSessionsUseCase { return enrollDedicated(); },
};

// ── Super admin ──
const adminOverview = lazy(() => new GetWarmerAdminOverviewUseCase(deps()));
const getMap = lazy(() => new GetWarmerExchangeMapUseCase(deps()));
const listNumbers = lazy(() => new ListWarmerNumbersUseCase(deps()));
const getNumber = lazy(() => new GetWarmerAdminNumberUseCase(deps()));
const numberAction = lazy(() => new AdminWarmerNumberActionUseCase({ ...deps(), resolveRestriction: resolveRestriction() }));
const listRestrictions = lazy(() => new ListWarmerRestrictionsUseCase(deps()));
const listExchanges = lazy(() => new ListWarmerExchangesUseCase(deps()));
const getExchange = lazy(() => new GetWarmerExchangeUseCase(deps()));
const getSettings = lazy(() => new GetWarmerEngineSettingsUseCase(deps().settings));
const updateSettings = lazy(() => new UpdateWarmerEngineSettingsUseCase(deps().settings, deps().audit, warmerContainer.settingsProvider));
const extraNumbersDeps = lazy(() => ({ ...deps(), store: new PrismaWarmerExtraNumbersStore(prisma) }));
const searchTenants = lazy(() => new SearchWarmerTenantsUseCase(new PrismaTenantProductSearch(prisma)));
const getExtraNumbers = lazy(() => new GetWarmerExtraNumbersUseCase(extraNumbersDeps()));
const setExtraNumbers = lazy(() => new SetWarmerExtraNumbersUseCase(extraNumbersDeps()));
const scripts = lazy(() => new WarmerScriptUseCases(warmerContainer.scripts, deps().settings, deps().audit));
const media = lazy(() => new WarmerMediaAssetUseCases({
  assets: warmerContainer.mediaAssets,
  settings: deps().settings,
  uploads: mediaContainer.uploadStore,
  files: mediaContainer.mediaFileStore,
  images: mediaContainer.imageTranscoder,
  audit: deps().audit,
  readFile: (path) => fs.readFile(path),
}));

export const warmerPlatformUseCases = {
  get getOverview(): GetWarmerAdminOverviewUseCase { return adminOverview(); },
  get getMap(): GetWarmerExchangeMapUseCase { return getMap(); },
  get listNumbers(): ListWarmerNumbersUseCase { return listNumbers(); },
  get getNumber(): GetWarmerAdminNumberUseCase { return getNumber(); },
  get numberAction(): AdminWarmerNumberActionUseCase { return numberAction(); },
  get listRestrictions(): ListWarmerRestrictionsUseCase { return listRestrictions(); },
  get listExchanges(): ListWarmerExchangesUseCase { return listExchanges(); },
  get getExchange(): GetWarmerExchangeUseCase { return getExchange(); },
  get getSettings(): GetWarmerEngineSettingsUseCase { return getSettings(); },
  get updateSettings(): UpdateWarmerEngineSettingsUseCase { return updateSettings(); },
  get searchTenants(): SearchWarmerTenantsUseCase { return searchTenants(); },
  get getExtraNumbers(): GetWarmerExtraNumbersUseCase { return getExtraNumbers(); },
  get setExtraNumbers(): SetWarmerExtraNumbersUseCase { return setExtraNumbers(); },
  get scripts(): WarmerScriptUseCases { return scripts(); },
  get media(): WarmerMediaAssetUseCases { return media(); },
};
