import { describe, expect, it } from 'vitest';
import { canWarmer, type WarmerRole } from './warmerPermissions';

describe('permissões do aquecedor', () => {
  it('ADMIN e super admin gerenciam', () => {
    expect(canWarmer('ADMIN', 'manage')).toBe(true);
    expect(canWarmer('SUPER_ADMIN', 'manage')).toBe(true);
  });

  it('OPERATOR vê, mas não habilita, pausa, remove nem aceita o termo', () => {
    expect(canWarmer('OPERATOR', 'view')).toBe(true);
    expect(canWarmer('OPERATOR', 'manage')).toBe(false);
  });

  it('papel desconhecido não faz nada', () => {
    expect(canWarmer('GUEST' as WarmerRole, 'view')).toBe(false);
  });
});
