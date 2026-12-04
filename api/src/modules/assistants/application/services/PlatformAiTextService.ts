import type { ISecretCipher } from '../../../../shared/security/ISecretCipher';
import { AppError } from '../../../../shared/errors/AppError';
import { AiNotConfiguredError, AiProviderUnavailableError } from '../../../../shared/errors/internal/AiErrors';
import { logger } from '../../../../shared/logger/logger';
import type { EncryptedBlob } from '../../domain/contracts/AiRecords';
import type { IAiPlatformProviderRepository } from '../../domain/contracts/IAiPlatformProviderRepository';
import type { IAiSettingsRepository } from '../../domain/contracts/IAiSettingsRepository';
import type { AiTextResult } from '../../domain/contracts/IAiTextGenerator';
import type { IPlatformAiTextGenerator } from '../../domain/contracts/IPlatformAiTextGenerator';
import { platformProviderAad } from '../../domain/services/aiProviderDefaults';
import type { AiAdapterResolver } from '../use-cases/TestAiProviderUseCases';

/**
 * Sem tenant não há linha em `ai_usage_logs` (a tabela exige conta): o consumo sai no log estruturado
 * `platform ai usage`. Nunca loga prompt, resposta nem chave.
 */
export class PlatformAiTextService implements IPlatformAiTextGenerator {
  constructor(
    private readonly settings: Pick<IAiSettingsRepository, 'get'>,
    private readonly providers: Pick<IAiPlatformProviderRepository, 'findFirstEnabled' | 'findKey'>,
    private readonly cipher: () => ISecretCipher,
    private readonly adapters: AiAdapterResolver,
  ) {}

  async generate(input: Parameters<IPlatformAiTextGenerator['generate']>[0]): Promise<AiTextResult> {
    if (!(await this.settings.get()).platformEnabled) throw new AiNotConfiguredError();
    const provider = await this.providers.findFirstEnabled();
    const blob = provider ? await this.providers.findKey(provider.id) : null;
    if (!provider || !blob) throw new AiNotConfiguredError();

    const result = await this.adapters({ kind: provider.kind, baseUrl: provider.baseUrl }).generate({
      apiKey: this.decrypt(provider.id, blob),
      model: provider.model,
      system: input.system,
      prompt: input.prompt,
      maxOutputTokens: input.maxOutputTokens,
    });
    logger.info(
      {
        purpose: input.purpose,
        providerId: provider.id,
        model: provider.model,
        inputTokens: result.inputTokens,
        outputTokens: result.outputTokens,
      },
      'platform ai usage',
    );
    const text = result.text.trim();
    if (!text) throw new AiProviderUnavailableError('empty_response');
    return { text };
  }

  private decrypt(providerId: string, blob: EncryptedBlob): string {
    try {
      return this.cipher().decrypt(blob, platformProviderAad(providerId));
    } catch (err) {
      if (err instanceof AppError && err.code.startsWith('SECRET_CIPHER_')) {
        logger.warn({ providerId, code: err.code }, 'ai key decrypt failed');
        throw new AiNotConfiguredError();
      }
      throw err;
    }
  }
}
