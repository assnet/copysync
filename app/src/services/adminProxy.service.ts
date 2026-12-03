import { apiClient } from './apiClient';
import type { ApiSuccess } from '@/types/api.types';
import type {
  ProxySettingsView,
  TestProxyInput,
  TestProxyResult,
  UpdateProxySettingsInput,
} from '@/features/proxyAdmin/types';

/** Proxy de leitura dos marketplaces — rotas só de super admin. A senha nunca volta da API. */
export const adminProxyService = {
  async get(): Promise<ProxySettingsView> {
    const res = await apiClient.get<ApiSuccess<ProxySettingsView>>('/admin/proxy-settings');
    return res.data.data;
  },

  /** 400 `INVALID_PROXY_SETTINGS` (`meta.field`) · 409 `PROXY_SETTINGS_CONFLICT`. */
  async update(input: UpdateProxySettingsInput): Promise<ProxySettingsView> {
    const res = await apiClient.put<ApiSuccess<ProxySettingsView>>('/admin/proxy-settings', input);
    return res.data.data;
  },

  async test(input: TestProxyInput): Promise<TestProxyResult> {
    const res = await apiClient.post<ApiSuccess<TestProxyResult>>('/admin/proxy-settings/test', input);
    return res.data.data;
  },
};
