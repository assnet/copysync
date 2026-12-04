import { apiClient } from './apiClient';
import { filenameFromDisposition } from './saver.service';
import type { ApiSuccess } from '@/types/api.types';
import { BRAZIL_DDI, isCountryCode } from '@/features/saverAdmin/phoneRegions';
import type {
  PlatformContactDetail, PlatformContactFilters, PlatformContactsFile, PlatformContactsPage, PlatformContactsSummary,
  PlatformTenantsPage,
} from '@/features/saverAdmin/types';
import type {
  SaverAccountFilters, SaverAdminAccount, SaverAdminAccountDetail, SaverAdminAccountsPage, SaverAdminOverview, SaverEngineSettings,
  SaverEngineSettingsResponse, SaverPlanSlug, SaverTenantMatch,
} from '@/features/saverAdmin/adminTypes';

const BASE = '/admin/saver';

/** `YYYY-MM-DD` local → ISO. `to` cobre o dia inteiro. Vazio = sem filtro. */
function dayToIso(day: string, endOfDay: boolean): string | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return undefined;
  const d = new Date(`${day}T${endOfDay ? '23:59:59.999' : '00:00:00'}`);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
}

/** Filtros no formato da API: só os preenchidos. Nunca `limit`/`offset` (a página é do servidor). */
export function toPlatformFilterParams(f: PlatformContactFilters): Record<string, string> {
  const out: Record<string, string> = {};
  const search = f.search.trim();
  if (search) out.search = search.slice(0, 100);
  if (f.tenantId) out.tenantId = f.tenantId;
  const from = dayToIso(f.from, false);
  const to = dayToIso(f.to, true);
  if (from) out.from = from;
  if (to) out.to = to;
  // Só código de país inteiro (valor velho ou adulterado no navegador não pode virar 400 da API).
  if (isCountryCode(f.ddi)) {
    out.ddi = f.ddi;
    // DDD só existe no Brasil: a API recusa DDD com outro DDI.
    if (f.ddi === BRAZIL_DDI && /^\d{2}$/.test(f.ddd)) out.ddd = f.ddd;
  }
  return out;
}

/**
 * Base de contatos da plataforma (só super admin; a API recusa os demais com 403). Lista por cursor
 * assinado: a próxima página manda os mesmos filtros + o `nextCursor` recebido, nada mais. Cursor
 * inválido = 400 `SAVER_CURSOR_INVALID` (a tela recomeça da 1ª página).
 */
export const saverAdminService = {
  async listContacts(filters: PlatformContactFilters, cursor: string | null): Promise<PlatformContactsPage> {
    const params = { ...toPlatformFilterParams(filters), ...(cursor ? { cursor } : {}) };
    const res = await apiClient.get<ApiSuccess<PlatformContactsPage>>(`${BASE}/contacts`, { params });
    return res.data.data;
  },

  /** Indicadores (contagens) com os mesmos filtros da lista, sem cursor. Leitura lenta = 503. */
  async getSummary(filters: PlatformContactFilters): Promise<PlatformContactsSummary> {
    const res = await apiClient.get<ApiSuccess<PlatformContactsSummary>>(`${BASE}/contacts/summary`, { params: toPlatformFilterParams(filters) });
    return res.data.data;
  },

  async getContact(id: string): Promise<PlatformContactDetail> {
    const res = await apiClient.get<ApiSuccess<PlatformContactDetail>>(`${BASE}/contacts/${encodeURIComponent(id)}`);
    return res.data.data;
  },

  /** Contas com vínculo na base, para o filtro. Só o cursor recebido; nunca `limit`. */
  async listTenants(cursor: string | null): Promise<PlatformTenantsPage> {
    const res = await apiClient.get<ApiSuccess<PlatformTenantsPage>>(`${BASE}/tenants`, { params: cursor ? { cursor } : {} });
    return res.data.data;
  },

  /** CSV por stream (auditado). Com `responseType: 'blob'` o erro chega só com `status`. */
  async exportContacts(filters: PlatformContactFilters, fallbackName: string): Promise<PlatformContactsFile> {
    const res = await apiClient.post<Blob>(`${BASE}/exports`, toPlatformFilterParams(filters), { responseType: 'blob' });
    return { blob: res.data, filename: filenameFromDisposition(res.headers?.['content-disposition'], fallbackName) };
  },

  /** 503 `SAVER_OVERVIEW_UNAVAILABLE` = leitura lenta; tentar de novo. */
  async getOverview(): Promise<SaverAdminOverview> {
    const res = await apiClient.get<ApiSuccess<SaverAdminOverview>>(`${BASE}/overview`);
    return res.data.data;
  },

  /** Contas com o produto, por cursor (página do servidor; nunca `limit`). 400 `SAVER_CURSOR_INVALID` recomeça. */
  async listAccounts(filters: SaverAccountFilters, cursor: string | null): Promise<SaverAdminAccountsPage> {
    const search = filters.search.trim().slice(0, 80);
    const params = {
      ...(search ? { search } : {}),
      ...(filters.plan ? { plan: filters.plan } : {}),
      ...(filters.status ? { status: filters.status } : {}),
      ...(cursor ? { cursor } : {}),
    };
    const res = await apiClient.get<ApiSuccess<{ items: SaverAdminAccount[]; nextCursor: string | null }>>(`${BASE}/accounts`, { params });
    const { items, nextCursor } = res.data.data;
    return { items: items.map((account) => ({ ...account, id: account.tenantId })), nextCursor };
  },

  /** Qualquer conta, inclusive sem o produto (`product: null`). 404 = conta inexistente. */
  async getAccount(tenantId: string): Promise<SaverAdminAccountDetail> {
    const res = await apiClient.get<ApiSuccess<SaverAdminAccountDetail>>(`${BASE}/accounts/${encodeURIComponent(tenantId)}`);
    return res.data.data;
  },

  /** Até 20 contas da plataforma por trecho do nome ou do endereço; menos de 2 letras = 400. */
  async searchTenants(search: string): Promise<SaverTenantMatch[]> {
    const res = await apiClient.get<ApiSuccess<{ items: SaverTenantMatch[] }>>(`${BASE}/tenants/search`, { params: { search: search.trim().slice(0, 80) } });
    return res.data.data.items;
  },

  /** Libera (com `planSlug`) ou suspende o Saver da conta, pela rota de produtos do super admin. */
  async setTenantPlan(tenantId: string, input: { status: 'ACTIVE'; planSlug: SaverPlanSlug } | { status: 'INACTIVE' }): Promise<void> {
    await apiClient.put(`/admin/tenants/${encodeURIComponent(tenantId)}/products/SAVER`, input);
  },

  async getSettings(): Promise<SaverEngineSettingsResponse> {
    const res = await apiClient.get<ApiSuccess<SaverEngineSettingsResponse>>(`${BASE}/settings`);
    return res.data.data;
  },

  /** 400 `SAVER_SETTINGS_INVALID` (`meta.field`) · 409 `SAVER_SETTINGS_CONFLICT` (outro super admin gravou antes). */
  async updateSettings(input: { settings: SaverEngineSettings; expectedUpdatedAt: string | null }): Promise<SaverEngineSettingsResponse> {
    const res = await apiClient.put<ApiSuccess<SaverEngineSettingsResponse>>(`${BASE}/settings`, input);
    return res.data.data;
  },
};
