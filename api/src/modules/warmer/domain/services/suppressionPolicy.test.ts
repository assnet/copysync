import { describe, expect, it } from 'vitest';
import { buildSuppressionSnapshot, isWarmingConversation } from './suppressionPolicy';

const A = '5511988887777';
const B = '554188887777'; // sem o 9º dígito, como o WhatsApp entrega
const snapshot = buildSuppressionSnapshot([
  { sessionId: 'full-a', dedicated: false, phones: [A] },
  { sessionId: 'full-b', dedicated: false, phones: [B] },
  { sessionId: 'dedicada', dedicated: true, phones: [] },
]);
const skip = (sessionId: string, peerPhone?: string | null) => isWarmingConversation(snapshot, { sessionId, peerPhone });

describe('isWarmingConversation', () => {
  it('os dois lados do par habilitado são ignorados', () => {
    expect(skip('full-a', B)).toBe(true);
    expect(skip('full-b', A)).toBe(true);
  });

  it('sufixo de aparelho no identificador não atrapalha, em nenhum dos lados', () => {
    expect(skip('full-a', `${B}:3`)).toBe(true);
    const raw = buildSuppressionSnapshot([
      { sessionId: 'x', dedicated: false, phones: [`${A}@s.whatsapp.net`] },
      { sessionId: 'y', dedicated: false, phones: [B] },
    ]);
    expect(isWarmingConversation(raw, { sessionId: 'y', peerPhone: A })).toBe(true);
  });

  it('cliente real falando com número habilitado continua no chat', () => {
    expect(skip('full-a', '5511900001111')).toBe(false);
  });

  it('sessão fora do aquecimento não ignora nem quem está nele', () => {
    expect(skip('outra', A)).toBe(false);
  });

  it('grupo (sem telefone do outro lado) não é ignorado em sessão comum', () => {
    expect(skip('full-a', null)).toBe(false);
    expect(skip('full-a')).toBe(false);
  });

  it('mensagem do número para si mesmo continua no chat', () => {
    expect(skip('full-a', A)).toBe(false);
  });

  it('sessão dedicada ignora qualquer contato, grupo e recibo', () => {
    expect(skip('dedicada', '5511900001111')).toBe(true);
    expect(skip('dedicada')).toBe(true);
  });

  it('telefone vazio não casa com nada', () => {
    const empty = buildSuppressionSnapshot([
      { sessionId: 'x', dedicated: false, phones: [''] },
      { sessionId: 'y', dedicated: false, phones: [A] },
    ]);
    expect(isWarmingConversation(empty, { sessionId: 'x', peerPhone: A })).toBe(false);
    expect(isWarmingConversation(empty, { sessionId: 'y', peerPhone: 'abc' })).toBe(false);
  });
});
