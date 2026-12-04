import { afterAll, describe, expect, it } from 'vitest';
import { prisma } from '../../../shared/database/prisma.client';
import { DEFAULT_ENGINE_SETTINGS } from '../domain/services/engineSettings';
import { sanitizeDialogueTurns } from '../domain/services/sanitizeDialogue';

/** Migrations do Aquecedor no Postgres descartável (T10). */
const stamp = Date.now();

afterAll(async () => {
  await prisma.tenant.deleteMany({ where: { slug: { startsWith: `int-wm-schema-${stamp}` } } });
  await prisma.$disconnect();
});

describe('schema do aquecedor', () => {
  it('telefone não entra duas vezes entre habilitados, mas volta depois de removido; sessão nasce FULL', async () => {
    const enroll = async (tag: string, status = 'ACTIVE') => {
      const tenant = await prisma.tenant.create({ data: { name: tag, slug: `int-wm-schema-${stamp}-${tag}` } });
      const session = await prisma.session.create({ data: { tenantId: tenant.id, name: tag } });
      expect(session.ingestionMode).toBe('FULL');
      return prisma.warmerNumber.create({ data: { tenantId: tenant.id, sessionId: session.id, phone: `55${stamp}`, status } });
    };
    const first = await enroll('a');
    await expect(enroll('b')).rejects.toMatchObject({ code: 'P2002' });
    await prisma.warmerNumber.update({ where: { id: first.id }, data: { status: 'PAUSED' } });
    await expect(enroll('c')).rejects.toMatchObject({ code: 'P2002' });
    await prisma.warmerNumber.update({ where: { id: first.id }, data: { status: 'REMOVED' } });
    await expect(enroll('d')).resolves.toMatchObject({ status: 'ACTIVE' });
  });

  it('roteiros semeados: ao menos 20, 4 a 8 turnos, variantes alinhadas e texto aprovado pelo saneamento', async () => {
    const scripts = await prisma.warmerScript.findMany({ where: { id: { startsWith: 'warmer-script-' } } });
    expect(scripts.length).toBeGreaterThanOrEqual(20);
    for (const script of scripts) {
      const turns = script.turns as string[][];
      expect(turns.length).toBeGreaterThanOrEqual(4);
      expect(turns.length).toBeLessThanOrEqual(8);
      expect(new Set(turns.map((t) => t.length))).toEqual(new Set([3]));
      for (let variant = 0; variant < 3; variant += 1) {
        const texts = turns.map((t) => t[variant]!);
        expect(sanitizeDialogueTurns(texts, DEFAULT_ENGINE_SETTINGS.content.maxChars)).toEqual({ ok: true, turns: texts });
      }
    }
  });
});
