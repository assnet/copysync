import { describe, expect, it } from 'vitest';
import type { SessionItem } from '@/types/api.types';
import { isWarmerOnlySession, productSessions } from './productSessions';

const session = (id: string, ingestionMode?: SessionItem['ingestionMode']) =>
  ({ id, ...(ingestionMode ? { ingestionMode } : {}) }) as SessionItem;

describe('productSessions', () => {
  it('tira só a sessão de aquecimento e mantém a ordem', () => {
    expect(productSessions([session('a', 'FULL'), session('b', 'WARMER'), session('c')]).map((s) => s.id)).toEqual(['a', 'c']);
  });

  it('API antiga (sem o campo) = sessão completa; lista ausente = vazia', () => {
    expect(isWarmerOnlySession(session('a'))).toBe(false);
    expect(productSessions(undefined)).toEqual([]);
  });
});
