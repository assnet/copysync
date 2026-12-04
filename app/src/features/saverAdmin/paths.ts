/** Rotas do Saver no admin (uma aba por sub-rota; a raiz abre a visão geral). */
export const SAVER_ADMIN_PATH = '/admin/saver';

export type SaverAdminTabId = 'overview' | 'accounts' | 'contacts' | 'settings';

/** Na ordem das abas. */
export const SAVER_ADMIN_TABS: readonly { id: SaverAdminTabId; path: string }[] = [
  { id: 'overview', path: `${SAVER_ADMIN_PATH}/overview` },
  { id: 'accounts', path: `${SAVER_ADMIN_PATH}/accounts` },
  { id: 'contacts', path: `${SAVER_ADMIN_PATH}/contacts` },
  { id: 'settings', path: `${SAVER_ADMIN_PATH}/settings` },
];

export const saverAdminTabPath = (id: SaverAdminTabId): string => `${SAVER_ADMIN_PATH}/${id}`;

/** Aba pela URL; a raiz e caminho desconhecido caem na visão geral. */
export function activeSaverAdminTab(pathname: string): SaverAdminTabId {
  const match = SAVER_ADMIN_TABS.find((t) => pathname === t.path || pathname.startsWith(`${t.path}/`));
  return match?.id ?? 'overview';
}

/** Parâmetro da URL que abre "Liberar conta" em Contas: `1` = conta ativa do super admin; senão, o id da conta. */
export const SAVER_RELEASE_PARAM = 'release';
export const SAVER_RELEASE_ACTIVE = '1';
export const SAVER_RELEASE_PATH = `${SAVER_ADMIN_PATH}/accounts?${SAVER_RELEASE_PARAM}=${SAVER_RELEASE_ACTIVE}`;

export const PLAN_ENTITLEMENTS_PATH = '/admin/plan-entitlements';
