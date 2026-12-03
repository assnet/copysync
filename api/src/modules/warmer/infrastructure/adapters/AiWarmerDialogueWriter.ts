import type { IPlatformAiTextGenerator } from '../../../assistants/domain/contracts/IPlatformAiTextGenerator';
import { AppError } from '../../../../shared/errors/AppError';
import { logger } from '../../../../shared/logger/logger';
import type { IWarmerDialogueWriter, WriteWarmerDialogueInput } from '../../domain/contracts/IWarmerDialogueWriter';
import { drawInteger, type Rng } from '../../domain/services/humanTiming';
import { parseAiDialogue } from '../../domain/services/sanitizeDialogue';

const PURPOSE = 'warmer.dialogue';
const TIMEOUT_MS = 12_000;
/** Pedido à IA; o limite do painel continua valendo no saneamento. */
const TARGET_CHARS = 120;
const MAX_OUTPUT_TOKENS = 1_500;

const TOPICS = [
  'o que fazer no fim de semana', 'o almoço de hoje', 'uma receita simples', 'o tempo que mudou de repente',
  'uma série para assistir', 'o jogo de ontem, sem citar times', 'uma noite mal dormida', 'arrumar a casa',
  'o trânsito de hoje cedo', 'um bicho de estimação aprontando', 'voltar a fazer caminhada', 'plantas em casa',
  'um bolo que deu errado', 'planos para o feriado', 'um livro começado e não terminado', 'música para trabalhar',
  'saudade de viajar', 'um aniversário na família', 'a fila do mercado', 'consertar algo em casa',
  'café ou chá', 'acordar cedo', 'lembrança da escola', 'ideia de presente para uma amiga',
];
const TONES = ['bem informal', 'calmo e gentil', 'brincalhão', 'direto, com frases curtas', 'animado'];

const SYSTEM = [
  'Você escreve conversas curtas de WhatsApp entre duas pessoas conhecidas, A e B, em português do Brasil.',
  'Assunto cotidiano e leve, linguagem natural, no máximo um emoji a cada três mensagens.',
  'Proibido: nomes de pessoas, dados pessoais, telefone, e-mail, endereço, link, marca, loja, produto à venda, oferta,',
  'preço, promoção, política, religião, saúde, conteúdo adulto ou ofensivo.',
  'Responda somente com uma lista JSON de textos, na ordem, alternando A e B e começando por A, sem rótulos.',
].join('\n');

class WriterTimeoutError extends Error {}

export class AiWarmerDialogueWriter implements IWarmerDialogueWriter {
  constructor(
    private readonly generator: () => IPlatformAiTextGenerator,
    private readonly rng: Rng = Math.random,
    private readonly timeoutMs: number = TIMEOUT_MS,
  ) {}

  async write({ turns, maxChars }: WriteWarmerDialogueInput): Promise<string[] | null> {
    try {
      const { text } = await this.withTimeout(
        this.generator().generate({
          purpose: PURPOSE,
          system: SYSTEM,
          prompt:
            `Assunto: ${this.pick(TOPICS)}. Tom: ${this.pick(TONES)}.\n` +
            `Escreva exatamente ${turns} mensagens, cada uma com até ${Math.min(maxChars, TARGET_CHARS)} caracteres.`,
          maxOutputTokens: Math.min(MAX_OUTPUT_TOKENS, 100 + turns * 80),
        }),
      );
      const parsed = parseAiDialogue(text, { turns, maxChars });
      if (parsed.ok) return parsed.turns;
      logger.warn({ reason: parsed.reason }, 'warmer: diálogo da IA reprovado');
    } catch (err) {
      // Só o código: a mensagem do provedor pode repetir o texto.
      logger.warn({ code: err instanceof AppError ? err.code : (err as Error)?.constructor?.name }, 'warmer: IA não respondeu');
    }
    return null;
  }

  private pick(options: readonly string[]): string {
    return options[drawInteger([0, options.length - 1], this.rng)]!;
  }

  private async withTimeout<T>(work: Promise<T>): Promise<T> {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new WriterTimeoutError()), this.timeoutMs);
    });
    try {
      return await Promise.race([work, timeout]);
    } finally {
      clearTimeout(timer);
    }
  }
}
