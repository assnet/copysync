import type { WarmerMediaAsset, WarmerScript } from '../../domain/entities/WarmerEntities';
import { WarmerMessageKind } from '../../domain/enums/WarmerEnums';
import { drawInteger, type Rng } from '../../domain/services/humanTiming';
import { sanitizeDialogueTurns } from '../../domain/services/sanitizeDialogue';
import type { ComposeWarmerDialogueInput, WarmerDialogueTurnContent } from '../ports/IWarmerDialogueContent';

export const MIN_DIALOGUE_TURNS = 2;

const drawIndex = (length: number, rng: Rng) => drawInteger([0, length - 1], rng);

/**
 * Sorteia um roteiro e UMA variante para a conversa toda, cortando em `turns`. Roteiro que não passa no saneamento (o
 * limite de caracteres pode ter caído depois do cadastro) cede a vez a outro; null = nenhum serve.
 */
export function pickScriptTurns(
  scripts: readonly WarmerScript[],
  options: { turns: number; maxChars: number },
  rng: Rng,
): { scriptId: string; turns: string[] } | null {
  const pool = [...scripts];
  while (pool.length > 0) {
    const [script] = pool.splice(drawIndex(pool.length, rng), 1);
    const turns = script!.turns.slice(0, options.turns);
    if (turns.length < MIN_DIALOGUE_TURNS || turns.some((variants) => variants.length === 0)) continue;
    const variant = drawIndex(Math.max(...turns.map((variants) => variants.length)), rng);
    const clean = sanitizeDialogueTurns(turns.map((variants) => variants[variant % variants.length]!), options.maxChars);
    if (clean.ok) return { scriptId: script!.id, turns: clean.turns };
  }
  return null;
}

/**
 * Troca parte das falas por mídia do acervo, pela porcentagem da fase de quem fala. A 1ª fala é sempre texto, e nunca há
 * duas mídias seguidas: sem texto no meio a conversa vira troca de arquivos.
 */
export function withMediaTurns(
  texts: readonly string[],
  assets: readonly WarmerMediaAsset[],
  percent: ComposeWarmerDialogueInput['mediaPercent'],
  rng: Rng,
): WarmerDialogueTurnContent[] {
  const out: WarmerDialogueTurnContent[] = [];
  texts.forEach((body, turn) => {
    const chance = turn % 2 === 0 ? percent.initiator : percent.responder;
    const allowed = turn > 0 && out[turn - 1]!.kind === WarmerMessageKind.TEXT && assets.length > 0;
    if (allowed && rng() * 100 < chance) {
      const asset = assets[drawIndex(assets.length, rng)]!;
      out.push({ kind: asset.kind, body: null, mediaAssetId: asset.id });
    } else {
      out.push({ kind: WarmerMessageKind.TEXT, body, mediaAssetId: null });
    }
  });
  return out;
}
