import { describe, expect, it, vi } from 'vitest';
import { SearchWarmerTenantsUseCase } from './SearchWarmerTenantsUseCase';
import { platformActor } from './warmerPanelFakes';

describe('SearchWarmerTenantsUseCase', () => {
  const setup = () => {
    const search = vi.fn(async () => []);
    return { search, uc: new SearchWarmerTenantsUseCase({ search }) };
  };

  it('procura o termo limpo, com teto do servidor', async () => {
    const { uc, search } = setup();
    await uc.execute(platformActor(), '  loja ');
    expect(search).toHaveBeenCalledWith('WARMER', 'loja', 20);
  });

  it('menos de 2 letras = 400 e sem super admin = 403, sem consultar', async () => {
    const { uc, search } = setup();
    await expect(uc.execute(platformActor(), ' a ')).rejects.toMatchObject({ statusCode: 400, meta: { field: 'search' } });
    await expect(uc.execute(platformActor(false), 'loja')).rejects.toMatchObject({ statusCode: 403 });
    expect(search).not.toHaveBeenCalled();
  });
});
