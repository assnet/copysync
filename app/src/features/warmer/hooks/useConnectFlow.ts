import { usePersistedState } from '@/hooks/usePersistedState';

export interface ConnectFlowState {
  /** `create` = número novo só para aquecer; `connect` = sessão que já existe; null = fechado. */
  mode: 'create' | 'connect' | null;
  /** 0 número · 1 nome · 2 conectar (o "Pronto" vem do status da sessão, nunca é salvo). */
  step: 0 | 1 | 2;
  phoneInput: string;
  name: string;
  sessionId: string | null;
}

const CLOSED: ConnectFlowState = { mode: null, step: 0, phoneInput: '', name: '', sessionId: null };

/** Recarregar a página volta ao mesmo passo; `clear()` ao concluir ou desistir. */
export function useConnectFlow(tenantId: string | null) {
  const [flow, setFlow, clear] = usePersistedState<ConnectFlowState>(`warmer.connectFlow.${tenantId ?? ''}`, CLOSED, { version: 1 });
  return {
    flow,
    patch: (partial: Partial<ConnectFlowState>) => setFlow((prev) => ({ ...prev, ...partial })),
    openCreate: () => setFlow((prev) => (prev.mode === 'create' ? prev : { ...CLOSED, mode: 'create' })),
    openConnect: (sessionId: string) => setFlow({ ...CLOSED, mode: 'connect', step: 2, sessionId }),
    clear,
  };
}
