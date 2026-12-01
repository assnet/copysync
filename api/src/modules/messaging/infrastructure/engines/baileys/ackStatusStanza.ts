/**
 * Ack da stanza `<status>` (Status/story de contato ou de grupo).
 *
 * O WhatsApp passou a entregar Status como stanza própria em vez de `<message from="status@broadcast">`.
 * A lib (7.0.0-rc14 e 7.0.0) não tem handler para ela e nunca responde. Sem o ack o servidor segura
 * a fila da sessão (socket aberto, nenhuma mensagem chega) e encerra o stream 50 min depois com
 * `<stream:error><ack class="status"/></stream:error>`, reentregando a mesma stanza na reconexão.
 *
 * Só responde: o Status não é decifrado nem emitido (o produto não consome Status). Ack sem código
 * de erro; com erro o servidor mantém a stanza pendente.
 * Ver docs/sessoes-e-chat-diagnostico.md, seção 16. Remover quando a lib tratar `<status>`.
 */
import type { BinaryNode, WASocket } from '@whiskeysockets/baileys';

type StanzaLogger = { warn: (obj: object, msg: string) => void; debug: (obj: object, msg: string) => void };

/** Mesmo formato do `buildAckStanza` da lib (id, to, class e, se vierem, participant/recipient/type). */
export function buildStatusAck(node: BinaryNode): BinaryNode | null {
  const { id, from, participant, recipient, type } = node.attrs ?? {};
  if (!id || !from) return null;
  const attrs: Record<string, string> = { id, to: from, class: 'status' };
  if (participant) attrs.participant = participant;
  if (recipient) attrs.recipient = recipient;
  if (type) attrs.type = type;
  return { tag: 'ack', attrs };
}

type StatusAckSocket = {
  ws?: { on?: (event: string, listener: (node: BinaryNode) => void) => unknown };
  sendNode?: WASocket['sendNode'];
};

/** Registra o ack no socket. Vive e morre com ele (listener do `ws`, não do `ev`). */
export function attachStatusAck(socket: StatusAckSocket, sessionId: string, log: StanzaLogger): void {
  const { ws, sendNode } = socket;
  if (typeof ws?.on !== 'function' || typeof sendNode !== 'function') return;
  ws.on('CB:status', (node) => {
    const ack = buildStatusAck(node);
    if (!ack) {
      log.warn({ sessionId, attrs: node?.attrs }, 'Status stanza without id/from — not acked');
      return;
    }
    Promise.resolve()
      .then(() => sendNode(ack))
      .then(() => log.debug({ sessionId, statusId: ack.attrs.id }, 'Status stanza acked'))
      .catch((err) => log.warn({ err, sessionId, statusId: ack.attrs.id }, 'Status stanza ack failed'));
  });
}
