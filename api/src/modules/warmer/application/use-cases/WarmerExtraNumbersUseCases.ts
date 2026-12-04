import type { IAuditLogRepository } from '../../../../shared/audit/IAuditLogRepository';
import { NotFoundError, ValidationError } from '../../../../shared/errors/internal/ResourceErrors';
import type { IWarmerNumberRepository } from '../../domain/contracts/IWarmerNumberRepository';
import { WARMER_LIMIT_KEYS, readWarmerSlotLimit } from '../../domain/services/warmerLimits';
import { assertWarmerPlatform, type WarmerPlatformActor } from './warmerActor';
import type { WarmerSlotSources } from './warmerSlotLimit';

/** Teto só contra erro de digitação. */
export const WARMER_MAX_EXTRA_NUMBERS = 500;

export interface IWarmerExtraNumbersStore {
  /** `planSlug` e `source` da linha do produto `WARMER`, mesmo suspenso (`source` null = sem linha). null = conta inexistente. */
  findTenant(tenantId: string): Promise<{ name: string; status: string; planSlug: string | null; source: 'ADMIN' | 'BILLING' | null } | null>;
  set(tenantId: string, extraNumbers: number): Promise<void>;
}

export interface WarmerExtraNumbersDTO {
  tenantId: string;
  tenantName: string;
  /** Situação da conta, não do produto. */
  tenantStatus: string;
  productActive: boolean;
  /** Último plano do produto; null = nunca liberado ou liberado sem plano. */
  planSlug: string | null;
  /** Quem ligou o produto: suporte (`ADMIN`) ou cobrança (`BILLING`); null = conta sem linha do produto. */
  source: 'ADMIN' | 'BILLING' | null;
  planNumbers: number;
  extraNumbers: number;
  slots: { used: number; limit: number };
}

export interface WarmerExtraNumbersDeps extends WarmerSlotSources {
  store: IWarmerExtraNumbersStore;
  numbers: Pick<IWarmerNumberRepository, 'slotUsage'>;
  audit: IAuditLogRepository;
}

export class GetWarmerExtraNumbersUseCase {
  constructor(private readonly deps: WarmerExtraNumbersDeps) {}

  async execute(actor: WarmerPlatformActor, tenantId: string): Promise<WarmerExtraNumbersDTO> {
    assertWarmerPlatform(actor);
    const { store, entitlements, products, numbers } = this.deps;
    const tenant = await store.findTenant(tenantId);
    if (!tenant) throw new NotFoundError('Tenant', tenantId);
    const [productActive, snapshot, usage] = await Promise.all([
      products.has(tenantId, 'WARMER'), entitlements.readAll(tenantId), numbers.slotUsage(tenantId),
    ]);
    const total = readWarmerSlotLimit(snapshot);
    const planNumbers = readWarmerSlotLimit({ [WARMER_LIMIT_KEYS.NUMBERS]: snapshot[WARMER_LIMIT_KEYS.NUMBERS] });
    return {
      tenantId,
      tenantName: tenant.name,
      tenantStatus: tenant.status,
      productActive,
      planSlug: tenant.planSlug,
      source: tenant.source,
      planNumbers,
      extraNumbers: total - planNumbers,
      slots: { used: usage.used, limit: productActive ? total : 0 },
    };
  }
}

/** Números extras da conta (WARM-06). Reduzir não remove nada: a manutenção do motor pausa o que passar do limite. */
export class SetWarmerExtraNumbersUseCase {
  private readonly get: GetWarmerExtraNumbersUseCase;

  constructor(private readonly deps: WarmerExtraNumbersDeps) {
    this.get = new GetWarmerExtraNumbersUseCase(deps);
  }

  async execute(actor: WarmerPlatformActor, tenantId: string, extraNumbers: number): Promise<WarmerExtraNumbersDTO> {
    assertWarmerPlatform(actor);
    if (!Number.isInteger(extraNumbers) || extraNumbers < 0 || extraNumbers > WARMER_MAX_EXTRA_NUMBERS) {
      throw new ValidationError(`Extra numbers must be between 0 and ${WARMER_MAX_EXTRA_NUMBERS}`, { field: 'extraNumbers' });
    }
    const before = await this.get.execute(actor, tenantId);
    if (before.extraNumbers === extraNumbers) return before;
    await this.deps.store.set(tenantId, extraNumbers);
    await this.deps.audit.create({
      tenantId,
      userId: actor.userId,
      action: 'WARMER_EXTRA_NUMBERS_SET',
      meta: { from: before.extraNumbers, to: extraNumbers },
    });
    return this.get.execute(actor, tenantId);
  }
}
