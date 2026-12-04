import { describe, expect, it, vi } from 'vitest';
import {
  ProcessNextSaverItemUseCase,
  SAVER_BACKOFF_BASE_MS,
  SAVER_CONTACTS_ALERT_THRESHOLD,
  SAVER_DISCONNECTED_RETRY_MS,
  SAVER_ITEM_MAX_AGE_MS,
  SAVER_MAX_ATTEMPTS,
  SAVER_PAUSE_MS,
  SAVER_SCAN_MAX_GAP_MS,
  SAVER_SCAN_MIN_GAP_MS,
} from './ProcessNextSaverItemUseCase';
import { DEFAULT_SAVER_ENGINE_SETTINGS, saverEngineTimings, type SaverEngineSettings } from '../../domain/services/saverEngineSettings';
import { makeSaverStepHarness, member, type SaverStepHarness } from './saverTestFakes';
import { SaverExtractionItemStatus as I, SaverExtractionStatus as E } from '../../domain/enums/SaverEnums';
import { SessionNotConnectedError } from '../../../../shared/errors/internal/SessionErrors';
import {
  EngineOperationUnsupportedError,
  EngineRateLimitedError,
  EngineTemporarilyUnavailableError,
} from '../../../../shared/errors/internal/MessagingErrors';
import { ConcurrentWriteConflictError } from '../../../../shared/errors/internal/ResourceErrors';

const NOW = new Date('2026-11-17T12:00:00.000Z');
const at = (ms: number) => new Date(NOW.getTime() + ms);
const T = 'tenant-a';
const S = 'sess-1';

function setup(random?: () => number): SaverStepHarness {
  const h = makeSaverStepHarness(random);
  h.activeTenants.add(T);
  h.entitlements.set(T, { saver_contacts: null });
  h.groups.add('g1', T);
  h.queue.addItem({ id: 'i1', sessionId: S, tenantId: T, groupId: 'g1' });
  return h;
}

const run = (h: SaverStepHarness, now = NOW, local = [S]) =>
  new ProcessNextSaverItemUseCase(h.deps).execute({ localSessionIds: local, now });

const item = (h: SaverStepHarness, id = 'i1') => h.queue.items.find((i) => i.id === id)!;
const extraction = (h: SaverStepHarness, id = 'ext-1') => h.queue.extractions.find((e) => e.id === id)!;

describe('ProcessNextSaverItemUseCase', () => {
  it('lê o grupo, grava e fecha a extração DONE com contadores', async () => {
    const h = setup();
    h.reads.set('g1@g.us', [member('5511999990001', null, 'Ana'), member(null, '777'), member('5511999990002')]);
    const r = await run(h);
    expect(r.outcomes).toEqual([{ sessionId: S, itemId: 'i1', outcome: 'DONE' }]);
    expect(item(h).status).toBe(I.DONE);
    expect(h.store.contacts).toHaveLength(3);
    expect(extraction(h)).toMatchObject({ status: E.DONE, membersFound: 3, newContacts: 3, doneGroups: 1 });
    expect(h.groups.scans[0]!.scan).toMatchObject({ status: I.DONE, memberCount: 3, phoneCount: 2, lidOnlyCount: 1 });
  });

  describe('contatos conhecidos do tenant (número oculto)', () => {
    const known = (rows: Record<string, { phone: string; lid: string | null; name: string | null }[]>) => ({
      findByKeys: vi.fn(async (tenantId: string) => rows[tenantId] ?? []),
    });
    const upserts = (h: SaverStepHarness) => {
      const spy = vi.spyOn(h.deps.platformContacts, 'applyGroupRead');
      return () => spy.mock.calls[0]![2];
    };

    it('membro só-LID ganha telefone e nome do próprio tenant; nome não vai para a base da plataforma', async () => {
      const h = setup();
      h.deps.knownContacts = known({ [T]: [{ phone: '5511988887777', lid: '777', name: 'Bia Cliente' }] });
      h.reads.set('g1@g.us', [member(null, '777'), member(null, '888')]);
      const merged = upserts(h);
      await run(h);
      expect(h.deps.knownContacts.findByKeys).toHaveBeenCalledWith(T, { lids: ['777', '888'], phones: [] });
      expect(h.store.contacts.map((c) => [c.phone, c.lid, c.name])).toEqual([
        ['5511988887777', '777', null],
        [null, '888', null],
      ]);
      expect(merged().membershipUpserts.map((m) => m.name)).toEqual(['Bia Cliente', null]);
      expect(h.groups.scans[0]!.scan).toMatchObject({ memberCount: 2, phoneCount: 1, lidOnlyCount: 1 });
    });

    it('membro com telefone e sem nome ganha só o nome do vínculo; nome lido prevalece', async () => {
      const h = setup();
      h.deps.knownContacts = known({ [T]: [
        { phone: '5511999990001', lid: null, name: 'Apelido' },
        { phone: '5511999990002', lid: null, name: 'Caio' },
        { phone: '5511999990003', lid: null, name: '5511999990003' },
      ] });
      h.reads.set('g1@g.us', [member('5511999990001', null, 'Ana'), member('5511999990002'), member('5511999990003')]);
      const merged = upserts(h);
      await run(h);
      expect(merged().membershipUpserts.map((m) => m.name)).toEqual(['Ana', 'Caio', null]);
      expect(h.store.contacts.map((c) => c.name)).toEqual(['Ana', null, null]);
    });

    it('isolamento: só consulta o tenant do item; contato conhecido de outro tenant não completa nada', async () => {
      const h = setup();
      const reader = known({ 'tenant-b': [{ phone: '5511988887777', lid: '777', name: 'Bia' }] });
      h.deps.knownContacts = reader;
      h.reads.set('g1@g.us', [member(null, '777')]);
      const merged = upserts(h);
      await run(h);
      expect(reader.findByKeys.mock.calls.map((c) => c[0])).toEqual([T]);
      expect(h.store.contacts.map((c) => [c.phone, c.lid])).toEqual([[null, '777']]);
      expect(merged().membershipUpserts[0]!.name).toBeNull();
    });

    it('falha na consulta não derruba a leitura', async () => {
      const h = setup();
      const warn = vi.fn();
      h.deps.log = { warn } as never;
      h.deps.knownContacts = { findByKeys: vi.fn(async () => { throw new Error('db down'); }) };
      h.reads.set('g1@g.us', [member(null, '777')]);
      const r = await run(h);
      expect(r.outcomes[0]!.outcome).toBe('DONE');
      expect(h.store.contacts).toHaveLength(1);
      expect(warn).toHaveBeenCalledTimes(1);
    });
  });

  it('ritmo: próxima leitura da sessão entre 3 e 5 s (sorteio fixo)', async () => {
    const low = setup(() => 0);
    await run(low);
    expect(low.states.states.get(S)!.nextScanAt).toEqual(at(3_000));
    const high = setup(() => 0.9999999);
    await run(high);
    expect(high.states.states.get(S)!.nextScanAt).toEqual(at(5_000));
    // Antes do horário a sessão não é processada de novo
    high.queue.addItem({ id: 'i2', sessionId: S, tenantId: T, groupId: 'g1' });
    expect((await run(high, at(4_000))).processed).toBe(0);
    expect((await run(high, at(5_000))).processed).toBe(1);
  });

  it('sessão alheia (fora das sessões do processo) é ignorada', async () => {
    const h = setup();
    h.queue.addItem({ id: 'i2', sessionId: 'sess-outro', tenantId: T, groupId: 'g1' });
    await run(h, NOW, [S]);
    expect(h.engineCalls.map((c) => c.sessionId)).toEqual([S]);
    expect(item(h, 'i2').status).toBe(I.QUEUED);
  });

  it('sessão desconectada devolve o item sem contar tentativa', async () => {
    const h = setup();
    h.reads.set('g1@g.us', new SessionNotConnectedError(S));
    const r = await run(h);
    expect(r.outcomes[0]!.outcome).toBe('DISCONNECTED');
    expect(item(h)).toMatchObject({ status: I.QUEUED, attempts: 0, nextAttemptAt: at(SAVER_DISCONNECTED_RETRY_MS) });
  });

  it('limite de taxa pausa a sessão 15 min sem contar tentativa', async () => {
    const h = setup();
    h.reads.set('g1@g.us', new EngineRateLimitedError());
    await run(h);
    expect(h.states.states.get(S)).toMatchObject({ pausedUntil: at(SAVER_PAUSE_MS), pauseReason: 'ENGINE_RATE_LIMITED' });
    expect(item(h)).toMatchObject({ status: I.QUEUED, attempts: 0 });
    // Pausada: nem antes do fim da pausa a sessão volta
    expect((await run(h, at(SAVER_PAUSE_MS - 1))).processed).toBe(0);
  });

  it('engine indisponível pausa a sessão e conta tentativa (teto contra pausa eterna)', async () => {
    const h = setup();
    h.reads.set('g1@g.us', new EngineTemporarilyUnavailableError());
    await run(h);
    expect(h.states.states.get(S)!.pausedUntil).toEqual(at(SAVER_PAUSE_MS));
    expect(item(h)).toMatchObject({ status: I.QUEUED, attempts: 1 });
  });

  it('3 falhas → FAILED e extração FAILED', async () => {
    const h = setup();
    h.reads.set('g1@g.us', new Error('boom'));
    let now = NOW;
    for (let n = 0; n < 3; n++) {
      await run(h, now);
      now = new Date(Math.max(item(h).nextAttemptAt.getTime(), h.states.states.get(S)!.nextScanAt.getTime()));
    }
    expect(item(h)).toMatchObject({ status: I.FAILED, attempts: 3, errorCode: 'UNEXPECTED' });
    expect(extraction(h).status).toBe(E.FAILED);
    expect(h.engineCalls).toHaveLength(3);
  });

  it('grupo sem acesso (operação não suportada) falha de vez', async () => {
    const h = setup();
    h.reads.set('g1@g.us', new EngineOperationUnsupportedError('telegram', 'getGroupMembers'));
    await run(h);
    expect(item(h).status).toBe(I.FAILED);
  });

  it('corrida com outro tenant na gravação: repete sem contar tentativa', async () => {
    const h = setup();
    h.reads.set('g1@g.us', [member('5511999990001')]);
    h.store.applyError = new ConcurrentWriteConflictError('SaverContact');
    const r = await run(h);
    expect(r.outcomes[0]!.outcome).toBe('CONFLICT');
    expect(item(h)).toMatchObject({ status: I.QUEUED, attempts: 0, errorCode: 'CONCURRENT_WRITE_CONFLICT' });
    await run(h, at(10_000));
    expect(item(h).status).toBe(I.DONE);
  });

  describe('teto saver_contacts', () => {
    it('não grava pela metade quando a leitura passa do teto', async () => {
      const h = setup();
      h.entitlements.set(T, { saver_contacts: 2 });
      h.reads.set('g1@g.us', [member('551100001'), member('551100002'), member('551100003')]);
      await run(h);
      expect(h.store.applied).toBe(0);
      expect(h.store.contacts).toHaveLength(0);
      expect(item(h)).toMatchObject({ status: I.FAILED, errorCode: 'PLAN_LIMIT_REACHED' });
    });

    it('chave ausente = 0 (não grava)', async () => {
      const h = setup();
      h.entitlements.set(T, {});
      h.reads.set('g1@g.us', [member('551100001')]);
      await run(h);
      expect(item(h).status).toBe(I.FAILED);
    });

    it('contato já vinculado ao tenant não consome; já na base por outro tenant consome no primeiro vínculo', async () => {
      const h = setup();
      h.entitlements.set(T, { saver_contacts: 2 });
      // Base: c-a já vinculado ao tenant (outro grupo); c-b só de outro tenant
      h.groups.add('g0', T);
      h.groups.add('gx', 'tenant-b');
      h.store.contacts.push(
        { id: 'c-a', phone: '551100001', lid: null, name: null, firstSeenAt: NOW, lastSeenAt: NOW },
        { id: 'c-b', phone: '551100002', lid: null, name: null, firstSeenAt: NOW, lastSeenAt: NOW },
      );
      h.store.links.push(
        { tenantId: T, groupId: 'g0', contactId: 'c-a', leftAt: null },
        { tenantId: 'tenant-b', groupId: 'gx', contactId: 'c-b', leftAt: null },
      );
      // usados = 1 (c-a); leitura: c-a (não consome) + c-b (consome) = 2 → cabe
      h.reads.set('g1@g.us', [member('551100001'), member('551100002')]);
      await run(h);
      expect(item(h).status).toBe(I.DONE);
      expect(extraction(h).newContacts).toBe(0);

      // Mais um contato novo passaria de 2
      h.groups.add('g2', T);
      h.queue.addItem({ id: 'i2', extractionId: 'ext-2', sessionId: S, tenantId: T, groupId: 'g2' });
      h.reads.set('g2@g.us', [member('551100003')]);
      await run(h, at(10_000));
      expect(item(h, 'i2')).toMatchObject({ status: I.FAILED, errorCode: 'PLAN_LIMIT_REACHED' });
    });
  });

  it('produto SAVER inativo cancela os itens do tenant e não lê o grupo', async () => {
    const h = setup();
    h.activeTenants.clear();
    h.queue.addItem({ id: 'i2', sessionId: S, tenantId: T, groupId: 'g1' });
    const r = await run(h);
    expect(r.outcomes[0]!.outcome).toBe('PRODUCT_INACTIVE');
    expect(h.engineCalls).toHaveLength(0);
    expect(h.queue.items.map((i) => i.status)).toEqual([I.CANCELLED, I.CANCELLED]);
    expect(extraction(h).status).toBe(E.CANCELLED);
  });

  it('SAVER-47: pedido de super admin processa no tenant sem produto; pedido comum do mesmo tenant não', async () => {
    const h = makeSaverStepHarness();
    h.entitlements.set(T, { saver_contacts: null });
    h.groups.add('g1', T);
    h.groups.add('g2', T);
    h.queue.superAdmins.add('root');
    h.queue.addItem({ id: 'i1', sessionId: S, tenantId: T, groupId: 'g1', extractionId: 'ext-comum' }, 'user-1');
    h.queue.addItem({ id: 'i2', sessionId: S, tenantId: T, groupId: 'g2', extractionId: 'ext-root' }, 'root');
    h.reads.set('g2@g.us', [member('5511999990001')]);

    expect((await run(h)).outcomes[0]!.outcome).toBe('PRODUCT_INACTIVE');
    expect(item(h, 'i1').status).toBe(I.CANCELLED);
    expect(item(h, 'i2').status).toBe(I.QUEUED);

    expect((await run(h, at(10_000))).outcomes[0]!.outcome).toBe('DONE');
    expect(item(h, 'i2').status).toBe(I.DONE);
    expect(h.engineCalls).toEqual([{ sessionId: S, groupJid: 'g2@g.us' }]);
  });

  it('SAVER-47: pedido de super admin no tenant sem produto não tem teto de contatos (preset SAVER_MAX)', async () => {
    const h = makeSaverStepHarness();
    h.entitlements.set(T, {}); // sem plano: ausente = 0
    h.groups.add('g1', T);
    h.queue.superAdmins.add('root');
    h.queue.addItem({ id: 'i1', sessionId: S, tenantId: T, groupId: 'g1', extractionId: 'ext-root' }, 'root');
    h.reads.set('g1@g.us', [member('551100001'), member('551100002'), member('551100003')]);
    await run(h);
    expect(item(h).status).toBe(I.DONE);
    expect(h.store.contacts).toHaveLength(3);
  });

  it('SAVER-47: pedido de super admin no tenant COM produto respeita o teto do tenant', async () => {
    const h = setup();
    h.entitlements.set(T, { saver_contacts: 2 });
    h.queue.superAdmins.add('root');
    h.queue.extractions[0]!.requestedByUserId = 'root';
    h.reads.set('g1@g.us', [member('551100001'), member('551100002'), member('551100003')]);
    await run(h);
    expect(item(h)).toMatchObject({ status: I.FAILED, errorCode: 'PLAN_LIMIT_REACHED' });
  });

  it('SAVER-47: tenant comum sem produto e sem super admin continua sem extrair', async () => {
    const h = setup();
    h.activeTenants.clear();
    h.queue.extractions[0]!.requestedByUserId = 'user-1';
    await run(h);
    expect(item(h).status).toBe(I.CANCELLED);
    expect(h.engineCalls).toHaveLength(0);
  });

  it('falha ao ler o acesso devolve o item sem decidir nem contar tentativa', async () => {
    const h = setup();
    h.productError = new Error('db down');
    await run(h);
    expect(item(h)).toMatchObject({ status: I.QUEUED, attempts: 0 });
    expect(h.engineCalls).toHaveLength(0);
  });

  it('grupo removido cancela o item sem ler', async () => {
    const h = setup();
    h.groups.groups[0]!.removedAt = NOW;
    await run(h);
    expect(item(h).status).toBe(I.CANCELLED);
    expect(h.engineCalls).toHaveLength(0);
  });

  it('grupo removido durante a leitura: nada gravado, item segue CANCELLED e o grupo não volta', async () => {
    const h = setup();
    h.reads.set('g1@g.us', [member('5511999990001')]);
    h.duringRead = async () => {
      await h.queue.cancelPendingByGroup(T, 'g1', NOW);
      await h.groups.markRemoved(T, 'g1', NOW);
    };
    const r = await run(h);
    expect(r.outcomes[0]!.outcome).toBe('CANCELLED');
    expect(item(h).status).toBe(I.CANCELLED);
    expect(h.store.links).toHaveLength(0);
    expect(h.groups.scans).toHaveLength(0);
    expect(extraction(h)).toMatchObject({ status: E.CANCELLED, doneGroups: 0, membersFound: 0 });
    expect(h.groups.groups[0]!.removedAt).not.toBeNull();
  });

  it('erro depois de cancelado: o reagendamento não ressuscita o item', async () => {
    const h = setup();
    h.reads.set('g1@g.us', new SessionNotConnectedError(S));
    h.duringRead = async () => {
      await h.queue.cancelPendingByGroup(T, 'g1', NOW);
    };
    await run(h);
    expect(item(h).status).toBe(I.CANCELLED);
  });

  describe('teto de idade dos adiamentos', () => {
    const OLD = new Date(NOW.getTime() - SAVER_ITEM_MAX_AGE_MS);
    const old = (h: SaverStepHarness) => { item(h).createdAt = OLD; };

    it('sessão desconectada há mais de 24 h desde o pedido → FAILED com o código atual', async () => {
      const h = setup();
      old(h);
      h.reads.set('g1@g.us', new SessionNotConnectedError(S));
      expect((await run(h)).outcomes[0]!.outcome).toBe('FAILED');
      expect(item(h)).toMatchObject({ status: I.FAILED, errorCode: 'SESSION_NOT_CONNECTED' });
      expect(extraction(h).status).toBe(E.FAILED);
    });

    it('limite de taxa e conflito também param no teto', async () => {
      const rate = setup();
      old(rate);
      rate.reads.set('g1@g.us', new EngineRateLimitedError());
      await run(rate);
      expect(item(rate)).toMatchObject({ status: I.FAILED, errorCode: 'ENGINE_RATE_LIMITED' });

      const conflict = setup();
      old(conflict);
      conflict.store.applyError = new ConcurrentWriteConflictError('SaverContact');
      await run(conflict);
      expect(item(conflict)).toMatchObject({ status: I.FAILED, errorCode: 'CONCURRENT_WRITE_CONFLICT' });
    });

    it('dentro das 24 h segue adiando', async () => {
      const h = setup();
      item(h).createdAt = new Date(NOW.getTime() - SAVER_ITEM_MAX_AGE_MS + 1);
      h.reads.set('g1@g.us', new SessionNotConnectedError(S));
      await run(h);
      expect(item(h).status).toBe(I.QUEUED);
    });
  });

  it('alerta em log (sem bloquear) quando o tenant passa de 500 mil contatos vinculados', async () => {
    const h = setup();
    const warn = vi.fn();
    h.deps.log = { warn } as never;
    const base = SAVER_CONTACTS_ALERT_THRESHOLD - 1;
    h.store.memberships.countDistinctContacts = async () => base;
    h.reads.set('g1@g.us', [member('551100001'), member('551100002')]);
    await run(h);
    expect(item(h).status).toBe(I.DONE);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]![0]).toEqual({ tenantId: T, contacts: base + 2, threshold: SAVER_CONTACTS_ALERT_THRESHOLD });

    // Já acima: não repete a cada leitura
    h.store.memberships.countDistinctContacts = async () => SAVER_CONTACTS_ALERT_THRESHOLD + 10;
    h.groups.add('g2', T);
    h.queue.addItem({ id: 'i2', extractionId: 'ext-2', sessionId: S, tenantId: T, groupId: 'g2' });
    h.reads.set('g2@g.us', [member('551100009')]);
    await run(h, at(10_000));
    expect(item(h, 'i2').status).toBe(I.DONE);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('fechamento: um DONE e um FAILED → PARTIAL', async () => {
    const h = setup();
    h.groups.add('g2', T);
    h.queue.addItem({ id: 'i2', sessionId: S, tenantId: T, groupId: 'g2' });
    h.reads.set('g1@g.us', [member('551100001')]);
    h.reads.set('g2@g.us', new EngineOperationUnsupportedError('x', 'y'));
    await run(h);
    expect(extraction(h).finishedAt).toBeNull();
    await run(h, at(10_000));
    expect(extraction(h)).toMatchObject({ status: E.PARTIAL, doneGroups: 1, failedGroups: 1 });
  });

  describe('configuração do motor (super admin)', () => {
    const withSettings = (h: SaverStepHarness, over: Partial<SaverEngineSettings>) => {
      h.deps.settings = () => ({ ...DEFAULT_SAVER_ENGINE_SETTINGS, ...over });
      return h;
    };

    it('os padrões da configuração são as constantes de sempre', () => {
      expect(saverEngineTimings(DEFAULT_SAVER_ENGINE_SETTINGS)).toEqual({
        scanMinGapMs: SAVER_SCAN_MIN_GAP_MS,
        scanMaxGapMs: SAVER_SCAN_MAX_GAP_MS,
        pauseMs: SAVER_PAUSE_MS,
        maxAttempts: SAVER_MAX_ATTEMPTS,
        backoffBaseMs: SAVER_BACKOFF_BASE_MS,
        itemMaxAgeMs: SAVER_ITEM_MAX_AGE_MS,
        contactsAlertThreshold: SAVER_CONTACTS_ALERT_THRESHOLD,
      });
    });

    it('sem configuração e com a configuração padrão o passo dá o mesmo resultado', async () => {
      const outcome = async (configured: boolean) => {
        const h = setup(() => 0.5);
        if (configured) withSettings(h, {});
        h.reads.set('g1@g.us', new EngineRateLimitedError());
        await run(h);
        h.groups.add('g2', T);
        h.queue.addItem({ id: 'i2', sessionId: 'sess-2', tenantId: T, groupId: 'g2' });
        h.reads.set('g2@g.us', new Error('boom'));
        await run(h, NOW, ['sess-2']);
        return { states: [...h.states.states.entries()], items: h.queue.items.map((i) => ({ ...i })) };
      };
      expect(await outcome(true)).toEqual(await outcome(false));
    });

    it('chave geral ligada: nada é pego, a fila fica como está; desligada, retoma', async () => {
      const h = withSettings(setup(), { extractionPaused: true });
      h.reads.set('g1@g.us', [member('551100001')]);
      const r = await run(h);
      expect(r).toEqual({ processed: 0, outcomes: [], errors: [] });
      expect(h.engineCalls).toEqual([]);
      expect(item(h)).toMatchObject({ status: I.QUEUED, attempts: 0 });
      expect(h.states.states.size).toBe(0);

      withSettings(h, { extractionPaused: false });
      expect((await run(h, at(60_000))).outcomes[0]!.outcome).toBe('DONE');
    });

    it('intervalo entre leituras segue a faixa configurada', async () => {
      const low = withSettings(setup(() => 0), { scanGapSeconds: [10, 20] });
      low.reads.set('g1@g.us', []);
      await run(low);
      expect(low.states.states.get(S)!.nextScanAt).toEqual(at(10_000));
      const high = withSettings(setup(() => 0.999_999_9), { scanGapSeconds: [10, 20] });
      high.reads.set('g1@g.us', []);
      await run(high);
      expect(high.states.states.get(S)!.nextScanAt).toEqual(at(20_000));
    });

    it('pausa por limite de taxa usa os minutos configurados', async () => {
      const h = withSettings(setup(), { pauseMinutes: 45 });
      h.reads.set('g1@g.us', new EngineRateLimitedError());
      await run(h);
      expect(h.states.states.get(S)!.pausedUntil).toEqual(at(45 * 60_000));
      expect(item(h).nextAttemptAt).toEqual(at(45 * 60_000));
    });

    it('tentativas e backoff configurados: 1 tentativa falha de primeira; base 60 s dobra', async () => {
      const one = withSettings(setup(), { maxAttempts: 1 });
      one.reads.set('g1@g.us', new Error('boom'));
      await run(one);
      expect(item(one)).toMatchObject({ status: I.FAILED, attempts: 1 });

      const slow = withSettings(setup(), { maxAttempts: 5, backoffBaseSeconds: 60 });
      slow.reads.set('g1@g.us', new Error('boom'));
      await run(slow);
      expect(item(slow)).toMatchObject({ status: I.QUEUED, attempts: 1, nextAttemptAt: at(60_000 * 2) });
    });

    it('idade máxima configurada: item adiado mais velho que 2 h falha', async () => {
      const h = withSettings(setup(), { itemMaxAgeHours: 2 });
      item(h).createdAt = new Date(NOW.getTime() - 2 * 60 * 60_000);
      h.reads.set('g1@g.us', new SessionNotConnectedError(S));
      await run(h);
      expect(item(h).status).toBe(I.FAILED);
    });

    it('limiar de alerta configurado', async () => {
      const h = withSettings(setup(), { contactsAlertThreshold: 1_000 });
      const warn = vi.fn();
      h.deps.log = { warn } as never;
      h.store.memberships.countDistinctContacts = async () => 999;
      h.reads.set('g1@g.us', [member('551100001'), member('551100002')]);
      await run(h);
      expect(warn.mock.calls[0]![0]).toEqual({ tenantId: T, contacts: 1_001, threshold: 1_000 });
    });
  });

  it('leitura vazia não marca saída de ninguém', async () => {
    const h = setup();
    h.reads.set('g1@g.us', [member('551100001')]);
    await run(h);
    h.queue.addItem({ id: 'i2', extractionId: 'ext-2', sessionId: S, tenantId: T, groupId: 'g1' });
    h.reads.set('g1@g.us', []);
    await run(h, at(10_000));
    expect(item(h, 'i2').status).toBe(I.DONE);
    expect(h.store.links.every((l) => l.leftAt === null)).toBe(true);
  });
});
