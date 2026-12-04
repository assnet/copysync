export interface WriteWarmerDialogueInput {
  turns: number;
  maxChars: number;
}

/** Texto de conversa por IA da plataforma, nunca pela chave do tenant. */
export interface IWarmerDialogueWriter {
  /** Exatamente `turns` textos já saneados; null = indisponível, reprovado ou falhou (usar roteiro). Nunca lança. */
  write(input: WriteWarmerDialogueInput): Promise<string[] | null>;
}
