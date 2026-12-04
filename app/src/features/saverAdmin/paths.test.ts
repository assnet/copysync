import { describe, expect, it } from 'vitest';
import { activeSaverAdminTab, SAVER_RELEASE_PATH } from './paths';

describe('rotas do Saver no admin', () => {
  it('a raiz e caminho desconhecido abrem a visão geral', () => {
    expect(activeSaverAdminTab('/admin/saver')).toBe('overview');
    expect(activeSaverAdminTab('/admin/saver/outra')).toBe('overview');
    expect(activeSaverAdminTab('/admin/saver/contactsx')).toBe('overview');
  });

  it('reconhece a aba pelo caminho, com ou sem sub-rota', () => {
    expect(activeSaverAdminTab('/admin/saver/contacts')).toBe('contacts');
    expect(activeSaverAdminTab('/admin/saver/accounts/abc')).toBe('accounts');
    expect(SAVER_RELEASE_PATH).toBe('/admin/saver/accounts?release=1');
  });
});
