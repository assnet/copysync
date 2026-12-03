import type { AiTextRequest, AiTextResult } from './IAiTextGenerator';

/**
 * Texto para uso da PRÓPRIA plataforma (conteúdo que não pertence a nenhum tenant): sempre o provedor da plataforma,
 * nunca a chave de um tenant, e sem consumir a cota diária de ninguém. Quem chama tem de ter orçamento próprio.
 * Texto para um tenant continua em `IAiTextGenerator`.
 */
export interface IPlatformAiTextGenerator {
  /** Mesmos erros de `IAiTextGenerator`, exceto `AI_DAILY_LIMIT_REACHED`. */
  generate(input: Omit<AiTextRequest, 'tenantId'>): Promise<AiTextResult>;
}
