import type { ISaverExtractionQueue, ReleaseSaverItemInput } from '../../domain/contracts/ISaverExtractionQueue';
import type { ISaverSessionStateStore } from '../../domain/contracts/ISaverSessionStateStore';
import type { ISaverGroupRepository } from '../../domain/contracts/ISaverGroupRepository';
import type { ISaverMembershipRepository } from '../../domain/contracts/ISaverMembershipRepository';
import type { IPlatformSaverContactRepository } from '../../domain/contracts/IPlatformSaverContactRepository';
import type { SaverExtractionItem } from '../../domain/entities/SaverEntities';
import { SaverExtractionItemStatus } from '../../domain/enums/SaverEnums';
import type { ISaverKnownContactReader } from '../../domain/contracts/ISaverKnownContactReader';
import { enrichWithKnownContacts } from '../../domain/services/enrichWithKnownContacts';
import { mergeGroupRead, normalizeLid, normalizePhone, type SaverReadMember } from '../../domain/services/mergeGroupRead';
import { effectiveSaverLimits, fitsSaverLimit } from '../../domain/services/saverLimits';
import {
  DEFAULT_SAVER_ENGINE_SETTINGS,
  saverEngineTimings,
  type SaverEngineSettings,
  type SaverEngineTimings,
} from '../../domain/services/saverEngineSettings';
import type { IProductAccessReader } from '../../../tenants/domain/contracts/IProductAccessReader';
import type { IEntitlementSnapshotReader } from '../../../tenants/domain/contracts/IEntitlementSnapshotReader';
import { AppError } from '../../../../shared/errors/AppError';
import { logger } from '../../../../shared/logger/logger';

/*
 * Os valores marcados "padrão" são configuráveis pelo super admin (`saver_engine`, `saverEngineSettings.ts`): as
 * constantes daqui são o que vale sem configuração gravada e têm de bater com `DEFAULT_SAVER_ENGINE_SETTINGS` (teste).
 */
/** Padrão. Ritmo por sessão: 1 grupo a cada 3–5 s (sorteio), design.md §4.3. */
export const SAVER_SCAN_MIN_GAP_MS = 3_000;
export const SAVER_SCAN_MAX_GAP_MS = 5_000;
/** Trava do item em execução; vencida, o item volta a concorrer. */
export const SAVER_ITEM_LOCK_MS = 60_000;
/** Sessão desconectada: item volta sem contar tentativa. */
export const SAVER_DISCONNECTED_RETRY_MS = 60_000;
/** Padrão. Limite de taxa ou engine indisponível: pausa da sessão no Saver. */
export const SAVER_PAUSE_MS = 15 * 60_000;
/** Corrida perdida com outra gravação (outro tenant): repete logo, sem contar tentativa. */
export const SAVER_CONFLICT_RETRY_MS = 5_000;
/** Padrão. */
export const SAVER_MAX_ATTEMPTS = 3;
/** Padrão. Alerta de volume (design.md §3): tenant passa disto em contatos vinculados → `warn`, sem bloquear. */
export const SAVER_CONTACTS_ALERT_THRESHOLD = 500_000;
/**
 * Padrão. Teto de idade dos adiamentos sem tentativa (sessão desconectada, limite de taxa, conflito, leitura do
 * acesso): item pedido há mais que isso vira FAILED com o código atual, para não prender o índice de pendente.
 */
export const SAVER_ITEM_MAX_AGE_MS = 24 * 60 * 60_000;
/** Padrão. */
export const SAVER_BACKOFF_BASE_MS = 30_000;

/** Motivos gravados em `errorCode`/`pauseReason` (nunca texto cru do engine). */
export const SAVER_ITEM_ERRORS = {
  RATE_LIMITED: 'ENGINE_RATE_LIMITED',
  UNAVAILABLE: 'ENGINE_TEMPORARILY_UNAVAILABLE',
  PLAN_LIMIT: 'PLAN_LIMIT_REACHED',
  GROUP_REMOVED: 'GROUP_REMOVED',
  PRODUCT_INACTIVE: 'PRODUCT_UNAVAILABLE',
} as const;

const DISCONNECTED_CODES = new Set(['SESSION_NOT_CONNECTED', 'SESSION_NOT_FOUND', 'SESSION_EXPIRED']);
/** Grupo inexistente, sem acesso ou canal sem a operação: falha definitiva. */
const DEFINITIVE_CODES = new Set(['NOT_FOUND', 'ENGINE_OPERATION_UNSUPPORTED', 'FORBIDDEN']);

export interface SaverGroupMembersReader {
  getGroupMembers(sessionId: string, groupJid: string): Promise<SaverReadMember[]>;
}

export interface ProcessNextSaverItemDeps {
  queue: ISaverExtractionQueue;
  sessionStates: ISaverSessionStateStore;
  groups: ISaverGroupRepository;
  memberships: ISaverMembershipRepository;
  platformContacts: IPlatformSaverContactRepository;
  engine: SaverGroupMembersReader;
  products: Pick<IProductAccessReader, 'has'>;
  entitlements: IEntitlementSnapshotReader;
  /** Contatos que o próprio tenant já conhece (completa número oculto e nome). Ausente = sem complemento. */
  knownContacts?: ISaverKnownContactReader;
  /** Configuração do motor, lida a cada passo (nunca guardada). Ausente = padrões. */
  settings?: () => SaverEngineSettings;
  /** [0, 1); injetado nos testes. */
  random?: () => number;
  /** Padrão: logger do processo. */
  log?: Pick<typeof logger, 'warn'>;
}

export interface ProcessNextSaverItemInput {
  /** Sessões com lease vivo deste processo (`ISaverSessionStateStore.ownedSessionIds`). */
  localSessionIds: readonly string[];
  now: Date;
}

export type SaverItemOutcome =
  | 'DONE'
  | 'FAILED'
  | 'RETRY'
  | 'DISCONNECTED'
  | 'PAUSED'
  | 'CONFLICT'
  | 'CANCELLED'
  | 'PRODUCT_INACTIVE';

export interface ProcessNextSaverItemResult {
  processed: number;
  outcomes: { sessionId: string; itemId: string; outcome: SaverItemOutcome }[];
  /** Sessões cujo passo lançou (falha de banco): o job registra e segue. */
  errors: { sessionId: string; code: string }[];
}

/**
 * Passo do job de extração (design.md §4.3): por sessão devida, pega 1 item, lê os membros do grupo,
 * funde com a base da plataforma, confere o teto `saver_contacts` e grava tudo ou nada. Nunca processa
 * sessão fora de `localSessionIds`; nunca lança por item (o desfecho vai para a fila).
 */
export class ProcessNextSaverItemUseCase {
  private readonly random: () => number;
  /** Tempos do passo em curso, relidos da configuração a cada `execute`. */
  private timings: SaverEngineTimings = saverEngineTimings(DEFAULT_SAVER_ENGINE_SETTINGS);

  constructor(private readonly deps: ProcessNextSaverItemDeps) {
    this.random = deps.random ?? Math.random;
  }

  async execute({ localSessionIds, now }: ProcessNextSaverItemInput): Promise<ProcessNextSaverItemResult> {
    const result: ProcessNextSaverItemResult = { processed: 0, outcomes: [], errors: [] };
    if (localSessionIds.length === 0) return result;
    const settings = this.deps.settings?.() ?? DEFAULT_SAVER_ENGINE_SETTINGS;
    // Chave geral: nenhum item é pego. A fila, as travas e as pausas ficam como estão.
    if (settings.extractionPaused) return result;
    this.timings = saverEngineTimings(settings);
    const local = new Set(localSessionIds);
    const due = (await this.deps.sessionStates.dueSessions(localSessionIds, now)).filter((id) => local.has(id));
    for (const sessionId of due) {
      try {
        const item = await this.deps.queue.claimNext(sessionId, now, new Date(now.getTime() + SAVER_ITEM_LOCK_MS));
        if (!item) continue;
        const outcome = await this.processItem(item, now);
        await this.deps.sessionStates.scheduleNext(sessionId, item.tenantId, new Date(now.getTime() + this.gapMs()));
        result.processed += 1;
        result.outcomes.push({ sessionId, itemId: item.id, outcome });
      } catch (err) {
        result.errors.push({ sessionId, code: err instanceof AppError ? err.code : 'UNEXPECTED' });
      }
    }
    return result;
  }

  private gapMs(): number {
    const r = Math.min(Math.max(this.random(), 0), 0.999_999);
    const { scanMinGapMs, scanMaxGapMs } = this.timings;
    return scanMinGapMs + Math.floor(r * (scanMaxGapMs - scanMinGapMs + 1));
  }

  private async processItem(item: SaverExtractionItem, now: Date): Promise<SaverItemOutcome> {
    const { queue } = this.deps;
    let active: boolean;
    let pilot = false;
    try {
      // SAVER-47: super admin pilota no próprio tenant sem plano; o pedido dele processa sem o produto,
      // com os limites do preset SAVER_MAX (teto de contatos ilimitado).
      active = await this.deps.products.has(item.tenantId, 'SAVER');
      if (!active) active = pilot = await queue.requestedBySuperAdmin(item.extractionId);
    } catch {
      // Leitura do acesso falhou: não decide nada, devolve sem contar tentativa.
      return this.requeue(item, now, SAVER_DISCONNECTED_RETRY_MS, item.attempts, null, 'RETRY', 'UNEXPECTED');
    }
    if (!active) {
      // Cancela os pendentes do tenant, menos pedidos de super admin (esses seguem pela regra acima).
      await queue.cancelPendingByTenant(item.tenantId, now);
      return 'PRODUCT_INACTIVE';
    }

    const group = await this.deps.groups.findById(item.tenantId, item.groupId);
    if (!group || group.removedAt) {
      await this.finish(item, now, SaverExtractionItemStatus.CANCELLED, SAVER_ITEM_ERRORS.GROUP_REMOVED);
      return 'CANCELLED';
    }

    try {
      const read = await this.deps.engine.getGroupMembers(item.sessionId, group.groupJid);
      const members = await this.withKnownContacts(item.tenantId, read);
      return await this.store(item, group.id, members, now, pilot);
    } catch (err) {
      return this.handleError(item, now, err);
    }
  }

  /** Complemento local com dados do MESMO tenant; falha aqui nunca derruba a leitura. */
  private async withKnownContacts(tenantId: string, members: SaverReadMember[]): Promise<SaverReadMember[]> {
    const reader = this.deps.knownContacts;
    if (!reader || members.length === 0) return members;
    const lids = uniq(members.filter((m) => !normalizePhone(m.phone)).map((m) => normalizeLid(m.lid)));
    const phones = uniq(members.filter((m) => !m.name?.trim()).map((m) => normalizePhone(m.phone)));
    if (lids.length === 0 && phones.length === 0) return members;
    try {
      return enrichWithKnownContacts(members, await reader.findByKeys(tenantId, { lids, phones }));
    } catch {
      (this.deps.log ?? logger).warn({ tenantId }, 'saver known contacts lookup failed; read kept as is');
      return members;
    }
  }

  private async store(
    item: SaverExtractionItem,
    groupId: string,
    members: SaverReadMember[],
    now: Date,
    pilot: boolean,
  ): Promise<SaverItemOutcome> {
    const { platformContacts, memberships, groups } = this.deps;
    const phones = uniq(members.map((m) => normalizePhone(m.phone)));
    const lids = uniq(members.map((m) => normalizeLid(m.lid)));
    const [contacts, current] = await Promise.all([
      platformContacts.findByKeys(phones, lids),
      memberships.listGroupMemberships(item.tenantId, groupId),
    ]);
    const merged = mergeGroupRead({ contacts, memberships: current, members, now, extractionId: item.extractionId });
    const limit = effectiveSaverLimits(await this.deps.entitlements.readAll(item.tenantId), pilot).contacts;

    // Teto recontado sob a trava do tenant dentro da gravação (duas sessões do tenant não passam juntas).
    // Claim perdido durante a leitura (grupo removido, extração cancelada, trava retomada): nada é gravado,
    // nem vínculo, nem varredura, nem desfecho; o status de quem cancelou prevalece.
    let usage = { used: 0, adding: 0 };
    const applied = await platformContacts.applyGroupRead(
      item.tenantId,
      groupId,
      merged,
      { itemId: item.id, lockedUntil: item.lockedUntil },
      (u) => {
        usage = u;
        return limit === null || fitsSaverLimit(limit, u.used, u.adding);
      },
    );
    if (applied.status === 'CLAIM_LOST') return 'CANCELLED';
    if (applied.status === 'LIMIT_REACHED') {
      await groups.recordScan(item.tenantId, groupId, { sessionId: item.sessionId, status: SaverExtractionItemStatus.FAILED, at: now });
      await this.finish(item, now, SaverExtractionItemStatus.FAILED, SAVER_ITEM_ERRORS.PLAN_LIMIT);
      return 'FAILED';
    }
    this.alertVolume(item.tenantId, usage.used, usage.used + usage.adding);
    const counts = countMembers(members);
    await groups.recordScan(item.tenantId, groupId, {
      sessionId: item.sessionId,
      status: SaverExtractionItemStatus.DONE,
      at: now,
      ...counts,
    });
    await this.deps.queue.release({
      itemId: item.id,
      claimedLockUntil: item.lockedUntil,
      status: SaverExtractionItemStatus.DONE,
      attempts: item.attempts,
      nextAttemptAt: now,
      errorCode: null,
      finishedAt: now,
      membersFound: merged.membersRead,
      newContacts: applied.created,
    });
    return 'DONE';
  }

  /** Só na travessia do limiar (não a cada leitura); `after` é teto (insert que virou update conta). */
  private alertVolume(tenantId: string, before: number, after: number): void {
    const threshold = this.timings.contactsAlertThreshold;
    if (before > threshold || after <= threshold) return;
    (this.deps.log ?? logger).warn(
      { tenantId, contacts: after, threshold },
      'saver tenant contacts above alert threshold',
    );
  }

  private async handleError(item: SaverExtractionItem, now: Date, err: unknown): Promise<SaverItemOutcome> {
    const code = err instanceof AppError ? err.code : null;
    if (code && DISCONNECTED_CODES.has(code)) {
      return this.requeue(item, now, SAVER_DISCONNECTED_RETRY_MS, item.attempts, null, 'DISCONNECTED', code);
    }
    if (code === 'ENGINE_RATE_LIMITED' || code === 'ENGINE_TEMPORARILY_UNAVAILABLE') {
      const { pauseMs } = this.timings;
      const until = new Date(now.getTime() + pauseMs);
      await this.deps.sessionStates.pause(item.sessionId, item.tenantId, until, code);
      // Limite de taxa não conta tentativa. Indisponível conta: o engine também devolve isso para
      // grupo inacessível, e sem teto o item pausaria a sessão para sempre.
      const rateLimited = code === 'ENGINE_RATE_LIMITED';
      const attempts = rateLimited ? item.attempts : item.attempts + 1;
      if (!rateLimited && attempts >= this.timings.maxAttempts) return this.fail(item, now, code, attempts);
      return this.requeue(item, now, pauseMs, attempts, code, 'PAUSED');
    }
    if (code === 'CONCURRENT_WRITE_CONFLICT') {
      return this.requeue(item, now, SAVER_CONFLICT_RETRY_MS, item.attempts, code, 'CONFLICT');
    }
    const errorCode = code ?? 'UNEXPECTED';
    if (code && DEFINITIVE_CODES.has(code)) return this.fail(item, now, errorCode, item.attempts + 1);
    const attempts = item.attempts + 1;
    if (attempts >= this.timings.maxAttempts) return this.fail(item, now, errorCode, attempts);
    return this.requeue(item, now, this.timings.backoffBaseMs * 2 ** attempts, attempts, errorCode, 'RETRY');
  }

  private async fail(item: SaverExtractionItem, now: Date, errorCode: string, attempts: number): Promise<SaverItemOutcome> {
    await this.deps.groups.recordScan(item.tenantId, item.groupId, {
      sessionId: item.sessionId,
      status: SaverExtractionItemStatus.FAILED,
      at: now,
    });
    await this.finish(item, now, SaverExtractionItemStatus.FAILED, errorCode, attempts);
    return 'FAILED';
  }

  private finish(
    item: SaverExtractionItem,
    now: Date,
    status: SaverExtractionItemStatus,
    errorCode: string | null,
    attempts = item.attempts,
  ): Promise<void> {
    return this.release(item, { status, attempts, nextAttemptAt: now, errorCode, finishedAt: now });
  }

  /** Devolve o item à fila; passou do teto de idade = FAILED com o código atual (`expiredCode`). */
  private async requeue(
    item: SaverExtractionItem,
    now: Date,
    delayMs: number,
    attempts: number,
    errorCode: string | null,
    outcome: SaverItemOutcome,
    expiredCode: string = errorCode ?? 'UNEXPECTED',
  ): Promise<SaverItemOutcome> {
    if (now.getTime() - item.createdAt.getTime() >= this.timings.itemMaxAgeMs) return this.fail(item, now, expiredCode, attempts);
    await this.release(item, {
      status: SaverExtractionItemStatus.QUEUED,
      attempts,
      nextAttemptAt: new Date(now.getTime() + delayMs),
      errorCode,
      finishedAt: null,
    });
    return outcome;
  }

  /** Desfecho só do dono do claim; cancelado no meio do caminho fica cancelado. */
  private async release(
    item: SaverExtractionItem,
    outcome: Omit<ReleaseSaverItemInput, 'itemId' | 'claimedLockUntil'>,
  ): Promise<void> {
    await this.deps.queue.release({ itemId: item.id, claimedLockUntil: item.lockedUntil, ...outcome });
  }
}

function uniq(values: readonly (string | null)[]): string[] {
  return [...new Set(values.filter((v): v is string => !!v))];
}

/** Contadores da tela (nunca linhas): membros, com número, só LID. */
function countMembers(members: readonly SaverReadMember[]): { memberCount: number; phoneCount: number; lidOnlyCount: number } {
  let phoneCount = 0;
  let lidOnlyCount = 0;
  for (const m of members) {
    if (normalizePhone(m.phone)) phoneCount += 1;
    else if (normalizeLid(m.lid)) lidOnlyCount += 1;
  }
  return { memberCount: members.length, phoneCount, lidOnlyCount };
}
