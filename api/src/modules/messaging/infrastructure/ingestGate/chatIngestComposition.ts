import { prisma } from '../../../../shared/database/prisma.client';
import { env } from '../../../../shared/config/env';
import type { IChatEntitlementGate } from '../../../chat/domain/contracts/IChatEntitlementGate';
import type { IChatIngestSuppression } from '../../../chat/domain/contracts/IChatIngestSuppression';
import { CURRENT_RULE_MEDIA_POLICY, type IIncomingMediaPolicy } from '../../domain/contracts/IIncomingMediaPolicy';
import { CachedChatEntitlementGate } from '../../../chat/infrastructure/entitlement/CachedChatEntitlementGate';
import { PrismaEntitlementReader } from '../../../tenants/infrastructure/repositories/PrismaEntitlementReader';
import { PrismaGroupMonitorRepository } from '../../../automation/infrastructure/repositories/PrismaGroupMonitorRepository';
import { ProductAwareChatEntitlementGate } from '../../../chat/infrastructure/entitlement/ProductAwareChatEntitlementGate';
import { backgroundProductAccessEnforced, backgroundProductAccessReader } from '../../../tenants/infrastructure/productAccessContainer';
import { warmerPeerSuppression } from '../../../warmer/infrastructure/suppression/warmerSuppressionContainer';
import { EntitlementIncomingMediaPolicy } from './EntitlementIncomingMediaPolicy';
import { SuppressedIncomingMediaPolicy } from './SuppressedIncomingMediaPolicy';

export interface ChatIngestComposition {
  /** Ausente = flag desligada: ingestão de hoje para todos. */
  gate?: IChatEntitlementGate;
  /** Conversas de aquecimento, ignoradas pelo chat. Independe do gate: sem número habilitado, nunca suprime. */
  suppression: IChatIngestSuppression;
  /** Política de mídia já com a supressão; sem o gate de entitlement, por dentro é a regra atual da engine. */
  mediaPolicy: IIncomingMediaPolicy;
}

let instance: ChatIngestComposition | undefined;

/**
 * Composição única de gate + supressão + política de mídia (entrega D): `server.ts` (use cases e listeners do
 * chat) e `localEngineContainer` (adapters e `append`) usam a mesma instância e o mesmo cache.
 * `CHAT_INGEST_ENTITLEMENT_GATE_ENABLED=false` fora de `enforce` não tem gate: entitlement nem é consultado.
 */
export function chatIngestComposition(): ChatIngestComposition {
  if (instance) return instance;
  // Acesso por produto em `enforce` (design product-access §3.5): `CHAT` inativo = chat desligado, com ou sem a flag.
  const products = backgroundProductAccessEnforced() ? backgroundProductAccessReader() : null;
  const suppression = warmerPeerSuppression();
  if (!env.CHAT_INGEST_ENTITLEMENT_GATE_ENABLED) {
    instance = {
      ...(products && { gate: new ProductAwareChatEntitlementGate(products) }),
      suppression,
      mediaPolicy: new SuppressedIncomingMediaPolicy(suppression, CURRENT_RULE_MEDIA_POLICY),
    };
    return instance;
  }
  const entitlementGate = new CachedChatEntitlementGate(new PrismaEntitlementReader(prisma));
  const gate = products ? new ProductAwareChatEntitlementGate(products, entitlementGate) : entitlementGate;
  const entitlementPolicy = new EntitlementIncomingMediaPolicy(gate, new PrismaGroupMonitorRepository(prisma));
  instance = { gate, suppression, mediaPolicy: new SuppressedIncomingMediaPolicy(suppression, entitlementPolicy) };
  return instance;
}
