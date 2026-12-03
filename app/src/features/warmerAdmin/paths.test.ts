import { describe, expect, it } from 'vitest';
import { activeWarmerAdminTab, warmerExchangesPath, warmerNumberPath } from './paths';

describe('rotas do aquecedor no admin', () => {
  it('a raiz e caminho desconhecido abrem o mapa', () => {
    expect(activeWarmerAdminTab('/admin/warmer')).toBe('map');
    expect(activeWarmerAdminTab('/admin/warmer/outra')).toBe('map');
    expect(activeWarmerAdminTab('/admin/warmer/numbersx')).toBe('map');
  });

  it('reconhece a aba pelo caminho, com ou sem sub-rota', () => {
    expect(activeWarmerAdminTab('/admin/warmer/settings')).toBe('settings');
    expect(activeWarmerAdminTab('/admin/warmer/exchanges/abc')).toBe('exchanges');
  });

  it('leva o id do número na query', () => {
    expect(warmerNumberPath('a/b')).toBe('/admin/warmer/numbers?numberId=a%2Fb');
    expect(warmerExchangesPath('n1')).toBe('/admin/warmer/exchanges?numberId=n1');
    expect(warmerExchangesPath()).toBe('/admin/warmer/exchanges');
  });
});
