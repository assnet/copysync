import { apiClient } from './apiClient';
import type { ApiSuccess } from '@/types/api.types';
import type {
  CreateWarmerScriptInput, UpdateWarmerScriptInput, UpdateWarmerSettingsInput, WarmerAdminNumber, WarmerAdminNumberDetail,
  WarmerAdminNumberPage, WarmerAdminOverview, WarmerExchangeDetail, WarmerExchangeFilters, WarmerExchangeMap,
  WarmerExchangePage, WarmerMapWindow, WarmerMediaAsset, WarmerMediaKind, WarmerNumberAction, WarmerNumberFilters,
  WarmerRestrictionFilters, WarmerRestrictionPage, WarmerScript, WarmerSettingsResponse, WarmerTenantExtraNumbers,
  WarmerTenantMatch,
} from '@/features/warmerAdmin/types';

const BASE = '/admin/warmer';
const id = encodeURIComponent;

/** Só o que tem valor vai na query; o resto a API trata como sem filtro. */
function toParams(values: object): Record<string, string> {
  return Object.fromEntries(
    Object.entries(values)
      .filter(([, v]) => v !== undefined && v !== null && v !== '')
      .map(([k, v]) => [k, String(v)]),
  );
}

async function get<T>(path: string, params: object = {}): Promise<T> {
  const res = await apiClient.get<ApiSuccess<T>>(`${BASE}${path}`, { params: toParams(params) });
  return res.data.data;
}

/**
 * Aquecedor no admin: rotas só de super admin (403 para os demais). Listas por cursor assinado, sem `limit`:
 * a próxima página manda os mesmos filtros + `nextCursor`; 400 `WARMER_CURSOR_INVALID` → recomeçar do início.
 */
export const adminWarmerService = {
  getOverview(): Promise<WarmerAdminOverview> {
    return get('/overview');
  },

  /** Com `focus`: só o número e os parceiros dele. Sem dados vem com listas vazias, não erro. */
  getMap(window: WarmerMapWindow, focus: string | null = null): Promise<WarmerExchangeMap> {
    return get('/map', { window, focus });
  },

  listNumbers(filters: WarmerNumberFilters = {}, cursor: string | null = null): Promise<WarmerAdminNumberPage> {
    return get('/numbers', { ...filters, search: filters.search?.trim().slice(0, 100), cursor });
  },

  /** 404 `WARMER_NUMBER_NOT_FOUND`. */
  getNumber(numberId: string): Promise<WarmerAdminNumberDetail> {
    return get(`/numbers/${id(numberId)}`);
  },

  /** 403 `PLAN_LIMIT_REACHED` · 404 · 409 `WARMER_ACTION_NOT_ALLOWED` (`meta.reason`). */
  async runNumberAction(numberId: string, action: WarmerNumberAction): Promise<WarmerAdminNumber> {
    const res = await apiClient.post<ApiSuccess<WarmerAdminNumber>>(`${BASE}/numbers/${id(numberId)}/actions`, { action });
    return res.data.data;
  },

  listExchanges(filters: WarmerExchangeFilters = {}, cursor: string | null = null): Promise<WarmerExchangePage> {
    return get('/exchanges', { ...filters, cursor });
  },

  /** 404 `NOT_FOUND` = apagada pela retenção. */
  getExchange(exchangeId: string): Promise<WarmerExchangeDetail> {
    return get(`/exchanges/${id(exchangeId)}`);
  },

  listRestrictions(filters: WarmerRestrictionFilters = {}, cursor: string | null = null): Promise<WarmerRestrictionPage> {
    return get('/restrictions', { ...filters, cursor });
  },

  getSettings(): Promise<WarmerSettingsResponse> {
    return get('/settings');
  },

  /** 400 `WARMER_SETTINGS_INVALID` (`meta.field`, caminho com pontos) · 409 `WARMER_SETTINGS_CONFLICT`. */
  async updateSettings(input: UpdateWarmerSettingsInput): Promise<WarmerSettingsResponse> {
    const res = await apiClient.put<ApiSuccess<WarmerSettingsResponse>>(`${BASE}/settings`, input);
    return res.data.data;
  },

  /** Até 20 contas por trecho do nome ou do endereço; menos de 2 letras = 400. */
  async searchTenants(search: string): Promise<WarmerTenantMatch[]> {
    return (await get<{ items: WarmerTenantMatch[] }>('/tenants', { search: search.trim().slice(0, 100) })).items;
  },

  getExtraNumbers(tenantId: string): Promise<WarmerTenantExtraNumbers> {
    return get(`/tenants/${id(tenantId)}/extra-numbers`);
  },

  /** `extraNumbers` de 0 a 500. */
  async setExtraNumbers(tenantId: string, extraNumbers: number): Promise<WarmerTenantExtraNumbers> {
    const res = await apiClient.put<ApiSuccess<WarmerTenantExtraNumbers>>(
      `${BASE}/tenants/${id(tenantId)}/extra-numbers`,
      { extraNumbers },
    );
    return res.data.data;
  },

  /**
   * Libera (exige `planSlug`) ou suspende o Aquecedor da conta, pela rota de produtos do super admin.
   * 400 `VALIDATION_ERROR` · 404 `NOT_FOUND` (conta inexistente).
   */
  async setTenantPlan(tenantId: string, input: { status: 'ACTIVE' | 'INACTIVE'; planSlug?: string | null }): Promise<void> {
    await apiClient.put(`/admin/tenants/${id(tenantId)}/products/WARMER`, input);
  },

  async listScripts(): Promise<WarmerScript[]> {
    return (await get<{ scripts: WarmerScript[] }>('/scripts')).scripts;
  },

  /** 400 `VALIDATION_ERROR` com `meta.field` (`title`, `turns.2.0`) e, em texto reprovado, `meta.reason`. */
  async createScript(input: CreateWarmerScriptInput): Promise<WarmerScript> {
    const res = await apiClient.post<ApiSuccess<WarmerScript>>(`${BASE}/scripts`, input);
    return res.data.data;
  },

  async updateScript(scriptId: string, input: UpdateWarmerScriptInput): Promise<WarmerScript> {
    const res = await apiClient.patch<ApiSuccess<WarmerScript>>(`${BASE}/scripts/${id(scriptId)}`, input);
    return res.data.data;
  },

  async listMedia(): Promise<WarmerMediaAsset[]> {
    return (await get<{ assets: WarmerMediaAsset[] }>('/media')).assets;
  },

  /**
   * Registra no acervo um arquivo já enviado por `chunkedUpload`. Precisa de conta ativa (`X-Tenant-Id` vem do
   * `apiClient`): o upload em partes pertence ao usuário + conta. Arquivo repetido devolve o que já existia.
   */
  async createMedia(input: { uploadId: string; kind: WarmerMediaKind }): Promise<WarmerMediaAsset> {
    const res = await apiClient.post<ApiSuccess<WarmerMediaAsset>>(`${BASE}/media`, input);
    return res.data.data;
  },

  async setMediaEnabled(assetId: string, enabled: boolean): Promise<WarmerMediaAsset> {
    const res = await apiClient.patch<ApiSuccess<WarmerMediaAsset>>(`${BASE}/media/${id(assetId)}`, { enabled });
    return res.data.data;
  },
};
