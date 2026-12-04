export type DialogueRejection = 'EMPTY' | 'TOO_LONG' | 'EMAIL' | 'LINK' | 'PHONE' | 'TURN_COUNT';

export type SanitizedText = { ok: true; text: string } | { ok: false; reason: DialogueRejection };
export type SanitizedDialogue = { ok: true; turns: string[] } | { ok: false; reason: DialogueRejection };

const INVISIBLE = /[­​‎‏⁠﻿]/g;
const EMAIL = /\S+@\S+\.\S+/;
/** Protocolo, `www.` ou qualquer `palavra.palavra` colada (domínio solto). Falso positivo só troca de texto. */
const LINK = /:\/\/|\bwww\.|[\p{L}\p{N}-]\.\p{L}{2,}/iu;
/** 8 ou mais dígitos, com os separadores usuais de telefone no meio. */
const PHONE = /\d(?:[\s().+-]*\d){7,}/;

/** Texto de um turno em uma linha, ou o motivo da recusa. Vale para IA e para roteiro do super admin. */
export function sanitizeDialogueText(raw: string, maxChars: number): SanitizedText {
  const text = raw.replace(INVISIBLE, '').replace(/\s+/g, ' ').trim();
  if (!text) return { ok: false, reason: 'EMPTY' };
  if ([...text].length > maxChars) return { ok: false, reason: 'TOO_LONG' };
  // Letras e dígitos "estilizados" (largura total, negrito matemático) não escapam da checagem.
  const plain = text.normalize('NFKC');
  if (EMAIL.test(plain)) return { ok: false, reason: 'EMAIL' };
  if (LINK.test(plain)) return { ok: false, reason: 'LINK' };
  if (PHONE.test(plain)) return { ok: false, reason: 'PHONE' };
  return { ok: true, text };
}

/** Turnos alternados (1º = quem inicia): um turno reprovado reprova a conversa inteira. */
export function sanitizeDialogueTurns(turns: readonly string[], maxChars: number): SanitizedDialogue {
  const out: string[] = [];
  for (const turn of turns) {
    const result = sanitizeDialogueText(turn, maxChars);
    if (!result.ok) return result;
    out.push(result.text);
  }
  return { ok: true, turns: out };
}

/** Resposta da IA: lista JSON de textos (com ou sem cerca de código) ou uma fala por linha, com `A:`/`1.` opcional. */
function splitTurns(raw: string): string[] | null {
  const body = raw.replace(/^\s*```[a-z]*\s*/i, '').replace(/\s*```\s*$/, '').trim();
  if (/^[[{]/.test(body)) {
    try {
      const parsed: unknown = JSON.parse(body);
      return Array.isArray(parsed) && parsed.every((t) => typeof t === 'string') ? parsed : null;
    } catch {
      return null;
    }
  }
  return body
    .split(/\r?\n/)
    .map((line) => line.trim().replace(/^(?:[AB]:|\d{1,2}[.)]\s|[-•]\s)\s*/i, ''))
    .filter(Boolean);
}

/** Exatamente `turns` falas aprovadas, ou recusa (o chamador usa o roteiro). */
export function parseAiDialogue(raw: string, options: { turns: number; maxChars: number }): SanitizedDialogue {
  const turns = splitTurns(raw);
  if (!turns || turns.length !== options.turns) return { ok: false, reason: 'TURN_COUNT' };
  return sanitizeDialogueTurns(turns, options.maxChars);
}
