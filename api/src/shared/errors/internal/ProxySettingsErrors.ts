import { AppError } from '../AppError';

// ── Configuração do proxy de marketplaces (docs: .specs/features/marketplace-proxy) ──

/** URL fora do protocolo aceito (http/https) ou marketplace desconhecido (PXY-05). */
export class InvalidProxySettingsError extends AppError {
  constructor(public readonly field: string, reason: string) {
    super('INVALID_PROXY_SETTINGS', `Invalid proxy setting "${field}": ${reason}`, 400, { field });
  }
}

/** Outro super admin salvou depois do `expectedUpdatedAt` informado (PXY-05). */
export class ProxySettingsConflictError extends AppError {
  constructor() {
    super('PROXY_SETTINGS_CONFLICT', 'Proxy settings were changed by someone else', 409);
  }
}
