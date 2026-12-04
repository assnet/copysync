import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CachedWarmerPeerSuppression, SUPPRESSION_RETRY_MS } from './CachedWarmerPeerSuppression';
import { SUPPRESSION_MAX_STALENESS_MS, type SuppressionSession } from '../../domain/services/suppressionPolicy';
import { logger } from '../../../../shared/logger/logger';

const A = { sessionId: 'sa', dedicated: false, phones: ['5511988887777'] };
const B = { sessionId: 'sb', dedicated: false, phones: ['5541988887777'] };
const PAIR = { sessionId: 'sa', peerPhone: B.phones[0] };

function make(read: () => Promise<SuppressionSession[]>, readTimeoutMs?: number) {
  const clock = { t: 0 };
  const listSessions = vi.fn(read);
  return { clock, listSessions, sup: new CachedWarmerPeerSuppression({ listSessions }, { now: () => clock.t, readTimeoutMs }) };
}

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => { warn = vi.spyOn(logger, 'warn').mockImplementation(() => undefined as never); });
afterEach(() => { warn.mockRestore(); });

describe('CachedWarmerPeerSuppression', () => {
  it('lê uma vez dentro da validade e relê quando ela vence', async () => {
    const { sup, clock, listSessions } = make(async () => [A, B]);
    expect(await sup.shouldSkip(PAIR)).toBe(true);
    clock.t = SUPPRESSION_MAX_STALENESS_MS - 1;
    expect(await sup.shouldSkip(PAIR)).toBe(true);
    expect(listSessions).toHaveBeenCalledTimes(1);
    clock.t = SUPPRESSION_MAX_STALENESS_MS;
    await sup.shouldSkip(PAIR);
    expect(listSessions).toHaveBeenCalledTimes(2);
  });

  it('a validade conta do início da leitura, não do fim', async () => {
    const { sup, clock, listSessions } = make(async () => { clock.t += 900; return [A, B]; });
    await sup.shouldSkip(PAIR);
    clock.t = SUPPRESSION_MAX_STALENESS_MS;
    await sup.shouldSkip(PAIR);
    expect(listSessions).toHaveBeenCalledTimes(2);
  });

  it('diz se a sessão é do aquecedor com a mesma leitura; sem leitura, não é', async () => {
    const { sup, listSessions } = make(async () => [A, { sessionId: 'sd', dedicated: true, phones: [] }]);
    expect(await Promise.all(['sa', 'sd', 'outra'].map((id) => sup.sessionKind(id)))).toEqual(['ENROLLED', 'DEDICATED', null]);
    expect(listSessions).toHaveBeenCalledTimes(1);
    const failing = make(async () => { throw new Error('db'); });
    expect(await failing.sup.sessionKind('sa')).toBeNull();
  });

  it('consultas simultâneas dividem uma leitura', async () => {
    const { sup, listSessions } = make(async () => [A, B]);
    expect(await Promise.all([sup.shouldSkip(PAIR), sup.shouldSkip(PAIR), sup.shouldSkip(PAIR)])).toEqual([true, true, true]);
    expect(listSessions).toHaveBeenCalledTimes(1);
  });

  it('falha não suprime, nem com conjunto anterior vencido, e só relê após a espera', async () => {
    let fail = false;
    const { sup, clock, listSessions } = make(async () => { if (fail) throw new Error('db'); return [A, B]; });
    expect(await sup.shouldSkip(PAIR)).toBe(true);
    fail = true;
    clock.t = SUPPRESSION_MAX_STALENESS_MS;
    expect(await sup.shouldSkip(PAIR)).toBe(false);
    expect(await sup.shouldSkip(PAIR)).toBe(false);
    expect(listSessions).toHaveBeenCalledTimes(2);
    expect(warn).toHaveBeenCalledTimes(1);
    fail = false;
    clock.t += SUPPRESSION_RETRY_MS;
    expect(await sup.shouldSkip(PAIR)).toBe(true);
  });

  it('leitura pendurada estoura o prazo e não suprime', async () => {
    const { sup } = make(() => new Promise(() => undefined), 10);
    expect(await sup.shouldSkip(PAIR)).toBe(false);
  });

  it('invalidar faz o número recém-habilitado valer na hora', async () => {
    let rows = [A];
    const { sup } = make(async () => rows);
    expect(await sup.shouldSkip(PAIR)).toBe(false);
    rows = [A, B];
    expect(await sup.shouldSkip(PAIR)).toBe(false);
    sup.invalidate();
    expect(await sup.shouldSkip(PAIR)).toBe(true);
  });

  it('leitura iniciada antes da invalidação não volta para o cache', async () => {
    let finishOld: (rows: SuppressionSession[]) => void = () => undefined;
    const { sup, listSessions } = make(async () => [A, B]);
    listSessions.mockImplementationOnce(() => new Promise((resolve) => { finishOld = resolve; }));
    const old = sup.shouldSkip(PAIR);
    sup.invalidate();
    expect(await sup.shouldSkip(PAIR)).toBe(true);
    finishOld([A]);
    expect(await old).toBe(false);
    expect(await sup.shouldSkip(PAIR)).toBe(true);
    expect(listSessions).toHaveBeenCalledTimes(2);
  });
});
