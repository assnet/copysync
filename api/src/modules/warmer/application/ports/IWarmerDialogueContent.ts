import type { WarmerDialogueSource, WarmerMessageKind } from '../../domain/enums/WarmerEnums';
import type { WarmerEngineSettings } from '../../domain/services/engineSettings';

export interface ComposeWarmerDialogueInput {
  /** Máximo de turnos: o tamanho sorteado já cortado pelo que cabe no dia dos dois lados. Sempre ≥ 2. */
  turns: number;
  /** `mediaPercent` da fase de cada lado; o turno 0 é do iniciador e os lados alternam. */
  mediaPercent: { initiator: number; responder: number };
  settings: WarmerEngineSettings;
  now: Date;
}

export interface WarmerDialogueTurnContent {
  kind: WarmerMessageKind;
  /** Texto do turno; null em mídia. */
  body: string | null;
  mediaAssetId: string | null;
}

export interface WarmerDialogueContentResult {
  source: WarmerDialogueSource;
  scriptId: string | null;
  /** Em ordem, de 2 até o `turns` pedido (roteiro pode ser mais curto). */
  turns: WarmerDialogueTurnContent[];
}

/** Conteúdo da conversa inteira (roteiro ou IA), já saneado. */
export interface IWarmerDialogueContent {
  /** null = não há o que dizer (nenhum roteiro ligado e sem IA): o planejador não cria a conversa. */
  compose(input: ComposeWarmerDialogueInput): Promise<WarmerDialogueContentResult | null>;
}
