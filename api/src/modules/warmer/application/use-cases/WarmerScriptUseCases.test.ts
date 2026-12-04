import { beforeEach, describe, expect, it, vi } from 'vitest';
import { WarmerScriptUseCases } from './WarmerScriptUseCases';

const repo = { list: vi.fn(), listEnabled: vi.fn(), create: vi.fn(), update: vi.fn() };
const audit = { create: vi.fn() };
const useCases = new WarmerScriptUseCases(repo, { get: async () => null }, audit);
const valid = { title: ' Bom  dia ', turns: [['oi  ', 'olá'], ['tudo bem?']], enabled: true };

beforeEach(() => {
  repo.create.mockImplementation(async (i) => ({ id: 's1', ...i }));
  repo.update.mockImplementation(async (id, i) => ({ id, enabled: true, ...i }));
});

describe('WarmerScriptUseCases', () => {
  it('cria com texto limpo e audita sem o conteúdo', async () => {
    await useCases.create(valid, 'u1');
    expect(repo.create).toHaveBeenCalledWith({ title: 'Bom dia', turns: [['oi', 'olá'], ['tudo bem?']], enabled: true, actorId: 'u1' });
    expect(audit.create).toHaveBeenCalledWith({
      userId: 'u1', action: 'WARMER_CONTENT_CHANGED', meta: { target: 'script', operation: 'create', scriptId: 's1', enabled: true },
    });
  });

  it.each([
    ['link', [['oi'], ['ok', 'veja https://a.com']], 'turns.1.1'],
    ['turno sem variante', [['oi'], []], 'turns.1'],
    ['um turno só', [['oi']], 'turns'],
  ])('recusa %s indicando o campo', async (_case, turns, field) => {
    await expect(useCases.create({ ...valid, turns }, 'u1')).rejects.toMatchObject({ statusCode: 400, meta: { field } });
    expect(repo.create).not.toHaveBeenCalled();
  });

  it('recusa título vazio', async () => {
    await expect(useCases.create({ ...valid, title: '  ' }, 'u1')).rejects.toMatchObject({ meta: { field: 'title' } });
  });

  it('atualiza só o que veio; inexistente = 404', async () => {
    await useCases.update('s1', { enabled: false }, 'u1');
    expect(repo.update).toHaveBeenCalledWith('s1', { enabled: false, actorId: 'u1' });
    repo.update.mockResolvedValue(null);
    await expect(useCases.update('x', { enabled: false }, 'u1')).rejects.toMatchObject({ statusCode: 404 });
  });
});
