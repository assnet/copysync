import { apiClient } from './apiClient';
import type { ApiSuccess } from '@/types/api.types';
import type {
  CreateDedicatedSessionInput, DedicatedSession, WarmerAccess, WarmerOverview, WarmerPlanLimits, WarmerSessionItem,
} from '@/features/warmer/types';

const BASE = '/warmer';
const numberPath = (id: string) => `${BASE}/numbers/${encodeURIComponent(id)}`;

/** Aquecedor de Chip do cliente. Erros traduzidos em `features/warmer/errors.ts`. */
export const warmerService = {
  /** Visibilidade no menu (audiência). Nunca 403/404. */
  async getAccess(): Promise<WarmerAccess> {
    const res = await apiClient.get<ApiSuccess<WarmerAccess>>(`${BASE}/access`);
    return res.data.data;
  },

  /** Limites gravados dos planos, para a vitrine. Fora do gate de produto; fora da audiência, 404. */
  async getPlans(): Promise<WarmerPlanLimits[]> {
    const res = await apiClient.get<ApiSuccess<{ plans: WarmerPlanLimits[] }>>(`${BASE}/plans`);
    return res.data.data.plans;
  },

  /** A própria leitura habilita a sessão só de aquecimento que acabou de conectar. */
  async getOverview(): Promise<WarmerOverview> {
    const res = await apiClient.get<ApiSuccess<WarmerOverview>>(`${BASE}/overview`);
    return res.data.data;
  },

  async acceptTerm(version: string): Promise<void> {
    await apiClient.post(`${BASE}/term-acceptances`, { version });
  },

  async enable(sessionId: string): Promise<WarmerSessionItem> {
    const res = await apiClient.post<ApiSuccess<WarmerSessionItem>>(`${BASE}/numbers`, { sessionId });
    return res.data.data;
  },

  async setActive(numberId: string, active: boolean): Promise<WarmerSessionItem> {
    const res = await apiClient.patch<ApiSuccess<WarmerSessionItem>>(numberPath(numberId), { active });
    return res.data.data;
  },

  async remove(numberId: string): Promise<void> {
    await apiClient.delete(numberPath(numberId));
  },

  async resumeAfterRestriction(numberId: string): Promise<WarmerSessionItem> {
    const res = await apiClient.post<ApiSuccess<WarmerSessionItem>>(`${numberPath(numberId)}/resume-after-restriction`);
    return res.data.data;
  },

  /** Cria a sessão já ocupando a vaga; conectar é o fluxo comum de `sessionService`. */
  async createDedicatedSession(body: CreateDedicatedSessionInput): Promise<DedicatedSession> {
    const res = await apiClient.post<ApiSuccess<DedicatedSession>>(`${BASE}/dedicated-sessions`, body);
    return res.data.data;
  },
};
