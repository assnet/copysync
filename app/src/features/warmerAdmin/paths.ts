/** Rotas do Aquecedor no admin (uma aba por sub-rota; a raiz abre o mapa). */
export const WARMER_ADMIN_PATH = '/admin/warmer';

export type WarmerAdminTabId = 'map' | 'overview' | 'numbers' | 'exchanges' | 'settings' | 'content';

/** Na ordem das abas. */
export const WARMER_ADMIN_TABS: readonly { id: WarmerAdminTabId; path: string }[] = [
  { id: 'map', path: `${WARMER_ADMIN_PATH}/map` },
  { id: 'overview', path: `${WARMER_ADMIN_PATH}/overview` },
  { id: 'numbers', path: `${WARMER_ADMIN_PATH}/numbers` },
  { id: 'exchanges', path: `${WARMER_ADMIN_PATH}/exchanges` },
  { id: 'settings', path: `${WARMER_ADMIN_PATH}/settings` },
  { id: 'content', path: `${WARMER_ADMIN_PATH}/content` },
];

/** Aba pela URL; a raiz e caminho desconhecido caem no mapa. */
export function activeWarmerAdminTab(pathname: string): WarmerAdminTabId {
  const match = WARMER_ADMIN_TABS.find((t) => pathname === t.path || pathname.startsWith(`${t.path}/`));
  return match?.id ?? 'map';
}

/** Parâmetro da URL com o id do número: abre o detalhe em Números e filtra em Trocas. */
export const WARMER_NUMBER_PARAM = 'numberId';

/** Parâmetro da URL que abre "Liberar conta" em Números: `1` = conta ativa; senão, o id da conta. */
export const WARMER_RELEASE_PARAM = 'release';
export const WARMER_RELEASE_ACTIVE = '1';
export const WARMER_RELEASE_PATH = `${WARMER_ADMIN_PATH}/numbers?${WARMER_RELEASE_PARAM}=${WARMER_RELEASE_ACTIVE}`;

export function warmerNumberPath(numberId: string): string {
  return `${WARMER_ADMIN_PATH}/numbers?${WARMER_NUMBER_PARAM}=${encodeURIComponent(numberId)}`;
}

export function warmerExchangesPath(numberId?: string): string {
  const base = `${WARMER_ADMIN_PATH}/exchanges`;
  return numberId ? `${base}?${WARMER_NUMBER_PARAM}=${encodeURIComponent(numberId)}` : base;
}
