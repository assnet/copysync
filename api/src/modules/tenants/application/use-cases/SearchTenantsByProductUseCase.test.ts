import { describe, expect, it, vi } from 'vitest';
import { SearchTenantsByProductUseCase } from './SearchTenantsByProductUseCase';

describe('SearchTenantsByProductUseCase', () => {
  const setup = () => {
    const search = vi.fn(async () => []);
    return { search, uc: new SearchTenantsByProductUseCase({ search }, 'SAVER') };
  };

  it('procura o termo limpo no produto do módulo, com teto do servidor', async () => {
    const { uc, search } = setup();
    await uc.execute({ isSuperAdmin: true }, '  loja ');
    expect(search).toHaveBeenCalledWith('SAVER', 'loja', 20);
  });

  it('menos de 2 letras = 400 e sem super admin = 403, sem consultar', async () => {
    const { uc, search } = setup();
    await expect(uc.execute({ isSuperAdmin: true }, ' a ')).rejects.toMatchObject({ statusCode: 400, meta: { field: 'search' } });
    await expect(uc.execute({ isSuperAdmin: false }, 'loja')).rejects.toMatchObject({ statusCode: 403 });
    expect(search).not.toHaveBeenCalled();
  });
});
