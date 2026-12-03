import { logger } from '../logger/logger';
import type { AffiliateProvider } from '../../modules/integrations/domain/enums/AffiliateProvider';
import type { ProxySettingsProvider } from './ProxySettingsProvider';

const log = logger.child({ module: 'marketplaceFetch' });

/** Default usado quando não há proxy: lê o global na chamada (não captura, p/ `vi.stubGlobal`). */
const directFetch: typeof fetch = (input, init) => globalThis.fetch(input, init);

/** Status que sugerem falha do próprio proxy (não da loja). */
const PROXY_FAULT_STATUS = new Set([407, 502, 503, 504]);

function isIdempotent(init?: RequestInit): boolean {
  const method = (init?.method ?? 'GET').toUpperCase();
  return method === 'GET' || method === 'HEAD';
}

/**
 * `fetch` para um marketplace: usa o proxy do super admin quando ligado para esse provider, com
 * fallback direto transparente (PXY-02/PXY-03). Erro de conexão do proxy sempre reexecuta direto
 * (nada foi enviado). Status de falha de proxy (407/502/503/504) só reexecuta em requisição
 * idempotente (GET/HEAD), para não repetir um POST que pode ter sido processado. Nunca bloqueia por
 * falha de proxy; o log não leva credencial nem URL completa.
 */
export function createMarketplaceFetch(provider: AffiliateProvider, proxy: ProxySettingsProvider): typeof fetch {
  return async (input, init) => {
    let dispatcher;
    try {
      dispatcher = await proxy.resolve(provider);
    } catch {
      dispatcher = undefined; // resolve nunca deve lançar, mas o fetch não cai por isso
    }
    if (!dispatcher) return directFetch(input, init);

    try {
      // `dispatcher` é aceito pelo fetch global (é o undici por baixo); tipos via @types/node.
      const res = await globalThis.fetch(input, { ...init, dispatcher } as RequestInit);
      if (PROXY_FAULT_STATUS.has(res.status) && isIdempotent(init)) {
        await res.body?.cancel().catch(() => undefined);
        log.warn({ provider, status: res.status }, 'proxy returned fault status; retrying direct');
        return directFetch(input, init);
      }
      return res;
    } catch (err) {
      log.warn({ provider, err: (err as Error | null)?.name }, 'proxy fetch failed; retrying direct');
      return directFetch(input, init);
    }
  };
}
