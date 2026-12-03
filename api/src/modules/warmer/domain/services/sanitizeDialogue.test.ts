import { describe, expect, it } from 'vitest';
import { parseAiDialogue, sanitizeDialogueText, sanitizeDialogueTurns } from './sanitizeDialogue';

const reasonOf = (text: string, maxChars = 220) => {
  const result = sanitizeDialogueText(text, maxChars);
  return result.ok ? null : result.reason;
};

describe('sanitizeDialogueText', () => {
  it('aceita conversa comum e junta espaços e quebras', () => {
    expect(sanitizeDialogueText('  Oi,\n tudo  bem? ', 220)).toEqual({ ok: true, text: 'Oi, tudo bem?' });
    for (const text of ['Chego 18:30, pode ser?', 'Paguei R$ 1.250,90 nisso...acredita?', 'Foi dia 12/10.', 'Kkk 😂']) {
      expect(reasonOf(text)).toBeNull();
    }
  });

  it.each(['veja https://loja.com/x', 'www.loja.com', 'entra em loja.shop', 'wa.me/55', 'lo​ja.com', 'ｌｏｊａ.ｃｏｍ'])(
    'recusa link: %s',
    (text) => expect(reasonOf(text)).toBe('LINK'),
  );

  it.each(['me chama 11 98765-4321', '+55 (11) 98765-4321', '5511987654321', '1 1 9 8 7 6 5 4 3 2 1'])(
    'recusa telefone: %s',
    (text) => expect(reasonOf(text)).toBe('PHONE'),
  );

  it('recusa e-mail, vazio e texto longo', () => {
    expect(reasonOf('manda para fulano@mail.com')).toBe('EMAIL');
    expect(reasonOf(' ​ ')).toBe('EMPTY');
    expect(reasonOf('a'.repeat(21), 20)).toBe('TOO_LONG');
    expect(reasonOf('😂'.repeat(20), 20)).toBeNull();
  });
});

describe('sanitizeDialogueTurns', () => {
  it('um turno reprovado reprova a conversa', () => {
    expect(sanitizeDialogueTurns(['Oi', 'Veja www.x.com'], 220)).toEqual({ ok: false, reason: 'LINK' });
  });
});

describe('parseAiDialogue', () => {
  const options = { turns: 2, maxChars: 220 };

  it.each([
    ['lista JSON', '["Oi", "Tudo bem?"]'],
    ['lista JSON em cerca de código', '```json\n["Oi", "Tudo bem?"]\n```'],
    ['uma fala por linha', 'Oi\n\nTudo bem?'],
    ['falas com prefixo', 'A: Oi\nB: Tudo bem?'],
    ['falas numeradas', '1. Oi\n2. Tudo bem?'],
  ])('%s vira N turnos', (_name, raw) => {
    expect(parseAiDialogue(raw, options)).toEqual({ ok: true, turns: ['Oi', 'Tudo bem?'] });
  });

  it('recusa quantidade diferente, JSON quebrado ou de outro formato', () => {
    for (const raw of ['', 'Oi', '["Oi"]', '["Oi", "Tudo"', '["Oi", 2]', '{"turns":["Oi","Tudo"]}', 'a\nb\nc']) {
      expect(parseAiDialogue(raw, options)).toEqual({ ok: false, reason: 'TURN_COUNT' });
    }
  });

  it('recusa conversa com telefone', () => {
    expect(parseAiDialogue('["Oi", "11987654321"]', options)).toEqual({ ok: false, reason: 'PHONE' });
  });
});
