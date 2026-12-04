import type { IAuditLogRepository } from '../../../../shared/audit/IAuditLogRepository';
import { NotFoundError, ValidationError } from '../../../../shared/errors/internal/ResourceErrors';
import type { IWarmerEngineSettingsRepository } from '../../domain/contracts/IWarmerEngineSettingsRepository';
import type { IWarmerScriptRepository } from '../../domain/contracts/IWarmerScriptRepository';
import type { WarmerScript } from '../../domain/entities/WarmerEntities';
import { DEFAULT_ENGINE_SETTINGS } from '../../domain/services/engineSettings';
import { sanitizeDialogueText } from '../../domain/services/sanitizeDialogue';
import { MIN_DIALOGUE_TURNS } from '../services/pickDialogueContent';

/** Mesmo teto de `turnsPerDialogue` nas configurações. */
export const MAX_SCRIPT_TURNS = 20;
export const MAX_SCRIPT_VARIANTS = 10;
export const MAX_SCRIPT_TITLE = 80;

export interface WarmerScriptInput {
  title: string;
  /** Turnos alternados (1º = quem inicia); cada um é a lista de variantes, na mesma ordem em todos. */
  turns: string[][];
  enabled: boolean;
}

/** Roteiros da plataforma: rotas só de super admin. Mesmas regras de texto da IA (sem link, telefone ou e-mail). */
export class WarmerScriptUseCases {
  constructor(
    private readonly scripts: IWarmerScriptRepository,
    private readonly settings: Pick<IWarmerEngineSettingsRepository, 'get'>,
    private readonly audit: IAuditLogRepository,
  ) {}

  list(): Promise<WarmerScript[]> {
    return this.scripts.list();
  }

  async create(input: WarmerScriptInput, actorId: string): Promise<WarmerScript> {
    const script = await this.scripts.create({
      title: cleanTitle(input.title),
      turns: await this.cleanTurns(input.turns),
      enabled: input.enabled,
      actorId,
    });
    await this.record(actorId, 'create', script);
    return script;
  }

  async update(id: string, input: Partial<WarmerScriptInput>, actorId: string): Promise<WarmerScript> {
    const script = await this.scripts.update(id, {
      ...(input.title !== undefined && { title: cleanTitle(input.title) }),
      ...(input.turns !== undefined && { turns: await this.cleanTurns(input.turns) }),
      ...(input.enabled !== undefined && { enabled: input.enabled }),
      actorId,
    });
    if (!script) throw new NotFoundError('WarmerScript', id);
    await this.record(actorId, 'update', script);
    return script;
  }

  private async cleanTurns(turns: string[][]): Promise<string[][]> {
    if (turns.length < MIN_DIALOGUE_TURNS || turns.length > MAX_SCRIPT_TURNS) {
      throw new ValidationError(`Script must have ${MIN_DIALOGUE_TURNS} to ${MAX_SCRIPT_TURNS} turns`, { field: 'turns' });
    }
    const { maxChars } = ((await this.settings.get())?.settings ?? DEFAULT_ENGINE_SETTINGS).content;
    return turns.map((variants, turn) => {
      if (variants.length < 1 || variants.length > MAX_SCRIPT_VARIANTS) {
        throw new ValidationError(`Turn must have 1 to ${MAX_SCRIPT_VARIANTS} variants`, { field: `turns.${turn}` });
      }
      return variants.map((raw, variant) => {
        const result = sanitizeDialogueText(raw, maxChars);
        if (result.ok) return result.text;
        throw new ValidationError('Script text is not allowed', {
          field: `turns.${turn}.${variant}`,
          reason: result.reason,
          maxChars,
        });
      });
    });
  }

  private record(userId: string, operation: 'create' | 'update', script: WarmerScript): Promise<void> {
    return this.audit.create({
      userId,
      action: 'WARMER_CONTENT_CHANGED',
      meta: { target: 'script', operation, scriptId: script.id, enabled: script.enabled },
    });
  }
}

function cleanTitle(raw: string): string {
  const title = raw.replace(/\s+/g, ' ').trim();
  if (!title || title.length > MAX_SCRIPT_TITLE) {
    throw new ValidationError(`Title must have 1 to ${MAX_SCRIPT_TITLE} characters`, { field: 'title' });
  }
  return title;
}
