/** Quem pode o quê no Aquecedor: `OPERATOR` só vê; `manage` = habilitar, pausar, retomar, remover e aceitar o termo. */
export type WarmerRole = 'SUPER_ADMIN' | 'ADMIN' | 'OPERATOR';
export type WarmerAction = 'view' | 'manage';

export function canWarmer(role: WarmerRole, action: WarmerAction): boolean {
  if (role === 'ADMIN' || role === 'SUPER_ADMIN') return true;
  return role === 'OPERATOR' && action === 'view';
}
