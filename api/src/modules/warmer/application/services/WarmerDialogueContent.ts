import { logger } from '../../../../shared/logger/logger';
import type { IWarmerDialogueRepository } from '../../domain/contracts/IWarmerDialogueRepository';
import type { IWarmerDialogueWriter } from '../../domain/contracts/IWarmerDialogueWriter';
import type { IWarmerMediaAssetRepository } from '../../domain/contracts/IWarmerMediaAssetRepository';
import type { IWarmerScriptRepository } from '../../domain/contracts/IWarmerScriptRepository';
import type { WarmerMediaAsset } from '../../domain/entities/WarmerEntities';
import { WarmerDialogueSource } from '../../domain/enums/WarmerEnums';
import { warmerDayStart } from '../../domain/services/activeWindow';
import type { Rng } from '../../domain/services/humanTiming';
import type {
  ComposeWarmerDialogueInput,
  IWarmerDialogueContent,
  WarmerDialogueContentResult,
} from '../ports/IWarmerDialogueContent';
import { pickScriptTurns, withMediaTurns } from './pickDialogueContent';

export interface WarmerDialogueContentDeps {
  scripts: Pick<IWarmerScriptRepository, 'listEnabled'>;
  media: Pick<IWarmerMediaAssetRepository, 'listEnabled'>;
  dialogues: Pick<IWarmerDialogueRepository, 'countAiSince'>;
  writer: IWarmerDialogueWriter;
  rng?: Rng;
}

/** Roteiro por padrão; IA na proporção configurada e dentro do orçamento do dia. Falha de IA ou de mídia nunca impede a conversa. */
export class WarmerDialogueContent implements IWarmerDialogueContent {
  private readonly rng: Rng;

  constructor(private readonly deps: WarmerDialogueContentDeps) {
    this.rng = deps.rng ?? Math.random;
  }

  async compose(input: ComposeWarmerDialogueInput): Promise<WarmerDialogueContentResult | null> {
    const { content, turnsPerDialogue } = input.settings;
    const { aiPercent, maxChars } = content;

    if (this.rng() * 100 < aiPercent) {
      const texts = await this.writeWithAi(input);
      if (texts) return this.result(input, WarmerDialogueSource.AI, null, texts);
    }
    const picked = pickScriptTurns(
      await this.deps.scripts.listEnabled(),
      {
        minTurns: turnsPerDialogue[0],
        maxTurns: input.maxTurns ?? input.turns,
        maxChars,
        avoidScriptIds: input.avoidScriptIds ?? [],
      },
      this.rng,
    );
    return picked && this.result(input, WarmerDialogueSource.SCRIPT, picked.scriptId, picked.turns);
  }

  private async result(
    input: ComposeWarmerDialogueInput,
    source: WarmerDialogueSource,
    scriptId: string | null,
    texts: string[],
  ): Promise<WarmerDialogueContentResult> {
    return { source, scriptId, turns: withMediaTurns(texts, await this.assets(input), input.mediaPercent, this.rng) };
  }

  private async writeWithAi({ turns, settings, now }: ComposeWarmerDialogueInput): Promise<string[] | null> {
    const { aiDialoguesPerDay, maxChars } = settings.content;
    try {
      if ((await this.deps.dialogues.countAiSince(warmerDayStart(now))) >= aiDialoguesPerDay) return null;
      return await this.deps.writer.write({ turns, maxChars });
    } catch (err) {
      logger.warn({ err: (err as Error)?.name }, 'warmer: diálogo por IA indisponível, usando roteiro');
      return null;
    }
  }

  private async assets({ settings, mediaPercent }: ComposeWarmerDialogueInput): Promise<WarmerMediaAsset[]> {
    if (!settings.media.enabled || (mediaPercent.initiator <= 0 && mediaPercent.responder <= 0)) return [];
    try {
      return (await this.deps.media.listEnabled()).filter((asset) => asset.sizeBytes <= settings.media.maxBytes);
    } catch (err) {
      logger.warn({ err: (err as Error)?.name }, 'warmer: acervo de mídia indisponível, conversa só com texto');
      return [];
    }
  }
}
