import { describe, it, expect } from 'vitest';
import {
  EMPTY_PROXY_SETTINGS,
  isProxyEnabledFor,
  isSupportedProxyUrl,
  sanitizeMarketplaces,
  type ProxySettings,
} from './ProxySettings';

const base: ProxySettings = {
  ...EMPTY_PROXY_SETTINGS,
  enabled: true,
  url: 'http://proxy.local:8080',
};

describe('isProxyEnabledFor', () => {
  it('desabilitado → false', () => {
    expect(isProxyEnabledFor({ ...base, enabled: false }, 'KABUM')).toBe(false);
  });

  it('null → false', () => {
    expect(isProxyEnabledFor(null, 'KABUM')).toBe(false);
  });

  it('url vazia → false mesmo habilitado', () => {
    expect(isProxyEnabledFor({ ...base, url: '' }, 'KABUM')).toBe(false);
  });

  it('marketplaces vazio = global → true para qualquer provider', () => {
    expect(isProxyEnabledFor(base, 'KABUM')).toBe(true);
    expect(isProxyEnabledFor(base, 'MAGALU')).toBe(true);
  });

  it('marketplace listado → true', () => {
    expect(isProxyEnabledFor({ ...base, marketplaces: ['MAGALU', 'AMAZON'] }, 'MAGALU')).toBe(true);
  });

  it('marketplace fora da lista → false', () => {
    expect(isProxyEnabledFor({ ...base, marketplaces: ['MAGALU'] }, 'KABUM')).toBe(false);
  });
});

describe('isSupportedProxyUrl', () => {
  it.each(['http://p:8080', 'https://p:8080'])('aceita %s', (u) => {
    expect(isSupportedProxyUrl(u)).toBe(true);
  });

  it.each(['socks5://p:1080', 'ftp://p', 'nao-url', ''])('recusa %s', (u) => {
    expect(isSupportedProxyUrl(u)).toBe(false);
  });
});

describe('sanitizeMarketplaces', () => {
  it('mantém só providers válidos, sem duplicar', () => {
    expect(sanitizeMarketplaces(['KABUM', 'MAGALU', 'KABUM', 'FOO', 123])).toEqual(['KABUM', 'MAGALU']);
  });

  it('não-array → []', () => {
    expect(sanitizeMarketplaces('KABUM')).toEqual([]);
    expect(sanitizeMarketplaces(null)).toEqual([]);
  });
});
