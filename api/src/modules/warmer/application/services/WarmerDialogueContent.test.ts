import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { WarmerMediaAsset, WarmerScript } from '../../domain/entities/WarmerEntities';
import { DEFAULT_ENGINE_SETTINGS, type WarmerEngineSettings } from '../../domain/services/engineSettings';
import { WarmerDialogueContent } from './WarmerDialogueContent';

const NOW = new Date('2026-12-04T15:00:00Z');
const SCRIPT: WarmerScript = {
  id: 's1', title: 's', turns: [['oi'], ['olá'], ['tudo bem?']], enabled: true, updatedById: null, updatedAt: NOW,
};
const listScripts = vi.fn();
const listMedia = vi.fn();
const countAiSince = vi.fn();
const write = vi.fn();

const content = new WarmerDialogueContent({
  scripts: { listEnabled: listScripts },
  media: { listEnabled: listMedia },
  dialogues: { countAiSince },
  writer: { write },
  rng: () => 0.1,
});
const settings = (patch: { aiPercent?: number; media?: Partial<WarmerEngineSettings['media']> } = {}): WarmerEngineSettings => ({
  ...DEFAULT_ENGINE_SETTINGS,
  content: { ...DEFAULT_ENGINE_SETTINGS.content, aiPercent: patch.aiPercent ?? 100, aiDialoguesPerDay: 5 },
  media: { enabled: false, maxBytes: 1_000, ...patch.media },
});
const compose = (s = settings(), percent = 0) =>
  content.compose({ turns: 3, mediaPercent: { initiator: percent, responder: percent }, settings: s, now: NOW });

beforeEach(() => {
  listScripts.mockResolvedValue([SCRIPT]);
  listMedia.mockResolvedValue([{ id: 'm1', kind: 'IMAGE', sizeBytes: 900 } as WarmerMediaAsset]);
  countAiSince.mockResolvedValue(4);
  write.mockResolvedValue(['a', 'b', 'c']);
});

describe('WarmerDialogueContent', () => {
  it('dentro do orçamento usa a IA e conta o dia de Brasília', async () => {
    await expect(compose()).resolves.toMatchObject({ source: 'AI', scriptId: null, turns: [{ body: 'a' }, { body: 'b' }, { body: 'c' }] });
    expect(countAiSince).toHaveBeenCalledWith(new Date('2026-12-04T03:00:00Z'));
    expect(write).toHaveBeenCalledWith({ turns: 3, maxChars: 220 });
  });

  it('orçamento esgotado: roteiro, sem chamar a IA', async () => {
    countAiSince.mockResolvedValue(5);
    await expect(compose()).resolves.toMatchObject({ source: 'SCRIPT', scriptId: 's1' });
    expect(write).not.toHaveBeenCalled();
  });

  it('IA indisponível ou contagem com erro: roteiro', async () => {
    write.mockResolvedValue(null);
    await expect(compose()).resolves.toMatchObject({ source: 'SCRIPT' });
    countAiSince.mockRejectedValue(new Error('db'));
    await expect(compose()).resolves.toMatchObject({ source: 'SCRIPT' });
  });

  it('roteiro que cabe no teto sai inteiro, mesmo maior que o sorteado, e evita os recentes', async () => {
    const other = { ...SCRIPT, id: 's2' };
    listScripts.mockResolvedValue([SCRIPT, other]);
    const result = await content.compose({
      turns: 2, maxTurns: 8, avoidScriptIds: ['s1'], mediaPercent: { initiator: 0, responder: 0 },
      settings: settings({ aiPercent: 0 }), now: NOW,
    });
    expect(result).toMatchObject({ scriptId: 's2', turns: { length: 3 } });
  });

  it('aiPercent 0 nunca chama a IA; sem roteiro não há conversa', async () => {
    listScripts.mockResolvedValue([]);
    await expect(compose(settings({ aiPercent: 0 }))).resolves.toBeNull();
    expect(write).not.toHaveBeenCalled();
  });

  it('mídia desligada ou fase com 0 % nem lê o acervo', async () => {
    await compose(settings(), 100);
    await compose(settings({ media: { enabled: true } }), 0);
    expect(listMedia).not.toHaveBeenCalled();
  });

  it('mídia ligada entra na conversa, menos a que passa do tamanho atual', async () => {
    const result = await compose(settings({ media: { enabled: true } }), 100);
    expect(result?.turns.map((t) => t.mediaAssetId)).toEqual([null, 'm1', null]);
    const small = await compose(settings({ media: { enabled: true, maxBytes: 800 } }), 100);
    expect(small?.turns.every((t) => t.kind === 'TEXT')).toBe(true);
  });

  it('acervo fora do ar: conversa só com texto', async () => {
    listMedia.mockRejectedValue(new Error('db'));
    const result = await compose(settings({ media: { enabled: true } }), 100);
    expect(result?.turns.every((t) => t.kind === 'TEXT')).toBe(true);
  });
});
